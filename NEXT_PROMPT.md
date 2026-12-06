# LOOP HUNT — Phase 2 Development Prompt

Continue development of **LOOP HUNT**, an original browser-based multiplayer temporal arena FPS in `E:\Projects\GitHub\loophunt` on Windows 10 (Node 24, Chrome, hardware WebGL). The core game is complete and documented. Your job is to make it **production-hardened, faster, more complete and more polished** — without rewriting it or weakening its core rules.

## Read and verify first

1. Read `README.md`, `DEVLOG.md`, `package.json`, and the key source under `src/shared`, `server`, and `src/client`.
2. Run the baseline before changing anything:
   - `npm install`
   - `npm run typecheck`
   - `npm test`
   - `npm run build`
   - Start `npm run dev` and run `npm run qa:server`, `npm run qa:browser`, and `npm run qa:perf`.
3. Record the actual baseline results in `DEVLOG.md` under a new “Phase 2 audit” milestone. Do not claim a suite passed unless you ran it and saw the output.
4. Preserve the existing architecture and working behavior. Improve incrementally; do not convert to React, a different game engine, Colyseus, or a new rendering stack.

### Current baseline (verified)

- TypeScript typecheck clean; **32/32 unit tests passing**.
- Build: ~794 kB JS (~205 kB gzip), ~56 kB CSS.
- Production Node server + two real Chrome clients: match reaches HUD with **0 console errors**.
- Performance on Intel UHD integrated GPU, one rendered client at 1920×1080:
  - Low ~57 FPS at ~0.68 adaptive render scale
  - Medium ~52 FPS at ~0.68
  - High ~53 FPS at ~0.60
- Two fully rendered 1280×720 clients: roughly 30–47 FPS on the same machine.
- Server, combat, paradox, beacon, 10-player, browser, menu, results, death/reconstruction and production suites all passed as recorded in `DEVLOG.md`.

### Known gaps to address

Optional Temporal Distortion Zones; team modes; no reconnect, bots, spectators, gamepad or touch support; assists credited but not shown in the kill feed; native 1080p60 not reached on integrated graphics; some lighting/polish gaps in Neon Foundry and Cryo Vault; rooms are in-memory; plain `ws://`; QA/debug surfaces need tighter production gating; results tested with a 30-second match override and death UI with an env-gated hook.

## Non-negotiable invariants

These rules define the game and must remain true after every change:

1. **Only ghosts are valid weapon targets.** Live player avatars must never receive ordinary weapon damage, never block bullets, and never be used as hit targets.
2. **The server is authoritative.** The server validates damage, fire rate, ammunition, reloads, charge, shot origin, pellet count/cones, movement speed, loop ownership, loop sample timestamps, maximum recording duration, positions, damage, eliminations and scores. Do not trust client-reported hits or kills.
3. **Clients cannot fabricate loops.** Loop samples and activation times are built server-side from validated recordings. Prevent impossible teleport sequences.
4. **A player cannot damage their own ghost.** Enforce and test this.
5. **Loop determinism is shared.** Client and server use the same `loopPoseAt` math with the server-synchronised clock; no client-only ghost paths.
6. **No copyrighted assets.** All art, audio, maps, names and designs must remain original/procedural.
7. **Do not ship QA cheats.** `debugKill`, QA helpers and mutating debug APIs must be unavailable in production; keep read-only test instrumentation or gate it behind an explicit build/test flag.
8. **No placeholders or fake tests.** Test actual browser/server behavior. Screenshots alone do not prove gameplay.
9. **Do not commit unless the user explicitly asks.** Do not delete or overwrite existing work casually.
10. Work autonomously. Do not stop for approval or ask unnecessary questions. If a decision is genuinely blocking, choose a sensible default, state it, and continue.

## Phase objective

Deliver a noticeably more robust and polished game while preserving the 10-second loop hook and all authority guarantees. Priorities are ordered; do not start lower-priority content while higher-priority reliability or security work is failing.

---

## P0 — Production hardening (do first)

### 1. Reconnect and session recovery

- Add short-lived session resume tokens (cryptographically random, stored in `sessionStorage`, never logged).
- When a WebSocket drops during a match, keep the player’s authoritative session pending for a configurable grace period (default 30 s, env override such as `LOOPHUNT_RECONNECT_GRACE_MS`).
- The disconnected player’s echo must keep looping and remains targetable; the live player body is absent. Existing damage/score authority still applies.
- Client auto-reconnects with exponential backoff, restores identity, room, loadout, health, score, active loop and HUD state; show a clear “RECONNECTING” overlay and failure state.
- Reject duplicate/spoofed resume attempts. On grace expiry, remove the player cleanly and run existing host migration/room cleanup.
- Do not create duplicate players, ghosts, rooms or score entries.

**Acceptance:** server integration test plus a real-browser test that drops the connection mid-match, reconnects inside the grace period, and verifies same player identity/score/loop and continued play; grace-expiry test verifies cleanup and host migration; malformed/duplicate token test is rejected.

### 2. Production safety and protocol validation

- Validate every inbound message shape, field type, length and numeric range before use. Invalid, oversized or malformed messages must be rejected without crashing the server or affecting other rooms. Add a maximum WebSocket payload and per-connection message budget.
- Gate mutating QA functions; in production, no client can invoke `debugKill` or equivalent. Add tests that the production build does not expose cheats. Keep automated read-only state inspection available only if needed, or behind an explicit test build flag.
- Review name/color/loadout/map/room-code sanitisation and rate limits. Add origin allow-list support, connection/IP caps as appropriate, and safe error responses that do not leak internals.
- Document production deployment behind a TLS reverse proxy (`wss://`); the Node process itself is not expected to terminate TLS. Add security headers/CSP where practical.
- Add a `Dockerfile` (and optional compose file) that builds the client and runs the server; document it.

**Acceptance:** fuzz/malformed-message tests, oversized payload test, spoofed-loop/ownership test, rapid-fire flood test, production-cheat test; server remains healthy throughout. Hostile inputs never produce damage, elimination or a room crash.

### 3. Fill authority regression gaps

Add automated tests for any invariant not already covered, including:

- firing at your own ghost deals zero damage;
- shooting a live avatar deals zero damage and does not block a shot;
- assist attribution and score;
- fabricated loop data, wrong owner, stale timestamps, oversized recording and impossible movement are rejected;
- fire-rate/ammo/reload/charge/origin/cone violations are rejected;
- loop commit cooldown and activation delay;
- paradox cooldown/separation and beacon claim dedupe;
- elimination/score is server-decided, never client-decided.

**Acceptance:** every item has a passing automated test, integrated into `npm run qa:server` or a documented suite.

---

## P1 — Performance and netcode

### 1. Rendering performance

- Profile the real Chrome/hardware-WebGL build using Chrome traces, `renderer.info`, draw calls, triangles, shader programs, GPU timings where available, and frame-time percentiles. Identify actual bottlenecks before optimizing.
- Target: on the current Intel UHD machine at 1920×1080, Medium + adaptive resolution, raise average FPS from ~52 toward 60 while keeping render scale at or above ~0.70; if hardware-bound, deliver a measurable **≥25% frame-time reduction** and document the remaining limit. Never regress the two-client 720p baseline by more than 10%.
- Likely work: merge/instance static map geometry by material; reduce material/shader permutations; share resources; reduce bloom/resolution cost; trim shadow casters; cull labels/trails/particles by distance and visibility; eliminate per-frame allocations; prefetch shaders; improve adaptive-resolution hysteresis.
- Preserve readability and the current visual identity. High profile must remain visibly richer than Low/Medium.

**Acceptance:** extend `scripts/browser-perf.ts` to report p50/p95/1%-low FPS, average frame time, draw calls, triangles, render scale, quality and console errors across all three maps/profiles. Include a before/after table in `DEVLOG.md` and matching screenshots. Performance claims must be measured on the real GPU, not SwiftShader.

### 2. Netcode load, bandwidth and stability

- Add a 10-client soak test covering an entire match or at least 6 minutes: periodic movement, commits, shots, grenades, scans, death/respawn.
- Measure server tick time, snapshot size/bandwidth, memory, orphaned loops/ghosts/grenades/effects, and client console errors.
- Test under simulated latency/jitter/loss if practical (documented client or server knobs); verify clock sync recovery, interpolation stability, commit/activation timing and lag-compensation bounds.
- Investigate snapshot delta/binary compression only if measurements show bandwidth or CPU is a real problem. Do not sacrifice determinism or server authority for micro-optimizations.

**Acceptance:** soak result documented with numbers; no crash, unbounded growth, stuck ghosts, duplicate rooms or runaway tick times; normal 5-minute match completes to results.

### 3. Match completion and player-facing completeness

- Exercise one full default 5-minute match end-to-end to results, in addition to the existing 30 s override test.
- Add **assist feedback**: authoritative assist credit in the kill feed and a assists column/tooltip in scoreboard/results. Put assist data in the server event; clients only display it.
- Add match stats (damage, accuracy, paradoxes, beacon pulses, assists) where cheap and server-authoritative; don’t invent client-side numbers.

**Acceptance:** real test where player A damages a victim, player C finishes, both credits appear correctly; full match results verified with the default timer.

---

## P1 — Onboarding, accessibility and polish

### 1. Practice range / tutorial

- Add an original, skippable onboarding flow from the main menu that teaches movement, E-to-commit, loop reading, shooting echoes, Scan, grenade and weapon switching.
- Prefer an offline/private practice range with scripted replaying echo targets (server or local, but deterministic and clearly separated from live stats). Do not weaken multiplayer authority or copy existing games’ tutorials.
- Provide clear prompts, a progress checklist, and a way to replay. Persist completion in settings.
- Test the full flow with real input in Playwright; ensure normal matchmaking is unaffected.

### 2. Accessibility and comfort

- Add colorblind-safe palette options that keep players distinguishable, reticle color/size, UI scale (at least 80–125%), reduce-motion option (camera shake, flashes, pulse effects), toggle/hold crouch, and mute-when-tab-hidden.
- Persist everything, apply live where safe, and verify layouts at 1280×720 and 1920×1080 with no clipped menus or HUD.
- Do not let accessibility options reveal information unavailable to other players beyond existing Scan rules.

### 3. Visual/audio polish and ghost readability

- Improve Neon Foundry and Cryo Vault lighting/spawn readability; capture before/after screenshots on all quality profiles.
- Improve ghost silhouette/ownership readability at distance without increasing visual noise; ensure enemy/friendly colors and health bars remain clear.
- Balance audio buses, add distance-aware footstep/combat cues and a sensible default mix; keep all audio procedural and original.
- Add results-screen polish and a brief post-match summary; avoid scope creep that destabilizes core gameplay.

---

## P2 — Optional temporal content (only after P0/P1 pass)

### Temporal Distortion Zones

Design and implement the optional distortion-zone feature in an original way:

- Server-authoritative, deterministic effects on echo playback (for example speed/phase behavior) with telegraphed activation, map placement, clear audiovisual feedback and no client-side authority for effects.
- Ensure loops remain reproducible from `LoopData + serverTime`; do not desync clients or break lag-compensated hit detection.
- Add tests for activation/deactivation, playback determinism, and no effect on live-player protection. Document any design choices.

### Stretch goals

Only if all above are stable: 2v2/3v3 team modes with server-side team authority and scoring, a spectator/replay view, or an additional original map. Do not destabilize FFA to chase stretch scope.

---

## Testing and quality bar

For every change:

1. `npm run typecheck`
2. `npm test`
3. `npm run build`
4. Relevant server suites and real Chrome Playwright suites
5. Check CONSOLE ERRORS and server errors, not just visible UI.

Keep or extend these commands after adding tests: `npm run qa:server`, `npm run qa:browser`, `npm run qa:perf`, `npm run qa:production`. Preserve the env-gated QA flows (`LOOPHUNT_TEST_HOOKS=1`, `LOOPHUNT_MATCH_MS=30000`) but never enable them by default in production.

Do not mock the network/authority for critical tests; use real WebSocket connections and real browser input where possible. Use hardware WebGL, not SwiftShader, for performance/visual claims. Add regression tests for every bug you fix.

## Process and reporting

Work in milestones. At the end of each milestone update `DEVLOG.md` and report exactly:

- **Features implemented**
- **Files changed**
- **Tests performed**
- **Actual results** (including failures and console errors)
- **Remaining issues**
- **Next milestone**

Also update `README.md` for any new controls, settings, commands, env flags or known limitations. Add npm scripts for new repeatable suites. If a target is not met, say so with measurements and explain the next step; do not claim completion.

## Definition of done for this phase

- P0 complete with all new reconnect/security tests passing and no production cheats exposed.
- Measurable performance/netcode improvements documented against the baseline; no >10% regression on existing scenarios.
- Full default 5-minute match completes; 10-client soak has no growth/crash/orphan issues.
- Tutorial/practice range and accessibility options work and are tested.
- Assist feedback works from server-authoritative data.
- Existing 32+ unit tests and all previously passing browser/server suites still pass with 0 console errors.
- README, DEVLOG and QA scripts updated.
- Final report with real evidence, remaining issues and recommended next steps.

Start with the baseline audit now. Do not wait for approval after reading this.
