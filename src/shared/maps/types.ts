import type { MapId } from '../types';

export type BlockStyle =
  | 'floor'
  | 'floorAlt'
  | 'wall'
  | 'wallPanel'
  | 'darkMetal'
  | 'metal'
  | 'crate'
  | 'glass'
  | 'grating'
  | 'hazard'
  | 'ice'
  | 'iceDark'
  | 'white'
  | 'trim'
  | 'concrete'
  | 'concreteDark'
  | 'rust'
  | 'pipeMetal'
  | 'vent'
  | 'panel'
  | 'warning'
  | 'rubber'
  | 'copper'
  | 'glassDark'
  | 'emissiveCyan'
  | 'emissiveOrange'
  | 'emissiveBlue'
  | 'emissiveViolet'
  | 'emissiveWhite'
  | 'emissiveRed'
  | 'emissiveAmber'
  | 'emissiveLime'
  | 'energy'
  | 'tile'
  | 'tileDark'
  | 'canopy'
  | 'shipHull'
  | 'shipFloor'
  | 'alienRock'
  | 'alienPanel';

export interface MapBlock {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  style: BlockStyle;
  solid: boolean;
  yaw?: number;
  /** Optional explicit room assignment for grouped rendering/culling. */
  room?: string;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface BeaconSlot {
  x: number;
  y: number;
  z: number;
}

export interface JumpPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  vx: number;
  vy: number;
  vz: number;
  color: number;
}

export interface MapTheme {
  name: string;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  skyTop: number;
  skyBottom: number;
  ambientColor: number;
  ambientIntensity: number;
  sunColor: number;
  sunIntensity: number;
  accent: number;
  accent2: number;
  ambientSound: 'foundry' | 'orbital' | 'cryo' | 'bazaar' | 'hades' | 'xeno' | 'iron';
}

/** Authored room volume used for minimap/portal metadata. */
export interface MapRoom {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Primary floor elevation for minimap/level grouping. */
  floor: number;
  /** Keep this room's geometry visible even when portal-culled. */
  alwaysVisible?: boolean;
}

/** Door/window connection between two rooms. */
export interface MapPortal {
  id: string;
  a: string;
  b: string;
  x: number;
  y: number;
  z: number;
  halfWidth: number;
  height: number;
}

export interface MinimapLabel {
  x: number;
  z: number;
  text: string;
}

export interface MinimapShape {
  kind: 'polygon' | 'polyline';
  /** XZ points in map space. */
  points: [number, number][];
}

export interface MinimapLevel {
  name: string;
  minY: number;
  maxY: number;
  shapes: MinimapShape[];
  labels?: MinimapLabel[];
}

export interface MinimapData {
  levels: MinimapLevel[];
}

export interface MapDefinition {
  id: MapId;
  name: string;
  tagline: string;
  description: string;
  cssAccent: string;
  theme: MapTheme;
  blocks: MapBlock[];
  spawns: SpawnPoint[];
  beaconSlots: BeaconSlot[];
  jumpPads: JumpPad[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  killY: number;
  /** Map data version; defaults to 1 when omitted. */
  version?: number;
  /** Optional authored room volumes for minimap/portal metadata. */
  rooms?: MapRoom[];
  /** Optional authored room connections. */
  portals?: MapPortal[];
  /** Optional authored minimap floorplans. */
  minimap?: MinimapData;
  /** Suggested sky/fx extras read by the client builder. */
  extras: {
    planet?: boolean;
    starfield?: boolean;
    overheadPipes?: boolean;
    snow?: boolean;
    embers?: boolean;
    reactor?: boolean;
    rain?: boolean;
    spores?: boolean;
    ash?: boolean;
  };
}

// --- helpers used by map definitions --------------------------------------

/** Solid block. */
export function S(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  style: BlockStyle = 'metal',
): MapBlock {
  return { x, y, z, w, h, d, style, solid: true };
}

/** Decorative (non-collidable) block. */
export function D(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  style: BlockStyle = 'trim',
  yaw = 0,
): MapBlock {
  return { x, y, z, w, h, d, style, solid: false, yaw };
}

export type Gap = [number, number];

/** Wall running along Z at fixed X, with doorway gaps expressed in Z. */
export function wallAlongZ(
  x: number,
  z0: number,
  z1: number,
  gaps: Gap[],
  height: number,
  thickness = 1,
  baseY = 0,
  style: BlockStyle = 'wall',
): MapBlock[] {
  return segments(z0, z1, gaps).map(([a, b]) =>
    S(x, baseY + height / 2, (a + b) / 2, thickness, height, b - a, style),
  );
}

/** Wall running along X at fixed Z, with doorway gaps expressed in X. */
export function wallAlongX(
  z: number,
  x0: number,
  x1: number,
  gaps: Gap[],
  height: number,
  thickness = 1,
  baseY = 0,
  style: BlockStyle = 'wall',
): MapBlock[] {
  return segments(x0, x1, gaps).map(([a, b]) =>
    S((a + b) / 2, baseY + height / 2, z, b - a, height, thickness, style),
  );
}

function segments(from: number, to: number, gaps: Gap[]): Gap[] {
  const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
  const out: Gap[] = [];
  let cursor = from;
  for (const [gs, ge] of sorted) {
    const s = Math.max(from, gs);
    const e = Math.min(to, ge);
    if (e <= cursor) continue;
    if (s > cursor) out.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < to) out.push([cursor, to]);
  return out;
}
