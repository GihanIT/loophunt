import { MapDraft, rectLevel, yawToward } from './build';
import type { MapDefinition, MapPortal, MapRoom, SpawnPoint } from './types';

const d = new MapDraft();

// ---------------------------------------------------------------------------
// Shell: three-deck station, hull broken open above the hangar.
// ---------------------------------------------------------------------------

d.wallZ('structure', -59, -44, 44, [], 16, 0, 2, 'shipHull');
d.wallZ('structure', 59, -44, 44, [], 16, 0, 2, 'shipHull');
d.wallX('structure', -44, -59, 59, [], 16, 0, 2, 'shipHull');
d.wallX('structure', 44, -59, 59, [], 16, 0, 2, 'shipHull');

// Main-deck floors.
d.floor('observation', 0, 0, 40, 32, 0, 'shipFloor');
d.floor('fore-hall', 0, -23, 40, 14, 0, 'floorAlt');
d.floor('bridge', 0, -37, 40, 14, 0, 'shipFloor');
d.floor('hangar', 0, 30, 40, 28, 0, 'floorAlt');
d.floor('cargo-a', -39.5, -27, 39, 34, 0, 'floor');
d.floor('cargo-b', -39.5, 27, 39, 34, 0, 'floor');
d.floor('lab', 39.5, -27, 39, 34, 0, 'floorAlt');
d.floor('medbay', 39.5, 27, 39, 34, 0, 'floorAlt');

// West corridor floor, split around the maintenance stairwell.
d.floor('west-corridor', -52.5, 0, 13, 20, 0, 'floor');
d.floor('west-corridor', -29, 0, 18, 20, 0, 'floor');
d.floor('west-corridor', -42, -7.5, 8, 5, 0, 'floor');
d.floor('west-corridor', -42, 7.5, 8, 5, 0, 'floor');
d.floor('west-corridor', -42, 4.25, 8, 1.5, 0, 'floor');
d.stairs('west-corridor', -42, -5, 1, 'z', 8, -4.2, 0, 10, 'grating');

// East corridor floor and stairwell.
d.floor('east-corridor', 52.5, 0, 13, 20, 0, 'floor');
d.floor('east-corridor', 29, 0, 18, 20, 0, 'floor');
d.floor('east-corridor', 42, -7.5, 8, 5, 0, 'floor');
d.floor('east-corridor', 42, 7.5, 8, 5, 0, 'floor');
d.floor('east-corridor', 42, 4.25, 8, 1.5, 0, 'floor');
d.stairs('east-corridor', 42, -5, 1, 'z', 8, -4.2, 0, 10, 'grating');

// Maintenance spine below deck (deck -1).
d.floor('maintenance', 0, 0, 100, 16, -4.2, 'grating');
d.wallZ('maintenance', -50, -8, 8, [], 3.2, -4.2, 1, 'shipHull');
d.wallZ('maintenance', 50, -8, 8, [], 3.2, -4.2, 1, 'shipHull');
d.wallX('maintenance', -8, -50, 50, [], 3.2, -4.2, 1, 'shipHull');
d.wallX('maintenance', 8, -50, 50, [], 3.2, -4.2, 1, 'shipHull');

// Roofs. The hangar stays open to the broken hull/night sky.
d.add('structure', -39.5, 13.8, 0, 39, 0.4, 88, 'darkMetal');
d.add('structure', 39.5, 13.8, 0, 39, 0.4, 88, 'darkMetal');
d.add('structure', 0, 13.8, -30, 40, 0.4, 28, 'darkMetal');
d.add('structure', 0, 13.2, 0, 40, 0.4, 32, 'shipHull');

// ---------------------------------------------------------------------------
// Room dividers, doorways and thresholds
// ---------------------------------------------------------------------------

d.wallZ('structure', -20, -16, 16, [[-4, 4]], 12, 0, 1, 'shipHull');
d.wallZ('structure', 20, -16, 16, [[-4, 4]], 12, 0, 1, 'shipHull');
d.wallX('structure', -16, -20, 20, [[-5, 5]], 12, 0, 1, 'shipHull');
d.wallX('structure', 16, -20, 20, [[-5, 5]], 12, 0, 1, 'shipHull');
d.wallX('structure', -30, -20, 20, [[-3, 3]], 12, 0, 1, 'wallPanel');

// Cargo/lab to fore-hall and bridge.
d.wallZ('structure', -20, -30, -16, [[-26, -20]], 12, 0, 1, 'wallPanel');
d.wallZ('structure', 20, -30, -16, [[-26, -20]], 12, 0, 1, 'wallPanel');
d.wallZ('structure', -20, -44, -30, [[-38, -32]], 12, 0, 1, 'shipHull');
d.wallZ('structure', 20, -44, -30, [[-38, -32]], 12, 0, 1, 'shipHull');

// Hangar side doors.
d.wallZ('structure', -20, 16, 44, [[32, 38]], 12, 0, 1, 'shipHull');
d.wallZ('structure', 20, 16, 44, [[32, 38]], 12, 0, 1, 'shipHull');

// Corridor walls to cargo/lab/medbay.
d.wallX('structure', -10, -59, -20, [[-38, -32]], 12, 0, 1, 'wallPanel');
d.wallX('structure', 10, -59, -20, [[-38, -32]], 12, 0, 1, 'wallPanel');
d.wallX('structure', -10, 20, 59, [[32, 38]], 12, 0, 1, 'wallPanel');
d.wallX('structure', 10, 20, 59, [[32, 38]], 12, 0, 1, 'wallPanel');

// Threshold trim.
for (const [x, z, w] of [
  [0, -16, 10],
  [0, 16, 10],
  [-20, 0, 8],
  [20, 0, 8],
  [0, -30, 6],
] as [number, number, number][]) {
  d.deco('structure', x, 6.2, z, w, 0.35, 1.7, 'trim');
}

// ---------------------------------------------------------------------------
// Observation deck: astrolabe dais, catwalks and stair access
// ---------------------------------------------------------------------------

d.add('observation', 0, 0.4, 0, 14, 0.8, 14, 'metal');
d.deco('observation', 0, 0.72, 0, 14.6, 0.18, 14.6, 'trim');
d.add('observation', 0, 2.9, 0, 4.4, 5, 4.4, 'darkMetal');
d.deco('observation', 0, 5.5, 0, 6.4, 0.12, 6.4, 'emissiveBlue');
d.deco('observation', 0, 6.4, 0, 2.6, 1.8, 2.6, 'energy');
for (const [x, z] of [
  [-5.5, -5.5],
  [5.5, -5.5],
  [-5.5, 5.5],
  [5.5, 5.5],
]) {
  d.add('observation', x, 0.75, z, 1.6, 1.5, 1.6, 'trim');
}

// Balcony strips north and south, plus support columns.
d.catwalk('observation', 0, -13.5, 32, 3);
d.catwalk('observation', 0, 13.5, 32, 3);
for (const [x, z] of [
  [-16, -13.5],
  [16, -13.5],
  [-16, 13.5],
  [16, 13.5],
  [-8, -13.5],
  [8, -13.5],
  [-8, 13.5],
  [8, 13.5],
]) {
  d.add('observation', x, 2.1, z, 0.6, 4.2, 0.6, 'darkMetal');
}
// Stair flights up from the deck to each balcony.
d.stairs('observation', -10, -4, -1, 'z', 4, 0, 4.2, 9, 'grating');
d.stairs('observation', 10, 4, 1, 'z', 4, 0, 4.2, 9, 'grating');

// Holographic star-map table.
for (const [x, z] of [
  [-12, 0],
  [12, 0],
]) {
  d.add('observation', x, 0.6, z, 2.4, 1.2, 2.4, 'panel');
  d.deco('observation', x, 1.26, z, 2.2, 0.1, 2.2, 'emissiveBlue');
}

// ---------------------------------------------------------------------------
// Fore hall and bridge
// ---------------------------------------------------------------------------

d.add('bridge', 0, 0.3, -37, 16, 0.6, 11, 'shipFloor');
d.deco('bridge', 0, 0.63, -37, 16.4, 0.1, 11.4, 'emissiveBlue');
for (const x of [-5, 0, 5]) {
  d.add('bridge', x, 1.05, -39.5, 2.6, 1.5, 1.4, 'panel');
  d.deco('bridge', x, 1.85, -39.5, 2.4, 0.6, 0.1, 'emissiveCyan');
}
d.add('bridge', 0, 1.4, -34.5, 3, 2.8, 1.6, 'darkMetal');
d.deco('bridge', 0, 2.85, -34.5, 3.2, 0.1, 1.8, 'emissiveRed');
// Forward viewport.
d.deco('bridge', 0, 8.2, -42.9, 30, 8.4, 0.2, 'glassDark');

d.add('fore-hall', 0, 1.0, -23, 16, 2, 1.2, 'darkMetal');
d.deco('fore-hall', 0, 2.05, -23, 16.2, 0.1, 1.4, 'warning');
for (const x of [-15, 15]) {
  d.add('fore-hall', x, 1.1, -23, 2.2, 2.2, 2.2, 'crate');
}

// ---------------------------------------------------------------------------
// Hangar: open deck, gantry, cargo and reception of the jump pad
// ---------------------------------------------------------------------------

d.catwalk('hangar', -17, 30, 5, 26);
d.catwalk('hangar', 17, 30, 5, 26);
d.catwalk('hangar', 0, 41.5, 30, 4);
for (const [x, z] of [
  [-17, 20],
  [17, 20],
  [-17, 30],
  [17, 30],
  [-17, 40],
  [17, 40],
]) {
  d.add('hangar', x, 2.1, z, 0.7, 4.2, 0.7, 'darkMetal');
}
// Gantry overlook rail-threshold glow.
d.deco('hangar', -17, 4.24, 30, 0.3, 0.06, 25, 'emissiveBlue');
d.deco('hangar', 17, 4.24, 30, 0.3, 0.06, 25, 'emissiveBlue');
d.deco('hangar', 0, 4.24, 41.5, 33, 0.06, 0.3, 'emissiveBlue');

// Cargo containers and launch equipment on the hangar floor.
for (const [x, z, w, h, dep] of [
  [-13, 22, 5, 3, 3],
  [10, 24, 6, 3.6, 3],
  [-8, 38, 6, 2.8, 3],
  [12, 37, 4, 2.4, 4],
  [-4, 20, 4, 2, 4],
] as [number, number, number, number, number][]) {
  d.add('hangar', x, h / 2, z, w, h, dep, 'crate');
}
d.add('hangar', 0, 1.4, 34, 2.2, 2.8, 2.2, 'darkMetal');
d.deco('hangar', 0, 2.85, 34, 2.4, 0.1, 2.4, 'emissiveAmber');
// Hull breach: open roof and a glass edge at the aft wall.
d.deco('structure', 0, 8.5, 43.8, 34, 11, 0.2, 'glassDark');
d.deco('hangar', 0, 11.9, 38, 34, 0.4, 0.5, 'warning');

// ---------------------------------------------------------------------------
// Cargo bays, lab and medbay
// ---------------------------------------------------------------------------

for (const [x, z, w, h, dep, style] of [
  [-50, -18, 6, 3, 4, 'crate'],
  [-42, -35, 4, 2.4, 4, 'crate'],
  [-30, -12, 5, 3.2, 3, 'metal'],
  [-52, -30, 3, 1.8, 3, 'crate'],
  [-36, -22, 3.6, 2.2, 3.6, 'crate'],
] as [number, number, number, number, number, 'crate' | 'metal'][]) {
  d.add('cargo-a', x, h / 2, z, w, h, dep, style);
}
for (const [x, z, w, h, dep, style] of [
  [-50, 18, 6, 3, 4, 'crate'],
  [-42, 35, 4, 2.6, 4, 'crate'],
  [-30, 12, 5, 3.2, 3, 'metal'],
  [-52, 31, 3, 1.8, 3, 'crate'],
  [-36, 22, 3.6, 2.2, 3.6, 'crate'],
] as [number, number, number, number, number, 'crate' | 'metal'][]) {
  d.add('cargo-b', x, h / 2, z, w, h, dep, style);
}

// Lab benches and specimen tanks.
for (const [x, z] of [
  [28, -36],
  [36, -30],
  [46, -36],
  [52, -22],
]) {
  d.add('lab', x, 1.1, z, 3.2, 2.2, 2.2, 'metal');
  d.add('lab', x, 2.55, z, 2.2, 0.9, 1.6, 'emissiveCyan');
}
for (const [x, z] of [
  [30, -18],
  [50, -34],
]) {
  d.add('lab', x, 2.4, z, 2.6, 4.8, 2.6, 'glassDark');
  d.add('lab', x, 2.6, z, 1.4, 3.6, 1.4, 'energy');
}
// Medbay beds and scanner.
for (const z of [-4, 4]) {
  d.add('medbay', 30, 0.55, 27 + z, 5, 1.1, 2.2, 'white');
  d.add('medbay', 36, 0.55, 27 + z, 3, 1.1, 2.2, 'white');
}
d.add('medbay', 44, 2.3, 27, 3, 4.6, 3, 'white');
d.add('medbay', 44, 2.6, 27, 1.6, 3.4, 1.6, 'energy');
for (const [x, z] of [
  [26, 34],
  [38, 38],
  [50, 30],
]) {
  d.add('medbay', x, 1.2, z, 2.4, 2.4, 2.4, 'metal');
}

// ---------------------------------------------------------------------------
// Corridors and maintenance spine
// ---------------------------------------------------------------------------

for (const x of [-52, -44, -34, -26]) {
  for (const z of [-8, 8]) {
    d.add('west-corridor', x, 0.6, z, 2.2, 1.2, 1.2, 'panel');
  }
}
for (const x of [26, 34, 44, 52]) {
  for (const z of [-8, 8]) {
    d.add('east-corridor', x, 0.6, z, 2.2, 1.2, 1.2, 'panel');
  }
}
d.deco('west-corridor', -41, 5.4, 0, 0.25, 10.8, 0.25, 'pipeMetal');
d.deco('east-corridor', 41, 5.4, 0, 0.25, 10.8, 0.25, 'pipeMetal');

// Maintenance spine: reactor conduits, ribs and cover.
for (const x of [-44, -30, -16, 16, 30, 44]) {
  d.add('maintenance', x, -2.4, -6.8, 1.2, 3.2, 1.2, 'pipeMetal');
  d.add('maintenance', x, -2.4, 6.8, 1.2, 3.2, 1.2, 'pipeMetal');
}
for (const z of [-5.5, 5.5]) {
  d.deco('maintenance', 0, -2.6, z, 96, 0.16, 0.16, 'pipeMetal');
}
d.deco('maintenance', 0, -2.9, 0, 96, 0.1, 0.5, 'emissiveBlue');
d.add('maintenance', -20, -3.4, 0, 6, 1.6, 4, 'darkMetal');
d.add('maintenance', 20, -3.4, 0, 6, 1.6, 4, 'darkMetal');
d.deco('maintenance', -20, -2.55, 0, 6.2, 0.1, 4.2, 'warning');
d.deco('maintenance', 20, -2.55, 0, 6.2, 0.1, 4.2, 'warning');

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number, number][] = [
  [-50, -36, 0],
  [54, -36, 0],
  [-50, 36, 0],
  [50, 36, 0],
  [-12, -38, 0],
  [0, 40, 0],
  [-30, 0, 0],
  [30, 0, 0],
  [0, -10, 0],
  [-10, 13, 4.2],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z, y]) => ({ x, y, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'observation', name: 'OBSERVATION', minX: -20, maxX: 20, minY: 0, maxY: 14, minZ: -16, maxZ: 16, floor: 0 },
  { id: 'fore-hall', name: 'FORECASTLE', minX: -20, maxX: 20, minY: 0, maxY: 14, minZ: -30, maxZ: -16, floor: 0 },
  { id: 'bridge', name: 'BRIDGE', minX: -20, maxX: 20, minY: 0, maxY: 12, minZ: -44, maxZ: -30, floor: 0 },
  { id: 'hangar', name: 'HANGAR DECK', minX: -20, maxX: 20, minY: 0, maxY: 13, minZ: 16, maxZ: 44, floor: 0 },
  { id: 'cargo-a', name: 'CARGO RING A', minX: -59, maxX: -20, minY: 0, maxY: 13, minZ: -44, maxZ: -10, floor: 0 },
  { id: 'cargo-b', name: 'CARGO RING B', minX: -59, maxX: -20, minY: 0, maxY: 13, minZ: 10, maxZ: 44, floor: 0 },
  { id: 'lab', name: 'SCIENCE LAB', minX: 20, maxX: 59, minY: 0, maxY: 13, minZ: -44, maxZ: -10, floor: 0 },
  { id: 'medbay', name: 'MED BAY', minX: 20, maxX: 59, minY: 0, maxY: 13, minZ: 10, maxZ: 44, floor: 0 },
  { id: 'west-corridor', name: 'PORT SPINE', minX: -59, maxX: -20, minY: 0, maxY: 12, minZ: -10, maxZ: 10, floor: 0 },
  { id: 'east-corridor', name: 'STARBOARD SPINE', minX: 20, maxX: 59, minY: 0, maxY: 12, minZ: -10, maxZ: 10, floor: 0 },
  { id: 'maintenance', name: 'MAINTENANCE', minX: -50, maxX: 50, minY: -4.6, maxY: -1, minZ: -8, maxZ: 8, floor: -4.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -59, maxX: 59, minY: -5, maxY: 16, minZ: -44, maxZ: 44, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-obs-fore', a: 'observation', b: 'fore-hall', x: 0, y: 0, z: -16, halfWidth: 5, height: 12 },
  { id: 'p-obs-hangar', a: 'observation', b: 'hangar', x: 0, y: 0, z: 16, halfWidth: 5, height: 12 },
  { id: 'p-obs-west', a: 'observation', b: 'west-corridor', x: -20, y: 0, z: 0, halfWidth: 4, height: 12 },
  { id: 'p-obs-east', a: 'observation', b: 'east-corridor', x: 20, y: 0, z: 0, halfWidth: 4, height: 12 },
  { id: 'p-fore-bridge', a: 'fore-hall', b: 'bridge', x: 0, y: 0, z: -30, halfWidth: 3, height: 12 },
  { id: 'p-fore-cargoa', a: 'fore-hall', b: 'cargo-a', x: -20, y: 0, z: -23, halfWidth: 3, height: 12 },
  { id: 'p-fore-lab', a: 'fore-hall', b: 'lab', x: 20, y: 0, z: -23, halfWidth: 3, height: 12 },
  { id: 'p-west-cargoa', a: 'west-corridor', b: 'cargo-a', x: -38, y: 0, z: -10, halfWidth: 3, height: 12 },
  { id: 'p-west-cargob', a: 'west-corridor', b: 'cargo-b', x: -38, y: 0, z: 10, halfWidth: 3, height: 12 },
  { id: 'p-east-lab', a: 'east-corridor', b: 'lab', x: 38, y: 0, z: -10, halfWidth: 3, height: 12 },
  { id: 'p-east-med', a: 'east-corridor', b: 'medbay', x: 38, y: 0, z: 10, halfWidth: 3, height: 12 },
  { id: 'p-cargoa-bridge', a: 'cargo-a', b: 'bridge', x: -20, y: 0, z: -36, halfWidth: 3, height: 12 },
  { id: 'p-lab-bridge', a: 'lab', b: 'bridge', x: 20, y: 0, z: -36, halfWidth: 3, height: 12 },
  { id: 'p-cargob-hangar', a: 'cargo-b', b: 'hangar', x: -20, y: 0, z: 36, halfWidth: 3, height: 12 },
  { id: 'p-med-hangar', a: 'medbay', b: 'hangar', x: 20, y: 0, z: 36, halfWidth: 3, height: 12 },
  { id: 'p-west-maintenance', a: 'west-corridor', b: 'maintenance', x: -42, y: -2.4, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-east-maintenance', a: 'east-corridor', b: 'maintenance', x: 42, y: -2.4, z: 0, halfWidth: 4, height: 3.2 },
];

export const orbitalRift: MapDefinition = {
  id: 'orbital-rift',
  version: 2,
  name: 'ORBITAL RIFT: KEPLER-9',
  tagline: 'Station Kepler-9 // hull breach in progress',
  description:
    'A broken observation station hanging over a gas giant. Three decks of glass sightlines, cargo rings, a recovery hangar and a maintenance spine make every recorded loop a long-range gamble.',
  cssAccent: '#8f9dff',
  theme: {
    name: 'orbital-rift',
    fogColor: 0x070b1a,
    fogNear: 58,
    fogFar: 210,
    skyTop: 0x02030a,
    skyBottom: 0x1a0e35,
    ambientColor: 0x5f74c8,
    ambientIntensity: 1.24,
    sunColor: 0x9db8ff,
    sunIntensity: 2.05,
    accent: 0x7a8dff,
    accent2: 0xb768ff,
    ambientSound: 'orbital',
  },
  blocks: d.blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0.8, z: 5 },
    { x: 0, y: 4.2, z: -13.5 },
    { x: 0, y: 0.6, z: -37 },
    { x: 0, y: 0, z: 26 },
    { x: 40, y: 0, z: -26 },
    { x: -44, y: 0, z: 26 },
  ],
  jumpPads: [
    { x: 0, y: 0, z: 20, radius: 1.8, vx: 0, vy: 13.4, vz: 7.5, color: 0x7a8dff },
    { x: -14, y: 0, z: 33, radius: 1.6, vx: 0, vy: 10.5, vz: 4.5, color: 0xb768ff },
  ],
  bounds: { minX: -59.5, maxX: 59.5, minZ: -44.5, maxZ: 44.5 },
  killY: -30,
  rooms,
  portals,
  minimap: {
    levels: [
      rectLevel('DECK -1', -5, -0.8, [[-50, -8, 50, 8], [-46, -5, -38, 5], [38, -5, 46, 5]], [
        { x: 0, z: 0, text: 'MAINTENANCE' },
      ]),
      rectLevel(
        'MAIN DECK',
        -0.8,
        4,
        [
          [-20, -16, 20, 16],
          [-20, -30, 20, -16],
          [-20, -44, 20, -30],
          [-20, 16, 20, 44],
          [-59, -44, -20, -10],
          [-59, 10, -20, 44],
          [20, -44, 59, -10],
          [20, 10, 59, 44],
          [-59, -10, -20, 10],
          [20, -10, 59, 10],
        ],
        [
          { x: 0, z: -37, text: 'BRIDGE' },
          { x: 0, z: 0, text: 'OBSERVATION' },
          { x: 0, z: 32, text: 'HANGAR' },
          { x: -40, z: -28, text: 'CARGO A' },
          { x: -40, z: 28, text: 'CARGO B' },
          { x: 40, z: -28, text: 'LAB' },
          { x: 40, z: 28, text: 'MED BAY' },
          { x: -40, z: 0, text: 'PORT' },
          { x: 40, z: 0, text: 'STARBOARD' },
        ],
      ),
      rectLevel('GANTRIES', 4, 13, [[-16, -15, 16, -12], [-16, 12, 16, 15], [-19.5, 17, -14.5, 43], [14.5, 17, 19.5, 43], [-15, 39.5, 15, 43.5]], [
        { x: 0, z: -13.5, text: 'BALCONY' },
        { x: 17, z: 30, text: 'GANTRY' },
      ]),
    ],
  },
  extras: { planet: true, starfield: true, reactor: true },
};
