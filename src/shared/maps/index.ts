import { buildColliderHash, type SpatialHash } from '../sim/spatialHash';
import type { Collider } from '../sim/collision';
import type { MapId } from '../types';
import { cryoVault } from './cryoVault';
import { hadesDeep } from './hadesDeep';
import { ironRequiem } from './ironRequiem';
import { neonBazaar } from './neonBazaar';
import { neonFoundry } from './neonFoundry';
import { orbitalRift } from './orbitalRift';
import { xenoArchive } from './xenoArchive';
import {
  buildGameplayData,
  buildVisualData,
  type MapGameplayData,
  type MapVisualData,
} from './schema';
import type { MapDefinition } from './types';

export const MAPS: Record<MapId, MapDefinition> = {
  'neon-foundry': neonFoundry,
  'orbital-rift': orbitalRift,
  'cryo-vault': cryoVault,
  'neon-bazaar': neonBazaar,
  'hades-deep': hadesDeep,
  'xeno-archive': xenoArchive,
  'iron-requiem': ironRequiem,
};

export const MAP_LIST: MapDefinition[] = [
  neonFoundry,
  orbitalRift,
  cryoVault,
  neonBazaar,
  hadesDeep,
  xenoArchive,
  ironRequiem,
];

export function getMap(id: MapId): MapDefinition {
  return MAPS[id] ?? neonFoundry;
}

const gameplayCache = new Map<MapId, MapGameplayData>();
const visualCache = new Map<MapId, MapVisualData>();
const hashCache = new Map<MapId, SpatialHash>();

/**
 * Shared gameplay view: colliders, spawns, objectives, bounds and room/portal
 * metadata. Server code should depend on this rather than visual blocks.
 */
export function getMapGameplay(id: MapId): MapGameplayData {
  let data = gameplayCache.get(id);
  if (!data) {
    data = buildGameplayData(getMap(id));
    gameplayCache.set(id, data);
  }
  return data;
}

/** Client-only visual view: theme, authored blocks/props, extras and minimap. */
export function getMapVisual(id: MapId): MapVisualData {
  let data = visualCache.get(id);
  if (!data) {
    data = buildVisualData(getMap(id));
    visualCache.set(id, data);
  }
  return data;
}

/** Solid AABB colliders for gameplay + raycasts. Cached. */
export function getMapColliders(id: MapId): Collider[] {
  return getMapGameplay(id).colliders;
}

/**
 * Spatial-hash broadphase for the map's colliders. Infrastructure for M1+;
 * gameplay still uses the shared collider array until broadphase parity is
 * validated in the renderer/netcode integration.
 */
export function getMapColliderHash(id: MapId): SpatialHash {
  let hash = hashCache.get(id);
  if (!hash) {
    hash = buildColliderHash(getMapColliders(id));
    hashCache.set(id, hash);
  }
  return hash;
}

export type { MapDefinition, MapGameplayData, MapVisualData };
export { MAPS as ALL_MAPS };
