# LOOP HUNT — Changelog

All notable changes are recorded here. This file distinguishes **code changes** from **documentation-only changes**. Planned features are not listed as completed work.

Format follows the spirit of Keep a Changelog; dates are local project dates (IST).

---

## [Unreleased]

### Planned — not implemented

- Stage 2 remaining overhaul (M5–M6; M0–M4 are implemented in source). See `DEVELOPMENT_ROADMAP.md`.
- Authored asset content and full GLB/KTX2/Draco/meshopt toolchain (M0 manifest/loader scaffolding exists; M1/M2 content is procedural/custom).
- Full third-person reload/death animation and recorded-weapon loop metadata.
- M2 visual sign-off by the user; M3/M4 await visual/gameplay review.

---

## 2026-12-11 — Stage 2 M4: host-leave room close and version handshake (code, uncommitted)

### Added

- **`roomClosed` server message.** New `Room.closeRoom()` detaches every remaining pilot, clears readiness/host state, stops the simulation and removes the room from the registry.
- **Host-leave behavior:** a room now closes when its logical host leaves, via explicit `leaveRoom` or socket disconnect. Previously the server migrated the host to the next session (`HOST LINK TRANSFERRED`).
- **Client handling:** remaining pilots return to the menu, see the close reason in a toast, keep their WebSocket connected and can immediately create or join another room.
- **Build/map version handshake:** `hello` now carries `protocol` (`PROTOCOL_VERSION = 2`) and `mapVersion` (FNV-1a hash of all bundled map IDs and authored map versions). Stale clients receive `VERSION_MISMATCH`, the socket closes, and the client surfaces a readable reconnect error.
- `/api/info` now reports `protocol` and `mapVersion`.
- **QA:** `scripts/server-rooms.ts` (multi-room isolation, room close, stale handshake) and `scripts/browser-m4.ts` (lobby and in-match host-leave client behavior). `qa:m4` runs the browser check; `qa:server` now includes the room lifecycle suite.

### Changed

- `server/RoomManager.ts` validates the hello handshake before accepting a profile.
- `server/Room.ts` removes the host-migration branch; `closeRoom` is the only host-leave path.
- `src/client/net/NetworkClient.ts` sends the canonical `helloMessage()` payload and rejects `VERSION_MISMATCH` before resolving the connection.
- `src/shared/config/version.ts` provides `PROTOCOL_VERSION`, `MAP_CONTENT_VERSION` and `helloMessage()`; all server/browser QA scripts use it.
- `scripts/server-10p.ts` now verifies room close, closed-code rejection and stopped simulation instead of host migration.
- Test-only: hardened `scripts/server-combat.ts` firing-spot selection (rejects spots inside geometry, uses target elevation) and added bounded retries for the railgun/grenade checks. No gameplay code changed.

### Verification (2026-12-11)

- TypeScript clean; **69/69 unit tests passing**; asset validation passes; build succeeds (**911.28 kB JS / 236.76 kB gzip**; 62.43 kB CSS).
- **Full `qa:server` PASS:** smoke, scenarios, combat matrix, beacon, Anchor Sync, 10-player, room lifecycle.
- `qa:m4` PASS: lobby host leave and in-match host leave both return the guest to the menu with `ROOM CLOSED`; guest stays connected and opens a fresh room.
- `qa:m1`, `qa:m3`, quickplay and production QA PASS with **0 console errors**.
- Verified: two rooms on different maps run simultaneous matches; snapshots contain no cross-room players; host leave closes only that room; the other room keeps simulating and receiving state; closed room codes return `ROOM_NOT_FOUND`; stale protocol clients are rejected and disconnected.
- Each test-only combat hardening pass was run repeatedly; no gameplay/server-authority code was touched.

### Known gaps

- Source, QA scripts and this documentation update remain **uncommitted** (user manages Git).
- M2 still awaits user visual sign-off; M3/M4 have not had a user playthrough review.
- M5 optimization/soak and M6 polish have not started.

---

## 2026-12-11 — Stage 2 M3: minimap/HUD completion (code, uncommitted)

### Added

- **Multi-level floor browsing:** `PageUp`/`PageDown` cycles minimap floors with a 6-second manual window; auto-follow resumes afterwards. The header shows `MANUAL` and a ▲/▼ direction when the player is on another level; the tactical map highlights the selected column.
- **Floor links:** staircase clusters are derived from authored `grating` stair geometry, jump-pad links from launch apex, and cross-floor portal links from room floors. Ladder, jump-pad and doorway glyphs render on the small map; dashed connectors join the corresponding level columns on the tactical map. `src/client/ui/minimapMath.ts` owns this logic.
- **Objective markers:** Anchor Sync shows the active Anchor with a contested dashed ring; Classic shows active beacons as diamonds with an owner-claim fill.
- **Tactical map legend:** YOU / OBJECTIVE / JUMP PAD / FLOOR LINK / OWN ECHO, driven by the active palette.
- **Minimap settings:** size (small/medium/large), visibility toggle (the M tactical map remains available), and accessibility palettes (default, high contrast, colourblind safe) applied live.
- **Team-ready data hooks:** `MinimapView.team` and `allies[]`; only allied markers can render, and V1 free-for-all never populates them. Enemy positions are never passed to the minimap.
- **QA:** `scripts/browser-m3.ts` / `qa:m3` covers Classic objectives, floor switching, legend, 1280×720 and 1920×1080 fit, size/visibility/colour settings and console errors; `minimapMath.test.ts` covers level selection, link derivation on all seven maps, palettes and floor cycling.

### Changed

- `src/client/ui/Minimap.ts` rewritten around floor selection, derived links, mode-aware objectives and palette-driven rendering; static floorplans remain pre-rendered and redraws stay throttled to 10 Hz.
- `src/client/core/Settings.ts` and `MenuUI.ts` add a `HUD & MINIMAP` settings section.
- `src/client/core/Game.ts` wires settings, `PageUp`/`PageDown`, Classic beacons and the team-ready view fields.
- `HUD.ts` / `styles.css`: minimap foot hints, tactical legend, responsive canvas sizing (fits without clipping at 720p and 1080p) and size classes.
- `package.json`: `qa:m3` and the new unit test.

### Verification (2026-12-11)

- TypeScript clean; **69/69 unit tests passing**; asset validation passes; build succeeds (**910.74 kB JS / 236.52 kB gzip**; 62.43 kB CSS).
- `qa:m3` PASS: Classic active beacons, floor switching with canvas redraw, 5-entry legend, both viewport resolutions, size/visibility/accessibility palettes, **0 console errors**.
- `qa:m1` and `qa:m2` (all seven maps) PASS; quickplay and production QA PASS.
- Foundry Zero 1080p Intel UHD Low after M3: **60.00 avg / 58.1 1% low / 0.75 scale**; Medium 54.04 / High 52.31 (not 60 on this GPU).
- Structural audit: the minimap update view receives only self, active objective, owner echo and reserved ally data — no enemy list, nameplates or radar.

### Known gaps

- M3 has not had a user visual/playthrough review; per-map link/footprint polish may follow.
- Tactical map remains informational; floor selection is keyboard-only and persisted per session, not per account.

---

## 2026-12-10 — Stage 2 M2: remaining six maps (code, uncommitted)

### Added

- **Orbital Rift: Kepler-9** rework (`src/shared/maps/orbitalRift.ts`): three decks (main deck, observation/hangar gantries, maintenance spine at −4.2 m), bridge, fore hall, observation astrolabe, open hangar, port/starboard cargo rings, lab/med bay, 12 room volumes, 17 portals and an authored three-deck minimap.
- **Cryo Vault: Vesper** rework (`src/shared/maps/cryoVault.ts`): cryo core + balcony, research lab, quarantine, cold storage, control and ice caverns at −3.2 m, 7 room volumes, 10 portals and an authored three-level minimap.
- **Neon Bazaar** (`src/shared/maps/neonBazaar.ts`): 108×88 m rain-slick market, plaza with holo tower and skybridges, north market, south docks, east/west arcades, under-market canals, 7 rooms, 14 portals.
- **Hades Deep** (`src/shared/maps/hadesDeep.ts`): 130×100 m missile silo, central silo stack + gantry ring, launch control with jump-pad decks, barracks, arsenal, reactor and service level, 7 rooms, 10 portals.
- **Xeno Archive** (`src/shared/maps/xenoArchive.ts`): 100×84 m alien archive, xenolith chamber + mezzanine, shelf-canyon archive, recovery hangar with jump-pad decks, labs, containment and spore tunnels, 7 rooms, 10 portals.
- **Iron Requiem** (`src/shared/maps/ironRequiem.ts`): 140×70 m capital-ship wreck, bridge + command deck, main spine, port/starboard batteries, twin hangar gantries over a torn-open starfield hangar, lower engineering decks, 9 rooms, 12 portals.
- `src/shared/maps/build.ts`: shared `MapDraft` authoring helper (room-tagged blocks, floors, catwalks, walls, stairs, minimap rect helpers).
- New block styles `tile`, `tileDark`, `canopy`, `shipHull`, `shipFloor`, `alienRock`, `alienPanel` with material specs.
- New ambience beds (`bazaar`, `hades`, `xeno`, `iron`) in `AudioManager`; new `rain`, `spores`, `ash` particle fields.
- Per-map set dressing in `MapBuilder` for all six non-Foundry maps (merged/instanced props, rails, glows, guarded point lights).
- Menu map art/range tags and CSS art for Neon Bazaar, Hades Deep, Xeno Archive and Iron Requiem.
- `scripts/browser-m2.ts` + `npm run qa:m2`: all-map HUD/minimap/tactical-map/console-error check.
- `LOOPHUNT_MAP` support in `scripts/browser-perf.ts` and `scripts/server-10p.ts`; capture suite now covers all seven maps.

### Changed

- `MapId` union extended to all seven maps; server `sanitizeMapId` now derives from `MAP_LIST`.
- `MapTheme` ambience union and `extras` extended; Low profile skips the drifting dust field on starfield maps to protect frame budget.
- `server-scenarios.ts` and `PlayerController.test.ts` positions updated to valid locations in the reworked orbital/cryo layouts.
- `package.json`: `qa:m2`.

### Verification (2026-12-10)

- TypeScript clean; **64/64 unit tests passing**; asset validation passes; build succeeds (**900.70 kB JS / 233.63 kB gzip**; 61.47 kB CSS).
- `qa:server` (smoke, scenarios, combat matrix, beacon, Anchor Sync, 10-player): **all pass**.
- 10-player capacity test passes on **every one of the seven maps**.
- `qa:m1` pass; `qa:m2` pass on all seven maps (labels, minimap pixels, M tactical map, **0 console errors**).
- Browser smoke, menu, quickplay, features, map capture (7 maps), production QA: **all pass, 0 console errors**.
- 1080p Intel UHD Low, every map: **59.95 avg / 58.2–58.7 1% low / 0.75 scale**, 60–88 draws, 8.8k–15.5k tris. Foundry Zero re-baselined at **59.95** in the same session (previously 60.00), so the strict 0.05 shortfall is the session's refresh ceiling, not a map regression. Per-map Medium/High were not gate-measured (Low is the approved gate profile); Orbital Rift measured Medium 39.3 / High 45.1.

### Documentation (2026-12-10)

- Updated `PROJECT_STATUS.md`, `DEVELOPMENT_ROADMAP.md`, `DESIGN_DECISIONS.md` (DD-022), `TECHNICAL_ARCHITECTURE.md`, `CLAUDE.md`, `README.md` and this changelog to record M2, its verification, measurements, gaps and the sign-off/M3 handoff. Deferred end-of-day docs pass performed at user request.

### Known gaps

- M2 awaits user visual review/sign-off; screenshots are in `test-artifacts/30-<map>.png` and `80-m2-<map>.png`.
- Maps remain box-based with hand-authored decor; no authored GLB/PBR assets, baked lightmaps or reusable prop kit.
- Collision/raycasts remain brute force (spatial hash still not wired into gameplay); exhaustive out-of-bounds traversal is not automated.
- Recorded weapon IDs, full third-person reload/death animation and room-close-on-host-leave were still pending at the time of this entry; room-close-on-host-leave was implemented in M4 on 2026-12-11.
- Source, QA scripts and this docs update are **uncommitted**.

---

## 2026-12-07 — Stage 2 M1 vertical slice: Foundry Zero (code, uncommitted)

### Added

- Foundry Zero rework (`src/shared/maps/neonFoundry.ts`): three levels, structured Crucible/Smelting/Turbine/Control/Coolant/loading-bay rooms, catwalks, basement tunnels, cover, machinery, 10 spawns, 6 Anchors, 2 jump pads, rooms/portals and authored three-level minimap.
- New block styles and material specs (concrete/rust/panel/vent/warning/rubber/copper/dark glass/red-amber-lime emissives) plus Low-cost Lambert/basic materials.
- `src/client/world/PilotModel.ts` rebuilt as an armored hierarchical rig with LOD0/1/2, a one-draw distant impostor, player-colour trim and procedural idle/walk/run/crouch/jump/fire animation.
- `src/client/world/WorldWeapons.ts`: cached third-person weapon models; live bodies and echoes carry the roster loadout.
- `src/client/ui/Minimap.ts`: north-up minimap, floor/level indicator, Anchor/jump pads/owner echo, full tactical map on M, generated fallback for legacy maps.
- `scripts/browser-m1.ts`, `scripts/m1-isolate.ts`, `qa:m1`, `qa:m1-isolate`.
- HUD/CSS minimap and tactical-map panels.
- Effects: fixed world muzzle light, brass shell casings, muzzle smoke puffs.

### Changed

- `MapBuilder`: room grouping + portal culling on Medium/High, global batching on Low, instance-colour variation, static prop merging, inactive-Anchor hiding, low-detail branches, emissive light-bar pass.
- `ViewModel`: redesigned/expanded weapon models, first-person sleeves, animated bolt/slide/magazine/pump/cell, improved reload/charge/recoil, static mesh merging.
- `Renderer`: budget/adaptive changes, Low no-MSAA startup, 0.75 starting scale (0.75–0.9 range), frame statistics, Low material/detail flags.
- `Game`: minimap integration, M toggle, HUD 20 Hz throttle, QA exposure, muzzle-shell-smoke calls.
- `LiveAvatars`/`GhostController`: per-loadout third-person weapons, LOD, material depth-test helper.
- `scripts/browser-perf.ts`: Low-first steady-state measurement with reset frame stats and target reporting.
- `scripts/server-combat.ts`: map-agnostic grenade throw test.
- `package.json`: `qa:m1`, `qa:m1-isolate`.

### Verification (2026-12-07)

- TypeScript clean; **64/64 unit tests passing**; asset validation passes; build succeeds (842.30 kB JS / 219.68 kB gzip; 59.49 kB CSS).
- Server QA, full browser QA, focused `qa:m1`, browser smoke and production QA passed with 0 console errors.

### 1080p Intel UHD performance

- **Low: avg 60.00 FPS, 1% low 58.7, p50 16.70 ms, p95 16.90 ms, p99 17.00 ms, 75 draws, 15,044 tris, scale 0.75 — M1 gate MET.**
- Medium: avg 45.16 FPS, 1% low 20.0, scale 0.76.
- High: avg 48.65 FPS, 1% low 20.0, scale 0.76.
- Medium/High are not 60 on the integrated test machine; Low is the gate profile.

### Documentation (end of day)

- Updated `PROJECT_STATUS.md`, `DEVELOPMENT_ROADMAP.md`, `DESIGN_DECISIONS.md`, `TECHNICAL_ARCHITECTURE.md`, `CLAUDE.md`, `README.md` and this changelog to record M1, its verification, performance results, gaps and the M2 handoff. This was the deferred end-of-day docs pass.

### Known gaps

- M1 content is procedural/custom; no authored GLB/PBR/KTX2 assets or baked lightmaps.
- Third-person reload/death animation is partial; echoes use the owner’s current loadout rather than a recorded weapon ID.
- Legacy maps use generated minimap fallbacks.
- Spatial-hash broadphase is implemented/tested but not wired into gameplay collision/raycasts.
- No commit; M1 changes and this end-of-day documentation update are uncommitted.

---

## 2026-12-07 — Stage 2 M0 foundation (code, uncommitted)

### Added

- `src/shared/config/features.ts` — URL feature flags, default off, plus tests.
- `src/shared/maps/schema.ts` — `MapGameplayData` / `MapVisualData` views; `src/shared/maps/types.ts` optional rooms/portals/minimap/version types; `getMapGameplay` / `getMapVisual` / `getMapColliderHash` in the map registry; tests.
- `src/shared/assets/manifest.ts` — manifest schema/validation; `assets/manifest.json`, `assets/README.md`, `assets/LICENSES.md`; `scripts/validate-assets.ts`; `npm run assets:validate` / `npm run test:assets`.
- `src/client/assets/AssetLoader.ts` — GLTF/texture loading, cache and disposal skeleton (not yet used by default).
- `src/shared/sim/spatialHash.ts` — XZ collider broadphase with query/raycast parity tests.
- `src/shared/render/lod.ts` — LOD selection/validation helper and tests.
- `src/shared/render/portalGraph.ts` — room/portal graph and BFS candidate visibility, with tests.
- `src/client/core/RenderBudget.ts` — Low/Medium/High budgets, budget checks and scene texture-memory estimation; tests.
- `scripts/browser-perf.ts` — p50/p95/p99, 1% low, budgeted draw calls/triangles, texture count/memory, geometry count and render-scale reporting.

### Changed

- `src/client/core/Renderer.ts` — quality profiles carry budgets; frame-time ring buffer and `getFrameStats()`; `getStats()`; full-frame info accumulation/reset.
- `src/client/core/Game.ts` — parses feature flags and exposes them in `__LOOPHUNT__.getState()`; `getRenderInfo()` now returns the new stats.
- `src/shared/maps/index.ts` — collider retrieval delegates to the gameplay view; added collider hash.
- `package.json` — asset validation scripts and new unit tests; `npm test` now includes asset validation.

### Verification (2026-12-07)

- TypeScript clean.
- **62/62 unit tests passing** (32 baseline + 30 new).
- Asset manifest validation passes (0 assets, build `m0-foundation`).
- Build succeeds: 797.08 kB JS / 206.60 kB gzip; 57.54 kB CSS.
- Server QA, browser QA, final browser smoke and production QA passed with 0 console errors.

### 1080p Intel UHD M0 baseline (legacy visuals, single run)

- Low: avg 59.6 FPS, p50 16.70 ms, p95 17.10 ms, 1% low 25.7 FPS, scale 0.84.
- Medium: avg 54.0 FPS, 1% low 22.5 FPS, scale 0.76.
- High: avg 55.6 FPS, 1% low 23.9 FPS, scale 0.72.
- **M1 target (Low avg ≥60, 1% low ≥50, scale ≥0.75): NOT MET.** M1/M5 must improve frame pacing and 1% lows.

### Notes

- No map content, gameplay rules, server simulation, networking or default visual behavior was changed.
- M0 added no new npm dependencies.
- The new LOD/portal/spatial-hash infrastructure is unit-tested but not yet wired into gameplay/rendering.
- Asset compression/decoder/optimization tooling is deferred until real binary assets exist.

---

## 2026-12-07 — Documentation system and Stage 1 decision record (docs only)

### Added

- `CLAUDE.md` — future-session operating instructions and documentation entry point.
- `project-docs/PROJECT_STATUS.md` — current state, verified baseline references, pending approvals, next task and handoff.
- `project-docs/TECHNICAL_ARCHITECTURE.md` — implemented client/server/shared architecture, networking, rendering, maps, authority, tests and deployment.
- `project-docs/DEVELOPMENT_ROADMAP.md` — completed/current/planned/future milestones, performance gates, seven-map roadmap and approved networking behavior.
- `project-docs/DESIGN_DECISIONS.md` — approved decisions, superseded decisions, pending assumptions and maintenance rules.
- `project-docs/CHANGELOG.md` — this file.
- `README.md` — a short development-status/documentation index linking to the new project docs.

### Changed

- No game source, tests, assets or configuration changed.
- No packages installed.
- No tests run during this documentation task.

### Corrected (documentation review)

- Corrected the networking architecture documentation to the approved model: the existing centralized authoritative Node.js server remains on the hosted VPS, manages all multiplayer rooms, supports room creation/management through the website, joins through the website using a room code, and closes a room when its logical host leaves.
- Removed unapproved alternative hosting notes from the project documentation.
- Files corrected: `CLAUDE.md`, `project-docs/PROJECT_STATUS.md`, `project-docs/TECHNICAL_ARCHITECTURE.md`, `project-docs/DEVELOPMENT_ROADMAP.md`, `project-docs/DESIGN_DECISIONS.md`, and this changelog.

### Recorded decisions

- Asset policy: CC0 textures/HDRIs + original procedural/custom hard-surface meshes.
- Visual direction: stylized grounded sci-fi with holographic neon accents.
- Performance: 60 FPS average / 1% low ≥50 at 1920×1080 on Intel UHD; adaptive render scale 0.75–1.0 on Low; stylized/low-detail-first.
- Foundry Zero performance gate before remaining maps.
- Seven structured maps, three levels, no open world.
- Detailed minimap, no enemy radar except Loop Scan.
- FFA V1; teams later.
- Armored humanoid pilots; redesign existing four weapons.
- Approved networking: centralized authoritative Node.js server on the hosted VPS; all rooms managed centrally; website-based room creation/management and room-code join; a room closes when its logical host leaves; bundled assets; 10 players.
- Vertical-slice-first sequencing with legacy fallback.

### Known verification status

- Historical Phase 2 results are cited from `README.md`/`DEVLOG.md`; they were not re-run during documentation setup.
- At the time of that documentation setup, Stage 2 had not started. M0 was implemented later on 2026-12-07; see the M0 entry above for its measurements.

---

## 2026-12-06 — Phase 2 / V2 Update (`37c57a5`)

### Code changes (historical, from DEVLOG)

- Added a shared `PilotModel` for live bodies and echoes; removed enemy-facing labels/rings/trails; kept owner-only echo identification.
- Added Phase Backlash: live-body-only shots self-damage the shooter for 12 HP and never damage the live pilot.
- Added Anchor Sync as the default mode: one active Anchor, 2.5 s alignment, contests, 3 locks to win, 40 s rotation, sudden death.
- Retained Classic Deathmatch with kill/assist/beacon/paradox scoring.
- Added cosmetic paradox environmental events; retained echo-echo paradox damage.
- Added mode-aware HUD, scoreboard and results.
- Added server-authoritative Anchor state, lock counts and results.
- Added QA suites for Anchor Sync, sudden death, Phase Backlash, browser visuals and mode UI.

### Verified results recorded in DEVLOG

- Typecheck clean; 32/32 unit tests passing.
- Server smoke, combat matrix, beacon, Anchor Sync, 10-player/host migration: PASS.
- Two-client browser smoke and real-input features: PASS, 0 console errors.
- Visual deception audit: PASS (no enemy labels/trails/rings; owner-only marker).
- Anchor capture/results and Classic results/rematch: PASS.
- Perf on Intel UHD 1080p: Low ~59.8 FPS @0.76, Medium ~56.0 @0.72, High ~54.6 @0.64.

### Known limitations recorded then

- No reconnect, teams, bots or spectators.
- Debug QA API remains client-accessible.
- Results automation used a 30 s match override.
- Some darker map angles could use another lighting pass.
- Rooms in memory; plain `ws://` in local development.

---

## 2026-12-06 — Deployment (`5d36680` "Deploy LOOP HUNT")

- Added/documented production deployment for a VPS with nginx, Certbot and PM2 (target `aunty.skullivy.xyz`).
- Production Node server serves built `dist/`, WebSocket endpoint, `/health` and `/api/info`.
- Added `DEPLOY.md` and `ecosystem.config.cjs`.
- Production browser test with two clients passed, 0 console errors (per README/DEVLOG).

---

## 2026-12-06 — Initial commit and early updates (`2f34505` and earlier, 2026-12-05)

- Established the project: TypeScript + Three.js browser FPS, custom Node.js/WebSocket authoritative server.
- Added room codes, Quick Play, lobby, results, rematch and host migration.
- Added the 10-second echo recording/commit/replay system, Anchor Sync/Classic modes, weapons, grenade and Loop Scan.
- Added three maps: Neon Foundry, Orbital Rift, Cryo Vault.
- Added procedural materials, effects, HUD/menus, settings, quality profiles and procedural audio.
- Added unit, server, browser, perf and production QA scripts.

Historical detail and test evidence live in `README.md` and `DEVLOG.md`; this changelog does not replace those documents.

---

## Maintenance rules

- Append new entries at the top under `[Unreleased]` or a dated release section.
- Mark documentation-only changes clearly.
- Never list planned work as completed.
- Record exact test commands/results and failures.
- Link to `PROJECT_STATUS.md` and `DESIGN_DECISIONS.md` when a change affects scope or architecture.
