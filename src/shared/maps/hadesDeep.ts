import { MapDraft, rectLevel, yawToward } from './build';
import type { MapDefinition, MapPortal, MapRoom, SpawnPoint } from './types';

const d = new MapDraft();

// ---------------------------------------------------------------------------
// Shell: underground military silo, three levels deep.
// ---------------------------------------------------------------------------

d.wallZ('structure', -65, -50, 50, [], 16, 0, 2, 'concreteDark');
d.wallZ('structure', 65, -50, 50, [], 16, 0, 2, 'concreteDark');
d.wallX('structure', -50, -65, 65, [], 16, 0, 2, 'concreteDark');
d.wallX('structure', 50, -65, 65, [], 16, 0, 2, 'concreteDark');

d.floor('silo-core', 0, 0, 44, 44, 0, 'concrete');
d.floor('north-command', 0, -36, 130, 28, 0, 'floor');
d.floor('south-barracks', 0, 36, 130, 28, 0, 'floor');

// West arsenal floor split around the sub-level stairwell.
d.floor('west-arsenal', -57.5, 0, 15, 44, 0, 'floorAlt');
d.floor('west-arsenal', -32, 0, 20, 44, 0, 'floorAlt');
d.floor('west-arsenal', -46, -13.5, 8, 17, 0, 'floorAlt');
d.floor('west-arsenal', -46, 13.5, 8, 17, 0, 'floorAlt');
d.floor('west-arsenal', -46, 4.25, 8, 1.5, 0, 'floorAlt');
d.stairs('west-arsenal', -46, -5, 1, 'z', 8, -4.2, 0, 10, 'grating');

d.floor('east-reactor', 57.5, 0, 15, 44, 0, 'floorAlt');
d.floor('east-reactor', 32, 0, 20, 44, 0, 'floorAlt');
d.floor('east-reactor', 46, -13.5, 8, 17, 0, 'floorAlt');
d.floor('east-reactor', 46, 13.5, 8, 17, 0, 'floorAlt');
d.floor('east-reactor', 46, 4.25, 8, 1.5, 0, 'floorAlt');
d.stairs('east-reactor', 46, -5, 1, 'z', 8, -4.2, 0, 10, 'grating');

// Sub-level service ring (level -1).
d.floor('sub-level', 0, 0, 100, 16, -4.2, 'concreteDark');
d.wallZ('sub-level', -50, -8, 8, [], 3.2, -4.2, 1, 'concreteDark');
d.wallZ('sub-level', 50, -8, 8, [], 3.2, -4.2, 1, 'concreteDark');
d.wallX('sub-level', -8, -50, 50, [], 3.2, -4.2, 1, 'concreteDark');
d.wallX('sub-level', 8, -50, 50, [], 3.2, -4.2, 1, 'concreteDark');

// Roofs; the silo mouth stays open to the burning sky.
d.add('structure', 0, 13.8, -36, 130, 0.4, 28, 'darkMetal');
d.add('structure', 0, 13.8, 36, 130, 0.4, 28, 'darkMetal');
d.add('structure', -43.5, 13.8, 0, 43, 0.4, 44, 'darkMetal');
d.add('structure', 43.5, 13.8, 0, 43, 0.4, 44, 'darkMetal');

// ---------------------------------------------------------------------------
// Dividers
// ---------------------------------------------------------------------------

d.wallZ('structure', -22, -22, 22, [[-4, 4]], 13, 0, 1, 'concreteDark');
d.wallZ('structure', 22, -22, 22, [[-4, 4]], 13, 0, 1, 'concreteDark');
d.wallX('structure', -22, -22, 22, [[-6, 6]], 13, 0, 1, 'concreteDark');
d.wallX('structure', 22, -22, 22, [[-6, 6]], 13, 0, 1, 'concreteDark');

d.wallX('structure', -22, -65, -22, [[-38, -32]], 13, 0, 1, 'wallPanel');
d.wallX('structure', -22, 22, 65, [[32, 38]], 13, 0, 1, 'wallPanel');
d.wallX('structure', 22, -65, -22, [[-38, -32]], 13, 0, 1, 'wallPanel');
d.wallX('structure', 22, 22, 65, [[32, 38]], 13, 0, 1, 'wallPanel');

for (const [x, z, w] of [
  [0, -22, 12],
  [0, 22, 12],
  [-22, 0, 8],
  [22, 0, 8],
] as [number, number, number][]) {
  d.deco('structure', x, 6.4, z, w, 0.4, 1.8, 'warning');
}

// ---------------------------------------------------------------------------
// Silo core: central missile stack and gantry ring
// ---------------------------------------------------------------------------

d.add('silo-core', 0, 5, 0, 12, 10, 12, 'darkMetal');
d.add('silo-core', 0, 10.4, 0, 10, 0.8, 10, 'metal');
d.deco('silo-core', 0, 8.4, 0, 13.2, 0.5, 13.2, 'warning');
d.deco('silo-core', 0, 10.9, 0, 8, 0.4, 8, 'emissiveRed');
for (const [x, z] of [
  [-8, -8],
  [8, -8],
  [-8, 8],
  [8, 8],
]) {
  d.add('silo-core', x, 2.2, z, 1.4, 4.4, 1.4, 'concreteDark');
}
for (const z of [-14, 0, 14]) {
  d.deco('silo-core', -16, 0.08, z, 4, 0.1, 0.4, 'warning');
  d.deco('silo-core', 16, 0.08, z, 4, 0.1, 0.4, 'warning');
}

d.catwalk('silo-core', -18, 0, 4, 40);
d.catwalk('silo-core', 18, 0, 4, 40);
d.catwalk('silo-core', 0, -18, 36, 4);
d.catwalk('silo-core', 0, 18, 36, 4);
for (const [x, z] of [
  [-18, -18],
  [18, -18],
  [-18, 18],
  [18, 18],
]) {
  d.add('silo-core', x, 2.1, z, 0.8, 4.2, 0.8, 'darkMetal');
}
d.stairs('silo-core', -14, -8, -1, 'z', 4, 0, 4.2, 9, 'grating');
d.stairs('silo-core', 14, 8, 1, 'z', 4, 0, 4.2, 9, 'grating');
d.deco('silo-core', 0, 4.24, -18, 36, 0.06, 0.2, 'emissiveRed');
d.deco('silo-core', 0, 4.24, 18, 36, 0.06, 0.2, 'emissiveAmber');

// Silo floor cover.
for (const [x, z, w, h, dep] of [
  [-12, 12, 3, 1.8, 3],
  [12, -12, 3, 1.8, 3],
  [-13, -13, 2.4, 1.4, 2.4],
  [13, 13, 2.4, 1.4, 2.4],
] as [number, number, number, number, number][]) {
  d.add('silo-core', x, h / 2, z, w, h, dep, 'crate');
}

// ---------------------------------------------------------------------------
// North command bunker and south barracks
// ---------------------------------------------------------------------------

d.add('north-command', 0, 1.2, -30, 8, 2.4, 8, 'metal');
d.deco('north-command', 0, 2.55, -30, 8.4, 0.14, 8.4, 'warning');
for (const x of [-2.8, 2.8]) {
  d.add('north-command', x, 3.2, -30, 2, 1.2, 1.2, 'panel');
  d.deco('north-command', x, 3.84, -30, 1.8, 0.1, 1, 'emissiveRed');
}
for (const x of [-24, -16, 16, 24]) {
  d.add('north-command', x, 1.1, -44, 4, 2.2, 1.6, 'panel');
  d.deco('north-command', x, 2.26, -44, 3.6, 0.1, 1.4, 'emissiveCyan');
}
for (const x of [-52, -44, 44, 52]) {
  d.add('north-command', x, 1.6, -32, 3, 3.2, 3, 'darkMetal');
  d.deco('north-command', x, 3.26, -32, 2.8, 0.1, 2.8, 'emissiveAmber');
}

d.add('south-barracks', 0, 1.2, 30, 8, 2.4, 8, 'metal');
d.deco('south-barracks', 0, 2.55, 30, 8.4, 0.14, 8.4, 'warning');
for (const x of [-2.8, 2.8]) {
  d.add('south-barracks', x, 3.2, 30, 2, 1.2, 1.2, 'panel');
  d.deco('south-barracks', x, 3.84, 30, 1.8, 0.1, 1, 'emissiveAmber');
}
for (const x of [-30, -22, -14, 14, 22, 30]) {
  d.add('south-barracks', x, 0.55, 44, 5, 1.1, 2.4, 'white');
  d.add('south-barracks', x, 0.55, 40, 5, 1.1, 2.4, 'white');
}
for (const x of [-44, 44]) {
  d.add('south-barracks', x, 1.4, 34, 3, 2.8, 3, 'metal');
  d.deco('south-barracks', x, 2.86, 34, 2.8, 0.1, 2.8, 'emissiveOrange');
}
d.add('south-barracks', 0, 1.4, 46, 5, 2.8, 1.6, 'darkMetal');

// ---------------------------------------------------------------------------
// West arsenal and east reactor
// ---------------------------------------------------------------------------

for (const x of [-56, -50, -38, -32, -26]) {
  d.add('west-arsenal', x, 1.4, -18, 3, 2.8, 3, 'crate');
  d.add('west-arsenal', x, 1.4, 18, 3, 2.8, 3, 'crate');
}
for (const [x, z] of [
  [-56, -8],
  [-32, -8],
  [-56, 8],
  [-32, 8],
]) {
  d.add('west-arsenal', x, 1.5, z, 2.4, 3, 4, 'metal');
  d.deco('west-arsenal', x, 3.05, z, 2.2, 0.1, 3.8, 'emissiveOrange');
}
d.deco('west-arsenal', -46, 4.4, 0, 0.3, 8.8, 0.3, 'pipeMetal');

for (const [x, z] of [
  [56, -14],
  [56, 0],
  [56, 14],
  [32, -14],
  [32, 14],
]) {
  d.add('east-reactor', x, 2.4, z, 5, 4.8, 5, 'darkMetal');
  d.deco('east-reactor', x, 4.85, z, 4.4, 0.14, 4.4, 'emissiveRed');
}
for (const x of [38, 50]) {
  d.add('east-reactor', x, 1.2, 0, 3, 2.4, 6, 'pipeMetal');
  d.deco('east-reactor', x, 2.45, 0, 2.8, 0.1, 5.8, 'emissiveAmber');
}
d.add('east-reactor', 46, 1.6, -8, 2, 3.2, 2, 'metal');

// ---------------------------------------------------------------------------
// Sub-level service ring
// ---------------------------------------------------------------------------

for (const x of [-40, -26, -12, 12, 26, 40]) {
  d.add('sub-level', x, -3.0, -6.8, 1.4, 2.4, 1.4, 'pipeMetal');
  d.add('sub-level', x, -3.0, 6.8, 1.4, 2.4, 1.4, 'pipeMetal');
}
for (const z of [-5.5, 5.5]) {
  d.deco('sub-level', 0, -2.7, z, 96, 0.16, 0.16, 'pipeMetal');
}
d.deco('sub-level', 0, -2.9, 0, 96, 0.1, 0.4, 'emissiveAmber');
for (const [x, z] of [
  [-30, 0],
  [0, 0],
  [30, 0],
]) {
  d.add('sub-level', x, -3.5, z, 5, 1.4, 3, 'darkMetal');
  d.deco('sub-level', x, -2.75, z, 5.2, 0.1, 3.2, 'warning');
}

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number, number][] = [
  [-56, -40, 0],
  [56, -40, 0],
  [-56, 40, 0],
  [56, 40, 0],
  [0, -44, 0],
  [0, 44, 0],
  [-62, 0, 0],
  [62, 0, 0],
  [0, -14, 0],
  [0, 18, 4.2],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z, y]) => ({ x, y, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'silo-core', name: 'SILO CORE', minX: -22, maxX: 22, minY: 0, maxY: 16, minZ: -22, maxZ: 22, floor: 0 },
  { id: 'north-command', name: 'LAUNCH CONTROL', minX: -65, maxX: 65, minY: 0, maxY: 14, minZ: -50, maxZ: -22, floor: 0 },
  { id: 'south-barracks', name: 'BARRACKS', minX: -65, maxX: 65, minY: 0, maxY: 14, minZ: 22, maxZ: 50, floor: 0 },
  { id: 'west-arsenal', name: 'ARSENAL', minX: -65, maxX: -22, minY: 0, maxY: 14, minZ: -22, maxZ: 22, floor: 0 },
  { id: 'east-reactor', name: 'REACTOR', minX: 22, maxX: 65, minY: 0, maxY: 14, minZ: -22, maxZ: 22, floor: 0 },
  { id: 'sub-level', name: 'SERVICE LEVEL', minX: -50, maxX: 50, minY: -4.6, maxY: -1, minZ: -8, maxZ: 8, floor: -4.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -65, maxX: 65, minY: -5, maxY: 16, minZ: -50, maxZ: 50, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-silo-north', a: 'silo-core', b: 'north-command', x: 0, y: 0, z: -22, halfWidth: 6, height: 13 },
  { id: 'p-silo-south', a: 'silo-core', b: 'south-barracks', x: 0, y: 0, z: 22, halfWidth: 6, height: 13 },
  { id: 'p-silo-west', a: 'silo-core', b: 'west-arsenal', x: -22, y: 0, z: 0, halfWidth: 4, height: 13 },
  { id: 'p-silo-east', a: 'silo-core', b: 'east-reactor', x: 22, y: 0, z: 0, halfWidth: 4, height: 13 },
  { id: 'p-north-west', a: 'north-command', b: 'west-arsenal', x: -35, y: 0, z: -22, halfWidth: 3, height: 13 },
  { id: 'p-north-east', a: 'north-command', b: 'east-reactor', x: 35, y: 0, z: -22, halfWidth: 3, height: 13 },
  { id: 'p-south-west', a: 'south-barracks', b: 'west-arsenal', x: -35, y: 0, z: 22, halfWidth: 3, height: 13 },
  { id: 'p-south-east', a: 'south-barracks', b: 'east-reactor', x: 35, y: 0, z: 22, halfWidth: 3, height: 13 },
  { id: 'p-west-sub', a: 'west-arsenal', b: 'sub-level', x: -46, y: -2.6, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-east-sub', a: 'east-reactor', b: 'sub-level', x: 46, y: -2.6, z: 0, halfWidth: 4, height: 3.2 },
];

export const hadesDeep: MapDefinition = {
  id: 'hades-deep',
  version: 2,
  name: 'HADES DEEP',
  tagline: 'Silo Complex H-09 // launch authority revoked',
  description:
    'An underground military silo wrapped around a live missile stack. Raised command decks, arsenal rows, a reactor ring and a sub-level of service tunnels make the three-level silo a vertical ambush.',
  cssAccent: '#ff7a3a',
  theme: {
    name: 'hades-deep',
    fogColor: 0x120806,
    fogNear: 30,
    fogFar: 140,
    skyTop: 0x0a0403,
    skyBottom: 0x441305,
    ambientColor: 0x9a6a4a,
    ambientIntensity: 1.24,
    sunColor: 0xff9450,
    sunIntensity: 1.7,
    accent: 0xff7a3a,
    accent2: 0xff3b2f,
    ambientSound: 'hades',
  },
  blocks: d.blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0, z: 12 },
    { x: 18, y: 4.2, z: 0 },
    { x: 0, y: 2.4, z: -30 },
    { x: 0, y: 2.4, z: 30 },
    { x: -56, y: 0, z: -12 },
    { x: 60, y: 0, z: 0 },
  ],
  jumpPads: [
    { x: 0, y: 0, z: -40, radius: 1.6, vx: 0, vy: 11.5, vz: 10, color: 0xff7a3a },
    { x: 0, y: 0, z: 40, radius: 1.6, vx: 0, vy: 11.5, vz: -10, color: 0xff3b2f },
  ],
  bounds: { minX: -65.5, maxX: 65.5, minZ: -50.5, maxZ: 50.5 },
  killY: -24,
  rooms,
  portals,
  minimap: {
    levels: [
      rectLevel('SERVICE LEVEL', -4.6, -1, [[-50, -8, 50, 8], [-50, -5, -42, 5], [42, -5, 50, 5]], [
        { x: 0, z: 0, text: 'SERVICE TUNNEL' },
      ]),
      rectLevel(
        'MAIN LEVEL',
        -1,
        4,
        [
          [-22, -22, 22, 22],
          [-65, -50, 65, -22],
          [-65, 22, 65, 50],
          [-65, -22, -22, 22],
          [22, -22, 65, 22],
        ],
        [
          { x: 0, z: 0, text: 'SILO' },
          { x: 0, z: -36, text: 'LAUNCH CONTROL' },
          { x: 0, z: 36, text: 'BARRACKS' },
          { x: -44, z: 0, text: 'ARSENAL' },
          { x: 44, z: 0, text: 'REACTOR' },
        ],
      ),
      rectLevel('GANTRY', 4, 14, [[-20, -20, 20, -16], [-20, 16, 20, 20], [-20, -20, -16, 20], [16, -20, 20, 20]], [
        { x: 0, z: -18, text: 'GANTRY RING' },
      ]),
    ],
  },
  extras: { embers: true, ash: true },
};
