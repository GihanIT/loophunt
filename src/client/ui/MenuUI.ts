import { PLAYER_COLORS } from '@shared/constants';
import { WEAPONS, WEAPON_LIST, type WeaponId } from '@shared/config/weapons';
import { MAP_LIST } from '@shared/maps';
import type { GameMode, LobbyPlayer, MapId, RoomMessage } from '@shared/types';
import type { GameSettings, SettingsStore } from '../core/Settings';

export interface MenuCallbacks {
  onQuickPlay: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onSetMap: (mapId: MapId) => void;
  onSetMode: (mode: GameMode) => void;
  onProfileChange: () => void;
  onSettingsChange: () => void;
  onUiSound: (kind: 'hover' | 'click') => void;
}

const MAP_ART: Record<string, string> = {
  'neon-foundry': 'art-foundry',
  'orbital-rift': 'art-orbital',
  'cryo-vault': 'art-cryo',
  'neon-bazaar': 'art-bazaar',
  'hades-deep': 'art-hades',
  'xeno-archive': 'art-xeno',
  'iron-requiem': 'art-iron',
};

const MAP_RANGE_TAG: Record<string, string> = {
  'neon-foundry': 'MIXED RANGE',
  'orbital-rift': 'LONG SIGHTLINES',
  'cryo-vault': 'CLOSE QUARTERS',
  'neon-bazaar': 'VERTICAL MARKET',
  'hades-deep': 'VERTICAL AMBUSH',
  'xeno-archive': 'TIGHT CANYONS',
  'iron-requiem': 'LONG DECKS',
};

function topbar(): string {
  return `<header class="topbar">
    <div class="brand-small"><span>LOOP</span><em>HUNT</em><i>TEMPORAL ARENA</i></div>
    <div class="topbar-right">
      <div class="net-status"><i class="net-dot"></i><span class="net-label">OFFLINE</span></div>
      <div class="profile-chip"><span class="profile-swatch"></span><span class="profile-name">PILOT</span></div>
    </div>
  </header>`;
}

function weaponStatBars(id: WeaponId): string {
  const w = WEAPONS[id];
  const dmg = Math.round((w.damage * (w.pellets || 1)) / 1.5);
  const rate = Math.round(1000 / w.fireIntervalMs);
  const control = Math.round(100 - w.kickPitch * 22 - w.maxBloomDeg * 4);
  const bars: [string, number][] = [
    ['DMG', Math.min(100, dmg)],
    ['RATE', Math.min(100, rate * 7)],
    ['RANGE', Math.min(100, w.range / 2.2)],
    ['CTRL', Math.max(15, Math.min(100, control))],
  ];
  return bars
    .map(
      ([label, v]) =>
        `<div class="wstat"><span>${label}</span><div class="wbar"><i style="width:${Math.round(v)}%"></i></div></div>`,
    )
    .join('');
}

const TEMPLATE = `
<div class="menu-layer-inner">
  <section id="screen-menu" class="screen menu-screen">
    ${topbar()}
    <div class="menu-layout">
      <div class="menu-main">
        <div class="eyebrow"><span class="eyebrow-line"></span>PROTOCOL 07 // TEMPORAL COMBAT</div>
        <h1 class="logo" data-text="LOOP HUNT"><span class="logo-loop">LOOP</span><span class="logo-hunt">HUNT</span></h1>
        <p class="tagline">Your present self is untouchable.<br/><strong>Your repeating past is the only thing anyone can kill.</strong></p>
        <div class="menu-actions">
          <button id="btn-play" class="btn btn-primary">
            <span class="btn-glyph">▷</span>
            <span class="btn-copy"><span class="btn-label">PLAY</span><small>QUICK MATCH // PUBLIC LOBBY</small></span>
            <span class="btn-arrow">→</span>
          </button>
          <div class="action-row">
            <button id="btn-create" class="btn btn-secondary"><span class="btn-copy"><span class="btn-label">CREATE ROOM</span><small>PRIVATE LOBBY</small></span></button>
            <button id="btn-join" class="btn btn-secondary"><span class="btn-copy"><span class="btn-label">JOIN ROOM</span><small>ENTER CODE</small></span></button>
          </div>
          <nav class="menu-nav">
            <button data-nav="loadout">LOADOUT</button>
            <button data-nav="maps">ARENAS</button>
            <button data-nav="howto">HOW TO PLAY</button>
            <button data-nav="settings">SETTINGS</button>
          </nav>
        </div>
        <div id="invite-banner" class="invite-banner hidden"></div>
      </div>
      <aside class="menu-side">
        <div class="side-panel">
          <div class="panel-eyebrow">TEMPORAL CORE</div>
          <div class="core-status"><span class="pulse-dot"></span><span id="core-state">STANDBY</span></div>
          <div class="core-lines">
            <div><span>LOOP BUFFER</span><b>10.0s</b></div>
            <div><span>ACTIVE ECHOES</span><b>1 / PILOT</b></div>
            <div><span>GRID UPLINK</span><b id="core-ping">—</b></div>
          </div>
        </div>
        <div class="side-quote"><span>“</span>EVERY GHOST REMEMBERS<br/>WHERE YOU WERE AFRAID TO GO.</div>
        <div class="controls-hint">
          <div><kbd>WASD</kbd><span>MOVE</span></div>
          <div><kbd>E</kbd><span>COMMIT LOOP</span></div>
          <div><kbd>Q</kbd><span>LOOP SCAN</span></div>
          <div><kbd>1–4</kbd><span>WEAPONS</span></div>
        </div>
      </aside>
    </div>
    <footer class="menu-footer">
      <span>LOOP HUNT // v0.1 TEMPORAL BUILD</span>
      <span>HEADPHONES RECOMMENDED · 2–10 PILOTS</span>
      <span>ESC RELEASES CURSOR IN MATCH</span>
    </footer>
  </section>

  <section id="screen-lobby" class="screen lobby-screen hidden">
    ${topbar()}
    <div class="lobby-head">
      <button id="lobby-back" class="btn btn-ghost btn-back">← LEAVE LOBBY</button>
      <div class="lobby-code-wrap">
        <div class="eyebrow">ROOM CODE</div>
        <div id="lobby-code" class="room-code">-----</div>
        <button id="lobby-copy" class="btn btn-tiny">⧉ COPY INVITE LINK</button>
      </div>
      <div class="lobby-count-wrap"><span class="eyebrow">PILOTS</span><b id="lobby-count">1/10</b></div>
    </div>
    <div class="lobby-body">
      <div class="lobby-left">
        <div class="section-label"><span></span>PILOT ROSTER</div>
        <div id="lobby-players" class="player-grid"></div>
        <div class="lobby-note">ALL NON-HOST PILOTS MUST READY UP. THE HOST SELECTS MODE AND LAUNCHES THE MATCH.</div>
      </div>
      <aside class="lobby-right">
        <div class="section-label"><span></span>GAME MODE</div>
        <div id="lobby-modes" class="mode-select"></div>
        <div class="section-label mode-arena-label"><span></span>ARENA SELECT</div>
        <div id="lobby-maps" class="map-select"></div>
        <div class="lobby-actions">
          <button id="lobby-ready" class="btn btn-primary">READY UP</button>
          <button id="lobby-start" class="btn btn-accent hidden">START MATCH</button>
          <div id="lobby-wait" class="lobby-wait"></div>
        </div>
        <div class="lobby-rules">
          <div><span>MODE</span><b id="lobby-mode-label">ANCHOR SYNC</b></div>
          <div><span>WIN CONDITION</span><b id="lobby-win-label">FIRST TO 3 LOCKS</b></div>
          <div><span>DURATION</span><b>5:00 + SUDDEN DEATH</b></div>
        </div>
      </aside>
    </div>
  </section>

  <section id="screen-loadout" class="screen subpage hidden">
    ${topbar()}
    <div class="subpage-shell">
      <div class="subpage-head">
        <button class="btn btn-ghost btn-back" data-nav="menu">← BACK</button>
        <div>
          <div class="eyebrow">PILOT CONFIGURATION</div>
          <h2>LOADOUT</h2>
        </div>
        <div class="subpage-note">DEFAULT DEPLOYMENT WEAPON</div>
      </div>
      <div class="loadout-body">
        <div class="loadout-identity panel">
          <div class="section-label"><span></span>IDENTITY</div>
          <label class="field-label" for="loadout-name">CALLSIGN</label>
          <input id="loadout-name" class="text-input" maxlength="16" autocomplete="off" spellcheck="false" />
          <label class="field-label">ECHO COLOR</label>
          <div id="color-swatches" class="color-swatches"></div>
          <div class="identity-preview">
            <div class="preview-avatar" id="preview-avatar"><span></span></div>
            <div><b id="preview-name">PILOT</b><small>PHASED PILOT SIGNATURE</small></div>
          </div>
          <p class="panel-copy">Your live body and its echo share this exact colour and model. Weapons 1–4 remain available in-match; this choice sets your deployment weapon.</p>
        </div>
        <div class="loadout-weapons">
          <div class="section-label"><span></span>WEAPON CHASSIS</div>
          <div id="weapon-cards" class="weapon-grid"></div>
        </div>
      </div>
    </div>
  </section>

  <section id="screen-maps" class="screen subpage hidden">
    ${topbar()}
    <div class="subpage-shell">
      <div class="subpage-head">
        <button class="btn btn-ghost btn-back" data-nav="menu">← BACK</button>
        <div>
          <div class="eyebrow">TEMPORAL ARENAS</div>
          <h2>MAPS</h2>
        </div>
        <div class="subpage-note">3 ARENAS ONLINE</div>
      </div>
      <div id="maps-page" class="maps-page"></div>
    </div>
  </section>

  <section id="screen-howto" class="screen subpage hidden">
    ${topbar()}
    <div class="subpage-shell">
      <div class="subpage-head">
        <button class="btn btn-ghost btn-back" data-nav="menu">← BACK</button>
        <div>
          <div class="eyebrow">FIELD MANUAL</div>
          <h2>HOW TO HUNT</h2>
        </div>
        <div class="subpage-note">READ TIME: 90 SECONDS</div>
      </div>
      <div class="howto-body">
        <article class="howto-card accent-cyan">
          <div class="howto-num">01</div>
          <h3>SHOOT THE PAST, NOT THE PILOT</h3>
          <p>Live pilots are phase-shifted and untouchable. Every weapon and grenade only damages <b>temporal echoes</b> — replay bodies made from a pilot's last 10 seconds. Damage an echo, damage its owner. A shot that intersects a real pilot with no echo hit inflicts <b>12 Phase Backlash</b> on the shooter. Real pilots are never damaged, and bullets pass through them.</p>
        </article>
        <article class="howto-card accent-magenta">
          <div class="howto-num">02</div>
          <h3>YOUR PAST FIGHTS FOR YOU</h3>
          <p>Every pilot records continuously. At match start your echo enters the arena after a 10-second recording. Press <kbd>E</kbd> to overwrite your active loop with your most recent 10 seconds. Your old echo keeps looping until the new one is committed.</p>
        </article>
        <article class="howto-card accent-violet">
          <div class="howto-num">03</div>
          <h3>PERFECT DECEPTION</h3>
          <p>Live pilots and echoes share the same body, colour, materials and movement language. There are no enemy health bars, nameplates, trails or echo-only glows. The loop is the tell: watch for a body repeating the same 10 seconds. Shoot the wrong one and the phase field bites <b>you</b>.</p>
        </article>
        <article class="howto-card accent-amber">
          <div class="howto-num">04</div>
          <h3>HUNT THEIR PATTERN</h3>
          <p>Enemy echoes repeat exactly. Learn where a loop crosses a doorway, then pre-aim the crossover. The <b>Rift Railgun</b> is built for this. Shotguns dominate predictable close orbits; the SMG shreds looping targets at knife range.</p>
        </article>
        <article class="howto-card accent-cyan">
          <div class="howto-num">05</div>
          <h3>PARADOX EVENTS</h3>
          <p>When multiple pilots and echoes crowd the same slice of space, the arena distorts: lights shift, the grid ripples, and a low paradox tone rolls through the map. These events are environmental warnings, not points. They never reveal which body is real or change how an echo repeats.</p>
        </article>
        <article class="howto-card accent-magenta">
          <div class="howto-num">06</div>
          <h3>ANCHOR SYNC</h3>
          <p>One Anchor is active at a time. Stand inside it with both your <b>live body and your active echo</b> for 2.5 seconds to lock it. Opponents in the zone pause your sync; losing your body or echo resets it. Lock 3 Anchors to win. If time expires with a tie, sudden death decides it.</p>
        </article>
        <article class="howto-card accent-violet">
          <div class="howto-num">07</div>
          <h3>LOOP SCAN &amp; ECHO GRENADE</h3>
          <p><kbd>Q</kbd> fires a short pulse that reveals nearby enemy echoes through walls. <kbd>G</kbd> throws a temporal grenade that only damages echoes, with line-of-sight respected. Neither harms a living pilot.</p>
        </article>
        <article class="howto-card accent-amber">
          <div class="howto-num">08</div>
          <h3>DEATH IS TEMPORARY</h3>
          <p>When your echo is destroyed you die, then respawn and begin a fresh 10-second recording. While reconstructing you cannot be harmed — or shoot. Rebuild, recommit, re-enter the hunt.</p>
        </article>
        <div class="howto-controls panel">
          <div class="section-label"><span></span>CONTROLS</div>
          <div class="control-grid">
            <div><kbd>W A S D</kbd><span>Move</span></div>
            <div><kbd>MOUSE</kbd><span>Aim / fire</span></div>
            <div><kbd>SPACE</kbd><span>Jump</span></div>
            <div><kbd>SHIFT</kbd><span>Sprint</span></div>
            <div><kbd>C</kbd><span>Crouch</span></div>
            <div><kbd>R</kbd><span>Reload</span></div>
            <div><kbd>E</kbd><span>Commit new loop</span></div>
            <div><kbd>Q</kbd><span>Loop scan</span></div>
            <div><kbd>G</kbd><span>Echo grenade</span></div>
            <div><kbd>1–4</kbd><span>Select weapon</span></div>
            <div><kbd>TAB</kbd><span>Scoreboard</span></div>
            <div><kbd>ESC</kbd><span>Pause</span></div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <div id="join-modal" class="modal-backdrop hidden">
    <div class="modal join-modal">
      <div class="modal-kicker">PRIVATE UPLINK</div>
      <h3>JOIN ROOM</h3>
      <p>Enter the room code from your squad, or open the invitation link they shared.</p>
      <input id="join-code" class="text-input code-input" maxlength="8" autocomplete="off" spellcheck="false" placeholder="ABCDE" />
      <div id="join-error" class="form-error"></div>
      <div class="modal-actions">
        <button id="join-cancel" class="btn btn-ghost">CANCEL</button>
        <button id="join-confirm" class="btn btn-primary">JOIN LOBBY</button>
      </div>
    </div>
  </div>

  <div id="settings-modal" class="modal-backdrop hidden">
    <div class="modal settings-modal">
      <div class="settings-head">
        <div>
          <div class="modal-kicker">SYSTEM CONFIGURATION</div>
          <h3>SETTINGS</h3>
        </div>
        <button id="settings-close" class="icon-btn" aria-label="Close settings">✕</button>
      </div>
      <div id="settings-body" class="settings-scroll"></div>
      <div class="settings-foot">
        <button id="settings-reset" class="btn btn-ghost">RESET DEFAULTS</button>
        <span class="settings-note">CHANGES APPLY INSTANTLY</span>
        <button id="settings-done" class="btn btn-primary">DONE</button>
      </div>
    </div>
  </div>

  <div id="global-toast" class="menu-toast global-toast hidden"></div>

  <div id="connecting" class="connecting hidden">
    <div class="conn-panel">
      <div class="spinner"></div>
      <div class="modal-kicker">TEMPORAL GRID</div>
      <div id="connecting-text">CONNECTING…</div>
      <small>NEGOTIATING AUTHORITATIVE CLOCK</small>
    </div>
  </div>
</div>
`;

export class MenuUI {
  readonly root: HTMLElement;
  private settings: SettingsStore;
  private callbacks: MenuCallbacks;
  private screens: Record<string, HTMLElement> = {};
  private current = 'menu';
  private room: RoomMessage | null = null;
  private myId = '';
  private toastTimer = 0;
  private settingsOnly = false;

  constructor(container: HTMLElement, settings: SettingsStore, callbacks: MenuCallbacks) {
    this.root = container;
    this.settings = settings;
    this.callbacks = callbacks;
    this.root.innerHTML = TEMPLATE;
    for (const el of Array.from(this.root.querySelectorAll<HTMLElement>('.screen'))) {
      if (el.id) this.screens[el.id.replace('screen-', '')] = el;
    }
    this.buildWeaponCards();
    this.buildMapsPage();
    this.buildColorSwatches();
    this.bind();
    this.refreshProfile();
    this.showMenu();
    this.setConnection('offline');
    document.addEventListener('fullscreenchange', () => {
      const btn = this.root.querySelector('#fullscreen-btn');
      if (btn) btn.textContent = document.fullscreenElement ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN';
    });
  }

  private q<T extends HTMLElement = HTMLElement>(sel: string): T {
    const el = this.root.querySelector<T>(sel);
    if (!el) throw new Error(`missing UI element ${sel}`);
    return el;
  }

  private sound(kind: 'hover' | 'click'): void {
    this.callbacks.onUiSound(kind);
  }

  private bind(): void {
    this.root.addEventListener('mouseover', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('button, .weapon-card, .map-pick, .color-swatch')) this.sound('hover');
    });
    this.root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('button, .weapon-card, .map-pick, .color-swatch')) this.sound('click');
    });

    this.q('#btn-play').addEventListener('click', () => this.callbacks.onQuickPlay());
    this.q('#btn-create').addEventListener('click', () => this.callbacks.onCreateRoom());
    this.q('#btn-join').addEventListener('click', () => this.openJoinModal());
    this.root.querySelectorAll<HTMLElement>('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nav = btn.dataset.nav;
        if (nav === 'menu') this.showMenu();
        else if (nav === 'loadout') this.showScreen('loadout');
        else if (nav === 'maps') this.showScreen('maps');
        else if (nav === 'howto') this.showScreen('howto');
        else if (nav === 'settings') this.openSettings();
      });
    });

    this.q('#lobby-back').addEventListener('click', () => this.callbacks.onLeaveRoom());
    this.q('#lobby-copy').addEventListener('click', () => this.copyInvite());
    this.q('#lobby-ready').addEventListener('click', () => {
      if (!this.room) return;
      const me = this.room.players.find((p) => p.id === this.myId);
      this.callbacks.onReady(!(me?.ready ?? false));
    });
    this.q('#lobby-start').addEventListener('click', () => this.callbacks.onStartMatch());
    this.q('#lobby-modes').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-mode]');
      if (!btn || btn.classList.contains('locked') || !this.room || this.room.hostId !== this.myId) return;
      this.callbacks.onSetMode(btn.dataset.mode === 'classic' ? 'classic' : 'anchor');
    });

    this.q('#join-cancel').addEventListener('click', () => this.closeJoinModal());
    this.q('#join-confirm').addEventListener('click', () => this.submitJoin());
    const joinInput = this.q<HTMLInputElement>('#join-code');
    joinInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.submitJoin();
      if (e.key === 'Escape') this.closeJoinModal();
    });
    joinInput.addEventListener('input', () => {
      joinInput.value = joinInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      this.q('#join-error').textContent = '';
    });
    this.q('#join-modal').addEventListener('mousedown', (e) => {
      if (e.target === e.currentTarget) this.closeJoinModal();
    });

    this.q('#settings-close').addEventListener('click', () => this.closeSettings());
    this.q('#settings-done').addEventListener('click', () => this.closeSettings());
    this.q('#settings-reset').addEventListener('click', () => {
      this.settings.reset();
      this.buildSettings();
      this.refreshProfile();
      this.callbacks.onSettingsChange();
      this.callbacks.onProfileChange();
      this.showToast('DEFAULTS RESTORED');
    });
    this.q('#settings-modal').addEventListener('mousedown', (e) => {
      if (e.target === e.currentTarget) this.closeSettings();
    });

    const nameInput = this.q<HTMLInputElement>('#loadout-name');
    nameInput.addEventListener('input', () => {
      const clean = nameInput.value.replace(/[<>]/g, '').slice(0, 16);
      if (clean !== nameInput.value) nameInput.value = clean;
      if (clean.trim()) this.settings.set('name', clean);
      this.refreshProfile();
    });
    nameInput.addEventListener('blur', () => {
      if (!nameInput.value.trim()) {
        this.settings.set('name', 'PILOT');
        this.refreshProfile();
      }
      this.callbacks.onProfileChange();
    });

    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape') return;
      if (!this.q('#settings-modal').classList.contains('hidden')) this.closeSettings();
      else if (!this.q('#join-modal').classList.contains('hidden')) this.closeJoinModal();
    });
  }

  private showScreen(name: string): void {
    for (const [key, el] of Object.entries(this.screens)) el.classList.toggle('hidden', key !== name);
    this.current = name;
    if (name === 'loadout') {
      this.refreshProfile();
      const input = this.root.querySelector<HTMLInputElement>('#loadout-name');
      if (input) input.value = this.settings.value.name;
    }
    this.updateInviteBanner();
  }

  showMenu(): void {
    this.closeSettings();
    this.closeJoinModal();
    this.show();
    this.showScreen('menu');
    this.hideConnecting();
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.root.classList.remove('settings-only');
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.closeJoinModal();
    this.closeSettings();
  }

  // ------------------------------------------------------------------ lobby

  showLobby(room: RoomMessage, myId: string): void {
    this.show();
    this.room = room;
    this.myId = myId;
    this.showScreen('lobby');
    this.updateLobby(room, myId);
    this.hideConnecting();
  }

  updateLobby(room: RoomMessage, myId: string): void {
    this.room = room;
    this.myId = myId;
    if (this.current !== 'lobby') this.showScreen('lobby');
    this.q('#lobby-code').textContent = room.code;
    this.q('#lobby-count').textContent = `${room.players.length}/${room.maxPlayers}`;

    const grid = this.q('#lobby-players');
    grid.innerHTML = '';
    for (let i = 0; i < room.maxPlayers; i++) {
      const p = room.players[i];
      grid.appendChild(p ? this.playerCard(p, room.hostId === p.id, p.id === myId) : this.emptyCard(i + 1));
    }

    const host = room.hostId === myId;
    const startBtn = this.q<HTMLButtonElement>('#lobby-start');
    const readyBtn = this.q<HTMLButtonElement>('#lobby-ready');
    const wait = this.q('#lobby-wait');
    const me = room.players.find((p) => p.id === myId);
    const allReady = room.players.filter((p) => p.id !== room.hostId).every((p) => p.ready);
    if (host) {
      readyBtn.classList.add('hidden');
      startBtn.classList.remove('hidden');
      startBtn.disabled = !(room.players.length >= 2 && allReady);
      if (room.players.length < 2) wait.textContent = 'NEED AT LEAST 2 PILOTS';
      else if (!allReady) wait.textContent = 'WAITING FOR ALL PILOTS TO READY';
      else wait.textContent = 'ALL PILOTS READY — LAUNCH WHEN YOU ARE';
    } else {
      startBtn.classList.add('hidden');
      readyBtn.classList.remove('hidden');
      readyBtn.classList.toggle('is-ready', !!me?.ready);
      readyBtn.textContent = me?.ready ? 'CANCEL READY' : 'READY UP';
      wait.textContent = me?.ready ? 'READY — WAITING FOR HOST' : 'READY UP TO SIGNAL THE HOST';
    }

    const modeWrap = this.q('#lobby-modes');
    modeWrap.innerHTML = '';
    const modes: { id: GameMode; name: string; desc: string }[] = [
      { id: 'anchor', name: 'ANCHOR SYNC', desc: 'BODY + ECHO LOCK · FIRST TO 3' },
      { id: 'classic', name: 'CLASSIC', desc: 'SCORE DEATHMATCH · 5 MIN' },
    ];
    for (const m of modes) {
      const btn = document.createElement('button');
      btn.className = `mode-pick ${room.mode === m.id ? 'selected' : ''} ${host ? '' : 'locked'}`;
      btn.dataset.mode = m.id;
      btn.innerHTML = `<b></b><small></small><span class="mode-check">✓</span>`;
      (btn.querySelector('b') as HTMLElement).textContent = m.name;
      (btn.querySelector('small') as HTMLElement).textContent = m.desc;
      if (!host) btn.disabled = true;
      modeWrap.appendChild(btn);
    }
    this.q('#lobby-mode-label').textContent = room.mode === 'anchor' ? 'ANCHOR SYNC' : 'CLASSIC DEATHMATCH';
    this.q('#lobby-win-label').textContent = room.mode === 'anchor' ? 'FIRST TO 3 LOCKS' : 'HIGHEST SCORE';

    const mapWrap = this.q('#lobby-maps');
    mapWrap.innerHTML = '';
    for (const map of MAP_LIST) {
      const btn = document.createElement('button');
      btn.className = `map-pick ${room.mapId === map.id ? 'selected' : ''} ${host ? '' : 'locked'}`;
      btn.style.setProperty('--accent', map.cssAccent);
      btn.innerHTML = `<div class="map-pick-art ${MAP_ART[map.id]}"></div><div class="map-pick-text"><b></b><small></small></div><span class="map-check">✓</span>`;
      (btn.querySelector('b') as HTMLElement).textContent = map.name;
      (btn.querySelector('small') as HTMLElement).textContent = map.tagline;
      if (host) btn.addEventListener('click', () => this.callbacks.onSetMap(map.id));
      else btn.disabled = true;
      mapWrap.appendChild(btn);
    }
    this.hideConnecting();
  }

  private playerCard(p: LobbyPlayer, host: boolean, self: boolean): HTMLElement {
    const card = document.createElement('div');
    card.className = `player-card ${host ? 'host' : ''} ${self ? 'self' : ''} ${p.ready || host ? 'ready' : ''}`;
    card.style.setProperty('--pcolor', p.color);
    const weapon = WEAPONS[p.loadout as WeaponId] ?? WEAPONS.pulse;
    card.innerHTML = `
      <div class="pc-top"><span class="pc-dot"></span><span class="pc-tag"></span></div>
      <div class="pc-name"></div>
      <div class="pc-loadout"><span></span><b></b></div>
      <div class="pc-status"><span class="pc-status-dot"></span><span class="pc-status-text"></span></div>
      <div class="pc-host">HOST</div>
      <div class="pc-you">YOU</div>`;
    (card.querySelector('.pc-tag') as HTMLElement).textContent = host ? 'COMMAND' : self ? 'PILOT // YOU' : 'PILOT';
    (card.querySelector('.pc-name') as HTMLElement).textContent = p.name;
    (card.querySelector('.pc-loadout span') as HTMLElement).textContent = weapon.icon;
    (card.querySelector('.pc-loadout b') as HTMLElement).textContent = weapon.shortName;
    (card.querySelector('.pc-status-text') as HTMLElement).textContent = p.ready || host ? 'READY' : 'STANDBY';
    (card.querySelector('.pc-host') as HTMLElement).style.display = 'none';
    (card.querySelector('.pc-you') as HTMLElement).style.display = self ? 'block' : 'none';
    return card;
  }

  private emptyCard(index: number): HTMLElement {
    const card = document.createElement('div');
    card.className = 'player-card empty';
    card.innerHTML = `<div class="pc-top"><span class="pc-slot">SLOT ${String(index).padStart(2, '0')}</span></div><div class="pc-empty">AWAITING UPLINK…</div>`;
    return card;
  }

  private copyInvite(): void {
    if (!this.room) return;
    const link = `${location.origin}${location.pathname}?room=${this.room.code}`;
    const done = () => {
      this.showToast('INVITE LINK COPIED', 'good');
      const btn = this.q('#lobby-copy');
      const old = btn.textContent;
      btn.textContent = '✓ COPIED';
      window.setTimeout(() => (btn.textContent = old), 1600);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(link).then(done).catch(() => this.fallbackCopy(link, done));
    } else {
      this.fallbackCopy(link, done);
    }
  }

  private fallbackCopy(text: string, done: () => void): void {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      done();
    } catch {
      this.showToast('COPY FAILED — SHARE THE ROOM CODE', 'warn');
    }
    document.body.removeChild(ta);
  }

  // ------------------------------------------------------------------- join

  private updateInviteBanner(): void {
    const banner = this.q('#invite-banner');
    const code = new URLSearchParams(location.search).get('room')?.trim().toUpperCase();
    if (!code || this.current !== 'menu') {
      banner.classList.add('hidden');
      return;
    }
    banner.classList.remove('hidden');
    banner.innerHTML = '';
    const label = document.createElement('span');
    label.textContent = `SQUAD INVITATION — ROOM ${code}`;
    const btn = document.createElement('button');
    btn.className = 'btn btn-tiny';
    btn.textContent = 'JOIN NOW';
    btn.addEventListener('click', () => this.callbacks.onJoinRoom(code));
    banner.appendChild(label);
    banner.appendChild(btn);
  }

  openJoinModal(): void {
    this.q('#join-modal').classList.remove('hidden');
    this.q('#join-error').textContent = '';
    const input = this.q<HTMLInputElement>('#join-code');
    if (!input.value) input.value = new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
    window.setTimeout(() => input.focus(), 30);
  }

  closeJoinModal(): void {
    this.root.querySelector('#join-modal')?.classList.add('hidden');
  }

  private submitJoin(): void {
    const input = this.q<HTMLInputElement>('#join-code');
    const code = input.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      this.showJoinError('ENTER A VALID ROOM CODE');
      return;
    }
    this.closeJoinModal();
    this.showConnecting('JOINING ROOM…');
    this.callbacks.onJoinRoom(code);
  }

  showJoinError(text: string): void {
    this.hideConnecting();
    this.openJoinModal();
    this.q('#join-error').textContent = text;
  }

  // ------------------------------------------------------------- connecting

  showConnecting(text: string): void {
    const el = this.q('#connecting-text');
    el.textContent = text;
    this.q('#connecting').classList.remove('hidden');
  }

  hideConnecting(): void {
    this.root.querySelector('#connecting')?.classList.add('hidden');
  }

  setConnection(state: 'offline' | 'connecting' | 'online', ping?: number): void {
    this.root.querySelectorAll<HTMLElement>('.net-status').forEach((status) => {
      const dot = status.querySelector('.net-dot');
      const label = status.querySelector('.net-label');
      if (!dot || !label) return;
      dot.classList.toggle('online', state === 'online');
      dot.classList.toggle('connecting', state === 'connecting');
      label.textContent = state === 'online' ? 'GRID ONLINE' : state === 'connecting' ? 'LINKING…' : 'OFFLINE';
    });
    const corePing = this.root.querySelector('#core-ping');
    const coreState = this.root.querySelector('#core-state');
    if (corePing) corePing.textContent = state === 'online' && ping != null ? `${Math.round(ping)} ms` : '—';
    if (coreState) {
      coreState.textContent =
        state === 'online' ? 'TEMPORAL GRID LINKED' : state === 'connecting' ? 'UPLINK…' : 'STANDBY';
    }
  }

  // ---------------------------------------------------------------- profile

  refreshProfile(): void {
    const { name, color, loadout } = this.settings.value;
    this.root.querySelectorAll('.profile-name').forEach((el) => (el.textContent = name.toUpperCase()));
    this.root.querySelectorAll<HTMLElement>('.profile-swatch').forEach((el) => {
      el.style.background = color;
      el.style.boxShadow = `0 0 12px ${color}`;
    });
    const input = this.root.querySelector<HTMLInputElement>('#loadout-name');
    if (input) input.value = name;
    const preview = this.root.querySelector('#preview-name');
    if (preview) preview.textContent = name.toUpperCase();
    const previewAvatar = this.root.querySelector<HTMLElement>('#preview-avatar');
    if (previewAvatar) previewAvatar.style.setProperty('--pcolor', color);
    this.root.querySelectorAll<HTMLElement>('.color-swatch').forEach((el) => {
      el.classList.toggle('selected', el.dataset.color === color);
    });
    this.root.querySelectorAll<HTMLElement>('.weapon-card').forEach((el) => {
      el.classList.toggle('selected', el.dataset.weapon === loadout);
    });
  }

  private buildColorSwatches(): void {
    const wrap = this.q('#color-swatches');
    for (const color of PLAYER_COLORS) {
      const b = document.createElement('button');
      b.className = 'color-swatch';
      b.dataset.color = color;
      b.style.background = color;
      b.setAttribute('aria-label', color);
      b.addEventListener('click', () => {
        this.settings.set('color', color);
        this.refreshProfile();
        this.callbacks.onProfileChange();
      });
      wrap.appendChild(b);
    }
  }

  private buildWeaponCards(): void {
    const wrap = this.q('#weapon-cards');
    for (const w of WEAPON_LIST) {
      const card = document.createElement('button');
      card.className = 'weapon-card';
      card.dataset.weapon = w.id;
      card.style.setProperty('--accent', w.css);
      card.innerHTML = `
        <div class="wc-top"><span class="wc-slot">${w.slot}</span><span class="wc-icon">${w.icon}</span></div>
        <div class="wc-name">${w.name}</div>
        <div class="wc-role">${w.role}</div>
        <p class="wc-desc">${w.description}</p>
        <div class="wc-stats">${weaponStatBars(w.id)}</div>
        <div class="wc-selected">DEPLOYMENT WEAPON</div>`;
      card.addEventListener('click', () => {
        this.settings.set('loadout', w.id);
        this.refreshProfile();
        this.callbacks.onProfileChange();
      });
      wrap.appendChild(card);
    }
  }

  private buildMapsPage(): void {
    const wrap = this.q('#maps-page');
    for (const [i, map] of MAP_LIST.entries()) {
      const card = document.createElement('article');
      card.className = 'map-showcase';
      card.style.setProperty('--accent', map.cssAccent);
      card.innerHTML = `
        <div class="showcase-art ${MAP_ART[map.id]}"><div class="map-index">0${i + 1}</div></div>
        <div class="showcase-body">
          <div class="eyebrow">${map.tagline}</div>
          <h3>${map.name}</h3>
          <p>${map.description}</p>
          <div class="showcase-tags">
            <span>${map.jumpPads.length ? 'JUMP PADS' : 'MULTI-LEVEL'}</span>
            <span>${map.beaconSlots.length} ANCHOR NODES</span>
            <span>${MAP_RANGE_TAG[map.id] ?? 'MIXED RANGE'}</span>
          </div>
        </div>`;
      wrap.appendChild(card);
    }
  }

  // --------------------------------------------------------------- settings

  private sliderRow(
    label: string,
    key: keyof GameSettings,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    note?: string,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'setting-row';
    const value = this.settings.value[key] as number;
    row.innerHTML = `
      <div class="setting-label"><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div>
      <div class="setting-control">
        <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
        <b class="setting-value">${format(value)}</b>
      </div>`;
    const input = row.querySelector('input') as HTMLInputElement;
    const out = row.querySelector('.setting-value') as HTMLElement;
    input.addEventListener('input', () => {
      const v = Number(input.value);
      this.settings.update({ [key]: v } as Partial<GameSettings>);
      out.textContent = format(v);
      this.callbacks.onSettingsChange();
    });
    return row;
  }

  private toggleRow(label: string, key: keyof GameSettings, note?: string): HTMLElement {
    const row = document.createElement('div');
    row.className = 'setting-row';
    const value = !!this.settings.value[key];
    row.innerHTML = `
      <div class="setting-label"><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div>
      <label class="toggle"><input type="checkbox" ${value ? 'checked' : ''}/><i></i></label>`;
    const input = row.querySelector('input') as HTMLInputElement;
    input.addEventListener('change', () => {
      this.settings.update({ [key]: input.checked } as Partial<GameSettings>);
      this.callbacks.onSettingsChange();
    });
    return row;
  }

  private selectRow(
    label: string,
    key: 'minimapSize' | 'minimapColors',
    options: ReadonlyArray<readonly [string, string]>,
    note?: string,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.innerHTML = `
      <div class="setting-label"><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div>
      <div class="setting-control"><select class="select-input"></select></div>`;
    const select = row.querySelector('select') as HTMLSelectElement;
    for (const [value, text] of options) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      select.appendChild(option);
    }
    select.value = this.settings.value[key];
    select.addEventListener('change', () => {
      this.settings.set(key, select.value as GameSettings[typeof key]);
      this.callbacks.onSettingsChange();
    });
    return row;
  }

  private buildSettings(): void {
    const body = this.q('#settings-body');
    body.innerHTML = '';
    const section = (title: string): HTMLElement => {
      const sec = document.createElement('section');
      sec.className = 'settings-section';
      const label = document.createElement('div');
      label.className = 'section-label';
      label.innerHTML = `<span></span>${title}`;
      sec.appendChild(label);
      body.appendChild(sec);
      return sec;
    };

    const mouse = section('MOUSE & AIM');
    mouse.appendChild(this.sliderRow('SENSITIVITY', 'sensitivity', 0.4, 6, 0.1, (v) => v.toFixed(1)));
    mouse.appendChild(this.toggleRow('INVERT Y AXIS', 'invertY'));
    mouse.appendChild(this.sliderRow('FIELD OF VIEW', 'fov', 70, 110, 1, (v) => `${Math.round(v)}°`));

    const video = section('VIDEO');
    const qRow = document.createElement('div');
    qRow.className = 'setting-row';
    qRow.innerHTML = `
      <div class="setting-label"><span>GRAPHICS PROFILE</span><small>Bloom applies now · shadows/particles next match</small></div>
      <div class="setting-control">
        <select class="select-input">
          <option value="low">LOW</option><option value="medium">MEDIUM</option><option value="high">HIGH</option>
        </select>
      </div>`;
    const select = qRow.querySelector('select') as HTMLSelectElement;
    select.value = this.settings.value.quality;
    select.addEventListener('change', () => {
      this.settings.set('quality', select.value as GameSettings['quality']);
      this.callbacks.onSettingsChange();
    });
    video.appendChild(qRow);
    video.appendChild(
      this.sliderRow('RENDER SCALE', 'resolutionScale', 0.5, 1, 0.05, (v) => `${Math.round(v * 100)}%`),
    );
    video.appendChild(this.toggleRow('ADAPTIVE RESOLUTION', 'autoScale', 'Reduce resolution when frame time rises'));
    video.appendChild(this.toggleRow('SHOW FPS', 'showFps'));
    const fsRow = document.createElement('div');
    fsRow.className = 'setting-row';
    fsRow.innerHTML = `
      <div class="setting-label"><span>FULLSCREEN</span><small>Recommended for competitive play</small></div>
      <div class="setting-control"><button class="btn btn-tiny" id="fullscreen-btn"></button></div>`;
    const fsBtn = fsRow.querySelector('#fullscreen-btn') as HTMLButtonElement;
    fsBtn.textContent = document.fullscreenElement ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN';
    fsBtn.addEventListener('click', () => this.toggleFullscreen());
    video.appendChild(fsRow);

    const hud = section('HUD & MINIMAP');
    hud.appendChild(
      this.selectRow(
        'MINIMAP SIZE',
        'minimapSize',
        [
          ['small', 'SMALL'],
          ['medium', 'MEDIUM'],
          ['large', 'LARGE'],
        ],
        'HUD panel size',
      ),
    );
    hud.appendChild(this.toggleRow('SHOW MINIMAP', 'minimapVisible', 'Tactical map on M stays available'));
    hud.appendChild(
      this.selectRow(
        'MINIMAP COLOURS',
        'minimapColors',
        [
          ['default', 'DEFAULT'],
          ['contrast', 'HIGH CONTRAST'],
          ['colorblind', 'COLORBLIND SAFE'],
        ],
        'Marker accessibility palette',
      ),
    );

    const audio = section('AUDIO');
    audio.appendChild(this.sliderRow('MASTER', 'volMaster', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`));
    audio.appendChild(this.sliderRow('WEAPONS & SFX', 'volWeapons', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`));
    audio.appendChild(this.sliderRow('MUSIC', 'volMusic', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`));
    audio.appendChild(this.sliderRow('AMBIENCE', 'volAmbient', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`));
    audio.appendChild(this.sliderRow('INTERFACE', 'volUi', 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`));

    const help = section('CONTROLS');
    const grid = document.createElement('div');
    grid.className = 'control-grid compact';
    grid.innerHTML = `
      <div><kbd>WASD</kbd><span>Move</span></div><div><kbd>SPACE</kbd><span>Jump</span></div>
      <div><kbd>SHIFT</kbd><span>Sprint</span></div><div><kbd>C</kbd><span>Crouch</span></div>
      <div><kbd>E</kbd><span>Commit new loop</span></div><div><kbd>R</kbd><span>Reload</span></div>
      <div><kbd>Q</kbd><span>Loop scan</span></div><div><kbd>G</kbd><span>Echo grenade</span></div>
      <div><kbd>1–4</kbd><span>Weapons</span></div><div><kbd>WHEEL</kbd><span>Cycle weapon</span></div>
      <div><kbd>M</kbd><span>Tactical map</span></div><div><kbd>PGUP/DN</kbd><span>Minimap floor</span></div>
      <div><kbd>TAB</kbd><span>Scoreboard</span></div><div><kbd>ESC</kbd><span>Pause</span></div>`;
    help.appendChild(grid);
    const credit = document.createElement('p');
    credit.className = 'settings-credit';
    credit.textContent =
      'LOOP HUNT is an original browser multiplayer project. All audio is synthesised at runtime; all visuals are procedurally generated.';
    help.appendChild(credit);
  }

  private toggleFullscreen(): void {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      document.documentElement
        .requestFullscreen()
        .catch(() => this.showToast('FULLSCREEN UNAVAILABLE', 'warn'));
    }
  }

  openSettings(fromPause = false): void {
    this.settingsOnly = fromPause;
    if (fromPause) {
      this.root.classList.remove('hidden');
      this.root.classList.add('settings-only');
    }
    this.buildSettings();
    this.q('#settings-modal').classList.remove('hidden');
  }

  closeSettings(): void {
    this.root.querySelector('#settings-modal')?.classList.add('hidden');
    if (this.settingsOnly) {
      this.settingsOnly = false;
      this.root.classList.remove('settings-only');
      this.root.classList.add('hidden');
    }
  }

  get settingsOpen(): boolean {
    return !this.q('#settings-modal').classList.contains('hidden');
  }

  // ------------------------------------------------------------------ misc

  showToast(message: string, tone: 'info' | 'good' | 'warn' = 'info'): void {
    const el = this.root.querySelector<HTMLElement>('#global-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.remove('hidden', 'tone-good', 'tone-warn', 'tone-info', 'show');
    el.classList.add(`tone-${tone}`);
    void el.offsetWidth;
    el.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 4200);
  }

  showError(message: string): void {
    this.hideConnecting();
    this.showToast(message, 'warn');
  }

  markInviteUsed(): void {
    const url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url.toString());
  }

  get currentScreen(): string {
    return this.current;
  }
}
