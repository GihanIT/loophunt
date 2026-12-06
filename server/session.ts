import type { WebSocket } from 'ws';
import { MAX_HEALTH, STATUS, type StatusCode } from '../src/shared/constants';
import { DEFAULT_LOADOUT, WEAPONS, type WeaponId } from '../src/shared/config/weapons';
import type { LoopSampleLike } from '../src/shared/temporal/loopMath';
import type { LoopData, ServerMessage } from '../src/shared/types';
import type { Room } from './Room';

export interface WeaponRuntime {
  ammo: number;
  reloadEndAt: number;
  nextFireAt: number;
}

export type WeaponStates = Record<WeaponId, WeaponRuntime>;

export interface LiveHistorySample {
  t: number;
  x: number;
  y: number;
  z: number;
  flags: number;
}

export interface Session {
  id: string;
  ws: WebSocket;
  room: Room | null;
  send: (msg: ServerMessage) => void;

  // identity
  name: string;
  color: string;
  loadout: WeaponId;
  profileReady: boolean;

  // lobby
  ready: boolean;

  // live movement
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flags: number;
  lastInputAt: number;
  lastInputSeq: number;
  rtt: number;
  /** Short validated live-position history for Phase Backlash hit checks. */
  history: LiveHistorySample[];

  // temporal recording
  buffer: LoopSampleLike[];
  recordStartAt: number;
  nextSampleAt: number;
  activeLoop: LoopData | null;
  commitReadyAt: number;

  // lifecycle
  health: number;
  status: StatusCode;
  respawnAt: number;
  reconEndsAt: number;

  // combat
  weapon: WeaponId;
  weapons: WeaponStates;
  chargeStartAt: number | null;
  grenades: number;
  nextGrenadeAt: number;
  scanReadyAt: number;
  lastDamageDirX: number;
  lastDamageDirZ: number;
  lastDamageAt: number;

  // scoring
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  paradoxes: number;
  beaconScores: number;
  damageDealt: number;
  weaponKills: Record<string, number>;
  damageLog: Map<string, { amount: number; at: number }>;
  beaconClaims: Map<number, { loopId: number; cycle: number }>;

  // Anchor Sync
  anchorProgressMs: number;
  anchorContested: boolean;
  anchorLocks: number;

  // abuse protection
  msgWindowStart: number;
  msgCount: number;
}

export function createWeaponStates(): WeaponStates {
  const out = {} as WeaponStates;
  (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
    out[id] = { ammo: WEAPONS[id].magSize, reloadEndAt: 0, nextFireAt: 0 };
  });
  return out;
}

export function makeSession(id: string, ws: WebSocket, send: (msg: ServerMessage) => void): Session {
  return {
    id,
    ws,
    room: null,
    send,
    name: 'PILOT',
    color: '#37f0ff',
    loadout: DEFAULT_LOADOUT,
    profileReady: false,
    ready: false,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    flags: 0,
    lastInputAt: 0,
    lastInputSeq: 0,
    rtt: 0,
    history: [],
    buffer: [],
    recordStartAt: 0,
    nextSampleAt: 0,
    activeLoop: null,
    commitReadyAt: 0,
    health: MAX_HEALTH,
    status: STATUS.COUNTDOWN,
    respawnAt: 0,
    reconEndsAt: 0,
    weapon: DEFAULT_LOADOUT,
    weapons: createWeaponStates(),
    chargeStartAt: null,
    grenades: 2,
    nextGrenadeAt: 0,
    scanReadyAt: 0,
    lastDamageDirX: 0,
    lastDamageDirZ: 0,
    lastDamageAt: 0,
    score: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    paradoxes: 0,
    beaconScores: 0,
    damageDealt: 0,
    weaponKills: {},
    damageLog: new Map(),
    beaconClaims: new Map(),
    anchorProgressMs: 0,
    anchorContested: false,
    anchorLocks: 0,
    msgWindowStart: 0,
    msgCount: 0,
  };
}

export function resetWeaponStates(s: Session): void {
  (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
    s.weapons[id] = { ammo: WEAPONS[id].magSize, reloadEndAt: 0, nextFireAt: 0 };
  });
  s.weapon = s.loadout;
  s.chargeStartAt = null;
}
