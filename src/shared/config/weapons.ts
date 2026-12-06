/**
 * Central weapon configuration. All weapon behaviour, HUD data, view-model
 * colours and server validation derive from these definitions.
 */

export type WeaponId = 'pulse' | 'reaper' | 'shotgun' | 'railgun';

export interface GrenadeConfig {
  maxCarried: number;
  rechargeMs: number;
  fuseMs: number;
  radius: number;
  maxDamage: number;
  minDamage: number;
  throwSpeed: number;
  upwardBoost: number;
}

export interface WeaponConfig {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4;
  name: string;
  shortName: string;
  role: string;
  description: string;
  /** Damage per bullet/pellet, body hit. */
  damage: number;
  headshotMultiplier: number;
  /** Minimum time between shots in ms. */
  fireIntervalMs: number;
  magSize: number;
  reloadMs: number;
  range: number;
  /** Number of independent pellets (shotgun). */
  pellets: number;
  /** Base cone radius in degrees (each pellet randomises independently). */
  spreadDeg: number;
  /** Extra spread bloom per shot in degrees. */
  bloomPerShotDeg: number;
  /** Maximum bloom in degrees. */
  maxBloomDeg: number;
  /** Camera kick in degrees (applied client-side). */
  kickPitch: number;
  kickYaw: number;
  /** Railgun charge time; 0 for non-charged weapons. */
  chargeMs: number;
  /** Damage falloff start/end distances (0 = no falloff). */
  falloffStart: number;
  falloffEnd: number;
  falloffMin: number;
  /** View-model and FX colours. */
  color: number;
  glow: number;
  tracerWidth: number;
  muzzleScale: number;
  /** UI accent (CSS). */
  css: string;
  icon: string;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pulse: {
    id: 'pulse',
    slot: 1,
    name: 'PHANTOM PULSE',
    shortName: 'PULSE',
    role: 'ENERGY ASSAULT RIFLE',
    description:
      'Reliable all-range energy rifle. Controlled recoil, stable bloom and a forgiving mag make it the ideal first weapon.',
    damage: 17,
    headshotMultiplier: 2,
    fireIntervalMs: 110,
    magSize: 30,
    reloadMs: 1700,
    range: 140,
    pellets: 1,
    spreadDeg: 0.5,
    bloomPerShotDeg: 0.32,
    maxBloomDeg: 2.4,
    kickPitch: 0.95,
    kickYaw: 0.28,
    chargeMs: 0,
    falloffStart: 55,
    falloffEnd: 110,
    falloffMin: 0.72,
    color: 0x28e6ff,
    glow: 0x9afcff,
    tracerWidth: 0.035,
    muzzleScale: 1,
    css: '#37f0ff',
    icon: '⌁',
  },
  reaper: {
    id: 'reaper',
    slot: 2,
    name: 'VOID REAPER',
    shortName: 'REAPER',
    role: 'AUTO ENERGY SMG',
    description:
      'Ferocious close-quarters SMG. Huge magazine and rate of fire, strong climb, best when you are already inside a ghost’s loop.',
    damage: 11,
    headshotMultiplier: 1.75,
    fireIntervalMs: 64,
    magSize: 42,
    reloadMs: 1450,
    range: 90,
    pellets: 1,
    spreadDeg: 1.35,
    bloomPerShotDeg: 0.42,
    maxBloomDeg: 6.2,
    kickPitch: 1.55,
    kickYaw: 0.55,
    chargeMs: 0,
    falloffStart: 25,
    falloffEnd: 65,
    falloffMin: 0.5,
    color: 0xb768ff,
    glow: 0xe6c2ff,
    tracerWidth: 0.03,
    muzzleScale: 0.85,
    css: '#c07bff',
    icon: '⁙',
  },
  shotgun: {
    id: 'shotgun',
    slot: 3,
    name: 'CHRONO SHOTGUN',
    shortName: 'CHRONO',
    role: 'ENERGY SCATTER WEAPON',
    description:
      'Twelve independent pellets per discharge. Point-blank it deletes a ghost; at range it rewards patience and flanking.',
    damage: 11,
    headshotMultiplier: 1.5,
    fireIntervalMs: 900,
    magSize: 6,
    reloadMs: 2400,
    range: 36,
    pellets: 12,
    spreadDeg: 6.2,
    bloomPerShotDeg: 0,
    maxBloomDeg: 0,
    kickPitch: 3.1,
    kickYaw: 0.8,
    chargeMs: 0,
    falloffStart: 8,
    falloffEnd: 26,
    falloffMin: 0.25,
    color: 0xffa23f,
    glow: 0xffe2a8,
    tracerWidth: 0.045,
    muzzleScale: 1.7,
    css: '#ffb45c',
    icon: '⁂',
  },
  railgun: {
    id: 'railgun',
    slot: 4,
    name: 'RIFT RAILGUN',
    shortName: 'RIFT',
    role: 'PRECISION ELECTROMAGNETIC',
    description:
      'Charge, predict, delete. Extreme accuracy and damage; the ultimate weapon for reading a ghost’s repeating trajectory.',
    damage: 85,
    headshotMultiplier: 2,
    fireIntervalMs: 1350,
    magSize: 4,
    reloadMs: 2800,
    range: 220,
    pellets: 1,
    spreadDeg: 0.02,
    bloomPerShotDeg: 0,
    maxBloomDeg: 0,
    kickPitch: 2.6,
    kickYaw: 0.3,
    chargeMs: 820,
    falloffStart: 0,
    falloffEnd: 0,
    falloffMin: 1,
    color: 0x7a8dff,
    glow: 0xd6dcff,
    tracerWidth: 0.12,
    muzzleScale: 2.1,
    css: '#8f9dff',
    icon: '⟁',
  },
};

export const WEAPON_LIST: WeaponConfig[] = [
  WEAPONS.pulse,
  WEAPONS.reaper,
  WEAPONS.shotgun,
  WEAPONS.railgun,
];

export function weaponBySlot(slot: number): WeaponConfig | null {
  if (slot < 1 || slot > 4) return null;
  return WEAPON_LIST[slot - 1] ?? null;
}

export const GRENADE: GrenadeConfig = {
  maxCarried: 2,
  rechargeMs: 13_000,
  fuseMs: 1650,
  radius: 6.5,
  maxDamage: 72,
  minDamage: 18,
  throwSpeed: 21,
  upwardBoost: 3.2,
};

export const SCAN = {
  cooldownMs: 14_000,
  durationMs: 3_500,
  radius: 42,
  /** Ghosts highlighted through walls during the pulse. */
  revealOnly: true,
} as const;

export const DEFAULT_LOADOUT: WeaponId = 'pulse';

/** Damage multiplier from range falloff (1 at falloffStart, min at falloffEnd). */
export function falloffFactor(cfg: WeaponConfig, distance: number): number {
  if (cfg.falloffStart <= 0) return 1;
  if (distance <= cfg.falloffStart) return 1;
  if (distance >= cfg.falloffEnd) return cfg.falloffMin;
  const t = (distance - cfg.falloffStart) / (cfg.falloffEnd - cfg.falloffStart);
  return 1 + (cfg.falloffMin - 1) * t;
}

/** Maximum permitted angle from the aim direction for server-side validation. */
export function maxPelletSpreadDeg(cfg: WeaponConfig): number {
  return cfg.spreadDeg + cfg.maxBloomDeg + 1.0;
}
