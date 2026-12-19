import { MapDraft, rectLevel, yawToward } from './build';
import type { MapDefinition, MapPortal, MapRoom, SpawnPoint } from './types';

const d = new MapDraft();

// ---------------------------------------------------------------------------
// Shell: derelict capital ship, three decks, torn-open hangar.
// ---------------------------------------------------------------------------

d.wallZ('structure', -70, -35, 35, [], 16, 0, 2, 'shipHull');
d.wallZ('structure', 70, -35, 35, [], 16, 0, 2, 'shipHull');
d.wallX('structure', -35, -70, 70, [], 16, 0, 2, 'shipHull');
d.wallX('structure', 35, -70, 70, [], 16, 0, 2, 'shipHull');

d.floor('bridge', -60, 0, 20, 70, 0, 'shipFloor');
// Fore-hall floor split around the lower-deck stairwell.
d.floor('fore-hall', -48, 0, 4, 70, 0, 'floor');
d.floor('fore-hall', -37, 0, 2, 70, 0, 'floor');
d.floor('fore-hall', -42, -20, 8, 30, 0, 'floor');
d.floor('fore-hall', -42, 20, 8, 30, 0, 'floor');
d.floor('fore-hall', -42, 4.25, 8, 1.5, 0, 'floor');
d.stairs('fore-hall', -42, -5, 1, 'z', 8, -4.2, 0, 10, 'grating');

d.floor('spine', -8, 0, 56, 20, 0, 'shipFloor');
d.floor('port-battery', -8, -22.5, 56, 25, 0, 'floorAlt');
d.floor('starboard-battery', -8, 22.5, 56, 25, 0, 'floorAlt');

// Hangar deck split around its lower-deck stairwell.
d.floor('hangar', 21, 0, 2, 70, 0, 'shipFloor');
d.floor('hangar', 50, 0, 40, 70, 0, 'shipFloor');
d.floor('hangar', 26, -20, 8, 30, 0, 'shipFloor');
d.floor('hangar', 26, 20, 8, 30, 0, 'shipFloor');
d.floor('hangar', 26, 4.25, 8, 1.5, 0, 'shipFloor');
d.stairs('hangar', 26, -5, 1, 'z', 8, -4.2, 0, 10, 'grating');

// Lower deck (level -1).
d.floor('lower-spine', -30, 0, 40, 16, -4.2, 'grating');
d.floor('engine', 15, 0, 50, 16, -4.2, 'grating');
d.wallZ('lower-spine', -50, -8, 8, [], 3.2, -4.2, 1, 'shipHull');
d.wallZ('engine', 40, -8, 8, [], 3.2, -4.2, 1, 'shipHull');
d.wallX('lower-spine', -8, -50, -10, [], 3.2, -4.2, 1, 'shipHull');
d.wallX('lower-spine', 8, -50, -10, [], 3.2, -4.2, 1, 'shipHull');
d.wallX('engine', -8, -10, 40, [], 3.2, -4.2, 1, 'shipHull');
d.wallX('engine', 8, -10, 40, [], 3.2, -4.2, 1, 'shipHull');

// Roofs; the hangar tears open to space.
d.add('structure', -53, 12.8, 0, 34, 0.4, 70, 'darkMetal');
d.add('structure', -8, 12.8, 0, 56, 0.4, 70, 'darkMetal');

// ---------------------------------------------------------------------------
// Bulkheads and doorways
// ---------------------------------------------------------------------------

d.wallZ('structure', -50, -35, 35, [[-4, 4]], 13, 0, 1, 'shipHull');
d.wallZ('structure', -36, -35, 35, [[-4, 4], [-24, -18], [18, 24]], 13, 0, 1, 'shipHull');
d.wallZ('structure', 20, -35, 35, [[-4, 4], [-24, -18], [18, 24]], 13, 0, 1, 'shipHull');
d.wallX('structure', -10, -36, 20, [[-14, -8]], 13, 0, 1, 'shipHull');
d.wallX('structure', 10, -36, 20, [[8, 14]], 13, 0, 1, 'shipHull');

for (const [x, z, w] of [
  [-50, 0, 8],
  [-36, 0, 8],
  [-36, -21, 6],
  [-36, 21, 6],
  [20, 0, 8],
  [20, -21, 6],
  [20, 21, 6],
  [-11, -10, 6],
  [-11, 10, 6],
] as [number, number, number][]) {
  d.deco('structure', x, 6.4, z, w, 0.4, 1.8, 'warning');
}

// ---------------------------------------------------------------------------
// Bridge: raised command deck, consoles and forward viewport
// ---------------------------------------------------------------------------

d.add('bridge', -56, 1.2, 0, 12, 2.4, 24, 'shipFloor');
d.deco('bridge', -56, 2.45, 0, 12.4, 0.1, 24.4, 'warning');
d.stairs('bridge', -66, 0, 1, 'x', 4, 0, 2.4, 5, 'grating');
for (const z of [-7, 7]) {
  d.add('bridge', -56, 3.0, z, 3, 1.2, 1.4, 'panel');
  d.deco('bridge', -56, 3.64, z, 2.8, 0.1, 1.2, 'emissiveCyan');
}
d.add('bridge', -66, 1.4, 0, 2.4, 2.8, 2.4, 'darkMetal');
d.deco('bridge', -66, 2.85, 0, 2.6, 0.1, 2.6, 'emissiveRed');
for (const z of [-24, 24]) {
  d.add('bridge', -60, 1.1, z, 6, 2.2, 2.4, 'panel');
  d.deco('bridge', -60, 2.26, z, 5.6, 0.1, 2, 'emissiveCyan');
}
d.deco('bridge', -68.9, 8.2, 0, 0.2, 9, 40, 'glassDark');

// ---------------------------------------------------------------------------
// Fore hall, spine and batteries
// ---------------------------------------------------------------------------

for (const z of [-24, 24]) {
  d.add('fore-hall', -44, 1.2, z, 8, 2.4, 2.4, 'crate');
  d.deco('fore-hall', -44, 2.45, z, 8.2, 0.1, 2.6, 'warning');
}
for (const z of [-6, 6]) {
  d.add('fore-hall', -46, 1.0, z, 2.2, 2, 2.2, 'panel');
}

for (const x of [-30, -18, 8]) {
  d.add('spine', x, 1.1, 0, 3, 2.2, 3, 'crate');
  d.deco('spine', x, 2.26, 0, 2.8, 0.1, 2.8, 'emissiveCyan');
}
for (const z of [-8, 8]) {
  d.deco('spine', -8, 5.4, z, 52, 0.3, 0.3, 'pipeMetal');
  d.deco('spine', -8, 6.2, z, 40, 0.2, 0.2, 'emissiveRed');
}

for (const sx of [-1, 1]) {
  const room = sx < 0 ? 'port-battery' : 'starboard-battery';
  for (const x of [-30, -20, 0, 10]) {
    d.add(room, x, 1.6, sx * 22, 5, 3.2, 5, 'darkMetal');
    d.deco(room, x, 3.26, sx * 22, 4.4, 0.1, 4.4, 'emissiveCyan');
  }
  for (const x of [-33, 14]) {
    d.add(room, x, 1.2, sx * 31, 4, 2.4, 2.4, 'crate');
  }
  d.add(room, -10, 0.8, sx * 32, 6, 1.6, 2, 'metal');
  d.deco(room, -10, 1.65, sx * 32, 5.8, 0.1, 1.8, 'emissiveRed');
  for (const x of [-24, -4, 12]) {
    d.deco(room, x, 7.6, sx * 22, 0.3, 0.3, 18, 'pipeMetal');
  }
}

// ---------------------------------------------------------------------------
// Hangar: wrecked shuttle, catwalks, torn hull
// ---------------------------------------------------------------------------

d.catwalk('hangar', 64, 0, 6, 66);
d.catwalk('hangar', 45, 20, 50, 4);
d.catwalk('hangar', 45, -20, 50, 4);
d.stairs('hangar', 36, 10, 1, 'z', 4, 0, 4.2, 9, 'grating');
for (const [x, z] of [
  [64, -22],
  [64, 22],
  [36, 20],
  [36, -20],
]) {
  d.add('hangar', x, 2.1, z, 0.8, 4.2, 0.8, 'darkMetal');
}
d.deco('hangar', 64, 4.24, 0, 0.2, 0.06, 64, 'emissiveCyan');
d.deco('hangar', 45, 4.24, 20, 50, 0.06, 0.2, 'emissiveRed');

// Wrecked shuttle and cargo.
d.add('hangar', 58, 1.6, -18, 10, 3.2, 6, 'shipHull');
d.add('hangar', 58, 3.4, -18, 4, 1.6, 3, 'darkMetal');
d.deco('hangar', 58, 3.35, -18, 8, 0.1, 4, 'emissiveRed');
for (const [x, z, w, h, dep, style] of [
  [40, -30, 6, 3, 4, 'crate'],
  [30, 30, 5, 2.6, 4, 'crate'],
  [54, 30, 4, 2, 4, 'metal'],
  [46, -30, 3, 1.6, 3, 'crate'],
] as [number, number, number, number, number, 'crate' | 'metal'][]) {
  d.add('hangar', x, h / 2, z, w, h, dep, style);
}
d.deco('hangar', 45, 12.3, 0, 50, 0.3, 0.3, 'pipeMetal');

// ---------------------------------------------------------------------------
// Lower deck: engineering spine and engine room
// ---------------------------------------------------------------------------

for (const x of [-44, -32, -20]) {
  d.add('lower-spine', x, -3.0, -6.6, 1.4, 2.4, 1.4, 'pipeMetal');
  d.add('lower-spine', x, -3.0, 6.6, 1.4, 2.4, 1.4, 'pipeMetal');
}
for (const x of [0, 14, 28]) {
  d.add('engine', x, -2.6, 0, 4, 3.2, 6, 'darkMetal');
  d.deco('engine', x, -0.95, 0, 4.2, 0.12, 6.2, 'emissiveAmber');
}
for (const z of [-5.5, 5.5]) {
  d.deco('lower-spine', 0, -2.9, z, 38, 0.14, 0.14, 'pipeMetal');
  d.deco('engine', 15, -2.9, z, 48, 0.14, 0.14, 'pipeMetal');
}
d.deco('lower-spine', -30, -2.6, 0, 38, 0.1, 0.3, 'emissiveCyan');
d.deco('engine', 15, -2.6, 0, 48, 0.1, 0.3, 'emissiveAmber');

// ---------------------------------------------------------------------------
// Spawns, anchors, jump pads, metadata
// ---------------------------------------------------------------------------

const spawnDefs: [number, number, number][] = [
  [-60, -28, 0],
  [-60, 28, 0],
  [-44, -28, 0],
  [-44, 28, 0],
  [-10, -30, 0],
  [-10, 30, 0],
  [-24, 0, 0],
  [50, -28, 0],
  [50, 28, 0],
  [64, 20, 4.2],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z, y]) => ({ x, y, z, yaw: yawToward(x, z, 0, 0) }));

const rooms: MapRoom[] = [
  { id: 'bridge', name: 'BRIDGE', minX: -70, maxX: -50, minY: 0, maxY: 14, minZ: -35, maxZ: 35, floor: 0 },
  { id: 'fore-hall', name: 'FORE HALL', minX: -50, maxX: -36, minY: 0, maxY: 14, minZ: -35, maxZ: 35, floor: 0 },
  { id: 'spine', name: 'MAIN SPINE', minX: -36, maxX: 20, minY: 0, maxY: 14, minZ: -10, maxZ: 10, floor: 0 },
  { id: 'port-battery', name: 'PORT BATTERY', minX: -36, maxX: 20, minY: 0, maxY: 14, minZ: -35, maxZ: -10, floor: 0 },
  { id: 'starboard-battery', name: 'STARBOARD BATTERY', minX: -36, maxX: 20, minY: 0, maxY: 14, minZ: 10, maxZ: 35, floor: 0 },
  { id: 'hangar', name: 'HANGAR DECK', minX: 20, maxX: 70, minY: 0, maxY: 14, minZ: -35, maxZ: 35, floor: 0 },
  { id: 'lower-spine', name: 'LOWER SPINE', minX: -50, maxX: -10, minY: -4.6, maxY: -1, minZ: -8, maxZ: 8, floor: -4.2 },
  { id: 'engine', name: 'ENGINE ROOM', minX: -10, maxX: 40, minY: -4.6, maxY: -1, minZ: -8, maxZ: 8, floor: -4.2 },
  { id: 'structure', name: 'STRUCTURE', minX: -70, maxX: 70, minY: -5, maxY: 16, minZ: -35, maxZ: 35, floor: 0, alwaysVisible: true },
];

const portals: MapPortal[] = [
  { id: 'p-bridge-fore', a: 'bridge', b: 'fore-hall', x: -50, y: 0, z: 0, halfWidth: 4, height: 13 },
  { id: 'p-fore-spine', a: 'fore-hall', b: 'spine', x: -36, y: 0, z: 0, halfWidth: 4, height: 13 },
  { id: 'p-fore-port', a: 'fore-hall', b: 'port-battery', x: -36, y: 0, z: -21, halfWidth: 3, height: 13 },
  { id: 'p-fore-starboard', a: 'fore-hall', b: 'starboard-battery', x: -36, y: 0, z: 21, halfWidth: 3, height: 13 },
  { id: 'p-spine-port', a: 'spine', b: 'port-battery', x: -11, y: 0, z: -10, halfWidth: 3, height: 13 },
  { id: 'p-spine-starboard', a: 'spine', b: 'starboard-battery', x: -11, y: 0, z: 10, halfWidth: 3, height: 13 },
  { id: 'p-spine-hangar', a: 'spine', b: 'hangar', x: 20, y: 0, z: 0, halfWidth: 4, height: 13 },
  { id: 'p-port-hangar', a: 'port-battery', b: 'hangar', x: 20, y: 0, z: -21, halfWidth: 3, height: 13 },
  { id: 'p-starboard-hangar', a: 'starboard-battery', b: 'hangar', x: 20, y: 0, z: 21, halfWidth: 3, height: 13 },
  { id: 'p-fore-lower', a: 'fore-hall', b: 'lower-spine', x: -42, y: -2.6, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-hangar-engine', a: 'hangar', b: 'engine', x: 26, y: -2.6, z: 0, halfWidth: 4, height: 3.2 },
  { id: 'p-lower-engine', a: 'lower-spine', b: 'engine', x: -10, y: -2.6, z: 0, halfWidth: 6, height: 3.2 },
];

export const ironRequiem: MapDefinition = {
  id: 'iron-requiem',
  version: 2,
  name: 'IRON REQUIEM',
  tagline: 'Capital wreck IRON REQUIEM // salvage rights void',
  description:
    'A derelict capital ship split into a bridge, a long main spine, twin gun batteries and a torn-open hangar. Lower engineering decks hide flanking routes while command catwalks overlook the wreck.',
  cssAccent: '#5ad8ff',
  theme: {
    name: 'iron-requiem',
    fogColor: 0x070d12,
    fogNear: 34,
    fogFar: 150,
    skyTop: 0x02050a,
    skyBottom: 0x0a1a24,
    ambientColor: 0x6a889c,
    ambientIntensity: 1.22,
    sunColor: 0x9fd8ff,
    sunIntensity: 1.6,
    accent: 0x5ad8ff,
    accent2: 0xff3b2f,
    ambientSound: 'iron',
  },
  blocks: d.blocks,
  spawns,
  beaconSlots: [
    { x: -56, y: 2.4, z: 0 },
    { x: 64, y: 4.2, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: -10, y: 0, z: -22 },
    { x: -10, y: 0, z: 22 },
    { x: 46, y: 0, z: 0 },
  ],
  jumpPads: [
    { x: 32, y: 0, z: -28, radius: 1.5, vx: 0, vy: 12, vz: 4, color: 0x5ad8ff },
    { x: 36, y: 0, z: 28, radius: 1.5, vx: 0, vy: 12, vz: -4, color: 0xff3b2f },
  ],
  bounds: { minX: -70.5, maxX: 70.5, minZ: -35.5, maxZ: 35.5 },
  killY: -26,
  rooms,
  portals,
  minimap: {
    levels: [
      rectLevel('LOWER DECK', -4.6, -1, [[-50, -8, -10, 8], [-10, -8, 40, 8]], [
        { x: -30, z: 0, text: 'LOWER SPINE' },
        { x: 15, z: 0, text: 'ENGINEERING' },
      ]),
      rectLevel(
        'MAIN DECK',
        -1,
        4,
        [
          [-70, -35, -50, 35],
          [-50, -35, -36, 35],
          [-36, -10, 20, 10],
          [-36, -35, 20, -10],
          [-36, 10, 20, 35],
          [20, -35, 70, 35],
        ],
        [
          { x: -60, z: 0, text: 'BRIDGE' },
          { x: -43, z: 0, text: 'FORE' },
          { x: -8, z: 0, text: 'SPINE' },
          { x: -8, z: -22, text: 'PORT BATTERY' },
          { x: -8, z: 22, text: 'STARBOARD' },
          { x: 45, z: 0, text: 'HANGAR' },
        ],
      ),
      rectLevel('COMMAND', 4, 14, [[-70, -35, -50, 35], [61, -33, 67, 33], [20, 18, 70, 22], [20, -22, 70, -18]], [
        { x: -60, z: 0, text: 'COMMAND' },
        { x: 64, z: 0, text: 'HANGAR GANTRY' },
      ]),
    ],
  },
  extras: { starfield: true, ash: true },
};
