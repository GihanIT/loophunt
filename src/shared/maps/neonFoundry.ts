import { D, S, type MapBlock, type MapDefinition, type SpawnPoint } from './types';

function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

function stairs(blocks: MapBlock[], x: number, zStart: number, dir: 1 | -1, width: number, topY: number, steps: number) {
  const stepH = topY / steps;
  const depth = 0.9;
  for (let i = 0; i < steps; i++) {
    const top = stepH * (i + 1);
    const zc = zStart + dir * (i + 0.5) * depth;
    blocks.push(S(x, top / 2, zc, width, top, depth + 0.02, 'grating'));
  }
}

const blocks: MapBlock[] = [];

// Ground + perimeter
blocks.push(S(0, -0.5, 0, 60, 1, 60, 'floor'));
blocks.push(S(0, 6, -30, 60, 12, 1, 'wall'));
blocks.push(S(0, 6, 30, 60, 12, 1, 'wall'));
blocks.push(S(-30, 6, 0, 1, 12, 60, 'wall'));
blocks.push(S(30, 6, 0, 1, 12, 60, 'wall'));

// Central reactor island (walkable 0.4 step)
blocks.push(S(0, 0.2, 0, 20, 0.4, 20, 'floorAlt'));
blocks.push(S(0, 4.6, 0, 7, 8.4, 7, 'darkMetal'));
for (const [px, pz] of [
  [4.6, 0],
  [-4.6, 0],
  [0, 4.6],
  [0, -4.6],
]) {
  blocks.push(S(px, 1.9, pz, 1.2, 3, 1.2, 'emissiveCyan'));
}

// North / south catwalks (top y = 3.4)
blocks.push(S(0, 3.2, -19, 52, 0.4, 6, 'grating'));
blocks.push(S(0, 3.2, 19, 52, 0.4, 6, 'grating'));

// Four staircases up to the catwalks
for (const x of [-24, 24]) {
  stairs(blocks, x, -8.5, -1, 3.4, 3.4, 9);
  stairs(blocks, x, 8.5, 1, 3.4, 3.4, 9);
}

// Mid-field corridor walls
blocks.push(S(-13, 1.6, -5, 0.8, 3.2, 9, 'wallPanel'));
blocks.push(S(13, 1.6, 5, 0.8, 3.2, 9, 'wallPanel'));

// Machinery blocks
blocks.push(S(-20, 1.5, -6, 4, 3, 7, 'darkMetal'));
blocks.push(S(20, 1.5, 6, 4, 3, 7, 'darkMetal'));
blocks.push(S(-21, 3.6, -6, 1.4, 1.2, 3, 'emissiveOrange'));
blocks.push(S(21, 3.6, 6, 1.4, 1.2, 3, 'emissiveOrange'));

// Crates and cover
const crates: [number, number, number, number, number][] = [
  [-7, -12, 2, 1.8, 2],
  [7, 12, 2, 1.8, 2],
  [-16, 13, 2.4, 1.8, 2.4],
  [16, -13, 2.4, 1.8, 2.4],
  [-18, 4, 3, 1.5, 3],
  [18, -4, 3, 1.5, 3],
  [-4, -22, 2.2, 1.6, 2.2],
  [4, 22, 2.2, 1.6, 2.2],
  [11, -8, 1.8, 2.4, 1.8],
  [-11, 8, 1.8, 2.4, 1.8],
];
for (const [x, z, w, h, d] of crates) {
  blocks.push(S(x, h / 2, z, w, h, d, 'crate'));
  // stacked small crate detail on some
  if ((x + z) % 2 === 0) blocks.push(S(x + w * 0.22, h + 0.45, z - d * 0.2, 0.9, 0.9, 0.9, 'crate'));
}

// Low barriers
blocks.push(S(0, 0.6, -13, 8, 1.2, 0.7, 'hazard'));
blocks.push(S(0, 0.6, 13, 8, 1.2, 0.7, 'hazard'));
blocks.push(S(9, 0.55, 0, 0.7, 1.1, 5, 'wallPanel'));
blocks.push(S(-9, 0.55, 0, 0.7, 1.1, 5, 'wallPanel'));

// Support pillars
for (const [px, pz] of [
  [-26, -10],
  [26, 10],
  [-26, 10],
  [26, -10],
]) {
  blocks.push(S(px, 2.5, pz, 1.2, 5, 1.2, 'darkMetal'));
}

// --- Decorative dressing (no collision) ------------------------------------
// overhead trusses
for (const z of [-19, 19]) {
  for (const x of [-18, -6, 6, 18]) {
    blocks.push(D(x, 7.6, z, 1.0, 0.35, 6, 'darkMetal'));
  }
  blocks.push(D(0, 6.4, z - 0.0, 52, 0.18, 0.18, 'darkMetal'));
}
// glowing edge strips on the reactor island
blocks.push(D(0, 0.45, -9.9, 20, 0.08, 0.12, 'emissiveCyan'));
blocks.push(D(0, 0.45, 9.9, 20, 0.08, 0.12, 'emissiveCyan'));
blocks.push(D(-9.9, 0.45, 0, 0.12, 0.08, 20, 'emissiveOrange'));
blocks.push(D(9.9, 0.45, 0, 0.12, 0.08, 20, 'emissiveOrange'));
// wall light bands
for (const x of [-18, 0, 18]) {
  blocks.push(D(x, 7.5, -29.4, 10, 0.12, 0.08, 'emissiveOrange'));
  blocks.push(D(x, 7.5, 29.4, 10, 0.12, 0.08, 'emissiveOrange'));
}
for (const z of [-18, 0, 18]) {
  blocks.push(D(-29.4, 7.5, z, 0.08, 0.12, 10, 'emissiveCyan'));
  blocks.push(D(29.4, 7.5, z, 0.08, 0.12, 10, 'emissiveCyan'));
}
// hazard strips at catwalk lip
for (const z of [-16.05, 16.05]) {
  blocks.push(D(0, 3.41, z, 52, 0.03, 0.25, 'hazard'));
}
// deco pipes along walls
for (const z of [-28.6, 28.6]) {
  for (let i = 0; i < 6; i++) {
    blocks.push(D(-22 + i * 9, 5.4, z, 0.35, 0.35, 0.35, 'trim'));
  }
}
// rail posts on catwalk outer edge
for (let x = -24; x <= 24; x += 6) {
  blocks.push(D(x, 3.85, -21.8, 0.12, 0.9, 0.12, 'trim'));
  blocks.push(D(x, 3.85, 21.8, 0.12, 0.9, 0.12, 'trim'));
}

const spawnDefs: [number, number][] = [
  [-24, -24],
  [24, -24],
  [-24, 24],
  [24, 24],
  [0, -27],
  [0, 27],
  [-27, 0],
  [27, 0],
  [-16, 14],
  [16, -14],
];
const spawns: SpawnPoint[] = spawnDefs.map(([x, z]) => ({ x, y: 0, z, yaw: yawToward(x, z, 0, 0) }));

export const neonFoundry: MapDefinition = {
  id: 'neon-foundry',
  name: 'NEON FOUNDRY',
  tagline: 'Industrial reactor complex // closed beta',
  description:
    'A dead energy foundry wrapped around a live reactor. Twin catwalks create vertical plays above tight ground lanes, and every route funnels through the glowing core.',
  cssAccent: '#ff9b45',
  theme: {
    name: 'neon-foundry',
    fogColor: 0x0a1016,
    fogNear: 26,
    fogFar: 105,
    skyTop: 0x04070c,
    skyBottom: 0x1b0e07,
    ambientColor: 0x53718a,
    ambientIntensity: 1.18,
    sunColor: 0xffa15a,
    sunIntensity: 1.65,
    accent: 0x28e6ff,
    accent2: 0xff7a2a,
    ambientSound: 'foundry',
  },
  blocks,
  spawns,
  beaconSlots: [
    { x: 0, y: 0.4, z: 6 },
    { x: 0, y: 3.4, z: -19 },
    { x: 0, y: 3.4, z: 19 },
    { x: -22, y: 0, z: 8 },
    { x: 22, y: 0, z: -8 },
    { x: 0, y: 0.4, z: -6 },
  ],
  jumpPads: [],
  bounds: { minX: -29.5, maxX: 29.5, minZ: -29.5, maxZ: 29.5 },
  killY: -25,
  extras: { overheadPipes: true, embers: true, reactor: true },
};
