import { colliderFromBox, type Collider } from '../sim/collision';
import type {
  BeaconSlot,
  JumpPad,
  MapBlock,
  MapDefinition,
  MapPortal,
  MapRoom,
  MapTheme,
  MinimapData,
  SpawnPoint,
} from './types';

/**
 * Stage 2 map data split.
 *
 * The legacy `MapDefinition` remains the authoring source in M0. These views
 * separate the shared gameplay contract from client-only visual metadata so
 * authored map kits can replace the legacy box list without changing server
 * simulation or networking.
 */

export interface MapGameplayData {
  id: MapDefinition['id'];
  name: string;
  version: number;
  bounds: MapDefinition['bounds'];
  killY: number;
  colliders: Collider[];
  spawns: SpawnPoint[];
  beaconSlots: BeaconSlot[];
  jumpPads: JumpPad[];
  rooms: MapRoom[];
  portals: MapPortal[];
}

export interface MapVisualData {
  id: MapDefinition['id'];
  name: string;
  version: number;
  theme: MapTheme;
  blocks: MapBlock[];
  extras: MapDefinition['extras'];
  minimap: MinimapData | null;
}

function defaultRoom(map: MapDefinition): MapRoom {
  const maxBlockY = map.blocks.reduce((max, block) => Math.max(max, block.y + block.h / 2), 0);
  return {
    id: 'default',
    name: map.name,
    minX: map.bounds.minX,
    maxX: map.bounds.maxX,
    minY: 0,
    maxY: Math.max(4, maxBlockY),
    minZ: map.bounds.minZ,
    maxZ: map.bounds.maxZ,
    floor: 0,
  };
}

/** Derive the shared gameplay view from a map definition. Cached by the map registry. */
export function buildGameplayData(map: MapDefinition): MapGameplayData {
  const colliders = map.blocks
    .filter((block) => block.solid)
    .map((block) => colliderFromBox({ x: block.x, y: block.y, z: block.z, w: block.w, h: block.h, d: block.d }));

  return {
    id: map.id,
    name: map.name,
    version: map.version ?? 1,
    bounds: { ...map.bounds },
    killY: map.killY,
    colliders,
    spawns: map.spawns,
    beaconSlots: map.beaconSlots,
    jumpPads: map.jumpPads,
    rooms: map.rooms && map.rooms.length > 0 ? map.rooms : [defaultRoom(map)],
    portals: map.portals ?? [],
  };
}

/** Derive the client-only visual view from a map definition. Cached by the registry. */
export function buildVisualData(map: MapDefinition): MapVisualData {
  return {
    id: map.id,
    name: map.name,
    version: map.version ?? 1,
    theme: map.theme,
    blocks: map.blocks,
    extras: map.extras,
    minimap: map.minimap ?? null,
  };
}
