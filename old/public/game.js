'use strict';
/* ============================================================
   LOOP HUNT — client · 60fps canvas · interpolation · prediction
   ============================================================ */
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpA = (a, b, t) => a + (((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * t;

/* ---------- settings ---------- */
const CFG = Object.assign({ name: '', vol: 70, sfx: 1, shake: 1, hit: 1, q: 'high' },
  JSON.parse(localStorage.getItem('loophunt') || '{}'));
const saveCfg = () => localStorage.setItem('loophunt', JSON.stringify(CFG));

/* ---------- audio (all synthesized — zero assets) ---------- */
const AU = {
  c: null, g: null,
  ensure() {
    if (!this.c) { try { this.c = new (window.AudioContext || window.webkitAudioContext)(); this.g = this.c.createGain(); this.g.connect(this.c.destination); } catch (e) { } }
    if (this.c && this.c.state === 'suspended') this.c.resume();
    if (this.g) this.g.gain.value = CFG.vol / 100;
  },
  tone(f0, f1, dur, type, vol, delay = 0) {
    if (!this.c || !CFG.sfx) return;
    const t = this.c.currentTime + delay, o = this.c.createOscillator(), g = this.c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(this.g); o.start(t); o.stop(t + dur + .02);
  },
  noise(dur, vol, f = 1000, q = 1, delay = 0) {
    if (!this.c || !CFG.sfx) return;
    const t = this.c.currentTime + delay, n = Math.max(1, Math.floor(this.c.sampleRate * dur));
    const b = this.c.createBuffer(1, n, this.c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.c.createBufferSource(); s.buffer = b;
    const flt = this.c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = f; flt.Q.value = q;
    const g = this.c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(flt); flt.connect(g); g.connect(this.g); s.start(t);
  }
};
const SFX = {
  shoot() { AU.noise(.07, .25, 2400, .8); AU.tone(880, 240, .08, 'square', .12); },
  hit() { AU.tone(1500, 900, .06, 'square', .18); },
  dmg() { AU.tone(180, 60, .18, 'sawtooth', .3); AU.noise(.12, .2, 400, 1); },
  kill() { AU.tone(520, 1040, .12, 'square', .2); AU.tone(780, 1560, .16, 'square', .16, .06); },
  die() { AU.tone(400, 50, .5, 'sawtooth', .3); AU.noise(.4, .3, 300, .7); },
  ov() { AU.tone(120, 30, .5, 'sawtooth', .4); AU.noise(.35, .35, 150, .6); },
  sync() { AU.tone(300, 1200, .25, 'sine', .2); },
  dash() { AU.noise(.12, .2, 900, 1.4); },
  count() { AU.tone(660, 660, .09, 'square', .2); },
  go() { AU.tone(440, 880, .3, 'square', .25); },
  win() { [523, 659, 784, 1046].forEach((f, i) => AU.tone(f, f, .22, 'square', .18, i * .12)); },
  ui() { AU.tone(900, 700, .05, 'square', .1); },
  blk() { AU.tone(2000, 1400, .08, 'triangle', .15); }
};

/* ---------- geometry (KEEP IN SYNC WITH server.js) ---------- */
function rayRect(ox, oy, dx, dy, r) {
  let tmin = 0, tmax = Infinity, t1, t2, s;
  if (Math.abs(dx) < 1e-8) { if (ox < r.x || ox > r.x + r.w) return Infinity; }
  else { t1 = (r.x - ox) / dx; t2 = (r.x + r.w - ox) / dx; if (t1 > t2) { s = t1; t1 = t2; t2 = s; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return Infinity; }
  if (Math.abs(dy) < 1e-8) { if (oy < r.y || oy > r.y + r.h) return Infinity; }
  else { t1 = (r.y - oy) / dy; t2 = (r.y + r.h - oy) / dy; if (t1 > t2) { s = t1; t1 = t2; t2 = s; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return Infinity; }
  return tmin > 0 ? tmin : (tmax > 0 ? 0 : Infinity);
}
function wallDist(ox, oy, dx, dy, max, walls) {
  let d = max;
  for (const w of walls) { const t = rayRect(ox, oy, dx, dy, w); if (t < d) d = t; }
  return d;
}
function collideCircle(px, py, r, walls, mw, mh) {
  px = clamp(px, r, mw - r); py = clamp(py, r, mh - r);
  for (const w of walls) {
    const nx = clamp(px, w.x, w.x + w.w), ny = clamp(py, w.y, w.y + w.h);
    let dx = px - nx, dy = py - ny, d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      const d = Math.sqrt(d2);
      if (d > 1e-6) { px = nx + dx / d * r; py = ny + dy / d * r; }
      else {
        const l = px - w.x, rr = w.x + w.w - px, t = py - w.y, b = w.y + w.h - py, m = Math.min(l, rr, t, b);
        if (m === l) px = w.x - r; else if (m === rr) px = w.x + w.w + r; else if (m === t) py = w.y - r; else py = w.y + w.h + r;
      }
    }
  }
  return [px, py];
}
function rayCircleDist(ox, oy, dx, dy, cx, cy, rad) {
  const lx = cx - ox, ly = cy - oy, b = lx * dx + ly * dy;
  if (b < 0) return Infinity;
  const d2 = lx * lx + ly * ly - b * b, r2 = rad * rad;
  if (d2 > r2) return Infinity;
  return b - Math.sqrt(r2 - d2);
}
const hexRGB = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgba = (h, a) => { const c = hexRGB(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

/* ---------- global state ---------- */
const G = {
  ws: null, connected: false, you: 0, host: 0, code: '', map: null, sid: sessionStorage.getItem('lh_sid') || '',
  phase: 'menu', roster: new Map(), snaps: [], stOffset: null, rtt: 60,
  me: { x: 1100, y: 700, aim: 0, dashT: 0, dashDX: 0, dashDY: 0, dashCd: 0 },
  meSnap: null, lastFire: 0, sendAcc: 0, pingAcc: 0, epochN: -1, cdEnd: 0, msLeft: 0,
  keys: {}, mouse: { x: innerWidth / 2, y: innerHeight / 2, down: false },
  cam: { x: 1100, y: 700 }, shake: 0, hurtA: 0,
  parts: [], texts: [], tracers: [], ghist: new Map(), lastSnap: null
};
const NAMES = new Map();   // id -> {name,color}
const EPOCH_MS = 10000, SHOT_CD = 150, DASH_CD = 2.2, PR = 15, GHOST_R = 26;

/* ---------- canvas ---------- */
const cv = $('#cv'), ctx = cv.getContext('2d');
let DPR = 1, VW = 0, VH = 0, staticLayer = null;
const glowCache = new Map();
function glowSprite(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, rgba(color, .55)); g.addColorStop(1, rgba(color, 0));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  glowCache.set(color, c); return c;
}
function resize() {
  DPR = CFG.q === 'low' ? 1 : Math.min(devicePixelRatio || 1, 1.6);
  VW = innerWidth; VH = innerHeight;
  cv.width = VW * DPR; cv.height = VH * DPR;
  cv.style.width = VW + 'px'; cv.style.height = VH + 'px';
  buildStatic();
}
function buildStatic() {
  if (!G.map) return;
  staticLayer = document.createElement('canvas');
  staticLayer.width = G.map.w * DPR; staticLayer.height = G.map.h * DPR;
  const c = staticLayer.getContext('2d'); c.scale(DPR, DPR);
  const bg = c.createRadialGradient(G.map.w / 2, G.map.h / 2, 100, G.map.w / 2, G.map.h / 2, G.map.w * .7);
  bg.addColorStop(0, '#0a1424'); bg.addColorStop(1, '#04060d');
  c.fillStyle = bg; c.fillRect(0, 0, G.map.w, G.map.h);
  c.strokeStyle = 'rgba(45,226,230,.06)'; c.lineWidth = 1;
  for (let x = 0; x <= G.map.w; x += 100) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, G.map.h); c.stroke(); }
  for (let y = 0; y <= G.map.h; y += 100) { c.beginPath(); c.moveTo(0, y); c.lineTo(G.map.w, y); c.stroke(); }
  c.strokeStyle = 'rgba(255,92,225,.05)'; c.beginPath(); c.arc(G.map.w / 2, G.map.h / 2, 260, 0, 7); c.stroke();
  c.beginPath(); c.arc(G.map.w / 2, G.map.h / 2, 420, 0, 7); c.stroke();
  for (const s of G.map.spawns) {
    c.strokeStyle = 'rgba(45,226,230,.18)'; c.lineWidth = 2;
    c.beginPath(); c.arc(s.x, s.y, 22, 0, 7); c.stroke();
    c.beginPath(); c.arc(s.x, s.y, 4, 0, 7); c.stroke();
  }
  for (const w of G.map.walls) {
    c.save();
    c.shadowColor = 'rgba(45,226,230,.55)'; c.shadowBlur = 26;
    c.fillStyle = '#0b1424'; c.fillRect(w.x, w.y, w.w, w.h);
    c.restore();
    c.fillStyle = '#0d1830'; c.fillRect(w.x, w.y, w.w, w.h);
    c.strokeStyle = 'rgba(45,226,230,.7)'; c.lineWidth = 2; c.strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
    c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(w.x + 4, w.y + 4, w.w - 8, 4);
  }
  c.strokeStyle = 'rgba(45,226,230,.5)'; c.lineWidth = 4; c.strokeRect(2, 2, G.map.w - 4, G.map.h - 4);
}
addEventListener('resize', resize);

/* ---------- networking ---------- */
const urlRoom = new URLSearchParams(location.search).get('r');
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const host = location.host || `localhost:${location.port || 3000}`; // file:// fallback
  G.ws = new WebSocket(`${proto}://${location.host}`);
  G.ws.onopen = () => { G.connected = true; $('#connStatus').textContent = 'LINK ESTABLISHED ✓'; };
  G.ws.onclose = () => {
    G.connected = false; $('#connStatus').textContent = 'LINK LOST — RECONNECTING…';
    setTimeout(connect, 1200);
  };
  G.ws.onmessage = e => onMsg(JSON.parse(e.data));
}
const wsSend = m => { if (G.ws && G.ws.readyState === 1) G.ws.send(JSON.stringify(m)); };
function toast(msg) { const t = $('#errToast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), 3200); }
const serverNow = () => performance.now() + (G.stOffset || 0);

function join(create) {
  AU.ensure();
  CFG.name = ($('#nameInput').value || CFG.name || '').trim().slice(0, 14); saveCfg();
  wsSend({ t: 'hello', name: CFG.name || 'HUNTER', code: create ? null : ($('#codeInput').value || urlRoom || '').trim(), sid: G.sid || undefined });
}

function onMsg(m) {
  switch (m.t) {
    case 'welcome':
      G.you = m.you; G.code = m.code; G.host = m.host; G.map = m.map;
      sessionStorage.setItem('lh_sid', m.sid); G.sid = m.sid;
      NAMES.clear(); m.roster.forEach(q => NAMES.set(q.id, { name: q.name, color: q.color }));
      G.phase = m.phase; buildStatic(); resize();
      if (m.phase === 'live') { G.msLeft = m.msLeft; showScreen('game'); document.body.classList.add('playing'); }
      else if (m.phase === 'countdown') { G.cdEnd = m.cdEnd; showScreen('game'); document.body.classList.add('playing'); }
      else showScreen('lobby');
      renderLobby();
      break;
    case 'deny': toast(m.msg); break;
    case 'joined': NAMES.set(m.id, { name: m.name, color: m.color }); if (m.host) G.host = m.host; renderLobby(); break;
    case 'left': NAMES.delete(m.id); renderLobby(); break;
    case 'host': G.host = m.id; renderLobby(); break;
    case 'phase':
      G.phase = m.phase;
      if (m.phase === 'lobby') { showScreen('lobby'); document.body.classList.remove('playing'); renderLobby(); }
      if (m.phase === 'live') { showScreen('game'); document.body.classList.add('playing'); G.epochN = 0; $('#respawnOv').classList.add('hidden'); }
      break;
    case 'start': G.cdEnd = m.at; showScreen('game'); document.body.classList.add('playing'); break;
    case 'epoch':
      G.epochN = m.n;
      if (m.n > 0) { SFX.sync(); $('#syncLabel').classList.remove('flash'); void $('#syncLabel').offsetWidth; $('#syncLabel').classList.add('flash'); G.syncFlash = 1; }
      break;
    case 'snap': onSnap(m); break;
    case 'ev': onEvent(m.ev); break;
    case 'pong': {
      const now = performance.now();
      G.rtt = Math.round(now - m.n);
      G.stOffset = m.st + G.rtt / 2 - now;
      break;
    }
    case 'end': showResults(m); break;
  }
}
function onSnap(s) {
  G.snaps.push(s); if (G.snaps.length > 24) G.snaps.shift();
  G.lastSnap = s; G.phase = s.ph;
  if (s.ph === 'live') G.msLeft = s.ms;
  G.meSnap = s.pl.find(p => p.id === G.you) || null;
}

/* interpolation (100ms render delay) */
function interpState(rt) {
  const S = G.snaps, n = S.length;
  if (!n) return null;
  const toMaps = s => {
    const pl = new Map(), gh = new Map();
    for (const p of s.pl) pl.set(p.id, { ...p });
    for (const g of s.gh) gh.set(g.id, { ...g });
    return { pl, gh };
  };
  if (n === 1 || rt <= S[0].st) return toMaps(S[0]);
  if (rt >= S[n - 1].st) return toMaps(S[n - 1]);
  let a = S[0], b = S[n - 1];
  for (let i = n - 1; i > 0; i--) if (S[i - 1].st <= rt && rt <= S[i].st) { a = S[i - 1]; b = S[i]; break; }
  const t = (rt - a.st) / Math.max(1, b.st - a.st);
  const am = toMaps(a), bm = toMaps(b);
  const out = { pl: new Map(), gh: new Map() };
  for (const [id, p] of bm.pl) {
    const q = am.pl.get(id);
    out.pl.set(id, q ? { ...p, x: lerp(q.x, p.x, t), y: lerp(q.y, p.y, t), a: lerpA(q.a, p.a, t) } : p);
  }
  for (const [id, g] of bm.gh) {
    const q = am.gh.get(id);
    out.gh.set(id, q ? { id, x: lerp(q.x, g.x, t), y: lerp(q.y, g.y, t), a: lerpA(q.a, g.a, t) } : g);
  }
  return out;
}

/* ---------- events → FX ---------- */
function onEvent(ev) {
  const nm = id => (NAMES.get(id) || {}).name || '???';
  switch (ev.k) {
    case 'shot': {
      if (ev.id === G.you) break;  // own tracer drawn instantly on fire
      const ex = ev.x + Math.cos(ev.a) * ev.d, ey = ev.y + Math.sin(ev.a) * ev.d;
      addTracer(ev.x, ev.y, ex, ey, colorOf(ev.id));
      impactFX(ex, ey, colorOf(ev.id));
      break;
    }
    case 'dmg': {
      addText(ev.x, ev.y - 20, '-' + ev.amt, ev.by === G.you ? '#ffe14d' : '#ff4d6d');
      if (ev.by === G.you) { if (CFG.hit) SFX.hit(); markGhostHit(ev.id); }
      if (ev.id === G.you) { G.hurtA = .8; addShake(7); SFX.dmg(); }
      break;
    }
    case 'kill': {
      feed(`${nm(ev.by || 0)} ⚡ busted ${nm(ev.v)}`, ev.by === G.you ? 'var(--cy)' : '#fff');
      burst(ev.x, ev.y, colorOf(ev.v), 26);
      if (ev.by === G.you) { SFX.kill(); banner('ECHO BUSTED'); }
      if (ev.v === G.you) SFX.die();
      break;
    }
    case 'ov': {
      SFX.ov(); addShake(12); G.syncFlash = .6;
      burst(ev.x, ev.y, '#ff5ce1', 34); ringFX(ev.x, ev.y, '#ff5ce1');
      feed(`⚠ LOOP COLLISION — ${nm(ev.a)} × ${nm(ev.b)}`, 'var(--mg)');
      break;
    }
    case 'rs': { ringFX(ev.x, ev.y, colorOf(ev.id)); if (ev.id === G.you) { $('#respawnOv').classList.add('hidden'); SFX.spawn && SFX.spawn(); } break; }
    case 'blk': SFX.blk(); break;
  }
}
const colorOf = id => (NAMES.get(id) || {}).color || '#fff';
function feed(html, col) {
  const d = document.createElement('div'); d.className = 'feedItem'; d.innerHTML = html; d.style.color = col || '#fff';
  const f = $('#feed'); f.prepend(d); while (f.children.length > 5) f.lastChild.remove();
}
function banner(txt) {
  const b = $('#killbanner'); b.textContent = txt; b.classList.remove('hidden');
  clearTimeout(b._h); b._h = setTimeout(() => b.classList.add('hidden'), 900);
}
function markGhostHit(id) { const g = G.ghist.get(id); if (g) g.hitT = performance.now(); }

/* ---------- FX ---------- */
function addShake(a) { if (CFG.shake) G.shake = Math.min(16, G.shake + a); }
function addTracer(x1, y1, x2, y2, col) { G.tracers.push({ x1, y1, x2, y2, t: 0, col }); }
function addText(x, y, txt, col) { G.texts.push({ x, y, txt, col, t: 0 }); }
function burst(x, y, col, n) {
  const N = CFG.q === 'low' ? n >> 1 : n;
  for (let i = 0; i < N; i++) {
    const a = Math.random() * 7, s = 60 + Math.random() * 380;
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .4 + Math.random() * .5, max: .9, size: 1.5 + Math.random() * 3, col, type: 'spark' });
  }
}
function impactFX(x, y, col) { const N = CFG.q === 'low' ? 3 : 7; for (let i = 0; i < N; i++) { const a = Math.random() * 7, s = 40 + Math.random() * 180; G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .25, max: .25, size: 1.5, col, type: 'spark' }); } }
function ringFX(x, y, col) { G.parts.push({ x, y, life: .6, max: .6, size: 10, col, type: 'ring' }); }

/* ---------- input ---------- */
addEventListener('keydown', e => {
  if (e.code === 'Escape') { toggleSettings(); e.preventDefault(); return; }
  if (G.phase !== 'live' && G.phase !== 'countdown' && G.phase !== 'end') return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) e.preventDefault();
  G.keys[e.code] = true;
  if (e.code === 'Tab') $('#board').classList.remove('hidden');
  if (e.code === 'Space') tryDash();
});
addEventListener('keyup', e => { G.keys[e.code] = false; if (e.code === 'Tab') $('#board').classList.add('hidden'); });
addEventListener('blur', () => { G.keys = {}; G.mouse.down = false; });
addEventListener('mousemove', e => { G.mouse.x = e.clientX; G.mouse.y = e.clientY; });
addEventListener('mousedown', e => { AU.ensure(); if (e.button === 0) G.mouse.down = true; });
addEventListener('mouseup', e => { if (e.button === 0) G.mouse.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());

function tryDash() {
  const me = G.me;
  if (me.dashCd > 0 || !G.meSnap || !G.meSnap.al || G.phase !== 'live') return;
  let dx = (G.keys.KeyD || G.keys.ArrowRight ? 1 : 0) - (G.keys.KeyA || G.keys.ArrowLeft ? 1 : 0);
  let dy = (G.keys.KeyS || G.keys.ArrowDown ? 1 : 0) - (G.keys.KeyW || G.keys.ArrowUp ? 1 : 0);
  if (!dx && !dy) { dx = Math.cos(me.aim); dy = Math.sin(me.aim); }
  const d = Math.hypot(dx, dy); dx /= d; dy /= d;
  me.dashT = .16; me.dashDX = dx; me.dashDY = dy; me.dashCd = DASH_CD;
  SFX.dash(); addShake(3);
}
function tryFire() {
  const now = performance.now();
  if (now - G.lastFire < SHOT_CD || !G.meSnap || !G.meSnap.al || G.phase !== 'live') return;
  G.lastFire = now;
  const me = G.me, a = me.aim + (Math.random() - .5) * .035;
  const ox = me.x + Math.cos(a) * 20, oy = me.y + Math.sin(a) * 20;
  const dx = Math.cos(a), dy = Math.sin(a);
  let d = wallDist(ox, oy, dx, dy, 980, G.map.walls);
  const st = interpState(serverNow() - 100);
  if (st) for (const [id, g] of st.gh) {
    if (id === G.you) continue;
    const t = rayCircleDist(ox, oy, dx, dy, g.x, g.y, GHOST_R - 4);
    if (t < d) d = t;
  }
  const ex = ox + dx * d, ey = oy + dy * d;
  addTracer(ox, oy, ex, ey, colorOf(G.you)); impactFX(ex, ey, colorOf(G.you));
  SFX.shoot(); addShake(1.5);
  G.parts.push({ x: ox, y: oy, life: .07, max: .07, size: 9, col: '#fff', type: 'flash' });
  wsSend({ t: 'fire', x: me.x, y: me.y, a, rb: clamp(G.rtt / 2 + 100, 60, 240) });
}

/* ---------- update ---------- */
let last = performance.now();
function update(dt) {
  const me = G.me;
  G.pingAcc += dt; if (G.pingAcc > 2) { G.pingAcc = 0; wsSend({ t: 'ping', n: performance.now() }); }

  const playing = G.phase === 'live';
  const alive = G.meSnap && G.meSnap.al === 1;
  if (playing && alive) {
    let dx = (G.keys.KeyD || G.keys.ArrowRight ? 1 : 0) - (G.keys.KeyA || G.keys.ArrowLeft ? 1 : 0);
    let dy = (G.keys.KeyS || G.keys.ArrowDown ? 1 : 0) - (G.keys.KeyW || G.keys.ArrowUp ? 1 : 0);
    const len = Math.hypot(dx, dy) || 1;
    me.x += dx / len * 300 * dt; me.y += dy / len * 300 * dt;
    if (me.dashT > 0) { me.x += me.dashDX * 950 * dt; me.y += me.dashDY * 950 * dt; me.dashT -= dt;
      if (CFG.q !== 'low') G.parts.push({ x: me.x, y: me.y, life: .3, max: .3, size: 10, col: colorOf(G.you), type: 'dust' }); }
    me.dashCd = Math.max(0, me.dashCd - dt);
    [me.x, me.y] = collideCircle(me.x, me.y, PR, G.map.walls, G.map.w, G.map.h);
    me.aim = Math.atan2(G.mouse.y - VH / 2 - (me.y - G.cam.y), G.mouse.x - VW / 2 - (me.x - G.cam.x));
    G.sendAcc += dt;
    if (G.sendAcc >= .033) { G.sendAcc = 0; wsSend({ t: 'i', x: Math.round(me.x), y: Math.round(me.y), a: +me.aim.toFixed(3) }); }
    if (G.mouse.down) tryFire();
  }

  /* camera */
  const tx = clamp(me.x, VW / 2 - 100, G.map ? G.map.w - VW / 2 + 100 : me.x);
  const ty = clamp(me.y, VH / 2 - 100, G.map ? G.map.h - VH / 2 + 100 : me.y);
  G.cam.x = lerp(G.cam.x, tx, 1 - Math.exp(-8 * dt));
  G.cam.y = lerp(G.cam.y, ty, 1 - Math.exp(-8 * dt));
  G.shake = Math.max(0, G.shake - 40 * dt);
  G.hurtA = Math.max(0, G.hurtA - 2.2 * dt);
  $('#hurt').style.opacity = G.hurtA;
  if (G.syncFlash > 0) { G.syncFlash -= dt * 2; $('#syncflash').style.opacity = Math.max(0, G.syncFlash) * .8; }

  /* fx lifetimes */
  G.parts = G.parts.filter(p => { p.t += dt; p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; if (p.vx) { p.vx *= .92; p.vy *= .92; } return p.t < (p.life || p.max); });
  G.texts = G.texts.filter(p => { p.t += dt; p.y -= 34 * dt; return p.t < .8; });
  G.tracers = G.tracers.filter(p => { p.t += dt; return p.t < .1; });

  /* ghost trails */
  const st = interpState(serverNow() - 100);
  if (st) for (const [id, g] of st.gh) {
    let h = G.ghist.get(id); if (!h) { h = { pts: [], hitT: 0 }; G.ghist.set(id, h); }
    h.pts.push(g.x, g.y); if (h.pts.length > 90) h.pts.splice(0, h.pts.length - 90);
    h.x = g.x; h.y = g.y; h.a = g.a;
  }
  for (const [id] of G.ghist) if (!st || !st.gh.has(id)) G.ghist.delete(id);
  G._st = st;
  updateHUD(dt);
}

function updateHUD(dt) {
  const s = G.lastSnap;
  if (!s) return;
  if (G.phase === 'live') {
    G.msLeft = Math.max(0, G.msLeft - dt * 1000);
    const sec = Math.ceil(G.msLeft / 1000);
    $('#timer').textContent = `${(sec / 60) | 0}:${String(sec % 60).padStart(2, '0')}`;
    const p = s.ep >= 0 ? s.ep / EPOCH_MS : 0;
    $('#ringFg').style.strokeDashoffset = 213.6 * (1 - p);
    $('#clock').classList.toggle('syncing', p > .8);
  }
  if (G.meSnap) {
    const hp = Math.max(0, G.meSnap.hp);
    $('#hpfill').style.width = hp + '%';
    $('#hpnum').textContent = hp;
    document.body.classList.toggle('lowhp', hp <= 30);
    $('#sKills').textContent = G.meSnap.k; $('#sStreak').textContent = G.meSnap.st;
    if (!G.meSnap.al) { $('#respawnOv').classList.remove('hidden'); $('#roTime').textContent = G.meSnap.rt; }
    else $('#respawnOv').classList.add('hidden');
  }
  const dp = 1 - G.me.dashCd / DASH_CD;
  $('#dashFill').style.width = (dp * 100) + '%';
  $('#dashFill').classList.toggle('ready', dp >= 1);
  $('#netinfo').textContent = `${s.pl.length} HUNTERS · ${G.rtt}ms`;

  /* countdown */
  if (G.phase === 'countdown' && G.cdEnd) {
    const left = (G.cdEnd - serverNow()) / 1000;
    const cd = $('#countdown'); cd.classList.remove('hidden');
    if (left > 0) { cd.classList.remove('go'); const n = Math.ceil(left); if (cd.textContent !== String(n)) { cd.textContent = n; SFX.count(); } }
    else { cd.classList.add('go'); cd.textContent = 'HUNT!'; }
  } else $('#countdown').classList.add('hidden');
}

/* ---------- render ---------- */
function render() {
  if (!G.map) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#04060d'; ctx.fillRect(0, 0, VW, VH);
  const sx = (Math.random() - .5) * G.shake, sy = (Math.random() - .5) * G.shake;
  const ox = VW / 2 - G.cam.x + sx, oy = VH / 2 - G.cam.y + sy;
  ctx.save(); ctx.translate(ox, oy);
  if (staticLayer) ctx.drawImage(staticLayer, 0, 0, G.map.w, G.map.h);

  const st = G._st;
  /* ghosts under everything */
  if (st) for (const [id, g] of st.gh) drawGhost(id, g);
  /* tracers */
  ctx.globalCompositeOperation = 'lighter';
  for (const t of G.tracers) {
    const a = 1 - t.t / .1;
    ctx.strokeStyle = rgba(t.col || '#fff', .25 * a); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${.9 * a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  /* live hunters */
  if (st) for (const [id, p] of st.pl) {
    if (id === G.you || !p.al) continue;
    drawHunter(p.x, p.y, p.a, colorOf(id), p.sh);
    tag(p.x, p.y - 28, (NAMES.get(id) || {}).name || '', colorOf(id), 1);
  }
  if (G.meSnap && G.meSnap.al) {
    drawHunter(G.me.x, G.me.y, G.me.aim, colorOf(G.you), G.meSnap.sh);
    tag(G.me.x, G.me.y - 28, 'YOU', colorOf(G.you), 1);
  }
  /* particles */
  for (const p of G.parts) {
    const k = 1 - p.t / (p.life || p.max);
    if (p.type === 'ring') { ctx.strokeStyle = rgba(p.col, k * .9); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - k) * 130, 0, 7); ctx.stroke(); }
    else if (p.type === 'flash') { ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = rgba(p.col, k); ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  }
  /* damage text */
  ctx.font = '700 15px "Chakra Petch",sans-serif'; ctx.textAlign = 'center';
  for (const t of G.texts) { ctx.globalAlpha = 1 - t.t / .8; ctx.fillStyle = t.col; ctx.fillText(t.txt, t.x, t.y); }
  ctx.globalAlpha = 1;
  ctx.restore();

  /* crosshair */
  if (document.body.classList.contains('playing')) {
    const mx = G.mouse.x, my = G.mouse.y, c = G.me.dashCd > 0 ? '#5f7f96' : '#2de2e6';
    ctx.strokeStyle = c; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(mx, my, 9, 0, 7); ctx.stroke();
    ctx.beginPath();
    [[0, -14, 0, -6], [0, 6, 0, 14], [-14, 0, -6, 0], [6, 0, 14, 0]].forEach(l => { ctx.moveTo(mx + l[0], my + l[1]); ctx.lineTo(mx + l[2], my + l[3]); });
    ctx.stroke();
    ctx.fillStyle = c; ctx.fillRect(mx - 1, my - 1, 2, 2);
  }
}
function tag(x, y, txt, col, a) {
  if (!txt) return;
  ctx.font = '600 11px "Chakra Petch",sans-serif'; ctx.textAlign = 'center';
  ctx.globalAlpha = .85 * a; ctx.fillStyle = '#04060d';
  const w = ctx.measureText(txt).width + 10;
  ctx.fillRect(x - w / 2, y - 10, w, 14);
  ctx.fillStyle = col; ctx.fillText(txt, x, y + 1);
  ctx.globalAlpha = 1;
}
function drawHunter(x, y, aim, col, shield) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 6, 14, 8, 0, 0, 7); ctx.fill();
  if (CFG.q !== 'low') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .5; ctx.drawImage(glowSprite(col), -40, -40, 80, 80); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  ctx.save(); ctx.rotate(aim);
  ctx.fillStyle = '#0c1420'; ctx.fillRect(8, -3, 18, 6);
  ctx.fillStyle = col; ctx.fillRect(22, -2, 5, 4);
  ctx.restore();
  const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, 16);
  g.addColorStop(0, '#fff'); g.addColorStop(.35, col); g.addColorStop(1, rgba(col, .25));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, PR, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, PR, 0, 7); ctx.stroke();
  ctx.save(); ctx.rotate(aim); ctx.fillStyle = '#04060d'; ctx.fillRect(5, -4, 7, 8); ctx.restore();
  if (shield) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(0, 0, 23, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}
function drawGhost(id, g) {
  const col = colorOf(id), h = G.ghist.get(id);
  if (h && h.pts.length > 6 && CFG.q !== 'low') {
    ctx.strokeStyle = rgba(col, .12); ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(h.pts[0], h.pts[1]);
    for (let i = 2; i < h.pts.length; i += 2) ctx.lineTo(h.pts[i], h.pts[i + 1]);
    ctx.stroke();
  }
  ctx.save(); ctx.translate(g.x, g.y);
  ctx.globalCompositeOperation = 'lighter';
  if (CFG.q !== 'low') ctx.drawImage(glowSprite(col), -48, -48, 96, 96);
  const flash = h && performance.now() - h.hitT < 120;
  ctx.globalAlpha = flash ? .95 : .55;
  ctx.fillStyle = rgba(col, .22); ctx.beginPath(); ctx.arc(0, 0, PR, 0, 7); ctx.fill();
  ctx.strokeStyle = flash ? '#fff' : rgba(col, .9); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, PR, 0, 7); ctx.stroke();
  ctx.save(); ctx.rotate(g.a || 0); ctx.strokeStyle = rgba(col, .7); ctx.strokeRect(5, -3, 14, 6); ctx.restore();
  ctx.globalAlpha = .18; ctx.strokeStyle = '#fff';
  for (let yy = -10; yy <= 10; yy += 5) { ctx.beginPath(); ctx.moveTo(-13, yy); ctx.lineTo(13, yy); ctx.stroke(); }
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  tag(g.x, g.y - 26, '◃◃ ' + ((NAMES.get(id) || {}).name || ''), col, .8);
}

/* ---------- screens ---------- */
function showScreen(name) {
  $('#menu').classList.toggle('hidden', name !== 'menu');
  $('#lobby').classList.toggle('hidden', name !== 'lobby');
  $('#results').classList.toggle('hidden', name !== 'results');
  $('#hud').classList.toggle('hidden', !(name === 'game' || name === 'results'));
}
function renderLobby() {
  $('#lobbyCode').textContent = G.code;
  const ul = $('#plist'); ul.innerHTML = '';
  if (G.lastSnap) {
    for (const p of G.lastSnap.pl) {
      const n = NAMES.get(p.id) || { name: '?', color: '#fff' };
      const li = document.createElement('li');
      li.innerHTML = `<span class="dot" style="background:${n.color};color:${n.color}"></span>${n.name}${p.id === G.you ? ' (you)' : ''}${p.id === G.host ? '<span class="host">HOST</span>' : ''}`;
      ul.appendChild(li);
    }
    const cnt = G.lastSnap.pl.length;
    $('#lobbyMsg').textContent = `${cnt}/10 HUNTERS · NEED ${Math.max(0, 2 - cnt)} MORE TO START`;
    $('#startBtn').classList.toggle('hidden', !(G.you === G.host && cnt >= 2));
  }
}
function inviteURL() { return `${location.origin}${location.pathname}?r=${G.code}`; }
function copyText(s) {
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(() => toast('COPIED ✓')).catch(() => prompt('Copy invite link:', s));
  else { const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('COPIED ✓'); } catch (e) { prompt('Copy invite link:', s); } ta.remove(); }
}
function showResults(m) {
  showScreen('results'); document.body.classList.remove('playing');
  $('#board').classList.add('hidden');
  const win = m.res[0];
  $('#winnerLine').textContent = m.why ? m.why : `🏆 ${win.name.toUpperCase()} WINS THE LOOP`;
  const tb = $('#rtbody'); tb.innerHTML = '';
  m.res.forEach((r, i) => {
    const tr = document.createElement('tr'); if (r.id === G.you) tr.className = 'me';
    tr.innerHTML = `<td>${i + 1}</td><td>${r.name}</td><td>${r.k}</td><td>${r.d}</td><td>${r.de}</td><td>${r.b}🔥</td>`;
    tb.appendChild(tr);
  });
  $('#rematchBtn').classList.toggle('hidden', G.you !== G.host);
  $('#rematchNote').textContent = G.you === G.host ? '' : 'Waiting for host to rematch…';
  if (!m.why) SFX.win();
}
function toggleSettings(force) {
  const m = $('#settingsModal');
  const show = force !== undefined ? force : m.classList.contains('hidden');
  m.classList.toggle('hidden', !show);
  if (show) { $('#cfgName').value = CFG.name; $('#cfgVol').value = CFG.vol; $('#cfgSfx').value = CFG.sfx; $('#cfgShake').value = CFG.shake; $('#cfgHit').value = CFG.hit; $('#cfgQ').value = CFG.q; }
}

/* ---------- UI wiring ---------- */
$('#createBtn').onclick = () => join(true);
$('#joinBtn').onclick = () => join(false);
$('#codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') join(false); });
$('#nameInput').value = CFG.name;
$('#settingsBtn').onclick = () => { AU.ensure(); toggleSettings(true); };
$('#closeSettings').onclick = () => {
  CFG.name = $('#cfgName').value.trim().slice(0, 14); CFG.vol = +$('#cfgVol').value;
  CFG.sfx = +$('#cfgSfx').value; CFG.shake = +$('#cfgShake').value; CFG.hit = +$('#cfgHit').value;
  const q = $('#cfgQ').value;
  if (q !== CFG.q) { CFG.q = q; resize(); }
  saveCfg(); AU.ensure(); toggleSettings(false); SFX.ui();
};
$('#copyLink').onclick = () => copyText(inviteURL());
$('#startBtn').onclick = () => { SFX.ui(); wsSend({ t: 'start' }); };
$('#rematchBtn').onclick = () => { SFX.ui(); wsSend({ t: 'rematch' }); };
$('#leaveBtn').onclick = () => location.reload();
if (urlRoom) { $('#codeInput').value = urlRoom.toUpperCase(); $('#urlHint').textContent = `INVITE DETECTED → ROOM ${urlRoom.toUpperCase()}. PRESS JOIN.`; }

const TIPS = [
  'Run a predictable loop to bait shots — then break the pattern before the sync.',
  'Your echo re-loops every 10 seconds. Watch the ring.',
  'Steer your loop across an enemy loop — OVERLAP damages you both.',
  'Bullets pass through live hunters. Only echoes bleed.',
  'Dash through choke points right before a LOOP SYNC to fake your path.',
  'You can test solo: open this page in two browser tabs.'
];
let tipI = 0;
setInterval(() => { $('#lobbyTips').textContent = 'TIP ▸ ' + TIPS[tipI++ % TIPS.length]; }, 4000);
$('#lobbyTips').textContent = 'TIP ▸ ' + TIPS[0];

/* ---------- boot ---------- */
resize();
connect();
(function loop(now) {
  requestAnimationFrame(loop);                 // register FIRST — loop can never die
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  try {
    if (G.map) { update(dt); render(); }
  } catch (err) {
    if (!loop._err) { loop._err = true; console.error('LOOP HUNT frame error:', err); }
  }
})(performance.now());