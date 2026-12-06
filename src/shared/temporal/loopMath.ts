import { TAU, clamp, lerpAngle } from '../constants';
import type { GhostPose, LoopData } from '../types';

/**
 * Deterministic ghost playback.
 *
 * A loop stores `count` samples at a fixed interval. The last sample is held
 * until the end of the cycle, then playback wraps instantly to sample 0.
 * BOTH the authoritative server and every client call this function with the
 * same loop data and the same server timestamp. That is the entire
 * synchronisation contract of the game.
 */

export interface LoopSampleLike {
  x: number;
  y: number;
  z: number;
  yaw: number;
  flags: number;
}

export function loopDuration(loop: LoopData): number {
  return loop.durationMs > 0 ? loop.durationMs : 1;
}

export function loopCycleAt(loop: LoopData, serverTime: number): number {
  const elapsed = serverTime - loop.startTime;
  if (elapsed < 0) return -1;
  return Math.floor(elapsed / loopDuration(loop));
}

export function loopIsActive(loop: LoopData, serverTime: number): boolean {
  return loop.count > 0 && serverTime >= loop.startTime;
}

/** Pose of the ghost at an absolute server timestamp. */
export function loopPoseAt(loop: LoopData, serverTime: number): GhostPose {
  const count = loop.count;
  const dur = loopDuration(loop);
  if (count <= 0) {
    return { x: 0, y: 0, z: 0, yaw: 0, speed: 0, cycle: -1, elapsed: 0, frac: 0, flags: 0 };
  }
  const raw = serverTime - loop.startTime;
  let cycle: number;
  let elapsed: number;
  if (raw < 0) {
    cycle = -1;
    elapsed = 0;
  } else {
    cycle = Math.floor(raw / dur);
    elapsed = raw - cycle * dur;
  }

  const step = dur / count;
  const u = elapsed / step;
  let i0 = Math.floor(u);
  let f = u - Math.floor(u);
  if (i0 >= count - 1) {
    i0 = count - 1;
    f = 0;
  }
  const i1 = i0 + 1 < count ? i0 + 1 : count - 1;

  const p0x = loop.pos[i0 * 3];
  const p0y = loop.pos[i0 * 3 + 1];
  const p0z = loop.pos[i0 * 3 + 2];
  const p1x = loop.pos[i1 * 3];
  const p1y = loop.pos[i1 * 3 + 1];
  const p1z = loop.pos[i1 * 3 + 2];

  const x = p0x + (p1x - p0x) * f;
  const y = p0y + (p1y - p0y) * f;
  const z = p0z + (p1z - p0z) * f;
  const yaw = lerpAngle(loop.yaw[i0], loop.yaw[i1], f);

  const dx = p1x - p0x;
  const dz = p1z - p0z;
  const stepSec = step / 1000;
  const speed = stepSec > 0 ? Math.hypot(dx, dz) / stepSec : 0;

  return {
    x,
    y,
    z,
    yaw,
    speed,
    cycle: Math.max(0, cycle),
    elapsed,
    frac: clamp(elapsed / dur, 0, 1),
    flags: loop.flags[i0] ?? 0,
  };
}

/**
 * Compute the visual boundary factors for materialisation / dissolution.
 * 0 = invisible at the boundary, 1 = fully materialised mid-loop.
 */
export function loopBoundary(p: GhostPose, durationMs: number, windowMs: number): { in: number; out: number } {
  const w = Math.max(1, windowMs);
  const inF = clamp(p.elapsed / w, 0, 1);
  const outF = clamp((durationMs - p.elapsed) / w, 0, 1);
  return { in: inF, out: outF };
}

/** Build a LoopData from raw samples (feet positions) at 20 Hz. */
export function buildLoop(params: {
  id: number;
  ownerId: string;
  startTime: number;
  durationMs: number;
  samples: LoopSampleLike[];
}): LoopData {
  const count = params.samples.length;
  const pos = new Float32Array(count * 3);
  const yaw = new Float32Array(count);
  const flags = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const s = params.samples[i];
    pos[i * 3] = s.x;
    pos[i * 3 + 1] = s.y;
    pos[i * 3 + 2] = s.z;
    yaw[i] = s.yaw;
    flags[i] = s.flags;
  }
  return {
    id: params.id,
    ownerId: params.ownerId,
    startTime: params.startTime,
    durationMs: params.durationMs,
    count,
    pos,
    yaw,
    flags,
  };
}

/** Normalise an angle to [0, TAU). */
export function wrapAngle(a: number): number {
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
}
