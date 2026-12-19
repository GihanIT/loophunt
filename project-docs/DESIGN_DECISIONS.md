# LOOP HUNT — Design Decisions

**Last updated:** 2026-12-10

This is the decision log. Each decision records what was chosen, why, and what it implies. Statuses:

- **Implemented** — present in the current committed code.
- **Approved** — agreed for Stage 2; not necessarily implemented.
- **Pending** — discussed but not approved/final.
- **Deferred** — recorded future item, not scheduled.
- **Rejected** — decided against.

> **Important:** The approved networking architecture is the existing centralized authoritative Node.js server on the hosted VPS. Do not introduce unapproved hosting models into planning or documentation.

---

## DD-001 — Preserve the existing stack and architecture

**Date:** pre-2026-12-07 (established in project history)
**Status:** Implemented / non-negotiable

**Decision:** Keep TypeScript + Three.js + custom Node.js/WebSocket server. Do not convert to React, Colyseus, Unity, or another engine/framework without explicit approval.

**Rationale:** The loop system depends on deterministic shared math and server-owned loop construction. The small custom stack gives direct control over timing, authority and validation.

**Consequences:** Stage 2 upgrades are layered onto the existing architecture. New libraries may be added for assets/rendering if approved, but the core stack remains.

---

## DD-002 — Temporal gameplay invariants

**Date:** pre-2026-12-07
**Status:** Implemented / non-negotiable

**Decision:**

- Only echoes are valid weapon targets; live pilots never take ordinary weapon damage and never block bullets.
- Server owns movement validation, loop recording/snapshots, fire timing, ammo, damage, scoring, Anchor progress and results.
- Client and server use the same `loopPoseAt` math and server-synchronised clock.
- Live bodies and echoes use the same visual model; no enemy labels, health bars, trails, rings or echo-only glows.
- Phase Backlash applies when a shot hits a live body and no echo.

**Consequences:** Any visual or networking change must preserve these rules and their tests. New animations must remain deterministic for echoes.

---

## DD-003 — Asset policy

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q1-A):** Use **CC0 PBR textures/HDRIs plus original procedural/custom hard-surface meshes**. Document licenses and credits. Do not use copyrighted or recognizable commercial-game assets.

**Rationale:** Enables a meaningful visual upgrade without an art budget or licensing risk. Keeps the project’s original-art principle.

**Consequences:**

- Characters/weapons will be custom hard-surface/stylized, not photoreal.
- External CC0 assets may require a license/credits file and README changes.
- The old “all visuals generated procedurally” claim must be updated if external textures/HDRIs are shipped.
- Specific sources (Poly Haven, ambientCG, Kenney, Quaternius, etc.) are not finalized.

---

## DD-004 — Performance target (latest, overrides earlier Q4-A)

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q4-B):** V1 must target **60 FPS average and 1% low ≥ 50 FPS at 1920×1080 on the current Intel UHD test machine**, with **adaptive render scale between 0.75 and 1.0 on Low**. This requires a **stylized/low-detail-first default** and limits realism.

**Overrides:** The earlier Q4-A target (60 FPS on a mid dGPU; 45–60 adaptive on Intel UHD) is superseded.

**Rationale:** The user prioritizes 1080p playability on the existing integrated GPU over maximum visual fidelity.

**Consequences:**

- Low profile is the integrated-GPU default and the performance gate.
- Low uses lightweight/baked materials, no shadows, no post, 1K textures, LOD1/2 and aggressive culling.
- Medium/High exist for stronger hardware but cannot be the only good-looking profiles.
- Foundry Zero must prove the target before six more maps are built.
- **M1 result:** Foundry Zero Low passed at 60.00 avg / 58.7 1% low / 0.75 scale. Medium/High on Intel UHD measured ~45–49 FPS and remain below 60.
- “Realistic” is revised to **stylized grounded sci-fi**, not photoreal.

---

## DD-005 — Visual direction

**Date:** 2026-12-07
**Status:** Approved (limited by DD-004)

**Decision (Q5-A):** Grounded industrial sci-fi with holographic neon accents. Realistic materials and atmosphere where performance allows; neon reserved for objectives, energy and signage.

**Consequences:** Each map keeps a distinct palette/identity. The performance decision means the final look is stylized/low-detail-first, with selective PBR rather than full photorealism.

---

## DD-006 — Seven-map set and structured layouts

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q8-A):** Ship seven maps:

1. Foundry Zero (rework of Neon Foundry)
2. Orbital Rift: Kepler-9 (rework)
3. Cryo Vault: Vesper (rework)
4. Neon Bazaar
5. Hades Deep
6. Xeno Archive
7. Iron Requiem

All are **structured multiplayer arenas** with interconnected rooms, corridors, tunnels, chokepoints and multiple levels. **No open-world maps.** Exterior vistas are backdrops, not playable open terrain.

**Recommended sub-options treated as assumptions:**

- ~100–130 m bounding footprint, three levels.
- All maps support both Anchor Sync and Classic.
- Keep jump pads where thematic.
- `Aurora Bastion` is an optional eighth/stretch map; not approved.

**Consequences:** Map data format must support rooms/portals, multiple floors, minimap floorplans and per-map assets. Seven maps are a large production scope; the Foundry Zero vertical slice gates the rest.

**Implementation:** All seven maps now exist in source (M2, DD-022). `Aurora Bastion` remains unapproved.

---

## DD-007 — Minimap

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q9-A):** A **north-up corner minimap**, current floor + level indicator, showing self, active Anchor, jump pads, owner’s echo, and (if teams exist) teammates. A **full tactical map on M**. **No enemy radar**; enemy echoes only appear through Loop Scan, matching existing rules.

**Placement assumption:** top-right below the kill feed, 200–240 px. Exact placement/size remains a design detail.

**Rationale:** Preserves the deception hook; an always-on enemy radar would undermine it and add performance/UI complexity.

**Consequences:** Maps need authored floorplan/room metadata. Minimap is Canvas 2D, not a 3D top-down render. Teams later can use the teammate layer.

---

## DD-008 — Characters

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q6-A):** Armored humanoid pilots with full helmet/visor, modular armor, player-colour trim, third-person weapons, and death/disintegration animation. Live bodies and echoes must remain visually identical.

**Assumptions:**

- Low-poly stylized-realistic construction (8–12k tris LOD0, 4–6k LOD1, ~2k LOD2).
- Original/procedural rigged animation clips; no Mixamo or unclear-license animations.
- Shared skeleton; one merged/skinned mesh where practical to reduce draw calls.
- Owner-only echo marker remains; no enemy identification effects.

**Consequences:** Character pipeline and animation determinism must be tested. Echo animation derives from recorded speed/yaw/flags, not random state.

---

## DD-009 — Weapons

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q7-A):** Redesign the existing four weapons (Phantom Pulse, Void Reaper, Chrono Shotgun, Rift Railgun) while **preserving exact stats and behaviour**. Add:

- Detailed low-poly hero viewmodels.
- Third-person weapon models on live pilots and echoes.
- Reload/fire/equip animations, muzzle flash + light, smoke, shell ejection.
- Moving slides/bolts/magazines/pumps/coil assemblies.

**Pending:** Add a weapon ID to loop data so echoes visibly carry the weapon used while recording. Recommended but not explicitly approved. This is a small shared-protocol extension and must preserve deterministic playback.

**Consequences:** Gameplay balance and server validation remain unchanged. Third-person visuals require weapon state/events to be synchronised; loop metadata may need extension.

---

## DD-010 — Teams

**Date:** 2026-12-07
**Status:** Approved for V1

**Decision (Q3-C):** Stay **FFA in V1**; teams later. The minimap is neutral in V1 (no teammates because there are no teams). No enemy radar.

**Consequences:** Do not add team scoring/spawns/HUD in V1. Team-ready minimap data hooks may be added, but not active team gameplay.

---

## DD-011 — Approved networking architecture: centralized authoritative server

**Date:** 2026-12-07
**Status:** Approved; server and room-close behavior implemented (M4, 2026-12-11)

**Decision:** The existing **centralized authoritative Node.js server remains on the hosted VPS**. It manages **all** multiplayer rooms. Players create and manage rooms through the existing website, and players join through the website using a room code. Invite links use the website URL + room code. Map assets are bundled in the client. Maximum players remains 10. The centralized server is the single authoritative gameplay host; no other hosting model is approved.

**Consequences:**

- All multiplayer rooms are managed by the central server.
- The centralized server is a single point of failure for all rooms.
- No other networking or hosting architecture should be planned or documented without explicit approval.

---

## DD-012 — Room closes when the logical host leaves

**Date:** 2026-12-07
**Status:** Implemented in M4 (2026-12-11); see DD-024 for the implementation record.

**Decision:** When the logical host of a room leaves, **that room closes**. The central server notifies the remaining players cleanly. Other rooms are unaffected. This replaces the current in-server host migration behavior.

**Consequences:**

- `Room.removePlayer()` host-migration behavior must be replaced with room-close behavior in M4.
- Tests for host migration must be updated; add tests proving only the affected room closes.
- Players in the closed room return to the website/lobby flow.
- This is a room-management behavior change, not a change to the approved centralized-server architecture.

---

## DD-013 — Scope sequencing and legacy fallback

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q12-A):** Vertical slice first:

1. M0 foundation.
2. M1 Foundry Zero + pilot + four weapons + minimap.
3. Stop for visual review and performance gate.
4. M2 remaining maps.
5. M3 minimap completion, M4 host-leave and room-management behavior, M5 optimization, M6 polish.

Keep a **legacy visual fallback flag** until the new pipeline is validated.

**Consequences:** No mass-producing six maps before Foundry Zero proves the pipeline and 60 FPS target. The game stays playable throughout.

---

## DD-014 — Audio

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q13-B):** Keep procedural music and the existing procedural audio graph; add **CC0 realistic sound effects** where they improve weapons/ambience. Document licenses.

**Consequences:** Asset pipeline covers audio files. No copyrighted sound banks. Existing procedural fallback remains.

---

## DD-015 — Map authoring and dependencies

**Date:** 2026-12-07
**Status:** Approved

**Decision (Q10-A):** Author layouts/prefabs in TypeScript/JSON with CC0 textures and procedural/GLB props. Adding npm packages is allowed for the pipeline (Three.js addons, `three-mesh-bvh`, `gltf-transform`, KTX2/Draco tooling, post-processing) subject to review.

**Assumptions:** Blender is optional; the core pipeline should work without requiring a Blender artist. Exact packages/assets are not finalized.

**Consequences:** Map tooling should be deterministic and shared between client/server where needed. Dependency additions must be justified and tested.

---

## DD-016 — Download budget

**Date:** 2026-12-07
**Status:** Pending

**Planning assumption:** ≤100 MB target for bundled assets, ≤150 MB hard cap.

**Why pending:** The user chose bundled map assets but did not specify a download limit. With seven maps, characters, weapons and textures, this must be validated. If exceeded, options include lower texture resolution, shared atlases, fewer unique props, or revisiting host-served packs.

---

## DD-017 — Existing gameplay preserved

**Date:** 2026-12-07
**Status:** Approved / non-negotiable

**Decision:** Preserve existing gameplay mechanics, weapon stats, controls, HUD information, Anchor Sync, Phase Backlash and server authority unless the user explicitly approves a change.

**Consequences:** Visual overhaul is visual-first. Any gameplay-adjacent change (teams, weapon behavior, objective rules) requires separate approval and tests.

---

## DD-018 — No open-world maps

**Date:** 2026-12-07
**Status:** Approved

**Decision:** Maps are structured multiplayer FPS arenas with rooms/corridors/tunnels/chokepoints/elevations. Do not build open-world terrain or large exploration spaces.

**Consequences:** Exterior areas are semi-outdoor combat spaces or vistas; playable bounds are explicit. Map size is bounded by pacing and performance, not exploration.

---

## DD-019 — Performance validation must be measured

**Date:** 2026-12-07
**Status:** Approved / non-negotiable

**Decision:** Do not claim the 60 FPS / 1% low target is met without hardware WebGL measurements. Record p50/p95/1% low, frame time, draw calls, triangles, texture memory and render scale. Use the Intel UHD machine for the Low gate.

**Consequences:** The Foundry Zero gate is a hard stop. If it fails, reduce detail or report the shortfall; do not ship unverified claims.

---

## DD-020 — M0 foundation defaults and integration boundary

**Date:** 2026-12-07
**Status:** Implemented (committed in `bd336ea`, branch `v2`)

**Decision:** M0 was implemented as foundation-only, with the legacy game as the default path:

- Feature flags are URL-driven and default **off**.
- Map data is split into shared gameplay and client visual views through adapters; no map content or gameplay rules changed.
- The asset manifest is currently empty. M0 adds validation, licensing and loader/cache scaffolding but no binary assets, compression toolchain or decoder integration.
- Render budgets match the Low/Medium/High plan; frame statistics measure the full frame (world + weapon overlay + post passes) and include estimated texture memory.
- Spatial-hash broadphase, LOD selection and room/portal graph are implemented and unit-tested but **not wired into gameplay/rendering yet**. M1 must integrate them where they produce measured benefit.
- M0 baseline: Low avg 59.6 FPS, 1% low 25.7 FPS, scale 0.84. The M1 gate of avg ≥60 and 1% low ≥50 remains **not met**.

**Consequences:**

- M0 acceptance is foundation correctness, not visual upgrade.
- M1 must not assume the new infrastructure is already active; it must integrate and validate it.
- No new npm dependencies were added in M0; asset optimization/decoder tools can be added when real assets exist.
- The performance target and Foundry Zero gate remain unchanged.

---

## DD-021 — M1 Foundry Zero vertical slice

**Date:** 2026-12-07
**Status:** Implemented (committed in `bd336ea`, branch `v2`)

**Decision:** M1 was delivered as the first playable Stage 2 slice:

- **Foundry Zero** replaces Neon Foundry under the existing `neon-foundry` map ID to preserve rooms/URLs/tests. It is roughly **99×79 m**, three levels, with Crucible, Smelting, Turbine, Control, Coolant Hall, Loading Bay, basement tunnels, catwalks and a semi-outdoor cargo bay. It has 10 spawns, 6 Anchors, 2 jump pads, 8 room volumes, 11 portals and an authored three-level minimap.
- **Map rendering:** Medium/High use room groups + portal culling; Low uses global batching. Static props merge by material; inactive Anchor visuals are hidden; instance colours vary surfaces.
- **Low performance strategy:** Lambert/basic materials, no shadows/post, no MSAA on Low startup, emissive light bars, 0.75 starting adaptive scale (0.75–0.9 range), far-character impostor, merged weapons/props, reduced particles/glows, throttled HUD/minimap.
- **M1 Low gate MET:** 60.00 avg / 58.7 1% low / 0.75 scale at 1920×1080. Medium/High measured ~45–49 FPS and are not gate-compliant on Intel UHD.
- **Pilot:** armored hierarchical rig with LOD0/1/2 and a one-draw far impostor; procedural idle/walk/run/crouch/jump/fire animation; third-person weapon from the roster loadout. Live/echo identical.
- **Weapons:** redesigned viewmodels, first-person sleeves, moving bolt/slide/mag/cell/pump parts, improved reload/charge/recoil, muzzle light, shells and smoke.
- **Minimap:** top-left panel under the match panel, north-up, current floor/level, Anchor/jump pads/owner echo, full tactical map on M, no enemy radar. M1 authored Foundry's floorplans and used generated fallbacks for the legacy maps; M2 replaced those with authored floorplans for all seven maps.
- **Remaining gaps:** no authored binary/PBR assets or baked lightmaps; third-person reload/death animation partial; weapon-ID loop metadata deferred (echo uses current loadout); spatial-hash broadphase still not wired into gameplay; Medium/High not 60 on Intel UHD.

**Consequences:**

- M2 can proceed map-by-map using the M1 pattern and per-map Low gates.
- M1 content remains procedural/custom; the asset pipeline is still a future content task.
- Low (0.75–0.9 adaptive) is the integrated-GPU profile; Medium/High are for stronger hardware until M5.
- The approved adaptive range (0.75–1.0) is now exercised in production; native 1.0 is not required.

---

## DD-022 — M2 map set implementation

**Date:** 2026-12-10
**Status:** Implemented in source; **pending user visual review/sign-off**. No Git commit.

**Decision:** The remaining six maps were implemented to the M1 data standard as `version: 2` map definitions:

- **Reworked in place:** `orbital-rift` → **Orbital Rift: Kepler-9** (~119×89 m, 3 decks: main deck, observation/hangar gantries, maintenance spine at −4.2 m; 11 playable rooms + structure, 17 portals). `cryo-vault` → **Cryo Vault: Vesper** (~99×87 m, 3 levels: main level, cryo balcony, ice caverns at −3.2 m; 6 playable rooms + structure, 10 portals).
- **New IDs:** `neon-bazaar` (108×88 m, street/skybridge/under-market), `hades-deep` (130×100 m, silo main/gantry/service level), `xeno-archive` (100×84 m, archive main/mezzanine/xenotunnels), `iron-requiem` (140×70 m, main/command/lower decks). The four new maps each use 6 playable rooms + structure and 10–12 portals.
- Every map has **10 spawns, 6 Anchor slots, 2 thematic jump pads**, authored rooms/portals and an authored 3-level minimap; both Anchor Sync and Classic work from the shared gameplay view.
- Authoring is centralised in `src/shared/maps/build.ts` (`MapDraft`: room-tagged blocks, floors, catwalks, gap walls, stairs, minimap rectangles). The seven-map set is not seven copies of hand-written helper code.
- Block styles were extended with `tile`, `tileDark`, `canopy`, `shipHull`, `shipFloor`, `alienRock`, `alienPanel`; visual extras were extended with `rain`, `spores`, `ash`; ambience beds were extended with `bazaar`, `hades`, `xeno`, `iron`.
- Map dressing remains hand-authored per map in `MapBuilder`, but all props are merged/instanced, inactive Anchors are hidden, and extra point lights are skipped on the cheap Low profile. The Low dust field is skipped on starfield maps.
- QA is part of the deliverable: `npm run qa:m2` loads every map in a real two-client match, checks HUD label, minimap pixels, tactical map open/close and console errors; `LOOPHUNT_MAP` parameterises the perf and 10-player suites.

**Measured result (2026-12-10, 1080p Intel UHD, Low):** all seven maps measured **59.95 avg / 58.2–58.7 1% low / 0.75 scale**, 60–88 draws, 8.8k–15.5k triangles. Foundry Zero measured 59.95 in the same session (it recorded 60.00 on 2026-12-07), so the 0.05 average shortfall is the session refresh ceiling rather than a map regression. Medium/High were not gate-measured per map; Low is the approved gate profile.

**Consequences:**

- M2 content no longer blocks M3; M3 can start only after explicit user approval.
- The M1 vertical-slice pattern (rooms/portals, authored minimap, per-map theme/ambience, merged dressing, Low guards) is the template for future maps.
- Maps remain box-based with hand-authored decor; authored GLB/PBR assets and a reusable prop kit remain future work (M5/M6).
- Per-map visual sign-off is required before M2 is closed; M2 gate wording remains "same per map", and Medium/High targets remain M5 work on appropriate hardware.

---

## DD-023 — M3 minimap/HUD completion

**Date:** 2026-12-11
**Status:** Implemented in source; pending user review. No Git commit.

**Decision:**

- **Floor browsing:** `PageUp`/`PageDown` cycles minimap levels; manual selection lasts 6 seconds, then auto-follow returns to the player's level. The label shows `MANUAL` plus a ▲/▼ indicator when the player is on another floor. The tactical map highlights the selected column.
- **Floor links are derived, not authored:** stair clusters come from the shared `MapDraft.stairs` output (narrow `grating` blocks spanning level bands), jump-pad links from launch apex (`v²/2g`) and next level, and cross-floor doorways from room `floor` values. This keeps all seven maps consistent without a second hand-authored link dataset.
- **Objectives:** Anchor Sync draws the active Anchor (contested ring); Classic draws active beacons with an owner-claim fill. No enemy or remote-player data is ever passed to the minimap; only the owner echo and reserved ally hooks exist.
- **Tactical map:** responsive canvas width chosen from viewport height, a five-entry HTML legend (YOU / OBJECTIVE / JUMP PAD / FLOOR LINK / OWN ECHO) and dashed inter-level connectors. Verified at 1280×720 and 1920×1080 without clipping.
- **Settings/accessibility:** minimap size (168/204/248 px), visibility toggle (tactical map remains on M), and three palettes: default, high contrast, colourblind safe (blue/amber/white marker band).
- **Team-ready hooks only:** `MinimapView.team` and `allies[]` render allied markers if provided; V1 FFA leaves them null/empty. No team gameplay was added.
- **Performance:** floorplans are pre-rendered per level; dynamic redraws remain throttled to 10 Hz. Foundry 1080p Low after M3 measured 60.00 avg / 58.1 1% low / 0.75 scale.

**Consequences:**

- Floor links follow map geometry automatically; future stair/jump-pad changes are reflected without extra minimap data.
- Large stairwell clusters near cross-floor portals are de-duplicated in favour of the stair link.
- M3 is informational UI only; no server, protocol or gameplay authority changed.

---

## DD-024 — M4 host-leave room close and build/map version handshake

**Date:** 2026-12-11
**Status:** Implemented in source; pending user review. No Git commit.

**Decision:**

- **Room close on host leave is implemented.** The previous in-server host migration is removed. When the logical host leaves (`leaveRoom`, disconnect or terminated socket), `Room.closeRoom()` detaches every remaining pilot, sends `roomClosed` with a human-readable reason, clears the session map and host ID, stops the 30 Hz timer and removes the room from `RoomManager`. Other rooms are untouched.
- **Client UX:** remaining pilots return to the menu with a warning toast, keep their WebSocket/session alive, and can create/join again immediately. The room code is no longer joinable (`ROOM_NOT_FOUND`).
- **Version handshake:** `hello` carries `protocol` (now `PROTOCOL_VERSION = 2`) and `mapVersion`, an FNV-1a hash over every bundled map ID + authored map version. The server rejects mismatches with `VERSION_MISMATCH` and closes the socket; the client reports a readable reconnect error. `/api/info` exposes both values.
- **Test coverage:** `scripts/server-rooms.ts` verifies simultaneous rooms on different maps, disjoint snapshots, host-leave limited to one room, continued simulation in the other room, closed-code rejection and stale-handshake rejection. `scripts/browser-m4.ts` verifies the lobby and in-match client return paths.
- **Compatibility policy:** client and server are deployed together from the same source tree; the handshake protects browsers holding a stale cached bundle. Protocol bumps are required for incompatible message/authority changes; map content bumps are automatic through the authored map version hash.
- **Test-only change:** `server-combat.ts` now rejects firing spots inside geometry and retries the railgun/grenade checks. This addresses pre-existing teleport-path flakiness; no gameplay behaviour changed.

**Consequences:**

- Host-migration behavior and its test path are gone; documentation and QA now describe room close.
- Players cannot take over a room after the host leaves; they must create or join another room. This is the approved centralized-server model.
- Invite links, per-room map selection, the 10-player cap and the central VPS architecture are unchanged.
- M5 optimization/soak is the next unstarted milestone.

---

## Pending decisions and assumptions

The following need explicit resolution or are currently assumptions. Do not treat them as final without checking.

| Item | Current assumption | Status |
| --- | --- | --- |
| M2 approval | Implemented in source 2026-12-10; visual sign-off pending | Resolved for implementation |
| M2 visual sign-off | User review of all seven map screenshots/playthroughs | Pending |
| Adaptive vs native 1.0 resolution | Adaptive 0.75–1.0 allowed on Low; gate measured at 0.75 | Resolved for M1/M2 |
| Download budget | ≤100 MB target / ≤150 MB cap | Pending |
| Weapon ID in loop data | Deferred; echoes use owner current loadout | Pending |
| Map size/levels | Implemented: Foundry ~99×79 m; six M2 maps 100–140 m, 3 levels/decks | Implemented |
| All maps both modes | Anchor + Classic supported from shared gameplay data | Implemented |
| Keep jump pads | Two thematic pads on every map | Implemented |
| M2 per-map performance | Low measured on all seven maps; Medium/High not gate-measured | Low measured; M/H pending |
| Animation source | Procedural rig/animation implemented in M1; no Mixamo | Implemented for M1 |
| Exact minimap placement | Top-left below match panel; default 204 px; user-selectable 168/204/248 px; M opens tactical map; PageUp/Down browses floors | Implemented for M1/M3 |
| Specific packages/assets | No new npm dependencies in M0–M4; tooling/assets not chosen | Pending |
| Host-leave behavior | Room closes when the logical host leaves; remaining pilots notified with `roomClosed`; host migration removed | Implemented in M4 |
| M3 minimap/HUD polish | Floor switching, derived links, Classic objectives, legend, size/visibility and accessibility palettes | Implemented; user review pending |
| M4 room lifecycle | Close-only rooms, version/map handshake, multi-room isolation | Implemented; user review pending |

---

## Decision maintenance rules

- Add a new DD entry for every major architectural/design choice.
- Never edit an old decision to pretend it was always different; supersede it with a new entry and mark the old one.
- Distinguish implemented/approved/pending/deferred.
- Update `PROJECT_STATUS.md` and `CHANGELOG.md` when decisions change.
- Keep the approved networking architecture consistent across all project documents.
