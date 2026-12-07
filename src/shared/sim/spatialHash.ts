import type { Collider } from './collision';
import { rayAABB, type RayHit } from './raycast';

/**
 * Uniform XZ spatial hash for map collider broadphase queries.
 *
 * Y is not indexed; maps are dense in XZ and bucket counts stay manageable.
 * `queryAABB` filters candidates to exact XZ overlap, so callers can replace a
 * brute-force collider loop without changing results.
 */
export class SpatialHash {
  readonly cellSize: number;
  private readonly cells = new Map<string, Collider[]>();
  private readonly all: Collider[] = [];

  constructor(cellSize = 8) {
    if (!Number.isFinite(cellSize) || cellSize <= 0) {
      throw new Error(`SpatialHash cellSize must be positive, received ${cellSize}`);
    }
    this.cellSize = cellSize;
  }

  get size(): number {
    return this.all.length;
  }

  private key(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private cellRange(minX: number, minZ: number, maxX: number, maxZ: number): {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
  } {
    const s = this.cellSize;
    return {
      x0: Math.floor(minX / s),
      x1: Math.floor(maxX / s),
      z0: Math.floor(minZ / s),
      z1: Math.floor(maxZ / s),
    };
  }

  insert(c: Collider): void {
    this.all.push(c);
    const r = this.cellRange(c.minX, c.minZ, c.maxX, c.maxZ);
    for (let cx = r.x0; cx <= r.x1; cx++) {
      for (let cz = r.z0; cz <= r.z1; cz++) {
        const key = this.key(cx, cz);
        const list = this.cells.get(key);
        if (list) list.push(c);
        else this.cells.set(key, [c]);
      }
    }
  }

  /** Return colliders whose XZ extents overlap the query rectangle. */
  queryAABB(minX: number, minZ: number, maxX: number, maxZ: number): Collider[] {
    if (maxX < minX || maxZ < minZ) return [];
    const r = this.cellRange(minX, minZ, maxX, maxZ);
    const seen = new Set<Collider>();
    const out: Collider[] = [];
    for (let cx = r.x0; cx <= r.x1; cx++) {
      for (let cz = r.z0; cz <= r.z1; cz++) {
        const list = this.cells.get(this.key(cx, cz));
        if (!list) continue;
        for (const c of list) {
          if (seen.has(c)) continue;
          seen.add(c);
          if (c.maxX >= minX && c.minX <= maxX && c.maxZ >= minZ && c.minZ <= maxZ) {
            out.push(c);
          }
        }
      }
    }
    return out;
  }

  /**
   * Raycast against indexed colliders. Direction need not be normalised.
   * Uses the segment's XZ bounding box as the broadphase query.
   */
  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
  ): RayHit | null {
    const ex = ox + dx * maxDist;
    const ez = oz + dz * maxDist;
    const candidates = this.queryAABB(
      Math.min(ox, ex) - 0.001,
      Math.min(oz, ez) - 0.001,
      Math.max(ox, ex) + 0.001,
      Math.max(oz, ez) + 0.001,
    );
    let best = maxDist;
    let found = false;
    for (const c of candidates) {
      const t = rayAABB(ox, oy, oz, dx, dy, dz, best, c);
      if (t !== null && t >= 0 && t < best) {
        best = t;
        found = true;
      }
    }
    if (!found) return null;
    return { t: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
  }

  /** Brute-force reference used by tests and diagnostics. */
  allColliders(): readonly Collider[] {
    return this.all;
  }
}

export function buildColliderHash(colliders: readonly Collider[], cellSize = 8): SpatialHash {
  const hash = new SpatialHash(cellSize);
  for (const c of colliders) hash.insert(c);
  return hash;
}
