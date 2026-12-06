/**
 * LOOP HUNT — shared simulation constants.
 * These values are imported by BOTH the authoritative server and the client.
 * Anything timing-related that both sides must agree on lives here.
 */

// ---- Simulation -----------------------------------------------------------
export const TICK_RATE = 30;
export const TICK_MS = 1000 / TICK_RATE;
/** Client -> server movement update rate. */
export const INPUT_RATE = 30;
/** Server -> client snapshot rate. */
export const SNAPSHOT_RATE = 20;
export const SNAPSHOT_MS = 1000 / SNAPSHOT_RATE;

// ---- Temporal recording ---------------------------------------------------
/** Recording sample rate (Hz). */
export const RECORD_HZ = 20;
export const SAMPLE_MS = 1000 / RECORD_HZ; // 50
export const LOOP_MS = 10_000;
export const LOOP_SAMPLES = 200; // exactly the last 10 seconds @ 20 Hz
export const LOOP_COMMIT_COOLDOWN_MS = 2_000;
/** A committed loop starts slightly in the future so every client sees the materialisation. */
export const LOOP_ACTIVATION_DELAY_MS = 180;
/** Visual boundary cross-fade window at each end of a loop. */
export const LOOP_BOUNDARY_MS = 320;

// ---- Match ----------------------------------------------------------------
export const MAX_PLAYERS = 10;
export const MIN_PLAYERS = 2;
export const MATCH_MS = 5 * 60 * 1000;
export const COUNTDOWN_MS = 3_000;
export const WARMUP_MS = 10_000; // initial movement recording
export const RESPAWN_MS = 3_000;
export const RECONSTRUCTION_MS = 10_000; // fresh recording after respawn
export const MAX_HEALTH = 100;

export const SCORE = {
  elimination: 100,
  assist: 35,
  beacon: 15,
  paradox: 20,
} as const;

// ---- Temporal combat ------------------------------------------------------
export const PARADOX = {
  radius: 1.15, // ghost roots closer than this = temporal intersection
  separation: 2.4, // must separate this far before it can trigger again
  cooldownMs: 6_000, // per player pair
  damage: 14,
  score: SCORE.paradox,
} as const;

export const BEACONS = {
  activeCount: 2,
  rotateMs: 24_000,
  radiusXZ: 2.0,
  radiusY: 2.8,
} as const;

/** Anchor Sync objective (default mode). */
export const ANCHOR = {
  targetLocks: 3,
  captureMs: 2_500,
  rotateMs: 40_000,
  suddenDeathMs: 60_000,
  radiusXZ: 2.4,
  radiusY: 3.0,
} as const;

/** Self-damage applied to a shooter whose shot hits only a live body. */
export const PHASE_BACKLASH = {
  damage: 12,
} as const;

/** Cosmetic environmental paradox events. */
export const PARADOX_EVENT = {
  radius: 2.2,
  globalCooldownMs: 22_000,
  visualRadius: 7.5,
} as const;

// ---- Movement -------------------------------------------------------------
export const MOVE = {
  radius: 0.36,
  height: 1.8,
  crouchHeight: 1.2,
  eyeHeight: 1.65,
  crouchEyeHeight: 1.08,
  walkSpeed: 6.3,
  sprintSpeed: 9.1,
  crouchSpeed: 3.1,
  groundAccel: 58,
  airAccel: 18,
  friction: 11,
  airDrag: 0.55,
  gravity: 21,
  jumpVel: 7.4,
  maxFallSpeed: 42,
  stepHeight: 0.55,
  coyoteMs: 110,
  jumpBufferMs: 120,
  spawnProtectMs: 0,
} as const;

export const GHOST = {
  radius: 0.42,
  bodyMinY: 0.35,
  bodyMaxY: 1.42,
  headCenterY: 1.62,
  headRadius: 0.21,
  height: 1.85,
} as const;

// ---- Networking -----------------------------------------------------------
export const NET = {
  maxPayload: 256 * 1024,
  /** Cap used for lag-compensation rewind. */
  maxRewindMs: 150,
  wsPath: '/ws',
} as const;

export const PLAYER_COLORS = [
  '#37f0ff', // cyan
  '#ff5bd5', // magenta
  '#ffd23f', // amber
  '#7dff6a', // lime
  '#9d7bff', // violet
  '#ff7a45', // orange
  '#4f9dff', // blue
  '#ff4d6d', // red
  '#2dffb3', // teal
  '#ff9ecb', // rose
] as const;

export type PlayerColor = (typeof PLAYER_COLORS)[number];

// Player status codes transmitted in compact snapshots.
export const STATUS = {
  ACTIVE: 0,
  RECON: 1,
  DEAD: 2,
  COUNTDOWN: 3,
} as const;
export type StatusCode = (typeof STATUS)[keyof typeof STATUS];

// Movement state bit flags transmitted with recordings.
export const MOVE_FLAG = {
  MOVING: 1,
  SPRINT: 2,
  AIR: 4,
  CROUCH: 8,
  FIRING: 16,
} as const;

export const TAU = Math.PI * 2;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}
