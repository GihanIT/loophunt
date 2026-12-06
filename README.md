# LOOP HUNT

**You are untouchable. Your past is not.**

LOOP HUNT is an original, browser-based multiplayer sci-fi arena FPS built around one rule: **live bodies cannot be shot — only the echoes they leave behind.**

Every player continuously records their last 10 seconds of movement. Press **E** to commit that recording as a looping holographic ghost. The ghost repeats your route on a shared, server-synchronised clock. Enemies can only damage the ghost, and every hit on the ghost damages you. Read the loop, predict the repeat, and shoot the past.

Built with TypeScript, Three.js and a custom authoritative Node.js/WebSocket server. No game engine, no downloaded art or audio: all geometry, materials, effects, UI, sound and music are generated procedurally in code.

---

## Highlights

- **True temporal combat** — 20 Hz recording, 200-sample / 10-second rolling buffer, server-built immutable loop snapshots, deterministic playback on every client.
- **Two-buffer echo system** — committing waits for the new echo to materialise (~180 ms activation) and has a 2 s cooldown. Your previous echo keeps running until then.
- **Real 2–10 player multiplayer** — room codes, Quick Play matchmaking, shareable invite links, lobby roster, host map selection, ready/start, host migration, rematch and results.
- **Server-authoritative** — movement speed checks, loop ownership/timestamps, fire rate, ammo, reloads, charge, origins, pellet cones, lag-compensated ghost hit detection, damage, eliminations, paradoxes, beacon claims, timers and scores all live on the server. Clients only predict feel and visuals.
- **Four distinct weapons** — Phantom Pulse, Void Reaper, Chrono Shotgun, Rift Railgun — plus the Echo Grenade and Loop Scan.
- **Three original arenas** — Neon Foundry, Orbital Rift, Cryo Vault.
- **5-minute free-for-all** — 10 s movement warm-up, 3 s countdown, respawn after 3 s, 10 s reconstruction before you can commit a fresh echo.
- **Paradox collisions** — overlap two enemy echoes and hold the overlap to damage both owners, once per separation.
- **Rotating temporal beacons** — two active zones, rotated every 24 s; park an echo on one for score.
- **Premium presentation** — holographic ghost shader, procedural map architecture, dynamic bloom, tracers, particles, tailored map palettes, fully procedural WebAudio sound/music and a complete menu/HUD system.
- **Performance profiles** — Low / Medium / High, render-scale slider and adaptive resolution.

---

## Quick start

**Requirements:** Node.js 20+ (tested on Node 24), npm, and a desktop browser with WebGL 2 (Chrome or Edge recommended).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. The Vite dev client proxies `/ws` to the game server on port **3001**.

### Production

```bash
npm run build
npm start
```

Open **http://localhost:3001**. The Node server serves the built `dist/` client, the WebSocket endpoint, `/health`, and `/api/info`.

For a VPS deployment with nginx, Certbot and PM2 (targeting `aunty.skullivy.xyz`), see **[DEPLOY.md](./DEPLOY.md)**.

### Play with friends on your LAN

`npm run dev` already starts Vite with `--host`; the server also listens on all interfaces. The server prints LAN URLs at startup. Share the client URL (dev: port 5173, production: port 3001), create a room, and send the invite link or five-character room code. For internet play, put the Node server behind a reverse proxy with TLS and WebSocket upgrade support.

---

## Controls

| Input | Action |
| --- | --- |
| **W A S D** | Move |
| **Mouse** | Look / aim |
| **Left mouse** | Fire (hold for automatic weapons; hold to charge the railgun) |
| **Right mouse** | Zoom / focused aim |
| **Space** | Jump |
| **Shift** | Sprint |
| **C** | Crouch (hold) |
| **E** | Commit last 10 s as a new looping echo |
| **Q** | Loop Scan — reveal nearby ghosts through walls for 3.5 s |
| **G** | Throw Echo Grenade (max 2, 13 s recharge) |
| **R** | Reload |
| **1–4** | Equip weapon |
| **Tab** | Hold for scoreboard |
| **Esc** | Pause / release mouse |

All settings include sensitivity, invert Y, FOV, graphics profile, render scale, adaptive resolution, FPS display, master/music/SFX volume and fullscreen.

---

## How the loop system works

1. **Record.** The server samples each live player's validated position at 20 Hz into a rolling 200-sample (10 s) buffer.
2. **Commit.** Pressing E asks the server to snapshot the buffer into an immutable loop owned by that player. The server assigns the authoritative activation time; the client never supplies loop contents.
3. **Materialise.** The new echo appears after a short activation delay. The previous echo stays active until the swap, so combat never blanks out.
4. **Replay.** Every client reconstructs the echo locally with the same shared math (`loopPoseAt(loop, serverTime)`), interpolating position and shortest-path yaw on the server-synchronised clock. The last sample holds, then the loop wraps instantly and repeats.
5. **Fight the past.** Hitscan shots are validated on the server against ghost capsules and head spheres at a lag-compensated rewind of up to 150 ms. Live avatars are never part of the hit test. Damage on a ghost is applied to its owner.
6. **Rebuild.** On elimination, a player respawns after 3 s, records privately for 10 s of reconstruction, then automatically materialises a fresh echo.

Paradoxes occur when two enemy echoes overlap deeply and remain together; both owners take damage and earn score, with a 6 s cooldown and a separation requirement. Temporal beacons pay score to active echoes inside the marked zone and rotate their active slots every 24 s.

### Scoring

| Event | Score |
| --- | --- |
| Elimination | **100** |
| Assist (damage within 8 s) | **35** |
| Beacon pulse | **15** |
| Paradox collision | **20** |

Highest score wins when the 5-minute clock ends. Ties are broken by eliminations, then deaths.

---

## Maps

| Map | Layout | Character |
| --- | --- | --- |
| **NEON FOUNDRY** | 60×60 industrial reactor complex, twin catwalks, staircases, machinery | Vertical cross-lanes around a live core |
| **ORBITAL RIFT** | 64×64 station deck, central dais, corner towers, ballistic jump pads | Long sightlines, glass hull, high mobility |
| **CRYO VAULT** | 48×48 enclosed lab, central chamber, four doors, corner labs | Tight chokepoints and short-range prediction duels |

All three are original layouts with spawn sets, beacon slots, jump pads where appropriate, custom lighting/decor and map-specific procedural ambience.

---

## Architecture

```
src/shared/      Deterministic simulation shared by client and server
  constants.ts     Tick/record/combat/gameplay constants
  types.ts         Protocol and state types
  config/          Weapons, grenade, scan, gameplay limits
  temporal/        Loop snapshot, interpolation, cycle math, wire encoding
  sim/             Collision, movement, ray/AABB/sphere/capsule/LOS
  maps/            Map DSL + three map definitions + collider cache
server/          Authoritative game server
  Room.ts          30 Hz match simulation, recording, combat, scoring, phases
  RoomManager.ts   WebSocket sessions, rooms, matchmaking, profile sync
  validation.ts    Untrusted-input sanitisation and anti-cheat checks
  session.ts       Per-player authoritative state
  index.ts         HTTP + static client + WebSocket server
src/client/      Browser game
  core/            Game orchestration, renderer, settings, audio, input
  temporal/        Holographic ghost playback/render
  player/          Movement controller and procedural viewmodel
  world/           Map building, materials, effects, live avatars, menu scene
  net/             WebSocket client and server-clock sync
  ui/              Menus, lobby, HUD, scoreboard, results, settings
```

**Networking:** 30 Hz server simulation, ~20 Hz state snapshots, JSON messages with a compact base64 loop wire format (9 bytes per sample). Clients estimate clock offset via ping/pong and interpolate remote bodies.

**Rendering:** Three.js with instanced map geometry, a world-space panel shader injected into PBR materials, custom additive hologram shaders, pooled tracers/particles, PMREM environment lighting, and a bloom post chain on Medium/High. Low disables the composer for weaker hardware.

**Audio:** A single procedural WebAudio graph with master/music/ambient/SFX buses, positional panners, synthesised weapons, UI, footsteps, map beds and menu music. No audio files are shipped.

---

## Tests and QA

### Unit tests

```bash
npm test           # 32 tests
npm run typecheck
npm run build
```

Unit coverage includes loop interpolation/wrap/cycle/repetition, yaw short-path interpolation, boundary fades, capsule/head ray hits, world raycasts, collision movement/step-up, jump pads, crouch headroom, input sanitisation, movement limits and shot-cone validation.

### Live server scenarios

Start the game server first (`npm run dev:server`), then:

```bash
npm run qa:server
```

This runs five real WebSocket scenarios against port 3001:

- two clients create/join/start, initial echo, re-commit, hit and movement;
- paradox damage/cooldown/separation, live-avatar immunity, elimination, respawn/reconstruction;
- shotgun/railgun/pulse/reload/grenade combat matrix;
- beacon claim scoring and dedupe;
- 10-player capacity, 11th-client rejection and host migration.

### Browser end-to-end tests (real Chrome, real server)

With `npm run dev` running (Vite on 5173, server on 3001):

```bash
npm run qa:browser
```

Covers two-context lobby → match → HUD → echo commit → ghost hit; real mouse/keyboard firing for all four weapons; reload, scan, grenade; pause on pointer-lock loss, settings layering and resume; Quick Play sharing one room; menu/settings persistence, join errors and invite URL; and arena capture screenshots on all three maps.

Additional focused suites (run individually):

```bash
npx tsx scripts/browser-death.ts      # requires server env LOOPHUNT_TEST_HOOKS=1
npx tsx scripts/browser-results.ts    # requires server env LOOPHUNT_MATCH_MS=30000
npm run qa:perf                       # single rendered 1080p client + WS opponent
npm run qa:production                 # build + npm start, then run against :3001
```

Screenshots and logs are written to `test-artifacts/` (git-ignored). The browser scripts launch the local Chrome at the standard Windows path; adjust the `CHROME` constant for another platform.

### QA-only environment flags

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `3001`) |
| `LOOPHUNT_MATCH_MS` | Override match length for fast results testing (minimum 10 s) |
| `LOOPHUNT_TEST_HOOKS=1` | Enables the `debugKill` QA message; elimination still flows through the normal damage/elimination path. Never enable on a public server. |

`window.__LOOPHUNT__` exposes a read/QA API used by the automation scripts (state, ghosts, aim/fire helpers, render info, settings). It is a debugging surface, not a trust boundary.

### Latest verified results

| Suite | Result |
| --- | --- |
| TypeScript `tsc --noEmit` | Clean |
| Unit tests | **32 / 32 passing** |
| Server smoke | **PASS** |
| Paradox / immunity / elimination / recon | **PASS** |
| Combat matrix (4 weapons, reload, grenade) | **PASS** |
| Beacon scoring | **PASS** |
| 10-player room + host migration | **PASS** |
| Two-client browser smoke | **PASS**, 0 console errors |
| Real-input weapons/reload/scan/grenade/pause | **PASS**, 0 console errors |
| Results / rematch / leave | **PASS** |
| Death / respawn / reconstruction HUD | **PASS**, 0 console errors |
| Menu persistence / join error / invite | **PASS** |
| Quick Play same-room | **PASS** |
| Production build served by Node, 2 clients | **PASS**, 0 console errors |

---

## Performance notes

Automated performance tests ran a single rendered client at **1920×1080** on an Intel UHD integrated GPU, with a second headless WebSocket opponent:

| Profile | Average FPS | Adaptive render scale |
| --- | --- | --- |
| Low | ~57 | 0.68 |
| Medium | ~52 | 0.68 |
| High | ~53 | 0.60 |

At 1280×720 with two fully rendered browser clients, the same machine measured roughly 30–47 FPS depending on how much of both scenes was visible. A native, unscaled 60 FPS at 1080p is **not** guaranteed on low-end integrated graphics; adaptive resolution is what keeps frame time bounded. Discrete GPUs should run High comfortably. Scene draw calls are kept low through instancing and pooling, and the Low profile skips bloom, shadows and environment lighting.

---

## Security and authority model

- The server owns recording buffers and builds every `LoopData`; clients cannot submit recorded samples, timestamps or loop ownership.
- Movement is rate-limited and validated; impossible jumps trigger correction.
- Shots validate equipped weapon, fire interval, magazine state, reload state, railgun charge, muzzle-origin tolerance, pellet count and per-pellet cone angle before any raycast.
- Ghost hit boxes are evaluated server-side at a bounded rewind; live players are excluded from weapon hit tests and do not block shots.
- Damage, assists, eliminations, respawn, paradoxes, beacon claims and match results are all server decisions. The server broadcasts confirmation events; clients cannot declare kills.
- Names/colors/map IDs/loadouts are sanitised, message rates are capped, and room/host-only actions are permission-checked.
- Temporary test hooks are disabled unless explicitly enabled with an environment variable.

This is a complete game, not a hardened internet service: it uses in-memory rooms, has no accounts/TLS/rate limiting at the HTTP layer, and should sit behind a reverse proxy if exposed publicly. Traffic is plain WebSocket (`ws://`); the server does not terminate TLS itself.

---

## Known limitations

- **Free-for-all only.** Optional team modes were not implemented.
- **Temporal Distortion Zones** (an optional map feature in the design brief) are not implemented; maps instead use jump pads, verticality and cover.
- **No reconnect.** Refreshing or disconnecting returns you to the menu; the room may migrate host or disband if empty.
- **No bots or spectators.**
- **Desktop-first.** Mouse and keyboard only; no touch or gamepad support.
- **Assists** are credited server-side to score, but the kill feed shows eliminations only.
- **Adaptive resolution** may soften the image on integrated GPUs; raise render scale or pick High on capable hardware.
- Map presentation varies: Orbital Rift is the most polished; Neon Foundry and Cryo Vault have some darker angles.
- The automated results suite uses a 30 s match override, and the death suite uses an env-gated QA elimination hook; both exercise the same production code paths as normal play.

---

## Credits

Designed and implemented for this project. No copyrighted characters, weapons, maps, textures, audio or other assets from commercial games are used. All visual content is generated procedurally in Three.js; all audio is synthesized with the Web Audio API.

Built with [Three.js](https://threejs.org/), [ws](https://github.com/websockets/ws), [Vite](https://vite.dev/), TypeScript, [tsx](https://tsx.is/) and [Playwright](https://playwright.dev/).

See **[DEVLOG.md](./DEVLOG.md)** for the milestone-by-milestone development record, test evidence and remaining work.
