'use strict';
/* ============================================================
   LOOP HUNT — authoritative server
   20Hz sim · rooms · ghost ring-buffers · overlap · invites
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
let WebSocketServer;
try { ({ WebSocketServer } = require('ws')); }
catch (e) { console.error('Missing dependency — run: npm install'); process.exit(1); }

const PORT = process.env.PORT || 3000;

/* ---------- tuning ---------- */
const TICK_MS = 50;            // 20Hz server sim
const EPOCH_MS = 10000;        // loop length (the core mechanic)
const MATCH_MS = 5 * 60 * 1000;
const COUNTDOWN_MS = 4000;
const HP = 100;
const DMG_SHOT = 14;
const DMG_OVERLAP = 12;
const GHOST_R = 26;            // ghost hit radius (generous = fun)
const SHOT_RANGE = 980;
const SHOT_CD = 150;
const RESPAWN_MS = 2500;
const SHIELD_MS = 1500;
const OVERLAP_CD = 1800;
const MIN_P = 2, MAX_P = 10;

/* ---------- arena (sent to clients) ---------- */
const MAP = {
  w: 2200, h: 1400,
  walls: [
    { x: 1020, y: 620, w: 160, h: 160 },
    { x: 480,  y: 300, w: 280, h: 64 }, { x: 1440, y: 1036, w: 280, h: 64 },
    { x: 480,  y: 1036, w: 280, h: 64 }, { x: 1440, y: 300, w: 280, h: 64 },
    { x: 240,  y: 636, w: 64, h: 128 }, { x: 1896, y: 636, w: 64, h: 128 },
    { x: 880,  y: 140, w: 64, h: 160 }, { x: 1256, y: 1100, w: 64, h: 160 }
  ],
  spawns: [
    { x: 120, y: 120 }, { x: 2080, y: 1280 }, { x: 120, y: 1280 }, { x: 2080, y: 120 },
    { x: 1100, y: 90 }, { x: 1100, y: 1310 }, { x: 90, y: 700 }, { x: 2110, y: 700 },
    { x: 600, y: 700 }, { x: 1600, y: 700 }
  ]
};

/* ---------- shared geometry (KEEP IN SYNC WITH game.js) ---------- */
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
function wallDist(ox, oy, dx, dy, max) {
  let d = max;
  for (const w of MAP.walls) { const t = rayRect(ox, oy, dx, dy, w); if (t < d) d = t; }
  return d;
}
function rayCircleDist(ox, oy, dx, dy, cx, cy, rad) {
  const lx = cx - ox, ly = cy - oy;
  const b = lx * dx + ly * dy;
  if (b < 0) return Infinity;
  const d2 = lx * lx + ly * ly - b * b, r2 = rad * rad;
  if (d2 > r2) return Infinity;
  return b - Math.sqrt(r2 - d2);
}

/* ---------- static hosting ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const PUB = path.join(__dirname, 'public');
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(PUB, p));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

/* ---------- rooms ---------- */
const rooms = new Map();
const sessions = new Map();   // sid -> {code,id}  (refresh-proof reconnect)
let uid = 1;
const COLORS = ['#2de2e6', '#ff5ce1', '#7cff6b', '#ffb020', '#7aa2ff', '#ff4d6d', '#c792ff', '#6bffd9', '#f5f5f5', '#ff8a5c'];
const CODECH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newCode() { let c; do { c = ''; for (let i = 0; i < 5; i++) c += CODECH[(Math.random() * CODECH.length) | 0]; } while (rooms.has(c)); return c; }
function makeRoom() { const code = newCode(); const r = { code, players: new Map(), phase: 'lobby', host: null, cdEnd: 0, matchStart: 0, epoch: -1, rec: [new Map(), new Map()], overlapCd: new Map() }; rooms.set(code, r); return r; }
function aliveCount(r) { let n = 0; for (const p of r.players.values()) if (p.alive) n++; return n; }
function spawnFor(r) {
  let best = MAP.spawns[0], bd = -1;
  for (const s of MAP.spawns) {
    let d = Infinity;
    for (const q of r.players.values()) if (q.alive) d = Math.min(d, Math.hypot(q.x - s.x, q.y - s.y));
    if (d > bd) { bd = d; best = s; }
  }
  return best;
}
const R1 = v => Math.round(v * 10) / 10;
const R2 = v => Math.round(v * 100) / 100;

/* ghost = pure function of time → exact lag-comp rewind for free */
function ghostAt(r, p, timeMs) {
  const el = timeMs - r.matchStart;
  if (el < 0) return null;
  const ep = Math.floor(el / EPOCH_MS);
  if (ep < 1) return null;                       // first epoch: still recording
  const arr = r.rec[(ep - 1) & 1].get(p.id);     // replay previous loop
  if (!arr || arr.length < 3) return null;
  const n = arr.length / 3;
  if (n === 1) return { x: arr[0], y: arr[1], a: arr[2] };
  let f = (el - ep * EPOCH_MS) / TICK_MS;
  if (f > n - 1) f = n - 1; if (f < 0) f = 0;
  const i = Math.min(Math.floor(f), n - 2), t = f - i;
  return {
    x: arr[i * 3] + (arr[i * 3 + 3] - arr[i * 3]) * t,
    y: arr[i * 3 + 1] + (arr[i * 3 + 4] - arr[i * 3 + 1]) * t,
    a: arr[i * 3 + 2]
  };
}

function send(ws, m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
function bcast(r, m) { const s = JSON.stringify(m); for (const p of r.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s); }

function hurt(r, src, v, amt, hx, hy) {
  if (!v.alive) return;
  if (Date.now() < v.shieldUntil) { bcast(r, { t: 'ev', ev: { k: 'blk', id: v.id } }); return; }
  v.hp -= amt; v.streak = 0;
  bcast(r, { t: 'ev', ev: { k: 'dmg', id: v.id, amt, x: R1(hx), y: R1(hy), by: src ? src.id : 0 } });
  if (v.hp <= 0) {
    v.hp = 0; v.alive = false; v.deaths++; v.respawnAt = Date.now() + RESPAWN_MS;
    if (src) { src.kills++; src.streak++; src.best = Math.max(src.best, src.streak); }
    bcast(r, { t: 'ev', ev: { k: 'kill', v: v.id, by: src ? src.id : 0, x: R1(v.x), y: R1(v.y) } });
  }
}

function onFire(p, m) {
  if (!p) return;
  const r = p.room, now = Date.now();
  if (r.phase !== 'live' || !p.alive) return;
  if (now - p.lastShot < SHOT_CD - 20) return;
  p.lastShot = now;
  const ox = +m.x, oy = +m.y, a = +m.a, dx = Math.cos(a), dy = Math.sin(a);
  const wd = wallDist(ox, oy, dx, dy, SHOT_RANGE);
  const t = now - Math.max(0, Math.min(240, +m.rb || 120));   // rewind to what shooter saw
  let best = null, bd = wd;
  for (const q of r.players.values()) {
    if (q === p || !q.alive) continue;
    const g = ghostAt(r, q, t);
    if (!g) continue;
    const d = rayCircleDist(ox, oy, dx, dy, g.x, g.y, GHOST_R);
    if (d < bd) { bd = d; best = q; }
  }
  bcast(r, { t: 'ev', ev: { k: 'shot', id: p.id, x: R1(ox), y: R1(oy), a: R2(a), d: R1(bd) } });
  if (best) { p.dmg += DMG_SHOT; hurt(r, p, best, DMG_SHOT, ox + dx * bd, oy + dy * bd); }
}

function startMatch(r) {
  r.phase = 'countdown'; r.cdEnd = Date.now() + COUNTDOWN_MS;
  for (const p of r.players.values()) {
    p.kills = 0; p.deaths = 0; p.dmg = 0; p.streak = 0;
    const s = spawnFor(r);
    p.x = p.tx = s.x; p.y = p.ty = s.y; p.hp = HP; p.alive = true; p.respawnAt = 0;
  }
  bcast(r, { t: 'start', at: r.cdEnd });
}
function endMatch(r, why) {
  r.phase = 'end';
  const res = [...r.players.values()].map(p => ({ id: p.id, name: p.name, k: p.kills, d: p.dmg, de: p.deaths, b: p.best }))
    .sort((a, b) => b.k - a.k || b.d - a.d);
  bcast(r, { t: 'end', res, why: why || null });
}
function toLobby(r) { r.phase = 'lobby'; bcast(r, { t: 'phase', phase: 'lobby' }); }

/* ---------- connections ---------- */
const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  ws.on('message', raw => { let m; try { m = JSON.parse(raw); } catch (e) { return; } handle(ws, m); });
  ws.on('close', () => leave(ws));
  ws.on('error', () => {});
});

function joinRoom(ws, r, name) {
  const id = uid++;
  const s = spawnFor(r);
  const p = { id, ws, name, color: COLORS[(id - 1) % COLORS.length], room: r, x: s.x, y: s.y, tx: s.x, ty: s.y, ta: 0, aim: 0, hp: HP, alive: true, kills: 0, deaths: 0, dmg: 0, streak: 0, best: 0, respawnAt: 0, shieldUntil: 0, lastShot: 0 };
  if (!r.host) r.host = id;
  r.players.set(id, p);
  ws._p = p;
  const sid = 's' + Math.random().toString(36).slice(2, 12);
  sessions.set(sid, { code: r.code, id });
  send(ws, {
    t: 'welcome', you: id, sid, code: r.code, host: r.host, map: MAP, phase: r.phase,
    cdEnd: r.cdEnd, msLeft: r.phase === 'live' ? Math.max(0, MATCH_MS - (Date.now() - r.matchStart)) : 0,
    roster: [...r.players.values()].map(q => ({ id: q.id, name: q.name, color: q.color }))
  });
  bcast(r, { t: 'joined', id, name, color: p.color, host: r.host });
}

function handle(ws, m) {
  switch (m.t) {
    case 'hello': {
      const name = (String(m.name || '').replace(/[^\w\- ]/g, '').trim() || 'HUNTER').slice(0, 14);
      if (m.sid && sessions.has(m.sid)) {
        const s = sessions.get(m.sid), r = rooms.get(s.code);
        if (r && r.players.has(s.id)) {
          const p = r.players.get(s.id);
          p.ws = ws; ws._p = p;
          send(ws, { t: 'welcome', you: p.id, sid: m.sid, code: r.code, host: r.host, map: MAP, phase: r.phase, cdEnd: r.cdEnd, msLeft: r.phase === 'live' ? Math.max(0, MATCH_MS - (Date.now() - r.matchStart)) : 0, roster: [...r.players.values()].map(q => ({ id: q.id, name: q.name, color: q.color })) });
          return;
        }
      }
      let r = null;
      if (m.code) {
        r = rooms.get(String(m.code).toUpperCase().trim());
        if (!r) return send(ws, { t: 'deny', msg: 'Room not found.' });
        if (r.players.size >= MAX_P) return send(ws, { t: 'deny', msg: 'Room is full (10).' });
      } else r = makeRoom();
      joinRoom(ws, r, name);
      break;
    }
    case 'i': { const p = ws._p; if (!p) return; p.tx = +m.x; p.ty = +m.y; p.ta = +m.a; break; }
    case 'fire': onFire(ws._p, m); break;
    case 'ping': send(ws, { t: 'pong', n: m.n, st: Date.now() }); break;
    case 'start': { const p = ws._p, r = p && p.room; if (r && r.host === p.id && r.phase === 'lobby' && r.players.size >= MIN_P) startMatch(r); break; }
    case 'rematch': { const p = ws._p, r = p && p.room; if (r && r.host === p.id && r.phase === 'end') toLobby(r); break; }
  }
}

function leave(ws) {
  const p = ws._p; if (!p) return;
  ws._p = null;
  const r = p.room; if (!r) return;
  r.players.delete(p.id);
  for (const [k, v] of sessions) if (v.id === p.id && v.code === r.code) sessions.delete(k);
  bcast(r, { t: 'left', id: p.id });
  if (r.host === p.id) {
    r.host = r.players.size ? [...r.players.keys()][0] : null;
    if (r.host) bcast(r, { t: 'host', id: r.host });
  }
  if (r.players.size === 0) rooms.delete(r.code);
  else if (r.phase === 'live' && aliveCount(r) < 2) endMatch(r, 'Not enough hunters — match ended.');
  else if (r.phase === 'countdown' && r.players.size < MIN_P) toLobby(r);
}

/* ---------- main tick ---------- */
setInterval(() => {
  const now = Date.now();
  for (const r of [...rooms.values()]) {
    if (r.players.size === 0) continue;

    if (r.phase === 'countdown' && now >= r.cdEnd) {
      r.phase = 'live'; r.matchStart = now; r.epoch = -1;
      r.rec = [new Map(), new Map()]; r.overlapCd.clear();
      for (const p of r.players.values()) {
        const s = spawnFor(r);
        p.x = p.tx = s.x; p.y = p.ty = s.y; p.hp = HP; p.alive = true; p.respawnAt = 0; p.shieldUntil = now + 800;
      }
      bcast(r, { t: 'phase', phase: 'live' });
    }

    if (r.phase === 'live') {
      const el = now - r.matchStart;
      const ep = Math.floor(el / EPOCH_MS);
      if (ep !== r.epoch) { r.epoch = ep; r.rec[ep & 1] = new Map(); bcast(r, { t: 'epoch', n: ep }); }

      for (const p of r.players.values()) {
        if (!p.alive) {
          if (now >= p.respawnAt) {
            const s = spawnFor(r);
            p.x = p.tx = s.x; p.y = p.ty = s.y; p.hp = HP; p.alive = true; p.shieldUntil = now + SHIELD_MS;
            bcast(r, { t: 'ev', ev: { k: 'rs', id: p.id, x: R1(p.x), y: R1(p.y) } });
          }
          continue;
        }
        let dx = p.tx - p.x, dy = p.ty - p.y;
        const d = Math.hypot(dx, dy), maxd = 140;      // sanity clamp per tick
        if (d > maxd) { dx *= maxd / d; dy *= maxd / d; }
        p.x = Math.max(18, Math.min(MAP.w - 18, p.x + dx));
        p.y = Math.max(18, Math.min(MAP.h - 18, p.y + dy));
        p.aim = p.ta;
      }

      /* record this tick into the current loop buffer (x, y, aim per player) */
      const buf = r.rec[ep & 1];
      for (const p of r.players.values()) if (p.alive) {
        let a = buf.get(p.id); if (!a) { a = []; buf.set(p.id, a); }
        a.push(p.x, p.y, p.aim);
      }

      /* GHOST OVERLAP — the bomb twist */
      const ps = [...r.players.values()].filter(p => p.alive);
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const A = ghostAt(r, ps[i], now), B = ghostAt(r, ps[j], now);
        if (!A || !B) continue;
        if (Math.hypot(A.x - B.x, A.y - B.y) < GHOST_R * 2) {
          const key = ps[i].id < ps[j].id ? ps[i].id + ':' + ps[j].id : ps[j].id + ':' + ps[i].id;
          if (now - (r.overlapCd.get(key) || 0) > OVERLAP_CD) {
            r.overlapCd.set(key, now);
            const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
            bcast(r, { t: 'ev', ev: { k: 'ov', a: ps[i].id, b: ps[j].id, x: R1(mx), y: R1(my) } });
            hurt(r, null, ps[i], DMG_OVERLAP, mx, my);
            hurt(r, null, ps[j], DMG_OVERLAP, mx, my);
          }
        }
      }

      if (MATCH_MS - el <= 0) endMatch(r);
    }

    /* snapshot to everyone */
    const players = [], ghosts = [];
    for (const p of r.players.values()) {
      players.push({ id: p.id, x: R1(p.x), y: R1(p.y), a: R2(p.aim), hp: p.hp, al: p.alive ? 1 : 0, k: p.kills, st: p.streak, sh: now < p.shieldUntil ? 1 : 0, rt: p.alive ? 0 : Math.max(0, Math.ceil((p.respawnAt - now) / 1000)) });
      if (r.phase === 'live' && p.alive) { const g = ghostAt(r, p, now); if (g) ghosts.push({ id: p.id, x: R1(g.x), y: R1(g.y), a: R2(g.a) }); }
    }
    const snap = JSON.stringify({ t: 'snap', st: now, ph: r.phase, ms: r.phase === 'live' ? Math.max(0, MATCH_MS - (now - r.matchStart)) : 0, ep: r.phase === 'live' ? (now - r.matchStart) % EPOCH_MS : -1, pl: players, gh: ghosts });
    for (const p of r.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(snap);
  }
}, TICK_MS);

server.listen(PORT, () => {
  console.log('LOOP HUNT server running.');
  console.log(`  → open http://localhost:${PORT} in your browser`);
  console.log(`  → LAN players use http://YOUR_PC_IP:${PORT}`);
});