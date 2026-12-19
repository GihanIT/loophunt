# LOOP HUNT — Development Roadmap

**Last updated:** 2026-12-10

**Status legend**

- **Done** — implemented and previously verified.
- **In progress** — actively being worked on.
- **Planned** — approved scope, not started.
- **Proposed** — discussed/planned but not yet approved for implementation.
- **Pending approval** — explicitly waiting on the user.
- **Deferred** — recorded future item, not scheduled.
- **Rejected** — decided against.

---

## 1. Completed milestones

### Phase 1 — Core game (Done)

- Three.js browser FPS with custom TypeScript simulation.
- Central authoritative Node.js/WebSocket server.
- Room codes, Quick Play, lobby, rematch, results.
- Four weapons, grenade, Loop Scan.
- Three maps: Neon Foundry, Orbital Rift, Cryo Vault.
- Procedural audio, HUD, menus, settings, quality profiles.
- Deployment documentation and PM2/nginx setup.

### Phase 2 — Perfect Deception, Phase Backlash, Anchor Sync (Done, 2026-12-06)

- Shared `PilotModel` for live bodies and echoes; no enemy labels/rings/trails.
- Server-authoritative Phase Backlash.
- Anchor Sync default mode with alignment, contests, 3-lock wins, rotation, sudden death.
- Classic Deathmatch retained.
- Paradox events; echo-echo paradox damage.
- Mode-aware HUD/results/scoreboard.
- Test evidence recorded in `README.md` and `DEVLOG.md`:
  - Typecheck clean, 32/32 unit tests passing, build succeeds.
  - Server, combat, paradox, beacon, Anchor Sync, 10-player, browser, menu, results, death/recon and production suites passed with 0 console errors.
  - Old Intel UHD 1080p baseline: Low ~59.8 FPS @0.76, Medium ~56.0 @0.72, High ~54.6 @0.64.

### Stage 1 — Visual/Map/Minimap Design (Done, 2026-12-07)

- Inspected the full client/server/shared architecture, maps, characters, weapons, rendering and networking.
- Identified technical limitations and upgrade path.
- Proposed seven map concepts.
- Agreed the design decisions recorded in `DESIGN_DECISIONS.md`.
- Revised the performance target to 60 FPS average / 1% low ≥50 at 1080p on Intel UHD, with adaptive 0.75–1.0 on Low and a stylized/low-detail-first default.
- Prepared the Stage 2 M0–M6 plan.
- No implementation started.

### Documentation system (Done, 2026-12-07)

- Added `CLAUDE.md` and `project-docs/` status, architecture, roadmap, decision and changelog documents.
- No game source changed.

### Stage 2 M0 — Foundation and baseline (Done, 2026-12-07)

- Feature flags (URL-driven, default off) and `Game` debug exposure.
- Gameplay/visual map views with legacy-map adapters; no map content edits.
- Asset manifest/validator/loader scaffolding and license policy; manifest currently empty.
- Render budget profiles, frame-time p50/p95/p99/1% low, texture-memory estimate and richer perf reporting.
- LOD selector, room/portal graph and spatial-hash collider broadphase infrastructure (not yet active in gameplay rendering).
- Verified: typecheck clean, **62/62 unit tests**, asset validation, build (797.08 kB JS / 206.60 kB gzip), server QA, browser QA, browser smoke and production QA all pass with 0 console errors.
- Baseline (1080p Intel UHD, legacy visuals): Low avg 59.6 FPS / 1% low 25.7 / scale 0.84; Medium 54.0 / 22.5 / 0.76; High 55.6 / 23.9 / 0.72. M1 target not met at M0.

### Stage 2 M1 — Foundry Zero vertical slice (Done, 2026-12-07)

- Foundry Zero rework under the existing `neon-foundry` map ID: three levels, structured rooms/corridors/catwalks/tunnels, semi-outdoor cargo bay, 10 spawns, 6 Anchors, 2 jump pads, room/portal graph and authored minimap.
- Armored pilot rig with LOD0/1/2 and far impostor; procedural idle/walk/run/crouch/jump/fire animation; third-person weapons; live/echo identical.
- Redesigned four viewmodels, first-person sleeves, moving parts, improved reload/charge/recoil; muzzle light, brass shells, smoke.
- Minimap and full tactical map on M; no enemy radar. M1 used authored Foundry floorplans and generated fallbacks for the two legacy maps; M2 replaced all fallbacks with authored floorplans.
- Room/portal culling and Low global batching; cheap Low materials; static prop/weapon merging; reduced particles/glows; HUD/minimap throttling.
- Verified: typecheck clean, **64/64 unit tests**, asset validation, build (842.30 kB JS / 219.68 kB gzip), server QA, full browser QA, `qa:m1`, browser smoke and production QA all pass with 0 console errors.
- **Low 1080p Intel UHD: 60.00 avg / 58.7 1% low / 0.75 scale — gate MET.** Medium 45.16 / 20.0 / 0.76; High 48.65 / 20.0 / 0.76 (not gate-compliant on this GPU).

---

## 2. Current milestone

**Stage 2 M0 — Foundation: COMPLETE (committed in `bd336ea`).**
**Stage 2 M1 — Foundry Zero vertical slice: COMPLETE (committed in `bd336ea`).**
**Stage 2 M2 — Remaining six maps: IMPLEMENTED IN SOURCE 2026-12-10; pending user visual review/sign-off.**
**Stage 2 M3 — Minimap/HUD completion: IMPLEMENTED AND VERIFIED 2026-12-11; user review pending.**
**Stage 2 M4 — Host-leave and room management: IMPLEMENTED AND VERIFIED 2026-12-11; user review pending.**

M3 and M4 were explicitly approved and completed in the 2026-12-11 session. **M5 has not started; do not begin M5 without explicit user approval.**

---

## 3. Stage 2 — Visual, map and minimap overhaul

### M0 — Foundation and baseline (Done, 2026-12-07)

**Goal:** Add the new pipeline underneath the existing game without changing gameplay or breaking the legacy build.

**Deliverables**

- Feature flags separating legacy visuals from the new pipeline.
- Asset pipeline:
  - GLB/KTX2/Draco or meshopt build step.
  - PBR texture sets, HDRIs, license/credits manifest.
  - Asset manifest with version/hash.
  - Runtime loaders and disposal/cache.
- Map data split:
  - Gameplay data: collision AABB proxies, spawns, Anchor nodes, jump pads, bounds, kill plane, room/portal graph.
  - Visual data: prefabs, props, lights, sky, decals, ambience, minimap floorplans.
- Migrate the three existing maps to the new schema while keeping legacy visuals.
- Renderer foundation:
  - Material profile system (cheap baked/vertex lighting on Low, fuller PBR on higher profiles).
  - Baked AO/lighting pipeline.
  - LOD, instancing/merging and room/portal culling infrastructure.
  - Spatial hash/BVH broadphase for collision/raycasts.
  - Post-processing stack scaffolding.
- Extend perf harness to record p50/p95/1% low FPS, frame time, draw calls, triangles, texture memory and render scale.

**Acceptance**

- Typecheck, unit tests, build and existing QA suites still pass. **Met:** 62/62 unit tests, typecheck clean, build succeeds, server/browser/production suites pass with 0 console errors.
- Legacy game visually/behaviourally unchanged with the new pipeline disabled. **Met:** feature flags default off; no map content or gameplay rules changed.
- No new console errors. **Met.**
- Baseline measurements recorded. **Met**, but the M1 1080p target is not met by the legacy baseline (Low avg 59.6, 1% low 25.7).

**Status:** Done 2026-12-07 (committed in `bd336ea`). Asset optimization/decoder tooling is deferred until real binary assets exist; M0 provides the manifest, validator, loader skeleton and license policy.

---

### M1 — Vertical slice: Foundry Zero + pilot + weapons + minimap (Done, 2026-12-07)

**Goal:** Prove the visual pipeline and the 60 FPS target on one complete map before producing six more maps.

**Deliverables**

- Foundry Zero rework:
  - Structured industrial reactor foundry: Crucible ring, Smelting Hall, Turbine Hall, Control Block, coolant tunnels, semi-outdoor loading bay.
  - Modular low-poly architecture, detailed props, baked AO/lighting, stylized PBR/atmosphere.
  - Collision proxies, spawns, Anchor nodes, jump pads where appropriate, portal graph.
- Armored humanoid pilot:
  - Helmet/visor, armor plates, backpack, pouches, emissive trim, player-colour accents.
  - LOD0/LOD1/LOD2; shared skeleton; original animation clips (idle, walk, run, crouch, jump/fall/land, fire, reload, hit, death/disintegration).
  - Live and echo identical; owner-only echo marker remains.
- Four redesigned weapons:
  - Detailed low-poly hero viewmodels with moving slides/bolts/magazines/pumps/coil assemblies.
  - First-person arms, equip/reload/fire animations, muzzle flash + light, smoke, shell ejection.
  - Third-person weapons on live pilots and echoes; optional weapon ID in loop data.
- Foundry Zero minimap:
  - North-up widget, current floor, level indicator, Anchor/jump-pad markers, owner echo.
  - Full tactical map on M.
  - No enemy radar except Loop Scan.
- Settings integration and legacy fallback.
- Visual audit: no enemy labels, health bars, rings or trails; live/echo identical.

**Performance gate (mandatory)**

- 1920×1080 on the current Intel UHD test machine.
- 60 FPS average and 1% low ≥50.
- Low profile: adaptive render scale 0.75–1.0; no shadows; no post; 1K textures; LOD1/2; budget targets.
- If the gate fails, simplify the map/kit/props/effects before M2. Do not proceed with six more maps until it passes.

**Acceptance**

- Foundry Zero playable with real input.
- Combat, Anchor Sync, Phase Backlash and echo identity unchanged.
- Minimap accurate.
- Measured perf numbers recorded.
- Zero console errors.
- **Stop for user visual review before M2.**

**Status:** **Done 2026-12-07 (committed in `bd336ea`).** M1 gate MET: Low 60.00 avg / 58.7 1% low / 0.75 scale at 1080p. Medium/High remain below 60 on Intel UHD.

---

### M2 — Remaining six maps (Implemented 2026-12-10)

**Goal:** Produce all seven maps to the proven M1 standard and budgets.

**Maps**

1. Foundry Zero (M1) — rework of Neon Foundry.
2. Orbital Rift: Kepler-9 — broken station over a gas giant; 3 decks.
3. Cryo Vault: Vesper — frozen black-site lab; 3 levels.
4. Neon Bazaar — cyberpunk market district; 3 levels.
5. Hades Deep — underground military silo; 3 levels.
6. Xeno Archive — alien research facility; 3 levels.
7. Iron Requiem — derelict capital ship; 3 decks.

**Per-map deliverables**

- Unique theme/kit/props, lighting, sky/weather, ambience, audio bed.
- Interconnected rooms, corridors, tunnels, chokepoints, multiple elevations.
- Spawns, Anchor nodes, jump pads where thematic, collision proxies, playable bounds/kill plane.
- Portal graph and minimap floorplans.
- Both Anchor Sync and Classic supported.
- Per-map performance gate on Low/Medium/High.

**Acceptance**

- All seven maps load and play with 2 and 10 players.
- No collision gaps, out-of-bounds escapes or unreachable Anchors/spawns.
- Distinct visual identity and atmosphere per map.
- Each map meets its profile budgets; misses are fixed by reducing detail, not accepted.
- Zero console errors.

**Status:** Implemented in source 2026-12-10. All six remaining maps are authored in `src/shared/maps/` with M1-standard rooms/portals/minimaps, per-map decor, ambience and particle fields. Verified: typecheck clean, 64/64 unit tests, `qa:server` all pass, 10-player capacity on all seven maps, `qa:m2` all seven maps with 0 console errors, browser smoke/menu/quickplay/features/maps and production QA pass. Per-map 1080p Low: 59.95 avg / 58.2–58.7 1% low / 0.75 scale; Foundry re-baselined at 59.95 in the same session, so the strict 0.05 shortfall is the environment refresh ceiling. **Pending user visual review/sign-off.** Medium/High per-map gates were not measured; Low is the approved gate profile.

---

### M3 — Minimap and HUD completion (Done, 2026-12-11)

**Deliverables**

- Multi-level floor switching, stair/jump-pad links, objective markers, full tactical map legend.
- Minimap settings (size/visibility), accessibility colors.
- Team-ready data hooks but no team gameplay in V1.
- Verify no enemy positions are exposed beyond Loop Scan.

**Acceptance**

- Minimap matches every map’s floorplan.
- No enemy radar.
- Full map works at 1280×720 and 1920×1080 without clipping.
- Negligible frame-time cost.

**Status:** Implemented and verified 2026-12-11. `PageUp`/`PageDown` floor browsing (6 s manual window, auto-follow, manual/direction indicator); derived stair/jump-pad/cross-floor portal links with small-map glyphs and tactical-map connectors; Anchor and Classic objective markers; five-entry tactical legend; minimap size/visibility/high-contrast/colourblind settings; reserved team/allies hooks never populated in V1 FFA. `qa:m3` passes including Classic beacons, both viewport resolutions and 0 console errors; `qa:m1`/`qa:m2` and production QA pass; **69/69 unit tests**. Foundry 1080p Intel UHD Low after M3: **60.00 avg / 58.1 1% low / 0.75 scale**. No enemy data is passed to the minimap. User visual review pending.

---

### M4 — Host-leave and room-management behavior (Done, 2026-12-11)

**Deliverables**

- Keep the approved centralized authoritative Node.js server on the hosted VPS; all rooms are managed by the central server.
- Host-leave behavior: **room closes** when the logical host leaves; notify remaining players cleanly.
- Replace/remove current host-migration path and update tests.
- Keep per-room map selection; verify multiple simultaneous rooms on different maps stay independent.
- Add build/map version handshake for compatible clients/assets.
- Invite links remain website URL + room code.
- Update docs to record the approved centralized-server architecture and room-close behavior.

**Acceptance**

- Two rooms on different maps run simultaneously.
- Host leaving closes only that room; other rooms unaffected.
- 10-player capacity and existing combat/Anchor suites pass.
- No cross-room state.

**Status:** Implemented and verified 2026-12-11. Host migration removed; `Room.closeRoom()` sends `roomClosed`, detaches remaining pilots and disposes the room. Client returns to the menu with a warning toast and keeps its session. `hello` now carries `protocol` + map content hash; stale clients receive `VERSION_MISMATCH` and are disconnected. `scripts/server-rooms.ts` verifies simultaneous rooms on different maps, disjoint snapshots, host-close isolation, continued simulation in the other room, closed-code rejection and stale-handshake rejection; `scripts/browser-m4.ts` verifies the lobby and in-match client paths. Full `qa:server` (including 10-player and combat/Anchor suites) and `qa:m4` pass; docs updated 2026-12-11. User review pending.

---

### M5 — Optimization and soak (Planned)

**Deliverables**

- Portal occlusion culling, LOD tuning, shadow/post budgets, texture memory, draw-call reduction.
- Validate spatial broadphase against brute-force collision/raycast results.
- 10-player server load and multi-room server load.
- Per-map/profile performance matrix with p50/p95/1% low FPS, frame time, draw calls, triangles, texture memory, render scale.
- Check download size against budget.
- Fix regressions; no unbounded memory/orphaned loops/ghosts.

**Acceptance**

- 60 FPS average / 1% low ≥50 at 1080p on Intel UHD on Low for Foundry Zero and all maps (or report exact shortfall and proposed scope cut).
- Medium/High targets met on appropriate hardware or measured honestly.
- No crashes, growth or orphaned state in soak.
- No new console/server errors.

**Status:** Planned.

---

### M6 — Polish, settings and documentation (Planned)

**Deliverables**

- Quality/texture/shadow/LOD/AA/minimap settings; adaptive quality tuning.
- Accessibility: colorblind-safe markers, reduce motion, UI scale where practical.
- Asset credits/license file.
- README/DEVLOG/PROJECT_STATUS/CHANGELOG updates with actual measured results.
- Production build verification, two-client and 10-player tests.
- Final visual audit of live/echo identity.

**Acceptance**

- Full suite green; production build verified.
- Docs match reality; no unverified performance claims.
- Known limitations and future items recorded.

**Status:** Planned.

---

## 4. Performance gates

| Gate | Target | Status |
| --- | --- | --- |
| Foundry Zero M1 gate | 1080p, Intel UHD, 60 FPS avg, 1% low ≥50, Low adaptive 0.75–1.0 | **MET 2026-12-07** — 60.00 avg / 58.7 1% low / 0.75 scale |
| M2 map gates | Same per map; Medium/High on appropriate hardware | Measured 2026-12-10: all seven maps 59.95 avg / 58.2–58.7 1% low / 0.75 scale on Low. Foundry also 59.95 in that session (refresh ceiling). Medium/High not gate-measured. Pending visual sign-off |
| M5 final gate | All maps/profiles measured; no regressions; download budget checked | Not started |

**Current assumption:** adaptive render scale is allowed on Low (0.75–1.0). If the user requires native 1.0 at all times, the detail budget must be tightened.

---

## 5. Map roadmap

| Map | Theme | Size/levels | Status |
| --- | --- | --- | --- |
| Foundry Zero | Molten reactor foundry | ~99×79 m, 3 levels | **Done — M1** |
| Orbital Rift: Kepler-9 | Broken orbital station | ~119×89 m, 3 decks | **Implemented — M2** |
| Cryo Vault: Vesper | Frozen research lab | ~99×87 m, 3 levels | **Implemented — M2** |
| Neon Bazaar | Cyberpunk market district | 108×88 m, 3 levels | **Implemented — M2** |
| Hades Deep | Underground military silo | 130×100 m, 3 levels | **Implemented — M2** |
| Xeno Archive | Alien research facility | 100×84 m, 3 levels | **Implemented — M2** |
| Iron Requiem | Derelict capital ship | 140×70 m, 3 decks | **Implemented — M2** |

`Aurora Bastion` (frozen military base) was discussed as an optional eighth map/stretch. It is **not approved** and not in the seven-map scope.

All maps are structured arenas, not open world. Exterior space is a vista/backdrop, not playable open terrain.

---

## 6. Deferred and future items

These are not part of the approved Stage 2 plan and are not scheduled:

- Teams (2v2/3v3) — not approved for V1.
- Reconnect/session recovery — currently absent.
- Bots/spectators — not required.
- Touch/gamepad support — desktop-first.
- Temporal Distortion Zones — optional, unimplemented.
- Assist rows in kill feed — assists credited as stat only.

---

## 7. Definition of done for Stage 2

- Asset pipeline and map data split implemented and tested.
- Seven maps built to the approved structured layouts and budgets.
- Armored pilot, four redesigned weapons, third-person weapons and animations implemented; live/echo identity verified.
- Minimap works on all maps, multi-level, no enemy radar.
- Foundry Zero and all maps meet the 60 FPS average / 1% low ≥50 target at 1080p on Intel UHD on Low, or an explicit measured shortfall and scope decision is recorded.
- Approved networking behavior: host-leave closes the room; multiple rooms/maps remain independent; version handshake.
- Existing gameplay invariants, controls, HUD information and tests preserved.
- Full QA matrix with 0 console errors; docs updated with real results.

---

## 8. Immediate next task

**M2 is implemented in source. Wait for user visual sign-off, then get explicit approval to start M3.**

All seven maps now exist with structured layouts, rooms/portals, authored minimaps, per-map decor/ambience and QA coverage. The remaining content gaps are authored binary assets, reusable prop kits and M3 minimap/HUD completion. Do not start M3 without explicit user approval.
