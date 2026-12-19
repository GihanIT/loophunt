import * as THREE from 'three';
import {
  MOVE,
  STATUS,
  TAU,
  clamp,
} from '@shared/constants';
import { GRENADE, SCAN, WEAPONS, WEAPON_LIST, weaponBySlot, type WeaponId } from '@shared/config/weapons';
import { parseFeatureFlags, type FeatureFlags } from '@shared/config/features';
import { getMap, getMapColliders } from '@shared/maps';
import type { MapDefinition } from '@shared/maps/types';
import { loopPoseAt } from '@shared/temporal/loopMath';
import { decodeLoop } from '@shared/temporal/encoding';
import { rayGhost, raycastWorld, normalize3 } from '@shared/sim/raycast';
import type { Collider } from '@shared/sim/collision';
import type {
  AnchorState,
  BeaconState,
  BeginMatchMessage,
  ClientMessage,
  ElimMessage,
  ErrorMessage,
  ExplosionMessage,
  GameMode,
  GrenadeSpawnMessage,
  LoopData,
  LoopWireMessage,
  MatchPhase,
  NoticeMessage,
  PlayerTuple,
  ResultsMessage,
  RoomMessage,
  MapId,
  SelfState,
  ServerMessage,
  ShotMessage,
  StateMessage,
} from '@shared/types';
import { NetworkClient } from '../net/NetworkClient';
import { SettingsStore } from './Settings';
import { Renderer } from './Renderer';
import { AudioManager, type SoundName } from './AudioManager';
import { InputManager } from './InputManager';
import { UIManager } from '../ui/UIManager';
import { Minimap } from '../ui/Minimap';
import type { HudPlayer, HudView } from '../ui/HUD';
import type { MenuCallbacks } from '../ui/MenuUI';
import type { HudCallbacks } from '../ui/HUD';
import { PlayerController } from '../player/PlayerController';
import { ViewModel } from '../player/ViewModel';
import { MapBuilder } from '../world/MapBuilder';
import { Effects } from '../world/Effects';
import { GhostController, type GhostPlayerView } from '../temporal/GhostController';
import { LiveAvatars, type AvatarView } from '../world/LiveAvatars';
import { MenuScene } from '../world/MenuScene';

type Mode = 'menu' | 'lobby' | 'game' | 'results';

interface LocalWeaponState {
  ammo: number;
  reloadUntil: number;
  nextFireAt: number;
}

interface RosterEntry {
  id: string;
  name: string;
  color: string;
  loadout: WeaponId;
}

const DEG = Math.PI / 180;
const FALLBACK_COLOR = '#37f0ff';

function defaultSelf(): SelfState {
  return {
    health: 100,
    weapon: 'pulse',
    ammoInMag: 30,
    reloading: false,
    reloadRemainMs: 0,
    grenades: 2,
    grenadeRechargeMs: 0,
    scanReadyInMs: 0,
    scanDurationMs: SCAN.durationMs,
    commitReadyInMs: 0,
    recordMs: 0,
    canCommit: false,
    loopCycle: 0,
    status: STATUS.COUNTDOWN,
    alive: true,
    charging: false,
    chargeMs: 0,
    ping: 0,
    lastDamageDirX: 0,
    lastDamageDirZ: 0,
    lastDamageAt: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    score: 0,
    paradoxes: 0,
    anchorProgressMs: 0,
    anchorContested: false,
    anchorLocks: 0,
  };
}

function createLocalWeapons(): Record<WeaponId, LocalWeaponState> {
  const out = {} as Record<WeaponId, LocalWeaponState>;
  for (const w of WEAPON_LIST) out[w.id] = { ammo: w.magSize, reloadUntil: 0, nextFireAt: 0 };
  return out;
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly settings: SettingsStore;
  private readonly features: FeatureFlags;
  private readonly audio = new AudioManager();
  private readonly renderer: Renderer;
  private readonly net = new NetworkClient();
  private readonly input: InputManager;
  private readonly ui: UIManager;
  private readonly minimap: Minimap;
  private readonly menuScene: MenuScene;
  private readonly player = new PlayerController();
  private readonly viewModel = new ViewModel();
  private readonly camera: THREE.PerspectiveCamera;

  private scene = new THREE.Scene();
  private mapBuilder: MapBuilder | null = null;
  private effects: Effects | null = null;
  private ghosts: GhostController | null = null;
  private avatars: LiveAvatars | null = null;

  private mode: Mode = 'menu';
  private myId = '';
  private room: RoomMessage | null = null;
  private roomCode = '';
  private isHost = false;
  private roster = new Map<string, RosterEntry>();

  private mapId: MapId = 'neon-foundry';
  private matchMode: GameMode = 'anchor';
  private mapDef: MapDefinition = getMap('neon-foundry');
  private colliders: Collider[] = getMapColliders('neon-foundry');

  private matchPhase: MatchPhase = 'lobby';
  private countdownEndsAt = 0;
  private warmupEndsAt = 0;
  private matchEndsAt = 0;

  private snapshot: StateMessage | null = null;
  private selfSnapshot: SelfState | null = null;
  private selfTuple: PlayerTuple | null = null;
  private playerTuples = new Map<string, PlayerTuple>();
  private hudPlayers: HudPlayer[] = [];
  private loops = new Map<number, LoopData>();
  private results: ResultsMessage | null = null;

  private currentWeapon: WeaponId = 'pulse';
  private localWeapons = createLocalWeapons();
  private railCharging = false;
  private railChargeStartAt = 0;
  private bloom = 0;
  private lastLocalShotAt = 0;
  private lastWeaponActionAt = 0;
  private lastGrenadeAt = 0;
  private lastScanSentAt = 0;
  private inputAccum = 0;
  private inputSeq = 0;
  private lastSelfStatus: number = STATUS.COUNTDOWN;
  private awaitingSpawn = false;
  private inspectMode = false;
  private debugMoveActive = false;

  private scoreboardHeld = false;
  private paused = false;
  private connecting = false;
  private pendingJoin = false;
  private lastMenuPingAt = 0;
  private lastHudUpdateAt = 0;
  private lastQuality: string;
  private booted = false;
  private lastFrame = performance.now();
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.settings = new SettingsStore();
    this.features = parseFeatureFlags(typeof window !== 'undefined' ? window.location.search : '');
    this.audio.applySettings(this.settings.value);
    this.renderer = new Renderer(canvas, this.settings.value);
    this.camera = this.renderer.camera;
    this.renderer.setupEnvironment(this.viewModel.scene);
    this.viewModel.scene.environmentIntensity = 0.75;
    this.menuScene = new MenuScene();
    this.renderer.setupEnvironment(this.menuScene.scene);
    this.lastQuality = this.renderer.quality;

    const menuCallbacks: MenuCallbacks = {
      onQuickPlay: () => this.quickPlay(),
      onCreateRoom: () => this.createRoom(),
      onJoinRoom: (code) => this.joinRoom(code),
      onLeaveRoom: () => this.leaveRoom(),
      onReady: (ready) => {
        this.net.send({ type: 'setReady', ready });
      },
      onStartMatch: () => {
        this.net.send({ type: 'startMatch' });
      },
      onSetMap: (mapId) => {
        this.net.send({ type: 'setMap', mapId });
      },
      onSetMode: (mode) => {
        this.net.send({ type: 'setMode', mode });
      },
      onProfileChange: () => this.onProfileChange(),
      onSettingsChange: () => this.applySettings(),
      onUiSound: (kind) => this.uiSound(kind),
    };
    const hudCallbacks: HudCallbacks = {
      onResume: () => this.resumeGame(),
      onLeaveMatch: () => this.leaveMatchToMenu(),
      onSettings: () => this.ui.menu.openSettings(true),
      onRematch: () => {
        this.net.send({ type: 'rematch' });
      },
      onBackToLobby: () => {
        this.net.send({ type: 'backToLobby' });
      },
      onLock: () => this.requestLock(),
      onUiSound: (kind) => this.uiSound(kind),
    };
    this.ui = new UIManager(uiRoot, this.settings, menuCallbacks, hudCallbacks);
    this.minimap = new Minimap(this.ui.hud.root);

    this.input = new InputManager(canvas);
    this.input.onFirstGesture = () => this.unlockAudio();
    this.input.onPointerLockChange = (locked) => this.onPointerLockChange(locked);
    this.input.onEscape = () => this.onEscape();
    this.input.onWheel = (dir) => this.cycleWeapon(dir);

    this.player.onFootstep = () => this.audio.play('step', { volume: 0.7 });
    this.player.onJump = () => undefined;
    this.player.onLand = (impact) => {
      this.player.addShake(0.12 + impact * 0.2);
      this.audio.play('step', { volume: 0.4 });
    };
    this.player.onJumpPad = (pad) => {
      this.audio.play('jumpPad');
      this.effects?.ring(new THREE.Vector3(pad.x, pad.y + 0.1, pad.z), pad.color, 0.4, 2.4, 0.45);
      this.player.addShake(0.25);
    };

    this.net.onMessage = (msg) => this.handleServerMessage(msg);
    this.net.onClose = () => this.handleDisconnect();

    this.settings.subscribe(() => this.applySettings());
    this.applySettings();

    this.player.setMap(this.mapDef, this.colliders);
    const spawn = this.mapDef.spawns[0];
    this.player.setPosition(spawn.x, spawn.y, spawn.z, spawn.yaw);
    this.viewModel.resize(window.innerWidth / window.innerHeight);
    this.onResize();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', this.firstGesture, { once: true });
    window.addEventListener('pointerdown', this.firstGesture, { once: true });

    this.ui.menu.showMenu();
    this.ui.hud.hide();
    this.ui.menu.setConnection('offline');
    this.installDebugApi();
    requestAnimationFrame(this.frame);
  }

  private firstGesture = (): void => {
    this.unlockAudio();
  };

  private onResize(): void {
    this.renderer.resize();
    const aspect = window.innerWidth / window.innerHeight;
    this.menuScene.resize(aspect);
    this.viewModel.resize(aspect);
  }

  private unlockAudio(): void {
    this.audio.init();
    this.audio.applySettings(this.settings.value);
    if (this.mode === 'game' || this.mode === 'results') {
      this.audio.startAmbient(this.mapDef.theme.ambientSound);
    } else {
      this.audio.startMusic();
    }
  }

  private uiSound(kind: 'hover' | 'click'): void {
    if (this.audio.ready) this.audio.playUi(kind === 'hover' ? 'uiHover' : 'uiClick');
  }

  private applySettings(): void {
    const prevQuality = this.renderer.quality;
    this.renderer.applySettings(this.settings.value);
    this.audio.applySettings(this.settings.value);
    this.minimap.setOptions({
      size: this.settings.value.minimapSize,
      visible: this.settings.value.minimapVisible,
      colors: this.settings.value.minimapColors,
    });
    if (prevQuality !== this.renderer.quality) {
      // Shadow/particle-profile changes take effect on the next match; rebuilding
      // the world mid-match causes hitches and does not change gameplay.
      this.renderer.resize();
    }
    this.lastQuality = this.renderer.quality;
    void this.lastQuality;
  }

  private onProfileChange(): void {
    this.settings.save();
    if (this.net.connected) {
      this.net.send({
        type: 'setProfile',
        name: this.settings.value.name.slice(0, 16) || 'PILOT',
        color: this.settings.value.color,
        loadout: this.settings.value.loadout,
      });
    }
  }

  // =========================================================================
  // Connection + lobby
  // =========================================================================

  private ensureConnected(action: () => void): void {
    if (this.net.connected) {
      action();
      return;
    }
    if (this.connecting) return;
    this.connecting = true;
    this.unlockAudio();
    this.ui.menu.showConnecting('LINKING TO TEMPORAL GRID…');
    this.ui.menu.setConnection('connecting');
    const s = this.settings.value;
    this.net
      .connect({
        name: s.name.trim().slice(0, 16) || 'PILOT',
        color: s.color,
        loadout: s.loadout,
      })
      .then(() => {
        this.connecting = false;
        this.myId = this.net.playerId;
            this.ui.menu.setConnection('online', this.net.rtt);
        action();
      })
      .catch((err: Error) => {
        this.connecting = false;
        this.pendingJoin = false;
        this.ui.menu.hideConnecting();
        this.ui.menu.setConnection('offline');
        this.ui.menu.showError(err.message || 'UNABLE TO REACH TEMPORAL GRID');
        this.ui.menu.showJoinError(err.message || 'CONNECTION FAILED');
      });
  }

  private quickPlay(): void {
    this.ensureConnected(() => {
      if (this.room) return;
      this.ui.menu.showConnecting('SEARCHING PUBLIC LOBBIES…');
      this.net.send({ type: 'quickPlay' });
    });
  }

  private createRoom(): void {
    this.ensureConnected(() => {
      if (this.room) return;
      this.ui.menu.showConnecting('OPENING TEMPORAL LOBBY…');
      this.net.send({ type: 'createRoom', mapId: 'neon-foundry' });
    });
  }

  private joinRoom(code: string): void {
    this.ensureConnected(() => {
      if (this.room) return;
      this.pendingJoin = true;
      this.ui.menu.showConnecting('JOINING ROOM…');
      this.net.send({ type: 'joinRoom', code });
    });
  }

  private leaveRoom(): void {
    if (this.net.connected && this.room) this.net.send({ type: 'leaveRoom' });
    this.returnToMenu();
  }

  private leaveMatchToMenu(): void {
    if (this.net.connected && this.room) this.net.send({ type: 'leaveRoom' });
    this.returnToMenu();
  }

  private returnToMenu(message?: string): void {
    this.mode = 'menu';
    this.paused = false;
    this.results = null;
    this.room = null;
    this.roomCode = '';
    this.isHost = false;
    this.snapshot = null;
    this.selfSnapshot = null;
    this.selfTuple = null;
    this.playerTuples.clear();
    this.hudPlayers = [];
    this.loops.clear();
    this.matchPhase = 'lobby';
    this.scoreboardHeld = false;
    this.inspectMode = false;
    this.cleanupWorld();
    this.ui.hud.hideResults();
    this.ui.hud.setPaused(false);
    this.ui.hud.showScoreboard(false);
    this.ui.hud.showLockOverlay(false);
    this.ui.hud.hide();
    this.minimap.hide();
    this.ui.menu.show();
    this.ui.menu.showMenu();
    this.ui.menu.setConnection(this.net.connected ? 'online' : 'offline', this.net.rtt);
    if (message) this.ui.menu.showError(message);
    this.input.exitLock();
    this.input.setEnabled(false);
    this.audio.stopAmbient();
    this.audio.startMusic();
    this.railCharging = false;
    this.viewModel.setCharging(false);
  }

  private enterLobbyFromRoom(msg: RoomMessage): void {
    this.room = msg;
    this.matchMode = msg.mode;
    this.roomCode = msg.code;
    this.myId = this.net.playerId || this.myId;
    this.isHost = msg.hostId === this.myId;
    this.roster = new Map(
      msg.players.map((p) => [p.id, { id: p.id, name: p.name, color: p.color, loadout: p.loadout }]),
    );
    this.mode = 'lobby';
    this.paused = false;
    this.results = null;
    this.scoreboardHeld = false;
    this.inspectMode = false;
    this.cleanupWorld();
    this.snapshot = null;
    this.selfSnapshot = null;
    this.selfTuple = null;
    this.playerTuples.clear();
    this.hudPlayers = [];
    this.loops.clear();
    this.matchPhase = 'lobby';
    this.ui.hud.hideResults();
    this.ui.hud.setPaused(false);
    this.ui.hud.showScoreboard(false);
    this.ui.hud.showLockOverlay(false);
    this.ui.hud.hide();
    this.minimap.hide();
    this.ui.menu.show();
    this.ui.menu.showLobby(msg, this.myId);
    this.ui.menu.setConnection('online', this.net.rtt);
    this.ui.menu.markInviteUsed();
    this.input.exitLock();
    this.input.setEnabled(false);
    this.audio.stopAmbient();
    this.audio.startMusic();
    this.railCharging = false;
    this.viewModel.setCharging(false);
  }

  private handleRoom(msg: RoomMessage): void {
    this.room = msg;
    this.matchMode = msg.mode;
    this.roomCode = msg.code;
    this.myId = this.net.playerId || this.myId;
    this.isHost = msg.hostId === this.myId;
    this.pendingJoin = false;
    this.roster = new Map(
      msg.players.map((p) => [p.id, { id: p.id, name: p.name, color: p.color, loadout: p.loadout }]),
    );
    this.ui.menu.hideConnecting();
    this.ui.menu.setConnection('online', this.net.rtt);

    if (this.mode === 'game' || this.mode === 'results') {
      if (msg.open) {
        this.enterLobbyFromRoom(msg);
        return;
      }
      // Roster update during a match.
      this.ghosts?.setRoster([...this.roster.values()].map((r) => ({ id: r.id, name: r.name, color: r.color, loadout: r.loadout })));
      this.avatars?.setRoster([...this.roster.values()].map((r) => ({ id: r.id, name: r.name, color: r.color, loadout: r.loadout })));
      if (this.mode === 'results' && this.results) {
        this.ui.hud.showResults(this.results, this.myId, this.isHost, this.roomCode);
      }
      return;
    }

    if (msg.open) {
      if (this.mode === 'lobby') {
        this.ui.menu.showLobby(msg, this.myId);
      } else {
        this.enterLobbyFromRoom(msg);
      }
      this.ui.menu.markInviteUsed();
    } else {
      // Room locked into a match we are not in — should not happen for a lobby player.
      this.ui.menu.showError('ROOM IS IN A MATCH');
    }
  }

  // =========================================================================
  // Match lifecycle
  // =========================================================================

  private handleBeginMatch(msg: BeginMatchMessage): void {
    if (this.connecting) {
      this.connecting = false;
      this.ui.menu.hideConnecting();
    }
    this.pendingJoin = false;
    this.myId = this.net.playerId || this.myId;
    this.isHost = msg.hostId === this.myId;
    this.mapId = msg.mapId;
    this.matchMode = msg.mode;
    this.mapDef = getMap(msg.mapId);
    this.colliders = getMapColliders(msg.mapId);
    this.roster = new Map(msg.roster.map((r) => [r.id, { id: r.id, name: r.name, color: r.color, loadout: r.loadout }]));
    this.roomCode = this.room?.code ?? this.roomCode;
    this.matchPhase = 'countdown';
    this.countdownEndsAt = msg.countdownEndsAt;
    this.warmupEndsAt = msg.warmupEndsAt;
    this.matchEndsAt = msg.matchEndsAt;
    this.snapshot = null;
    this.selfSnapshot = null;
    this.selfTuple = null;
    this.playerTuples.clear();
    this.hudPlayers = [];
    this.results = null;
    this.loops.clear();
    this.scoreboardHeld = false;
    this.paused = false;
    this.mode = 'game';
    this.awaitingSpawn = true;
    this.inspectMode = false;
    this.lastSelfStatus = STATUS.COUNTDOWN;
    this.buildWorld();
    const myLoadout = this.roster.get(this.myId)?.loadout ?? this.settings.value.loadout;
    this.resetLocalCombat(myLoadout);
    const spawn = this.mapDef.spawns[0];
    this.player.setPosition(spawn.x, spawn.y, spawn.z, spawn.yaw);
    this.player.pitch = 0;
    this.player.canMove = false;
    this.ui.menu.hide();
    this.ui.menu.hideConnecting();
    this.ui.menu.setConnection('online', this.net.rtt);
    this.ui.hud.hideResults();
    this.ui.hud.setPaused(false);
    this.ui.hud.showScoreboard(false);
    this.ui.hud.resetForMatch();
    this.ui.hud.setMap(this.mapDef.name, this.roomCode);
    this.minimap.setMap(this.mapDef);
    this.ui.hud.show();
    this.ui.hud.showLockOverlay(true, 'CLICK TO ENGAGE');
    this.ui.menu.markInviteUsed();
    this.input.exitLock();
    this.input.setEnabled(false);
    this.audio.stopMusic();
    this.audio.startAmbient(this.mapDef.theme.ambientSound);
    this.railCharging = false;
    this.viewModel.setCharging(false);
    this.camera.position.set(spawn.x, spawn.y + MOVE.eyeHeight, spawn.z);
    this.camera.rotation.set(0, spawn.yaw, 0, 'YXZ');
  }

  private handleResults(msg: ResultsMessage): void {
    this.results = msg;
    this.matchMode = msg.mode;
    const wasGame = this.mode === 'game';
    this.mode = 'results';
    this.paused = false;
    this.scoreboardHeld = false;
    this.matchPhase = 'ended';
    this.railCharging = false;
    this.viewModel.setCharging(false);
    this.input.exitLock();
    this.input.setEnabled(false);
    this.ui.hud.setPaused(false);
    this.ui.hud.showScoreboard(false);
    this.ui.hud.showResults(msg, this.myId, this.isHost, this.roomCode);
    this.minimap.hide();
    this.audio.play(msg.winnerId === this.myId ? 'victory' : 'defeat', { volume: 0.8 });
    if (!wasGame) {
      // Results can arrive right after reconnection; keep it simple.
      this.ui.hud.show();
    }
  }

  private handleDisconnect(): void {
    const wasConnecting = this.connecting;
    this.connecting = false;
    this.ui.menu.setConnection('offline');
    if (wasConnecting) return;
    if (this.mode === 'game' || this.mode === 'results' || this.mode === 'lobby') {
      this.returnToMenu('CONNECTION TO TEMPORAL GRID LOST');
    }
  }

  // =========================================================================
  // World
  // =========================================================================

  private buildWorld(): void {
    this.cleanupWorld();
    this.scene = new THREE.Scene();
    const theme = this.mapDef.theme;
    this.scene.background = new THREE.Color(theme.skyTop);
    this.scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);
    this.renderer.setupEnvironment(this.scene);
    this.mapBuilder = new MapBuilder(this.mapDef, this.renderer.profile);
    this.scene.add(this.mapBuilder.root);
    this.effects = new Effects(this.scene, this.renderer.profile);
    this.ghosts = new GhostController(this.scene, this.renderer.profile);
    this.ghosts.setSelf(this.myId);
    this.ghosts.setRoster([...this.roster.values()].map((r) => ({ id: r.id, name: r.name, color: r.color, loadout: r.loadout })));
    this.avatars = new LiveAvatars(this.scene, this.renderer.profile.cheapMaterials);
    this.avatars.setSelf(this.myId);
    this.avatars.setRoster([...this.roster.values()].map((r) => ({ id: r.id, name: r.name, color: r.color, loadout: r.loadout })));
    this.player.setMap(this.mapDef, this.colliders);
  }

  private cleanupWorld(): void {
    this.ghosts?.dispose();
    this.ghosts = null;
    this.avatars?.dispose();
    this.avatars = null;
    this.effects?.dispose();
    this.effects = null;
    if (this.mapBuilder) {
      this.scene.remove(this.mapBuilder.root);
      this.mapBuilder.dispose();
      this.mapBuilder = null;
    }
    this.scene.clear();
  }

  private rebuildMapVisuals(): void {
    if (!this.mapBuilder) return;
    this.scene.remove(this.mapBuilder.root);
    this.mapBuilder.dispose();
    this.mapBuilder = new MapBuilder(this.mapDef, this.renderer.profile);
    this.scene.add(this.mapBuilder.root);
    this.renderer.setupEnvironment(this.scene);
  }

  // =========================================================================
  // Server messages
  // =========================================================================

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'helloOk':
        break;
      case 'room':
        this.handleRoom(msg);
        break;
      case 'beginMatch':
        this.handleBeginMatch(msg);
        break;
      case 'state':
        this.handleState(msg);
        break;
      case 'loop':
        this.handleLoop(msg);
        break;
      case 'shot':
        this.handleRemoteShot(msg);
        break;
      case 'backlash':
        this.handleBacklash(msg);
        break;
      case 'anchorLock':
        this.handleAnchorLock(msg);
        break;
      case 'paradoxEvent':
        this.handleParadoxEvent(msg);
        break;
      case 'hitConfirm':
        this.ui.hud.hitmarker(msg.headshot, msg.killed);
        if (msg.killed) this.audio.play('kill');
        else if (msg.headshot) this.audio.play('headshot');
        else this.audio.play('hit');
        this.ghosts?.flashHit(msg.targetId);
        break;
      case 'hurt':
        this.audio.play('hurt');
        this.player.addShake(clamp(msg.amount / 120, 0.08, 0.4));
        this.ui.hud.showDamage(msg.dirX, msg.dirZ, this.player.yaw, msg.amount);
        if (msg.source === 'paradox') this.ui.hud.flashScreen('#ff5bd5', 0.35);
        break;
      case 'elim':
        this.handleElim(msg);
        break;
      case 'respawn':
        this.handleRespawn(msg);
        break;
      case 'paradox':
        this.handleParadox(msg);
        break;
      case 'beacon':
        this.handleBeaconScore(msg);
        break;
      case 'scan':
        this.handleScanEvent(msg);
        break;
      case 'grenade':
        this.handleGrenadeSpawn(msg);
        break;
      case 'explosion':
        this.handleExplosion(msg);
        break;
      case 'results':
        this.handleResults(msg);
        break;
      case 'pong':
        break;
      case 'correction':
        this.handleCorrection(msg);
        break;
      case 'error':
        this.handleServerError(msg);
        break;
      case 'notice':
        this.handleNotice(msg);
        break;
      case 'roomClosed': {
        const inRoom = this.mode === 'lobby' || this.mode === 'game' || this.mode === 'results';
        if (inRoom) this.returnToMenu();
        if (inRoom) this.ui.menu.showToast(msg.reason, 'warn');
        break;
      }
      default:
        break;
    }
  }

  private handleState(msg: StateMessage): void {
    if (this.mode !== 'game' && this.mode !== 'results') return;
    this.snapshot = msg;
    this.matchMode = msg.mode;
    this.matchPhase = msg.phase;
    this.countdownEndsAt = msg.countdownEndsAt;
    this.warmupEndsAt = msg.warmupEndsAt;
    this.matchEndsAt = msg.matchEndsAt;
    this.selfSnapshot = msg.self;
    this.playerTuples.clear();
    for (const t of msg.players) this.playerTuples.set(t[0], t);
    this.selfTuple = this.playerTuples.get(this.myId) ?? null;

    this.hudPlayers = msg.players.map((t) => {
      const r = this.roster.get(t[0]);
      return {
        id: t[0],
        name: r?.name ?? 'PILOT',
        color: r?.color ?? FALLBACK_COLOR,
        score: t[10],
        kills: t[11],
        deaths: t[12],
        assists: t[13],
        paradoxes: t[14],
        ping: t[15],
        status: t[8],
        health: t[7],
        respawnIn: t[16],
        reconIn: t[17],
        locks: t[18],
      };
    });

    if (this.awaitingSpawn && this.selfTuple) {
      const t = this.selfTuple;
      this.player.setPosition(t[1], t[2], t[3], t[4]);
      this.player.pitch = t[5];
      this.awaitingSpawn = false;
    }

    const prevStatus = this.lastSelfStatus;
    const status = msg.self.status;
    if (status === STATUS.DEAD && prevStatus !== STATUS.DEAD) {
      this.cancelRailCharge();
      this.viewModel.cancelReload();
    }
    if (status === STATUS.RECON && prevStatus === STATUS.DEAD) {
      this.resetLocalCombat(this.currentWeapon);
    }
    if (status !== STATUS.ACTIVE && this.railCharging) {
      this.cancelRailCharge();
    }
    this.syncWeaponsFromServer();
    this.lastSelfStatus = status;
  }

  private handleLoop(msg: LoopWireMessage): void {
    let loop: LoopData;
    try {
      loop = decodeLoop(msg);
    } catch {
      return;
    }
    this.loops.set(loop.id, loop);
    // Keep only the two newest loops per pilot.
    const owned = [...this.loops.values()].filter((l) => l.ownerId === msg.ownerId).sort((a, b) => b.id - a.id);
    for (let i = 2; i < owned.length; i++) this.loops.delete(owned[i].id);

    if (msg.ownerId === this.myId) {
      if (msg.reason === 'commit') {
        this.audio.play('commit');
        this.ui.hud.centerNotice('LOOP COMMITTED', 'NEW ECHO WILL REPLAY YOUR LAST 10 SECONDS', 1800);
      } else {
        this.audio.play('materialize');
        this.ui.hud.centerNotice('ECHO MATERIALISED', 'YOUR GHOST IS NOW TARGETABLE', 2000);
      }
    } else {
      const pos = { x: loop.pos[0], y: loop.pos[1], z: loop.pos[2] };
      const dist = this.camera.position.distanceTo(this.tmpVec.set(pos.x, pos.y, pos.z));
      if (dist < 30) {
        this.audio.play(msg.reason === 'commit' ? 'commit' : 'materialize', {
          pos,
          volume: clamp(1 - dist / 30, 0.1, 0.8),
        });
      }
    }
  }

  private handleRemoteShot(msg: ShotMessage): void {
    this.effects?.shot(msg.weapon, msg.segments, msg.hits);
    for (const h of msg.hits) this.ghosts?.flashHit(h.targetId);
    const seg = msg.segments[0];
    if (seg) {
      this.effects?.muzzleFlash(
        new THREE.Vector3(seg.ax, seg.ay, seg.az),
        WEAPONS[msg.weapon].glow,
        12,
      );
      this.audio.play(msg.weapon as SoundName, {
        pos: { x: seg.ax, y: seg.ay, z: seg.az },
        volume: 0.8,
      });
    }
  }

  private handleElim(msg: ElimMessage): void {
    const victim = this.roster.get(msg.victimId);
    const killer = this.roster.get(msg.killerId);
    const isSelfVictim = msg.victimId === this.myId;
    const isSelfKiller = msg.killerId === this.myId;
    if (isSelfVictim) {
      this.ui.hud.setKiller(msg.killerName, killer?.color ?? FALLBACK_COLOR, msg.weapon);
      this.ui.hud.flashScreen('#ff1e46', 0.35);
    }
    this.ghosts?.startDeath(msg.victimId);
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    if (this.effects) {
      this.effects.elimination(new THREE.Vector3(msg.x, msg.y, msg.z), new THREE.Color(victim?.color ?? '#ff4d6d').getHex());
    }
    const dist = this.camera.position.distanceTo(pos);
    this.audio.play('elim', { pos, volume: clamp(1.2 - dist / 45, 0.2, 1) });
    this.ui.hud.addFeed({
      killerName: msg.killerName,
      killerColor: killer?.color ?? '#d7e9f5',
      victimName: msg.victimName,
      victimColor: victim?.color ?? '#d7e9f5',
      weapon: msg.weapon,
      headshot: msg.headshot,
    });
    if (isSelfKiller) {
      if (this.matchMode === 'classic') {
        this.ui.hud.notify('ELIMINATION +100', 'good');
      } else {
        this.ui.hud.centerNotice('ECHO SHATTERED', `${msg.victimName}'S LOOP COLLAPSED`, 1500);
      }
    }
  }

  private handleBacklash(msg: { amount: number; health: number; x: number; y: number; z: number }): void {
    this.audio.play('backlash');
    this.ui.hud.flashScreen('#ff9b45', 0.34);
    this.ui.hud.centerNotice('PHASE BACKLASH', `LIVE SIGNAL — ${Math.round(msg.amount)} INTEGRITY LOST`, 1600);
    this.ui.hud.notify(`PHASE BACKLASH -${Math.round(msg.amount)}`, 'warn');
    this.player.addShake(0.22);
  }

  private handleAnchorLock(msg: { playerId: string; playerName: string; locks: number; index: number; x: number; y: number; z: number; suddenDeath: boolean }): void {
    const player = this.roster.get(msg.playerId);
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    this.effects?.beacon(pos, player?.color ? new THREE.Color(player.color).getHex() : 0x37f0ff);
    this.audio.play('beacon', { pos });
    this.ui.hud.addFeed({
      kind: 'info',
      text: `${msg.playerName} LOCKED ANCHOR ${msg.locks}/3`,
      color: player?.color ?? '#37f0ff',
    });
    if (msg.playerId === this.myId) {
      this.ui.hud.centerNotice('ANCHOR SYNCED', `${msg.locks} / 3 ANCHORS SECURED`, 1900);
    } else if (msg.suddenDeath) {
      this.ui.hud.centerNotice('SUDDEN DEATH', `${msg.playerName} TOOK THE ANCHOR`, 1900);
    }
  }

  private handleParadoxEvent(msg: { id: number; x: number; y: number; z: number; radius: number; seed: number }): void {
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    this.effects?.paradoxEvent(pos, msg.radius, msg.seed);
    const dist = this.camera.position.distanceTo(pos);
    this.audio.play('paradox', { pos, volume: clamp(0.7 - dist / 70, 0.2, 0.7) });
    if (dist < 18) this.ui.hud.flashScreen('#b768ff', 0.16);
  }

  private handleRespawn(msg: { id: string; x: number; y: number; z: number }): void {
    if (msg.id === this.myId) {
      this.player.setPosition(msg.x, msg.y, msg.z, this.player.yaw);
      this.player.pitch = 0;
      const loadout = this.roster.get(this.myId)?.loadout ?? this.currentWeapon;
      this.resetLocalCombat(loadout);
      this.audio.play('respawn');
      this.effects?.respawn(
        new THREE.Vector3(msg.x, msg.y, msg.z),
        new THREE.Color(this.roster.get(this.myId)?.color ?? FALLBACK_COLOR).getHex(),
      );
    }
  }

  private handleParadox(msg: { aId: string; bId: string; x: number; y: number; z: number; damage: number }): void {
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    this.effects?.paradox(pos);
    this.audio.play('paradox', { pos });
    const a = this.roster.get(msg.aId);
    const b = this.roster.get(msg.bId);
    this.ui.hud.addFeed({
      killerName: a?.name ?? msg.aId.slice(0, 4),
      killerColor: a?.color ?? '#37f0ff',
      victimName: b?.name ?? msg.bId.slice(0, 4),
      victimColor: b?.color ?? '#ff5bd5',
      weapon: 'paradox',
      kind: 'kill',
    });
    if (msg.aId === this.myId || msg.bId === this.myId) {
      this.ui.hud.flashScreen('#ff5bd5', 0.4);
      this.ui.hud.centerNotice('PARADOX COLLISION', `TEMPORAL INTERSECTION — ${msg.damage} INTEGRITY`, 2000);
      this.player.addShake(0.35);
    }
  }

  private handleBeaconScore(msg: { playerId: string; beaconId: number; points: number; x: number; y: number; z: number }): void {
    const player = this.roster.get(msg.playerId);
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    this.effects?.beacon(pos, player?.color ? new THREE.Color(player.color).getHex() : 0x37f0ff);
    this.audio.play('beacon', { pos });
    this.ui.hud.addFeed({
      kind: 'beacon',
      text: `${player?.name ?? 'PILOT'} SYNCHRONISED BEACON +${msg.points}`,
      color: player?.color ?? '#37f0ff',
    });
    if (msg.playerId === this.myId) {
      this.ui.hud.centerNotice('BEACON SYNCHRONISED', `ECHO ROUTE SCORED +${msg.points}`, 1800);
    }
  }

  private handleScanEvent(msg: { playerId: string; x: number; y: number; z: number }): void {
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    this.effects?.scanPulse(pos);
    this.audio.play('scan', { pos, volume: 0.8 });
    if (msg.playerId === this.myId) {
      const now = this.net.serverNow();
      const ids: string[] = [];
      for (const t of this.playerTuples.values()) {
        const id = t[0];
        if (id === this.myId || t[8] !== STATUS.ACTIVE) continue;
        const loop = this.loops.get(t[9]);
        if (!loop) continue;
        const pose = loopPoseAt(loop, now);
        if (Math.hypot(pose.x - msg.x, pose.z - msg.z) <= SCAN.radius) ids.push(id);
      }
      this.ghosts?.reveal(ids, now + SCAN.durationMs);
      this.ui.hud.centerNotice('LOOP SCAN', 'NEARBY ECHO SIGNATURES REVEALED — 3.5s', 2000);
    }
  }

  private handleGrenadeSpawn(msg: GrenadeSpawnMessage): void {
    this.effects?.spawnGrenade(msg);
    this.audio.play('grenadeThrow', { pos: { x: msg.x, y: msg.y, z: msg.z }, volume: 0.8 });
  }

  private handleExplosion(msg: ExplosionMessage): void {
    this.effects?.removeGrenade(msg.grenadeId);
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z);
    this.effects?.explosion(pos, msg.radius);
    const dist = this.camera.position.distanceTo(pos);
    this.audio.play(dist > 30 ? 'explosionFar' : 'explosion', { pos, volume: 1 });
    if (dist < 26) this.player.addShake(clamp(1 - dist / 26, 0.15, 0.7));
    if (dist < 16) this.ui.hud.flashScreen('#ffb45c', 0.18);
  }

  private handleCorrection(msg: { x: number; y: number; z: number }): void {
    if (this.selfSnapshot?.status === STATUS.DEAD) return;
    const dist = Math.hypot(this.player.pos.x - msg.x, this.player.pos.y - msg.y, this.player.pos.z - msg.z);
    if (dist > 0.6) {
      this.player.setPosition(msg.x, msg.y, msg.z, this.player.yaw);
    }
  }

  private handleServerError(msg: ErrorMessage): void {
    this.ui.menu.hideConnecting();
    if (this.pendingJoin) {
      this.pendingJoin = false;
      this.ui.menu.showJoinError(msg.message);
      return;
    }
    if (this.mode === 'menu' || this.mode === 'lobby') this.ui.menu.showError(msg.message);
    else this.ui.hud.notify(msg.message, 'warn');
  }

  private handleNotice(msg: NoticeMessage): void {
    const tone = msg.tone ?? 'info';
    if (this.mode === 'menu' || this.mode === 'lobby') {
      this.ui.menu.showToast(msg.message, tone);
    } else {
      this.ui.hud.notify(msg.message, tone);
      if (msg.message.includes('GHOSTS SYNCHRONISED')) {
        this.ui.hud.centerNotice('HUNT BEGINS', 'ALL ECHOES ARE LIVE', 2200);
      }
      if (msg.message.includes('LEFT ROOM')) {
        // Ignore stale leave acknowledgements once already back in the menu.
        return;
      }
    }
  }

  // =========================================================================
  // Local prediction / sync
  // =========================================================================

  private syncWeaponsFromServer(): void {
    const s = this.selfSnapshot;
    if (!s) return;
    const now = performance.now();
    if (s.weapon !== this.currentWeapon && now - this.lastWeaponActionAt > 700) {
      this.equipWeapon(s.weapon, true);
      return;
    }
    if (s.weapon !== this.currentWeapon) return;
    const lw = this.localWeapons[this.currentWeapon];
    const cfg = WEAPONS[this.currentWeapon];
    if (s.reloading && s.reloadRemainMs > 0) {
      lw.reloadUntil = Math.max(lw.reloadUntil, now + s.reloadRemainMs + 60);
      return;
    }
    if (s.ammoInMag >= cfg.magSize) {
      lw.reloadUntil = 0;
      if (lw.ammo === 0 || now - this.lastLocalShotAt > 700) lw.ammo = s.ammoInMag;
    } else if (lw.ammo === 0 || now - this.lastLocalShotAt > 700) {
      lw.ammo = s.ammoInMag;
    } else if (s.ammoInMag < lw.ammo) {
      lw.ammo = s.ammoInMag;
    }
  }

  private resetLocalCombat(weapon: WeaponId): void {
    this.localWeapons = createLocalWeapons();
    this.currentWeapon = weapon;
    this.viewModel.setWeapon(weapon, true);
    this.viewModel.cancelReload();
    this.viewModel.setCharging(false);
    this.railCharging = false;
    this.bloom = 0;
    this.lastLocalShotAt = 0;
    this.lastWeaponActionAt = performance.now();
  }

  private equipWeapon(id: WeaponId, forced: boolean, send = true): void {
    if (id === this.currentWeapon && !forced) return;
    if (this.railCharging) this.cancelRailCharge();
    this.currentWeapon = id;
    for (const w of Object.values(this.localWeapons)) w.reloadUntil = 0;
    this.viewModel.cancelReload();
    this.viewModel.setWeapon(id, forced);
    this.bloom = 0;
    this.lastWeaponActionAt = performance.now();
    if (!forced) {
      this.audio.play('switch');
      if (send && this.net.connected) {
        this.net.send({ type: 'switchWeapon', slot: WEAPONS[id].slot });
      }
    }
  }

  private cycleWeapon(dir: number): void {
    if (this.mode !== 'game' || this.paused || !this.input.aiming) return;
    const idx = WEAPON_LIST.findIndex((w) => w.id === this.currentWeapon);
    const next = WEAPON_LIST[(idx + (dir > 0 ? 1 : WEAPON_LIST.length - 1)) % WEAPON_LIST.length];
    this.equipWeapon(next.id, false);
  }

  // =========================================================================
  // Combat actions
  // =========================================================================

  private canFight(): boolean {
    return (
      this.mode === 'game' &&
      !this.paused &&
      !this.results &&
      this.matchPhase === 'active' &&
      !!this.selfSnapshot &&
      this.selfSnapshot.status === STATUS.ACTIVE &&
      this.input.aiming
    );
  }

  private processActions(nowPerf: number): void {
    if (this.input.wasPressed('KeyE')) {
      if (this.selfSnapshot?.canCommit && this.matchPhase === 'active') {
        this.net.send({ type: 'commitLoop' });
      }
    }
    if (this.input.wasPressed('KeyR')) {
      this.beginReload(false);
    }
    if (this.input.wasPressed('KeyQ')) {
      this.tryScan(nowPerf);
    }
    if (this.input.wasPressed('KeyG')) {
      this.tryGrenade(nowPerf);
    }
    for (let slot = 1; slot <= 4; slot++) {
      if (this.input.wasPressed(`Digit${slot}`)) {
        const cfg = weaponBySlot(slot);
        if (cfg && cfg.id !== this.currentWeapon) this.equipWeapon(cfg.id, false);
      }
    }
  }

  private tryScan(nowPerf: number): void {
    if (!this.canFight()) return;
    if (!this.selfSnapshot || this.selfSnapshot.scanReadyInMs > 0) return;
    if (nowPerf - this.lastScanSentAt < 700) return;
    this.lastScanSentAt = nowPerf;
    this.net.send({ type: 'scan' });
  }

  private tryGrenade(nowPerf: number): void {
    if (!this.canFight()) return;
    if (!this.selfSnapshot || this.selfSnapshot.grenades <= 0) return;
    if (nowPerf - this.lastGrenadeAt < 450) return;
    const eye = this.player.eyePoint;
    this.camera.getWorldDirection(this.tmpForward);
    this.lastGrenadeAt = nowPerf;
    const dir = normalize3(this.tmpForward.x, this.tmpForward.y, this.tmpForward.z);
    this.net.send({
      type: 'grenadeThrow',
      ox: eye.x,
      oy: eye.y,
      oz: eye.z,
      dx: dir[0],
      dy: dir[1],
      dz: dir[2],
    });
    this.audio.play('grenadeThrow');
    this.player.addShake(0.06);
    this.viewModel.triggerFire();
  }

  private beginReload(automatic: boolean): void {
    if (!this.canFight()) return;
    const cfg = WEAPONS[this.currentWeapon];
    const lw = this.localWeapons[this.currentWeapon];
    const now = performance.now();
    if (lw.reloadUntil > now) return;
    const serverAmmo = this.selfSnapshot?.ammoInMag ?? cfg.magSize;
    if (serverAmmo >= cfg.magSize && lw.ammo >= cfg.magSize) return;
    if (lw.ammo >= cfg.magSize) return;
    lw.reloadUntil = now + cfg.reloadMs + this.net.rtt + 120;
    this.cancelRailCharge();
    this.viewModel.startReload(cfg.reloadMs);
    this.audio.play('reload');
    if (!automatic) this.ui.hud.notify('RELOADING', 'info');
    this.net.send({ type: 'reload' });
  }

  private cancelRailCharge(): void {
    if (!this.railCharging) {
      this.viewModel.setCharging(false);
      return;
    }
    this.railCharging = false;
    this.viewModel.setCharging(false);
    if (this.net.connected) this.net.send({ type: 'charge', active: false });
  }

  private processWeaponInput(nowPerf: number): void {
    if (!this.canFight()) {
      if (this.railCharging) this.cancelRailCharge();
      return;
    }
    const cfg = WEAPONS[this.currentWeapon];
    const lw = this.localWeapons[this.currentWeapon];
    const mouseDown = this.input.mouseDown(0);
    const pressed = this.input.mouseWasPressed(0);

    if (this.currentWeapon === 'railgun') {
      if (mouseDown) {
        if (!this.railCharging && lw.ammo > 0 && lw.reloadUntil <= nowPerf) {
          this.railCharging = true;
          this.railChargeStartAt = nowPerf;
          this.viewModel.setCharging(true);
          this.net.send({ type: 'charge', active: true });
          this.audio.play('railCharge');
        }
        return;
      }
      if (this.railCharging) {
        const elapsed = nowPerf - this.railChargeStartAt;
        this.railCharging = false;
        this.viewModel.setCharging(false);
        const fired = elapsed >= cfg.chargeMs - 12 ? this.fireShot(true) : false;
        // Do not clear the server-side charge before the shot is processed.
        if (!fired) this.net.send({ type: 'charge', active: false });
      }
      return;
    }

    if (this.railCharging) this.cancelRailCharge();
    if (lw.ammo <= 0 && (mouseDown || pressed)) {
      this.beginReload(true);
      this.audio.play('empty');
      return;
    }
    const auto = this.currentWeapon === 'pulse' || this.currentWeapon === 'reaper';
    if ((auto && mouseDown) || (!auto && pressed)) {
      this.fireShot(false);
    }
  }

  private buildSpreadDirs(forward: THREE.Vector3, spreadDeg: number, count: number): { x: number; y: number; z: number }[] {
    this.tmpRight.crossVectors(forward, this.tmpUp.set(0, 1, 0));
    if (this.tmpRight.lengthSq() < 1e-6) this.tmpRight.set(1, 0, 0);
    this.tmpRight.normalize();
    const up = new THREE.Vector3().crossVectors(this.tmpRight, forward).normalize();
    const dirs: { x: number; y: number; z: number }[] = [];
    const maxRad = Math.tan(spreadDeg * DEG);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * TAU;
      const radius = Math.sqrt(Math.random()) * maxRad;
      const dir = forward
        .clone()
        .addScaledVector(this.tmpRight, Math.cos(theta) * radius)
        .addScaledVector(up, Math.sin(theta) * radius)
        .normalize();
      dirs.push({ x: dir.x, y: dir.y, z: dir.z });
    }
    return dirs;
  }

  private predictShot(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    range: number,
  ): { point: THREE.Vector3; ghost: boolean; headshot: boolean; targetId?: string } {
    const wall = raycastWorld(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, range, this.colliders);
    const wallT = wall ? wall.t : range;
    let best: { t: number; targetId: string; headshot: boolean } | null = null;
    const rewind = this.net.serverNow() - this.net.rtt / 2;
    for (const t of this.playerTuples.values()) {
      const id = t[0];
      if (id === this.myId) continue;
      if (t[8] !== STATUS.ACTIVE) continue;
      const loop = this.loops.get(t[9]);
      if (!loop || rewind < loop.startTime) continue;
      const pose = loopPoseAt(loop, rewind);
      const hit = rayGhost(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, wallT, pose);
      if (hit && (!best || hit.t < best.t)) {
        best = { t: hit.t, targetId: id, headshot: hit.headshot };
      }
    }
    if (best) {
      return {
        point: origin.clone().addScaledVector(dir, best.t),
        ghost: true,
        headshot: best.headshot,
        targetId: best.targetId,
      };
    }
    return { point: origin.clone().addScaledVector(dir, wallT), ghost: false, headshot: false };
  }

  private fireShot(charged: boolean): boolean {
    if (!this.canFight()) return false;
    const cfg = WEAPONS[this.currentWeapon];
    const lw = this.localWeapons[this.currentWeapon];
    const now = performance.now();
    if (lw.reloadUntil > now) return false;
    if (now < lw.nextFireAt) return false;
    if (lw.ammo <= 0) {
      this.beginReload(true);
      return false;
    }
    if (cfg.chargeMs > 0 && !charged) return false;
    if (this.selfSnapshot?.reloading && this.selfSnapshot.reloadRemainMs > 30 && !this.selfSnapshot.chargeMs) {
      return false;
    }

    this.camera.getWorldDirection(this.tmpForward);
    const eye = this.player.eyePoint;
    const origin = new THREE.Vector3(eye.x, eye.y, eye.z);
    const spreadDeg = cfg.spreadDeg + this.bloom;
    const dirCount = Math.max(1, cfg.pellets);
    const rawDirs = this.buildSpreadDirs(this.tmpForward, spreadDeg, dirCount);
    const dirVecs = rawDirs.map((d) => new THREE.Vector3(d.x, d.y, d.z));

    lw.ammo = Math.max(0, lw.ammo - 1);
    lw.nextFireAt = now + cfg.fireIntervalMs + 8;
    this.lastLocalShotAt = now;
    this.lastWeaponActionAt = now;
    this.bloom = Math.min(cfg.maxBloomDeg, this.bloom + cfg.bloomPerShotDeg);

    const muzzle = this.viewModel.getMuzzleWorld(this.camera, this.tmpVec2).clone();
    this.effects?.muzzleFlash(muzzle, cfg.glow, this.currentWeapon === 'shotgun' ? 26 : 16);
    this.effects?.shell(
      muzzle,
      this.tmpRight,
      this.currentWeapon === 'shotgun' ? 1.2 : 0.8,
    );
    this.effects?.smokePuff(muzzle, this.currentWeapon === 'shotgun' ? 0.42 : 0.26);
    for (const dir of dirVecs) {
      const result = this.predictShot(origin, dir, cfg.range);
      if (this.effects) {
        this.effects.tracer(
          muzzle,
          result.point,
          cfg.color,
          this.currentWeapon === 'railgun' ? 0.13 : cfg.tracerWidth,
          this.currentWeapon === 'railgun' ? 0.3 : 0.1,
        );
        if (result.ghost) {
          this.effects.impact(result.point, cfg.glow, result.headshot || this.currentWeapon === 'shotgun');
        } else {
          this.effects.impact(result.point, cfg.color, false);
        }
      }
    }

    this.viewModel.triggerFire();
    this.player.markFiring(now);
    this.audio.play(this.currentWeapon as SoundName);
    this.player.pitch = clamp(
      this.player.pitch + cfg.kickPitch * 0.35 * DEG,
      -Math.PI / 2 + 0.02,
      Math.PI / 2 - 0.02,
    );
    this.player.yaw += (Math.random() - 0.5) * cfg.kickYaw * 0.4 * DEG;
    this.player.addShake(0.05 + cfg.kickPitch * 0.025);

    const forward = { x: this.tmpForward.x, y: this.tmpForward.y, z: this.tmpForward.z };
    this.net.send({
      type: 'fire',
      weapon: this.currentWeapon,
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      fx: forward.x,
      fy: forward.y,
      fz: forward.z,
      dirs: rawDirs,
      rtt: this.net.rtt,
      charged,
    });

    if (lw.ammo <= 0) this.beginReload(true);
    return true;
  }

  // =========================================================================
  // Input / pointer lock
  // =========================================================================

  private requestLock(): void {
    if (this.mode !== 'game') return;
    this.unlockAudio();
    this.input.requestLock();
  }

  private onPointerLockChange(locked: boolean): void {
    if (locked) {
      this.ui.hud.showLockOverlay(false);
      return;
    }
    if (this.mode !== 'game' || this.paused || this.results) return;
    if (this.ui.hud.lockVisible) return;
    this.pauseGame();
  }

  private onEscape(): void {
    if (this.mode !== 'game') return;
    if (this.ui.menu.settingsOpen) return; // MenuUI closes the modal itself.
    if (this.paused) {
      this.resumeGame();
    } else if (!this.ui.hud.lockVisible) {
      this.pauseGame();
    }
  }

  private pauseGame(): void {
    if (this.mode !== 'game') return;
    this.paused = true;
    this.scoreboardHeld = false;
    this.minimap.closeFullMap();
    this.cancelRailCharge();
    this.ui.hud.showScoreboard(false);
    this.ui.hud.setPaused(true);
    this.input.exitLock();
    this.input.setEnabled(false);
  }

  private resumeGame(): void {
    if (this.mode !== 'game' || this.results) return;
    this.paused = false;
    this.ui.hud.setPaused(false);
    this.unlockAudio();
    this.input.requestLock();
  }

  private updateInputEnabled(): void {
    const active = this.mode === 'game' && !this.paused && !this.inspectMode && this.input.aiming;
    if (this.input.enabled !== active) this.input.setEnabled(active);
  }

  private canPlayerMove(): boolean {
    if (!this.selfSnapshot) return false;
    if (this.matchPhase !== 'warmup' && this.matchPhase !== 'active') return false;
    const st = this.selfSnapshot.status;
    return st === STATUS.ACTIVE || st === STATUS.RECON;
  }

  // =========================================================================
  // Frame loop
  // =========================================================================

  private frame = (nowMs: number): void => {
    const dt = clamp((nowMs - this.lastFrame) / 1000, 0, 0.05);
    this.lastFrame = nowMs;
    this.renderer.update(dt);
    try {
      this.update(dt, nowMs);
      this.render();
    } catch (err) {
      console.error('[loophunt] frame error', err);
    }
    this.input.endFrame();
    if (!this.booted) {
      this.booted = true;
      window.setTimeout(() => document.getElementById('boot-screen')?.classList.add('gone'), 250);
    }
    requestAnimationFrame(this.frame);
  };

  private update(dt: number, nowMs: number): void {
    this.updateInputEnabled();
    if (this.mode === 'menu' || this.mode === 'lobby') {
      this.menuScene.update(dt);
      if (this.audio.ready) this.audio.startMusic();
      if (this.net.connected && nowMs - this.lastMenuPingAt > 2000) {
        this.lastMenuPingAt = nowMs;
        this.ui.menu.setConnection('online', this.net.rtt);
      }
      return;
    }

    const canPlay = this.mode === 'game' && !this.paused && !this.inspectMode;
    let lookX = 0;
    let lookY = 0;
    if (canPlay && this.input.aiming) {
      const look = this.input.consumeLook();
      lookX = look.x;
      lookY = look.y;
      this.player.applyLook(look.x, look.y, this.settings);
    } else {
      this.input.consumeLook();
    }

    this.player.canMove = canPlay && this.input.aiming && this.canPlayerMove();
    if (this.player.canMove) {
      this.player.update(
        dt,
        {
          forward: this.input.isDown('KeyW'),
          back: this.input.isDown('KeyS'),
          left: this.input.isDown('KeyA'),
          right: this.input.isDown('KeyD'),
          jump: this.input.isDown('Space'),
          jumpPressed: this.input.wasPressed('Space'),
          crouch: this.input.isDown('KeyC'),
          sprint: this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight'),
        },
        nowMs,
      );
    }
    this.player.applyCamera(this.camera);

    if (this.inspectMode) {
      this.player.applyCamera(this.camera);
    }
    if (canPlay && this.input.aiming) {
      this.processActions(nowMs);
      this.processWeaponInput(nowMs);
    } else if (this.railCharging) {
      this.cancelRailCharge();
    }

    this.bloom = Math.max(0, this.bloom - dt * (this.currentWeapon === 'reaper' ? 9 : 6.5));

    if (this.ui.hud.lockVisible && this.input.aiming) this.ui.hud.showLockOverlay(false);

    // Send movement at a fixed 30 Hz.
    if (canPlay && this.snapshot && this.net.connected && !this.debugMoveActive) {
      this.inputAccum += dt;
      if (this.inputAccum >= 1 / 30) {
        this.inputAccum = 0;
        this.net.send({
          type: 'input',
          seq: ++this.inputSeq,
          x: this.player.pos.x,
          y: this.player.pos.y,
          z: this.player.pos.z,
          yaw: this.player.yaw,
          pitch: this.player.pitch,
          flags: this.player.getFlags(),
        });
      }
    }

    this.syncWeaponsFromServer();
    this.updateSystems(dt, nowMs, lookX, lookY);

    const wantScoreboard = this.mode === 'game' && !this.paused && this.input.enabled && this.input.isDown('Tab');
    if (wantScoreboard !== this.scoreboardHeld) {
      this.scoreboardHeld = wantScoreboard;
      this.ui.hud.showScoreboard(wantScoreboard, this.buildHudView());
    }

    if (this.mode === 'game' && !this.paused && this.input.wasPressed('KeyM')) {
      this.minimap.toggleFullMap();
      this.uiSound('click');
    }
    if (this.mode === 'game' && !this.paused && this.input.wasPressed('PageUp')) {
      this.minimap.cycleFloor(1);
      this.uiSound('click');
    }
    if (this.mode === 'game' && !this.paused && this.input.wasPressed('PageDown')) {
      this.minimap.cycleFloor(-1);
      this.uiSound('click');
    }

    // HUD DOM writes are throttled to ~20 Hz; combat/event feedback still uses
    // direct HUD calls, so hit markers and notices remain immediate.
    if (nowMs - this.lastHudUpdateAt >= 50) {
      this.lastHudUpdateAt = nowMs;
      this.ui.hud.update(this.buildHudView());
    }
    this.audio.updateListener(this.camera);
  }

  private updateSystems(dt: number, nowMs: number, lookX: number, lookY: number): void {
    if (this.ghosts) {
      const views: GhostPlayerView[] = [];
      for (const t of this.playerTuples.values()) {
        views.push({ id: t[0], loopId: t[9], status: t[8], health: t[7] });
      }
      this.ghosts.update(dt, this.net.serverNow(), views, this.loops, this.myId, this.camera.position);
    }
    if (this.avatars) {
      const views: AvatarView[] = [];
      for (const t of this.playerTuples.values()) {
        views.push({ id: t[0], x: t[1], y: t[2], z: t[3], yaw: t[4], status: t[8], flags: t[6] });
      }
      this.avatars.update(dt, views, this.myId, this.camera.position);
    }
    if (this.mapBuilder) {
      this.mapBuilder.update(dt, performance.now(), this.snapshot?.beacons ?? null, this.camera.position);
    }
    if (this.effects) this.effects.update(dt, performance.now());

    const serverNow = this.net.serverNow();
    const selfLoop = this.selfTuple?.[9] ? this.loops.get(this.selfTuple[9]) : null;
    const echoPose = selfLoop ? loopPoseAt(selfLoop, serverNow) : null;
    this.minimap.update({
      serverNow,
      player: {
        x: this.player.pos.x,
        y: this.player.pos.y,
        z: this.player.pos.z,
        yaw: this.player.yaw,
      },
      anchor: this.snapshot?.anchor ?? null,
      beacons: this.snapshot?.beacons ?? [],
      mode: this.snapshot?.mode ?? 'anchor',
      ownerEcho: echoPose ? { x: echoPose.x, y: echoPose.y, z: echoPose.z } : null,
      color: this.settings.value.color,
      // Team-ready hook; V1 is free-for-all and never passes ally/enemy data.
      team: null,
    });

    const cfg = WEAPONS[this.currentWeapon];
    const lw = this.localWeapons[this.currentWeapon];
    const reloading = lw.reloadUntil > performance.now();
    this.viewModel.update(dt, {
      lookX,
      lookY,
      moveSpeed: this.player.horizontalSpeed,
      grounded: this.player.grounded,
      crouching: this.player.crouching,
      charging: this.railCharging,
      chargeProgress: cfg.chargeMs > 0 ? clamp((nowMs - this.railChargeStartAt) / cfg.chargeMs, 0, 1) : 0,
      reloading,
      reloadProgress: reloading ? 1 - (lw.reloadUntil - performance.now()) / (cfg.reloadMs + 100) : 0,
      sprinting: this.player.sprinting,
    });
  }

  private buildHudView(): HudView {
    const base = this.selfSnapshot ?? defaultSelf();
    if (this.mode === 'game' || this.mode === 'results') {
      this.syncWeaponsFromServer();
    }
    const now = performance.now();
    const lw = this.localWeapons[this.currentWeapon];
    const cfg = WEAPONS[this.currentWeapon];
    let reloading = base.reloading;
    let reloadRemainMs = base.reloadRemainMs;
    if (lw.reloadUntil > now) {
      reloading = true;
      reloadRemainMs = Math.max(reloadRemainMs, lw.reloadUntil - now);
    }
    const self: SelfState = {
      ...base,
      weapon: this.currentWeapon,
      ammoInMag: lw.ammo,
      reloading,
      reloadRemainMs,
      charging: this.railCharging,
      chargeMs: this.railCharging ? now - this.railChargeStartAt : 0,
    };
    const crosshairVisible =
      this.mode === 'game' &&
      !this.paused &&
      !this.inspectMode &&
      this.input.aiming &&
      !!this.selfSnapshot &&
      this.selfSnapshot.status === STATUS.ACTIVE &&
      this.matchPhase === 'active';
    return {
      phase: this.matchPhase,
      serverNow: this.net.serverNow(),
      countdownEndsAt: this.countdownEndsAt,
      warmupEndsAt: this.warmupEndsAt,
      matchEndsAt: this.matchEndsAt,
      self,
      players: this.hudPlayers,
      beacons: this.snapshot?.beacons ?? [],
      mode: this.matchMode,
      anchor: this.snapshot?.anchor ?? null,
      suddenDeath: this.snapshot?.suddenDeath ?? false,
      myId: this.myId,
      mapName: this.mapDef.name,
      roomCode: this.roomCode,
      ping: this.net.rtt,
      fps: this.renderer.fps,
      showFps: this.settings.value.showFps,
      crosshairGap: this.crosshairGap(cfg),
      crosshairVisible,
      respawnIn: this.selfTuple?.[16] ?? 0,
      reconIn: this.selfTuple?.[17] ?? 0,
    };
  }

  private crosshairGap(cfg: (typeof WEAPONS)[WeaponId]): number {
    const base = 5 + cfg.spreadDeg * 2.2;
    const bloom = cfg.maxBloomDeg > 0 ? this.bloom * 2.4 : 0;
    const move = this.player.grounded ? Math.min(4, this.player.horizontalSpeed * 0.25) : 4.5;
    return clamp(base + bloom + move, 4, 34);
  }

  private render(): void {
    if (this.mode === 'menu' || this.mode === 'lobby') {
      this.renderer.render(this.menuScene.scene, this.menuScene.camera);
      return;
    }
    this.renderer.render(this.scene, this.camera);
    const status = this.selfSnapshot?.status ?? STATUS.COUNTDOWN;
    if (this.mode === 'game' && status !== STATUS.DEAD) {
      this.renderer.renderWeaponOverlay(this.viewModel.scene, this.viewModel.camera);
    }
  }

  // =========================================================================
  // Debug hooks (used by automated tests and local inspection)
  // =========================================================================

  private installDebugApi(): void {
    const api = {
      getState: () => ({
        mode: this.mode,
        phase: this.matchPhase,
        myId: this.myId,
        roomCode: this.roomCode,
        connected: this.net.connected,
        ping: this.net.rtt,
        pointerLocked: this.input.pointerLocked,
        fallbackAim: this.input.fallbackAim,
        aiming: this.input.aiming,
        paused: this.paused,
        lockOverlay: this.ui.hud.lockVisible,
        hudVisible: !this.ui.hud.root.classList.contains('hidden'),
        menuScreen: this.ui.menu.currentScreen,
        player: { x: this.player.pos.x, y: this.player.pos.y, z: this.player.pos.z, yaw: this.player.yaw, pitch: this.player.pitch, grounded: this.player.grounded },
        camera: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
        matchEndsAt: this.matchEndsAt,
        matchMode: this.matchMode,
        anchor: this.snapshot?.anchor ?? null,
        suddenDeath: this.snapshot?.suddenDeath ?? false,
        serverNow: this.net.serverNow(),
        self: this.selfSnapshot,
        selfTuple: this.selfTuple,
        players: this.hudPlayers,
        ghostCount: this.ghosts ? this.playerTuples.size : 0,
        loops: this.loops.size,
        weapon: this.currentWeapon,
        ammo: this.localWeapons[this.currentWeapon].ammo,
        fps: Math.round(this.renderer.fps),
        mapId: this.mapId,
        results: this.results !== null,
        inspectMode: this.inspectMode,
        settingsOpen: this.ui.menu.settingsOpen,
        features: this.features,
      }),
      autoWalkTo: async (x: number, y: number, z: number): Promise<void> => {
        if (this.mode !== 'game' || this.matchPhase !== 'active') return;
        const start = this.player.pos.clone();
        const dist = Math.hypot(x - start.x, z - start.z);
        const steps = Math.max(1, Math.ceil(dist / 0.22));
        this.debugMoveActive = true;
        this.player.yaw = Math.atan2(-(x - start.x), -(z - start.z));
        try {
          for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const px = start.x + (x - start.x) * t;
            const py = start.y + (y - start.y) * t;
            const pz = start.z + (z - start.z) * t;
            this.player.pos.set(px, py, pz);
            this.player.vel.set(0, 0, 0);
            this.player.applyCamera(this.camera);
            this.net.send({
              type: 'input',
              seq: ++this.inputSeq,
              x: px,
              y: py,
              z: pz,
              yaw: this.player.yaw,
              pitch: 0,
              flags: 0,
            });
            await new Promise((r) => window.setTimeout(r, 34));
          }
          this.player.pos.set(x, y, z);
          this.player.applyCamera(this.camera);
        } finally {
          this.debugMoveActive = false;
        }
      },
      getVisualAudit: () => ({
        ghosts: this.ghosts?.audit() ?? [],
        avatars: this.avatars?.audit() ?? [],
        mode: this.matchMode,
        anchor: this.snapshot?.anchor ?? null,
      }),
      getGhosts: () => {
        const now = this.net.serverNow();
        const out: {
          id: string;
          name: string;
          color: string;
          status: number;
          health: number;
          loopId: number;
          x: number;
          y: number;
          z: number;
          self: boolean;
        }[] = [];
        for (const t of this.playerTuples.values()) {
          const loop = this.loops.get(t[9]);
          if (!loop) continue;
          const pose = loopPoseAt(loop, now);
          const r = this.roster.get(t[0]);
          out.push({
            id: t[0],
            name: r?.name ?? 'PILOT',
            color: r?.color ?? FALLBACK_COLOR,
            status: t[8],
            health: t[7],
            loopId: t[9],
            x: Math.round(pose.x * 100) / 100,
            y: Math.round(pose.y * 100) / 100,
            z: Math.round(pose.z * 100) / 100,
            self: t[0] === this.myId,
          });
        }
        return out;
      },
      inspectGhost: (id: string, distance = 4): boolean => {
        const now = this.net.serverNow();
        for (const t of this.playerTuples.values()) {
          if (t[0] !== id) continue;
          const loop = this.loops.get(t[9]);
          if (!loop) return false;
          const pose = loopPoseAt(loop, now);
          const fx = -Math.sin(pose.yaw);
          const fz = -Math.cos(pose.yaw);
          const rx = Math.cos(pose.yaw);
          const rz = -Math.sin(pose.yaw);
          const camX = pose.x + fx * distance + rx * distance * 0.45;
          const camZ = pose.z + fz * distance + rz * distance * 0.45;
          this.player.setPosition(camX, pose.y, camZ, pose.yaw);
          this.player.lookAt(pose.x, pose.y + 1.05, pose.z);
          this.player.applyCamera(this.camera);
          this.inspectMode = true;
          return true;
        }
        return false;
      },
      aimAtGhost: (id: string, head = false): boolean => {
        const now = this.net.serverNow();
        for (const t of this.playerTuples.values()) {
          if (t[0] !== id) continue;
          const loop = this.loops.get(t[9]);
          if (!loop) return false;
          const pose = loopPoseAt(loop, now);
          this.player.lookAt(pose.x, pose.y + (head ? 1.6 : 1.05), pose.z);
          this.player.applyCamera(this.camera);
          return true;
        }
        return false;
      },
      fireAtGhost: (id: string, head = false): boolean => {
        if (!this.canFight()) return false;
        const now = this.net.serverNow();
        let target: { x: number; y: number; z: number } | null = null;
        for (const t of this.playerTuples.values()) {
          if (t[0] !== id) continue;
          const loop = this.loops.get(t[9]);
          if (!loop) return false;
          const pose = loopPoseAt(loop, now);
          target = { x: pose.x, y: pose.y + (head ? 1.6 : 1.05), z: pose.z };
        }
        if (!target) return false;
        this.player.lookAt(target.x, target.y, target.z);
        this.player.applyCamera(this.camera);
        return this.fireShot(this.currentWeapon === 'railgun');
      },
      fire: (): boolean => this.fireShot(this.currentWeapon === 'railgun'),
      setWeapon: (id: WeaponId): void => {
        this.equipWeapon(id, false);
      },
      setZoom: (yaw: number, pitch: number): void => {
        this.player.yaw = yaw;
        this.player.pitch = clamp(pitch, -1.55, 1.55);
        this.player.applyCamera(this.camera);
      },
      getRenderInfo: () => ({
        ...this.renderer.getStats(this.scene),
        width: window.innerWidth,
        height: window.innerHeight,
      }),
      resetFrameStats: (): void => this.renderer.resetFrameStats(),
      requestLock: (): void => this.requestLock(),
      setBloom: (v: boolean): void => {
        this.renderer.setBloomEnabled(v);
      },
      setMapVisible: (v: boolean): void => {
        if (this.mapBuilder) this.mapBuilder.root.visible = v;
      },
      setWeaponVisible: (v: boolean): void => {
        this.viewModel.group.visible = v;
      },
      setGhostsVisible: (v: boolean): void => {
        this.ghosts?.setDebugVisible(v);
      },
      setAvatarsVisible: (v: boolean): void => {
        this.avatars?.setDebugVisible(v);
      },
      pick: (screenX: number, screenY: number) => {
        const raycaster = new THREE.Raycaster();
        const ndc = new THREE.Vector2(
          (screenX / window.innerWidth) * 2 - 1,
          -(screenY / window.innerHeight) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, this.camera);
        const hits = raycaster.intersectObjects(this.scene.children, true);
        return hits.slice(0, 6).map((h) => {
          let cur: THREE.Object3D | null = h.object;
          const chain: string[] = [];
          for (let i = 0; i < 5 && cur; i++) {
            chain.push(cur.type + (cur.name ? ':' + cur.name : ''));
            cur = cur.parent;
          }
          const mat = h.object as THREE.Mesh;
          const material = (Array.isArray(mat.material) ? mat.material[0] : mat.material) as
            | THREE.Material
            | undefined;
          return {
            dist: Math.round(h.distance * 100) / 100,
            type: h.object.type,
            geom: (h.object as THREE.Mesh).geometry?.type,
            mat: material?.type,
            color: material && 'color' in material ? (material as THREE.MeshBasicMaterial).color?.getHexString() : null,
            chain,
            pos: {
              x: Math.round(h.object.getWorldPosition(new THREE.Vector3()).x * 100) / 100,
              y: Math.round(h.object.getWorldPosition(new THREE.Vector3()).y * 100) / 100,
              z: Math.round(h.object.getWorldPosition(new THREE.Vector3()).z * 100) / 100,
            },
          };
        });
      },
      debugKill: (targetId: string): void => {
        this.net.send({ type: 'debugKill', targetId });
      },
      pause: (): void => this.pauseGame(),
      resume: (): void => this.resumeGame(),
      commitLoop: (): void => {
        this.net.send({ type: 'commitLoop' });
      },
      scan: (): void => this.tryScan(performance.now()),
      settings: this.settings,
      audio: this.audio,
    };
    (window as unknown as { __LOOPHUNT__: typeof api }).__LOOPHUNT__ = api;
  }

}
