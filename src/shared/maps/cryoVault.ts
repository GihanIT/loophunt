import {
  D,
  S,
  wallAlongX,
  wallAlongZ,
  type Gap,
  type MapBlock,
  type MapDefinition,
  type SpawnPoint,
} from './types';

function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

const blocks: MapBlock[] = [];

// Shell
blocks.push(S(0, -0.5, 0, 48, 1, 48, 'floor'));
blocks.push(S(0, 10.3, 0, 48, 0.6, 48, 'darkMetal'));
blocks.push(S(0, 5, -24, 48, 10, 1, 'wall'));
blocks.push(S(0, 5, 24, 48, 10, 1, 'wall'));
blocks.push(S(-24, 5, 0, 1, 10, 48, 'wall'));
blocks.push(S(24, 5, 0, 1, 10, 48, 'wall'));

// Central chamber (21x21) with four doorways
blocks.push(...wallAlongZ(10.5, -10.5, 10.5, [[-2, 2]], 10, 1, 0, 'wallPanel'));
blocks.push(...wallAlongZ(-10.5, -10.5, 10.5, [[-2, 2]], 10, 1, 0, 'wallPanel'));
blocks.push(...wallAlongX(10.5, -10.5, 10.5, [[-2, 2]], 10, 1, 0, 'wallPanel'));
blocks.push(...wallAlongX(-10.5, -10.5, 10.5, [[-2, 2]], 10, 1, 0, 'wallPanel'));

// Four corner rooms (small labs) with two doorways each
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    const doorZ: Gap = sz > 0 ? [19, 22] : [-22, -19];
    const doorX: Gap = sx > 0 ? [19, 22] : [-22, -19];
    const zA = sz > 0 ? 16.5 : -24;
    const zB = sz > 0 ? 24 : -16.5;
    const xA = sx > 0 ? 16.5 : -24;
    const xB = sx > 0 ? 24 : -16.5;
    blocks.push(...wallAlongZ(sx * 16.5, zA, zB, [doorZ], 8, 1, 0, 'wallPanel'));
    blocks.push(...wallAlongX(sz * 16.5, xA, xB, [doorX], 8, 1, 0, 'wallPanel'));
  }
}

// Central cryo reactor + supports
blocks.push(S(0, 3.2, 0, 4, 6.4, 4, 'energy'));
blocks.push(D(0, 1.0, 0, 7.5, 0.25, 7.5, 'ice'));
for (const [px, pz] of [
  [5.2, 5.2],
  [-5.2, 5.2],
  [5.2, -5.2],
  [-5.2, -5.2],
]) {
  blocks.push(S(px, 2.6, pz, 1.4, 5.2, 1.4, 'ice'));
}

// Cryo pods and lab benches, central chamber
blocks.push(S(5.2, 1.2, -6.5, 2.6, 2.4, 1.4, 'white'));
blocks.push(S(-5.2, 1.2, 6.5, 2.6, 2.4, 1.4, 'white'));
blocks.push(S(0, 0.55, 7.8, 5.5, 1.1, 1.1, 'metal'));
blocks.push(S(0, 0.55, -7.8, 5.5, 1.1, 1.1, 'metal'));

// Ring corridor cover
const covers: [number, number, number, number, number, string][] = [
  [13.4, 4.2, 2.0, 1.6, 2.0, 'crate'],
  [-13.4, -4.2, 2.0, 1.6, 2.0, 'crate'],
  [4.2, -13.4, 2.2, 1.4, 2.2, 'crate'],
  [-4.2, 13.4, 2.2, 1.4, 2.2, 'crate'],
  [13.6, -8.5, 1.2, 2.6, 2.6, 'metal'],
  [-13.6, 8.5, 1.2, 2.6, 2.6, 'metal'],
  [8.5, 13.6, 2.6, 2.6, 1.2, 'metal'],
  [-8.5, -13.6, 2.6, 2.6, 1.2, 'metal'],
];
for (const [x, z, w, h, d, style] of covers) {
  blocks.push(S(x, (h as number) / 2, z, w as number, h as number, d as number, style as 'crate'));
}

// Ice formations (solid cover with crystalline material)
const icePillars: [number, number, number][] = [
  [-18.5, 0.8, -11.5],
  [18.5, -0.8, 11.5],
  [-18.5, -7.5, 6],
  [18.5, 7.5, -6],
];
for (const [x, y, z] of icePillars) {
  const h = 2.4 + ((x * z) % 3);
  blocks.push(S(x, h / 2, z, 1.5, h, 1.5, 'ice'));
}

// Corner room machines
for (const sx of [-1, 1]) {
  for (const sz of [-1, 1]) {
    blocks.push(S(sx * 20.8, 1.15, sz * 21.4, 2.2, 2.3, 1.5, 'white'));
    blocks.push(S(sx * 21.8, 0.7, sz * 18.6, 1.3, 1.4, 1.3, 'metal'));
  }
}

// Ceiling light ribs (decorative)
for (let z = -20; z <= 20; z += 8) {
  blocks.push(D(0, 9.85, z, 40, 0.12, 0.5, 'emissiveBlue'));
}
for (let x = -16; x <= 16; x += 8) {
  blocks.push(D(x, 9.8, 0, 0.35, 0.1, 30, 'trim'));
}
// chamber rim glow
blocks.push(D(0, 0.07, 10.1, 20, 0.12, 0.12, 'emissiveCyan'));
blocks.push(D(0, 0.07, -10.1, 20, 0.12, 0.12, 'emissiveCyan'));
blocks.push(D(10.1, 0.07, 0, 0.12, 0.12, 20, 'emissiveCyan'));
blocks.push(D(-10.1, 0.07, 0, 0.12, 0.12, 20, 'emissiveCyan'));
// icicles (decorative, hanging from ceiling)
for (const [x, z] of [
  [-6, -18],
  [11, 5],
  [-15, 12],
  [3, 19],
  [17, -18],
]) {
  blocks.push(D(x, 9.2, z, 0.4, 1.2, 0.4, 'ice'));
}

const spawnDefs: [number, number][] = [
  [0, -22],
  [0, 22],
  [-22, 0],
  [22, 0],
  [-14, -14],
  [14, 14],
  [-14, 14],
  [14, -14],
  [0, -7],
  [0, 7],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z]) => ({ x, y: 0, z, yaw: yawToward(x, z, 0, 0) }));

export const cryoVault: MapDefinition = {
  id: 'cryo-vault',
  name: 'CRYO VAULT',
  tagline: 'Research site VESPER // seal status: compromised',
  description:
    'A frozen black-site lab. Tight rooms, hard chokepoints and short sightlines turn every doorway into a prediction duel — the Chrono Shotgun and Void Reaper own these halls.',
  cssAccent: '#73e6ff',
  theme: {
    name: 'cryo-vault',
    fogColor: 0x0b1722,
    fogNear: 14,
    fogFar: 62,
    skyTop: 0x02060c,
    skyBottom: 0x0a1a26,
    ambientColor: 0x8fc9e8,
    ambientIntensity: 1.35,
    sunColor: 0xcfeaff,
    sunIntensity: 1.55,
    accent: 0x73e6ff,
    accent2: 0x9d7bff,
    ambientSound: 'cryo',
  },
  blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0, z: 6.5 },
    { x: 0, y: 0, z: -14 },
    { x: 14, y: 0, z: 0 },
    { x: 0, y: 0, z: 14 },
    { x: -14, y: 0, z: 0 },
    { x: 20, y: 0, z: 20 },
  ],
  jumpPads: [],
  bounds: { minX: -23.5, maxX: 23.5, minZ: -23.5, maxZ: 23.5 },
  killY: -20,
  extras: { snow: true, reactor: true },
};
