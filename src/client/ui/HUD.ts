import { ANCHOR, MAX_HEALTH, STATUS, clamp } from '@shared/constants';
import { WEAPONS, WEAPON_LIST, type WeaponId } from '@shared/config/weapons';
import type { AnchorState, BeaconState, GameMode, MatchResultPlayer, ResultsMessage, SelfState } from '@shared/types';

export interface HudPlayer {
  id: string;
  name: string;
  color: string;
  score: number;
  locks: number;
  kills: number;
  deaths: number;
  assists: number;
  paradoxes: number;
  ping: number;
  status: number;
  health: number;
  respawnIn: number;
  reconIn: number;
}

export interface HudView {
  phase: 'lobby' | 'countdown' | 'warmup' | 'active' | 'ended';
  serverNow: number;
  countdownEndsAt: number;
  warmupEndsAt: number;
  matchEndsAt: number;
  self: SelfState;
  players: HudPlayer[];
  beacons: BeaconState[];
  mode: GameMode;
  anchor: AnchorState | null;
  suddenDeath: boolean;
  myId: string;
  mapName: string;
  roomCode: string;
  ping: number;
  fps: number;
  showFps: boolean;
  crosshairGap: number;
  crosshairVisible: boolean;
  respawnIn: number;
  reconIn: number;
}

export interface HudCallbacks {
  onResume: () => void;
  onLeaveMatch: () => void;
  onSettings: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
  onLock: () => void;
  onUiSound: (kind: 'hover' | 'click') => void;
}

export interface FeedEntry {
  killerName?: string;
  killerColor?: string;
  victimName?: string;
  victimColor?: string;
  weapon?: WeaponId | 'grenade' | 'paradox' | 'backlash';
  headshot?: boolean;
  kind?: 'kill' | 'beacon' | 'paradox' | 'info';
  text?: string;
  color?: string;
}

const TEMPLATE = `
<div class="hud hidden" id="hud-root">
  <div class="hud-vignette"></div>
  <div class="hud-scanlines"></div>
  <div class="damage-vignette" id="damage-vignette"></div>
  <div class="screen-flash" id="screen-flash"></div>
  <div class="damage-dir" id="damage-dir"><span></span></div>

  <div class="hud-top">
    <div class="match-panel">
      <div class="eyebrow">ARENA // <span id="hud-map">NEON FOUNDRY</span></div>
      <div class="timer-line"><span id="hud-timer">5:00</span><span class="phase-tag" id="hud-phase">DEPLOY</span></div>
      <div class="beacon-line"><span class="pulse-dot"></span><span id="hud-beacons">ANCHOR SYNC</span><span id="hud-room"></span></div>
    </div>
    <div class="rank-panel" id="hud-rank"></div>
    <div class="killfeed" id="killfeed"></div>
  </div>

  <div class="minimap-panel hidden" id="minimap-panel">
    <div class="minimap-head"><span>LOCAL MAP</span><b id="minimap-level">GROUND</b></div>
    <canvas id="minimap-canvas"></canvas>
    <div class="minimap-foot"><kbd>M</kbd> TACTICAL · <kbd>PGUP/DN</kbd> FLOOR</div>
  </div>

  <div class="bigmap-overlay hidden" id="bigmap-overlay">
    <div class="bigmap-panel">
      <header>
        <div><div class="eyebrow">TACTICAL OVERLAY</div><h2 id="bigmap-title">FOUNDRY ZERO</h2></div>
        <div class="bigmap-hint"><kbd>M</kbd> CLOSE · <kbd>PGUP/DN</kbd> FLOOR</div>
      </header>
      <canvas id="bigmap-canvas"></canvas>
      <div class="bigmap-legend" aria-label="Tactical map legend">
        <span><i class="lg-self"></i>YOU</span>
        <span><i class="lg-objective"></i>OBJECTIVE</span>
        <span><i class="lg-pad"></i>JUMP PAD</span>
        <span><i class="lg-link"></i>FLOOR LINK</span>
        <span><i class="lg-echo"></i>OWN ECHO</span>
      </div>
      <footer>NO ENEMY TELEMETRY · OWN ECHO + ACTIVE OBJECTIVE</footer>
    </div>
  </div>

  <div class="anchor-panel hidden" id="anchor-panel">
    <div class="anchor-panel-head"><span>ANCHOR SYNC</span><b id="anchor-state">ALIGN</b></div>
    <div class="anchor-progress"><i id="anchor-fill"></i></div>
    <div class="anchor-panel-sub" id="anchor-sub">BODY + ECHO IN ZONE</div>
  </div>

  <div class="crosshair" id="crosshair">
    <span class="ch ch-t"></span><span class="ch ch-r"></span><span class="ch ch-b"></span><span class="ch ch-l"></span><span class="ch-dot"></span>
  </div>
  <div class="hitmarker" id="hitmarker"><span></span><span></span><span></span><span></span></div>

  <div class="center-notice" id="center-notice"><b></b><span></span></div>
  <div class="hud-toasts" id="hud-toasts"></div>

  <div class="recon-banner" id="recon-banner">
    <div class="recon-top"><span class="eyebrow" id="recon-kicker">TEMPORAL RECONSTRUCTION</span><b id="recon-time">10.0s</b></div>
    <div class="recon-label" id="recon-label">RECORDING NEW ECHO</div>
    <div class="progress"><i id="recon-fill"></i></div>
    <small id="recon-note">WEAPON SYSTEMS OFFLINE UNTIL THE ECHO MATERIALISES</small>
  </div>

  <div class="hud-bottom">
    <div class="hud-left">
      <div class="health-panel">
        <div class="hud-label">GHOST INTEGRITY</div>
        <div class="health-line"><span id="hud-health">100</span><span class="health-max">/100</span></div>
        <div class="health-bar"><i id="hud-health-fill"></i></div>
        <div class="status-line" id="hud-status">ECHO LINKED</div>
      </div>
      <div class="abilities">
        <div class="ability" id="ability-scan">
          <div class="ab-key">Q</div>
          <div class="ab-body"><b>LOOP SCAN</b><span id="ab-scan-state">READY</span></div>
          <i class="ab-cooldown" id="scan-cooldown"></i>
        </div>
        <div class="ability" id="ability-grenade">
          <div class="ab-key">G</div>
          <div class="ab-body"><b>ECHO GRENADE</b><span id="ab-grenade-state">×2</span></div>
          <i class="ab-cooldown" id="grenade-cooldown"></i>
        </div>
      </div>
      <div class="loop-panel" id="loop-panel">
        <div class="loop-ring" id="loop-ring" style="--p:0"><div class="loop-ring-inner"><kbd>E</kbd></div></div>
        <div class="loop-info">
          <div class="loop-head"><span id="loop-title">COMMIT LOOP</span><b id="loop-cycle">LOOP 0</b></div>
          <div class="loop-sub" id="loop-sub">RECORDING 10.0s</div>
          <div class="progress slim"><i id="loop-fill"></i></div>
        </div>
      </div>
    </div>
    <div class="hud-right">
      <div class="weapon-panel" id="weapon-panel">
        <div class="weapon-meta"><span class="hud-label" id="hud-weapon-role">ENERGY ASSAULT RIFLE</span><b id="hud-weapon">PHANTOM PULSE</b></div>
        <div class="ammo-line">
          <span id="hud-ammo">30</span><small>/ ∞</small>
          <div class="reload-wrap"><div class="reload-bar"><i id="reload-fill"></i></div><span id="reload-label">RELOAD</span></div>
        </div>
        <div class="charge-bar" id="charge-wrap"><i id="charge-fill"></i><span>CHARGING RAIL</span></div>
        <div class="weapon-slots" id="weapon-slots"></div>
      </div>
    </div>
  </div>

  <div class="hud-fps hidden" id="hud-fps">60 FPS</div>

  <div class="lock-overlay" id="lock-overlay">
    <div class="lock-card">
      <div class="lock-ring"><span></span></div>
      <div class="eyebrow">TEMPORAL LINK READY</div>
      <h2>CLICK TO ENGAGE</h2>
      <p>Mouse captured · <kbd>ESC</kbd> pauses · Your echo repeats whether you are ready or not.</p>
      <button class="btn btn-primary" id="lock-enter">ENTER ARENA</button>
    </div>
  </div>

  <div class="death-overlay hidden" id="death-overlay">
    <div class="death-card">
      <div class="eyebrow">ECHO SIGNAL LOST</div>
      <h2>GHOST DESTROYED</h2>
      <div class="death-killer" id="death-killer">BY UNKNOWN</div>
      <div class="death-count">RECONSTRUCTION IN <b id="death-time">3.0</b></div>
    </div>
  </div>

  <div class="scoreboard hidden" id="scoreboard">
    <div class="scoreboard-panel">
      <header>
        <div><div class="eyebrow">LIVE TELEMETRY</div><h2>SCOREBOARD</h2></div>
        <div class="sb-room" id="scoreboard-room"></div>
      </header>
      <div class="sb-table-wrap"><table class="sb-table"><thead><tr id="scoreboard-head">
        <th>#</th><th>PILOT</th><th>LOCKS</th><th>STATUS</th><th>PING</th>
      </tr></thead><tbody id="scoreboard-body"></tbody></table></div>
      <footer>HOLD <kbd>TAB</kbd> TO VIEW · ANCHOR SYNC</footer>
    </div>
  </div>

  <div class="pause-overlay hidden" id="pause-overlay">
    <div class="pause-panel">
      <div class="modal-kicker">MATCH SUSPENDED</div>
      <h2>PAUSED</h2>
      <p>Your echo continues looping in the arena while you are paused. Re-engage before someone learns your route.</p>
      <div class="pause-buttons">
        <button class="btn btn-primary" id="pause-resume">RESUME</button>
        <button class="btn" id="pause-settings">SETTINGS</button>
        <button class="btn btn-danger" id="pause-leave">LEAVE MATCH</button>
      </div>
      <div class="pause-note" id="pause-note">CLICK RESUME TO RECAPTURE THE MOUSE.</div>
    </div>
  </div>

  <div class="results-overlay hidden" id="results-overlay">
    <div class="results-shell">
      <div class="results-head">
        <div><div class="eyebrow">MATCH COMPLETE // FINAL TELEMETRY</div><h2 id="results-title">TEMPORAL CHAMPION</h2></div>
        <div class="results-winner" id="results-winner"></div>
      </div>
      <div class="results-grid">
        <div class="results-table panel"><div id="results-table"></div></div>
        <aside class="results-side">
          <div class="results-self panel" id="results-self"></div>
          <div class="results-actions">
            <button class="btn btn-primary" id="results-rematch">REMATCH</button>
            <button class="btn" id="results-lobby">RETURN TO LOBBY</button>
            <div class="results-wait" id="results-wait"></div>
          </div>
        </aside>
      </div>
    </div>
  </div>
</div>
`;

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function fmtSec(ms: number): string {
  return `${Math.max(0, ms / 1000).toFixed(1)}s`;
}

export class HUD {
  readonly root: HTMLElement;
  private callbacks: HudCallbacks;
  private lastRankKey = '';
  private lastWeapon: WeaponId | null = null;
  private lastScoreboardBuild = 0;
  private damagePulse = 0;
  private damageHideTimer = 0;
  private centerTimer = 0;
  private lastKillerName = '';
  private lastKillerColor = '#9adfff';
  private lastKillerWeapon = '';
  private resultsVisible = false;
  private scoreboardVisible = false;
  private paused = false;
  private lastHudKey = '';
  private lastTimer = '';
  private lastAmmo = -1;
  private lastBeaconText = '';
  private refCache = new Map<string, HTMLElement>();

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    container.innerHTML = TEMPLATE;
    const inner = container.querySelector<HTMLElement>('#hud-root');
    if (!inner) throw new Error('HUD template missing root');
    this.root = inner;
    this.buildWeaponSlots();
    this.bind();
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    const cached = this.refCache.get(sel);
    if (cached && cached.isConnected) return cached as T;
    const el = this.root.querySelector<T>(sel);
    if (!el) throw new Error(`missing HUD element ${sel}`);
    this.refCache.set(sel, el);
    return el;
  }

  private sound(kind: 'hover' | 'click'): void {
    this.callbacks.onUiSound(kind);
  }

  private bind(): void {
    this.root.addEventListener('mouseover', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.sound('hover');
    });
    this.root.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.sound('click');
    });
    this.q('#pause-resume').addEventListener('click', () => this.callbacks.onResume());
    this.q('#pause-settings').addEventListener('click', () => this.callbacks.onSettings());
    this.q('#pause-leave').addEventListener('click', () => this.callbacks.onLeaveMatch());
    this.q('#results-rematch').addEventListener('click', () => this.callbacks.onRematch());
    this.q('#results-lobby').addEventListener('click', () => this.callbacks.onBackToLobby());
    this.q('#lock-overlay').addEventListener('click', () => this.callbacks.onLock());
    this.q('#lock-enter').addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onLock();
    });
  }

  private buildWeaponSlots(): void {
    const wrap = this.q('#weapon-slots');
    for (const w of WEAPON_LIST) {
      const slot = document.createElement('div');
      slot.className = 'wslot';
      slot.dataset.weapon = w.id;
      slot.style.setProperty('--accent', w.css);
      slot.innerHTML = `<span class="wslot-num">${w.slot}</span><span class="wslot-icon">${w.icon}</span><span class="wslot-name">${w.shortName}</span>`;
      wrap.appendChild(slot);
    }
  }

  show(): void {
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  resetForMatch(): void {
    this.q('#killfeed').innerHTML = '';
    this.q('#hud-toasts').innerHTML = '';
    this.q('#center-notice').classList.remove('show');
    this.q('#results-overlay').classList.add('hidden');
    this.q('#pause-overlay').classList.add('hidden');
    this.q('#scoreboard').classList.add('hidden');
    this.q('#death-overlay').classList.add('hidden');
    this.q('#anchor-panel').classList.add('hidden');
    this.q('#lock-overlay').classList.remove('hidden');
    this.root.classList.remove('is-paused', 'is-dead');
    this.resultsVisible = false;
    this.scoreboardVisible = false;
    this.paused = false;
    this.lastRankKey = '';
    this.lastWeapon = null;
    this.lastHudKey = '';
    this.lastTimer = '';
    this.lastAmmo = -1;
    this.lastBeaconText = '';
    this.lastKillerName = '';
    this.damagePulse = 0;
  }

  setMap(name: string, roomCode: string): void {
    this.q('#hud-map').textContent = name;
    this.q('#hud-room').textContent = roomCode ? `ROOM ${roomCode}` : '';
  }

  // ------------------------------------------------------------------ update

  update(v: HudView): void {
    const self = v.self;
    const phase = v.phase;
    const dead = self.status === STATUS.DEAD;
    const recon = self.status === STATUS.RECON && phase === 'active';
    this.root.classList.toggle('is-dead', dead);
    this.root.classList.toggle('is-recon', recon);
    if (dead) this.q('#center-notice').classList.remove('show');

    // timer
    let timerText = '5:00';
    let phaseText = 'LIVE';
    if (phase === 'countdown') {
      timerText = fmtClock(v.countdownEndsAt - v.serverNow);
      phaseText = 'DEPLOYING';
    } else if (phase === 'warmup') {
      timerText = fmtClock(v.warmupEndsAt - v.serverNow);
      phaseText = 'INITIAL SYNC';
    } else if (phase === 'active') {
      timerText = fmtClock(v.matchEndsAt - v.serverNow);
      phaseText = v.suddenDeath ? 'SUDDEN DEATH' : 'LIVE';
    } else if (phase === 'ended') {
      timerText = '0:00';
      phaseText = 'COMPLETE';
    }
    if (timerText !== this.lastTimer) {
      this.q('#hud-timer').textContent = timerText;
      this.lastTimer = timerText;
    }
    const phaseEl = this.q('#hud-phase');
    if (phaseEl.textContent !== phaseText) phaseEl.textContent = phaseText;
    phaseEl.dataset.phase = phase;

    // objective / beacons
    const anchorPanel = this.q('#anchor-panel');
    if (v.mode === 'anchor') {
      const anchor = v.anchor;
      anchorPanel.classList.toggle('hidden', !anchor);
      if (anchor) {
        const rotateIn = Math.max(0, Math.ceil((anchor.rotateAt - v.serverNow) / 1000));
        const line = v.suddenDeath
          ? 'SUDDEN DEATH · NEXT ANCHOR WINS'
          : anchor.contested
            ? 'ANCHOR CONTESTED · SYNC PAUSED'
            : `ANCHOR ACTIVE · SHIFTS IN ${rotateIn}s`;
        if (line !== this.lastBeaconText) {
          this.q('#hud-beacons').textContent = line;
          this.lastBeaconText = line;
        }
        const prog = clamp(self.anchorProgressMs / ANCHOR.captureMs, 0, 1);
        this.q('#anchor-fill').style.width = `${prog * 100}%`;
        const status = v.suddenDeath
          ? 'SUDDEN DEATH'
          : self.anchorContested
            ? 'CONTESTED'
            : self.anchorProgressMs > 0
              ? 'SYNCING'
              : 'ALIGN';
        this.q('#anchor-state').textContent = status;
        this.q('#anchor-sub').textContent = self.anchorContested
          ? `OPPONENT IN ZONE · ${self.anchorLocks}/${ANCHOR.targetLocks} LOCKS`
          : `${self.anchorProgressMs > 0 ? 'BODY + ECHO ALIGNED' : 'BODY + ECHO REQUIRED'} · ${self.anchorLocks}/${ANCHOR.targetLocks} LOCKS`;
      }
    } else {
      anchorPanel.classList.add('hidden');
      const activeBeacons = v.beacons.filter((b) => b.active).length;
      const rotateIn = v.beacons[0]?.rotateAt ? Math.max(0, Math.ceil((v.beacons[0].rotateAt - v.serverNow) / 1000)) : 0;
      const beaconText = `${activeBeacons} BEACON${activeBeacons === 1 ? '' : 'S'} ACTIVE · ROTATE ${rotateIn}s`;
      if (beaconText !== this.lastBeaconText) {
        this.q('#hud-beacons').textContent = beaconText;
        this.lastBeaconText = beaconText;
      }
    }

    // ranking
    this.updateRanking(v);

    // health
    const health = clamp(Math.round(self.health), 0, MAX_HEALTH);
    this.q('#hud-health').textContent = String(health);
    this.q('#hud-health-fill').style.width = `${(health / MAX_HEALTH) * 100}%`;
    this.q('.health-panel').classList.toggle('low', health <= 30);
    const healthFrac = health / MAX_HEALTH;

    // status line
    let status = 'ECHO LINKED';
    if (dead) status = 'GHOST DESTROYED';
    else if (recon) status = 'RECONSTRUCTING ECHO';
    else if (phase === 'warmup') status = 'RECORDING INITIAL ECHO';
    else if (phase === 'countdown') status = 'SYNCHRONISING';
    else if (phase === 'ended') status = 'MATCH COMPLETE';
    else if (self.loopCycle >= 0) status = `ECHO ACTIVE · LOOP CYCLE ${self.loopCycle + 1}`;
    const statusEl = this.q('#hud-status');
    if (statusEl.textContent !== status) statusEl.textContent = status;

    // abilities
    const scanReady = self.scanReadyInMs <= 0;
    this.q('#ab-scan-state').textContent = scanReady ? 'READY' : `${Math.ceil(self.scanReadyInMs / 1000)}s`;
    this.q('#ability-scan').classList.toggle('ready', scanReady);
    this.q('#scan-cooldown').style.height = `${clamp(self.scanReadyInMs / 14000, 0, 1) * 100}%`;
    this.q('#ab-grenade-state').textContent =
      self.grenades > 0
        ? `×${self.grenades}${self.grenades < 2 && self.grenadeRechargeMs > 0 ? ` · ${(self.grenadeRechargeMs / 1000).toFixed(0)}s` : ''}`
        : `REARMING ${(self.grenadeRechargeMs / 1000).toFixed(0)}s`;
    this.q('#ability-grenade').classList.toggle('ready', self.grenades > 0);
    this.q('#grenade-cooldown').style.height = `${clamp(self.grenadeRechargeMs / 13000, 0, 1) * 100}%`;

    // loop panel
    this.updateLoop(self, phase, v.reconIn);

    // weapon
    this.updateWeapon(self, dead || recon);

    // recon banner
    const showRecon = recon || phase === 'warmup';
    const reconEl = this.q('#recon-banner');
    reconEl.classList.toggle('show', showRecon && !dead);
    if (showRecon && !dead) {
      if (phase === 'warmup') {
        const total = 10000;
        const remaining = Math.max(0, v.warmupEndsAt - v.serverNow);
        this.q('#recon-kicker').textContent = 'INITIAL TEMPORAL SYNC';
        this.q('#recon-label').textContent = 'RECORDING INITIAL ECHO';
        this.q('#recon-note').textContent = 'MOVE TO CREATE YOUR FIRST 10-SECOND LOOP';
        this.q('#recon-time').textContent = fmtSec(remaining);
        this.q('#recon-fill').style.width = `${clamp(1 - remaining / total, 0, 1) * 100}%`;
      } else {
        const total = 10000;
        const remaining = Math.max(0, v.reconIn);
        this.q('#recon-kicker').textContent = 'TEMPORAL RECONSTRUCTION';
        this.q('#recon-label').textContent = 'RECORDING NEW ECHO';
        this.q('#recon-note').textContent = 'WEAPON SYSTEMS OFFLINE UNTIL THE ECHO MATERIALISES';
        this.q('#recon-time').textContent = fmtSec(remaining);
        this.q('#recon-fill').style.width = `${clamp(1 - remaining / total, 0, 1) * 100}%`;
      }
    }

    // death
    const deathEl = this.q('#death-overlay');
    deathEl.classList.toggle('hidden', !dead);
    if (dead) {
      this.q('#death-time').textContent = `${Math.max(0, v.respawnIn / 1000).toFixed(1)}`;
      const killerEl = this.q('#death-killer');
      if (this.lastKillerName) {
        killerEl.textContent = `ECHO SHATTERED BY ${this.lastKillerName.toUpperCase()}${this.lastKillerWeapon ? ` // ${this.lastKillerWeapon.toUpperCase()}` : ''}`;
        killerEl.style.color = this.lastKillerColor;
      } else {
        killerEl.textContent = 'ECHO SIGNAL TERMINATED';
        killerEl.style.color = '';
      }
    }

    // damage vignette
    this.damagePulse = Math.max(0, this.damagePulse - 0.012);
    const lowHealth = clamp(1 - healthFrac, 0, 1) * 0.35;
    this.q('#damage-vignette').style.opacity = String(clamp(lowHealth + this.damagePulse, 0, 0.9));

    // crosshair
    const crosshair = this.q('#crosshair');
    const hideCross = !v.crosshairVisible || dead;
    crosshair.classList.toggle('hidden', hideCross);
    crosshair.style.setProperty('--gap', `${clamp(v.crosshairGap, 2, 40)}px`);

    // fps
    const fpsEl = this.q('#hud-fps');
    fpsEl.classList.toggle('hidden', !v.showFps);
    if (v.showFps) fpsEl.textContent = `${Math.round(v.fps)} FPS`;

    // scoreboard live refresh
    if (this.scoreboardVisible) {
      const now = performance.now();
      if (now - this.lastScoreboardBuild > 220) {
        this.lastScoreboardBuild = now;
        this.buildScoreboard(v);
      }
    }

    // pause note ping
    if (this.paused) {
      this.q('#pause-note').textContent = `GRID PING ${Math.round(v.ping)} ms · YOUR ECHO IS STILL ACTIVE`;
    }
  }

  private updateRanking(v: HudView): void {
    const sorted = [...v.players].sort((a, b) =>
      v.mode === 'anchor' ? b.locks - a.locks || a.name.localeCompare(b.name) : b.score - a.score || b.kills - a.kills,
    );
    const top = sorted.slice(0, 3);
    const key = top.map((p) => `${p.id}:${v.mode === 'anchor' ? p.locks : p.score}`).join('|') + `|${v.myId}|${v.mode}`;
    if (key === this.lastRankKey) return;
    this.lastRankKey = key;
    const wrap = this.q('#hud-rank');
    wrap.innerHTML = '';
    for (const [i, p] of top.entries()) {
      const row = document.createElement('div');
      row.className = `rank-row ${p.id === v.myId ? 'self' : ''}`;
      row.style.setProperty('--pcolor', p.color);
      const rank = document.createElement('span');
      rank.className = 'rank-num';
      rank.textContent = `0${i + 1}`;
      const dot = document.createElement('i');
      dot.className = 'rank-dot';
      const name = document.createElement('b');
      name.className = 'rank-name';
      name.textContent = p.name;
      const score = document.createElement('span');
      score.className = 'rank-score';
      score.textContent = v.mode === 'anchor' ? `${p.locks} LOCK` : String(p.score);
      row.append(rank, dot, name, score);
      wrap.appendChild(row);
    }
  }

  private updateLoop(self: SelfState, phase: HudView['phase'], reconIn: number): void {
    const ring = this.q('#loop-ring');
    const title = this.q('#loop-title');
    const sub = this.q('#loop-sub');
    const cycle = this.q('#loop-cycle');
    const fill = this.q('#loop-fill');
    const recordFrac = clamp(self.recordMs / 10000, 0, 1);
    let p = recordFrac;
    let titleText = 'COMMIT LOOP';
    let subText = `RECORDING ${(self.recordMs / 1000).toFixed(1)}s`;
    let canCommit = false;
    const panel = this.q('#loop-panel');
    panel.classList.toggle('ready', false);
    panel.classList.toggle('offline', false);
    cycle.textContent = self.loopCycle >= 0 && self.status === STATUS.ACTIVE ? `LOOP ${self.loopCycle + 1}` : 'NO ECHO';

    if (self.status === STATUS.DEAD) {
      titleText = 'SIGNAL LOST';
      subText = 'ECHO WILL REBUILD ON RESPAWN';
      p = 0;
      panel.classList.add('offline');
    } else if (phase === 'countdown') {
      titleText = 'TEMPORAL SYNC';
      subText = 'STAND BY FOR INITIAL RECORDING';
      p = 0;
      panel.classList.add('offline');
    } else if (phase === 'warmup' || (self.status === STATUS.RECON && phase === 'active')) {
      titleText = phase === 'warmup' ? 'INITIAL RECORDING' : 'RECONSTRUCTING';
      subText =
        self.status === STATUS.RECON
          ? `ECHO MATERIALISES IN ${Math.max(0, reconIn / 1000).toFixed(1)}s`
          : 'PRESS E AFTER SYNC TO REWRITE';
      p = self.status === STATUS.RECON ? clamp(1 - reconIn / 10000, 0, 1) : recordFrac;
      panel.classList.add('offline');
    } else if (self.canCommit) {
      titleText = 'COMMIT LOOP';
      subText = 'PRESS E · WRITE A NEW 10s ECHO';
      p = 1;
      canCommit = true;
      panel.classList.add('ready');
    } else if (self.commitReadyInMs > 0) {
      titleText = 'LINK STABILISING';
      subText = `LOOP COMMIT IN ${(self.commitReadyInMs / 1000).toFixed(1)}s`;
      p = recordFrac;
    } else {
      titleText = 'ECHO ACTIVE';
      subText = self.status === STATUS.ACTIVE ? 'E TO REWRITE · RECORDING CONTINUES' : 'RECORDING';
    }
    if (title.textContent !== titleText) title.textContent = titleText;
    if (sub.textContent !== subText) sub.textContent = subText;
    fill.style.width = `${recordFrac * 100}%`;
    ring.style.setProperty('--p', String(canCommit ? 1 : p));
    ring.classList.toggle('ready', canCommit);
  }

  private updateWeapon(self: SelfState, offline: boolean): void {
    const cfg = WEAPONS[self.weapon] ?? WEAPONS.pulse;
    if (this.lastWeapon !== cfg.id) {
      this.lastWeapon = cfg.id;
      this.q('#hud-weapon').textContent = cfg.name;
      this.q('#hud-weapon-role').textContent = cfg.role;
      const panel = this.q('#weapon-panel');
      panel.style.setProperty('--accent', cfg.css);
      this.root.querySelectorAll<HTMLElement>('.wslot').forEach((el) => {
        el.classList.toggle('active', el.dataset.weapon === cfg.id);
      });
    }
    this.q('#weapon-panel').classList.toggle('offline', offline);
    const ammo = Math.max(0, self.ammoInMag);
    if (ammo !== this.lastAmmo) {
      this.q('#hud-ammo').textContent = String(ammo);
      this.lastAmmo = ammo;
    }
    this.q('#hud-ammo').classList.toggle('low', ammo <= Math.max(1, Math.ceil(cfg.magSize * 0.2)));
    const reloading = self.reloading && self.reloadRemainMs > 0;
    this.q('#reload-fill').style.width = reloading ? `${clamp(1 - self.reloadRemainMs / cfg.reloadMs, 0, 1) * 100}%` : '0%';
    this.q('#reload-label').textContent = reloading
      ? `RELOADING ${(self.reloadRemainMs / 1000).toFixed(1)}s`
      : ammo === 0
        ? 'PRESS R'
        : 'MAGAZINE';
    const chargeWrap = this.q('#charge-wrap');
    const charging = self.charging && self.chargeMs < cfg.chargeMs + 100;
    chargeWrap.classList.toggle('show', cfg.chargeMs > 0 && (self.charging || self.chargeMs > 0));
    if (cfg.chargeMs > 0) {
      this.q('#charge-fill').style.width = `${clamp(self.chargeMs / cfg.chargeMs, 0, 1) * 100}%`;
      chargeWrap.classList.toggle('full', self.chargeMs >= cfg.chargeMs);
      if (!charging && self.chargeMs === 0) chargeWrap.classList.remove('show');
    }
  }

  // -------------------------------------------------------------- feedback

  hitmarker(headshot: boolean, killed: boolean): void {
    const el = this.q('#hitmarker');
    el.classList.remove('show', 'headshot', 'kill');
    void el.offsetWidth;
    el.classList.add('show');
    if (headshot) el.classList.add('headshot');
    if (killed) el.classList.add('kill');
    window.setTimeout(() => el.classList.remove('show', 'headshot', 'kill'), 220);
  }

  showDamage(dirX: number, dirZ: number, yaw: number, amount: number): void {
    this.damagePulse = Math.min(0.9, this.damagePulse + clamp(amount / 80, 0.15, 0.7));
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const rightDot = dirX * rightX + dirZ * rightZ;
    const forwardDot = dirX * forwardX + dirZ * forwardZ;
    const angle = (Math.atan2(rightDot, forwardDot) * 180) / Math.PI;
    const el = this.q('#damage-dir');
    el.style.transform = `rotate(${angle}deg) translateY(-84px)`;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    if (this.damageHideTimer) clearTimeout(this.damageHideTimer);
    this.damageHideTimer = window.setTimeout(() => el.classList.remove('show'), 1100);
  }

  flashScreen(color: string, strength = 0.5): void {
    const el = this.q('#screen-flash');
    el.style.setProperty('--flash-color', color);
    el.style.setProperty('--flash-alpha', String(clamp(strength, 0.05, 0.85)));
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  notify(text: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
    const wrap = this.q('#hud-toasts');
    const el = document.createElement('div');
    el.className = `hud-toast tone-${tone}`;
    el.textContent = text;
    wrap.appendChild(el);
    while (wrap.children.length > 4) wrap.removeChild(wrap.firstChild!);
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 400);
    }, 3000);
  }

  centerNotice(title: string, sub = '', durationMs = 2200): void {
    const el = this.q('#center-notice');
    (el.querySelector('b') as HTMLElement).textContent = title;
    (el.querySelector('span') as HTMLElement).textContent = sub;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    if (this.centerTimer) clearTimeout(this.centerTimer);
    this.centerTimer = window.setTimeout(() => el.classList.remove('show'), durationMs);
  }

  addFeed(entry: FeedEntry): void {
    const wrap = this.q('#killfeed');
    const el = document.createElement('div');
    el.className = 'feed-entry';
    if (entry.kind === 'beacon') {
      el.classList.add('beacon');
      el.innerHTML = `<span class="feed-beacon">◈</span><span class="feed-text"></span>`;
      (el.querySelector('.feed-text') as HTMLElement).textContent = entry.text ?? 'ANCHOR SYNCHRONISED';
      el.style.setProperty('--pcolor', entry.color ?? '#37f0ff');
    } else if (entry.kind === 'info') {
      el.classList.add('info');
      el.textContent = entry.text ?? '';
    } else {
      const w = entry.weapon && entry.weapon !== 'backlash' ? WEAPONS[entry.weapon as WeaponId] : null;
      const glyph =
        entry.weapon === 'paradox' ? '⧗' : entry.weapon === 'grenade' ? '◉' : entry.weapon === 'backlash' ? '⤫' : (w?.icon ?? '•');
      el.innerHTML = `<span class="feed-killer"></span><span class="feed-weapon"></span><span class="feed-victim"></span>${entry.headshot ? '<span class="feed-hs">HEAD</span>' : ''}`;
      if (entry.weapon === 'paradox') el.classList.add('paradox');
      if (entry.weapon === 'backlash') el.classList.add('backlash');
      const killer = el.querySelector('.feed-killer') as HTMLElement;
      killer.textContent = entry.killerName ?? '?';
      killer.style.color = entry.killerColor ?? '#dff4ff';
      const weapon = el.querySelector('.feed-weapon') as HTMLElement;
      weapon.textContent = glyph;
      weapon.style.color =
        entry.weapon === 'paradox' ? '#ff5bd5' : entry.weapon === 'backlash' ? '#ff9b45' : (w?.css ?? '#9adfff');
      const victim = el.querySelector('.feed-victim') as HTMLElement;
      victim.textContent = entry.victimName ?? '?';
      victim.style.color = entry.victimColor ?? '#dff4ff';
    }
    wrap.appendChild(el);
    while (wrap.children.length > 6) wrap.removeChild(wrap.firstChild!);
    window.setTimeout(() => {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 500);
    }, 5200);
  }

  setKiller(name: string, color: string, weapon: string): void {
    this.lastKillerName = name;
    this.lastKillerColor = color;
    this.lastKillerWeapon = weapon;
  }

  // ------------------------------------------------------------- overlays

  showLockOverlay(show: boolean, message?: string): void {
    const el = this.q('#lock-overlay');
    el.classList.toggle('hidden', !show);
    if (message) {
      const h = el.querySelector('h2');
      if (h) h.textContent = message;
    }
  }

  get lockVisible(): boolean {
    return !this.q('#lock-overlay').classList.contains('hidden');
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.q('#pause-overlay').classList.toggle('hidden', !paused);
    this.root.classList.toggle('is-paused', paused);
    if (!paused) this.q('#lock-overlay').classList.add('hidden');
  }

  showScoreboard(show: boolean, view?: HudView): void {
    this.scoreboardVisible = show;
    this.q('#scoreboard').classList.toggle('hidden', !show);
    if (show && view) {
      this.buildScoreboard(view);
      this.lastScoreboardBuild = performance.now();
    }
  }

  private buildScoreboard(v: HudView): void {
    const anchor = v.mode === 'anchor';
    const sorted = [...v.players].sort((a, b) =>
      anchor ? b.locks - a.locks || a.name.localeCompare(b.name) : b.score - a.score || b.kills - a.kills,
    );
    const head = this.q('#scoreboard-head');
    head.innerHTML = anchor
      ? '<th>#</th><th>PILOT</th><th>LOCKS</th><th>STATUS</th><th>PING</th>'
      : '<th>#</th><th>PILOT</th><th>SCORE</th><th>K</th><th>D</th><th>A</th><th>⧗</th><th>PING</th><th>STATUS</th>';
    const body = this.q('#scoreboard-body');
    body.innerHTML = '';
    sorted.forEach((p, i) => {
      const tr = document.createElement('tr');
      if (p.id === v.myId) tr.classList.add('self');
      const status =
        p.status === STATUS.DEAD
          ? `RECON IN ${(p.respawnIn / 1000).toFixed(1)}s`
          : p.status === STATUS.RECON
            ? `RECONSTRUCTING ${(p.reconIn / 1000).toFixed(1)}s`
            : 'ECHO ACTIVE';
      if (anchor) {
        tr.innerHTML = `<td>${i + 1}</td><td class="sb-pilot"><i style="background:${p.color};box-shadow:0 0 8px ${p.color}"></i><span class="sb-name"></span></td><td class="sb-score">${p.locks}</td><td class="sb-status ${p.status === STATUS.DEAD ? 'dead' : p.status === STATUS.RECON ? 'recon' : ''}">${status}</td><td class="sb-ping">${Math.round(p.ping)}</td>`;
      } else {
        tr.innerHTML = `<td>${i + 1}</td><td class="sb-pilot"><i style="background:${p.color};box-shadow:0 0 8px ${p.color}"></i><span class="sb-name"></span></td><td class="sb-score">${p.score}</td><td>${p.kills}</td><td>${p.deaths}</td><td>${p.assists}</td><td>${p.paradoxes}</td><td class="sb-ping">${Math.round(p.ping)}</td><td class="sb-status ${p.status === STATUS.DEAD ? 'dead' : p.status === STATUS.RECON ? 'recon' : ''}">${status}</td>`;
      }
      (tr.querySelector('.sb-name') as HTMLElement).textContent = p.name;
      body.appendChild(tr);
    });
    this.q('#scoreboard-room').textContent = v.roomCode ? `ROOM ${v.roomCode}` : '';
    this.q('#scoreboard footer').innerHTML = anchor
      ? `HOLD <kbd>TAB</kbd> TO VIEW · ANCHOR SYNC · FIRST TO ${ANCHOR.targetLocks}`
      : 'HOLD <kbd>TAB</kbd> TO VIEW · CLASSIC DEATHMATCH';
  }

  // --------------------------------------------------------------- results

  showResults(results: ResultsMessage, myId: string, isHost: boolean, roomCode: string): void {
    this.resultsVisible = true;
    this.q('#lock-overlay').classList.add('hidden');
    this.q('#pause-overlay').classList.add('hidden');
    this.paused = false;
    this.q('#scoreboard').classList.add('hidden');
    this.scoreboardVisible = false;
    this.q('#anchor-panel').classList.add('hidden');
    const overlay = this.q('#results-overlay');
    overlay.classList.remove('hidden');
    this.root.classList.add('is-results');
    this.root.classList.remove('is-dead');

    const anchor = results.mode === 'anchor';
    const winner = results.players.find((p) => p.id === results.winnerId) ?? null;
    const titleEl = this.q('#results-title');
    const winnerEl = this.q('#results-winner');
    if (anchor) {
      titleEl.textContent =
        winner && winner.id === myId ? 'YOU STABILISED THE TIMELINE' : winner ? 'TIMELINE STABILISED' : 'TIMELINE UNRESOLVED';
    } else {
      titleEl.textContent = winner && winner.id === myId ? 'YOU ARE THE TEMPORAL CHAMPION' : 'TEMPORAL CHAMPION';
    }
    winnerEl.innerHTML = '';
    if (winner) {
      winnerEl.style.setProperty('--pcolor', winner.color);
      const name = document.createElement('b');
      name.textContent = winner.name;
      name.style.color = winner.color;
      const score = document.createElement('span');
      score.textContent = anchor ? `${winner.locks} ANCHOR${winner.locks === 1 ? '' : 'S'}` : `${winner.score} PTS`;
      winnerEl.append(name, score);
    } else {
      winnerEl.innerHTML = '<span>NO STABLE TIMELINE</span>';
    }

    const table = this.q('#results-table');
    table.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'res-row res-head';
    header.innerHTML = anchor
      ? '<span>#</span><span>PILOT</span><span>LOCKS</span><span>K / D</span><span>DMG</span><span>BEST</span>'
      : '<span>#</span><span>PILOT</span><span>SCORE</span><span>K / D / A</span><span>⧗</span><span>BEST</span>';
    table.appendChild(header);
    results.players.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = `res-row ${p.id === myId ? 'self' : ''} ${p.id === results.winnerId ? 'winner' : ''}`;
      row.style.setProperty('--pcolor', p.color);
      const best = p.bestWeapon ? (p.bestWeapon === 'grenade' ? 'ECHO' : WEAPONS[p.bestWeapon].shortName) : '—';
      row.innerHTML = anchor
        ? `<span class="res-rank">${i + 1}</span><span class="res-pilot"><i style="background:${p.color}"></i><em></em></span><span class="res-score">${p.locks}</span><span class="res-kda">${p.kills} / ${p.deaths}</span><span class="res-paradox">${p.damageDealt}</span><span class="res-weapon">${best}</span>`
        : `<span class="res-rank">${i + 1}</span><span class="res-pilot"><i style="background:${p.color}"></i><em></em></span><span class="res-score">${p.score}</span><span class="res-kda">${p.kills} / ${p.deaths} / ${p.assists}</span><span class="res-paradox">${p.paradoxes}</span><span class="res-weapon">${best}</span>`;
      (row.querySelector('.res-pilot em') as HTMLElement).textContent = p.name;
      table.appendChild(row);
    });

    const selfPlayer = results.players.find((p) => p.id === myId);
    const selfBox = this.q('#results-self');
    selfBox.innerHTML = '';
    if (selfPlayer) {
      selfBox.style.setProperty('--pcolor', selfPlayer.color);
      const kicker = document.createElement('div');
      kicker.className = 'eyebrow';
      kicker.textContent = 'YOUR TELEMETRY';
      const name = document.createElement('h3');
      name.textContent = selfPlayer.name;
      name.style.color = selfPlayer.color;
      const grid = document.createElement('div');
      grid.className = 'result-stats';
      const stats: [string, string | number][] = anchor
        ? [
            ['LOCKS', selfPlayer.locks],
            ['KILLS', selfPlayer.kills],
            ['DEATHS', selfPlayer.deaths],
            ['ASSISTS', selfPlayer.assists],
            ['PARADOXES', selfPlayer.paradoxes],
            ['DAMAGE', selfPlayer.damageDealt],
            ['BEST WEAPON', selfPlayer.bestWeapon ? (selfPlayer.bestWeapon === 'grenade' ? 'ECHO GRENADE' : WEAPONS[selfPlayer.bestWeapon].shortName) : '—'],
          ]
        : [
            ['SCORE', selfPlayer.score],
            ['KILLS', selfPlayer.kills],
            ['DEATHS', selfPlayer.deaths],
            ['ASSISTS', selfPlayer.assists],
            ['PARADOXES', selfPlayer.paradoxes],
            ['BEACONS', selfPlayer.beaconScores],
            ['DAMAGE', selfPlayer.damageDealt],
            ['BEST WEAPON', selfPlayer.bestWeapon ? (selfPlayer.bestWeapon === 'grenade' ? 'ECHO GRENADE' : WEAPONS[selfPlayer.bestWeapon].shortName) : '—'],
          ];
      grid.innerHTML = stats
        .map(([k, val]) => `<div><span>${k}</span><b>${val}</b></div>`)
        .join('');
      selfBox.append(kicker, name, grid);
    }

    const rematchBtn = this.q<HTMLButtonElement>('#results-rematch');
    rematchBtn.classList.toggle('hidden', !isHost);
    this.q('#results-wait').textContent = isHost
      ? 'START A REMATCH OR RETURN EVERYONE TO THE LOBBY'
      : `HOST CONTROLS THE REMATCH${roomCode ? ` · ROOM ${roomCode}` : ''}`;
    this.q('#results-lobby').classList.remove('hidden');
  }

  hideResults(): void {
    this.resultsVisible = false;
    this.q('#results-overlay').classList.add('hidden');
    this.root.classList.remove('is-results');
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get hasResults(): boolean {
    return this.resultsVisible;
  }

  get hasScoreboard(): boolean {
    return this.scoreboardVisible;
  }

  get lockOverlayVisible(): boolean {
    return this.lockVisible;
  }

  setPauseNote(text: string): void {
    this.q('#pause-note').textContent = text;
  }

  findPlayer(players: HudPlayer[], id: string): HudPlayer | undefined {
    return players.find((p) => p.id === id);
  }
}
