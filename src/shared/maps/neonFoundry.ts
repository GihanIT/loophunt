import {
  wallAlongX,
  wallAlongZ,
  type BlockStyle,
  type Gap,
  type MapBlock,
  type MapDefinition,
  type MapPortal,
  type MapRoom,
  type SpawnPoint,
} from './types';

function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

const blocks: MapBlock[] = [];

function add(
  room: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  style: BlockStyle = 'metal',
  solid = true,
): MapBlock {
  const block: MapBlock = { x, y, z, w, h, d, style, solid, room };
  blocks.push(block);
  return block;
}

function deco(
  room: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  style: BlockStyle = 'trim',
  yaw = 0,
): MapBlock {
  const block: MapBlock = { x, y, z, w, h, d, style, solid: false, yaw, room };
  blocks.push(block);
  return block;
}

function tag(room: string, list: MapBlock[]): void {
  for (const block of list) {
    block.room = room;
    blocks.push(block);
  }
}

function floor(room: string, x: number, z: number, w: number, d: number, top = 0, style: BlockStyle = 'floor'): void {
  add(room, x, top - 0.5, z, w, 1, d, style);
}

function catwalk(room: string, x: number, z: number, w: number, d: number, top = 4.2): void {
  add(room, x, top - 0.2, z, w, 0.4, d, 'grating');
}

function wallZ(
  room: string,
  x: number,
  z0: number,
  z1: number,
  gaps: Gap[],
  height = 12,
  baseY = 0,
  thickness = 1,
  style: BlockStyle = 'wall',
): void {
  tag(room, wallAlongZ(x, z0, z1, gaps, height, thickness, baseY, style));
}

function wallX(
  room: string,
  z: number,
  x0: number,
  x1: number,
  gaps: Gap[],
  height = 12,
  baseY = 0,
  thickness = 1,
  style: BlockStyle = 'wall',
): void {
  tag(room, wallAlongX(z, x0, x1, gaps, height, thickness, baseY, style));
}

function stairsZ(
  room: string,
  x: number,
  zStart: number,
  dir: 1 | -1,
  width: number,
  baseY: number,
  topY: number,
  steps: number,
  style: BlockStyle = 'grating',
): void {
  const stepH = (topY - baseY) / steps;
  const depth = 0.9;
  for (let i = 0; i < steps; i++) {
    const top = baseY + stepH * (i + 1);
    const z = zStart + dir * (i + 0.5) * depth;
    add(room, x, (baseY + top) / 2, z, width, top - baseY, depth + 0.02, style);
  }
}

// ---------------------------------------------------------------------------
// Shell and floors
// ---------------------------------------------------------------------------

// Outer walls. The cargo bay keeps its roof open for a semi-outdoor vista.
wallZ('structure', -49, -39, 39, [], 14, 0, 2, 'concreteDark');
wallZ('structure', 49, -39, 39, [], 14, 0, 2, 'concreteDark');
wallX('structure', -39, -49, 49, [], 14, 0, 2, 'concreteDark');
wallX('structure', 39, -49, 49, [], 14, 0, 2, 'concreteDark');

floor('smelting', 0, -26, 96, 24, 0, 'floor');
floor('turbine', -16, 26, 64, 24, 0, 'floor');
floor('cargo', 32, 26, 32, 24, 0, 'floorAlt');
floor('crucible', 0, 0, 32, 28, 0, 'floorAlt');
floor('west-hall', -46, 0, 4, 28, 0, 'floor');
floor('west-hall', -27, 0, 22, 28, 0, 'floor');
floor('west-hall', -41, -9.5, 6, 9, 0, 'floorAlt');
floor('west-hall', -41, 9.5, 6, 9, 0, 'floorAlt');
floor('west-hall', -41, 4.25, 6, 1.5, 0, 'floorAlt');
floor('control', 27, 0, 22, 28, 0, 'floorAlt');
floor('control', 46, 0, 4, 28, 0, 'floor');
floor('control', 41, -9.5, 6, 9, 0, 'floorAlt');
floor('control', 41, 9.5, 6, 9, 0, 'floorAlt');
floor('control', 41, -4.25, 6, 1.5, 0, 'floorAlt');
floor('coolant', 0, 0, 88, 16, -3.2, 'floorAlt');

// Roofs. The cargo bay is intentionally open to the sky.
add('structure', 0, 13.8, -26, 96, 0.4, 24, 'darkMetal');
add('structure', -16, 12.8, 26, 64, 0.4, 24, 'darkMetal');
add('structure', 0, 13.8, -10, 32, 0.4, 8, 'darkMetal');
add('structure', 0, 13.8, 10, 32, 0.4, 8, 'darkMetal');
add('structure', -12, 13.8, 0, 8, 0.4, 12, 'darkMetal');
add('structure', 12, 13.8, 0, 8, 0.4, 12, 'darkMetal');
add('structure', -32, 9.8, 0, 32, 0.4, 28, 'darkMetal');
add('structure', 32, 9.8, 0, 32, 0.4, 28, 'darkMetal');

// ---------------------------------------------------------------------------
// Room dividers and doorways
// ---------------------------------------------------------------------------

// Crucible perimeter, with wide doors on all four sides.
wallZ('structure', -16, -14, 14, [[-3, 3]], 12, 0, 1, 'wallPanel');
wallZ('structure', 16, -14, 14, [[-3, 3]], 12, 0, 1, 'wallPanel');
wallX('structure', -14, -16, 16, [[-4, 4]], 12, 0, 1, 'wallPanel');
wallX('structure', 14, -16, 16, [[-4, 4]], 12, 0, 1, 'wallPanel');

// North and south bands.
wallX('structure', -14, -48, 48, [[-34, -28], [-4, 4], [28, 34]], 12, 0, 1, 'wall');
wallX('structure', 14, -48, 48, [[-34, -28], [-4, 4], [28, 34]], 12, 0, 1, 'wall');

// Cargo / turbine bulkhead.
wallZ('structure', 16, 14, 38, [[24, 30]], 12, 0, 1, 'wallPanel');

// Control room glass partition.
wallX('control', 0, 16, 48, [[28, 34]], 6, 0, 0.4, 'glassDark');

// Door frames and thresholds.
for (const [x, z] of [
  [0, -14],
  [0, 14],
  [16, 0],
  [-16, 0],
]) {
  deco('structure', x, 6.15, z, 9, 0.35, 1.6, 'trim');
}
for (const x of [-31, 31]) {
  deco('structure', x, 6.15, -14, 6.5, 0.35, 1.6, 'trim');
  deco('structure', x, 6.15, 14, 6.5, 0.35, 1.6, 'trim');
}

// ---------------------------------------------------------------------------
// Crucible: reactor island, catwalk ring, supports
// ---------------------------------------------------------------------------

add('crucible', 0, 4, 0, 10, 8, 10, 'darkMetal');
add('crucible', 0, 0.35, 0, 12, 0.7, 12, 'concreteDark');
for (const [x, z] of [
  [-7, 0],
  [7, 0],
  [0, -7],
  [0, 7],
]) {
  add('crucible', x, 1.8, z, 1.4, 3.6, 1.4, 'rust');
}
for (const [x, z] of [
  [-13, -13],
  [13, -13],
  [-13, 13],
  [13, 13],
]) {
  add('crucible', x, 2, z, 1.6, 4, 1.6, 'darkMetal');
}

catwalk('crucible', 0, -9.75, 26, 2.5);
catwalk('crucible', 0, 9.75, 26, 2.5);
catwalk('crucible', -11.75, 0, 2.5, 17);
catwalk('crucible', 11.75, 0, 2.5, 17);
catwalk('crucible', 0, -12.5, 4, 3);
catwalk('crucible', 0, 12.5, 4, 3);

// Catwalk supports.
for (const [x, z] of [
  [-11.75, -9.75],
  [11.75, -9.75],
  [-11.75, 9.75],
  [11.75, 9.75],
]) {
  add('crucible', x, 2, z, 0.7, 4, 0.7, 'darkMetal');
}

// Molten channels and rim lights.
deco('crucible', 0, 0.08, -6.8, 18, 0.08, 0.45, 'emissiveAmber');
deco('crucible', 0, 0.08, 6.8, 18, 0.08, 0.45, 'emissiveAmber');
deco('crucible', 0, 4.42, -9.75, 26, 0.06, 0.14, 'emissiveAmber');
deco('crucible', 0, 4.42, 9.75, 26, 0.06, 0.14, 'emissiveAmber');

// ---------------------------------------------------------------------------
// Smelting hall
// ---------------------------------------------------------------------------

add('smelting', -33, 2.6, -24, 9, 5.2, 9, 'rust');
add('smelting', 33, 2.6, -24, 9, 5.2, 9, 'rust');
add('smelting', 0, 1.8, -36, 11, 3.6, 2.4, 'concreteDark');
add('smelting', -16, 1.4, -34, 4, 2.8, 3, 'metal');
add('smelting', 18, 1.4, -34, 4, 2.8, 3, 'metal');
add('smelting', -16, 2, -22, 5, 4, 1.2, 'darkMetal');
add('smelting', 16, 2, -22, 5, 4, 1.2, 'darkMetal');
add('smelting', 0, 1.1, -20, 8, 2.2, 1.0, 'darkMetal');

catwalk('smelting', 0, -22, 4, 16);
catwalk('smelting', 0, -30, 56, 3.5);
catwalk('smelting', -24, -27, 3.4, 3);
stairsZ('smelting', -24, -18, -1, 3.4, 0, 4.2, 9, 'grating');
for (const x of [-30, 30]) {
  add('smelting', x, 2, -30, 0.8, 4, 0.8, 'darkMetal');
}

// Overhead crane runway and control platform.
add('smelting', 0, 8.2, -30, 10, 0.5, 6, 'metal');
deco('smelting', 0, 8.5, -30, 10.2, 0.06, 6.2, 'warning');
for (const x of [-24, 24]) {
  add('smelting', x, 10.4, -30, 0.7, 0.7, 18, 'darkMetal');
  deco('smelting', x, 8.9, -30, 0.2, 3.2, 0.2, 'pipeMetal');
}

// Molten runnels and hazard edging.
for (const x of [-26, -10, 10, 26]) {
  deco('smelting', x, 0.06, -20, 0.5, 0.08, 10, 'emissiveAmber');
}
deco('smelting', 0, 4.42, -30, 56, 0.06, 0.14, 'emissiveAmber');

// Crates / cover.
for (const [x, z, w, h, d] of [
  [-40, -20, 3, 2, 3],
  [-24, -33, 3, 2.2, 3],
  [24, -33, 3, 2.2, 3],
  [40, -20, 3.4, 2, 3.4],
  [-8, -18, 2.4, 1.5, 2.4],
  [8, -18, 2.4, 1.5, 2.4],
]) {
  add('smelting', x, h / 2, z, w, h, d, 'crate');
}

// ---------------------------------------------------------------------------
// Turbine hall
// ---------------------------------------------------------------------------

add('turbine', -34, 2, 26, 10, 4, 9, 'darkMetal');
add('turbine', -8, 1.5, 34, 8, 3, 6, 'metal');
add('turbine', 4, 2.2, 24, 6, 4.4, 6, 'rust');
catwalk('turbine', -13, 30, 34, 3.5);
catwalk('turbine', 0, 25, 4, 16);
catwalk('turbine', -24, 27, 3.4, 3);
stairsZ('turbine', -24, 18, 1, 3.4, 0, 4.2, 9, 'grating');
for (const x of [-34, 4]) {
  add('turbine', x, 2, 30, 0.8, 4, 0.8, 'darkMetal');
}
deco('turbine', -13, 4.42, 30, 34, 0.06, 0.14, 'emissiveCyan');
for (const [x, z, w, h, d] of [
  [-42, 20, 3, 2, 3],
  [-42, 34, 3.2, 2.2, 3.2],
  [-16, 20, 2.6, 1.6, 2.6],
  [10, 34, 2.4, 1.4, 2.4],
]) {
  add('turbine', x, h / 2, z, w, h, d, 'crate');
}

// ---------------------------------------------------------------------------
// West hall and coolant access
// ---------------------------------------------------------------------------

stairsZ('west-hall', -41, -5, 1, 6, -3.2, 0, 10, 'grating');
for (const [x, z] of [
  [-44, -6],
  [-38, -6],
  [-44, 6],
  [-38, 6],
]) {
  add('west-hall', x, -1.6, z, 0.7, 3.2, 0.7, 'pipeMetal');
}
add('west-hall', -30, 1.2, -8, 3, 2.4, 3, 'rust');
add('west-hall', -30, 1.2, 8, 3, 2.4, 3, 'rust');
add('west-hall', -22, 1.4, 0, 2.2, 2.8, 2.2, 'metal');
deco('west-hall', -41, 0.08, 4.6, 6, 0.08, 0.2, 'warning');
deco('west-hall', -24, 3.2, 0, 0.2, 6.2, 0.2, 'pipeMetal');

// Basement stair rails.
for (const x of [-44.4, -37.6]) {
  for (let z = -5; z <= 5; z += 2.5) {
    deco('west-hall', x, -0.9, z, 0.12, 1.8, 0.12, 'trim');
  }
}

// ---------------------------------------------------------------------------
// Control block
// ---------------------------------------------------------------------------

stairsZ('control', 41, 5, -1, 6, -3.2, 0, 10, 'grating');
for (const [x, z] of [
  [44, -6],
  [38, -6],
  [44, 6],
  [38, 6],
]) {
  add('control', x, -1.6, z, 0.7, 3.2, 0.7, 'pipeMetal');
}
for (const z of [-10, -4, 4, 10]) {
  add('control', 22, 0.6, z, 2.6, 1.2, 1.4, 'panel');
  deco('control', 22, 1.25, z, 2.4, 0.8, 0.08, 'emissiveCyan');
}
for (const x of [32, 38, 44]) {
  add('control', x, 1.1, 10, 2.4, 2.2, 2.4, 'metal');
}
add('control', 34, 0.7, -10, 3.2, 1.4, 1.4, 'panel');
deco('control', 34, 1.45, -10, 3, 0.8, 0.08, 'emissiveLime');
deco('control', 41, -0.9, 0, 0.12, 1.8, 0.12, 'trim');
deco('control', 28, 3.2, 0, 0.2, 6.2, 0.2, 'pipeMetal');

// ---------------------------------------------------------------------------
// Cargo bay (semi-outdoor, open roof)
// ---------------------------------------------------------------------------

for (const [x, z, w, h, d, style] of [
  [24, 20, 6, 3, 3, 'rust'],
  [40, 20, 5, 2.6, 3, 'crate'],
  [28, 34, 6, 3.2, 3.2, 'crate'],
  [44, 33, 5, 2.8, 3, 'rust'],
  [34, 28, 4, 1.8, 4, 'metal'],
] as [number, number, number, number, number, BlockStyle][]) {
  add('cargo', x, h / 2, z, w, h, d, style);
}
for (const x of [20, 32, 46]) {
  add('cargo', x, 6, 20, 0.8, 12, 0.8, 'darkMetal');
}
deco('cargo', 32, 12.2, 26, 30, 0.4, 0.5, 'darkMetal');
deco('cargo', 32, 0.06, 38, 32, 0.08, 0.3, 'warning');
deco('cargo', 16.5, 6, 26, 0.1, 10, 24, 'glassDark');

// ---------------------------------------------------------------------------
// Basement coolant tunnels
// ---------------------------------------------------------------------------

wallZ('coolant', -44, -8, 8, [], 3, -3.2, 1, 'concreteDark');
wallZ('coolant', 44, -8, 8, [], 3, -3.2, 1, 'concreteDark');
wallX('coolant', -8, -44, 44, [], 3, -3.2, 1, 'concreteDark');
wallX('coolant', 8, -44, 44, [], 3, -3.2, 1, 'concreteDark');
for (const x of [-28, -14, 0, 14, 28]) {
  add('coolant', x, -1.8, -6.6, 0.8, 2.8, 0.8, 'pipeMetal');
  add('coolant', x, -1.8, 6.6, 0.8, 2.8, 0.8, 'pipeMetal');
  deco('coolant', x, -0.55, 0, 0.16, 0.16, 12, 'pipeMetal');
}
deco('coolant', 0, -0.6, 0, 80, 0.08, 0.18, 'emissiveCyan');
deco('coolant', -20, -1.4, 0, 2, 0.08, 10, 'emissiveRed');
deco('coolant', 20, -1.4, 0, 2, 0.08, 10, 'emissiveRed');

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number][] = [
  [-42, -34],
  [42, -34],
  [0, -32],
  [-44, 24],
  [0, 34],
  [-42, 10],
  [-42, -10],
  [28, 10],
  [40, 30],
  [0, 12],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z]) => ({ x, y: 0, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'crucible', name: 'CRUCIBLE', minX: -16, maxX: 16, minY: 0, maxY: 14, minZ: -14, maxZ: 14, floor: 0 },
  { id: 'smelting', name: 'SMELTING HALL', minX: -48, maxX: 48, minY: 0, maxY: 14, minZ: -38, maxZ: -14, floor: 0 },
  { id: 'turbine', name: 'TURBINE HALL', minX: -48, maxX: 16, minY: 0, maxY: 13, minZ: 14, maxZ: 38, floor: 0 },
  { id: 'cargo', name: 'LOADING BAY', minX: 16, maxX: 48, minY: 0, maxY: 13, minZ: 14, maxZ: 38, floor: 0 },
  { id: 'west-hall', name: 'COOLANT HALL', minX: -48, maxX: -16, minY: 0, maxY: 10, minZ: -14, maxZ: 14, floor: 0 },
  { id: 'control', name: 'CONTROL BLOCK', minX: 16, maxX: 48, minY: 0, maxY: 10, minZ: -14, maxZ: 14, floor: 0 },
  { id: 'coolant', name: 'COOLANT TUNNELS', minX: -44, maxX: 44, minY: -4, maxY: -0.4, minZ: -8, maxZ: 8, floor: -3.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -49, maxX: 49, minY: -4, maxY: 15, minZ: -39, maxZ: 39, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-crucible-smelting', a: 'crucible', b: 'smelting', x: 0, y: 0, z: -14, halfWidth: 4, height: 12 },
  { id: 'p-crucible-turbine', a: 'crucible', b: 'turbine', x: 0, y: 0, z: 14, halfWidth: 4, height: 12 },
  { id: 'p-crucible-control', a: 'crucible', b: 'control', x: 16, y: 0, z: 0, halfWidth: 3, height: 12 },
  { id: 'p-crucible-west', a: 'crucible', b: 'west-hall', x: -16, y: 0, z: 0, halfWidth: 3, height: 12 },
  { id: 'p-smelting-west', a: 'smelting', b: 'west-hall', x: -31, y: 0, z: -14, halfWidth: 3, height: 12 },
  { id: 'p-smelting-control', a: 'smelting', b: 'control', x: 31, y: 0, z: -14, halfWidth: 3, height: 12 },
  { id: 'p-turbine-west', a: 'turbine', b: 'west-hall', x: -31, y: 0, z: 14, halfWidth: 3, height: 12 },
  { id: 'p-turbine-cargo', a: 'turbine', b: 'cargo', x: 16, y: 0, z: 27, halfWidth: 3, height: 12 },
  { id: 'p-control-cargo', a: 'control', b: 'cargo', x: 31, y: 0, z: 14, halfWidth: 3, height: 12 },
  { id: 'p-west-coolant', a: 'west-hall', b: 'coolant', x: -41, y: -2, z: 0, halfWidth: 3, height: 3 },
  { id: 'p-control-coolant', a: 'control', b: 'coolant', x: 41, y: -2, z: 0, halfWidth: 3, height: 3 },
];

function minimapRect(level: 'basement' | 'ground' | 'catwalks'): { kind: 'polygon'; points: [number, number][] }[] {
  const rect = (x0: number, z0: number, x1: number, z1: number): { kind: 'polygon'; points: [number, number][] } => ({
    kind: 'polygon',
    points: [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
  });
  if (level === 'basement') {
    return [rect(-44, -8, 44, 8), rect(-45, -6, -37, 6), rect(37, -6, 45, 6)];
  }
  if (level === 'catwalks') {
    return [
      rect(-13, -11, 13, -8.5),
      rect(-13, 8.5, 13, 11),
      rect(-13, -11, -10.5, 11),
      rect(10.5, -11, 13, 11),
      rect(-2, -30, 2, -11),
      rect(-28, -31.75, 28, -28.25),
      rect(-2, 11, 2, 30),
      rect(-30, 28.25, 4, 31.75),
    ];
  }
  return [
    rect(-16, -14, 16, 14),
    rect(-48, -38, 48, -14),
    rect(-48, 14, 16, 38),
    rect(16, 14, 48, 38),
    rect(-48, -14, -16, 14),
    rect(16, -14, 48, 14),
  ];
}

export const neonFoundry: MapDefinition = {
  id: 'neon-foundry',
  version: 2,
  name: 'FOUNDRY ZERO',
  tagline: 'Helios Forge // reactor containment lost',
  description:
    'A three-level reactor foundry built around a dying star-core. Smelting catwalks overlook the crucible, coolant tunnels flank the control block, and the loading bay opens to the burning sky.',
  cssAccent: '#ff9b45',
  theme: {
    name: 'neon-foundry',
    fogColor: 0x0e0907,
    fogNear: 55,
    fogFar: 190,
    skyTop: 0x070a10,
    skyBottom: 0x3a1408,
    ambientColor: 0x817466,
    ambientIntensity: 1.16,
    sunColor: 0xffb070,
    sunIntensity: 1.95,
    accent: 0xff9a45,
    accent2: 0x4fe8ff,
    ambientSound: 'foundry',
  },
  blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0, z: 9.5 },
    { x: 0, y: 4.2, z: -9.75 },
    { x: 0, y: 4.2, z: -30 },
    { x: 0, y: 0, z: 30 },
    { x: 26, y: 0, z: 8 },
    { x: 24, y: 0, z: 28 },
  ],
  jumpPads: [
    { x: -24, y: 0, z: 34, radius: 1.6, vx: 0, vy: 13, vz: -7, color: 0xff8a3a },
    { x: 20, y: 0, z: 26, radius: 1.6, vx: 0, vy: 13, vz: -5, color: 0x37e6ff },
  ],
  bounds: { minX: -49.5, maxX: 49.5, minZ: -39.5, maxZ: 39.5 },
  killY: -12,
  rooms,
  portals,
  minimap: {
    levels: [
      {
        name: 'BASEMENT',
        minY: -4,
        maxY: -0.4,
        shapes: minimapRect('basement'),
        labels: [{ x: 0, z: 0, text: 'COOLANT' }],
      },
      {
        name: 'GROUND',
        minY: -0.4,
        maxY: 4,
        shapes: minimapRect('ground'),
        labels: [
          { x: 0, z: 0, text: 'CRUCIBLE' },
          { x: 0, z: -26, text: 'SMELTING' },
          { x: -16, z: 26, text: 'TURBINE' },
          { x: 32, z: 26, text: 'CARGO' },
          { x: -32, z: 0, text: 'COOLANT HALL' },
          { x: 32, z: 0, text: 'CONTROL' },
        ],
      },
      {
        name: 'CATWALKS',
        minY: 4,
        maxY: 13,
        shapes: minimapRect('catwalks'),
        labels: [
          { x: 0, z: -30, text: 'CRANE' },
          { x: -24, z: -24, text: 'STAIRS' },
        ],
      },
    ],
  },
  extras: { overheadPipes: true, embers: true, reactor: true },
};
