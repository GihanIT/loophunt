import { MOVE } from '../constants';

export interface Collider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface BoxDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export function colliderFromBox(b: BoxDef): Collider {
  return {
    minX: b.x - b.w / 2,
    maxX: b.x + b.w / 2,
    minY: b.y - b.h / 2,
    maxY: b.y + b.h / 2,
    minZ: b.z - b.d / 2,
    maxZ: b.z + b.d / 2,
  };
}

const EPS = 1e-4;

export function boxOverlapsCollider(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  c: Collider,
): boolean {
  return (
    x + radius > c.minX + EPS &&
    x - radius < c.maxX - EPS &&
    z + radius > c.minZ + EPS &&
    z - radius < c.maxZ - EPS &&
    y + height > c.minY + EPS &&
    y < c.maxY - EPS
  );
}

export interface MoveInput {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  dt: number;
  colliders: Collider[];
  height: number;
  radius?: number;
  stepHeight?: number;
}

export interface MoveOutput {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  ceiling: boolean;
  hitWall: boolean;
  stepUp: number;
}

/**
 * Capsule-ish character movement against axis-aligned geometry.
 * The character is modelled as a vertical cylinder (AABB in XZ) with step-up.
 * Position is the FEET centre.
 */
export function movePlayer(input: MoveInput): MoveOutput {
  const radius = input.radius ?? MOVE.radius;
  const stepH = input.stepHeight ?? MOVE.stepHeight;
  const dt = input.dt;
  const colliders = input.colliders;
  let { x, y, z, vx, vy, vz } = input;
  let grounded = false;
  let ceiling = false;
  let hitWall = false;
  let stepUp = 0;

  // --- Vertical -----------------------------------------------------------
  const oldY = y;
  y += vy * dt;
  if (vy <= 0) {
    let landY = -Infinity;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        // Top plane crossed this step.
        if (c.maxY <= oldY + 0.02 && c.maxY >= y - 0.02 && c.maxY > landY) {
          landY = c.maxY;
        }
      }
    }
    if (landY > -Infinity) {
      y = landY;
      vy = 0;
      grounded = true;
    }
  } else {
    let ceilY = Infinity;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        const head = oldY + input.height;
        if (c.minY >= head - 0.02 && c.minY <= y + input.height + 0.02 && c.minY < ceilY) {
          ceilY = c.minY;
        }
      }
    }
    if (ceilY < Infinity) {
      y = ceilY - input.height;
      vy = 0;
      ceiling = true;
    }
  }

  const allowStep = vy <= 0.1 || grounded;

  // --- Horizontal X -------------------------------------------------------
  if (vx !== 0) {
    const nx = x + vx * dt;
    const blockers: Collider[] = [];
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (boxOverlapsCollider(nx, y, z, radius, input.height, c)) blockers.push(c);
    }
    if (blockers.length === 0) {
      x = nx;
    } else {
      const stepped = tryStep(blockers, nx, y, z, radius, input.height, stepH, allowStep, colliders);
      if (stepped !== null) {
        y = stepped;
        x = nx;
        stepUp = Math.max(stepUp, stepped - oldY);
        grounded = true;
      } else {
        vx = 0;
        hitWall = true;
      }
    }
  }

  // --- Horizontal Z -------------------------------------------------------
  if (vz !== 0) {
    const nz = z + vz * dt;
    const blockers: Collider[] = [];
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (boxOverlapsCollider(x, y, nz, radius, input.height, c)) blockers.push(c);
    }
    if (blockers.length === 0) {
      z = nz;
    } else {
      const stepped = tryStep(blockers, x, y, nz, radius, input.height, stepH, allowStep, colliders);
      if (stepped !== null) {
        y = stepped;
        z = nz;
        stepUp = Math.max(stepUp, stepped - oldY);
        grounded = true;
      } else {
        vz = 0;
        hitWall = true;
      }
    }
  }

  // --- Ground probe (handles standing on geometry without vertical motion) --
  if (!grounded) {
    grounded = isGroundedAt(x, y, z, radius, colliders);
  }
  if (grounded && vy < 0) vy = 0;

  return { x, y, z, vx, vy, vz, grounded, ceiling, hitWall, stepUp };
}

function tryStep(
  blockers: Collider[],
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  stepHeight: number,
  allow: boolean,
  all: Collider[],
): number | null {
  if (!allow) return null;
  let top = -Infinity;
  for (const c of blockers) {
    if (c.maxY - y > stepHeight + 0.001) return null;
    if (c.maxY < y - 0.001) return null;
    if (c.maxY > top) top = c.maxY;
  }
  if (!Number.isFinite(top)) return null;
  // Headroom check at the raised position.
  for (let i = 0; i < all.length; i++) {
    if (boxOverlapsCollider(x, top, z, radius, height, all[i])) return null;
  }
  return top;
}

export function isGroundedAt(x: number, y: number, z: number, radius: number, colliders: Collider[]): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ &&
      y >= c.maxY - 0.09 &&
      y <= c.maxY + 0.03
    ) {
      return true;
    }
  }
  return false;
}
