# LOOP HUNT — Development Log

**Project:** LOOP HUNT — multiplayer temporal arena FPS
**Repository:** `E:\Projects\GitHub\loophunt`
**Period:** 2026-12-06
**Status:** Feature-complete core game; documented, built and tested. No git commit made yet.

The design brief specified `D:\Projects\GitHub\loophunt`, which did not exist in this environment. The actual workspace at `E:\Projects\GitHub\loophunt` was used instead. It contained only `.gitignore`; all code below was written from scratch.

---

## Milestone 0 — Audit and foundation

### Features
- Confirmed empty repository and chose a no-engine stack: TypeScript, Three.js, Vite, custom Node `ws` server.
- Established strict TypeScript project, Vite aliases, dev scripts and production static serving plan.
- Defined the authoritative networking approach (JSON snapshots at ~20 Hz over WebSocket) instead of a framework, to keep deterministic ghost math shared on both sides.
- Wrote the initial shared constants and protocol types before gameplay code.

### Files
`package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/shared/constants.ts`, `src/shared/types.ts`.

### Tests performed
`npm install`; initial `tsc --noEmit`; Vite boot.

### Results
Stack and build pipeline working.

### Issues
Repo path mismatch (resolved by using the actual workspace).

### Next
Shared simulation, maps and collision.

---

## Milestone 1 — Shared simulation, maps and loop math

### Features
- 30 Hz simulation constants; 20 Hz recording; 10 s / 200-sample loops; 180 ms activation; 2 s commit cooldown; match, respawn and reconstruction timings.
- Deterministic `loopPoseAt(loop, serverTime)` with interpolation, shortest-path yaw, held last sample and instant wrap.
- Compact 9-byte sample wire encoding (`int16` position cm, `uint16` yaw, `uint8` flags) with base64.
- Movement collision (cylinder-ish capsule vs AABBs, step-up, ground probe), world raycasts, sphere/capsule tests and ghost head/torso hit detection.
- Map DSL and three original maps with spawns, beacons, jump pads and collider caching:
  - Neon Foundry (60×60, reactor island, catwalks, stairs, machinery)
  - Orbital Rift (64×64, dais, towers, eight jump pads, long sightlines)
  - Cryo Vault (48×48, enclosed lab, four-door chamber, corner rooms)
- Four weapon configs and grenade/scan tuning in shared config.

### Files
`src/shared/temporal/loopMath.ts`, `encoding.ts`, `src/shared/sim/collision.ts`, `raycast.ts`, `src/shared/maps/*`, `src/shared/config/weapons.ts`, `gameplay.ts`, plus unit tests.

### Tests performed
Unit tests for loop sampling/interpolation/wrap, speed derivation, boundary fade, collision step-up/walls/floors, ray/AABB/sphere/capsule, ghost head vs body, map collider generation.

### Results
All shared tests passing. Found and fixed test expectations that used unrealistic timestamps and large movement steps.

### Next
Authoritative server and room lifecycle.

---

## Milestone 2 — Authoritative server, rooms and networking

### Features
- WebSocket server with hello/profile, create/join/quick-play, five-character room codes, 10-player cap, unique colors, ready/start and host migration.
- Room state machine: lobby → countdown (3 s) → warmup (10 s) → active (5 min) → results.
- 30 Hz simulation and ~20 Hz snapshots; state tuples plus dedicated loop, shot, hit-confirm, hurt, elimination, paradox, beacon, scan, grenade/explosion, results and room events.
- Server-side movement validation, rate limiting, input sanitisation and authoritative player state.
- Static production serving, `/health`, `/api/info`, SPA fallback, heartbeat and graceful shutdown.
- Protocol clean-up (renamed an inappropriate placeholder type to `HelloOkMessage`).

### Files
`server/index.ts`, `RoomManager.ts`, `Room.ts`, `session.ts`, `validation.ts`, `src/shared/types.ts`.

### Tests performed
Two-client server smoke (create/join/start, initial loops, commit, fire, damage, movement); validation tests for names, colors, room codes, RTT and movement.

### Results
Two clients complete a full lobby → warmup → active flow against the server and exchange validated combat events.

### Issues / fixes
- Stale test snapshots initially mismatched warmup vs active state; tests were corrected to wait for explicit timestamps/phases.
- Added corrections for impossible movement instead of silently accepting it.

### Next
Full temporal recording/commit/ghost system.

---

## Milestone 3 — Temporal recording, commit and echo playback

### Features
- Server samples validated positions into a rolling 200-sample buffer every 50 ms.
- **E** commit snapshots the buffer into immutable `LoopData` with an authoritative `startTime`; clients never build or owner-stamp loops.
- Two-buffer behaviour: old echo remains targetable until the new echo activates (180 ms), then swaps; 2 s cooldown.
- Initial echo auto-materialises at match start; on respawn a fresh echo auto-materialises after 10 s reconstruction.
- Client decodes loops and reconstructs every ghost locally with the shared server-clock math; remote ping/pong offset estimation.
- Custom holographic ghost rendering: additive rim/scanline/dissolve shader, humanoid parts, chest core, foot ring, name, health bar, trail, materialisation and death dissolve.
- Loop boundary effects, last-sample hold and seamless repeat.

### Files
`server/Room.ts`, `src/shared/temporal/*`, `src/client/temporal/GhostController.ts`, `src/client/net/NetworkClient.ts`, `src/client/core/Game.ts`.

### Tests performed
Loop unit tests; server scenario for initial echo, commit and loop ownership; browser smoke that commits a new loop via E and inspects/hits the echo.

### Results
Echo materialises, loops repeatedly, remains damageable and is rendered identically on both clients. Commit cooldown and ownership enforced by the server.

### Issues / fixes
- Browser message ordering initially confused test expectations around which loop was active; fixed by keying assertions to loop IDs and activation times.
- Ghost name/health labels overlapped live-player labels; labels were simplified and live labels suppressed within 4 m of their own echo.

### Next
Combat systems, paradoxes, beacons and elimination.

---

## Milestone 4 — Combat, weapons, paradox, beacons and elimination

### Features
- Four weapons with distinct roles and server validation:
  - **Phantom Pulse** — 17 dmg, 2× head, 110 ms, 30 mag.
  - **Void Reaper** — 11 dmg, 1.75× head, 64 ms, 42 mag.
  - **Chrono Shotgun** — 12 pellets × 11 dmg, 900 ms, 6 mag.
  - **Rift Railgun** — 85 dmg, 820 ms charge, 1.35 s cycle, 4 mag, near-zero spread.
- Echo Grenade: ballistic bounce physics, 1.65 s fuse, LOS-aware radial damage, 2 max, 13 s recharge.
- Loop Scan (Q): 14 s cooldown, 3.5 s reveal, 42 m, through-wall highlight.
- Server lag-compensated hitscan (`rtt/2`, capped 150 ms) against ghosts only; wall occlusion; head/body multipliers; per-target pellet aggregation.
- Fire-rate, ammo, reload, railgun charge and muzzle-origin validation; clients cannot report kills or damage.
- Paradox pairs: LOS, separation requirement, 6 s cooldown, 14 damage to both owners, +20 score.
- Rotating beacons: 2 active slots, 24 s rotation, ghost-only proximity, +15 per beacon per loop cycle with claim dedupe.
- Elimination/respawn/reconstruction: 3 s death, 10 s private recording, automatic fresh echo; killer +100; assists +35 within 8 s.
- 5-minute results, rematch, return to lobby, host migration.

### Files
`server/Room.ts`, `server/validation.ts`, `src/shared/config/*`, `src/client/core/Game.ts`, `src/client/world/Effects.ts`, `src/client/player/ViewModel.ts`.

### Tests performed
Server scenarios for paradox damage/cooldown/no-retrigger, live-player immunity and elimination/respawn; combat matrix for all four weapons, rapid-fire rejection, reload lock/refill, shotgun kill and grenade damage; beacon scoring/dedupe; 10-player capacity and host migration.

### Results
All scenarios **PASS**. Live avatars take no weapon damage. A pulse shot reporting a hit on a live body produces no damage.

### Issues / fixes
- **Railgun never fired from real input:** the client sent `charge: false` before the shot, wiping server charge state. Fixed by sending the shot first and only cancelling charge if firing failed. Confirmed by real-input test (ammo 4 → 3).
- Orbital Rift spawn sightlines were blocked by decorative hazard barriers; barriers were removed/repositioned after hit-composition screenshots.

### Next
Client game feel, visuals and audio.

---

## Milestone 5 — Client game feel, graphics, audio and HUD

### Features
- First-person controller: acceleration/friction, sprint/crouch/jump, coyote time, jump buffering, jump pads, camera bob, landing dip, shake and footstep events.
- Procedural viewmodels and hands for all four weapons, recoil spring, reload animation, weapon switching, muzzle flash, railgun charge glow; tuned size/material/lighting over several screenshot passes.
- Full HUD: timer, ranking, kill feed, crosshair/hitmarker, health, abilities, loop/commit ring, ammo/weapon slots, reload/charge, recon banner, death overlay, toasts, notices, scoreboard, pause and results.
- Menu scene: animated holographic map, orbital rings, grid floor, debris and particle field.
- Procedural WebAudio: weapon/reload/hit/hurt/elimination/paradox/beacon/scan/grenade/explosion/footstep/UI sounds, positional panning, ambient map beds and generated menu music; separate volume buses.
- Map building with instanced geometry, PBR style materials and injected world-space panel shader, hazard stripes, glass, emissive styles, sky/planet/starfield, map-specific reactor/command/cryo dressing, beacon and jump-pad visuals, environmental particles.
- Effects: pooled tracers, flashes, rings, shader particles, explosions, paradox pulses, elimination bursts, scan waves, reconstructions.
- Live avatars rendered as semi-transparent phase-shifted bodies with labels.
- Three quality profiles, adaptive resolution, PMREM environment, bloom chain, resolution/FPS overlay.

### Files
`src/client/core/Renderer.ts`, `AudioManager.ts`, `InputManager.ts`, `Settings.ts`, `Game.ts`, `src/client/player/*`, `src/client/world/*`, `src/client/ui/HUD.ts`, `styles.css`, `src/client/main.ts`.

### Tests performed
Repeated hardware-GPU Playwright capture at 1366×768 and 1920×1080; real-input weapon test; in-game screenshots of HUD/pause/death/results; menu and lobby screenshots.

### Results
HUD and menus render correctly; all four weapon models visible; ghost readability improved; audio initialises on first gesture; hardware WebGL rendering is artifact-free.

### Issues / fixes
- **HUD initially invisible:** `HUD.root` pointed at the layer wrapper while the inner `#hud-root` remained hidden. Fixed to target the inner root, which resolved the early browser smoke failures.
- **Black triangular artifacts / quality-switch crash:** reproduced only under SwiftShader bloom. Confirmed with a GPU-check script that the machine exposes Intel UHD hardware WebGL; hardware rendering is clean. Removed mid-match whole-map rebuild on quality changes and kept bloom only on Medium/High.
- **Overexposed bloom:** exposure 1.15 → 1.0, bloom strength reduced and threshold raised, emissive intensities/point lights rebalanced, then per-map fill lights added.
- **Cryo core too dark** after material switch; changed to energy material and added shell/beam/rings/lights.
- **Death overlay hidden by center notice:** HUD now suppresses notices while dead.
- **Loadout badge overlapped stats:** repositioned.

### Next
Multiplayer UX, settings and room flows.

---

## Milestone 6 — Menus, lobby, settings and match UX

### Features
- Main menu (Play/Create/Join/Quick Play/Maps/How To/ Settings), persistent callsign/color/loadout, connection overlay and invite-link banner.
- Lobby: room code and copy button, share link, roster with colors/ready state, host map selection, host-only start, ready toggle, leave.
- Loadout: weapon selection with stats, 10 colors, name validation and preview.
- Maps and How To pages.
- Pause → Settings layering, resume with pointer-lock recapture, leave match.
- Settings: sensitivity, invert Y, FOV, quality profile, render scale, adaptive resolution, FPS, volumes, fullscreen; persisted to localStorage and applied live where safe.
- Results: winner, score table, rematch (host only), back to lobby, leave.
- Quick Play joins a public room; room codes share across URLs.
- Disconnect cleanup, host migration, room disband when empty.

### Files
`src/client/ui/MenuUI.ts`, `UIManager.ts`, `HUD.ts`, `styles.css`, `src/client/core/Game.ts`, `Settings.ts`, `server/RoomManager.ts`, `Room.ts`.

### Tests performed
Browser menu test (settings/loadout persistence, invalid join code, invite URL), quick-play two-client test, results/rematch/leave test, pause/settings/resume test, death/recon test.

### Results
All **PASS**, 0 console errors. Both quick-play clients share one room code. Rematch only enabled for host.

### Issues / fixes
- Settings modal test waited for visibility when it needed hidden state; fixed test.
- Test init script cleared localStorage every load; switched to a one-time sessionStorage marker.
- `localStorage` settings from one test leaked callsigns into others; introduced explicit per-test profiles.

### Next
Hardening, exhaustive QA and performance.

---

## Milestone 7 — Hardening, QA and performance

### Features
- Anti-cheat and authority pass across movement, loops, shots, reloads, charge, damage, eliminations, paradox and beacons.
- Env-gated QA hooks (`LOOPHUNT_TEST_HOOKS`, `LOOPHUNT_MATCH_MS`) that exercise production code paths.
- QA script suite: server smoke/scenarios/combat/beacon/10-player; browser smoke/features/menu/quickplay/maps/death/results/perf/production; GPU check and isolation helpers.
- Resource hygiene: shared PMREM target, tracked beacon label resources, HUD DOM lookup cache, shortened ghost trails.
- Final visual pass on menus, loadout badge, live/ghost labels.

### Files
`scripts/*`, `server/validation.ts`, `Room.ts`, `src/client/core/Renderer.ts`, `HUD.ts`, `GhostController.ts`, `styles.css`.

### Tests performed and actual results
| Test | Command / method | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | Clean |
| Unit tests | `npm test` | **32/32 pass** |
| Production build | `npm run build` | 776 KB JS (≈205 KB gzip), 55 KB CSS |
| Server smoke | `npx tsx scripts/server-smoke.ts` | **PASS** |
| Server scenarios | `npx tsx scripts/server-scenarios.ts` | **PASS** |
| Combat matrix | `npx tsx scripts/server-combat.ts` | **PASS** |
| Beacon scoring | `npx tsx scripts/server-beacon.ts` | **PASS** |
| 10-player/host migration | `npx tsx scripts/server-10p.ts` | **PASS** |
| Two-client browser smoke | `npx tsx scripts/browser-smoke.ts` | **PASS**, 0 errors |
| Real-input features | `npx tsx scripts/browser-features.ts` | **PASS**, 0 errors (pulse/reaper/shotgun/railgun, reload, scan, grenade, pause/settings/resume) |
| Results/rematch | `npx tsx scripts/browser-results.ts` (30 s match) | **PASS**, 0 errors |
| Death/recon | `npx tsx scripts/browser-death.ts` (QA hook) | **PASS**, 0 errors |
| Menu persistence/errors | `npx tsx scripts/browser-menu.ts` | **PASS** |
| Quick Play same room | `npx tsx scripts/browser-quickplay.ts` | **PASS** |
| Single-client performance | `npx tsx scripts/browser-perf.ts` | Low ~57 FPS, Medium ~52, High ~53 at 1080p with adaptive scaling |
| Production server + 2 clients | `npx tsx scripts/browser-production.ts` | **PASS**, 0 console errors |

### Results
All automated suites passed on the final code. The performance test targets a low-end Intel UHD integrated GPU; native unscaled 1080p60 was not reached there (adaptive render scale 0.60–0.68). Two simultaneously rendered 720p clients measured ~30–47 FPS on the same machine.

### Remaining issues at this milestone
- Optional Temporal Distortion Zones not implemented.
- Team modes not implemented (FFA only).
- Assists credited but no dedicated assist feed row.
- Escape-to-pause is tested through the same pointer-lock-loss path, because synthetic headless Escape does not release pointer lock reliably.
- Results/rematch tested with a 30 s match override, not by waiting out a full 5-minute match.
- Death/reconstruction tested through an env-gated QA elimination hook (normal damage path).
- Modest visual polish gaps in darker corridors of Neon Foundry/Cryo Vault.
- No reconnect, bots, spectators, touch or gamepad support.

### Next
Documentation and final cleanup.

---

## Milestone 8 — Documentation and final verification

### Features
- Added `README.md` (overview, controls, architecture, authority model, testing, performance, limitations).
- Added this `DEVLOG.md`.
- Added QA npm scripts; fixed the unit-test runner list; added loop-repetition, jump-pad and crouch-headroom tests.
- Ignored local `test-artifacts/`.
- Re-ran the complete unit suite and extended real-input browser test (pause on pointer-lock loss, settings layering, resume).

### Files
`README.md`, `DEVLOG.md`, `package.json`, `.gitignore`, `src/shared/temporal/loopMath.test.ts`, `src/client/player/PlayerController.test.ts`, `server/validation.test.ts`, `scripts/browser-features.ts`.

### Tests performed
`npm test` after additions; `npm run typecheck`; `npm run build`; extended `browser-features.ts`.

### Results
- Unit tests **32/32 pass**.
- Browser feature suite **PASS** with 0 console errors, including pause → settings → close → resume.
- Build and typecheck clean.

### Remaining issues
As listed under Milestone 7. In addition, the repository has not been committed; the working tree contains the full implementation.

### Next
Optional polish (visual pass on Foundry/Cryo lighting, assist feed, reconnect), then commit/release when requested.

---

## Design decisions worth recording

1. **Custom authoritative server rather than a game framework.** Ghost playback must be bit-for-bit deterministic on client and server. A small shared math module and explicit protocol gave direct control over timestamps, ownership and validation.
2. **Server-built loops only.** Clients send current input and a commit request; the server snapshots its own validated recording. This makes fabricated recordings and impossible teleportation structurally difficult, and makes loop ownership inherent.
3. **Live players are ghosts' owners, not hitboxes.** Weapon rays only ever test ghost capsules and world geometry. This is enforced in one server function so there is no path for ordinary weapon damage to hit a body.
4. **Echoes render locally from shared math.** Only loops + clock sync go over the wire; each client interpolates. This keeps bandwidth low and motion smooth.
5. **Procedural everything.** No external art/audio avoids licensing risk and keeps the build self-contained, at the cost of visual fidelity and some authored polish.
6. **Adaptive resolution over fixed 60 FPS.** On integrated GPUs, dynamic render scale keeps the game playable; the HUD/menus remain native resolution.

## Planned but intentionally omitted

- **Temporal Distortion Zones** (optional brief item) — maps use jump pads, verticality and cover instead.
- **Team modes** (optional brief item) — the scoring, respawn and results systems are FFA-shaped.
- **Progression/accounts/cosmetics** — out of scope for the core brief.
- **Bots/spectator/reconnect** — not required for the deliverable; reconnect would be the first post-release networking addition.

## Reproduction environment

- Windows 10 Pro, Node 24, Chrome (hardware WebGL via Intel UHD integrated GPU).
- Dev: Vite 8 on 5173, game server on 3001 via `/ws` proxy.
- Production: `vite build` then `tsx server/index.ts` serving `dist/` on 3001.
- No external services, databases or asset downloads at runtime.

---

# Phase 2 — Perfect Deception, Phase Backlash and Anchor Sync

**Date:** 2026-12-06
**Status:** Implemented, built and tested in real two-client browser and WebSocket sessions.

## Features implemented

### Identical live and echo bodies
- Added a shared `PilotModel` used by both `LiveAvatars` and `GhostController`: same geometry, proportions, colour trim, solid materials, visibility and animation language.
- Removed all enemy-facing identification: no nameplates, health bars, foot rings, trails, glows, additive hologram shader, echo-only materialisation or dissolve effects.
- Kept owner-only echo identification: a small `YOUR ECHO` label visible only to its owner, plus the owner's own HUD health/echo readouts.
- Live and echo animation now uses recorded flags for crouch, airborne/jump, sprint/firing-ready poses and walk speed. Echo animation derives its walk phase from loop time/speed; no random echo animation or path.
- Added a `FIRING` flag to the player input flags so both live and echo bodies perform the same firing pose.
- QA visual audit confirms enemy echoes have no owner label/ring/trail, live avatars have no nameplate, and both use `MeshStandardMaterial`.

### Phase Backlash
- Server ray-tests live player bodies in addition to echoes.
- If a trigger pull intersects a live body and does not damage any echo, the shooter takes 12 HP self-damage.
- Live bodies remain non-blocking; bullets pass through and can still hit an echo behind.
- If any pellet hits an echo, no backlash is applied.
- Shotguns aggregate to one backlash event per trigger pull.
- Backlash can kill the shooter but never increments a killer's kills/score or generates assist credit.
- Server-authoritative: victim health is never modified by this path.
- Client feedback: orange screen pulse, `PHASE BACKLASH` notice/toast, warning sound, camera shake and immediate health update.
- Backlash message is sent only to the shooter.

### Anchor Sync — default game mode
- Added mode selection to the lobby (`ANCHOR SYNC` default, `CLASSIC` optional), host-only.
- Server tracks one active Anchor, its rotation time, contested state, per-player progress, lock counts and sudden death.
- A player can capture only while their server-owned live body and active echo are both inside the Anchor. The alignment must hold continuously for 2.5 seconds.
- Opponent live bodies or echoes in the zone pause all relevant progress; leaving, losing the echo or dying resets it.
- Captures reset progress and rotate the Anchor; a 40-second fallback rotation also resets progress.
- First to 3 locks ends the match. At time expiry, the unique lock leader wins; a tie enters sudden death (next lock wins, 60-second safety window).
- Anchor progress and captures are fully server-computed; no client progress messages exist.
- Anchor HUD panel shows alignment progress, contested state and lock count; ranking and scoreboard are ordered by locks. Combat statistics are kept out of the in-match scoreboard in Anchor mode.
- Anchor results show locks, kills, deaths, damage and other post-match stats; no points. Winner title is `TIMELINE STABILISED`.
- Classic Deathmatch remains available with the original score/beacon/paradox behavior.

### Paradox Events
- Added a server-side environmental overlap check: when a live body and an opposing echo occupy the same small space, a cosmetic `paradoxEvent` is broadcast with position/radius/seed only.
- Client adds rings, particles, transient violet/cyan point lights, a subtle screen tint and a low paradox tone.
- Environmental events do not damage, do not alter echo playback, and do not identify which body is real. Global cooldown is 22 seconds.
- Existing echo-echo paradox collision damage remains as a tactical hazard; its score is classic-only.

### Scoring and UI
- Anchor mode removes kill/assist/beacon/paradox points from the match.
- Kill feed remains informational (`ECHO SHATTERED` / death feed) without point rewards.
- Health, timer, Anchor progress, lock counts and objective status are primary HUD elements.
- Results are mode-aware for Anchor and Classic.
- Menu/how-to/lobby copy updated for the deception, Backlash, Anchor rules and mode selection.
- Shared protocol/types extended with game mode, anchor state, locks, backlash and paradox-event messages.

## Files changed

- Shared: `src/shared/constants.ts`, `types.ts`, `sim/raycast.ts`.
- Server: `server/Room.ts`, `server/session.ts`, `server/validation.ts`.
- Client: `src/client/world/PilotModel.ts` (new), `LiveAvatars.ts`, `src/client/temporal/GhostController.ts`, `core/Game.ts`, `player/PlayerController.ts`, `ui/HUD.ts`, `ui/MenuUI.ts`, `core/AudioManager.ts`, `world/Effects.ts`, `styles.css`.
- Tests/QA: `scripts/server-anchor.ts` (new), `scripts/server-sudden.ts` (new), `scripts/browser-anchor.ts` (new), `scripts/server-scenarios.ts`, `scripts/server-beacon.ts`, `scripts/browser-features.ts`, `scripts/browser-death.ts`, `scripts/browser-results.ts`, `package.json`.
- Docs: `README.md`, `DEVLOG.md`.

## Tests performed and actual results

| Test | Method | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | Clean |
| Unit tests | `npm test` | **32/32 passing** |
| Server smoke | `scripts/server-smoke.ts` | PASS |
| Scenarios + Phase Backlash | `scripts/server-scenarios.ts` (classic scoring) | PASS; live-body shot produced no ghost hit, shooter 86→74, live victim stayed 86, elimination/respawn still pass |
| Combat matrix | `scripts/server-combat.ts` | PASS |
| Classic beacon scoring | `scripts/server-beacon.ts` | PASS |
| Anchor Sync | `scripts/server-anchor.ts` | PASS; default anchor, 1.0s progress start, contested progress paused at 2334ms, resumed and captured, anchor rotated, progress reset |
| Paradox event | within `server-anchor.ts` | PASS; live+echo overlap emitted a cosmetic event and dealt no damage |
| Sudden death | `scripts/server-sudden.ts` with 30s match | PASS; 0-0 time expiry entered sudden death with 60s clock |
| 10-player/host migration | `scripts/server-10p.ts` | PASS |
| Two-client browser smoke | `scripts/browser-smoke.ts` | PASS, 0 errors |
| Real-input features + visual audit + mode UI | `scripts/browser-features.ts` | PASS, 0 errors; default Anchor, owner-only self label, no enemy label/trail/ring, both standard materials, Anchor scoreboard has LOCKS only, host/non-host mode lock verified |
| Anchor capture + results browser | `scripts/browser-anchor.ts` with 30s match | PASS, 0 errors; A captured 1 anchor and reached `YOU STABILISED THE TIMELINE`, no PTS/SCORE in anchor results |
| Death/recon (Anchor) | `scripts/browser-death.ts` with test hook | PASS, 0 errors; deaths 1, kills 1, score 0 |
| Classic results/rematch | `scripts/browser-results.ts` with 30s match + classic mode | PASS, 0 errors |
| Menu persistence/invite/errors | `scripts/browser-menu.ts` | PASS, 0 errors |
| Performance | `scripts/browser-perf.ts` on Intel UHD 1080p | Low ~59.8 FPS @0.76, Medium ~56.0 @0.72, High ~54.6 @0.64 |

## Remaining issues

- First-to-3 was implemented but the browser flow was validated with one capture and a time-expiry victory; a full three-capture match was not automated.
- 40-second fallback Anchor rotation and lock-driven rotation after a capture were exercised for capture rotation; fallback rotation was not separately timed in an automated test.
- Echo destruction resetting an in-progress Anchor sync is implemented but not isolated in an automated test.
- Backlash lethal self-elimination and shotgun one-event aggregation are implemented but not isolated end-to-end tests yet.
- No reconnect, teams, bots, spectators or matchmaking queues.
- The debug QA API remains available in built clients; the server never trusts it, but it can reveal client state to a modified client.
- Results use a 30 s match override for automation; the default 5-minute match clock shares the same path but was not waited out.
- The current working tree has no commit.

## Next milestone

Optional production-hardening pass: gate the debug API in production builds, add reconnect/session recovery, add isolated tests for lethal backlash and the 3-lock win, time a full 5-minute anchor match, and do another performance/lighting pass.

---

# Stage 2 — M3 and M4 (2026-12-11)

## M3 — Minimap/HUD completion

Implemented after explicit user approval:

- `PageUp`/`PageDown` floor browsing with a 6 s manual window, auto-follow, `MANUAL`/▲/▼ indicators and tactical-map column highlight.
- Derived floor links: stair clusters from authored `grating` stair geometry, jump-pad links from launch apex, cross-floor portal links from room floors. Ladder/pad/door glyphs on the small map; dashed inter-level connectors on the tactical map.
- Anchor Sync anchor marker with contested ring; Classic active beacon diamonds with owner-claim fill.
- Tactical map five-entry legend and responsive canvas sizing (fits 1280×720 and 1920×1080).
- Minimap size (168/204/248 px), visibility toggle and default/high-contrast/colourblind-safe palettes, applied live from a new `HUD & MINIMAP` settings section.
- Team-ready `team`/`allies` hooks exist but are never populated in V1 FFA; no enemy data is passed to the minimap.
- New `src/client/ui/minimapMath.ts` + unit tests and `scripts/browser-m3.ts` (`qa:m3`).

Tests performed and actual results:

| Test | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` | **69/69 passing**; asset manifest valid |
| `npm run build` | 910.74 kB JS / 236.52 kB gzip; 62.43 kB CSS |
| `npm run qa:m3` | **PASS**, 0 console errors (Classic objectives, floor switching, legend, 720p/1080p fit, settings) |
| `npm run qa:m1`, `npm run qa:m2` | **PASS** (all seven maps) |
| Browser quickplay, production | **PASS**, 0 console errors |
| Foundry 1080p Intel UHD Low | **60.00 avg / 58.1 1% low / 0.75 scale**; Medium 54.04 / High 52.31 |

## M4 — Host-leave room close and version handshake

Implemented after explicit user approval:

- Removed in-server host migration. `Room.closeRoom()` sends `roomClosed` to remaining pilots, detaches them, clears host/readiness state, stops the timer and removes the room. Explicit leave, disconnect and terminated sockets use the same path.
- Client returns to the menu with the close reason, keeps its WebSocket/session and can create/join immediately.
- `hello` now carries `protocol` (`PROTOCOL_VERSION = 2`) and a map-content hash; stale clients get `VERSION_MISMATCH` and are disconnected. `/api/info` exposes both values.
- New `src/shared/config/version.ts`, `scripts/server-rooms.ts` and `scripts/browser-m4.ts`; `scripts/server-10p.ts` now verifies room close instead of migration.
- Test-only hardening in `scripts/server-combat.ts`: firing spots inside geometry are rejected and railgun/grenade checks retry, removing pre-existing teleport-path flakes.

Tests performed and actual results:

| Test | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` | **69/69 passing**; asset manifest valid |
| `npm run build` | 911.28 kB JS / 236.76 kB gzip; 62.43 kB CSS |
| Full `npm run qa:server` | **PASS** — smoke, scenarios, combat, beacon, Anchor Sync, 10-player, room lifecycle |
| `scripts/server-rooms.ts` | **PASS** — simultaneous rooms on different maps, disjoint snapshots, host-close isolation, other room continues, closed-code rejection, stale handshake rejection |
| `npm run qa:m4` | **PASS** — lobby and in-match host leave return the guest to the menu with `ROOM CLOSED`; guest stays connected and reopens a room |
| `npm run qa:m1`, `npm run qa:m3`, quickplay | **PASS**, 0 console errors |
| `npm run qa:production` | **PASS**, 0 console errors |

Remaining after M3/M4:

- M2 visual sign-off and user review of M3/M4 are still pending.
- Source, QA scripts and documentation remain uncommitted; the user manages Git.
- M5 optimization/soak and M6 polish/docs have not started.
- No reconnect, teams, bots or spectators.

## Next milestone

M5 — optimization and soak, only after explicit user approval. Candidate work: portal occlusion, broader spatial-hash adoption, profile matrix, texture/download budget, 10-player and multi-room soak, and fixing any measured regressions.
