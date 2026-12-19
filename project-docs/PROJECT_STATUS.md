# LOOP HUNT — Project Status

**Last updated:** 2026-12-11 (M3 minimap/HUD and M4 room lifecycle implemented; docs updated)
**Repository:** `E:\Projects\GitHub\loophunt`
**Current branch:** `v2`
**Last committed source state:** `bd336ea initial commit` (branch `v2`, pushed to `origin/v2`). Contains the complete M0 + M1 **source** (41 files).
**Working tree:** **dirty — M2, M3 and M4 source, QA scripts and this documentation update are uncommitted.** M2 changed map content/materials/audio/menu; M3 added minimap/HUD completion; M4 changed room lifecycle and the handshake. No commit was made (user instruction).
**Documentation:** `CLAUDE.md` and `project-docs/*.md` were never tracked and are ignored by the `*.md` rule in `.gitignore` (added in `bd336ea`), so the documentation set is still uncommitted. `README.md`, `DEVLOG.md`, `NEXT_PROMPT.md` and `DEPLOY.md` are tracked (added before that rule).
**Note:** `origin/main` remains at `37c57a5 V2 Update` (Phase 2 build); the M0–M4 source lives on branch `v2`.

---

## 1. Current snapshot

| Item | Status |
| --- | --- |
| Committed baseline (`v2`) | **Phase 2 build + M0 + M1 — committed in `bd336ea` and pushed to `origin/v2`** |
| Current implementation phase | **Stage 2 M4 — room lifecycle and handshake implemented and verified; user review pending. M5 unstarted.** |
| Stage 1 design | **Complete** |
| Stage 2 plan | **M0–M4 implemented; M5–M6 pending** |
| Documentation system | **Created 2026-12-07; updated 2026-12-10 (M2) and 2026-12-11 (M3/M4)** |
| M0 foundation | **Implemented and verified 2026-12-07** |
| M1 vertical slice | **Implemented and verified 2026-12-07; Low performance gate MET (60.00 / 58.7 / 0.75)** |
| M2 map set | **Implemented and technically verified 2026-12-10; uncommitted; visual sign-off pending** |
| M3 minimap/HUD | **Implemented and verified 2026-12-11; user review pending** |
| M4 room lifecycle | **Implemented and verified 2026-12-11; user review pending** |
| Tests run for M3/M4 | **Yes: 69/69 unit, asset validation, typecheck, build, full `qa:server` (including room lifecycle), `qa:m1`/`qa:m2`/`qa:m3`/`qa:m4`, quickplay, perf, production** |
| Current blocker | User review/sign-off on M2 visual polish and M3/M4 behavior; explicit approval before M5 |

---

## 2. What is implemented today

These features exist in the current working source: the committed Phase 2 + M0 + M1 baseline plus the uncommitted M2 map set, M3 minimap/HUD completion and M4 room lifecycle. Phase 2/M0/M1 history is recorded in `README.md` and `DEVLOG.md`; the M2/M3/M4 verification is recorded below and in `CHANGELOG.md`.

### Game and modes

- Browser-based sci-fi arena FPS built with TypeScript and Three.js.
- **10-second temporal echo system**: each player records the last 10 seconds at 20 Hz; pressing E commits an immutable looping echo.
- **Anchor Sync** is the default mode: live body and active echo must occupy the Anchor together for 2.5 seconds; first to 3 locks wins; contested zones pause progress; sudden death on a tie.
- **Classic Deathmatch** remains optional: 5-minute FFA, rotating beacons, kill/assist/beacon/paradox scoring.
- **Phase Backlash**: shooting a live body with no echo hit deals 12 HP self-damage to the shooter; live bodies remain non-blocking.
- **Echo-echo paradox damage** and cosmetic environmental paradox events.
- Four weapons: Phantom Pulse, Void Reaper, Chrono Shotgun, Rift Railgun; Echo Grenade and Loop Scan.
- Respawn/reconstruction flow: 3 s respawn, 10 s recording, fresh echo.
- Results/rematch/lobby flow.

### Multiplayer

- Real WebSocket multiplayer for 2–10 players.
- Central authoritative Node.js server: 30 Hz simulation, 20 Hz JSON snapshots, 30 Hz client input.
- Room codes, Quick Play, invite links, website room creation/management, lobby map/mode selection, close-on-host-leave, protocol/map-content handshake, rematch and results.
- Server-authoritative movement validation, loop ownership/timestamps, shots, ammo/reload/charge, damage, Anchor progress and results.
- Server-synchronised clock via ping/pong; clients interpolate remote bodies.
- Compact base64 loop wire format (9 bytes per sample).

### Maps

Seven original, structured box-based maps (all implemented):

| Map | Footprint | Character |
| --- | --- | --- |
| Foundry Zero | ~99×79 m, 3 levels | Molten reactor foundry; Crucible, Smelting, Turbine, Control, Coolant Hall, loading bay, basement tunnels |
| Orbital Rift: Kepler-9 | ~119×89 m, 3 decks | Broken station; observation astrolabe, bridge, open hangar, cargo rings, lab/med bay, maintenance spine |
| Cryo Vault: Vesper | ~99×87 m, 3 levels | Frozen lab; cryo core + balcony, research, quarantine, cold storage, control, ice caverns |
| Neon Bazaar | 108×88 m, 3 levels | Cyberpunk market; plaza holo tower + skybridges, market hall, docks, arcades, under-market canals |
| Hades Deep | 130×100 m, 3 levels | Missile silo; silo stack + gantry, launch control decks, barracks, arsenal, reactor, service level |
| Xeno Archive | 100×84 m, 3 levels | Alien archive; xenolith chamber + mezzanine, shelf canyons, recovery hangar, labs, containment, spore tunnels |
| Iron Requiem | 140×70 m, 3 decks | Derelict capital ship; bridge/command, main spine, gun batteries, torn-open hangar, lower engineering |

All seven have 10 spawns, 6 Anchor slots, two thematic jump pads, authored rooms/portals and authored multi-level minimaps. Reworked maps retain the original `orbital-rift` and `cryo-vault` IDs; the four new maps use new IDs.

### Presentation and platform

- Procedural map geometry, materials, sky, lighting, particles, tracers and effects.
- Shared pilot model for live bodies and echoes; owner-only echo label.
- Procedural first-person weapon models and animations.
- DOM/CSS HUD, menus, lobby, scoreboard, results, settings and pause.
- Fully procedural WebAudio sound/music; no audio files.
- Quality profiles Low / Medium / High, adaptive render scale, bloom, shadows and environment lighting.
- Local test tooling: unit tests, server suites, real-Chrome Playwright suites, perf and production suites.

### M0 foundation (implemented; committed in `bd336ea`)

M0 added infrastructure without changing the default visual/gameplay path:

- URL feature flags (`src/shared/config/features.ts`), default off, parsed into `Game` and exposed via `__LOOPHUNT__.getState().features`.
- Map data split (`src/shared/maps/schema.ts`, `index.ts`): shared `MapGameplayData` (colliders, spawns, objectives, bounds, rooms/portals) and client `MapVisualData` (theme/blocks/extras/minimap). Legacy maps are adapted without editing their content.
- Asset pipeline foundation: `assets/manifest.json`, `assets/README.md`, `assets/LICENSES.md`, shared manifest validator, client `AssetLoader` (GLTF/texture cache/lifecycle), and `scripts/validate-assets.ts` / `npm run assets:validate`. The manifest is currently empty; no binary assets are shipped.
- Render budgets (`src/client/core/RenderBudget.ts`) matching the Low/Medium/High plan, plus frame-time p50/p95/p99/1%-low statistics and scene texture-memory estimation in `Renderer.getStats()`.
- LOD selector (`src/shared/render/lod.ts`), room/portal graph (`src/shared/render/portalGraph.ts`), and spatial-hash collider broadphase (`src/shared/sim/spatialHash.ts`). These are infrastructure; gameplay still uses the legacy collider array until M1 integration.
- Richer perf output: `scripts/browser-perf.ts` now reports p50/p95/p99, 1% low, draw calls/triangles against budget, texture count/memory, geometry count and render scale.

### M1 vertical slice (implemented; committed in `bd336ea`)

M1 delivered the first playable Stage 2 slice:

- **Foundry Zero** replaces Neon Foundry under the same `neon-foundry` map ID. It is a roughly 99×79 m, three-level structured foundry with Crucible, Smelting Hall, Turbine Hall, Control Block, Coolant Hall, Loading Bay, basement Coolant Tunnels, catwalks, stairs, portals, cover, machinery, a central reactor, crane, pipes, tanks, consoles and an open-roof cargo bay.
- Foundry Zero has 10 spawns, 6 Anchor nodes, 2 jump pads, 8 room volumes (including always-visible structure), 11 portals and an authored three-level minimap floorplan.
- New materials/styles and instance-colour variation; Low uses Lambert/basic materials; Medium/High use fuller PBR.
- Room-grouped geometry and portal culling on Medium/High; Low uses global batching. Static props are merged by material; inactive Anchors are hidden.
- **Armored pilot** with helmet/visor, armor plates, backpack, pouches, player-colour trim, LOD0/1/2 and a one-draw distant impostor. Procedural idle/walk/run/crouch/jump/fire animation; third-person weapon per roster loadout; live and echo identical.
- **Redesigned viewmodels** with more detail, first-person sleeves, moving bolt/slide/magazine/pump/cell parts, improved reload/charge/recoil poses, merged static parts.
- **Effects:** world muzzle light, shell casings, muzzle smoke, tracers/impacts; fixed light count to avoid shader recompiles.
- **Minimap:** north-up widget, current floor/level, Anchor/jump pads/owner echo, full tactical map on **M**, no enemy radar. Legacy maps get generated fallback floorplans.
- **Performance:** Low starts at 0.75 adaptive scale (0.75–0.9 range), no MSAA on a Low startup, no shadows/post, cheaper materials, far LOD, merged props/weapons, throttled HUD/minimap.
- QA scripts `scripts/browser-m1.ts` and `scripts/m1-isolate.ts`; package scripts `qa:m1` and `qa:m1-isolate`.

### M2 map set (implemented 2026-12-10; uncommitted)

M2 delivered the remaining six maps and their shared infrastructure:

- **Orbital Rift: Kepler-9** and **Cryo Vault: Vesper** reworked in place under their existing IDs; **Neon Bazaar**, **Hades Deep**, **Xeno Archive** and **Iron Requiem** added with new IDs.
- Shared authoring helper `src/shared/maps/build.ts` (`MapDraft` + minimap rectangle helpers) so map files stay readable.
- Seven new block styles (`tile`, `tileDark`, `canopy`, `shipHull`, `shipFloor`, `alienRock`, `alienPanel`), four new ambience beds (`bazaar`, `hades`, `xeno`, `iron`) and three particle fields (`rain`, `spores`, `ash`).
- Per-map set dressing in `MapBuilder` with merged/instanced props, rails, glows and Low-profile guards; the drifting dust field is skipped on starfield maps on Low.
- Menu map art/range tags and CSS art for the four new maps.
- QA: `scripts/browser-m2.ts` + `npm run qa:m2` (all-map HUD/minimap/tactical map/console-error check); `LOOPHUNT_MAP` support in perf and 10-player suites; capture suite covers all seven maps.
- Server map validation now derives from `MAP_LIST`; `server-scenarios.ts` and the crouch-headroom unit test were updated for the reworked layouts.

**M2 verification (2026-12-10):** typecheck clean; 64/64 unit tests; asset validation; build 900.70 kB JS / 233.63 kB gzip, 61.47 kB CSS. Server QA all pass; 10-player capacity on all seven maps; `qa:m1` pass; `qa:m2` all seven maps with 0 console errors; browser smoke/menu/quickplay/features/maps and production QA pass. Per-map 1080p Intel UHD Low: **59.95 avg / 58.2–58.7 1% low / 0.75 scale**, 60–88 draws, 8.8k–15.5k tris. Foundry Zero re-baselined at 59.95 in the same session (it recorded 60.00 on 2026-12-07), so the 0.05 average shortfall is the session refresh ceiling, not a map regression. M2 is **not** yet visually signed off.

### M3 minimap/HUD completion (implemented 2026-12-11; uncommitted)

- **Floor browsing:** `PageUp`/`PageDown` cycles levels with a 6 s manual window; auto-follow resumes afterwards. Header shows `MANUAL` plus ▲/▼ direction when the player is on another floor; the tactical map highlights the selected level column.
- **Floor links:** stair clusters derived from `grating` stair geometry, jump-pad links from launch apex, cross-floor portal links from room floors. Ladder/pad/door glyphs on the small map; dashed connectors between level columns on the tactical map.
- **Objective markers:** Anchor Sync anchor with contested ring; Classic active beacons with owner-claim fill.
- **Tactical legend:** YOU / OBJECTIVE / JUMP PAD / FLOOR LINK / OWN ECHO, palette-driven.
- **Settings:** minimap size (168/204/248 px), visibility toggle (M tactical map still available), colour mode (default, high contrast, colourblind safe).
- **Team-ready hooks:** `MinimapView.team` and `allies[]` exist and only allied markers can render; V1 FFA never populates them. No enemy list is passed to the minimap.
- **QA:** `scripts/browser-m3.ts` + `qa:m3`; `minimapMath.test.ts` covers level selection, link derivation on all maps, palettes and floor cycling.

**M3 verification (2026-12-11):** typecheck clean; **69/69 unit tests**; asset validation; build 910.74 kB JS / 236.52 kB gzip, 62.43 kB CSS. `qa:m3` passes Classic objectives, floor switching, 5-entry legend, 1280×720 and 1920×1080 fit, size/visibility/accessibility settings with 0 console errors. `qa:m1`/`qa:m2` (all maps), quickplay and production pass. Foundry 1080p Low: **60.00 avg / 58.1 1% low / 0.75 scale**; Medium 54.04 / High 52.31.

### M4 room lifecycle and handshake (implemented 2026-12-11; uncommitted)

- **Room closes when the logical host leaves.** Removed in-server host migration. `Room.closeRoom()` sends `roomClosed` to remaining pilots, detaches them, clears host/readiness state, stops the 30 Hz timer and removes the room. Explicit leave, disconnect and terminated sockets use the same path.
- **Client UX:** remaining pilots return to the menu with a warning toast, keep the WebSocket/session alive and can create/join immediately. Closed codes return `ROOM_NOT_FOUND`.
- **Version handshake:** `hello` carries `protocol` (`PROTOCOL_VERSION = 2`) and `mapVersion` (FNV-1a over all map IDs + authored versions). Mismatches get `VERSION_MISMATCH` and the socket closes; `/api/info` reports both values.
- **QA:** `scripts/server-rooms.ts` verifies two simultaneous rooms on different maps, disjoint snapshots, host-close isolation, continued simulation in the other room, closed-code rejection and stale-handshake rejection; `scripts/browser-m4.ts` verifies lobby and in-match client return paths.
- **Test-only:** `server-combat.ts` now rejects firing spots inside geometry and retries the railgun/grenade checks, removing pre-existing teleport-path flakiness. No gameplay authority changed.

**M4 verification (2026-12-11):** typecheck clean; 69/69 unit tests; build 911.28 kB JS / 236.76 kB gzip, 62.43 kB CSS. Full `qa:server` passes (smoke, scenarios, combat, beacon, Anchor Sync, 10-player, room lifecycle). `qa:m4`, `qa:m1`, `qa:m3`, quickplay and production pass with 0 console errors.

### Known verified baseline (historical, M0 and M1)

Phase 2 history as recorded in `README.md`/`DEVLOG.md`: 32/32 unit tests, typecheck clean, all server/browser/production suites passed, old Intel UHD baseline Low ~59.8 FPS, Medium ~56.0, High ~54.6.

M0 verification on 2026-12-07 (real Chrome + hardware WebGL):

- TypeScript clean; **62/62 unit tests passing**; asset manifest validation passes; build succeeds (797.08 kB JS / 206.60 kB gzip; 57.54 kB CSS).
- Server QA, browser QA, final browser smoke and production QA passed with 0 console errors.
- Single-run 1080p Intel UHD baseline (legacy visuals):
  - Low: avg **59.6 FPS**, p50 16.70 ms, p95 17.10 ms, 1% low **25.7 FPS**, 120 draws, 12,770 tris, scale **0.84**.
  - Medium: avg **54.0 FPS**, 1% low **22.5 FPS**, 134 draws, 12,784 tris, scale **0.76**.
  - High: avg **55.6 FPS**, 1% low **23.9 FPS**, 143 draws, 13,956 tris, scale **0.72**.
M1 verification on 2026-12-07 end-of-day (real Chrome + hardware WebGL):

- TypeScript clean; **64/64 unit tests passing**; asset manifest validation passes; build succeeds (842.30 kB JS / 219.68 kB gzip; 59.49 kB CSS).
- Server QA, full browser QA, focused M1 browser test (`qa:m1`), browser smoke and production QA passed with 0 console errors.
- Final 1080p Intel UHD performance:
  - **Low: avg 60.00 FPS, 1% low 58.7, p50 16.70 ms, p95 16.90 ms, p99 17.00 ms, 75 draws, 15,044 tris, scale 0.75 — M1 gate MET.**
  - Medium: avg 45.16 FPS, 1% low 20.0, scale 0.76.
  - High: avg 48.65 FPS, 1% low 20.0, scale 0.76.
- Medium/High are not 60 on the Intel UHD test machine; Low is the approved gate profile.
- M1 gate: **MET** under the approved adaptive range (0.75–1.0).

---

## 3. Approved Stage 2 design (M0–M4 implemented; M5–M6 pending)

The following decisions were agreed during Stage 1. M0 foundation, M1 Foundry Zero, the M2 map set, M3 minimap/HUD completion and M4 room lifecycle are implemented; the remaining systems below are not.

- **Seven maps — all implemented in source:**
  1. Foundry Zero — **implemented in M1**
  2. Orbital Rift: Kepler-9 — **implemented in M2**
  3. Cryo Vault: Vesper — **implemented in M2**
  4. Neon Bazaar — **implemented in M2**
  5. Hades Deep — **implemented in M2**
  6. Xeno Archive — **implemented in M2**
  7. Iron Requiem — **implemented in M2**
- **Stylized grounded sci-fi** visual direction with holographic neon accents. Selective realism, not photoreal AAA.
- **Performance target:** 60 FPS average, 1% low ≥ 50 FPS, 1920×1080 on the current Intel UHD test machine. Adaptive render scale 0.75–1.0 on Low. Low is the integrated-GPU default.
- **Foundry Zero performance gate:** validate 60 FPS at 1080p on Low before building the remaining six maps. **MET in M1:** 60.00 avg, 58.7 1% low, 0.75 scale.
- **Structured maps:** interconnected rooms, corridors, tunnels, chokepoints, multiple levels. Not open world. Roughly 100–130 m bounding, three levels (assumed from the recommended options; see pending items).
- **Detailed minimap:** north-up, current floor + level indicator, self/objectives/owner echo, full tactical map on M. No enemy radar except Loop Scan. **M3 adds floor browsing, stair/jump-pad links, Classic beacon markers, legend, size/visibility and accessibility palettes.**
- **Asset policy:** CC0 PBR textures/HDRIs + original procedural/custom hard-surface meshes; licenses/credits documented; no copyrighted assets.
- **Characters:** armored humanoid pilots, helmet/visor, modular armor, player-color trim; third-person weapons; death/disintegration. Live and echo remain identical.
- **Weapons:** redesign the existing four; preserve exact stats/behaviour; add reload/fire animations, muzzle lights, smoke, shell effects.
- **Teams:** FFA V1; teams later; minimap neutral in V1.
- **Audio:** procedural music retained; CC0 realistic SFX may be layered.
- **Scope order:** vertical slice first (Foundry Zero + pilot + four weapons + minimap), then remaining maps, then optimization/QA. Legacy visual fallback kept until validated.
- **Approved networking architecture:** the existing centralized authoritative Node.js server remains on the hosted VPS; the central server manages all multiplayer rooms; players create and manage rooms through the website; a room closes when its logical host leaves; players join through the website using a room code; invite links are website URL + room code; map assets are bundled in the client; 10-player maximum. **Implemented in M4:** close-on-host-leave with `roomClosed`, host migration removed, protocol/map-content handshake, multi-room isolation QA.

---

## 4. What is not implemented

- Authored binary assets, CC0 textures/GLB/KTX2 content, baked lightmaps and the full optimization/decoder pipeline. M1/M2 content remains procedural/custom.
- Full third-person reload and death/disintegration animation; current maps have partial/procedural poses.
- Weapon-ID loop metadata; echoes currently use the owner’s current roster loadout.
- M2 visual sign-off and any per-map lighting/density polish; M3/M4 user review.
- M5 optimization/soak and M6 polish/settings/docs.
- Teams, reconnect, bots/spectators, touch/gamepad, Temporal Distortion Zones, assist feed rows.
- Medium/High 60 FPS on the Intel UHD test machine; only Low meets the performance target on this GPU.
- A reusable prop kit / modular map assets; all maps are hand-authored boxes + décor.

---

## 5. Current development milestone

**Stage 1 — Design Discussion: COMPLETE.**
**Stage 2 M0 — Foundation and baseline: COMPLETE.**
**Stage 2 M1 — Foundry Zero vertical slice: COMPLETE (committed in `bd336ea`).**
**Stage 2 M2 — Remaining six maps: IMPLEMENTED IN SOURCE 2026-12-10; pending user visual sign-off.**
**Stage 2 M3 — Minimap/HUD completion: IMPLEMENTED AND VERIFIED 2026-12-11; user review pending.**
**Stage 2 M4 — Host-leave and room management: IMPLEMENTED AND VERIFIED 2026-12-11; user review pending.**

M0 delivered foundation infrastructure. M1 delivered Foundry Zero, the armored pilot/LODs, redesigned/third-person weapons, muzzle/shell/smoke FX, minimap/tactical map, room/portal culling, Low-profile performance work, and QA scripts. M2 delivered the remaining six maps, shared map authoring helper, new styles/ambience/particles, per-map décor and all-map QA. M3 completed minimap floor browsing, derived floor links, objective markers, tactical legend, size/visibility/accessibility settings and responsive tactical sizing. M4 implemented close-on-host-leave, removed host migration, added the protocol/map-content handshake and verified multi-room isolation. The **M1 Low gate is MET** (60.00 avg, 58.7 1% low, 0.75 scale); M2 maps measured 59.95 avg / 58.2–58.7 1% low in the 2026-12-10 session; Foundry after M3 measured 60.00 / 58.1 / 0.75 on 2026-12-11. M2 visual sign-off and M3/M4 user review remain. **Do not start M5 without explicit approval.**

The Stage 2 plan is in `project-docs/DEVELOPMENT_ROADMAP.md`:

- **M0 — Foundation and baseline: DONE**
- **M1 — Foundry Zero + pilot + weapons + minimap: DONE**
- **M2 — Remaining six maps: IMPLEMENTED; visual sign-off pending**
- **M3 — Minimap/HUD completion: DONE 2026-12-11; user review pending**
- **M4 — Host-leave and room management: DONE 2026-12-11; user review pending**
- M5 — Optimization and soak
- M6 — Polish, settings, docs

**Do not begin M5 without explicit user approval.**

---

## 6. Pending decisions, assumptions and approvals

These are not fully settled. A future session must not silently treat them as final.

1. **M2/M3/M4 review:** M2 was approved for implementation and is technically verified, but visual sign-off is still pending. M3 (minimap/HUD) and M4 (room lifecycle) were implemented and verified on 2026-12-11; user gameplay/visual review is pending. M5 needs separate explicit approval.
2. **Adaptive vs native resolution:** the performance target allows adaptive render scale 0.75–1.0 on Low. The user has not explicitly confirmed whether native 1.0 at all times is required. Current assumption: adaptive is allowed.
3. **Download budget:** not explicitly approved. Current planning assumption: ≤100 MB target for bundled assets, ≤150 MB hard cap.
4. **Weapon ID in loop data:** still deferred; echoes use the owner’s current roster loadout. A small protocol extension remains recommended for recorded-weapon fidelity.
5. **Map size and mode details:** implemented with the recommended sub-options — all seven maps are 3-level/deck structured arenas, support Anchor + Classic and have two thematic jump pads. Dimensions are now recorded in `TECHNICAL_ARCHITECTURE.md` and `DEVELOPMENT_ROADMAP.md`.
6. **Animation source:** current assumption is original procedural/rigged clips; no Mixamo or unclear-license animation assets. Not explicitly approved.
7. **Exact minimap placement/size:** implemented as a top-left panel below the match panel, default 204 px with 168/204/248 px user options, north-up, full map on M, PageUp/PageDown floor browsing. The user approved the recommended minimap option (Q9-A); visual review of the M3 polish is pending.
8. **Specific packages/assets:** M0–M4 added no new npm dependencies and no binary assets. The GLB/KTX2/Draco tooling, CC0 asset sources and Blender/GLB workflow are still not finalized.
9. **Host-leave behavior implementation:** **resolved in M4.** The room closes when the logical host leaves; remaining pilots receive `roomClosed` and return to the menu; host migration is removed and tests updated. The protocol/map-content handshake is also implemented.

---

## 7. Known bugs, limitations and risks

### Existing product limitations (from README)

- Free-for-all only; no teams.
- No reconnect; refreshing/disconnecting returns to menu.
- No bots or spectators.
- Desktop-first; mouse/keyboard only.
- Optional Temporal Distortion Zones remain unimplemented.
- Assists are credited as a stat but not a separate kill-feed row.
- Results/sudden-death automation used a 30 s match override; a full default 5-minute match was not waited out.
- Death/reconstruction automation uses the env-gated QA hook.
- Adaptive resolution can soften the image on integrated GPUs.
- Some darker map angles need another lighting pass.
- The debug QA API is available in built clients; the server never trusts it, but it can reveal client-side state.
- Rooms are in memory; plain `ws://` in local development; friends-scale service, not hardened internet infrastructure.
- Host leaving closes the room by design; there is no host transfer or reconnect.
- Stale client bundles are rejected by the handshake; the user must reload the page to pick up a new build.
- Minimap floor browsing is keyboard-only and per-session; the tactical map is informational (not clickable).
- M3/M4 have not had a user visual/playthrough review; minimap link glyph polish and room-close messaging tone may change.

### Current technical limitations relevant to Stage 2

- Map DSL and collision remain axis-aligned boxes; no slopes, arches, authored modular kits or complex collision proxies.
- All seven maps use procedural/custom geometry and merged props; there are no authored GLB assets, PBR texture sets or baked lightmaps, and no reusable prop kit.
- Asset pipeline is scaffolding only: empty manifest, validator and loader skeleton; no binary assets, KTX2/Draco/meshopt content or map streaming.
- Characters are an armored hierarchical rig with LODs and a far impostor, but not a skinned GLB; third-person reload and death/disintegration animations are partial.
- Weapons now have detailed viewmodels, third-person models, muzzle light, shells and smoke, but some reload movement is procedural and echoes use the owner’s current loadout.
- Lighting is hemisphere/ambient/directional plus emissive bars; Medium/High add point lights and bloom. No baked GI/SSAO/SSR/volumetric fog.
- Low uses Lambert/basic materials, no shadows/post/MSAA-startup, 0.75–0.9 adaptive scale. Medium/High do not hit 60 on the Intel UHD test machine.
- Gameplay collision/raycasts remain brute-force; the spatial-hash broadphase is tested but not wired into movement/combat. Room/portal culling and LOD are active in the map/character renderer.
- All seven maps now have authored minimaps and pass strict spawn/Anchor/jump-pad placement plus room/portal connectivity tests. Exhaustive out-of-bounds/route traversal is still not automated; several maps have dark corners or bright patches that need a visual lighting pass.
- Snapshots are JSON at 20 Hz; no binary protocol/interest management.
- The centralized server is a single point of failure for all rooms.

### Risks

- M2 Low measurements are 59.95 avg across all maps at **0.75 adaptive scale**, matching the Foundry baseline in the same session; the strict 60 threshold is at the environment refresh ceiling. Any further content/density increase can push maps below it unless budgets and culling are preserved.
- M2 has not had user visual sign-off; per-map look/flow and lighting polish may still change.
- Medium/High on Intel UHD measured roughly 39–49 FPS (Orbital Rift M2: Medium 39.3 / High 45.1), so those profiles are not viable on the integrated test machine until M5 optimization.
- The M0/M1/M2 frame-pacing work matters: average FPS alone is not enough; the 1% low is sensitive to adaptive-scale changes and recurring per-frame work.
- All seven maps are procedural/custom; authored assets and a reusable prop kit remain a large production task.
- Low visual quality is intentionally simplified (Lambert/basic, 0.75 scale, no shadows/post); this is the accepted trade-off for the 60 FPS gate.
- CC0-only characters/weapons will remain stylized, not photoreal. This is accepted by the performance decision.
- Bundled assets may exceed download budget; measure and report before shipping.
- Map fun/flow cannot be proven by automated tests; needs playtesting.
- Echo visual determinism must survive new animations and optional weapon metadata.
- Room-close-on-host-leave can remove a populated lobby when the host disconnects; this is the approved behavior, but it makes host stability important for friends-scale play.
- The protocol/map handshake requires client and server deployment from the same source; a partial deploy will reject clients until both sides reload/restart.

---

## 8. Files changed

### Documentation setup (2026-12-07)

- `CLAUDE.md`
- `project-docs/PROJECT_STATUS.md`
- `project-docs/TECHNICAL_ARCHITECTURE.md`
- `project-docs/DEVELOPMENT_ROADMAP.md`
- `project-docs/DESIGN_DECISIONS.md`
- `project-docs/CHANGELOG.md`
- `README.md` — development-status/documentation index

### M0 foundation (2026-12-07; committed in `bd336ea`)

New:

- `assets/README.md`, `assets/LICENSES.md`, `assets/manifest.json`
- `src/shared/config/features.ts`, `src/shared/config/features.test.ts`
- `src/shared/assets/manifest.ts`, `src/shared/assets/manifest.test.ts`
- `src/shared/maps/schema.ts`, `src/shared/maps/schema.test.ts`
- `src/shared/sim/spatialHash.ts`, `src/shared/sim/spatialHash.test.ts`
- `src/shared/render/lod.ts`, `src/shared/render/lod.test.ts`
- `src/shared/render/portalGraph.ts`, `src/shared/render/portalGraph.test.ts`
- `src/client/core/RenderBudget.ts`, `src/client/core/RenderBudget.test.ts`
- `src/client/assets/AssetLoader.ts`
- `scripts/validate-assets.ts`

Modified:

- `src/shared/maps/types.ts` — optional rooms/portals/minimap/version types
- `src/shared/maps/index.ts` — gameplay/visual views and collider hash
- `src/client/core/Renderer.ts` — budget profiles, frame statistics, getStats, frame info reset
- `src/client/core/Game.ts` — feature flags and debug render stats
- `scripts/browser-perf.ts` — p50/p95/p99/1% low, budget and memory reporting
- `package.json` — `assets:validate`, `test:assets`, new unit tests in `test:unit`
- `README.md` — M0 status note (docs only)

### M1 vertical slice (2026-12-07 end-of-day; committed in `bd336ea`)

New:

- `src/client/ui/Minimap.ts` — minimap and full tactical map renderer.
- `src/client/world/WorldWeapons.ts` — cached third-person weapon geometry/materials.
- `scripts/browser-m1.ts` — focused Foundry Zero/minimap/pilot browser test.
- `scripts/m1-isolate.ts` — frame-cost isolation probe.

Modified:

- `src/shared/maps/neonFoundry.ts` — complete Foundry Zero rework, rooms/portals/minimap/spawns/anchors.
- `src/shared/maps/types.ts` — new block styles, block room tags, `alwaysVisible` rooms.
- `src/client/world/MapBuilder.ts` — room grouping/culling/global batching, static prop merging, Light-bar/prop pass, low-detail branches.
- `src/client/world/Materials.ts` — new material specs and Low-cost Lambert/basic path.
- `src/client/world/PilotModel.ts` — armored rig, LOD0/1/2, far impostor, third-person weapons, procedural animations.
- `src/client/world/LiveAvatars.ts`, `src/client/temporal/GhostController.ts` — loadout weapons, LOD, material depth-test helper.
- `src/client/player/ViewModel.ts` — redesigned weapons, arms, moving parts, static merging, improved reload/charge poses.
- `src/client/world/Effects.ts` — fixed muzzle light, shell casings, smoke puffs.
- `src/client/core/Game.ts` — minimap integration, M toggle, HUD throttle, feature/QA exposure.
- `src/client/core/Renderer.ts` — budget/adaptive changes, Low no-MSAA, 0.75 start, frame stats.
- `src/client/ui/HUD.ts`, `src/client/styles.css` — minimap/tactical-map markup and styling.
- `scripts/browser-perf.ts` — steady-state Low-first measurement and target reporting.
- `scripts/server-combat.ts` — map-agnostic grenade throw test.
- `package.json` — `qa:m1`, `qa:m1-isolate`.

No server simulation, protocol, gameplay rules or live/echo authority behavior was changed for M1.

### M2 map set (2026-12-10; uncommitted)

New:

- `src/shared/maps/build.ts` — shared `MapDraft` authoring helper and minimap helpers.
- `src/shared/maps/neonBazaar.ts`, `src/shared/maps/hadesDeep.ts`, `src/shared/maps/xenoArchive.ts`, `src/shared/maps/ironRequiem.ts` — four new map definitions.
- `scripts/browser-m2.ts` — all-map HUD/minimap/tactical-map/console QA.

Modified:

- `src/shared/maps/orbitalRift.ts` — Kepler-9 three-deck rework (rooms/portals/minimap/spawns/anchors).
- `src/shared/maps/cryoVault.ts` — Vesper three-level rework.
- `src/shared/maps/types.ts` — seven new block styles, ambience union, rain/spore/ash extras.
- `src/shared/maps/index.ts` — all seven map imports/registry.
- `src/shared/types.ts` — `MapId` union extended.
- `src/client/world/Materials.ts` — new block-style material specs.
- `src/client/world/MapBuilder.ts` — new particle fields, per-map décor dispatch and six décor builders, Low dust guard.
- `src/client/core/AudioManager.ts` — four new ambience beds.
- `src/client/ui/MenuUI.ts`, `src/client/styles.css` — map art/range tags for all seven maps.
- `server/validation.ts` — map IDs derive from `MAP_LIST`.
- `scripts/browser-maps.ts`, `scripts/browser-perf.ts`, `scripts/server-10p.ts` — all-map coverage and `LOOPHUNT_MAP` support.
- `scripts/server-scenarios.ts`, `src/client/player/PlayerController.test.ts` — positions updated for the reworked layouts.
- `package.json` — `qa:m2`.

No server simulation, protocol, gameplay rules or live/echo authority behavior was changed for M2.

### M3 minimap/HUD completion (2026-12-11; uncommitted)

New:

- `src/client/ui/minimapMath.ts` — pure level selection, floor-link derivation and accessibility palette helpers.
- `src/client/ui/minimapMath.test.ts` — level selection, cyclic floor switching, link derivation on all seven maps, palette checks.
- `scripts/browser-m3.ts` — Classic objectives, floor switching, legend, viewport fit, size/visibility/colour settings and console QA.

Modified:

- `src/client/ui/Minimap.ts` — floor browsing, derived links, mode-aware objectives, palette rendering, responsive tactical map.
- `src/client/ui/HUD.ts`, `src/client/styles.css` — floor hints, tactical legend, size classes and responsive panel.
- `src/client/ui/MenuUI.ts` — `HUD & MINIMAP` settings section and controls help.
- `src/client/core/Settings.ts` — minimap size/visibility/colour settings with validation.
- `src/client/core/Game.ts` — settings wiring, PageUp/PageDown, Classic beacons and reserved team/allies view fields.
- `package.json` — `qa:m3` and the new unit test.

No server, protocol, gameplay or authority behavior was changed for M3.

### M4 room lifecycle and handshake (2026-12-11; uncommitted)

New:

- `src/shared/config/version.ts` — `PROTOCOL_VERSION`, map-content hash and canonical `helloMessage()`.
- `scripts/server-rooms.ts` — multi-room isolation, host-close, closed-code and stale-handshake QA.
- `scripts/browser-m4.ts` — lobby and in-match host-leave client behavior.

Modified:

- `src/shared/types.ts` — `RoomClosedMessage`, handshake fields in `HelloMsg`.
- `src/client/net/NetworkClient.ts` — canonical hello, `VERSION_MISMATCH` handling.
- `src/client/core/Game.ts` — `roomClosed` handler and roster-update comment.
- `server/Room.ts` — removed host migration; added `closeRoom()` and `roomClosed` delivery.
- `server/RoomManager.ts` — hello protocol/map-version validation.
- `server/index.ts` — `/api/info` protocol/map version fields.
- `scripts/server-10p.ts` — verifies room close, closed-code rejection and stopped simulation.
- `scripts/server-combat.ts` — test-only firing-spot/retry hardening for pre-existing flakes.
- All server/browser QA scripts — canonical `helloMessage()` payloads.
- `package.json` — `qa:m4`; `qa:server` includes the room lifecycle suite.

No gameplay, combat, scoring or authority rules were changed for M4.

---

## 9. Next recommended task

**User review of M2 visuals, M3 minimap/HUD and M4 room lifecycle, then explicit approval before M5.**

Current verified state:

- All seven maps load in real two-client matches with 0 console errors (`qa:m2`).
- M3 passes floor switching, Classic objectives, tactical fit at 1280×720 and 1920×1080, legend and accessibility settings (`qa:m3`).
- M4 passes multi-room isolation, close-on-host-leave, closed-code rejection, stale-version rejection, client return-to-menu paths and the full server suite.
- 69/69 unit tests; Foundry 1080p Intel UHD Low after M3: **60.00 avg / 58.1 1% low / 0.75 scale**.
- Screenshots: `test-artifacts/30-<map>.png`, `test-artifacts/80-m2-<map>.png`; M3 viewport/legend behavior is asserted by `qa:m3` rather than captured.

M5 (optimization and soak) has not started. Do not begin M5 or further content work without explicit approval.

---

## 10. Handoff summary

LOOP HUNT is a working Three.js/TypeScript multiplayer FPS with a central authoritative Node server, temporal echoes, Anchor Sync, four weapons and **seven maps implemented in source**. The committed baseline is still Phase 2 + M0 + M1 on branch `v2` at `bd336ea` (pushed to `origin/v2`); `origin/main` remains at `37c57a5`. M0 added feature flags/map views/asset scaffolding/render budgets/LOD-portal-spatial-hash infrastructure. M1 rebuilt Neon Foundry as Foundry Zero and added the armored pilot/LODs, redesigned and third-person weapons, muzzle/shell/smoke FX, minimap and tactical map, room/portal culling and the Low-profile pass. M2 reworked Orbital Rift (Kepler-9) and Cryo Vault (Vesper), added Neon Bazaar, Hades Deep, Xeno Archive and Iron Requiem, extended styles/ambience/particles, added a shared map authoring helper and all-map QA. M3 completed minimap floor browsing (PageUp/PageDown), derived stair/jump-pad/portal links, Anchor/Classic objective markers, a tactical legend, minimap size/visibility and accessibility palettes, responsive tactical sizing and team-ready ally hooks that V1 never populates. M4 implemented close-on-host-leave with `roomClosed` and client return-to-menu, removed host migration, added the protocol/map-content hello handshake and multi-room isolation QA.

Verification as of 2026-12-11: typecheck clean, **69/69 unit tests**, asset validation, build 911.28 kB JS / 236.76 kB gzip with 62.43 kB CSS. Full `qa:server` passes (smoke, scenarios, combat, beacon, Anchor Sync, 10-player, room lifecycle); `qa:m1`, `qa:m2` (all seven maps), `qa:m3`, `qa:m4`, quickplay and production QA pass with 0 console errors. Per-map 1080p Intel UHD Low in the M2 session: 59.95 avg / 58.2–58.7 1% low / 0.75 scale; Foundry after M3: 60.00 avg / 58.1 1% low / 0.75 scale. M2, M3 and M4 source/docs remain **uncommitted** (user manages Git). Room-close-on-host-leave is now the implemented behavior; the centralized authoritative server remains the approved architecture. M2 visual sign-off and M3/M4 user review are still pending. The next session must read this file, check Git, and wait for explicit M5 approval before coding.
