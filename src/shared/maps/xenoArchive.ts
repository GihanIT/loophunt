import { MapDraft, rectLevel, yawToward } from './build';
import type { MapDefinition, MapPortal, MapRoom, SpawnPoint } from './types';

const d = new MapDraft();

// ---------------------------------------------------------------------------
// Shell: alien research archive, three levels.
// ---------------------------------------------------------------------------

d.wallZ('structure', -50, -42, 42, [], 15, 0, 2, 'alienRock');
d.wallZ('structure', 50, -42, 42, [], 15, 0, 2, 'alienRock');
d.wallX('structure', -42, -50, 50, [], 15, 0, 2, 'alienRock');
d.wallX('structure', 42, -50, 50, [], 15, 0, 2, 'alienRock');

d.floor('north-archive', 0, -30, 100, 24, 0, 'alienPanel');
d.floor('south-hangar', 0, 30, 100, 24, 0, 'alienPanel');
d.floor('xenolith-chamber', 0, 0, 36, 36, 0, 'alienRock');

// West labs floor split around the xenotunnel stairwell.
d.floor('west-labs', -46, 0, 8, 36, 0, 'alienPanel');
d.floor('west-labs', -26, 0, 16, 36, 0, 'alienPanel');
d.floor('west-labs', -38, -11.5, 8, 13, 0, 'alienPanel');
d.floor('west-labs', -38, 11.5, 8, 13, 0, 'alienPanel');
d.floor('west-labs', -38, 4.25, 8, 1.5, 0, 'alienPanel');
d.stairs('west-labs', -38, -5, 1, 'z', 8, -3.2, 0, 10, 'grating');

d.floor('east-containment', 46, 0, 8, 36, 0, 'alienPanel');
d.floor('east-containment', 26, 0, 16, 36, 0, 'alienPanel');
d.floor('east-containment', 38, -11.5, 8, 13, 0, 'alienPanel');
d.floor('east-containment', 38, 11.5, 8, 13, 0, 'alienPanel');
d.floor('east-containment', 38, 4.25, 8, 1.5, 0, 'alienPanel');
d.stairs('east-containment', 38, -5, 1, 'z', 8, -3.2, 0, 10, 'grating');

// Xenotunnels below the archive (level -1).
d.floor('xenotunnels', 0, 0, 88, 16, -3.2, 'alienRock');
d.wallZ('xenotunnels', -44, -8, 8, [], 3.2, -3.2, 1, 'alienRock');
d.wallZ('xenotunnels', 44, -8, 8, [], 3.2, -3.2, 1, 'alienRock');
d.wallX('xenotunnels', -8, -44, 44, [], 3.2, -3.2, 1, 'alienRock');
d.wallX('xenotunnels', 8, -44, 44, [], 3.2, -3.2, 1, 'alienRock');

// Roofs and the glow oculus above the monolith.
d.add('structure', 0, 12.8, -30, 100, 0.4, 24, 'darkMetal');
d.add('structure', 0, 12.8, 30, 100, 0.4, 24, 'darkMetal');
d.add('structure', 0, 11.8, 0, 100, 0.4, 36, 'darkMetal');
d.deco('xenolith-chamber', 0, 11.5, 0, 10, 0.2, 10, 'glassDark');

// ---------------------------------------------------------------------------
// Dividers
// ---------------------------------------------------------------------------

d.wallZ('structure', -18, -18, 18, [[-5, 5]], 13, 0, 1, 'alienRock');
d.wallZ('structure', 18, -18, 18, [[-5, 5]], 13, 0, 1, 'alienRock');
d.wallX('structure', -18, -18, 18, [[-6, 6]], 13, 0, 1, 'alienRock');
d.wallX('structure', 18, -18, 18, [[-6, 6]], 13, 0, 1, 'alienRock');

d.wallX('structure', -18, -50, -18, [[-36, -30]], 13, 0, 1, 'alienPanel');
d.wallX('structure', -18, 18, 50, [[30, 36]], 13, 0, 1, 'alienPanel');
d.wallX('structure', 18, -50, -18, [[-36, -30]], 13, 0, 1, 'alienPanel');
d.wallX('structure', 18, 18, 50, [[30, 36]], 13, 0, 1, 'alienPanel');

for (const [x, z, w] of [
  [0, -18, 12],
  [0, 18, 12],
  [-18, 0, 10],
  [18, 0, 10],
] as [number, number, number][]) {
  d.deco('structure', x, 6.4, z, w, 0.4, 1.8, 'emissiveLime');
}

// ---------------------------------------------------------------------------
// Xenolith chamber: monolith, dais, mezzanine
// ---------------------------------------------------------------------------

d.add('xenolith-chamber', 0, 0.2, 0, 12, 0.4, 12, 'alienPanel');
d.add('xenolith-chamber', 0, 3.8, 0, 5, 7.6, 5, 'alienRock');
d.deco('xenolith-chamber', 0, 6.8, 0, 6.4, 1.6, 6.4, 'energy');
d.deco('xenolith-chamber', 0, 8.1, 0, 3.2, 1, 3.2, 'emissiveLime');
d.deco('xenolith-chamber', 0, 0.42, 0, 12.4, 0.1, 12.4, 'emissiveViolet');
for (const [x, z] of [
  [-8, -8],
  [8, -8],
  [-8, 8],
  [8, 8],
]) {
  d.add('xenolith-chamber', x, 1.6, z, 1.6, 3.2, 1.6, 'alienRock');
  d.deco('xenolith-chamber', x, 3.3, z, 1.8, 0.1, 1.8, 'emissiveLime');
}

d.catwalk('xenolith-chamber', 0, -14.5, 32, 3);
d.catwalk('xenolith-chamber', 0, 14.5, 32, 3);
d.catwalk('xenolith-chamber', -14.5, 0, 3, 26);
d.catwalk('xenolith-chamber', 14.5, 0, 3, 26);
for (const [x, z] of [
  [-14.5, -14.5],
  [14.5, -14.5],
  [-14.5, 14.5],
  [14.5, 14.5],
]) {
  d.add('xenolith-chamber', x, 2.1, z, 0.7, 4.2, 0.7, 'alienRock');
}
d.stairs('xenolith-chamber', -10, -5, -1, 'z', 4, 0, 4.2, 9, 'grating');
d.stairs('xenolith-chamber', 10, 5, 1, 'z', 4, 0, 4.2, 9, 'grating');
d.deco('xenolith-chamber', 0, 4.24, -14.5, 32, 0.06, 0.2, 'emissiveLime');

// Specimen plinths in the chamber.
for (const [x, z] of [
  [-11, 0],
  [11, 0],
]) {
  d.add('xenolith-chamber', x, 0.9, z, 2.4, 1.8, 2.4, 'alienPanel');
  d.deco('xenolith-chamber', x, 1.85, z, 1.4, 0.8, 1.4, 'energy');
}

// ---------------------------------------------------------------------------
// North archive and south hangar
// ---------------------------------------------------------------------------

for (const z of [-38, -34, -26, -22]) {
  for (const x of [-44, -36, -28, -20, 20, 28, 36, 44]) {
    d.add('north-archive', x, 1.6, z, 6, 3.2, 2, 'alienPanel');
    d.deco('north-archive', x, 2.4, z + 1.05, 5.4, 0.1, 0.1, 'emissiveLime');
  }
}
d.add('north-archive', 0, 2.1, -38, 8, 0.2, 3.2, 'darkMetal');
d.deco('north-archive', 0, 2.26, -38, 8, 0.1, 3.2, 'emissiveViolet');
d.add('north-archive', 0, 1.2, -30, 10, 2.4, 6, 'metal');
d.deco('north-archive', 0, 2.45, -30, 10.4, 0.1, 6.4, 'warning');
for (const x of [-3.6, 3.6]) {
  d.add('north-archive', x, 3.2, -30, 1.8, 1.2, 1.2, 'panel');
  d.deco('north-archive', x, 3.84, -30, 1.6, 0.1, 1, 'emissiveLime');
}

d.add('south-hangar', 0, 1.2, 30, 10, 2.4, 6, 'metal');
d.deco('south-hangar', 0, 2.45, 30, 10.4, 0.1, 6.4, 'warning');
for (const x of [-3.6, 3.6]) {
  d.add('south-hangar', x, 3.2, 30, 1.8, 1.2, 1.2, 'panel');
  d.deco('south-hangar', x, 3.84, 30, 1.6, 0.1, 1, 'emissiveCyan');
}
for (const [x, z, w, h, dep] of [
  [-42, 34, 6, 3, 4],
  [-30, 38, 4, 2.4, 4],
  [30, 38, 4, 2.4, 4],
  [42, 34, 6, 3, 4],
  [-20, 38, 3, 2, 3],
  [20, 38, 3, 2, 3],
] as [number, number, number, number, number][]) {
  d.add('south-hangar', x, h / 2, z, w, h, dep, 'crate');
}
d.add('south-hangar', 38, 1.6, 24, 3.2, 3.2, 3.2, 'alienPanel');
d.add('south-hangar', -38, 1.6, 24, 3.2, 3.2, 3.2, 'alienPanel');
d.deco('south-hangar', 0, 9.8, 25, 80, 0.2, 0.2, 'emissiveCyan');

// ---------------------------------------------------------------------------
// West labs and east containment
// ---------------------------------------------------------------------------

for (const [x, z] of [
  [-46, -10],
  [-30, -10],
  [-46, 10],
  [-30, 10],
]) {
  d.add('west-labs', x, 1.1, z, 4.6, 2.2, 2.6, 'white');
  d.deco('west-labs', x, 2.26, z, 4.2, 0.1, 2.2, 'emissiveCyan');
}
for (const [x, z] of [
  [-40, -14],
  [-24, 14],
]) {
  d.add('west-labs', x, 2.4, z, 3.2, 4.8, 3.2, 'glassDark');
  d.add('west-labs', x, 2.6, z, 1.6, 3.6, 1.6, 'energy');
}
for (const [x, z] of [
  [-46, 0],
  [-30, -2],
]) {
  d.add('west-labs', x, 0.8, z, 2.6, 1.6, 2.6, 'alienRock');
  d.deco('west-labs', x, 1.65, z, 1.2, 0.6, 1.2, 'emissiveViolet');
}

for (const z of [-12, -4, 4, 12]) {
  d.add('east-containment', 44, 1.7, z, 6, 3.4, 0.8, 'darkMetal');
  d.add('east-containment', 27, 1.7, z, 6, 3.4, 0.8, 'darkMetal');
  d.deco('east-containment', 35.5, 1.7, z, 12, 3.2, 0.2, 'energy');
}
d.add('east-containment', 35.5, 0.9, -8, 3, 1.8, 3, 'alienPanel');
d.deco('east-containment', 35.5, 1.85, -8, 1.6, 0.8, 1.6, 'emissiveLime');
d.add('east-containment', 35.5, 0.9, 8, 3, 1.8, 3, 'alienPanel');
d.deco('east-containment', 35.5, 1.85, 8, 1.6, 0.8, 1.6, 'emissiveViolet');

// ---------------------------------------------------------------------------
// Xenotunnels
// ---------------------------------------------------------------------------

for (const x of [-36, -24, -12, 0, 12, 24, 36]) {
  d.add('xenotunnels', x, -1.9, -6.8, 1.2, 2.6, 1.2, 'alienRock');
  d.add('xenotunnels', x, -1.9, 6.8, 1.2, 2.6, 1.2, 'alienRock');
}
for (const [x, z, h] of [
  [-30, 0, 2.2],
  [-18, -4, 1.6],
  [-6, 3, 2.4],
  [6, -3, 2],
  [18, 4, 2.2],
  [30, 0, 1.8],
] as [number, number, number][]) {
  d.add('xenotunnels', x, -3.2 + h / 2, z, 1.8, h, 1.8, 'alienRock');
  d.deco('xenotunnels', x, -3.2 + h + 0.45, z, 1.2, 0.9, 1.2, 'emissiveLime');
}
d.deco('xenotunnels', 0, -1.5, 0, 84, 0.1, 0.4, 'emissiveViolet');
d.deco('xenotunnels', 0, -2.7, -5.5, 84, 0.14, 0.14, 'pipeMetal');
d.deco('xenotunnels', 0, -2.7, 5.5, 84, 0.14, 0.14, 'pipeMetal');

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number, number][] = [
  [-44, -40, 0],
  [44, -40, 0],
  [-44, 40, 0],
  [44, 40, 0],
  [0, -40, 0],
  [0, 40, 0],
  [-48, 6, 0],
  [44, 8, 0],
  [0, -10, 0],
  [0, 14.5, 4.2],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z, y]) => ({ x, y, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'xenolith-chamber', name: 'XENOLITH', minX: -18, maxX: 18, minY: 0, maxY: 13, minZ: -18, maxZ: 18, floor: 0 },
  { id: 'north-archive', name: 'ARCHIVE', minX: -50, maxX: 50, minY: 0, maxY: 13, minZ: -42, maxZ: -18, floor: 0 },
  { id: 'south-hangar', name: 'RECOVERY', minX: -50, maxX: 50, minY: 0, maxY: 13, minZ: 18, maxZ: 42, floor: 0 },
  { id: 'west-labs', name: 'SPECIMEN LABS', minX: -50, maxX: -18, minY: 0, maxY: 12, minZ: -18, maxZ: 18, floor: 0 },
  { id: 'east-containment', name: 'CONTAINMENT', minX: 18, maxX: 50, minY: 0, maxY: 12, minZ: -18, maxZ: 18, floor: 0 },
  { id: 'xenotunnels', name: 'XENOTUNNELS', minX: -44, maxX: 44, minY: -3.6, maxY: -1, minZ: -8, maxZ: 8, floor: -3.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -50, maxX: 50, minY: -4, maxY: 15, minZ: -42, maxZ: 42, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-xeno-north', a: 'xenolith-chamber', b: 'north-archive', x: 0, y: 0, z: -18, halfWidth: 6, height: 13 },
  { id: 'p-xeno-south', a: 'xenolith-chamber', b: 'south-hangar', x: 0, y: 0, z: 18, halfWidth: 6, height: 13 },
  { id: 'p-xeno-west', a: 'xenolith-chamber', b: 'west-labs', x: -18, y: 0, z: 0, halfWidth: 5, height: 13 },
  { id: 'p-xeno-east', a: 'xenolith-chamber', b: 'east-containment', x: 18, y: 0, z: 0, halfWidth: 5, height: 13 },
  { id: 'p-north-west', a: 'north-archive', b: 'west-labs', x: -33, y: 0, z: -18, halfWidth: 3, height: 13 },
  { id: 'p-north-east', a: 'north-archive', b: 'east-containment', x: 33, y: 0, z: -18, halfWidth: 3, height: 13 },
  { id: 'p-south-west', a: 'south-hangar', b: 'west-labs', x: -33, y: 0, z: 18, halfWidth: 3, height: 13 },
  { id: 'p-south-east', a: 'south-hangar', b: 'east-containment', x: 33, y: 0, z: 18, halfWidth: 3, height: 13 },
  { id: 'p-west-xenotunnels', a: 'west-labs', b: 'xenotunnels', x: -38, y: -1.6, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-east-xenotunnels', a: 'east-containment', b: 'xenotunnels', x: 38, y: -1.6, z: 0, halfWidth: 4, height: 3.2 },
];

export const xenoArchive: MapDefinition = {
  id: 'xeno-archive',
  version: 2,
  name: 'XENO ARCHIVE',
  tagline: 'Site KHEPRI // archive is awake',
  description:
    'An alien research archive built around a living xenolith. Shelf canyons in the archive, energy cells in containment and spore-lit xenotunnels below make the three levels feel grown rather than built.',
  cssAccent: '#b6ff5a',
  theme: {
    name: 'xeno-archive',
    fogColor: 0x0d1016,
    fogNear: 26,
    fogFar: 120,
    skyTop: 0x05060c,
    skyBottom: 0x161030,
    ambientColor: 0x7e8fa8,
    ambientIntensity: 1.3,
    sunColor: 0xb6d0ff,
    sunIntensity: 1.5,
    accent: 0xb6ff5a,
    accent2: 0xa05cff,
    ambientSound: 'xeno',
  },
  blocks: d.blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0.4, z: 5 },
    { x: 0, y: 4.2, z: -14.5 },
    { x: 0, y: 2.4, z: -30 },
    { x: 0, y: 2.4, z: 30 },
    { x: -40, y: 0, z: 10 },
    { x: 40, y: 0, z: -10 },
  ],
  jumpPads: [
    { x: 0, y: 0, z: -38, radius: 1.6, vx: 0, vy: 11.5, vz: 8, color: 0xb6ff5a },
    { x: 0, y: 0, z: 38, radius: 1.6, vx: 0, vy: 11.5, vz: -8, color: 0xa05cff },
  ],
  bounds: { minX: -50.5, maxX: 50.5, minZ: -42.5, maxZ: 42.5 },
  killY: -22,
  rooms,
  portals,
  minimap: {
    levels: [
      rectLevel('XENOTUNNELS', -3.6, -1, [[-44, -8, 44, 8], [-44, -5, -34, 5], [34, -5, 44, 5]], [
        { x: 0, z: 0, text: 'SPORE TUNNELS' },
      ]),
      rectLevel(
        'MAIN LEVEL',
        -1,
        4,
        [
          [-18, -18, 18, 18],
          [-50, -42, 50, -18],
          [-50, 18, 50, 42],
          [-50, -18, -18, 18],
          [18, -18, 50, 18],
        ],
        [
          { x: 0, z: 0, text: 'XENOLITH' },
          { x: 0, z: -30, text: 'ARCHIVE' },
          { x: 0, z: 30, text: 'RECOVERY' },
          { x: -34, z: 0, text: 'LABS' },
          { x: 34, z: 0, text: 'CONTAINMENT' },
        ],
      ),
      rectLevel('MEZZANINE', 4, 12, [[-16, -16, 16, -13], [-16, 13, 16, 16], [-16, -13, -13, 13], [13, -13, 16, 13]], [
        { x: 0, z: -14.5, text: 'MEZZANINE' },
      ]),
    ],
  },
  extras: { spores: true },
};
