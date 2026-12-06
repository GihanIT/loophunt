import { D, S, type MapBlock, type MapDefinition, type SpawnPoint } from './types';

function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

const blocks: MapBlock[] = [];

// Main deck
blocks.push(S(0, -0.6, 0, 64, 1.2, 64, 'floor'));
// Glass hull
blocks.push(S(0, 8, -32, 64, 16, 1, 'glass'));
blocks.push(S(0, 8, 32, 64, 16, 1, 'glass'));
blocks.push(S(-32, 8, 0, 1, 16, 64, 'glass'));
blocks.push(S(32, 8, 0, 1, 16, 64, 'glass'));

// Central dais (top = 1.5)
blocks.push(S(0, 0.75, 0, 16, 1.5, 16, 'metal'));
blocks.push(S(0, 0.75, 0, 16.6, 0.35, 16.6, 'trim'));
blocks.push(S(0, 4.0, 0, 3, 5, 3, 'emissiveViolet'));

// Corner sniper platforms (top = 6.25)
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    const cx = sx * 23;
    const cz = sz * 23;
    blocks.push(S(cx, 6.0, cz, 10, 0.5, 10, 'metal'));
    blocks.push(S(cx, 3.0, cz, 1.8, 6, 1.8, 'darkMetal'));
    // platform trim
    blocks.push(D(cx, 6.28, cz, 9.2, 0.06, 9.2, 'emissiveBlue'));
    // rail posts (decorative so players can drop off freely)
    for (let i = -4; i <= 4; i += 2) {
      blocks.push(D(cx + i, 6.85, cz - 5.05, 0.1, 1.2, 0.1, 'trim'));
    }
  }
}

// Mid-field cargo cover — kept off the spawn cross-lines for clean long sightlines.

const crates: [number, number, number, number, number][] = [
  [-13, -19, 2.6, 2.2, 2.6],
  [13, 19, 2.6, 2.2, 2.6],
  [-19, 13, 2.2, 1.6, 2.2],
  [19, -13, 2.2, 1.6, 2.2],
  [-9, 8, 1.6, 1.1, 3.4],
  [9, -8, 1.6, 1.1, 3.4],
  [14, 6, 2.8, 1.4, 2.8],
  [-14, -6, 2.8, 1.4, 2.8],
];
for (const [x, z, w, h, d] of crates) blocks.push(S(x, h / 2, z, w, h, d, 'crate'));

// Low holo-pylons for cover / visual interest
for (const [x, z] of [
  [-8, -13],
  [8, 13],
  [17, 9],
  [-17, -9],
  [0, 15],
  [0, -15],
]) {
  blocks.push(S(x, 1.4, z, 0.8, 2.8, 0.8, 'emissiveBlue'));
}

// Decorative: dais hologram ring + light floor grid accents
blocks.push(D(0, 1.55, 0, 15.2, 0.06, 15.2, 'emissiveBlue'));
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    // glow strips on tower edges
    blocks.push(D(sx * 23, 6.7, sz * 23 + 4.7, 8, 0.05, 0.12, 'emissiveViolet'));
  }
}
// outer hull light bands
for (const x of [-20, 0, 20]) {
  blocks.push(D(x, 12.5, -31.35, 12, 0.15, 0.1, 'emissiveCyan'));
  blocks.push(D(x, 12.5, 31.35, 12, 0.15, 0.1, 'emissiveCyan'));
  blocks.push(D(-31.35, 12.5, x, 0.1, 0.15, 12, 'emissiveViolet'));
  blocks.push(D(31.35, 12.5, x, 0.1, 0.15, 12, 'emissiveViolet'));
}

const spawnDefs: [number, number][] = [
  [0, -27],
  [0, 27],
  [-27, 0],
  [27, 0],
  [-14, -15],
  [14, 15],
  [-14, 15],
  [14, -15],
  [-27, -18],
  [27, 18],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z]) => ({ x, y: 0, z, yaw: yawToward(x, z, 0, 0) }));

export const orbitalRift: MapDefinition = {
  id: 'orbital-rift',
  name: 'ORBITAL RIFT',
  tagline: 'Station Kepler-9 // hull breach in progress',
  description:
    'A broken observation station hanging over a gas giant. Long glass sightlines, four jump-pad sniper towers and a contested central dais make every recorded loop a long-range gamble.',
  cssAccent: '#8f9dff',
  theme: {
    name: 'orbital-rift',
    fogColor: 0x070b1a,
    fogNear: 48,
    fogFar: 210,
    skyTop: 0x02030a,
    skyBottom: 0x1a0e35,
    ambientColor: 0x5f74c8,
    ambientIntensity: 1.28,
    sunColor: 0x9db8ff,
    sunIntensity: 2.1,
    accent: 0x7a8dff,
    accent2: 0xb768ff,
    ambientSound: 'orbital',
  },
  blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 1.5, z: 5 },
    { x: 23, y: 6.25, z: 23 },
    { x: -23, y: 6.25, z: 23 },
    { x: 23, y: 6.25, z: -23 },
    { x: -23, y: 6.25, z: -23 },
    { x: 0, y: 0, z: -21 },
  ],
  jumpPads: [
    // onto the central dais
    { x: 0, y: 0, z: -12.6, radius: 1.5, vx: 0, vy: 11, vz: 6.0, color: 0x7a8dff },
    { x: 0, y: 0, z: 12.6, radius: 1.5, vx: 0, vy: 11, vz: -6.0, color: 0x7a8dff },
    { x: -12.6, y: 0, z: 0, radius: 1.5, vx: 6.0, vy: 11, vz: 0, color: 0x7a8dff },
    { x: 12.6, y: 0, z: 0, radius: 1.5, vx: -6.0, vy: 11, vz: 0, color: 0x7a8dff },
    // onto the corner towers
    { x: 23, y: 0, z: 13.5, radius: 1.6, vx: 0, vy: 20.7, vz: 5.94, color: 0xb768ff },
    { x: -23, y: 0, z: 13.5, radius: 1.6, vx: 0, vy: 20.7, vz: 5.94, color: 0xb768ff },
    { x: 23, y: 0, z: -13.5, radius: 1.6, vx: 0, vy: 20.7, vz: -5.94, color: 0xb768ff },
    { x: -23, y: 0, z: -13.5, radius: 1.6, vx: 0, vy: 20.7, vz: -5.94, color: 0xb768ff },
  ],
  bounds: { minX: -31.5, maxX: 31.5, minZ: -31.5, maxZ: 31.5 },
  killY: -30,
  extras: { planet: true, starfield: true, reactor: true },
};
