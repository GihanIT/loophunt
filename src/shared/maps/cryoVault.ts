import { MapDraft, rectLevel, yawToward } from './build';
import type { MapDefinition, MapPortal, MapRoom, SpawnPoint } from './types';

const d = new MapDraft();

// ---------------------------------------------------------------------------
// Shell: sealed black-site lab, three levels.
// ---------------------------------------------------------------------------

d.wallZ('structure', -49, -44, 44, [], 14, 0, 2, 'concreteDark');
d.wallZ('structure', 49, -44, 44, [], 14, 0, 2, 'concreteDark');
d.wallX('structure', -43, -49, 49, [], 14, 0, 2, 'concreteDark');
d.wallX('structure', 43, -49, 49, [], 14, 0, 2, 'concreteDark');

d.floor('north-lab', 0, -30, 98, 28, 0, 'white');
d.floor('quarantine', 0, 30, 98, 28, 0, 'white');
d.floor('cryo-chamber', 0, 0, 32, 32, 0, 'floorAlt');

// Cold-storage floor split around the sub-level stairwell.
d.floor('cold-storage', -46.5, 0, 5, 32, 0, 'floor');
d.floor('cold-storage', -26, 0, 20, 32, 0, 'floor');
d.floor('cold-storage', -40, -10.5, 8, 11, 0, 'floor');
d.floor('cold-storage', -40, 10.5, 8, 11, 0, 'floor');
d.floor('cold-storage', -40, 4.25, 8, 1.5, 0, 'floor');
d.stairs('cold-storage', -40, -5, 1, 'z', 8, -3.2, 0, 10, 'grating');

// Control floor split around its stairwell.
d.floor('control', 46.5, 0, 5, 32, 0, 'floorAlt');
d.floor('control', 26, 0, 20, 32, 0, 'floorAlt');
d.floor('control', 40, -10.5, 8, 11, 0, 'floorAlt');
d.floor('control', 40, 10.5, 8, 11, 0, 'floorAlt');
d.floor('control', 40, 4.25, 8, 1.5, 0, 'floorAlt');
d.stairs('control', 40, -5, 1, 'z', 8, -3.2, 0, 10, 'grating');

// Ice caverns below the chamber (level -1).
d.floor('caverns', 0, 0, 88, 16, -3.2, 'iceDark');
d.wallZ('caverns', -44, -8, 8, [], 3.2, -3.2, 1, 'ice');
d.wallZ('caverns', 44, -8, 8, [], 3.2, -3.2, 1, 'ice');
d.wallX('caverns', -8, -44, 44, [], 3.2, -3.2, 1, 'ice');
d.wallX('caverns', 8, -44, 44, [], 3.2, -3.2, 1, 'ice');

// Roofs and the chamber oculus.
d.add('structure', 0, 12.8, -30, 98, 0.4, 28, 'darkMetal');
d.add('structure', 0, 12.8, 30, 98, 0.4, 28, 'darkMetal');
d.add('structure', 0, 11.8, 0, 98, 0.4, 32, 'darkMetal');
d.deco('cryo-chamber', 0, 11.5, 0, 11, 0.2, 11, 'glassDark');

// ---------------------------------------------------------------------------
// Room dividers
// ---------------------------------------------------------------------------

d.wallZ('structure', -16, -16, 16, [[-4, 4]], 12, 0, 1, 'wallPanel');
d.wallZ('structure', 16, -16, 16, [[-4, 4]], 12, 0, 1, 'wallPanel');
d.wallX('structure', -16, -16, 16, [[-5, 5]], 12, 0, 1, 'wallPanel');
d.wallX('structure', 16, -16, 16, [[-5, 5]], 12, 0, 1, 'wallPanel');

d.wallX('structure', -16, -49, -16, [[-32, -26]], 12, 0, 1, 'wall');
d.wallX('structure', -16, 16, 49, [[26, 32]], 12, 0, 1, 'wall');
d.wallX('structure', 16, -49, -16, [[-32, -26]], 12, 0, 1, 'wall');
d.wallX('structure', 16, 16, 49, [[26, 32]], 12, 0, 1, 'wall');

for (const [x, z, w] of [
  [0, -16, 10],
  [0, 16, 10],
  [-16, 0, 8],
  [16, 0, 8],
] as [number, number, number][]) {
  d.deco('structure', x, 6.2, z, w, 0.35, 1.7, 'trim');
}

// ---------------------------------------------------------------------------
// Cryo chamber: reactor core, dais, balcony ring
// ---------------------------------------------------------------------------

d.add('cryo-chamber', 0, 0.25, 0, 13, 0.5, 13, 'white');
d.deco('cryo-chamber', 0, 0.53, 0, 13.4, 0.1, 13.4, 'emissiveCyan');
d.add('cryo-chamber', 0, 3.4, 0, 4, 6.8, 4, 'darkMetal');
d.add('cryo-chamber', 0, 1.2, 0, 5.6, 2.4, 5.6, 'ice');
for (const [x, z] of [
  [-4.8, -4.8],
  [4.8, -4.8],
  [-4.8, 4.8],
  [4.8, 4.8],
]) {
  d.add('cryo-chamber', x, 1.9, z, 1.2, 3.8, 1.2, 'ice');
}

d.catwalk('cryo-chamber', 0, -13.5, 28, 3);
d.catwalk('cryo-chamber', 0, 13.5, 28, 3);
d.catwalk('cryo-chamber', -13.5, 0, 3, 24);
d.catwalk('cryo-chamber', 13.5, 0, 3, 24);
for (const [x, z] of [
  [-13.5, -13.5],
  [13.5, -13.5],
  [-13.5, 13.5],
  [13.5, 13.5],
  [-13.5, 0],
  [13.5, 0],
]) {
  d.add('cryo-chamber', x, 2.1, z, 0.6, 4.2, 0.6, 'darkMetal');
}
d.stairs('cryo-chamber', -10, -4, -1, 'z', 4, 0, 4.2, 9, 'grating');
d.stairs('cryo-chamber', 10, 4, 1, 'z', 4, 0, 4.2, 9, 'grating');

// Cryo pod ring and lab benches inside the chamber.
for (const [x, z, ry] of [
  [-11, -7, 0.35],
  [11, 7, -0.35],
  [-8, 10, -0.2],
  [8, -10, 0.2],
] as [number, number, number][]) {
  d.add('cryo-chamber', x, 1.3, z, 2.2, 2.6, 3.4, 'white');
  d.deco('cryo-chamber', x, 2.62, z, 1.6, 0.1, 2.4, 'emissiveCyan', ry);
}

// ---------------------------------------------------------------------------
// North lab, quarantine and side rooms
// ---------------------------------------------------------------------------

for (const [x, z] of [
  [-38, -24],
  [-26, -24],
  [-14, -24],
  [14, -24],
  [26, -24],
  [38, -24],
]) {
  d.add('north-lab', x, 1.1, z, 4, 2.2, 2.4, 'white');
  d.deco('north-lab', x, 2.26, z, 3.6, 0.1, 2, 'emissiveBlue');
}
for (const [x, z] of [
  [-30, -38],
  [30, -38],
]) {
  d.add('north-lab', x, 2.4, z, 3.2, 4.8, 3.2, 'glassDark');
  d.add('north-lab', x, 2.6, z, 1.6, 3.6, 1.6, 'energy');
}
for (const [x, z] of [
  [-12, -39],
  [12, -39],
]) {
  d.add('north-lab', x, 1.4, z, 2.4, 2.8, 2.4, 'metal');
}

for (const [x, z] of [
  [-36, 24],
  [-24, 24],
  [-12, 24],
  [12, 24],
  [24, 24],
  [36, 24],
]) {
  d.add('quarantine', x, 0.55, z, 5, 1.1, 2.4, 'white');
}
for (const [x, z] of [
  [-30, 38],
  [30, 38],
]) {
  d.add('quarantine', x, 1.6, z, 3, 3.2, 3, 'glassDark');
  d.add('quarantine', x, 1.7, z, 1.4, 2.2, 1.4, 'energy');
}
d.add('quarantine', 0, 1.4, 39, 4, 2.8, 2, 'metal');
d.deco('quarantine', 0, 2.85, 39, 4.2, 0.1, 2.2, 'emissiveCyan');

// Cold storage: ice pillars and rack rows.
for (const [x, z, w, h, dep] of [
  [-46, -12, 2.4, 3.4, 2.4],
  [-30, -13, 3, 4.2, 2.2],
  [-20, -8, 2.2, 3, 2.2],
  [-34, 8, 2.6, 3.8, 2.6],
  [-22, 13, 2, 2.8, 2],
  [-46, 10, 2.4, 3.2, 2.4],
  [-24, -13, 2.2, 2.6, 1.6],
  [-20, 5, 2.2, 2.4, 2.2],
] as [number, number, number, number, number][]) {
  d.add('cold-storage', x, h / 2, z, w, h, dep, 'ice');
}
for (const x of [-34, -30, -26]) {
  d.add('cold-storage', x, 1.2, -2, 1.4, 2.4, 6, 'metal');
}

// Control: server racks, consoles and the containment board.
for (const x of [20, 27, 34, 44]) {
  d.add('control', x, 1.4, -13.5, 2.4, 2.8, 2, 'panel');
  d.deco('control', x, 2.86, -13.5, 2.2, 0.1, 1.8, 'emissiveCyan');
}
for (const x of [22, 30]) {
  d.add('control', x, 0.65, 8, 5, 1.3, 2.2, 'white');
  d.deco('control', x, 1.36, 8, 4.6, 0.1, 1.8, 'emissiveBlue');
}
d.add('control', 24, 2.2, -8.5, 3, 4.4, 1.2, 'darkMetal');
d.deco('control', 24, 4.05, -8.5, 2.8, 1.4, 0.14, 'emissiveRed');

// ---------------------------------------------------------------------------
// Ice caverns (level -1)
// ---------------------------------------------------------------------------

for (const x of [-36, -24, -12, 0, 12, 24, 36]) {
  d.add('caverns', x, -1.9, -6.8, 1.2, 2.6, 1.2, 'ice');
  d.add('caverns', x, -1.9, 6.8, 1.2, 2.6, 1.2, 'ice');
}
for (const [x, z, h] of [
  [-30, 0, 2.4],
  [-20, -4, 1.8],
  [-10, 3, 2.2],
  [8, -2, 2.6],
  [18, 4, 2],
  [30, -3, 2.2],
] as [number, number, number][]) {
  d.add('caverns', x, -3.2 + h / 2, z, 1.8, h, 1.8, 'ice');
}
for (const z of [-5, 5]) {
  d.deco('caverns', 0, -1.85, z, 84, 0.12, 0.12, 'pipeMetal');
}
d.deco('caverns', 0, -1.4, 0, 84, 0.08, 0.2, 'emissiveCyan');
d.deco('caverns', -28, -2.6, 0, 3, 0.08, 12, 'emissiveRed');

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number, number][] = [
  [-40, -36, 0],
  [40, -36, 0],
  [-40, 36, 0],
  [40, 36, 0],
  [0, -40, 0],
  [0, 41, 0],
  [-47, 0, 0],
  [47, 0, 0],
  [0, -10, 0],
  [0, 13.5, 4.2],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z, y]) => ({ x, y, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'cryo-chamber', name: 'CRYO CHAMBER', minX: -16, maxX: 16, minY: 0, maxY: 12, minZ: -16, maxZ: 16, floor: 0 },
  { id: 'north-lab', name: 'RESEARCH LAB', minX: -49, maxX: 49, minY: 0, maxY: 13, minZ: -43, maxZ: -16, floor: 0 },
  { id: 'quarantine', name: 'QUARANTINE', minX: -49, maxX: 49, minY: 0, maxY: 13, minZ: 16, maxZ: 43, floor: 0 },
  { id: 'cold-storage', name: 'COLD STORAGE', minX: -49, maxX: -16, minY: 0, maxY: 12, minZ: -16, maxZ: 16, floor: 0 },
  { id: 'control', name: 'CONTROL', minX: 16, maxX: 49, minY: 0, maxY: 12, minZ: -16, maxZ: 16, floor: 0 },
  { id: 'caverns', name: 'ICE CAVERNS', minX: -44, maxX: 44, minY: -3.6, maxY: -1, minZ: -8, maxZ: 8, floor: -3.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -49, maxX: 49, minY: -4, maxY: 14, minZ: -44, maxZ: 44, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-chamber-north', a: 'cryo-chamber', b: 'north-lab', x: 0, y: 0, z: -16, halfWidth: 5, height: 12 },
  { id: 'p-chamber-south', a: 'cryo-chamber', b: 'quarantine', x: 0, y: 0, z: 16, halfWidth: 5, height: 12 },
  { id: 'p-chamber-cold', a: 'cryo-chamber', b: 'cold-storage', x: -16, y: 0, z: 0, halfWidth: 4, height: 12 },
  { id: 'p-chamber-control', a: 'cryo-chamber', b: 'control', x: 16, y: 0, z: 0, halfWidth: 4, height: 12 },
  { id: 'p-north-cold', a: 'north-lab', b: 'cold-storage', x: -29, y: 0, z: -16, halfWidth: 3, height: 12 },
  { id: 'p-north-control', a: 'north-lab', b: 'control', x: 29, y: 0, z: -16, halfWidth: 3, height: 12 },
  { id: 'p-quar-cold', a: 'quarantine', b: 'cold-storage', x: -29, y: 0, z: 16, halfWidth: 3, height: 12 },
  { id: 'p-quar-control', a: 'quarantine', b: 'control', x: 29, y: 0, z: 16, halfWidth: 3, height: 12 },
  { id: 'p-cold-caverns', a: 'cold-storage', b: 'caverns', x: -40, y: -1.6, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-control-caverns', a: 'control', b: 'caverns', x: 40, y: -1.6, z: 0, halfWidth: 4, height: 3.2 },
];

export const cryoVault: MapDefinition = {
  id: 'cryo-vault',
  version: 2,
  name: 'CRYO VAULT: VESPER',
  tagline: 'Research site VESPER // seal status: compromised',
  description:
    'A frozen black-site lab folded into an ice cavern. Tight lab halls, a two-level cryo chamber and a sub-level of frozen tunnels turn every doorway into a prediction duel.',
  cssAccent: '#73e6ff',
  theme: {
    name: 'cryo-vault',
    fogColor: 0x0b1722,
    fogNear: 18,
    fogFar: 74,
    skyTop: 0x02060c,
    skyBottom: 0x0a1a26,
    ambientColor: 0x8fc9e8,
    ambientIntensity: 1.3,
    sunColor: 0xcfeaff,
    sunIntensity: 1.5,
    accent: 0x73e6ff,
    accent2: 0x9d7bff,
    ambientSound: 'cryo',
  },
  blocks: d.blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0.5, z: 5 },
    { x: 0, y: 4.2, z: -13.5 },
    { x: 0, y: 0, z: -36 },
    { x: 0, y: 0, z: 36 },
    { x: -24, y: 0, z: 10 },
    { x: 24, y: 0, z: -10 },
  ],
  jumpPads: [
    { x: 0, y: 0, z: 8, radius: 1.6, vx: 0, vy: 12.4, vz: 5.4, color: 0x73e6ff },
    { x: -18, y: 0, z: 34, radius: 1.5, vx: 0, vy: 11.5, vz: -5.5, color: 0x9d7bff },
  ],
  bounds: { minX: -49.5, maxX: 49.5, minZ: -43.5, maxZ: 43.5 },
  killY: -24,
  rooms,
  portals,
  minimap: {
    levels: [
      rectLevel('ICE CAVERNS', -3.6, -1, [[-44, -8, 44, 8], [-44, -5, -36, 5], [36, -5, 44, 5]], [
        { x: 0, z: 0, text: 'CAVERNS' },
      ]),
      rectLevel(
        'MAIN LEVEL',
        -1,
        4,
        [
          [-16, -16, 16, 16],
          [-49, -43, 49, -16],
          [-49, 16, 49, 43],
          [-49, -16, -16, 16],
          [16, -16, 49, 16],
        ],
        [
          { x: 0, z: 0, text: 'CRYO CORE' },
          { x: 0, z: -30, text: 'RESEARCH' },
          { x: 0, z: 30, text: 'QUARANTINE' },
          { x: -33, z: 0, text: 'COLD STORAGE' },
          { x: 33, z: 0, text: 'CONTROL' },
        ],
      ),
      rectLevel(
        'BALCONY',
        4,
        12,
        [
          [-14, -15, 14, -12],
          [-14, 12, 14, 15],
          [-15, -12, -12, 12],
          [12, -12, 15, 12],
        ],
        [{ x: 0, z: -13.5, text: 'OBSERVATION RING' }],
      ),
    ],
  },
  extras: { snow: true, reactor: true },
};
