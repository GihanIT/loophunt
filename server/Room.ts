import {
  ANCHOR,
  BEACONS,
  COUNTDOWN_MS,
  LOOP_ACTIVATION_DELAY_MS,
  LOOP_COMMIT_COOLDOWN_MS,
  LOOP_MS,
  LOOP_SAMPLES,
  MATCH_MS,
  MAX_HEALTH,
  MAX_PLAYERS,
  MOVE,
  NET,
  PARADOX,
  PARADOX_EVENT,
  PHASE_BACKLASH,
  RECONSTRUCTION_MS,
  RESPAWN_MS,
  SCORE,
  SAMPLE_MS,
  SNAPSHOT_MS,
  STATUS,
  TICK_MS,
  WARMUP_MS,
  clamp,
} from '../src/shared/constants';
import { GAMEPLAY } from '../src/shared/config/gameplay';
import { falloffFactor, GRENADE, SCAN, WEAPONS, weaponBySlot, type WeaponId } from '../src/shared/config/weapons';
import { getMap, getMapColliders } from '../src/shared/maps';
import type { Collider } from '../src/shared/sim/collision';
import { hasLineOfSight, normalize3, rayGhost, rayPilotBody, raycastWorld } from '../src/shared/sim/raycast';
import { loopCycleAt, loopPoseAt } from '../src/shared/temporal/loopMath';
import { loopToWire } from '../src/shared/temporal/encoding';
import type {
  AnchorState,
  BeaconState,
  GhostPose,
  ClientMessage,
  ElimMessage,
  LoopData,
  GameMode,
  MapId,
  MatchResultPlayer,
  PlayerTuple,
  RoomMessage,
  SelfState,
  ServerMessage,
  ShotHit,
  TracerSegment,
} from '../src/shared/types';
import type { MapDefinition, SpawnPoint } from '../src/shared/maps/types';
import { createWeaponStates, resetWeaponStates, type LiveHistorySample, type Session } from './session';
import { sanitizeColor, sanitizeGameMode, sanitizeLoadout, sanitizeMapId, sanitizeRtt, validateMovement, validateShot } from './validation';

const LOOP_MIN_SAMPLES = LOOP_SAMPLES - 4;

/** Optional shorter match for local testing (does not affect recording/loop timing). */
const MATCH_LENGTH_MS = Number(process.env.LOOPHUNT_MATCH_MS) > 10000 ? Number(process.env.LOOPHUNT_MATCH_MS) : MATCH_MS;
/** QA-only elimination hook; never enabled in normal builds. */
const TEST_HOOKS = process.env.LOOPHUNT_TEST_HOOKS === '1';

interface GrenadeEntity {
  id: number;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuseAt: number;
}

interface PairState {
  lastAt: number;
  separated: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Room {
  readonly code: string;
  readonly isPublic: boolean;
  hostId = '';
  mapId: MapId = 'neon-foundry';
  mode: GameMode = 'anchor';
  phase: 'lobby' | 'countdown' | 'warmup' | 'active' | 'ended' = 'lobby';
  sessions = new Map<string, Session>();

  private map: MapDefinition;
  private colliders: Collider[];
  private timer: NodeJS.Timeout | null = null;
  private disposed = false;
  private onDispose: (room: Room) => void;
  private loopCounter = 0;
  private lastTickAt = 0;
  private tickCount = 0;
  private lastSnapshotAt = 0;
  private countdownEndsAt = 0;
  private warmupEndsAt = 0;
  private matchEndsAt = 0;
  private matchStartAt = 0;
  private paradoxPairs = new Map<string, PairState>();
  private grenades: GrenadeEntity[] = [];
  private grenadeSeq = 0;
  private resultsSent = false;
  private anchorIndex = 0;
  private anchorRotateAt = 0;
  private anchorContested = false;
  private suddenDeath = false;
  private suddenDeathEndsAt = 0;
  private paradoxEventSeq = 0;
  private lastParadoxEventAt = 0;
  private lastAnchorEvalAt = 0;

  constructor(code: string, isPublic: boolean, onDispose: (room: Room) => void) {
    this.code = code;
    this.isPublic = isPublic;
    this.onDispose = onDispose;
    this.map = getMap(this.mapId);
    this.colliders = getMapColliders(this.mapId);
    this.lastTickAt = Date.now();
    this.timer = setInterval(this.tick, TICK_MS);
  }

  // =========================================================================
  // Lobby
  // =========================================================================

  addPlayer(s: Session): void {
    this.sessions.set(s.id, s);
    s.room = this;
    s.ready = false;
    if (!this.hostId || !this.sessions.has(this.hostId)) this.hostId = s.id;
    this.resetSessionForLobby(s);
    this.broadcastRoom();
  }

  removePlayer(s: Session): void {
    if (!this.sessions.has(s.id)) return;
    const wasHost = this.hostId === s.id;
    this.sessions.delete(s.id);
    s.room = null;
    this.grenades = this.grenades.filter((g) => g.ownerId !== s.id);
    for (const key of [...this.paradoxPairs.keys()]) {
      if (key.includes(s.id)) this.paradoxPairs.delete(key);
    }
    if (wasHost) {
      // Approved M4 behavior: a room is owned by its logical host and closes
      // when that host leaves. Remaining pilots are detached and notified.
      this.closeRoom(`${s.name} (HOST) LEFT — ROOM CLOSED`);
      return;
    }
    if (this.sessions.size === 0) {
      this.dispose();
      return;
    }
    if (this.phase === 'lobby') {
      this.broadcastRoom();
      return;
    }
    if (this.phase === 'ended') {
      this.broadcastRoom();
      return;
    }
    // Active/countdown/warmup: require at least 2 pilots.
    if (this.sessions.size < 2) {
      this.disbandMatch('MATCH DISBANDED — NOT ENOUGH PILOTS');
      return;
    }
    this.broadcastRoom();
    this.broadcast({ type: 'notice', message: `${s.name} DISCONNECTED`, tone: 'warn' });
  }

  /** Close the room, detach every remaining pilot, and stop the simulation. */
  private closeRoom(reason: string): void {
    for (const remaining of this.sessions.values()) {
      remaining.room = null;
      remaining.ready = false;
      remaining.send({ type: 'roomClosed', reason });
    }
    this.sessions.clear();
    this.hostId = '';
    this.dispose();
  }

  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.onDispose(this);
  }

  private resetSessionForLobby(s: Session): void {
    s.health = MAX_HEALTH;
    s.status = STATUS.COUNTDOWN;
    s.activeLoop = null;
    s.recordStartAt = 0;
    s.buffer = [];
    s.nextSampleAt = 0;
    s.commitReadyAt = 0;
    s.respawnAt = 0;
    s.reconEndsAt = 0;
    s.chargeStartAt = null;
    s.grenades = GRENADE.maxCarried;
    s.nextGrenadeAt = 0;
    s.scanReadyAt = 0;
    s.damageLog.clear();
    s.beaconClaims.clear();
    s.history = [];
    s.anchorProgressMs = 0;
    s.anchorContested = false;
    s.anchorLocks = 0;
    s.weaponKills = {};
    s.score = 0;
    s.kills = 0;
    s.deaths = 0;
    s.assists = 0;
    s.paradoxes = 0;
    s.beaconScores = 0;
    s.damageDealt = 0;
    s.lastDamageAt = 0;
    s.weapons = createWeaponStates();
    s.weapon = s.loadout;
  }

  private roomStateFor(viewer: Session): RoomMessage {
    return {
      type: 'room',
      code: this.code,
      hostId: this.hostId,
      mapId: this.mapId,
      mode: this.mode,
      maxPlayers: MAX_PLAYERS,
      open: this.phase === 'lobby',
      players: [...this.sessions.values()].map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color,
        ready: s.id === this.hostId ? true : s.ready,
        isHost: s.id === this.hostId,
        loadout: s.loadout,
      })),
    };
  }

  private broadcastRoom(): void {
    for (const s of this.sessions.values()) s.send(this.roomStateFor(s));
  }

  private broadcast(msg: ServerMessage, exceptId?: string): void {
    for (const s of this.sessions.values()) {
      if (s.id === exceptId) continue;
      s.send(msg);
    }
  }

  private noticeTo(s: Session, message: string, tone: 'info' | 'warn' | 'good' = 'info'): void {
    s.send({ type: 'notice', message, tone });
  }

  private errorTo(s: Session, code: string, message: string): void {
    s.send({ type: 'error', code, message });
  }

  // =========================================================================
  // Message routing
  // =========================================================================

  handleMessage(s: Session, msg: ClientMessage): void {
    const now = Date.now();
    switch (msg.type) {
      case 'setReady':
        if (this.phase !== 'lobby') return;
        s.ready = msg.ready === true;
        this.broadcastRoom();
        break;
      case 'setMap': {
        if (this.phase !== 'lobby' || s.id !== this.hostId) return;
        const id = sanitizeMapId(msg.mapId);
        if (!id) return;
        this.mapId = id;
        this.map = getMap(id);
        this.colliders = getMapColliders(id);
        this.broadcastRoom();
        break;
      }
      case 'setMode': {
        if (this.phase !== 'lobby' || s.id !== this.hostId) return;
        this.mode = sanitizeGameMode(msg.mode);
        this.broadcastRoom();
        break;
      }
      case 'setLoadout': {
        if (this.phase !== 'lobby') return;
        s.loadout = sanitizeLoadout(msg.loadout);
        s.color = sanitizeColor(msg.color, s.color);
        this.broadcastRoom();
        break;
      }
      case 'startMatch':
        this.startMatch(s);
        break;
      case 'input':
        this.handleInput(s, msg, now);
        break;
      case 'commitLoop':
        this.handleCommit(s, now);
        break;
      case 'reload':
        this.handleReload(s, now);
        break;
      case 'switchWeapon':
        this.handleSwitch(s, now, msg.slot);
        break;
      case 'fire':
        this.handleFire(s, msg, now);
        break;
      case 'charge':
        this.handleCharge(s, msg.active, now);
        break;
      case 'grenadeThrow':
        this.handleGrenadeThrow(s, msg, now);
        break;
      case 'scan':
        this.handleScan(s, now);
        break;
      case 'rematch':
        this.rematch(s);
        break;
      case 'backToLobby':
        this.backToLobby(s);
        break;
      case 'debugKill':
        if (TEST_HOOKS) this.debugKill(s, msg.targetId);
        break;
      default:
        break;
    }
  }

  // =========================================================================
  // Match lifecycle
  // =========================================================================

  private startMatch(initiator: Session, force = false): void {
    if (this.phase !== 'lobby') return;
    if (initiator.id !== this.hostId) {
      this.noticeTo(initiator, 'ONLY THE HOST CAN START THE MATCH', 'warn');
      return;
    }
    if (this.sessions.size < 2) {
      this.noticeTo(initiator, 'AT LEAST 2 PILOTS REQUIRED', 'warn');
      return;
    }
    if (!force) {
      const unready = [...this.sessions.values()].filter((p) => p.id !== this.hostId && !p.ready);
      if (unready.length > 0) {
        this.noticeTo(initiator, `${unready.length} PILOT${unready.length > 1 ? 'S' : ''} NOT READY`, 'warn');
        return;
      }
    }
    const now = Date.now();
    this.phase = 'countdown';
    this.countdownEndsAt = now + COUNTDOWN_MS;
    this.warmupEndsAt = this.countdownEndsAt + WARMUP_MS;
    this.matchEndsAt = 0;
    this.matchStartAt = 0;
    this.loopCounter = 0;
    this.paradoxPairs.clear();
    this.grenades = [];
    this.grenadeSeq = 0;
    this.resultsSent = false;
    this.anchorIndex = 0;
    this.anchorRotateAt = 0;
    this.anchorContested = false;
    this.suddenDeath = false;
    this.suddenDeathEndsAt = 0;
    this.paradoxEventSeq = 0;
    this.lastParadoxEventAt = 0;
    this.map = getMap(this.mapId);
    this.colliders = getMapColliders(this.mapId);

    const spawnList = shuffle(this.map.spawns);
    let i = 0;
    for (const p of this.sessions.values()) {
      p.ready = false;
      this.resetForMatch(p, spawnList[i % spawnList.length], now);
      i++;
    }

    const roster = [...this.sessions.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      loadout: p.loadout,
    }));
    const begin = {
      type: 'beginMatch' as const,
      mapId: this.mapId,
      mode: this.mode,
      serverTime: now,
      countdownEndsAt: this.countdownEndsAt,
      warmupEndsAt: this.warmupEndsAt,
      matchEndsAt: 0,
      roster,
      hostId: this.hostId,
    };
    for (const p of this.sessions.values()) p.send(begin);
  }

  private resetForMatch(s: Session, spawn: SpawnPoint, now: number): void {
    s.health = MAX_HEALTH;
    s.status = STATUS.COUNTDOWN;
    s.x = spawn.x;
    s.y = spawn.y;
    s.z = spawn.z;
    s.yaw = spawn.yaw;
    s.pitch = 0;
    s.flags = 0;
    s.lastInputAt = now;
    s.lastInputSeq = 0;
    s.buffer = [];
    s.recordStartAt = 0;
    s.nextSampleAt = 0;
    s.activeLoop = null;
    s.commitReadyAt = 0;
    s.respawnAt = 0;
    s.reconEndsAt = 0;
    s.score = 0;
    s.kills = 0;
    s.deaths = 0;
    s.assists = 0;
    s.paradoxes = 0;
    s.beaconScores = 0;
    s.damageDealt = 0;
    s.weaponKills = {};
    s.damageLog.clear();
    s.beaconClaims.clear();
    s.history = [{ t: now, x: s.x, y: s.y, z: s.z, flags: 0 }];
    s.anchorProgressMs = 0;
    s.anchorContested = false;
    s.anchorLocks = 0;
    s.weapons = createWeaponStates();
    s.weapon = s.loadout;
    s.chargeStartAt = null;
    s.grenades = GRENADE.maxCarried;
    s.nextGrenadeAt = 0;
    s.scanReadyAt = 0;
    s.lastDamageAt = 0;
    s.lastDamageDirX = 0;
    s.lastDamageDirZ = 0;
    s.ready = false;
  }

  private beginWarmup(now: number): void {
    this.phase = 'warmup';
    this.warmupEndsAt = now + WARMUP_MS;
    for (const s of this.sessions.values()) {
      s.status = STATUS.RECON;
      s.health = MAX_HEALTH;
      s.activeLoop = null;
      s.reconEndsAt = this.warmupEndsAt;
      resetWeaponStates(s);
      s.grenades = GRENADE.maxCarried;
      s.nextGrenadeAt = 0;
      s.scanReadyAt = 0;
      s.chargeStartAt = null;
      s.history = [{ t: now, x: s.x, y: s.y, z: s.z, flags: 0 }];
      s.anchorProgressMs = 0;
      s.anchorContested = false;
      this.startRecording(s, now);
    }
    this.broadcast({
      type: 'notice',
      message: 'RECORDING INITIAL LOOP — 10s',
      tone: 'info',
    });
  }

  private beginActive(now: number): void {
    this.phase = 'active';
    this.matchStartAt = now;
    this.matchEndsAt = now + MATCH_LENGTH_MS;
    this.anchorIndex = 0;
    this.anchorRotateAt = now + ANCHOR.rotateMs;
    this.anchorContested = false;
    this.suddenDeath = false;
    this.suddenDeathEndsAt = 0;
    this.lastAnchorEvalAt = now;
    this.lastParadoxEventAt = 0;
    for (const p of this.sessions.values()) {
      p.anchorProgressMs = 0;
      p.anchorContested = false;
    }
    for (const s of this.sessions.values()) {
      if (s.status === STATUS.RECON) {
        this.makeLoop(s, now, 'initial');
      }
    }
    this.broadcast({
      type: 'notice',
      message: 'GHOSTS SYNCHRONISED — HUNT BEGINS',
      tone: 'good',
    });
  }

  private endMatch(now: number, forcedWinnerId?: string | null): void {
    if (this.phase !== 'active') return;
    this.phase = 'ended';
    this.matchEndsAt = now;
    this.grenades = [];
    const results = this.buildResults(now, forcedWinnerId);
    this.resultsSent = true;
    this.broadcast(results);
  }

  private buildResults(now: number, forcedWinnerId?: string | null) {
    const list: MatchResultPlayer[] = [...this.sessions.values()].map((s) => {
      let best: WeaponId | 'grenade' | '' = '';
      let bestKills = 0;
      for (const [w, k] of Object.entries(s.weaponKills)) {
        if (w === 'paradox') continue;
        if (k > bestKills) {
          bestKills = k;
          best = w as WeaponId | 'grenade';
        }
      }
      return {
        id: s.id,
        name: s.name,
        color: s.color,
        score: this.mode === 'classic' ? s.score : 0,
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        paradoxes: s.paradoxes,
        beaconScores: s.beaconScores,
        locks: s.anchorLocks,
        bestWeapon: best,
        damageDealt: Math.round(s.damageDealt),
      };
    });
    if (this.mode === 'anchor') {
      list.sort((a, b) => b.locks - a.locks || b.damageDealt - a.damageDealt || a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths);
    }
    let winnerId: string | null = forcedWinnerId ?? (list.length > 0 ? list[0].id : null);
    if (forcedWinnerId === undefined && this.mode === 'anchor' && list.length > 1 && list[0].locks === list[1].locks) {
      winnerId = null;
    }
    return {
      type: 'results' as const,
      mode: this.mode,
      winnerId,
      players: list,
      serverTime: now,
    };
  }

  private startSuddenDeath(now: number): void {
    this.suddenDeath = true;
    this.suddenDeathEndsAt = now + ANCHOR.suddenDeathMs;
    this.matchEndsAt = this.suddenDeathEndsAt;
    for (const s of this.sessions.values()) {
      s.anchorProgressMs = 0;
      s.anchorContested = false;
    }
    this.broadcast({ type: 'notice', message: 'SUDDEN DEATH — NEXT ANCHOR WINS', tone: 'warn' });
  }

  private handleTimeExpired(now: number): void {
    if (this.mode !== 'anchor') {
      this.endMatch(now);
      return;
    }
    const list = [...this.sessions.values()];
    let top = -1;
    let leaders: Session[] = [];
    for (const s of list) {
      if (s.anchorLocks > top) {
        top = s.anchorLocks;
        leaders = [s];
      } else if (s.anchorLocks === top) {
        leaders.push(s);
      }
    }
    if (leaders.length === 1) {
      this.endMatch(now, leaders[0].id);
    } else {
      this.startSuddenDeath(now);
    }
  }

  private finishSuddenDeath(now: number): void {
    const list = [...this.sessions.values()];
    let top = -1;
    let leaders: Session[] = [];
    for (const s of list) {
      if (s.anchorLocks > top) {
        top = s.anchorLocks;
        leaders = [s];
      } else if (s.anchorLocks === top) {
        leaders.push(s);
      }
    }
    this.endMatch(now, leaders.length === 1 ? leaders[0].id : null);
  }

  private rematch(initiator: Session): void {
    if (this.phase !== 'ended') return;
    if (initiator.id !== this.hostId) {
      this.noticeTo(initiator, 'ONLY THE HOST CAN START A REMATCH', 'warn');
      return;
    }
    this.phase = 'lobby';
    this.startMatch(initiator, true);
  }

  private backToLobby(initiator: Session): void {
    if (this.phase !== 'ended') return;
    void initiator;
    this.phase = 'lobby';
    this.resultsSent = false;
    this.grenades = [];
    this.paradoxPairs.clear();
    for (const s of this.sessions.values()) {
      s.ready = false;
      this.resetSessionForLobby(s);
    }
    this.broadcastRoom();
  }

  private disbandMatch(reason: string): void {
    if (this.phase === 'lobby') return;
    this.phase = 'lobby';
    this.grenades = [];
    this.paradoxPairs.clear();
    this.resultsSent = false;
    for (const s of this.sessions.values()) {
      s.ready = false;
      this.resetSessionForLobby(s);
    }
    this.broadcast({ type: 'notice', message: reason, tone: 'warn' });
    this.broadcastRoom();
  }

  // =========================================================================
  // Simulation tick
  // =========================================================================

  private tick = (): void => {
    if (this.disposed) return;
    try {
      const now = Date.now();
      const dt = clamp((now - this.lastTickAt) / 1000, 0, 0.1);
      this.lastTickAt = now;
      this.tickCount++;

      if (this.phase === 'countdown' && now >= this.countdownEndsAt) {
        this.beginWarmup(Date.now());
      } else if (this.phase === 'warmup' && now >= this.warmupEndsAt) {
        this.beginActive(Date.now());
      } else if (this.phase === 'active') {
        if (!this.suddenDeath && now >= this.matchEndsAt) this.handleTimeExpired(Date.now());
        else if (this.suddenDeath && now >= this.suddenDeathEndsAt) this.finishSuddenDeath(Date.now());
      }

      const t = Date.now();
      if (this.phase === 'warmup' || this.phase === 'active') {
        this.sampleRecordings(t);
        this.updateWeaponStates(t);
        this.updateGrenadeRecharge(t);
        this.processRespawns(t);
        this.processReconciliations(t);
      }
      if (this.phase === 'active') {
        this.stepGrenades(dt, t);
        if (this.mode === 'anchor') this.evaluateAnchor(t);
        else this.evaluateBeacons(t);
        this.evaluateParadox(t);
        this.evaluateParadoxEvent(t);
      }
      if (now - this.lastSnapshotAt >= SNAPSHOT_MS - 8) {
        this.lastSnapshotAt = now;
        this.broadcastSnapshots(now);
      }
    } catch (err) {
      console.error('[room] tick error', err);
    }
  };

  private sampleRecordings(now: number): void {
    for (const s of this.sessions.values()) {
      if (s.status !== STATUS.ACTIVE && s.status !== STATUS.RECON) continue;
      if (!s.recordStartAt) continue;
      let pushed = 0;
      while (now >= s.nextSampleAt && pushed < 4) {
        s.buffer.push({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, flags: s.flags });
        if (s.buffer.length > LOOP_SAMPLES) s.buffer.shift();
        s.nextSampleAt += SAMPLE_MS;
        pushed++;
      }
      if (now > s.nextSampleAt + SAMPLE_MS * 4) s.nextSampleAt = now + SAMPLE_MS;
    }
  }

  private startRecording(s: Session, now: number): void {
    s.buffer = [];
    s.recordStartAt = now;
    s.nextSampleAt = now;
    s.commitReadyAt = now;
    s.buffer.push({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, flags: s.flags });
    s.nextSampleAt = now + SAMPLE_MS;
  }

  private updateWeaponStates(now: number): void {
    for (const s of this.sessions.values()) {
      for (const id of Object.keys(s.weapons) as WeaponId[]) {
        const w = s.weapons[id];
        if (w.reloadEndAt > 0 && now >= w.reloadEndAt) {
          w.ammo = WEAPONS[id].magSize;
          w.reloadEndAt = 0;
        }
      }
    }
  }

  private updateGrenadeRecharge(now: number): void {
    for (const s of this.sessions.values()) {
      if (s.status === STATUS.DEAD) continue;
      if (s.grenades >= GRENADE.maxCarried) {
        s.nextGrenadeAt = 0;
        continue;
      }
      if (s.nextGrenadeAt === 0) s.nextGrenadeAt = now + GRENADE.rechargeMs;
      if (now >= s.nextGrenadeAt) {
        s.grenades = Math.min(GRENADE.maxCarried, s.grenades + 1);
        s.nextGrenadeAt = s.grenades < GRENADE.maxCarried ? now + GRENADE.rechargeMs : 0;
      }
    }
  }

  private processRespawns(now: number): void {
    for (const s of this.sessions.values()) {
      if (s.status !== STATUS.DEAD || s.respawnAt === 0 || now < s.respawnAt) continue;
      const spawn = this.chooseRespawn(s);
      s.x = spawn.x;
      s.y = spawn.y;
      s.z = spawn.z;
      s.yaw = spawn.yaw;
      s.pitch = 0;
      s.flags = 0;
      s.health = MAX_HEALTH;
      s.status = STATUS.RECON;
      s.respawnAt = 0;
      s.reconEndsAt = now + RECONSTRUCTION_MS;
      s.activeLoop = null;
      s.chargeStartAt = null;
      s.damageLog.clear();
      s.history = [{ t: now, x: s.x, y: s.y, z: s.z, flags: 0 }];
      s.anchorProgressMs = 0;
      s.anchorContested = false;
      s.lastDamageAt = 0;
      resetWeaponStates(s);
      s.grenades = GRENADE.maxCarried;
      s.nextGrenadeAt = 0;
      s.scanReadyAt = 0;
      s.commitReadyAt = now + RECONSTRUCTION_MS;
      this.startRecording(s, now);
      s.nextSampleAt = now + SAMPLE_MS;
      this.broadcast({ type: 'respawn', id: s.id, x: s.x, y: s.y, z: s.z });
    }
  }

  private processReconciliations(now: number): void {
    for (const s of this.sessions.values()) {
      if (s.status !== STATUS.RECON) continue;
      if (this.phase !== 'active') continue;
      if (now < s.reconEndsAt) continue;
      if (!this.makeLoop(s, now, 'initial')) {
        s.reconEndsAt = now + 250;
      }
    }
  }

  private chooseRespawn(s: Session): SpawnPoint {
    let best = this.map.spawns[Math.floor(Math.random() * this.map.spawns.length)];
    let bestScore = -Infinity;
    for (const sp of this.map.spawns) {
      let minDist = 999;
      for (const other of this.sessions.values()) {
        if (other.id === s.id) continue;
        if (other.status === STATUS.DEAD) continue;
        const d = Math.hypot(other.x - sp.x, other.z - sp.z);
        if (d < minDist) minDist = d;
      }
      const score = Math.min(minDist, 40) + Math.random() * 2;
      if (score > bestScore) {
        bestScore = score;
        best = sp;
      }
    }
    return best;
  }

  // =========================================================================
  // Input / temporal recording / commits
  // =========================================================================

  private handleInput(s: Session, msg: Extract<ClientMessage, { type: 'input' }>, now: number): void {
    if (![msg.x, msg.y, msg.z, msg.yaw, msg.pitch].every(Number.isFinite)) return;
    s.lastInputSeq = msg.seq;
    if (this.phase === 'lobby' || this.phase === 'ended') return;
    // Always allow looking.
    s.yaw = msg.yaw;
    s.pitch = clamp(msg.pitch, -1.55, 1.55);
    if (this.phase === 'countdown') return;
    if (s.status === STATUS.DEAD) {
      s.lastInputAt = now;
      return;
    }
    const b = this.map.bounds;
    if (msg.x < b.minX - 2 || msg.x > b.maxX + 2 || msg.z < b.minZ - 2 || msg.z > b.maxZ + 2 || msg.y < this.map.killY || msg.y > 60) {
      s.send({ type: 'correction', x: s.x, y: s.y, z: s.z });
      return;
    }
    const dt = s.lastInputAt ? now - s.lastInputAt : TICK_MS;
    if (!validateMovement(s.x, s.y, s.z, msg.x, msg.y, msg.z, dt)) {
      s.send({ type: 'correction', x: s.x, y: s.y, z: s.z });
      return;
    }
    s.x = msg.x;
    s.y = msg.y;
    s.z = msg.z;
    s.flags = msg.flags & 31;
    s.lastInputAt = now;
    s.history.push({ t: now, x: s.x, y: s.y, z: s.z, flags: s.flags });
    while (s.history.length > 90) s.history.shift();
  }

  private handleCommit(s: Session, now: number): void {
    if (this.phase !== 'active' || s.status !== STATUS.ACTIVE) return;
    if (now < s.commitReadyAt) {
      this.noticeTo(s, 'LOOP COMMIT RECHARGING', 'warn');
      return;
    }
    if (s.buffer.length < LOOP_MIN_SAMPLES) {
      this.noticeTo(s, 'RECORDING NOT READY', 'warn');
      return;
    }
    this.makeLoop(s, now, 'commit');
  }

  private makeLoop(s: Session, now: number, reason: 'commit' | 'initial'): boolean {
    if (s.buffer.length < LOOP_MIN_SAMPLES) return false;
    const samples = s.buffer.slice(-LOOP_SAMPLES);
    const loop: LoopData = {
      id: ++this.loopCounter,
      ownerId: s.id,
      startTime: now + LOOP_ACTIVATION_DELAY_MS,
      durationMs: LOOP_MS,
      count: samples.length,
      pos: new Float32Array(samples.length * 3),
      yaw: new Float32Array(samples.length),
      flags: new Uint8Array(samples.length),
    };
    for (let i = 0; i < samples.length; i++) {
      loop.pos[i * 3] = samples[i].x;
      loop.pos[i * 3 + 1] = samples[i].y;
      loop.pos[i * 3 + 2] = samples[i].z;
      loop.yaw[i] = samples[i].yaw;
      loop.flags[i] = samples[i].flags;
    }
    s.activeLoop = loop;
    s.status = STATUS.ACTIVE;
    s.reconEndsAt = 0;
    s.commitReadyAt = now + LOOP_COMMIT_COOLDOWN_MS;
    this.broadcast(loopToWire(loop, reason));
    return true;
  }

  private debugKill(attacker: Session, targetId: string): void {
    if (this.phase !== 'active') return;
    const target = this.sessions.get(targetId);
    if (!target || target.id === attacker.id || target.status !== STATUS.ACTIVE) return;
    const now = Date.now();
    this.applyDamage(
      target,
      attacker,
      target.health + 1,
      'weapon',
      'pulse',
      false,
      target.x,
      target.y + 1,
      target.z,
      now,
    );
  }

  // =========================================================================
  // Combat
  // =========================================================================

  private canFight(s: Session): boolean {
    return this.phase === 'active' && s.status === STATUS.ACTIVE;
  }

  private handleReload(s: Session, now: number): void {
    if (!this.canFight(s)) return;
    const cfg = WEAPONS[s.weapon];
    const w = s.weapons[s.weapon];
    if (w.ammo >= cfg.magSize) return;
    if (w.reloadEndAt > now) return;
    w.reloadEndAt = now + cfg.reloadMs;
    s.chargeStartAt = null;
  }

  private handleSwitch(s: Session, now: number, slot: number): void {
    if (!this.canFight(s)) return;
    const cfg = weaponBySlot(slot);
    if (!cfg || cfg.id === s.weapon) return;
    for (const w of Object.values(s.weapons)) w.reloadEndAt = 0;
    s.chargeStartAt = null;
    s.weapon = cfg.id;
    void now;
  }

  private handleCharge(s: Session, active: boolean, now: number): void {
    if (!this.canFight(s) || s.weapon !== 'railgun') return;
    const w = s.weapons[s.weapon];
    if (w.ammo <= 0 || w.reloadEndAt > now) return;
    if (active) {
      if (s.chargeStartAt === null) s.chargeStartAt = now;
    } else {
      s.chargeStartAt = null;
    }
  }


  private livePoseAt(s: Session, time: number): GhostPose {
    const h = s.history;
    if (h.length === 0) {
      return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: 0, cycle: 0, elapsed: 0, frac: 0, flags: s.flags };
    }
    let i = h.length - 1;
    while (i > 0 && h[i].t > time) i--;
    const a = h[i];
    const b = h[Math.min(h.length - 1, i + 1)];
    const span = b.t - a.t;
    const f = span > 1 ? clamp((time - a.t) / span, 0, 1) : 0;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      z: a.z + (b.z - a.z) * f,
      yaw: s.yaw,
      speed: 0,
      cycle: 0,
      elapsed: 0,
      frac: 0,
      flags: a.flags,
    };
  }

  private handleFire(s: Session, msg: Extract<ClientMessage, { type: 'fire' }>, now: number): void {
    if (!this.canFight(s)) return;
    if (msg.weapon !== s.weapon) return;
    const cfg = WEAPONS[msg.weapon];
    if (!cfg) return;
    const w = s.weapons[msg.weapon];
    if (w.reloadEndAt > now) return;
    if (w.ammo <= 0) {
      w.reloadEndAt = now + cfg.reloadMs;
      return;
    }
    if (now + 18 < w.nextFireAt) return;
    if (now + 18 < w.reloadEndAt) return;

    if (cfg.chargeMs > 0) {
      if (!msg.charged) return;
      if (s.chargeStartAt === null || now - s.chargeStartAt < cfg.chargeMs - 140) return;
    }

    const eyeHeight =
      (s.flags & 8) !== 0 ? MOVE.crouchEyeHeight : MOVE.eyeHeight;
    const eyeX = s.x;
    const eyeY = s.y + eyeHeight;
    const eyeZ = s.z;
    if (![msg.ox, msg.oy, msg.oz, msg.fx, msg.fy, msg.fz].every(Number.isFinite)) return;
    if (Math.hypot(msg.ox - eyeX, msg.oy - eyeY, msg.oz - eyeZ) > GAMEPLAY.maxShotOriginError) return;

    const aim = validateShot(
      { x: msg.fx, y: msg.fy, z: msg.fz },
      msg.dirs,
      msg.weapon,
    );
    if (!aim) return;

    // Consume.
    w.ammo--;
    w.nextFireAt = Math.max(now, w.nextFireAt) + cfg.fireIntervalMs;
    if (w.ammo <= 0) w.reloadEndAt = now + cfg.reloadMs;
    s.chargeStartAt = null;

    const rtt = sanitizeRtt(msg.rtt);
    const rewind = Math.min(rtt / 2, NET.maxRewindMs);
    const rewindTime = now - rewind;

    const segments: TracerSegment[] = [];
    const hits: ShotHit[] = [];
    let liveHit = false;
    const perTarget = new Map<string, { damage: number; headshot: boolean; hx: number; hy: number; hz: number }>();

    for (const dir of aim.dirs) {
      const [dx, dy, dz] = dir;
      const wall = raycastWorld(msg.ox, msg.oy, msg.oz, dx, dy, dz, cfg.range, this.colliders);
      const wallT = wall ? wall.t : cfg.range;
      let bestGhost: { target: Session; t: number; headshot: boolean; hx: number; hy: number; hz: number } | null = null;

      for (const other of this.sessions.values()) {
        if (other.id === s.id) continue;
        if (other.status !== STATUS.ACTIVE) continue;
        const loop = other.activeLoop;
        if (!loop) continue;
        if (rewindTime < loop.startTime) continue;
        const pose = loopPoseAt(loop, rewindTime);
        const h = rayGhost(msg.ox, msg.oy, msg.oz, dx, dy, dz, Math.min(wallT, cfg.range), pose);
        if (!h) continue;
        if (!bestGhost || h.t < bestGhost.t) {
          bestGhost = { target: other, t: h.t, headshot: h.headshot, hx: h.x, hy: h.y, hz: h.z };
        }
      }

      if (bestGhost) {
        const target = bestGhost.target;
        const dist = bestGhost.t;
        const fall = falloffFactor(cfg, dist);
        const dmg = cfg.damage * (bestGhost.headshot ? cfg.headshotMultiplier : 1) * fall;
        const prev = perTarget.get(target.id);
        if (prev) {
          prev.damage += dmg;
          prev.headshot = prev.headshot || bestGhost.headshot;
        } else {
          perTarget.set(target.id, {
            damage: dmg,
            headshot: bestGhost.headshot,
            hx: bestGhost.hx,
            hy: bestGhost.hy,
            hz: bestGhost.hz,
          });
        }
        hits.push({
          targetId: target.id,
          x: bestGhost.hx,
          y: bestGhost.hy,
          z: bestGhost.hz,
          headshot: bestGhost.headshot,
        });
        segments.push({
          ax: msg.ox,
          ay: msg.oy,
          az: msg.oz,
          bx: bestGhost.hx,
          by: bestGhost.hy,
          bz: bestGhost.hz,
        });
      } else {
        // Phase Backlash: live bodies are non-blocking, but a shot that only
        // intersects a live pilot is rejected by the temporal field.
        for (const other of this.sessions.values()) {
          if (other.id === s.id) continue;
          if (other.status === STATUS.DEAD) continue;
          const livePose = this.livePoseAt(other, rewindTime);
          if (rayPilotBody(msg.ox, msg.oy, msg.oz, dx, dy, dz, Math.min(wallT, cfg.range), livePose)) {
            liveHit = true;
            break;
          }
        }
        const ex = msg.ox + dx * wallT;
        const ey = msg.oy + dy * wallT;
        const ez = msg.oz + dz * wallT;
        segments.push({ ax: msg.ox, ay: msg.oy, az: msg.oz, bx: ex, by: ey, bz: ez });
      }
    }

    this.broadcast(
      { type: 'shot', shooterId: s.id, weapon: msg.weapon, segments, hits },
      s.id,
    );

    for (const [targetId, info] of perTarget) {
      const target = this.sessions.get(targetId);
      if (!target) continue;
      const result = this.applyDamage(target, s, info.damage, 'weapon', msg.weapon, info.headshot, info.hx, info.hy, info.hz, now);
      if (result.dealt > 0) {
        s.send({
          type: 'hitConfirm',
          targetId,
          headshot: info.headshot,
          damage: Math.round(result.dealt),
          killed: result.killed,
        });
      }
    }

    if (hits.length === 0 && liveHit) {
      this.applyBacklash(s, now);
    }
  }

  private applyBacklash(s: Session, now: number): void {
    if (this.phase !== 'active' || s.status !== STATUS.ACTIVE) return;
    const dealt = Math.min(s.health, PHASE_BACKLASH.damage);
    s.health = Math.max(0, s.health - PHASE_BACKLASH.damage);
    s.send({
      type: 'backlash',
      amount: dealt,
      health: s.health,
      x: s.x,
      y: s.y + MOVE.eyeHeight,
      z: s.z,
    });
    if (s.health <= 0) {
      this.eliminate(s, null, 'backlash', false, now);
    }
  }

  private applyDamage(
    victim: Session,
    attacker: Session | null,
    amount: number,
    source: 'weapon' | 'grenade' | 'paradox',
    weapon: WeaponId | 'grenade' | 'paradox' | 'backlash',
    headshot: boolean,
    hx: number,
    hy: number,
    hz: number,
    now: number,
  ): { dealt: number; killed: boolean } {
    if (this.phase !== 'active') return { dealt: 0, killed: false };
    if (victim.status !== STATUS.ACTIVE) return { dealt: 0, killed: false };
    if (attacker && attacker.id === victim.id) return { dealt: 0, killed: false };
    if (!Number.isFinite(amount) || amount <= 0) return { dealt: 0, killed: false };

    const rounded = Math.max(1, Math.round(amount));
    const dealt = Math.min(victim.health, rounded);
    victim.health = Math.max(0, victim.health - rounded);
    if (attacker) attacker.damageDealt += dealt;

    if (attacker && source !== 'paradox') {
      const prev = victim.damageLog.get(attacker.id);
      victim.damageLog.set(attacker.id, {
        amount: (prev?.amount ?? 0) + dealt,
        at: now,
      });
    }

    // Damage direction: from the victim's ghost to the attacker (or impact).
    let fromX = hx;
    let fromZ = hz;
    if (attacker) {
      fromX = attacker.x;
      fromZ = attacker.z;
    }
    const originX = victim.activeLoop ? loopPoseAt(victim.activeLoop, now).x : victim.x;
    const originZ = victim.activeLoop ? loopPoseAt(victim.activeLoop, now).z : victim.z;
    let ddx = fromX - originX;
    let ddz = fromZ - originZ;
    const len = Math.hypot(ddx, ddz);
    if (len > 0.001) {
      ddx /= len;
      ddz /= len;
    }
    victim.lastDamageDirX = ddx;
    victim.lastDamageDirZ = ddz;
    victim.lastDamageAt = now;

    victim.send({
      type: 'hurt',
      attackerId: attacker?.id ?? '',
      amount: dealt,
      dirX: ddx,
      dirZ: ddz,
      health: victim.health,
      source,
    });

    let killed = false;
    if (victim.health <= 0) {
      this.eliminate(victim, attacker, weapon, headshot, now);
      killed = true;
    }
    return { dealt, killed };
  }

  private eliminate(
    victim: Session,
    killer: Session | null,
    weapon: WeaponId | 'grenade' | 'paradox' | 'backlash',
    headshot: boolean,
    now: number,
  ): void {
    if (victim.status === STATUS.DEAD) return;
    const pose = victim.activeLoop ? loopPoseAt(victim.activeLoop, now) : { x: victim.x, y: victim.y, z: victim.z };
    victim.status = STATUS.DEAD;
    victim.health = 0;
    victim.deaths++;
    victim.activeLoop = null;
    victim.reconEndsAt = 0;
    victim.respawnAt = now + RESPAWN_MS;
    victim.commitReadyAt = 0;
    victim.chargeStartAt = null;
    victim.beaconClaims.clear();
    victim.anchorProgressMs = 0;
    victim.history = [{ t: now, x: victim.x, y: victim.y, z: victim.z, flags: victim.flags }];

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      if (this.mode === 'classic') killer.score += SCORE.elimination;
      killer.weaponKills[weapon] = (killer.weaponKills[weapon] ?? 0) + 1;
    }

    // Assists — everyone else who damaged this ghost recently.
    if (killer && killer.id !== victim.id) for (const [attackerId, entry] of victim.damageLog) {
      if (killer && attackerId === killer.id) continue;
      if (now - entry.at > GAMEPLAY.assistWindowMs) continue;
      const assister = this.sessions.get(attackerId);
      if (!assister) continue;
      assister.assists++;
      if (this.mode === 'classic') {
        assister.score += SCORE.assist;
        this.noticeTo(assister, `ASSIST +${SCORE.assist}`, 'good');
      }
    }
    victim.damageLog.clear();

    const elim: ElimMessage = {
      type: 'elim',
      killerId: killer?.id ?? '',
      killerName: killer?.name ?? (weapon === 'backlash' ? 'PHASE BACKLASH' : 'TIME RIFT'),
      victimId: victim.id,
      victimName: victim.name,
      weapon,
      headshot,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      respawnInMs: RESPAWN_MS,
    };
    this.broadcast(elim);
    this.noticeTo(victim, 'GHOST DESTROYED — RECONSTRUCTING', 'warn');
  }

  private handleScan(s: Session, now: number): void {
    if (!this.canFight(s)) return;
    if (now < s.scanReadyAt) return;
    s.scanReadyAt = now + SCAN.cooldownMs;
    this.broadcast({ type: 'scan', playerId: s.id, x: s.x, y: s.y, z: s.z });
  }

  private handleGrenadeThrow(s: Session, msg: Extract<ClientMessage, { type: 'grenadeThrow' }>, now: number): void {
    if (!this.canFight(s)) return;
    if (s.grenades <= 0) return;
    if (![msg.ox, msg.oy, msg.oz, msg.dx, msg.dy, msg.dz].every(Number.isFinite)) return;
    const eyeHeight = (s.flags & 8) !== 0 ? MOVE.crouchEyeHeight : MOVE.eyeHeight;
    if (Math.hypot(msg.ox - s.x, msg.oy - (s.y + eyeHeight), msg.oz - s.z) > GAMEPLAY.maxShotOriginError) return;
    const len = Math.hypot(msg.dx, msg.dy, msg.dz);
    if (len < 0.5 || len > 1.5) return;
    const [dx, dy, dz] = normalize3(msg.dx, msg.dy, msg.dz);

    s.grenades--;
    if (s.grenades < GRENADE.maxCarried && s.nextGrenadeAt === 0) s.nextGrenadeAt = now + GRENADE.rechargeMs;

    const g: GrenadeEntity = {
      id: ++this.grenadeSeq,
      ownerId: s.id,
      x: msg.ox + dx * 0.45,
      y: msg.oy + dy * 0.45,
      z: msg.oz + dz * 0.45,
      vx: dx * GRENADE.throwSpeed,
      vy: dy * GRENADE.throwSpeed + GRENADE.upwardBoost,
      vz: dz * GRENADE.throwSpeed,
      fuseAt: now + GRENADE.fuseMs,
    };
    this.grenades.push(g);
    this.broadcast({
      type: 'grenade',
      grenadeId: g.id,
      ownerId: g.ownerId,
      x: g.x,
      y: g.y,
      z: g.z,
      vx: g.vx,
      vy: g.vy,
      vz: g.vz,
      spawnAt: now,
      fuseMs: GRENADE.fuseMs,
    });
  }

  private stepGrenades(dt: number, now: number): void {
    if (dt <= 0) dt = 1 / 30;
    for (const g of [...this.grenades]) {
      if (now >= g.fuseAt) {
        this.grenades = this.grenades.filter((x) => x.id !== g.id);
        this.explodeGrenade(g, now);
        continue;
      }
      this.integrateGrenade(g, dt);
    }
  }

  private integrateGrenade(g: GrenadeEntity, dt: number): void {
    const steps = 2;
    const h = dt / steps;
    const r = 0.18;
    for (let step = 0; step < steps; step++) {
      g.vy -= MOVE.gravity * h;
      g.x += g.vx * h;
      g.y += g.vy * h;
      g.z += g.vz * h;
      // Bounce off colliders (simple sphere-vs-AABB push-out).
      for (const c of this.colliders) {
        const minX = c.minX - r;
        const maxX = c.maxX + r;
        const minY = c.minY - r;
        const maxY = c.maxY + r;
        const minZ = c.minZ - r;
        const maxZ = c.maxZ + r;
        if (g.x > minX && g.x < maxX && g.y > minY && g.y < maxY && g.z > minZ && g.z < maxZ) {
          const dx1 = g.x - minX;
          const dx2 = maxX - g.x;
          const dy1 = g.y - minY;
          const dy2 = maxY - g.y;
          const dz1 = g.z - minZ;
          const dz2 = maxZ - g.z;
          const m = Math.min(dx1, dx2, dy1, dy2, dz1, dz2);
          if (m === dy1) {
            g.y = minY;
            g.vy = Math.abs(g.vy) * 0.25;
          } else if (m === dy2) {
            g.y = maxY;
            g.vy = -Math.abs(g.vy) * 0.25;
          } else if (m === dx1) {
            g.x = minX;
            g.vx = -Math.abs(g.vx) * 0.35;
          } else if (m === dx2) {
            g.x = maxX;
            g.vx = Math.abs(g.vx) * 0.35;
          } else if (m === dz1) {
            g.z = minZ;
            g.vz = -Math.abs(g.vz) * 0.35;
          } else {
            g.z = maxZ;
            g.vz = Math.abs(g.vz) * 0.35;
          }
        }
      }
    }
  }

  private explodeGrenade(g: GrenadeEntity, now: number): void {
    const owner = this.sessions.get(g.ownerId) ?? null;
    this.broadcast({
      type: 'explosion',
      x: g.x,
      y: g.y,
      z: g.z,
      radius: GRENADE.radius,
      ownerId: g.ownerId,
      grenadeId: g.id,
    });
    for (const s of [...this.sessions.values()]) {
      if (s.id === g.ownerId) continue;
      if (s.status !== STATUS.ACTIVE || !s.activeLoop) continue;
      const pose = loopPoseAt(s.activeLoop, now);
      if (now < s.activeLoop.startTime) continue;
      const cx = pose.x;
      const cy = pose.y + 1.0;
      const cz = pose.z;
      const dist = Math.hypot(cx - g.x, cy - g.y, cz - g.z);
      if (dist > GRENADE.radius) continue;
      if (!hasLineOfSight(g.x, g.y, g.z, cx, cy, cz, this.colliders)) continue;
      const t = clamp(dist / GRENADE.radius, 0, 1);
      const dmg = GRENADE.maxDamage + (GRENADE.minDamage - GRENADE.maxDamage) * t;
      this.applyDamage(s, owner, dmg, 'grenade', 'grenade', false, cx, cy, cz, now);
    }
  }


  // =========================================================================
  // Anchor Sync
  // =========================================================================

  private anchorState(): AnchorState | null {
    if (this.mode !== 'anchor' || this.phase !== 'active') return null;
    const slot = this.map.beaconSlots[this.anchorIndex];
    if (!slot) return null;
    return {
      index: this.anchorIndex,
      x: slot.x,
      y: slot.y,
      z: slot.z,
      rotateAt: this.anchorRotateAt,
      contested: this.anchorContested,
      suddenDeath: this.suddenDeath,
    };
  }

  private rotateAnchor(now: number, announce: boolean): void {
    const n = this.map.beaconSlots.length;
    if (n === 0) return;
    this.anchorIndex = (this.anchorIndex + 1) % n;
    this.anchorRotateAt = now + ANCHOR.rotateMs;
    this.anchorContested = false;
    for (const s of this.sessions.values()) {
      s.anchorProgressMs = 0;
      s.anchorContested = false;
    }
    if (announce) {
      this.broadcast({ type: 'notice', message: 'ANCHOR SHIFTED — SYNC RESET', tone: 'info' });
    }
  }

  private captureAnchor(s: Session, now: number): void {
    const slot = this.map.beaconSlots[this.anchorIndex];
    s.anchorLocks++;
    for (const other of this.sessions.values()) {
      other.anchorProgressMs = 0;
      other.anchorContested = false;
    }
    this.anchorContested = false;
    this.broadcast({
      type: 'anchorLock',
      playerId: s.id,
      playerName: s.name,
      locks: s.anchorLocks,
      index: this.anchorIndex,
      x: slot.x,
      y: slot.y,
      z: slot.z,
      suddenDeath: this.suddenDeath,
    });
    this.noticeTo(s, `ANCHOR LOCKED ${s.anchorLocks}/${ANCHOR.targetLocks}`, 'good');
    if (this.suddenDeath || s.anchorLocks >= ANCHOR.targetLocks) {
      this.endMatch(now, s.id);
      return;
    }
    this.rotateAnchor(now, true);
  }

  private evaluateAnchor(now: number): void {
    if (this.phase !== 'active' || this.mode !== 'anchor') return;
    if (this.map.beaconSlots.length === 0) return;
    if (now >= this.anchorRotateAt) {
      this.rotateAnchor(now, true);
    }
    const slot = this.map.beaconSlots[this.anchorIndex];
    if (!slot) return;
    const dtMs = clamp(now - this.lastAnchorEvalAt, 0, 150);
    this.lastAnchorEvalAt = now;

    const entries: { s: Session; bodyIn: boolean; echoIn: boolean; present: boolean }[] = [];
    for (const s of this.sessions.values()) {
      if (s.status === STATUS.DEAD || s.status === STATUS.COUNTDOWN) continue;
      const bodyIn =
        Math.hypot(s.x - slot.x, s.z - slot.z) <= ANCHOR.radiusXZ &&
        Math.abs(s.y - slot.y) <= ANCHOR.radiusY;
      let echoIn = false;
      if (s.status === STATUS.ACTIVE && s.activeLoop && now >= s.activeLoop.startTime) {
        const pose = loopPoseAt(s.activeLoop, now);
        echoIn =
          Math.hypot(pose.x - slot.x, pose.z - slot.z) <= ANCHOR.radiusXZ &&
          Math.abs(pose.y - slot.y) <= ANCHOR.radiusY;
      }
      entries.push({ s, bodyIn, echoIn, present: bodyIn || echoIn });
    }
    const presentCount = entries.filter((e) => e.present).length;
    const contested = presentCount >= 2;
    this.anchorContested = contested;

    for (const e of entries) {
      const s = e.s;
      s.anchorContested = e.present && contested;
      if (s.status !== STATUS.ACTIVE || !s.activeLoop) {
        s.anchorProgressMs = 0;
        continue;
      }
      if (!e.bodyIn || !e.echoIn) {
        s.anchorProgressMs = 0;
        continue;
      }
      if (contested) continue;
      s.anchorProgressMs = Math.min(ANCHOR.captureMs, s.anchorProgressMs + dtMs);
      if (s.anchorProgressMs >= ANCHOR.captureMs) {
        this.captureAnchor(s, now);
        return;
      }
    }
  }

  // =========================================================================
  // Objectives
  // =========================================================================

  private activeBeaconIndices(now: number): { indices: number[]; rotateAt: number } {
    if (this.phase !== 'active') return { indices: [], rotateAt: 0 };
    if (this.mode === 'anchor') {
      return { indices: [this.anchorIndex], rotateAt: this.anchorRotateAt };
    }
    const n = this.map.beaconSlots.length;
    if (n === 0) return { indices: [], rotateAt: 0 };
    const index = Math.floor((now - this.matchStartAt) / BEACONS.rotateMs);
    const indices: number[] = [];
    for (let i = 0; i < Math.min(BEACONS.activeCount, n); i++) {
      indices.push((index * BEACONS.activeCount + i) % n);
    }
    return { indices, rotateAt: this.matchStartAt + (index + 1) * BEACONS.rotateMs };
  }

  private evaluateBeacons(now: number): void {
    const { indices } = this.activeBeaconIndices(now);
    if (indices.length === 0) return;
    for (const s of this.sessions.values()) {
      if (s.status !== STATUS.ACTIVE || !s.activeLoop) continue;
      if (now < s.activeLoop.startTime) continue;
      const pose = loopPoseAt(s.activeLoop, now);
      const cycle = loopCycleAt(s.activeLoop, now);
      for (const idx of indices) {
        const slot = this.map.beaconSlots[idx];
        const dx = pose.x - slot.x;
        const dz = pose.z - slot.z;
        if (Math.hypot(dx, dz) > BEACONS.radiusXZ) continue;
        if (Math.abs(pose.y - slot.y) > BEACONS.radiusY) continue;
        const claim = s.beaconClaims.get(idx);
        if (claim && claim.loopId === s.activeLoop.id && claim.cycle === cycle) continue;
        s.beaconClaims.set(idx, { loopId: s.activeLoop.id, cycle });
        s.score += SCORE.beacon;
        s.beaconScores++;
        this.broadcast({
          type: 'beacon',
          playerId: s.id,
          beaconId: idx,
          points: SCORE.beacon,
          x: slot.x,
          y: slot.y,
          z: slot.z,
        });
        this.noticeTo(s, `BEACON SYNCHRONISED +${SCORE.beacon}`, 'good');
      }
    }
  }

  // =========================================================================
  // Paradox
  // =========================================================================

  private evaluateParadox(now: number): void {
    if (this.phase !== 'active') return;
    const ghosts: { s: Session; loop: LoopData; pose: ReturnType<typeof loopPoseAt> }[] = [];
    for (const s of this.sessions.values()) {
      if (s.status !== STATUS.ACTIVE || !s.activeLoop) continue;
      if (now < s.activeLoop.startTime) continue;
      ghosts.push({ s, loop: s.activeLoop, pose: loopPoseAt(s.activeLoop, now) });
    }
    for (let i = 0; i < ghosts.length; i++) {
      for (let j = i + 1; j < ghosts.length; j++) {
        const A = ghosts[i];
        const B = ghosts[j];
        const key = A.s.id < B.s.id ? `${A.s.id}|${B.s.id}` : `${B.s.id}|${A.s.id}`;
        let pair = this.paradoxPairs.get(key);
        if (!pair) {
          pair = { lastAt: 0, separated: true };
          this.paradoxPairs.set(key, pair);
        }
        const dist = Math.hypot(A.pose.x - B.pose.x, A.pose.y - B.pose.y, A.pose.z - B.pose.z);
        if (dist > PARADOX.separation) {
          pair.separated = true;
          continue;
        }
        if (!pair.separated) continue;
        if (dist > PARADOX.radius) continue;
        if (now - pair.lastAt < PARADOX.cooldownMs) continue;
        if (
          !hasLineOfSight(
            A.pose.x,
            A.pose.y + 0.9,
            A.pose.z,
            B.pose.x,
            B.pose.y + 0.9,
            B.pose.z,
            this.colliders,
          )
        ) {
          continue;
        }
        pair.separated = false;
        pair.lastAt = now;
        const mx = (A.pose.x + B.pose.x) / 2;
        const my = (A.pose.y + B.pose.y) / 2 + 1;
        const mz = (A.pose.z + B.pose.z) / 2;
        this.broadcast({ type: 'paradox', aId: A.s.id, bId: B.s.id, x: mx, y: my, z: mz, damage: PARADOX.damage });
        this.applyParadoxDamage(A.s, B.s, mx, my, mz, now);
        this.applyParadoxDamage(B.s, A.s, mx, my, mz, now);
      }
    }
  }

  /**
   * Purely environmental paradox warning. It fires when a live body and an
   * opposing echo occupy the same slice of space. It never changes playback,
   * never damages anyone and never reveals which body is real.
   */
  private evaluateParadoxEvent(now: number): void {
    if (this.phase !== 'active') return;
    if (now - this.lastParadoxEventAt < PARADOX_EVENT.globalCooldownMs) return;
    type Presence = { ownerId: string; live: boolean; x: number; y: number; z: number };
    const presences: Presence[] = [];
    for (const s of this.sessions.values()) {
      if (s.status === STATUS.DEAD) continue;
      if (s.status === STATUS.ACTIVE || s.status === STATUS.RECON) {
        presences.push({ ownerId: s.id, live: true, x: s.x, y: s.y, z: s.z });
      }
      if (s.status === STATUS.ACTIVE && s.activeLoop && now >= s.activeLoop.startTime) {
        const pose = loopPoseAt(s.activeLoop, now);
        presences.push({ ownerId: s.id, live: false, x: pose.x, y: pose.y, z: pose.z });
      }
    }
    for (let i = 0; i < presences.length; i++) {
      for (let j = i + 1; j < presences.length; j++) {
        const a = presences[i];
        const b = presences[j];
        if (a.ownerId === b.ownerId) continue;
        if (a.live === b.live) continue; // live + echo is the deception overlap
        const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (dist > PARADOX_EVENT.radius) continue;
        this.lastParadoxEventAt = now;
        const seed = ++this.paradoxEventSeq;
        this.broadcast({
          type: 'paradoxEvent',
          id: seed,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2 + 1,
          z: (a.z + b.z) / 2,
          radius: PARADOX_EVENT.visualRadius,
          seed,
        });
        return;
      }
    }
  }
  private applyParadoxDamage(victim: Session, other: Session, mx: number, my: number, mz: number, now: number): void {
    if (this.phase !== 'active') return;
    if (victim.status !== STATUS.ACTIVE) return;
    victim.health = Math.max(0, victim.health - PARADOX.damage);
    victim.paradoxes++;
    if (this.mode === 'classic') victim.score += SCORE.paradox;
    const originX = victim.activeLoop ? loopPoseAt(victim.activeLoop, now).x : victim.x;
    const originZ = victim.activeLoop ? loopPoseAt(victim.activeLoop, now).z : victim.z;
    let dx = other.x - originX;
    let dz = other.z - originZ;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    victim.lastDamageDirX = dx;
    victim.lastDamageDirZ = dz;
    victim.lastDamageAt = now;
    victim.send({
      type: 'hurt',
      attackerId: other.id,
      amount: PARADOX.damage,
      dirX: dx,
      dirZ: dz,
      health: victim.health,
      source: 'paradox',
    });
    if (victim.health <= 0) {
      this.eliminate(victim, other, 'paradox', false, now);
      this.broadcast({ type: 'notice', message: `PARADOX ELIMINATION — ${victim.name}`, tone: 'warn' });
    }
    void mx;
    void my;
    void mz;
  }

  // =========================================================================
  // Snapshots
  // =========================================================================

  private playerTuple(s: Session, now: number): PlayerTuple {
    const respawnIn = s.status === STATUS.DEAD ? Math.max(0, s.respawnAt - now) : 0;
    const reconIn = s.status === STATUS.RECON ? Math.max(0, s.reconEndsAt - now) : 0;
    let loopId = 0;
    if (s.status === STATUS.ACTIVE && s.activeLoop) loopId = s.activeLoop.id;
    return [
      s.id,
      Math.round(s.x * 100) / 100,
      Math.round(s.y * 100) / 100,
      Math.round(s.z * 100) / 100,
      Math.round(s.yaw * 1000) / 1000,
      Math.round(s.pitch * 1000) / 1000,
      s.flags,
      Math.max(0, Math.round(s.health)),
      s.status,
      loopId,
      s.score,
      s.kills,
      s.deaths,
      s.assists,
      s.paradoxes,
      Math.round(s.rtt),
      Math.round(respawnIn),
      Math.round(reconIn),
      s.anchorLocks,
    ];
  }

  private beaconStates(s: Session, now: number): BeaconState[] {
    const { indices, rotateAt } = this.activeBeaconIndices(now);
    let loop: LoopData | null = null;
    let cycle = -1;
    if (s.status === STATUS.ACTIVE && s.activeLoop && now >= s.activeLoop.startTime) {
      loop = s.activeLoop;
      cycle = loopCycleAt(loop, now);
    }
    return this.map.beaconSlots.map((slot, id) => {
      const active = indices.includes(id);
      let claimed = false;
      if (loop && active) {
        const claim = s.beaconClaims.get(id);
        claimed = !!claim && claim.loopId === loop.id && claim.cycle === cycle;
      }
      return { id, x: slot.x, y: slot.y, z: slot.z, active, rotateAt, claimedByYou: claimed };
    });
  }

  private selfState(s: Session, now: number): SelfState {
    const w = s.weapons[s.weapon];
    const reloadRemain = w.reloadEndAt > now ? w.reloadEndAt - now : 0;
    let loopCycle = 0;
    if (s.activeLoop && now >= s.activeLoop.startTime) {
      loopCycle = Math.max(0, loopCycleAt(s.activeLoop, now));
    }
    const hasRecording = s.status === STATUS.ACTIVE || s.status === STATUS.RECON;
    const recordMs = hasRecording && s.recordStartAt ? clamp(now - s.recordStartAt, 0, LOOP_MS) : 0;
    const canCommit =
      this.phase === 'active' &&
      s.status === STATUS.ACTIVE &&
      now >= s.commitReadyAt &&
      s.buffer.length >= LOOP_MIN_SAMPLES;
    return {
      health: Math.max(0, Math.round(s.health)),
      weapon: s.weapon,
      ammoInMag: w.ammo,
      reloading: reloadRemain > 0,
      reloadRemainMs: Math.round(reloadRemain),
      grenades: s.grenades,
      grenadeRechargeMs: s.nextGrenadeAt > now ? Math.round(s.nextGrenadeAt - now) : 0,
      scanReadyInMs: Math.max(0, Math.round(s.scanReadyAt - now)),
      scanDurationMs: SCAN.durationMs,
      commitReadyInMs: Math.max(0, Math.round(s.commitReadyAt - now)),
      recordMs: Math.round(recordMs),
      canCommit,
      loopCycle,
      status: s.status,
      alive: s.status !== STATUS.DEAD,
      charging: s.chargeStartAt !== null,
      chargeMs: s.chargeStartAt !== null ? Math.round(now - s.chargeStartAt) : 0,
      ping: Math.round(s.rtt),
      lastDamageDirX: s.lastDamageDirX,
      lastDamageDirZ: s.lastDamageDirZ,
      lastDamageAt: s.lastDamageAt,
      kills: s.kills,
      deaths: s.deaths,
      assists: s.assists,
      score: s.score,
      paradoxes: s.paradoxes,
      anchorProgressMs: Math.round(s.anchorProgressMs),
      anchorContested: s.anchorContested,
      anchorLocks: s.anchorLocks,
    };
  }

  private broadcastSnapshots(now: number): void {
    if (this.sessions.size === 0) return;
    const players: PlayerTuple[] = [...this.sessions.values()].map((s) => this.playerTuple(s, now));
    for (const s of this.sessions.values()) {
      // Personalised fields are only the self block + beacon claim flags.
      const self = this.selfState(s, now);
      s.send({
        type: 'state',
        t: now,
        phase: this.phase,
        mode: this.mode,
        anchor: this.anchorState(),
        suddenDeath: this.suddenDeath,
        countdownEndsAt: this.countdownEndsAt,
        warmupEndsAt: this.warmupEndsAt,
        matchEndsAt: this.matchEndsAt,
        players,
        beacons: this.beaconStates(s, now),
        self,
        tick: this.tickCount,
      });
    }
  }

  // =========================================================================
  // Public info
  // =========================================================================

  /** Rebroadcast lobby state after a profile change. */
  refreshLobby(): void {
    if (this.phase === 'lobby') this.broadcastRoom();
  }

  get playerCount(): number {
    return this.sessions.size;
  }

  get isOpenForJoin(): boolean {
    return this.phase === 'lobby' && this.sessions.size < MAX_PLAYERS;
  }

  get mapDefinition(): MapDefinition {
    return this.map;
  }

  get currentStatusLabel(): string {
    return this.phase;
  }

}

