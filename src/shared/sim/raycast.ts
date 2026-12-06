import { GHOST, MOVE_FLAG } from '../constants';
import type { GhostPose } from '../types';
import type { Collider } from './collision';

export interface RayHit {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface GhostHit {
  t: number;
  headshot: boolean;
  x: number;
  y: number;
  z: number;
}

/** Slab test. Direction need not be normalised; returns t along the ray. */
export function rayAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  c: Collider,
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  // X
  if (Math.abs(dx) < 1e-9) {
    if (ox < c.minX || ox > c.maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (c.minX - ox) * inv;
    let t2 = (c.maxX - ox) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  // Y
  if (Math.abs(dy) < 1e-9) {
    if (oy < c.minY || oy > c.maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (c.minY - oy) * inv;
    let t2 = (c.maxY - oy) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  // Z
  if (Math.abs(dz) < 1e-9) {
    if (oz < c.minZ || oz > c.maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (c.minZ - oz) * inv;
    let t2 = (c.maxZ - oz) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  return tmin;
}

export function raycastWorld(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  colliders: Collider[],
): RayHit | null {
  let best = maxDist;
  let found = false;
  for (let i = 0; i < colliders.length; i++) {
    const t = rayAABB(ox, oy, oz, dx, dy, dz, best, colliders[i]);
    if (t !== null && t >= 0 && t < best) {
      best = t;
      found = true;
    }
  }
  if (!found) return null;
  return { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
}

export function raySphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  maxDist: number,
): number | null {
  const lx = ox - cx;
  const ly = oy - cy;
  const lz = oz - cz;
  const b = lx * dx + ly * dy + lz * dz;
  const c = lx * lx + ly * ly + lz * lz - radius * radius;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t < 0) {
    if (c <= 0) return 0; // origin inside the sphere
    return null;
  }
  if (t > maxDist) return null;
  return t;
}

/** Ray vs capsule (segment A-B, radius r normalized ray dir). */
export function rayCapsule(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
  maxDist: number,
): number | null {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const oax = ox - ax;
  const oay = oy - ay;
  const oaz = oz - az;

  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * dx + bay * dy + baz * dz;
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = dx * oax + dy * oay + dz * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;

  const a = baba - bard * bard;
  let b = baba * rdoa - baoa * bard;
  let c = baba * oaoa - baoa * baoa - radius * radius * baba;
  let h = b * b - a * c;

  if (Math.abs(a) < 1e-9) return null; // parallel to capsule axis (caps handle)
  if (h >= 0) {
    const t = (-b - Math.sqrt(h)) / a;
    const y = baoa + t * bard;
    if (y > 0 && y < baba && t >= 0 && t <= maxDist) return t;
    // Caps
    let ocx: number, ocy: number, ocz: number;
    if (y <= 0) {
      ocx = oax;
      ocy = oay;
      ocz = oaz;
    } else {
      ocx = ox - bx;
      ocy = oy - by;
      ocz = oz - bz;
    }
    b = dx * ocx + dy * ocy + dz * ocz;
    c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
    h = b * b - c;
    if (h > 0) {
      const tc = -b - Math.sqrt(h);
      if (tc >= 0 && tc <= maxDist) return tc;
    }
  }
  return null;
}


/** Test a ray against a live pilot body for Phase Backlash. The shot still passes through. */
export function rayPilotBody(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  pose: GhostPose,
): GhostHit | null {
  const crouched = (pose.flags & MOVE_FLAG.CROUCH) !== 0;
  const top = crouched ? 1.02 : GHOST.bodyMaxY;
  const headY = crouched ? 1.12 : GHOST.headCenterY;
  const tBody = rayCapsule(
    ox,
    oy,
    oz,
    dx,
    dy,
    dz,
    pose.x,
    pose.y + GHOST.bodyMinY,
    pose.z,
    pose.x,
    pose.y + top,
    pose.z,
    GHOST.radius,
    maxDist,
  );
  const tHead = raySphere(
    ox,
    oy,
    oz,
    dx,
    dy,
    dz,
    pose.x,
    pose.y + headY,
    pose.z,
    GHOST.headRadius,
    maxDist,
  );
  let t: number | null = null;
  let headshot = false;
  if (tHead !== null && (tBody === null || tHead <= tBody)) {
    t = tHead;
    headshot = true;
  } else if (tBody !== null) {
    t = tBody;
  }
  if (t === null) return null;
  return { t, headshot, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t };
}

/** Test a normalised ray against a ghost's combat capsule + head sphere. */
export function rayGhost(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  pose: GhostPose,
): GhostHit | null {
  const feetX = pose.x;
  const feetY = pose.y;
  const feetZ = pose.z;

  const bodyEdge = GHOST.bodyMaxY - GHOST.bodyMinY;
  const tBody = rayCapsule(
    ox,
    oy,
    oz,
    dx,
    dy,
    dz,
    feetX,
    feetY + GHOST.bodyMinY,
    feetZ,
    feetX,
    feetY + GHOST.bodyMaxY,
    feetZ,
    GHOST.radius,
    maxDist,
  );
  const tHead = raySphere(
    ox,
    oy,
    oz,
    dx,
    dy,
    dz,
    feetX,
    feetY + GHOST.headCenterY,
    feetZ,
    GHOST.headRadius,
    maxDist,
  );

  if (tHead !== null && (tBody === null || tHead <= tBody + 0.35)) {
    const t = Math.min(tHead, tBody ?? tHead);
    return { t, headshot: true, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t };
  }
  if (tBody !== null) {
    return { t: tBody, headshot: false, x: ox + dx * tBody, y: oy + dy * tBody, z: oz + dz * tBody };
  }
  // Fallback: some grazing rays only hit the top cap's sphere region.
  if (tHead !== null && tHead <= maxDist) {
    return { t: tHead, headshot: true, x: ox + dx * tHead, y: oy + dy * tHead, z: oz + dz * tHead };
  }
  void bodyEdge;
  return null;
}

export function hasLineOfSight(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  colliders: Collider[],
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  const nx = dx / len;
  const ny = dy / len;
  const nz = dz / len;
  const hit = raycastWorld(ax, ay, az, nx, ny, nz, len - 0.08, colliders);
  return hit === null;
}

export function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function dot3(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  return ax * bx + ay * by + az * bz;
}

export function angleBetweenDeg(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const dot = Math.max(-1, Math.min(1, dot3(ax, ay, az, bx, by, bz)));
  return (Math.acos(dot) * 180) / Math.PI;
}
