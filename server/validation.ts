import { GAMEPLAY } from '../src/shared/config/gameplay';
import { WEAPONS, type WeaponId } from '../src/shared/config/weapons';
import { PLAYER_COLORS } from '../src/shared/constants';
import { angleBetweenDeg, normalize3 } from '../src/shared/sim/raycast';
import type { GameMode, MapId } from '../src/shared/types';
import { MAP_LIST } from '../src/shared/maps';

const MAP_IDS: MapId[] = MAP_LIST.map((map) => map.id);

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Strip control characters + collapse whitespace.
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  if (cleaned.length < 1) return null;
  return cleaned;
}

export function sanitizeColor(raw: unknown, fallback: string = PLAYER_COLORS[0]): string {
  if (typeof raw === 'string' && (PLAYER_COLORS as readonly string[]).includes(raw)) return raw;
  return fallback;
}

export function sanitizeLoadout(raw: unknown): WeaponId {
  if (typeof raw === 'string' && raw in WEAPONS) return raw as WeaponId;
  return 'pulse';
}

export function sanitizeGameMode(raw: unknown): GameMode {
  return raw === 'classic' ? 'classic' : 'anchor';
}

export function sanitizeMapId(raw: unknown): MapId | null {
  if (typeof raw === 'string' && (MAP_IDS as string[]).includes(raw)) return raw as MapId;
  return null;
}

export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 8) return null;
  return code;
}

export function sanitizeRtt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(600, raw));
}

/** Server-side sanity check for a movement update. */
export function validateMovement(
  px: number,
  py: number,
  pz: number,
  x: number,
  y: number,
  z: number,
  dtMs: number,
): boolean {
  if (![x, y, z].every(Number.isFinite)) return false;
  const dt = Math.max(0.001, Math.min(1.5, dtMs / 1000));
  const dist = Math.hypot(x - px, z - pz);
  const maxDist = GAMEPLAY.maxHorizontalSpeed * dt + GAMEPLAY.movementSlack;
  if (dist > maxDist) return false;
  if (Math.abs(y - py) > 4 + 20 * dt) return false;
  return true;
}

export interface AimValidation {
  forward: [number, number, number];
  dirs: [number, number, number][];
}

/**
 * Validates and normalises a shot. Every pellet must be inside the weapon's
 * spread cone around the client-reported aim direction. Returns null if the
 * shot is impossible.
 */
export function validateShot(
  forwardRaw: { x: number; y: number; z: number },
  dirsRaw: { x: number; y: number; z: number }[],
  weapon: WeaponId,
): AimValidation | null {
  if (!forwardRaw || ![forwardRaw.x, forwardRaw.y, forwardRaw.z].every(Number.isFinite)) return null;
  const fLen = Math.hypot(forwardRaw.x, forwardRaw.y, forwardRaw.z);
  if (fLen < 0.9 || fLen > 1.1) return null;
  const forward = normalize3(forwardRaw.x, forwardRaw.y, forwardRaw.z);
  if (!Array.isArray(dirsRaw) || dirsRaw.length === 0) return null;
  const cfg = WEAPONS[weapon];
  if (!cfg) return null;
  const maxDirs = Math.min(cfg.pellets, GAMEPLAY.maxPellets);
  if (dirsRaw.length > maxDirs) return null;
  const maxAngle = cfg.spreadDeg + cfg.maxBloomDeg + 1.0;
  const dirs: [number, number, number][] = [];
  for (const d of dirsRaw) {
    if (!d || ![d.x, d.y, d.z].every(Number.isFinite)) return null;
    const len = Math.hypot(d.x, d.y, d.z);
    if (len < 0.5 || len > 2) return null;
    const n = normalize3(d.x, d.y, d.z);
    const angle = angleBetweenDeg(forward[0], forward[1], forward[2], n[0], n[1], n[2]);
    if (!Number.isFinite(angle) || angle > maxAngle) return null;
    dirs.push(n);
  }
  return { forward, dirs };
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
