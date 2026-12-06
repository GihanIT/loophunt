# LOOP HUNT

**You are untouchable. Your past is not — and now you cannot tell which is which.**

LOOP HUNT is an original, browser-based multiplayer sci-fi arena FPS built around temporal deception. Every pilot continuously records their last 10 seconds. Press **E** to commit that recording as a looping echo that repeats your route on a shared, server-synchronised clock.

Live pilots and their echoes now use the **same body, colour, material, proportions and movement animation**. There are no enemy nameplates, health bars, trails, rings or echo-only glows. The loop is the only tell.

Only echoes can be damaged, and damage to an echo damages its owner. A shot that passes through a real pilot without hitting an echo inflicts **Phase Backlash** on the shooter. Real pilots are never damaged and bullets pass through them.

The default mode is **Anchor Sync**: you must put your live body and your replay body inside the active Anchor at the same time. Kills are disruption, not the objective. Classic Deathmatch remains available as an optional mode.

Built with TypeScript, Three.js and a custom authoritative Node.js/WebSocket server. No game engine, no downloaded art or audio: all geometry, materials, effects, UI, sound and music are generated procedurally in code.

---

## Highlights

- **Perfect deception** — one shared pilot model for live bodies and echoes; identical solid materials, colour, walking, crouching, jumping, airborne and firing poses. No enemy-facing labels or echo-only effects.
- **True temporal combat** — 20 Hz recording, 200-sample / 10-second rolling buffer, server-built immutable loop snapshots, deterministic playback on every client.
- **Phase Backlash** — shooting a real pilot with no echo hit costs the shooter 12 HP. The shot passes through, the real pilot takes zero damage, and the penalty never awards a kill.
- **Anchor Sync objective** — one active Anchor; both your live body and active echo must remain inside for 2.5 seconds. Opponent presence contests and pauses progress. First to 3 locks wins; time expiry with a tie enters sudden death.
- **Two-buffer echo system** — committing waits for the new echo to enter the arena (~180 ms activation) and has a 2 s cooldown. Your previous echo keeps running until then.
- **Classic Deathmatch** — optional score mode with the original kill/assist/beacon/paradox scoring and rotating beacons.
- **Real 2–10 player multiplayer** — room codes, Quick Play, invite links, lobby mode/map selection, host migration, rematch and results.
- **Server-authoritative** — movement, loop ownership/timestamps, fire rate, ammo, reloads, charge, origins, pellet cones, ghost hits, damage, Phase Backlash, anchor alignment/contests/locks, sudden death and results all run on the server.
- **Four weapons** — Phantom Pulse, Void Reaper, Chrono Shotgun, Rift Railgun — plus Echo Grenade and Loop Scan.
- **Three original arenas** — Neon Foundry, Orbital Rift, Cryo Vault.
- **Paradox events** — overlapping space can produce environmental distortion, lighting ripples and a low paradox tone. These are cosmetic, never change echo playback and never reveal which body is real. Echo-echo paradox damage still exists as a tactical hazard.
- **Premium presentation** — shared solid pilot bodies, procedural map architecture, dynamic bloom, tracers, particles, tailored map palettes, fully procedural WebAudio sound/music and a complete menu/HUD system.
- **Performance profiles** — Low / Medium / High, render-scale slider and adaptive resolution.

---

## Quick start

**Requirements:** Node.js 20.19+ (tested on Node 24), npm, and a desktop browser with WebGL 2 (Chrome or Edge recommended).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/ws` to the game server on port **3001**.

### Production

```bash
npm run build
npm start
```

Open **http://localhost:3001**. The Node server serves the built `dist/` client, the WebSocket endpoint, `/health`, and `/api/info`.

For a VPS deployment with nginx, Certbot and PM2 (targeting `aunty.skullivy.xyz`), see **[DEPLOY.md](./DEPLOY.md)**.

### Play with friends on your LAN

`npm run dev` starts Vite with `--host`; the server listens on all interfaces. Share the client URL (dev 5173, production 3001), create a room, and send the invite link or room code. For internet play, put Node behind a TLS reverse proxy with WebSocket upgrade support.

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
| **Q** | Loop Scan — reveal nearby echoes through walls for 3.5 s |
| **G** | Throw Echo Grenade (max 2, 13 s recharge) |
| **R** | Reload |
| **1–4** | Equip weapon |
| **Tab** | Hold for scoreboard |
| **Esc** | Pause / release mouse |

---

## Anchor Sync — default mode

1. **One Anchor is active.** It uses the glowing nodes placed around each map and shifts to the next node after a successful capture, or every 40 seconds if nobody captures.
2. **Both timelines must align.** Your live body and your active echo must be inside the Anchor simultaneously for **2.5 continuous seconds**. The echo is a replay of your last 10 seconds, so you must record a route through the zone and be present when that replay reaches it.
3. **Contest pauses progress.** If an opponent’s live body or echo enters the zone, all synchronization progress pauses. Leaving the zone, losing your echo or dying resets your progress.
4. **First to 3 locks wins.** If the 5-minute clock expires, the pilot with the most locks wins. A tie starts **sudden death**: the next Anchor capture wins, with a 60-second overtime safety window.
5. **Kills are disruption, not score.** Eliminating an owner removes their echo and costs them position/time. Kills, assists, paradoxes, damage and locks appear in results; kill/assist/beacon/paradox points do not exist in this mode.
6. **Deception matters.** At an Anchor you often see two identical bodies. Shoot the echo to damage and disrupt the owner, or shoot the live body and take Phase Backlash.

### Phase Backlash

- A trigger pull that intersects a real pilot and deals **no echo damage** applies **12 HP** self-damage to the shooter.
- The live pilot takes **zero** damage.
- Bullets still pass through the live body, preserving the rule that live pilots never block shots.
- Shotguns aggregate to one backlash event per trigger pull, not per pellet.
- If any pellet hits an echo, there is no backlash.
- Backlash can eliminate the shooter, but never awards kill credit to anyone.
- Feedback: orange screen pulse, `PHASE BACKLASH` notice, distinct warning sound, physical shake and an immediate health readout.

### Classic Deathmatch — optional

The host can switch the lobby to Classic before launching. Classic retains:

- 5-minute FFA score winner.
- Kill = 100, assist = 35, beacon pulse = 15, paradox = 20.
- Two rotating beacons (24 s).
- Traditional scoreboard and results score column.

Anchor Sync is the default for new and Quick Play rooms.

---

## How the loop system works

1. **Record.** The server samples each live player's validated position at 20 Hz into a rolling 200-sample (10 s) buffer.
2. **Commit.** Pressing E asks the server to snapshot the buffer into an immutable loop owned by that player. The server assigns the authoritative activation time; clients never supply loop contents.
3. **Enter.** The new echo appears after a short activation delay. The previous echo stays active until the swap, so combat never blanks out.
4. **Replay.** Every client reconstructs the echo locally with the shared math (`loopPoseAt(loop, serverTime)`), interpolating position and shortest-path yaw on the server-synchronised clock. The last sample holds, then the loop wraps instantly.
5. **Stay identical.** Recorded flags drive crouch, airborne/jump and firing animation on both the echo and the live body. Echo animation has no random phase or random behavior.
6. **Fight the past.** Hitscan shots are validated server-side against ghost capsules and head spheres at a lag-compensated rewind of up to 150 ms. Live bodies are never damage targets. A live body can trigger Phase Backlash for its shooter.
7. **Rebuild.** On elimination, a player respawns after 3 s, records privately for 10 s of reconstruction, then automatically enters a fresh echo.

**Paradox:** if two enemy echoes overlap deeply and remain together, both owners take damage once per separation (6 s cooldown). When a live body and an opposing echo overlap, the arena emits a cosmetic environmental paradox event: light ripples, particles and a low tone. Echo playback never changes.

---

## Maps

| Map | Layout | Character |
| --- | --- | --- |
| **NEON FOUNDRY** | 60×60 industrial reactor complex, twin catwalks, staircases, machinery | Vertical cross-lanes around a live core |
| **ORBITAL RIFT** | 64×64 station deck, central dais, corner towers, ballistic jump pads | Long sightlines, glass hull, high mobility |
| **CRYO VAULT** | 48×48 enclosed lab, central chamber, four doors, corner labs | Tight chokepoints and short-range prediction duels |

All three are original layouts with spawn sets, Anchor nodes, jump pads where appropriate, custom lighting/decor and map-specific procedural ambience.

---

## Architecture

```
src/shared/      Deterministic simulation shared by client and server
  constants.ts     Tick/record/combat/anchor constants
  types.ts         Protocol and state types
  config/          Weapons, grenade, scan, gameplay limits
  temporal/        Loop snapshot, interpolation, cycle math, wire encoding
  sim/             Collision, movement, ray/AABB/sphere/capsule/LOS
  maps/            Map DSL + three map definitions + collider cache
server/          Authoritative game server
  Room.ts          30 Hz simulation, recording, combat, Anchor Sync, modes
  RoomManager.ts   WebSocket sessions, rooms, matchmaking, profile sync
  validation.ts    Untrusted-input sanitisation and anti-cheat checks
  session.ts       Per-player authoritative state
  index.ts         HTTP + static client + WebSocket server
src/client/      Browser game
  core/            Game orchestration, renderer, settings, audio, input
  temporal/        Echo playback renderer using the shared pilot model
  player/          Movement controller and procedural viewmodel
  world/           PilotModel, map building, materials, effects, live avatars
  net/             WebSocket client and server-clock sync
  ui/              Menus, lobby, HUD, scoreboard, results, settings
```

**Networking:** 30 Hz server simulation, ~20 Hz state snapshots, JSON protocol, compact base64 loop wire format (9 bytes per sample). Clients estimate clock offset via ping/pong and interpolate remote bodies.

**Rendering:** Three.js with instanced map geometry, a world-space panel shader injected into PBR materials, one shared `PilotModel` for live bodies and echoes, pooled tracers/particles, PMREM environment lighting, and a bloom post chain on Medium/High. Low disables the composer for weaker hardware.

**Audio:** A single procedural WebAudio graph with master/music/ambient/SFX buses, positional panners, synthesised weapons, UI, footsteps, map beds, Phase Backlash warning and menu music. No audio files are shipped.

---

## Tests and QA

### Unit tests

```bash
npm test           # 32 tests
npm run typecheck
npm run build
```

Coverage includes loop interpolation/wrap/cycle/repetition, yaw short-path interpolation, boundary fades, capsule/head ray hits, world raycasts, collision movement/step-up, jump pads, crouch headroom, input sanitisation, movement limits and shot-cone validation.

### Live server suites

Start the game server first (`npm run dev:server`), then:

```bash
npm run qa:server
```

This runs six real WebSocket suites against port 3001:

- two clients create/join/start, initial echo, re-commit, hit and movement;
- paradox damage/cooldown/separation, live-avatar immunity, Phase Backlash, elimination, respawn/reconstruction;
- shotgun/railgun/pulse/reload/grenade combat matrix;
- Classic beacon scoring/dedupe;
- **Anchor Sync**: default mode, alignment capture, contested pause, resume, rotation and progress reset;
- 10-player capacity, 11th-client rejection and host migration.

### Browser end-to-end tests (real Chrome, real server)

With `npm run dev` running (Vite 5173, server 3001):

```bash
npm run qa:browser
```

Covers two-context lobby → match → HUD → echo commit → ghost hit; real mouse/keyboard all four weapons; reload, scan, grenade; pause/settings/resume; Quick Play; menu persistence/errors/invite URL; arena captures; default Anchor HUD; no enemy echo labels; owner-only echo marker; identical standard pilot materials; and no combat points in the Anchor scoreboard.

Focused suites:

```bash
npx tsx scripts/browser-death.ts      # default Anchor death/recon; requires LOOPHUNT_TEST_HOOKS=1
npx tsx scripts/browser-results.ts    # Classic results/rematch; requires LOOPHUNT_MATCH_MS=30000
npx tsx scripts/browser-anchor.ts     # real Anchor capture + results; requires LOOPHUNT_MATCH_MS=30000
npx tsx scripts/server-sudden.ts      # sudden-death activation; requires LOOPHUNT_MATCH_MS=30000
npm run qa:perf                       # single rendered 1080p client + WS opponent
npm run qa:production                 # built dist served on :3001, two clients
```

Screenshots/logs go to `test-artifacts/` (git-ignored). Browser scripts launch Chrome from the standard Windows path; adjust `CHROME` for another platform.

### QA-only environment flags

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `3001`) |
| `LOOPHUNT_MATCH_MS` | Override match length for fast results/sudden-death testing (minimum 10 s) |
| `LOOPHUNT_TEST_HOOKS=1` | Enables the `debugKill` QA message; elimination still flows through the normal damage path. Never enable on a public server. |

`window.__LOOPHUNT__` exposes a debugging/QA API used by automation (state, visual audit, echo aim/fire helpers, render info, test movement and settings). It is a debugging surface, not a trust boundary; the server does not trust any message from it.

### Latest verified results

| Suite | Result |
| --- | --- |
| TypeScript `tsc --noEmit` | Clean |
| Unit tests | **32 / 32 passing** |
| Server smoke | **PASS** |
| Paradox / immunity / **Phase Backlash** / elimination / recon | **PASS** |
| Combat matrix (4 weapons, reload, grenade) | **PASS** |
| Classic beacon scoring | **PASS** |
| **Anchor Sync alignment / contest / rotation** | **PASS** |
| 10-player room + host migration | **PASS** |
| Two-client browser smoke | **PASS**, 0 console errors |
| Real-input weapons/reload/scan/grenade/pause | **PASS**, 0 console errors |
| **Visual deception audit** (no enemy labels/rings/trails; owner-only marker) | **PASS** |
| **Lobby mode selection / non-host lock** | **PASS** |
| **Anchor browser capture + anchor results** | **PASS**, 0 console errors |
| Death/recon (Anchor) | **PASS**, 0 console errors |
| Classic results/rematch | **PASS**, 0 console errors |
| Menu persistence/errors/invite | **PASS** |
| Quick Play same room | **PASS** |
| **Sudden death activation** | **PASS** |
| Production build served by Node, 2 clients | **PASS**, 0 console errors |

---

## Performance notes

The automated performance test renders one client at **1920×1080** on an Intel UHD integrated GPU, with a second headless WebSocket opponent. Latest measured results:

| Profile | Average FPS | Adaptive render scale |
| --- | --- | --- |
| Low | ~59.8 | 0.76 |
| Medium | ~56.0 | 0.72 |
| High | ~54.6 | 0.64 |

At 1280×720 with two fully rendered browser clients, expect roughly 30–47 FPS on the same machine. A native unscaled 1080p60 is not guaranteed on low-end integrated graphics; adaptive resolution keeps frame time bounded. Discrete GPUs should run High comfortably. Low skips bloom, shadows and environment lighting.

---

## Security and authority model

- The server owns recording buffers and builds every `LoopData`; clients cannot submit samples, timestamps or loop ownership.
- Movement is rate-limited and validated; impossible jumps trigger correction.
- Shots validate weapon, fire interval, magazine/reload/charge state, muzzle-origin tolerance, pellet count and per-pellet cone before any raycast.
- Echo hitboxes are evaluated server-side at a bounded rewind. Live bodies are never damage targets, but a server-side ray test detects a live-body-only shot and applies Phase Backlash to the shooter.
- Real players can never receive Phase Backlash damage. Shooting an echo never backlashes the shooter. Self-inflicted backlash deaths award no kill or assist credit.
- Anchor progress, contested state, lock counts, rotations and sudden death are computed from server-owned live positions and loops. Clients have no objective-progress message.
- Damage, assists, eliminations, respawns, paradoxes, beacon claims and match results are server decisions.
- Names/colours/map IDs/modes/loadouts are sanitised, message rates are capped and host-only actions are permission-checked.
- QA hooks are disabled unless explicitly enabled by environment variables.

This is a complete friends-scale game, not a hardened internet service: rooms live in memory, there is no account system/TLS termination in Node, and public traffic should sit behind a TLS reverse proxy and request limits. Plain `ws://` is used in local development; production should use `wss://` via nginx.

---

## Known limitations

- **Free-for-all only.** Optional team modes were not implemented.
- **No reconnect.** Refreshing or disconnecting returns you to the menu; host migration handles a departing host, but a dropped player cannot resume.
- **No bots or spectators.**
- **Desktop-first.** Mouse and keyboard only; no touch or gamepad support.
- **Optional Temporal Distortion Zones** from the original brief remain unimplemented; Anchor nodes and jump pads provide the objective/verticality instead.
- **Assists** are credited as a post-match stat but are not a separate kill-feed row.
- **Anchor results tested with a 30 s match override**, not a full 5-minute match; Classic results likewise. The match/sudden-death clocks use the same production path.
- **Death/reconstruction** tested via the env-gated QA elimination hook; the server still uses the normal damage/elimination path.
- **Adaptive resolution** may soften the image on integrated GPUs; raise render scale or pick High on capable hardware.
- Some darker map angles could use another lighting pass.
- The debug API is available to the browser console; the server never trusts it, but it can reveal client-side state to a modified client.

---

## Credits

Designed and implemented for this project. No copyrighted characters, weapons, maps, textures, audio or other assets from commercial games are used. All visuals are generated procedurally in Three.js; all audio is synthesised with the Web Audio API.

Built with [Three.js](https://threejs.org/), [ws](https://github.com/websockets/ws), [Vite](https://vite.dev/), TypeScript, [tsx](https://tsx.is/) and [Playwright](https://playwright.dev/).

See **[DEVLOG.md](./DEVLOG.md)** for the milestone record, test evidence and remaining work.
