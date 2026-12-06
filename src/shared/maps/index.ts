import { colliderFromBox, type Collider } from '../sim/collision';
import type { MapId } from '../types';
import { cryoVault } from './cryoVault';
import { neonFoundry } from './neonFoundry';
import { orbitalRift } from './orbitalRift';
import type { MapDefinition } from './types';

export const MAPS: Record<MapId, MapDefinition> = {
  'neon-foundry': neonFoundry,
  'orbital-rift': orbitalRift,
  'cryo-vault': cryoVault,
};

export const MAP_LIST: MapDefinition[] = [neonFoundry, orbitalRift, cryoVault];

export function getMap(id: MapId): MapDefinition {
  return MAPS[id] ?? neonFoundry;
}

const colliderCache = new Map<MapId, Collider[]>();

/** Solid AABB colliders for gameplay + raycasts. Cached. */
export function getMapColliders(id: MapId): Collider[] {
  let c = colliderCache.get(id);
  if (c) return c;
  const map = getMap(id);
  c = map.blocks
    .filter((b) => b.solid)
    .map((b) => colliderFromBox({ x: b.x, y: b.y, z: b.z, w: b.w, h: b.h, d: b.d }));
  colliderCache.set(id, c);
  return c;
}

export type { MapDefinition } from './types';
export { MAPS as ALL_MAPS };
