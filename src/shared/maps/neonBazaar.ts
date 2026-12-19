import { MapDraft, rectLevel, yawToward } from './build';
import type { MapDefinition, MapPortal, MapRoom, SpawnPoint } from './types';

const d = new MapDraft();

// ---------------------------------------------------------------------------
// Shell: open-air market district, arcades east/west, under-market tunnels.
// ---------------------------------------------------------------------------

d.wallZ('structure', -54, -44, 44, [], 15, 0, 2, 'tileDark');
d.wallZ('structure', 54, -44, 44, [], 15, 0, 2, 'tileDark');
d.wallX('structure', -44, -54, 54, [], 15, 0, 2, 'tileDark');
d.wallX('structure', 44, -54, 54, [], 15, 0, 2, 'tileDark');

d.floor('plaza', 0, 0, 48, 44, 0, 'tile');
d.floor('north-market', 0, -33, 108, 22, 0, 'tileDark');
d.floor('south-docks', 0, 33, 108, 22, 0, 'tileDark');

// West arcade floor split around the under-market stairwell.
d.floor('west-arcade', -49, 0, 10, 44, 0, 'tile');
d.floor('west-arcade', -30, 0, 12, 44, 0, 'tile');
d.floor('west-arcade', -40, -12.5, 8, 15, 0, 'tile');
d.floor('west-arcade', -40, 12.5, 8, 15, 0, 'tile');
d.floor('west-arcade', -40, 4.25, 8, 1.5, 0, 'tile');
d.stairs('west-arcade', -40, -5, 1, 'z', 8, -3.2, 0, 10, 'grating');

// East arcade floor.
d.floor('east-arcade', 49, 0, 10, 44, 0, 'tileDark');
d.floor('east-arcade', 30, 0, 12, 44, 0, 'tileDark');
d.floor('east-arcade', 40, -12.5, 8, 15, 0, 'tileDark');
d.floor('east-arcade', 40, 12.5, 8, 15, 0, 'tileDark');
d.floor('east-arcade', 40, 4.25, 8, 1.5, 0, 'tileDark');
d.stairs('east-arcade', 40, -5, 1, 'z', 8, -3.2, 0, 10, 'grating');

// Under-market tunnels (level -1).
d.floor('under-market', 0, 0, 88, 16, -3.2, 'tileDark');
d.wallZ('under-market', -44, -8, 8, [], 3.2, -3.2, 1, 'tileDark');
d.wallZ('under-market', 44, -8, 8, [], 3.2, -3.2, 1, 'tileDark');
d.wallX('under-market', -8, -44, 44, [], 3.2, -3.2, 1, 'tileDark');
d.wallX('under-market', 8, -44, 44, [], 3.2, -3.2, 1, 'tileDark');

// Roofed arcades and market halls; the plaza stays open to the rain.
d.add('structure', -39, 10.8, 0, 30, 0.4, 44, 'darkMetal');
d.add('structure', 39, 10.8, 0, 30, 0.4, 44, 'darkMetal');
d.add('structure', 0, 11.8, -33, 108, 0.4, 22, 'darkMetal');
d.add('structure', 0, 11.8, 33, 108, 0.4, 22, 'darkMetal');

// ---------------------------------------------------------------------------
// Dividers and gates
// ---------------------------------------------------------------------------

d.wallX('structure', -22, -54, -24, [[-38, -32]], 12, 0, 1, 'tileDark');
d.wallX('structure', -22, -24, 24, [[-6, 6]], 12, 0, 1, 'tileDark');
d.wallX('structure', -22, 24, 54, [[32, 38]], 12, 0, 1, 'tileDark');
d.wallX('structure', 22, -54, -24, [[-38, -32]], 12, 0, 1, 'tileDark');
d.wallX('structure', 22, -24, 24, [[-6, 6]], 12, 0, 1, 'tileDark');
d.wallX('structure', 22, 24, 54, [[32, 38]], 12, 0, 1, 'tileDark');

// Plaza arcade frontage.
d.wallZ('structure', -24, -22, 22, [[-4, 4], [-16, -12], [12, 16]], 12, 0, 1, 'tile');
d.wallZ('structure', 24, -22, 22, [[-4, 4], [-16, -12], [12, 16]], 12, 0, 1, 'tile');

// Gate arches and neon thresholds.
for (const [x, z, w] of [
  [0, -22, 12],
  [0, 22, 12],
  [-35, -22, 6],
  [35, -22, 6],
  [-35, 22, 6],
  [35, 22, 6],
] as [number, number, number][]) {
  d.deco('structure', x, 6.4, z, w, 0.4, 1.8, 'emissiveViolet');
}

// ---------------------------------------------------------------------------
// Plaza: holo sign tower, market stalls, skybridges
// ---------------------------------------------------------------------------

d.add('plaza', 0, 0.3, 0, 10, 0.6, 10, 'tileDark');
d.add('plaza', 0, 3.2, 0, 4, 5.2, 4, 'darkMetal');
d.deco('plaza', 0, 5.9, 0, 5.4, 4.2, 5.4, 'emissiveViolet');
d.deco('plaza', 0, 8.2, 0, 2.4, 0.4, 2.4, 'emissiveCyan');
d.deco('plaza', 0, 0.62, 0, 10.4, 0.1, 10.4, 'emissiveCyan');

// Skybridges across the plaza with stair access.
d.catwalk('plaza', 0, -14, 52, 3, 4.2);
d.catwalk('plaza', 0, 14, 52, 3, 4.2);
for (const [x, z] of [
  [-22, -14],
  [22, -14],
  [-22, 14],
  [22, 14],
]) {
  d.add('plaza', x, 2.1, z, 0.8, 4.2, 0.8, 'darkMetal');
}
d.stairs('plaza', -8, -5, -1, 'z', 4, 0, 4.2, 9, 'grating');
d.stairs('plaza', 8, 5, 1, 'z', 4, 0, 4.2, 9, 'grating');
d.deco('plaza', 0, 4.24, -14, 52, 0.06, 0.2, 'emissiveViolet');
d.deco('plaza', 0, 4.24, 14, 52, 0.06, 0.2, 'emissiveCyan');

// Market stalls: solid counters with canopy awnings.
const stalls: [number, number, number][] = [
  [-14, -9, 0],
  [14, 9, 0],
  [-9, 14, 0.4],
  [9, -14, -0.4],
  [-17, 2, 0.2],
  [17, -2, -0.2],
];
for (const [x, z, ry] of stalls) {
  d.add('plaza', x, 0.55, z, 4.4, 1.1, 2.2, 'crate', true);
  d.deco('plaza', x, 2.9, z, 5.4, 0.16, 3.2, 'canopy', ry);
  for (const dx of [-2, 2]) {
    d.add('plaza', x + dx, 1.5, z, 0.16, 3, 0.16, 'trim');
  }
  d.deco('plaza', x, 1.2, z - 0.85, 3.6, 0.1, 0.1, 'emissiveAmber');
}

// Central plaza cover and crate islands.
for (const [x, z, w, h, dep] of [
  [-20, -18, 3, 1.6, 3],
  [20, 18, 3, 1.6, 3],
  [-6, 18, 2.4, 1.4, 2.4],
  [6, -18, 2.4, 1.4, 2.4],
] as [number, number, number, number, number][]) {
  d.add('plaza', x, h / 2, z, w, h, dep, 'crate');
}

// ---------------------------------------------------------------------------
// North market hall
// ---------------------------------------------------------------------------

for (const x of [-46, -36, -26, -10, 10, 26, 36, 46]) {
  const side = x < 0 ? -1 : 1;
  d.add('north-market', x, 0.6, -38, 6, 1.2, 2.6, 'crate');
  d.deco('north-market', x, 2.6, -38, 7, 0.14, 3.4, 'canopy', side * 0.08);
  d.deco('north-market', x, 1.34, -36.6, 5.4, 0.1, 0.1, 'emissiveCyan');
}
for (const x of [-30, -16, 16, 30]) {
  d.add('north-market', x, 1.4, -26, 2.2, 2.8, 2.2, 'panel');
  d.deco('north-market', x, 2.86, -26, 2, 0.1, 2, 'emissiveViolet');
}
d.deco('north-market', 0, 8.6, -35, 90, 0.25, 0.25, 'emissiveViolet');
d.deco('north-market', 0, 9.4, -27, 70, 0.2, 0.2, 'emissiveCyan');

// ---------------------------------------------------------------------------
// South docks
// ---------------------------------------------------------------------------

for (const [x, z, w, h, dep, style] of [
  [-42, 34, 7, 3.4, 4, 'crate'],
  [-30, 38, 5, 2.6, 4, 'crate'],
  [-18, 32, 4, 2, 4, 'metal'],
  [18, 32, 4, 2, 4, 'metal'],
  [30, 38, 5, 2.6, 4, 'crate'],
  [42, 34, 7, 3.4, 4, 'crate'],
  [-8, 40, 6, 3, 3, 'crate'],
] as [number, number, number, number, number, 'crate' | 'metal'][]) {
  d.add('south-docks', x, h / 2, z, w, h, dep, style);
}
for (const x of [-48, -24, 0, 24, 48]) {
  d.deco('south-docks', x, 8.4, 33, 0.3, 0.3, 18, 'pipeMetal');
}
d.deco('south-docks', 0, 0.06, 28, 96, 0.08, 0.3, 'warning');
d.add('south-docks', 0, 1.1, 24, 8, 2.2, 1, 'panel');
d.deco('south-docks', 0, 2.25, 24, 8, 0.1, 0.8, 'emissiveAmber');

// ---------------------------------------------------------------------------
// Arcades: upper walkways, shopfronts and neon
// ---------------------------------------------------------------------------

for (const sx of [-1, 1]) {
  const x0 = sx * 39;
  d.catwalk('west-arcade', sx * 26.5, 0, 5, 44);
  d.catwalk('west-arcade', sx * 51.5, 0, 5, 44);
  d.catwalk('west-arcade', sx * 39, -19.5, 30, 4);
  d.catwalk('west-arcade', sx * 39, 19.5, 30, 4);
  d.stairs('west-arcade', sx * 36, 9.4, 1, 'z', 4, 0, 4.2, 9, 'grating');
  for (const z of [-15, -6, 0, 6, 15]) {
    d.add('west-arcade', x0 + sx * 8, 1.6, z, 5, 3.2, 3, 'panel');
    d.deco('west-arcade', x0 + sx * 8 - sx * 2.55, 2.2, z, 0.1, 1.8, 2.2, 'emissiveCyan');
  }
  for (const z of [-12, 12]) {
    d.add('west-arcade', x0 - sx * 1, 1.1, z, 3.2, 2.2, 3.2, 'crate');
  }
  d.deco('west-arcade', x0, 7.4, 0, 0.3, 0.3, 40, 'emissiveViolet');
  d.deco('west-arcade', x0 + sx * 12, 5.2, 0, 0.3, 0.3, 40, 'emissiveCyan');
}
// Duplicate geometry under the east room id so the east arcade is culled.
for (const block of d.blocks) {
  if (block.room === 'west-arcade' && block.x > 20) block.room = 'east-arcade';
}

// ---------------------------------------------------------------------------
// Under-market: stalls, canal glow and service pipes
// ---------------------------------------------------------------------------

for (const x of [-34, -22, -8, 8, 22, 34]) {
  d.add('under-market', x, -2.4, -6.8, 1.2, 1.6, 1.2, 'pipeMetal');
  d.add('under-market', x, -2.4, 6.8, 1.2, 1.6, 1.2, 'pipeMetal');
}
d.add('under-market', -28, -2.5, 0, 4, 1.4, 3, 'crate');
d.add('under-market', 28, -2.5, 0, 4, 1.4, 3, 'crate');
d.deco('under-market', 0, -3.12, 0, 84, 0.12, 2.4, 'energy');
d.deco('under-market', 0, -1.9, 0, 84, 0.1, 0.2, 'emissiveViolet');

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number, number][] = [
  [-44, -34, 0],
  [44, -34, 0],
  [-50, 38, 0],
  [50, 38, 0],
  [0, -40, 0],
  [0, 40, 0],
  [-50, -10, 0],
  [50, -10, 0],
  [-12, 0, 0],
  [0, 14, 4.2],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z, y]) => ({ x, y, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'plaza', name: 'BAZAAR PLAZA', minX: -24, maxX: 24, minY: 0, maxY: 13, minZ: -22, maxZ: 22, floor: 0 },
  { id: 'north-market', name: 'NORTH MARKET', minX: -54, maxX: 54, minY: 0, maxY: 13, minZ: -44, maxZ: -22, floor: 0 },
  { id: 'south-docks', name: 'SOUTH DOCKS', minX: -54, maxX: 54, minY: 0, maxY: 13, minZ: 22, maxZ: 44, floor: 0 },
  { id: 'west-arcade', name: 'WEST ARCADE', minX: -54, maxX: -24, minY: 0, maxY: 12, minZ: -22, maxZ: 22, floor: 0 },
  { id: 'east-arcade', name: 'EAST ARCADE', minX: 24, maxX: 54, minY: 0, maxY: 12, minZ: -22, maxZ: 22, floor: 0 },
  { id: 'under-market', name: 'UNDER-MARKET', minX: -44, maxX: 44, minY: -3.6, maxY: -1, minZ: -8, maxZ: 8, floor: -3.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -54, maxX: 54, minY: -4, maxY: 15, minZ: -44, maxZ: 44, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-plaza-north', a: 'plaza', b: 'north-market', x: 0, y: 0, z: -22, halfWidth: 6, height: 12 },
  { id: 'p-plaza-south', a: 'plaza', b: 'south-docks', x: 0, y: 0, z: 22, halfWidth: 6, height: 12 },
  { id: 'p-plaza-west', a: 'plaza', b: 'west-arcade', x: -24, y: 0, z: 0, halfWidth: 4, height: 12 },
  { id: 'p-plaza-east', a: 'plaza', b: 'east-arcade', x: 24, y: 0, z: 0, halfWidth: 4, height: 12 },
  { id: 'p-plaza-west-n', a: 'plaza', b: 'west-arcade', x: -24, y: 0, z: -14, halfWidth: 2, height: 12 },
  { id: 'p-plaza-west-s', a: 'plaza', b: 'west-arcade', x: -24, y: 0, z: 14, halfWidth: 2, height: 12 },
  { id: 'p-plaza-east-n', a: 'plaza', b: 'east-arcade', x: 24, y: 0, z: -14, halfWidth: 2, height: 12 },
  { id: 'p-plaza-east-s', a: 'plaza', b: 'east-arcade', x: 24, y: 0, z: 14, halfWidth: 2, height: 12 },
  { id: 'p-north-west', a: 'north-market', b: 'west-arcade', x: -35, y: 0, z: -22, halfWidth: 3, height: 12 },
  { id: 'p-north-east', a: 'north-market', b: 'east-arcade', x: 35, y: 0, z: -22, halfWidth: 3, height: 12 },
  { id: 'p-south-west', a: 'south-docks', b: 'west-arcade', x: -35, y: 0, z: 22, halfWidth: 3, height: 12 },
  { id: 'p-south-east', a: 'south-docks', b: 'east-arcade', x: 35, y: 0, z: 22, halfWidth: 3, height: 12 },
  { id: 'p-west-undermarket', a: 'west-arcade', b: 'under-market', x: -40, y: -1.6, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-east-undermarket', a: 'east-arcade', b: 'under-market', x: 40, y: -1.6, z: 0, halfWidth: 4, height: 3.2 },
];

export const neonBazaar: MapDefinition = {
  id: 'neon-bazaar',
  version: 2,
  name: 'NEON BAZAAR',
  tagline: 'Vela District // curfew ended years ago',
  description:
    'A rain-slick cyberpunk market stacked three levels deep. Stalls and awnings break sightlines in the plaza, neon arcades ring the bazaar, and the under-market canals hide flanking routes.',
  cssAccent: '#ff5bd5',
  theme: {
    name: 'neon-bazaar',
    fogColor: 0x160a1a,
    fogNear: 24,
    fogFar: 110,
    skyTop: 0x05030a,
    skyBottom: 0x3a0e35,
    ambientColor: 0xa06a9e,
    ambientIntensity: 1.35,
    sunColor: 0xffa0e0,
    sunIntensity: 1.35,
    accent: 0xff4fd0,
    accent2: 0x37f0ff,
    ambientSound: 'bazaar',
  },
  blocks: d.blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0.6, z: 4 },
    { x: 0, y: 4.2, z: -14 },
    { x: 0, y: 0, z: -34 },
    { x: 0, y: 0, z: 34 },
    { x: -50, y: 0, z: 12 },
    { x: 50, y: 0, z: 12 },
  ],
  jumpPads: [
    { x: 0, y: 0, z: -18, radius: 1.6, vx: 0, vy: 12.4, vz: 5.4, color: 0xff4fd0 },
    { x: 0, y: 0, z: 18, radius: 1.6, vx: 0, vy: 12.4, vz: -5.4, color: 0x37f0ff },
  ],
  bounds: { minX: -54.5, maxX: 54.5, minZ: -44.5, maxZ: 44.5 },
  killY: -22,
  rooms,
  portals,
  minimap: {
    levels: [
      rectLevel('UNDER-MARKET', -3.6, -1, [[-44, -8, 44, 8], [-44, -5, -36, 5], [36, -5, 44, 5]], [
        { x: 0, z: 0, text: 'SERVICE CANAL' },
      ]),
      rectLevel(
        'STREET',
        -1,
        4,
        [
          [-24, -22, 24, 22],
          [-54, -44, 54, -22],
          [-54, 22, 54, 44],
          [-54, -22, -24, 22],
          [24, -22, 54, 22],
        ],
        [
          { x: 0, z: 0, text: 'PLAZA' },
          { x: 0, z: -33, text: 'NORTH MARKET' },
          { x: 0, z: 33, text: 'SOUTH DOCKS' },
          { x: -39, z: 0, text: 'WEST ARCADE' },
          { x: 39, z: 0, text: 'EAST ARCADE' },
        ],
      ),
      rectLevel('SKYBRIDGES', 4, 12, [[-26, -15.5, 26, -12.5], [-26, 12.5, 26, 15.5], [-54, -22, -29, 22], [29, -22, 54, 22]], [
        { x: 0, z: -14, text: 'SKYBRIDGE' },
        { x: -39, z: 0, text: 'ARCADE ROOF' },
      ]),
    ],
  },
  extras: { rain: true },
};
