# LOOP HUNT — Technical Architecture

**Last updated:** 2026-12-10 (M2 map set)
**Status legend:** **Implemented** = present in the working source. Phase 2 + M0 + M1 are committed on branch `v2` at `bd336ea`; the M2 source, QA scripts and docs update are uncommitted. **Planned / Proposed** = agreed or proposed for later milestones but not implemented. **Deferred** = recorded future item, not scheduled.

This document describes the architecture as it exists in the repository. Where it describes future work, it is explicitly marked.

---

## 1. High-level topology (implemented)

```
Desktop browser
  ├─ Three.js renderer + DOM HUD/menus
  ├─ Game orchestration (Game.ts)
  ├─ Client movement prediction (PlayerController)
  ├─ Echo playback from shared loop math
  └─ WebSocket client
          │  JSON messages, /ws
          ▼
Node.js authoritative server
  ├─ RoomManager: sessions + rooms
  ├─ Room: 30 Hz simulation, combat, loops, Anchor Sync, results
  ├─ Validation: sanitisation, anti-cheat/rate limits
  └─ Serves built client (dist/) in production
```

There is **one central Node process** hosting all rooms today. A room “host” is a logical room owner, not the machine running the simulation. See §12 for the approved hosting architecture.

---

## 2. Repository map

| Path | Responsibility |
| --- | --- |
| `index.html` | Vite entry page |
| `src/client/main.ts` | Boots the `Game` class |
| `src/client/core/Game.ts` | Main orchestration: networking, lobby/match lifecycle, world build, input, HUD integration, render loop, debug API |
| `src/client/core/Renderer.ts` | WebGL renderer, camera, quality profiles, bloom composer, environment map, adaptive resolution |
| `src/client/core/Settings.ts` | Persisted user settings (`localStorage`, key `loophunt.settings.v2`) |
| `src/client/core/InputManager.ts` | Pointer lock, keyboard/mouse input |
| `src/client/core/AudioManager.ts` | Procedural WebAudio graph, music, ambient beds, buses, positional sound |
| `src/client/net/NetworkClient.ts` | WebSocket transport and server-clock estimation |
| `src/client/player/PlayerController.ts` | Client movement/camera prediction and collision |
| `src/client/player/ViewModel.ts` | First-person weapon models and animations |
| `src/client/world/MapBuilder.ts` | Builds map geometry, lighting, sky, anchors, jump pads, particles, decor |
| `src/client/world/Materials.ts` | Procedural material library and surface shader |
| `src/client/world/PilotModel.ts` | Shared character body for live players and echoes |
| `src/client/world/LiveAvatars.ts` | Renders other players’ live bodies |
| `src/client/world/Effects.ts` | Tracers, particles, rings, explosions, grenades, event lights |
| `src/client/world/MenuScene.ts` | Animated 3D menu background |
| `src/client/temporal/GhostController.ts` | Echo rendering and deterministic playback |
| `src/client/ui/MenuUI.ts` | Menu, lobby, how-to, settings, maps page |
| `src/client/ui/Minimap.ts` | Minimap/tactical-map renderer: floor selection, derived links, objectives, palettes |
| `src/client/ui/minimapMath.ts` | Pure level selection, floor-link derivation and accessibility palette helpers |
| `src/client/ui/HUD.ts` | In-match HUD, scoreboard, results, pause, death/recon |
| `src/client/ui/UIManager.ts` | UI composition and callbacks |
| `src/client/styles.css` | Full UI styling |
| `src/shared/constants.ts` | Shared tick/loop/match/movement/network constants |
| `src/shared/types.ts` | Protocol and state types |
| `src/shared/config/version.ts` | Protocol version, map-content hash and canonical hello payload |
| `src/shared/config/weapons.ts` | Weapon, grenade, scan config; damage/falloff helpers |
| `src/shared/temporal/loopMath.ts` | Deterministic loop playback/build, cycle/boundary math |
| `src/shared/temporal/encoding.ts` | Compact loop wire encoding |
| `src/shared/sim/collision.ts` | AABB collision, cylinder movement, step-up, grounding |
| `src/shared/sim/raycast.ts` | Ray/AABB, ray/sphere, ray/capsule, ghost/live-body hit tests, LOS |
| `src/shared/maps/types.ts` | Map DSL: blocks, styles, spawns, beacon slots, jump pads, theme, rooms/portals/minimap |
| `src/shared/maps/build.ts` | Shared `MapDraft` authoring helper and minimap rectangle helpers |
| `src/shared/maps/neonFoundry.ts` | Foundry Zero definition (M1) |
| `src/shared/maps/orbitalRift.ts` | Orbital Rift: Kepler-9 definition (M2) |
| `src/shared/maps/cryoVault.ts` | Cryo Vault: Vesper definition (M2) |
| `src/shared/maps/neonBazaar.ts` | Neon Bazaar definition (M2) |
| `src/shared/maps/hadesDeep.ts` | Hades Deep definition (M2) |
| `src/shared/maps/xenoArchive.ts` | Xeno Archive definition (M2) |
| `src/shared/maps/ironRequiem.ts` | Iron Requiem definition (M2) |
| `src/shared/maps/index.ts` | Map registry, gameplay/visual views, collider cache |
| `server/index.ts` | HTTP static server, `/health`, `/api/info`, WebSocket server |
| `server/RoomManager.ts` | Sessions, room creation/join/quick play/leave, room stats |
| `server/Room.ts` | Authoritative room simulation and match lifecycle |
| `server/session.ts` | Per-player authoritative state shape/factory |
| `server/validation.ts` | Input sanitisation and validation |
| `scripts/*.ts` | Server, browser, perf, production QA suites |
| `dist/` | Built client output (git-ignored) |
| `test-artifacts/` | Screenshots/logs from QA (git-ignored) |

---

## 3. Client architecture

### Boot and orchestration

- `src/client/main.ts` creates the `Game` instance with the canvas and UI root.
- `Game` owns:
  - `Renderer`, `SettingsStore`, `InputManager`, `AudioManager`, `NetworkClient`.
  - `PlayerController`, `ViewModel`, `MenuScene`.
  - `UIManager` (menus + HUD).
  - Active match state: room, roster, map, mode, phase, snapshots, loops, results.
- The render loop uses `requestAnimationFrame`; `Game.frame()` clamps `dt` to 0.05 s for stability.
- Menu and match use separate Three.js scenes; the weapon is rendered as a separate overlay scene on top of the world.
- Pointer lock drives aiming; Escape pauses/releases; the HUD lock overlay handles first engagement.

### World build

`Game.buildWorld()`:

1. Creates a new `THREE.Scene`, theme background/fog.
2. Applies `Renderer.setupEnvironment(scene)` (PMREM environment where enabled).
3. Creates `MapBuilder(map, profile)` and adds its root.
4. Creates `Effects`, `GhostController` and `LiveAvatars`.
5. Sets roster/self IDs on ghosts and live avatars.
6. Calls `PlayerController.setMap(map, colliders)`.

`Game.cleanupWorld()` disposes ghosts, avatars, effects, map builder and clears the scene. Map changes rebuild the world.

### Client movement

- `PlayerController` is a local predicted capsule/cylinder movement controller using the shared `movePlayer` collision code.
- Movement input is sampled at 30 Hz and sent to the server.
- Server validation corrects impossible movement; the client does not decide damage, loops or scores.
- Jump pads are map data; the client and server both apply their impulses through the shared movement model.

### Echo rendering

- `GhostController` receives server-built `LoopData` and renders one echo per owner.
- Playback uses `loopPoseAt(loop, serverTime)` from `src/shared/temporal/loopMath.ts`.
- Echo animation derives from recorded position/speed/yaw/flags; no random echo-only motion.
- Echoes and live bodies use the same `PilotModel` geometry/material language.
- The owner sees a small “YOUR ECHO” marker; enemies see no echo label, ring, trail or glow.

---

## 4. Shared simulation and temporal system

### Timing constants (`src/shared/constants.ts`)

| Constant | Value | Meaning |
| --- | --- | --- |
| `TICK_RATE` | 30 Hz | Authoritative simulation |
| `INPUT_RATE` | 30 Hz | Client input send rate |
| `SNAPSHOT_RATE` | 20 Hz | Server state snapshots |
| `RECORD_HZ` | 20 Hz | Echo recording sample rate |
| `LOOP_MS` | 10,000 | Echo duration |
| `LOOP_SAMPLES` | 200 | Exactly 10 s at 20 Hz |
| `LOOP_COMMIT_COOLDOWN_MS` | 2,000 | Time between commits |
| `LOOP_ACTIVATION_DELAY_MS` | 180 | Echo materialisation delay |
| `MATCH_MS` | 5 min | Default match length |
| `COUNTDOWN_MS` | 3,000 | Pre-match countdown |
| `WARMUP_MS` | 10,000 | Initial recording window |
| `RESPAWN_MS` | 3,000 | Respawn delay |
| `RECONSTRUCTION_MS` | 10,000 | Post-respawn recording |
| `MAX_PLAYERS` / `MIN_PLAYERS` | 10 / 2 | Room capacity |
| `ANCHOR.targetLocks` | 3 | Anchor win condition |
| `ANCHOR.captureMs` | 2,500 | Required alignment time |
| `ANCHOR.rotateMs` | 40,000 | Fallback Anchor rotation |
| `ANCHOR.suddenDeathMs` | 60,000 | Overtime safety window |
| `PHASE_BACKLASH.damage` | 12 | Self-damage for live-body-only shot |

### Loop math (`src/shared/temporal/loopMath.ts`)

- `buildLoop()` converts server-owned samples into a `LoopData` with interleaved `Float32Array` positions, yaw and flags.
- `loopPoseAt()` interpolates position linearly and yaw along the shortest arc; the last sample holds until the cycle wraps.
- `loopCycleAt()`, `loopIsActive()` and `loopBoundary()` provide cycle/visibility math.
- Both client and server use the same function with server-synchronised time. This is the core determinism contract.
- Wire encoding (`encoding.ts`) uses 9 bytes per sample, base64-encoded.

### Loop lifecycle

1. Server samples each live player’s validated position at 20 Hz into a rolling 200-sample buffer.
2. Pressing E sends a commit request; the server snapshots its own buffer into an immutable `LoopData`.
3. The server assigns the activation time; clients never supply loop contents or timestamps.
4. The new echo appears after the activation delay; the previous echo remains until the swap.
5. On elimination, the player respawns after 3 s, records privately for 10 s, then automatically enters a fresh echo.

---

## 5. Server architecture

### `server/index.ts`

- Node HTTP server serving `dist/` in production with SPA fallback.
- `/health` and `/api/health` return uptime and room/session/player counts.
- `/api/info` returns name/version/max players plus `protocol` and `mapVersion`.
- WebSocketServer on `NET.wsPath` (`/ws`) with `maxPayload` and no per-message deflate.
- 30 s heartbeat ping/pong; stale sockets terminated.
- 60 s stats logging.
- Graceful SIGINT/SIGTERM shutdown.
- Static MIME map includes HTML, JS, CSS, JSON, images, fonts, maps and WebP.

### `server/RoomManager.ts`

- Owns all WebSocket sessions and all rooms.
- Session creation assigns an 8-character ID and a `send()` wrapper.
- Per-message rate limit: 220 messages/s, max raw message length 60,000.
- Message dispatch: `ping`, `hello`, `createRoom`, `joinRoom`, `quickPlay`, `leaveRoom`, `setProfile`; otherwise forwarded to the room.
- `hello` validates `protocol` (`PROTOCOL_VERSION`) and `mapVersion` (FNV-1a hash of map IDs + authored map versions), sanitises name/colour/loadout and returns `helloOk` with server time. Version mismatch sends `VERSION_MISMATCH` and closes the socket.
- `createRoom`: 5-character code from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, map sanitised/defaults to `neon-foundry`.
- `joinRoom`: normalises/checks room code, rejects missing/full/in-progress rooms.
- `quickPlay`: joins the most-populated open public room; otherwise creates a public room with a random map and notifies the player.
- `leaveRoom` / socket close: removes the player from the room.
- Ensures unique player colours within a room.
- Room codes are unique within the central process only.

### `server/Room.ts`

- One `setInterval` tick at 30 Hz (`TICK_MS`).
- Room state: code, public flag, host ID, map ID, mode, phase, sessions, colliders, timer, timers/scores.
- Lobby: host-only map/mode changes; readiness; 2+ players required; start match sends `beginMatch` with map, mode, countdown/warmup times, roster and host ID.
- Match phases: `lobby` → `countdown` → `warmup` → `active` → `ended`.
- Input handling validates movement rate/limits; recordings are server-built.
- Combat handling validates weapon, fire interval, magazine/reload/charge state, muzzle origin tolerance, pellet count/cone; raycasts against echoes and world; live-body-only shots apply Phase Backlash to the shooter.
- Anchor Sync: server tracks active Anchor, rotation, contests, per-player progress/locks, sudden death and results.
- Classic: beacons, kills/assists/paradox scoring, scoreboard/results.
- Snapshots at 20 Hz to all sessions; per-player self state; shot/event messages.
- Results are server-decided; rematch/back-to-lobby are host actions.
- **Host-leave behaviour:** `removePlayer()` calls `closeRoom()` when the logical host leaves. Remaining sessions receive `roomClosed`, are detached (`room = null`), the host ID and session map are cleared, the tick timer is stopped and the room is removed from `RoomManager`. Explicit leave, disconnect and terminated sockets all use this path. There is no host migration.

### `server/session.ts`

Per-player authoritative state includes:

- Identity: name, colour, loadout, profile-ready.
- Lobby readiness.
- Live movement: position, yaw, pitch, flags, last input time/sequence, RTT, validated live-position history.
- Recording: rolling buffer, record start/next sample, active loop, commit cooldown.
- Lifecycle: health, status, respawn/reconstruction timestamps.
- Combat: current weapon, per-weapon ammo/reload/fire timers, charge start, grenades, scan cooldown, damage direction/timestamp.
- Scoring: score, kills, deaths, assists, paradoxes, beacon scores, damage dealt, weapon kills, damage log, beacon claims.
- Anchor: progress, contested, locks.
- Abuse protection: message window/count.

### Authority and security model

- Server owns recording buffers and creates every `LoopData`.
- Movement rate-limited and validated; impossible jumps trigger correction.
- Shots validate weapon, fire timing, ammo/reload/charge, origin tolerance, pellet count/cone before raycasts.
- Live bodies are never damage targets; a server-side ray test detects a live-body-only shot for Phase Backlash.
- Anchor progress/contests/locks/sudden death are computed from server-owned positions/loops.
- Damage, assists, eliminations, respawns, paradoxes, beacon claims and results are server decisions.
- Names/colours/map IDs/modes/loadouts are sanitised; message rates capped; host-only actions permission-checked.
- QA hooks enabled only via environment flags.

---

## 6. Networking protocol (implemented)

- Transport: WebSocket, JSON, path `/ws`; development Vite proxy to `127.0.0.1:3001`.
- Handshake: `hello` carries `protocol` + `mapVersion`; the server rejects stale clients with `VERSION_MISMATCH` before `helloOk`.
- Client clock: `helloOk` provides server time; `ping`/`pong` every 2 s estimates offset and RTT (EMA).
- Input: 30 Hz movement updates with sequence number.
- Snapshots: 20 Hz; compact player tuples plus self state; clients interpolate remote live bodies.
- Loops: server-built `LoopData`, compact 9-byte/sample wire format, base64.
- Events: shots, hits, backlash, grenade spawn/explode, paradox events, Anchor state, kill feed, scoreboard/room updates, results and `roomClosed`.
- There is **no reconnect** today: a socket drop returns the player to the menu.
- There are **no teams** today.
- The central server is a single point of failure for all rooms.

---

## 7. Maps and collision

### Current map DSL (`src/shared/maps/types.ts`)

- `MapBlock`: axis-aligned box with position, width/height/depth, style, solid flag, optional visual yaw.
- `SpawnPoint`: x/y/z/yaw.
- `BeaconSlot`: Anchor/beacon positions.
- `JumpPad`: position, radius, launch velocity, colour.
- `MapTheme`: fog/sky/ambient/sun/accent colours, intensities, ambient sound ID (`foundry`, `orbital`, `cryo`, `bazaar`, `hades`, `xeno`, `iron`).
- `MapDefinition`: id, version, name, tagline, description, CSS accent, theme, blocks, spawns, beacon slots, jump pads, bounds, kill Y, optional rooms/portals/minimap, extras (`planet`, `starfield`, `overheadPipes`, `snow`, `embers`, `reactor`, `rain`, `spores`, `ash`).
- Block styles cover structural surfaces, glass/energy, emissive colours, and M2 additions `tile`, `tileDark`, `canopy`, `shipHull`, `shipFloor`, `alienRock`, `alienPanel`.
- Legacy helpers `S()`/`D()`/`wallAlongZ/X()` remain; M2 maps author through `MapDraft` in `build.ts` (room-tagged `add`/`deco`/`floor`/`catwalk`/`wallZ`/`wallX`/`stairs` plus `rectLevel`).

### Map registry and colliders

- `src/shared/maps/index.ts` exposes `MAPS`, `MAP_LIST`, `getMap(id)` and `getMapColliders(id)`.
- Colliders are cached per map: every solid block becomes an AABB via `colliderFromBox`.
- The server and client both use the same map definitions and colliders.
- `MapId` is a closed union of the seven shipped IDs: `neon-foundry`, `orbital-rift`, `cryo-vault`, `neon-bazaar`, `hades-deep`, `xeno-archive`, `iron-requiem`. Server map validation derives from `MAP_LIST` rather than duplicating the list.

### Current maps

| Map | Footprint | Key features |
| --- | --- | --- |
| Foundry Zero | ~99×79 m, 3 levels | Crucible, smelting/turbine halls, control block, coolant hall, open loading bay, basement tunnels; 8 rooms + structure, 11 portals, 6 Anchors, 2 jump pads |
| Orbital Rift: Kepler-9 | ~119×89 m, 3 decks | Observation astrolabe, bridge, open hangar, cargo rings, lab/med bay, maintenance spine; 11 rooms + structure, 17 portals, 6 Anchors, 2 jump pads |
| Cryo Vault: Vesper | ~99×87 m, 3 levels | Cryo core + balcony, research, quarantine, cold storage, control, ice caverns; 6 rooms + structure, 10 portals, 6 Anchors, 2 jump pads |
| Neon Bazaar | 108×88 m, 3 levels | Plaza holo tower + skybridges, market hall, docks, east/west arcades, under-market canals; 6 rooms + structure, 14 portals, 6 Anchors, 2 jump pads |
| Hades Deep | 130×100 m, 3 levels | Missile silo + gantry, launch control decks, barracks, arsenal, reactor, service level; 6 rooms + structure, 10 portals, 6 Anchors, 2 jump pads |
| Xeno Archive | 100×84 m, 3 levels | Xenolith chamber + mezzanine, shelf-canyon archive, recovery hangar, labs, containment, spore tunnels; 6 rooms + structure, 10 portals, 6 Anchors, 2 jump pads |
| Iron Requiem | 140×70 m, 3 decks | Bridge/command deck, main spine, port/starboard batteries, torn-open hangar with gantries, lower engineering; 8 rooms + structure, 12 portals, 6 Anchors, 2 jump pads |

All seven maps share the gameplay/visual split, support Anchor Sync and Classic, and ship authored 3-level minimaps. Reworked maps retain their original IDs (`orbital-rift`, `cryo-vault`); the four new maps use new IDs.

### Collision/raycast

- `movePlayer()` models the player as a vertical cylinder (AABB in XZ) with vertical step-up, ground probe, ceiling check and per-axis wall blocking.
- `raycastWorld()` loops over all colliders; `rayAABB`, `raySphere`, `rayCapsule` implement hit tests.
- Ghost hit tests use a body capsule + head sphere; live-body tests reuse the same shapes for Phase Backlash.
- `hasLineOfSight()` uses a world raycast.
- These are brute-force loops; larger Stage 2 maps need a spatial hash/BVH broadphase.

### Current map limitations

- Box-only geometry; no slopes/ramps, arches, curved walls, modular door/window frames or detailed collision proxies.
- Room/portal metadata and authored minimaps exist for all seven maps, but portal visibility is still per-room-group rather than true occlusion/depth culling.
- Visual and collision data are derived from the same block list; there is no separate collision-proxy layer.
- Decor is hand-authored per map inside `MapBuilder`; no reusable prop kit or prefab system.
- Geometry density and prop counts are hand-tuned per map; no automated map budget validator.
- All seven maps are `version: 2`; the asset manifest is still empty and no binary map assets ship.
- Exhaustive out-of-bounds/route traversal is not automated; strict spawn/Anchor/jump-pad placement and room connectivity are tested.

---

## 8. Rendering and performance

### Renderer

- `THREE.WebGLRenderer`, WebGL2, antialias, high-performance preference, stencil off.
- Output color space sRGB; ACES Filmic tone mapping; exposure 1.0.
- Main camera FOV from settings (default 90), near 0.06, far 400.
- Separate weapon camera (55 FOV) and overlay scene.
- PMREM environment generated from `RoomEnvironment` on Medium/High; environment intensity 0.3 for world, 0.75 for weapon scene.
- `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass` on Medium/High; Low renders directly.

### Quality profiles (`src/client/core/Renderer.ts`)

| Profile | Bloom | Shadows | Shadow map | Pixel ratio cap | Particles | Env map | Max DPR |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | No | No | 0 | 1 | 0.35 | No | 1 |
| Medium | Yes (0.3) | Yes | 1024 | 1.25 | 0.7 | Yes | 1.5 |
| High | Yes (0.5) | Yes | 2048 | 1.5 | 1 | Yes | 2 |

- Adaptive resolution targets 48–58 FPS hysteresis; render scale adjusts between 0.6 and 1.0 in 0.08/0.04 steps.
- User resolution scale is clamped 0.5–1.0.

### Map rendering

- `MapBuilder` groups blocks by `style|solid` and creates one `InstancedMesh` per group using a shared unit box.
- Materials are `MeshStandardMaterial` variants generated by `MaterialLibrary`; glass uses `MeshPhysicalMaterial`; energy/emissive use `MeshBasicMaterial`.
- The surface shader (`Materials.ts`) adds world-space panel lines, tint variation and grime; there are no texture maps.
- Lighting: hemisphere, ambient, fill directional, shadow-casting sun, plus a few accent/point lights.
- Sky: shader sphere gradient, optional starfield points, procedural planet/moon textures, glow sprites.
- Anchors, jump pads, particles, map-specific decor and animated rings are built procedurally.
- Medium/High group static geometry by authored room and apply portal-graph visibility with `alwaysVisible` structure rooms; Low batches globally into one group.
- M2 adds rain/spore/ash particle fields and per-map ambience; heavy point lights and drifting dust are skipped on the Low profile.
- Shadows are one directional shadow map; point lights do not cast shadows.
- No decals, no volumetric fog, no SSAO/SSR/AA pass; LOD applies to characters, not map geometry.

### Character rendering

- `PilotModel` builds an armored hierarchical rig with LOD0/1/2 and a one-draw distant impostor; procedural idle/walk/run/crouch/jump/fire poses and third-person weapons.
- Materials are `MeshStandardMaterial` (suit/head/trim); trim uses player colour emissive. Low keeps the same live/echo material language.
- `LiveAvatars` and `GhostController` share the model; no enemy identification effects, nameplates, trails or echo-only tells (owner marker only).
- LOD selection and the far impostor keep ten live + ten echo bodies within budget; character geometry still creates multiple meshes per body.

### Weapon rendering

- `ViewModel` builds four guns from boxes/cylinders and shared material sets per weapon.
- Muzzle flash is a sprite + cone; charge effects change emissive intensity/scale.
- Reload is a generic drop/rotate/mag-translate pose; pump animation is a small translation.
- Third-person weapons exist for live bodies and echoes (`WorldWeapons`, roster loadout); muzzle light, brass shells and smoke puffs are integrated. Reload/charge motion remains procedural, not authored clips.

### Effects/audio

- `Effects` pools tracers (boxes), sprites, rings and particles; grenades are small sphere groups with glow.
- Particles use a custom `ShaderMaterial` point system with pooled dynamic attributes.
- `AudioManager` is a procedural WebAudio graph with master/music/ambient/SFX buses, positional panners, synthesised weapons/UI/footsteps/map beds/music; no audio files.

---

## 9. Asset pipeline and dependencies

### Current state (M0)

- **No binary asset content is shipped yet.** All geometry, materials, sky, particles, UI and audio are still generated in code.
- M0 added `assets/manifest.json` (empty), `assets/README.md`, `assets/LICENSES.md`, a shared manifest validator, a client `AssetLoader` for GLTF/texture loading/cache/disposal, and `npm run assets:validate`.
- Runtime dependencies: `three` ^0.187.0, `ws` ^8.23.1.
- Dev dependencies: TypeScript ^5.9.3, Vite ^8.4.1, tsx ^4.23.15, Playwright ^1.65.2, `@types/*`, concurrently.
- Build: `vite build` targets ES2022; chunk size warning limit 2200 kB; assets inline limit 4096 bytes.
- Production: Node serves `dist/` and WebSocket on port 3001.
- `dist/` is git-ignored; `test-artifacts/` is git-ignored.
- Project history claims no copyrighted art/audio and no external asset downloads.

### Pipeline still to implement (M1+)

- GLB exports from Blender or procedural prefab builders; separate visual and collision proxies.
- PBR texture sets (albedo/normal/roughness/metalness/AO/emissive) at 1K/2K; KTX2/Basis compression.
- `gltf-transform` optimization; Draco or meshopt compression; LOD generation/validation.
- Content entries in the existing manifest with hashes/licenses; per-map bundles.
- Runtime DRACOLoader/MeshoptDecoder/KTX2Loader wiring; preload/progress UI; disposal/cache on map change.
- Low profile uses lightweight/baked materials; Medium/High use fuller PBR.

---

## 10. Tests, QA and deployment (implemented)

### Unit tests

`npm test` runs:

- `src/shared/temporal/loopMath.test.ts`
- `src/shared/sim/collision.test.ts`
- `src/client/player/PlayerController.test.ts`
- `server/validation.test.ts`
- `src/shared/config/features.test.ts`
- `src/shared/assets/manifest.test.ts`
- `src/shared/maps/schema.test.ts`
- `src/shared/sim/spatialHash.test.ts`
- `src/shared/render/lod.test.ts`
- `src/shared/render/portalGraph.test.ts`
- `src/client/core/RenderBudget.test.ts`
- `src/client/ui/minimapMath.test.ts`

It also runs `npm run assets:validate`.
Result (2026-12-11): **69/69 passing**, asset manifest valid.

### Server suites

`npm run qa:server` runs:

- `scripts/server-smoke.ts`
- `scripts/server-scenarios.ts`
- `scripts/server-combat.ts`
- `scripts/server-beacon.ts`
- `scripts/server-anchor.ts`
- `scripts/server-10p.ts`
- `scripts/server-rooms.ts`

Coverage includes rooms, combat matrix, paradox/backlash/elimination, beacons, Anchor Sync, 10-player capacity, room-close-on-host-leave, multi-room isolation and stale-version rejection.

### Browser suites

`npm run qa:browser` runs:

- `scripts/browser-smoke.ts`
- `scripts/browser-features.ts`
- `scripts/browser-quickplay.ts`
- `scripts/browser-menu.ts`
- `scripts/browser-maps.ts`

Focused suites: `browser-death.ts`, `browser-results.ts`, `browser-anchor.ts`, `server-sudden.ts`, `browser-perf.ts`, `browser-production.ts`, `browser-m1.ts` (`qa:m1`), `browser-m2.ts` (`qa:m2`), `browser-m3.ts` (`qa:m3`), `browser-m4.ts` (`qa:m4`), `m1-isolate.ts` (`qa:m1-isolate`).

### QA flags

- `PORT` — server port (default 3001).
- `LOOPHUNT_MATCH_MS` — short match override (minimum 10 s).
- `LOOPHUNT_TEST_HOOKS=1` — enables the QA `debugKill` path; never enable publicly.

### Debug API

`window.__LOOPHUNT__` exposes read-only state/visual/render info plus QA helpers (echo aim/fire, movement, settings). It is a debugging surface, not a trust boundary; the server does not trust any message from it.

### Deployment

- Dev: Vite 5173 with `/ws` proxy to Node 3001; `--host` for LAN.
- Production: `npm run build`, then `npm start`; Node serves `dist/` and WebSocket on 3001.
- `DEPLOY.md` documents nginx + Certbot + PM2 for `aunty.skullivy.xyz`.
- `ecosystem.config.cjs` defines the PM2 process.
- Node does not terminate TLS; use a reverse proxy for `wss://`.

### M0 foundation additions (implemented; committed in `bd336ea`)

- **Feature flags** (`src/shared/config/features.ts`): URL-driven, default off, exposed through `__LOOPHUNT__.getState().features`.
- **Map views** (`src/shared/maps/schema.ts`, `index.ts`): `MapGameplayData` and `MapVisualData` derived from the legacy map definitions; `getMapColliders` now delegates to the gameplay view. Legacy map content is unchanged.
- **Asset pipeline scaffolding**: `assets/manifest.json`, manifest validator, `AssetLoader` (GLTF/texture cache/lifecycle), license policy, and `npm run assets:validate`. No binary assets are shipped; compression/decoder tooling is deferred until content exists.
- **Render budgets and statistics**: `RenderBudget.ts` with profile limits; `Renderer.getStats()` reports full-frame draw calls/triangles, p50/p95/p99/1% low frame stats, GPU texture/geometry counts, estimated texture bytes and budget violations. `renderer.info.autoReset` is disabled and reset per frame so the totals include world, weapon overlay and post passes.
- **Broadphase/LOD/portal infrastructure**: `SpatialHash` (XZ collider grid, raycast parity tests), `selectLodIndex`, and `PortalGraph` (room/portal breadth-first candidates). These are unit-tested but **not yet wired into gameplay/rendering**.
- **Perf harness**: `scripts/browser-perf.ts` now reports p50/p95/p99, 1% low, budgeted draw calls/triangles, texture count/estimated memory, geometry count and render scale.

### M1 vertical-slice additions (implemented; committed in `bd336ea`)

- **Foundry Zero** (`neon-foundry` ID): roughly 99×79 m, three levels, structured Crucible/Smelting/Turbine/Control/Coolant Hall/Loading Bay/Coolant Tunnels, catwalks, stairs, portals, cover, machinery, 10 spawns, 6 Anchors, 2 jump pads and authored minimap levels.
- **Map rendering**: `MapBuilder` groups geometry by room on Medium/High for portal/frustum culling; Low uses a global batch. Static props merge by material; inactive Anchor visuals are hidden; per-instance colour variation adds surface variation.
- **Materials**: new concrete/rust/panel/vent/warning/rubber/copper/dark-glass/emissive styles; Low uses Lambert/basic materials, Medium/High use PBR.
- **Pilot** (`PilotModel.ts`): armored hierarchical rig, LOD0/1/2 plus a one-draw far impostor, player-colour trim, procedural idle/walk/run/crouch/jump/fire animation. Live and echo use the same model/materials/LOD rules.
- **Third-person weapons** (`WorldWeapons.ts`): cached shared geometry/materials for all four weapons, attached to the pilot/echo from the roster loadout.
- **Viewmodel**: expanded weapon detail, first-person sleeves, animated bolt/slide/magazine/pump/cell, improved reload/charge/recoil, static parts merged by material.
- **Effects**: fixed pooled muzzle light, brass shell casings, additive muzzle smoke sprites, tracers/impacts.
- **Minimap** (`src/client/ui/Minimap.ts`): Canvas 2D north-up minimap, current floor/level, Anchor/jump pads/owner echo, full tactical map on M, no enemy radar. Legacy maps get generated fallbacks.
- **Performance**: Low starts at 0.75 adaptive scale (0.75–0.9 range), no MSAA on Low startup, no shadows/post, cheaper materials, far LOD, merged props/weapons, reduced particles/glows and throttled HUD/minimap. Final Low gate: 60.00 avg / 58.7 1% low / 0.75 scale.
- **QA**: `qa:m1`, `qa:m1-isolate`, map placement validation, steady-state Low-first perf reporting, map-agnostic grenade test.

### M2 map-set additions (implemented in working source; uncommitted)

- **Six map definitions** (two reworks, four new) and the shared `MapDraft` authoring helper (`src/shared/maps/build.ts`).
- **Styles/ambience/particles**: `tile`, `tileDark`, `canopy`, `shipHull`, `shipFloor`, `alienRock`, `alienPanel`; `bazaar`, `hades`, `xeno`, `iron` ambience beds; `rain`, `spores`, `ash` particle fields.
- **Map dressing**: per-map merged/instanced décor builders, rails, glows and guarded point lights; Low skips the drifting dust field on starfield maps.
- **MapId/validation**: seven-ID union; server validation derives from `MAP_LIST`.
- **QA**: `scripts/browser-m2.ts` / `qa:m2` for all-map HUD/minimap/tactical-map checks; `LOOPHUNT_MAP` parameterises perf and 10-player suites; capture suite covers all seven maps.

### M3 minimap/HUD additions (implemented in working source; uncommitted)

- `src/client/ui/Minimap.ts` now handles manual floor browsing (`PageUp`/`PageDown`, 6 s window), mode-aware objective markers, palette-driven rendering, tactical-map level highlight and responsive canvas sizing.
- `src/client/ui/minimapMath.ts` derives stair/jump-pad/cross-floor portal links from map geometry and authored room floors; pure helpers are unit-tested across all seven maps.
- Settings add minimap size, visibility and colour mode (default, high contrast, colourblind safe); `MenuUI` exposes a `HUD & MINIMAP` section.
- The tactical map gains a five-entry legend and dashed inter-level connectors; the HUD retains 10 Hz minimap redraws and pre-rendered floorplans.
- `MinimapView` includes reserved `team`/`allies` fields; V1 FFA never populates them.

### M4 room-lifecycle additions (implemented in working source; uncommitted)

- `src/shared/config/version.ts`: `PROTOCOL_VERSION`, deterministic map-content hash and `helloMessage()`.
- `NetworkClient` sends the handshake and fails cleanly on `VERSION_MISMATCH`.
- `RoomManager` validates the handshake; `/api/info` exposes protocol/map versions.
- `Room.removePlayer()` closes the room on host leave via `closeRoom()`, sends `roomClosed` to remaining pilots, stops the tick and disposes the room. Host migration is removed.
- `Game` handles `roomClosed` by returning to the menu with a toast while keeping the connection.
- QA: `server-rooms.ts` (multi-room isolation, close isolation, stale-handshake rejection) and `browser-m4.ts` (lobby/in-match client return).

---

## 11. Stage 2 architecture status (M0–M4 implemented; M5–M6 remain)

M0/M1 delivered foundation and the Foundry Zero slice; M2 delivered the remaining six maps; M3 completed minimap/HUD interaction and accessibility; M4 implemented room-close-on-host-leave and the build/map handshake. The following remains.

1. **Map data split**
   - Shared gameplay data: collision AABB proxies, spawns, Anchor nodes, jump pads, bounds, kill plane, room/portal graph. **Implemented for all seven maps.**
   - Client visual data: architecture blocks, props, lights, sky, decals, ambience, minimap floorplans. **Authored procedurally for all seven maps; authored GLB/texture content is not implemented.**
   - Map version/hash for client-server compatibility. **Implemented in M4: `hello` carries `mapVersion` (FNV-1a over map IDs + authored versions) and `protocol`; stale clients are rejected.**
2. **Asset pipeline**
   - GLB/KTX2/Draco/meshopt, manifests, license tracking, preload/caching/disposal. **Manifest/validator/loader skeleton exists; tooling/content is not.**
3. **Renderer upgrades**
   - Stylized low-poly modular kits; baked AO/lighting; selective PBR. **Stylized procedural architecture exists on all seven maps; baked lighting/assets and a reusable kit are not implemented.**
   - Low profile: cheap/baked materials, no shadows/post, LOD1/2, 1K textures.
   - Medium: PBR, one shadow, bloom + FXAA.
   - High: richer PBR, cascaded shadows, optional GTAO.
   - Room/portal occlusion culling, LOD, instancing/merging, texture compression. **Room grouping, portal visibility, character LOD and merging are active on all seven maps; texture compression is not.**
   - Spatial hash/BVH for collision and raycasts. **Implemented/tested but not wired into gameplay collision.**
4. **Characters/weapons**
   - Armored low-poly pilot with LODs and original animation clips. **Pilot/LODs/procedural animation implemented; skinned GLB assets are not.**
   - Four redesigned viewmodels, third-person weapons, reload/fire FX. **Implemented with procedural geometry; full third-person reload/death animation is partial.**
   - Optional weapon ID in loop data for echo weapon fidelity. **Deferred; echoes use roster loadout.**
5. **Minimap**
   - Canvas 2D floorplans from map room/portal data; north-up, current floor, full map on M; no enemy radar except Loop Scan. **Implemented with authored floorplans on all seven maps. M3 added manual floor browsing, derived stair/jump-pad/portal links, Classic/Anchor objective markers, a tactical legend, size/visibility/accessibility settings and responsive tactical sizing.**
6. **Seven maps**
   - Foundry Zero — **done (M1)**.
   - Orbital Rift: Kepler-9, Cryo Vault: Vesper, Neon Bazaar, Hades Deep, Xeno Archive, Iron Requiem — **implemented (M2), pending visual sign-off**.
7. **Approved room-management behavior**
   - Keep the centralized server; close the room when its logical host leaves; add build/map version handshake. **Implemented in M4: close-on-host-leave with `roomClosed`, host migration removed, protocol/map handshake active, multi-room isolation QA.**

---

## 12. Hosting architecture (approved)

### Approved architecture

- The existing **centralized authoritative Node.js server remains on the hosted VPS**.
- The central server manages **all** multiplayer rooms.
- Players create and manage rooms through the existing website.
- A room closes when its logical host leaves.
- Players join through the website using a room code.
- Invite links use the website URL + room code.
- Map assets are bundled in the client.
- Maximum players is 10.
- The centralized server is the single authoritative gameplay host; no other hosting model is currently approved.

### Current implementation note

- One central Node server hosts all rooms.
- A room “host” is the first/lobby owner.
- **Implemented:** a room closes when its logical host leaves. Remaining pilots receive `roomClosed`, are detached and returned to the menu; the room timer and registry entry are removed. There is no host migration. The `hello` handshake also validates protocol and map content hashes.

---

## 13. Known technical limitations

- Box-only map DSL/collision; no slopes/ramps or complex geometry.
- All seven maps are procedural/custom; no authored GLB/PBR/KTX2 assets, baked lightmaps, texture streaming or reusable prop kit. LOD/room grouping/merging are active; spatial-hash broadphase is not wired into gameplay.
- Armored pilot/weapons are procedural hierarchical/merged geometry, not skinned GLB assets. Third-person reload/death animation is partial; echoes use current roster loadout.
- Limited lighting/post; no GI/SSAO/SSR/volumetrics/AA pass.
- Brute-force collision/raycasts over all colliders in gameplay.
- JSON snapshots at 20 Hz; no binary compression/interest management.
- No reconnect/teams/bots/spectators/touch/gamepad.
- The centralized server is a single point of failure for all rooms.
- M1 Low (1080p Intel UHD) passed at 60.00 avg / 58.7 1% low / 0.75 scale. The 2026-12-10 M2 session measured all seven maps at 59.95 avg / 58.2–58.7 1% low / 0.75 (Foundry also 59.95 in-session). Medium/High are not 60 on the integrated test machine.
- All seven maps have authored minimaps and pass strict placement/connectivity tests. Exhaustive out-of-bounds traversal is not automated; some dark/bright map angles still need a visual lighting pass.
- Debug API is client-accessible (server never trusts it).
