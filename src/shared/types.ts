import type { WeaponId } from './config/weapons';
import type { StatusCode } from './constants';

export type { WeaponId };

export type MapId =
  | 'neon-foundry'
  | 'orbital-rift'
  | 'cryo-vault'
  | 'neon-bazaar'
  | 'hades-deep'
  | 'xeno-archive'
  | 'iron-requiem';
export type GameMode = 'anchor' | 'classic';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerProfile {
  name: string;
  color: string;
  loadout: WeaponId;
}

/** Immutable 10-second recording committed to a ghost. */
export interface LoopData {
  /** Globally increasing within a room. 0 means "none". */
  id: number;
  ownerId: string;
  /** Server time (ms) at which cycle 0 begins. May be slightly in the future. */
  startTime: number;
  durationMs: number;
  count: number;
  /** Interleaved feet positions x,y,z (Float32Array length = count*3). */
  pos: Float32Array;
  yaw: Float32Array;
  flags: Uint8Array;
}

/** Interpolated ghost state at a server timestamp. */
export interface GhostPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Horizontal speed in m/s derived from the recording. */
  speed: number;
  /** Which repetition of the loop we are in. */
  cycle: number;
  /** Time inside the current cycle, ms. */
  elapsed: number;
  /** 0..1 progress inside the cycle. */
  frac: number;
  flags: number;
}

export type MatchPhase = 'lobby' | 'countdown' | 'warmup' | 'active' | 'ended';

export interface LobbyPlayer {
  id: string;
  name: string;
  color: string;
  ready: boolean;
  isHost: boolean;
  loadout: WeaponId;
}

export interface RoomState {
  code: string;
  hostId: string;
  mapId: MapId;
  mode: GameMode;
  players: LobbyPlayer[];
  maxPlayers: number;
  open: boolean;
}

/** Compact per-player state transmitted every snapshot. */
export type PlayerTuple = [
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  flags: number,
  health: number,
  status: StatusCode,
  loopId: number,
  score: number,
  kills: number,
  deaths: number,
  assists: number,
  paradoxes: number,
  ping: number,
  respawnIn: number,
  reconIn: number,
  anchorLocks: number,
];

export interface SelfState {
  health: number;
  weapon: WeaponId;
  ammoInMag: number;
  reloading: boolean;
  reloadRemainMs: number;
  grenades: number;
  grenadeRechargeMs: number;
  scanReadyInMs: number;
  scanDurationMs: number;
  commitReadyInMs: number;
  recordMs: number;
  canCommit: boolean;
  loopCycle: number;
  status: StatusCode;
  alive: boolean;
  charging: boolean;
  chargeMs: number;
  ping: number;
  lastDamageDirX: number;
  lastDamageDirZ: number;
  lastDamageAt: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  paradoxes: number;
  anchorProgressMs: number;
  anchorContested: boolean;
  anchorLocks: number;
}

export interface AnchorState {
  index: number;
  x: number;
  y: number;
  z: number;
  rotateAt: number;
  contested: boolean;
  suddenDeath: boolean;
}

export interface BeaconState {
  id: number;
  x: number;
  y: number;
  z: number;
  active: boolean;
  /** Server time when the active set next rotates. */
  rotateAt: number;
  claimedByYou: boolean;
}

export interface StateMessage {
  type: 'state';
  t: number;
  phase: MatchPhase;
  mode: GameMode;
  anchor: AnchorState | null;
  suddenDeath: boolean;
  countdownEndsAt: number;
  warmupEndsAt: number;
  matchEndsAt: number;
  players: PlayerTuple[];
  beacons: BeaconState[];
  self: SelfState;
  tick: number;
}

export interface RosterEntry {
  id: string;
  name: string;
  color: string;
  loadout: WeaponId;
}

export interface BeginMatchMessage {
  type: 'beginMatch';
  mapId: MapId;
  mode: GameMode;
  serverTime: number;
  countdownEndsAt: number;
  warmupEndsAt: number;
  matchEndsAt: number; // 0 until warmup ends (match clock not started)
  roster: RosterEntry[];
  hostId: string;
}

export interface LoopWireMessage {
  type: 'loop';
  ownerId: string;
  loopId: number;
  startTime: number;
  durationMs: number;
  count: number;
  /** base64 packed int16 samples. */
  data: string;
  reason: 'commit' | 'initial';
}

export interface TracerSegment {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
}

export interface ShotHit {
  targetId: string;
  x: number;
  y: number;
  z: number;
  headshot: boolean;
}

export interface ShotMessage {
  type: 'shot';
  shooterId: string;
  weapon: WeaponId;
  segments: TracerSegment[];
  hits: ShotHit[];
}

export interface HitConfirmMessage {
  type: 'hitConfirm';
  targetId: string;
  headshot: boolean;
  damage: number;
  killed: boolean;
}

export interface HurtMessage {
  type: 'hurt';
  attackerId: string;
  amount: number;
  dirX: number;
  dirZ: number;
  health: number;
  source: 'weapon' | 'grenade' | 'paradox' | 'backlash';
}

export interface ElimMessage {
  type: 'elim';
  killerId: string;
  killerName: string;
  victimId: string;
  victimName: string;
  weapon: WeaponId | 'paradox' | 'grenade' | 'backlash';
  headshot: boolean;
  x: number;
  y: number;
  z: number;
  respawnInMs: number;
}

export interface RespawnMessage {
  type: 'respawn';
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface ParadoxMessage {
  type: 'paradox';
  aId: string;
  bId: string;
  x: number;
  y: number;
  z: number;
  damage: number;
}

export interface BacklashMessage {
  type: 'backlash';
  amount: number;
  health: number;
  x: number;
  y: number;
  z: number;
}

export interface AnchorLockMessage {
  type: 'anchorLock';
  playerId: string;
  playerName: string;
  locks: number;
  index: number;
  x: number;
  y: number;
  z: number;
  suddenDeath: boolean;
}

export interface ParadoxEventMessage {
  type: 'paradoxEvent';
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  seed: number;
}

export interface BeaconScoreMessage {
  type: 'beacon';
  playerId: string;
  beaconId: number;
  points: number;
  x: number;
  y: number;
  z: number;
}

export interface ScanMessage {
  type: 'scan';
  playerId: string;
  x: number;
  y: number;
  z: number;
}

export interface GrenadeSpawnMessage {
  type: 'grenade';
  grenadeId: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spawnAt: number;
  fuseMs: number;
}

export interface ExplosionMessage {
  type: 'explosion';
  x: number;
  y: number;
  z: number;
  radius: number;
  ownerId: string;
  grenadeId: number;
}

export interface MatchResultPlayer {
  id: string;
  name: string;
  color: string;
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  paradoxes: number;
  beaconScores: number;
  locks: number;
  bestWeapon: WeaponId | 'grenade' | '';
  damageDealt: number;
}

export interface ResultsMessage {
  type: 'results';
  mode: GameMode;
  winnerId: string | null;
  players: MatchResultPlayer[];
  serverTime: number;
}

export interface PongMessage {
  type: 'pong';
  t: number;
  serverTime: number;
}

export interface CorrectionMessage {
  type: 'correction';
  x: number;
  y: number;
  z: number;
}

export interface ErrorMessage {
  type: 'error';
  code: string;
  message: string;
}

export interface NoticeMessage {
  type: 'notice';
  message: string;
  tone?: 'info' | 'warn' | 'good';
}

/** Sent to every remaining pilot when the logical host leaves and the room closes. */
export interface RoomClosedMessage {
  type: 'roomClosed';
  reason: string;
}

export interface RoomMessage extends RoomState {
  type: 'room';
}

export interface HelloOkMessage {
  type: 'helloOk';
  id: string;
  serverTime: number;
}

export type ServerMessage =
  | StateMessage
  | BeginMatchMessage
  | LoopWireMessage
  | ShotMessage
  | HitConfirmMessage
  | HurtMessage
  | ElimMessage
  | RespawnMessage
  | ParadoxMessage
  | BacklashMessage
  | AnchorLockMessage
  | ParadoxEventMessage
  | BeaconScoreMessage
  | ScanMessage
  | GrenadeSpawnMessage
  | ExplosionMessage
  | ResultsMessage
  | PongMessage
  | CorrectionMessage
  | ErrorMessage
  | NoticeMessage
  | RoomClosedMessage
  | RoomMessage
  | HelloOkMessage;

// ---- Client -> server -----------------------------------------------------

export interface HelloMsg {
  type: 'hello';
  name: string;
  color: string;
  loadout: WeaponId;
  /** Wire protocol version; stale clients are rejected at handshake. */
  protocol: number;
  /** Hash of the bundled map content (IDs + authored versions). */
  mapVersion: string;
}

export interface SetLoadoutMsg {
  type: 'setLoadout';
  loadout: WeaponId;
  color: string;
}

export interface SetProfileMsg {
  type: 'setProfile';
  name: string;
  color: string;
  loadout: WeaponId;
}

export interface InputMsg {
  type: 'input';
  seq: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flags: number;
}

export interface FireMsg {
  type: 'fire';
  weapon: WeaponId;
  ox: number;
  oy: number;
  oz: number;
  fx: number;
  fy: number;
  fz: number;
  dirs: { x: number; y: number; z: number }[];
  rtt: number;
  charged: boolean;
}

export interface ChargeMsg {
  type: 'charge';
  active: boolean;
}

export interface GrenadeThrowMsg {
  type: 'grenadeThrow';
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface PingMsg {
  type: 'ping';
  t: number;
  rtt?: number;
}

export type ClientMessage =
  | HelloMsg
  | SetLoadoutMsg
  | SetProfileMsg
  | InputMsg
  | FireMsg
  | ChargeMsg
  | GrenadeThrowMsg
  | PingMsg
  | { type: 'createRoom'; mapId: MapId }
  | { type: 'joinRoom'; code: string }
  | { type: 'quickPlay' }
  | { type: 'setReady'; ready: boolean }
  | { type: 'setMap'; mapId: MapId }
  | { type: 'setMode'; mode: GameMode }
  | { type: 'startMatch' }
  | { type: 'rematch' }
  | { type: 'backToLobby' }
  | { type: 'leaveRoom' }
  | { type: 'commitLoop' }
  | { type: 'reload' }
  | { type: 'switchWeapon'; slot: number }
  | { type: 'scan' }
  | { type: 'debugKill'; targetId: string };
