# LOOP HUNT — Claude Code Project Instructions

This file is the operating contract for every future Claude Code session. It is not the full design document; it tells you where to find the truth and how to continue safely.

## 0. First actions in every session

Do these before changing anything:

1. Read `project-docs/PROJECT_STATUS.md` first. It is the authoritative current-state and handoff document.
2. Read the relevant sections of:
   - `project-docs/TECHNICAL_ARCHITECTURE.md` for how the game actually works.
   - `project-docs/DEVELOPMENT_ROADMAP.md` for milestone status.
   - `project-docs/DESIGN_DECISIONS.md` for approved decisions and pending items.
   - `project-docs/CHANGELOG.md` for recently completed work.
3. Check the Git working tree: `git status --short`, `git log --oneline -5`.
4. Identify the last verified milestone and any unfinished work.
5. Continue from the documented state. Do not start a new feature until you understand the current project status.

If the docs and the source disagree, inspect the source and update the docs. Do not assume a proposed feature is already implemented.

## 1. Documentation map

| File | Purpose |
| --- | --- |
| `README.md` | Public overview: features, controls, rules, run commands, historical test results, known limitations. |
| `DEVLOG.md` | Historical milestone log and test evidence. Do not rewrite history; append. |
| `NEXT_PROMPT.md` | Historical Phase 2 development prompt. It is **not** a current instruction unless the user explicitly says so. |
| `CLAUDE.md` | This file: session rules and documentation entry point. |
| `project-docs/PROJECT_STATUS.md` | Current state, last verified milestone, pending approvals, next task, handoff. |
| `project-docs/TECHNICAL_ARCHITECTURE.md` | Implemented architecture, file map, networking, rendering, maps, authority model, known limits. |
| `project-docs/DEVELOPMENT_ROADMAP.md` | Completed, current, planned and deferred milestones with acceptance criteria. |
| `project-docs/DESIGN_DECISIONS.md` | Approved decisions, rationale, consequences, and decisions still pending approval. |
| `project-docs/CHANGELOG.md` | Chronological record of code and documentation changes. |

## 2. Current project state (as of 2026-12-11)

- The committed baseline is the **Phase 2 build + M0 + M1** in `bd336ea` on branch `v2`: a Three.js browser sci-fi arena FPS with a 10-second echo/loop system, Anchor Sync and Classic modes, four weapons and a central authoritative Node.js/WebSocket server.
- Phase 2 was verified on 2026-12-06 as documented in `README.md` and `DEVLOG.md`.
- **Stage 1 design is complete.**
- **Stage 2 M0 — Foundation is implemented and verified.**
- **Stage 2 M1 — Foundry Zero vertical slice is implemented and verified (2026-12-07).**
- **Stage 2 M2 — Remaining six maps is implemented in source (2026-12-10), pending user visual sign-off.**
- **Stage 2 M3 — Minimap/HUD completion is implemented and verified (2026-12-11).** Adds PageUp/PageDown floor browsing, derived stair/jump-pad/portal links, Anchor/Classic objective markers, a five-entry tactical legend, minimap size/visibility/colour settings, responsive tactical sizing and team-ready ally hooks never populated in V1.
- **Stage 2 M4 — Host-leave and room management is implemented and verified (2026-12-11).** Rooms close when the logical host leaves (`roomClosed`, no host migration), clients return to the menu with their session intact, and `hello` enforces a protocol + map-content hash handshake. Multi-room isolation and stale-version rejection are covered by QA.
- **M1 Low gate: MET** (2026-12-07) — 60.00 FPS average, 58.7 1% low, 0.75 adaptive scale at 1920×1080 on the Intel UHD test machine.
- **M2 Low measurements (2026-12-10):** all seven maps **59.95 avg / 58.2–58.7 1% low / 0.75 scale**, 60–88 draws, 8.8k–15.5k tris. Foundry Zero also measured 59.95 in the same session, so the strict 0.05 shortfall is the session refresh ceiling, not a map regression.
- **M3 Low measurement (2026-12-11):** Foundry Zero **60.00 avg / 58.1 1% low / 0.75 scale**; Medium 54.04, High 52.31. Medium/High are not 60 on this integrated GPU; Low is the gate profile.
- **M5 has not started. Do not start M5 until the user explicitly approves it.**
- **Working tree is dirty:** M2, M3 and M4 source, QA scripts and documentation updates are uncommitted. The last commit remains `bd336ea initial commit` on branch `v2` (pushed to `origin/v2`). Do not commit unless the user explicitly asks.
- Documentation (`CLAUDE.md`, `project-docs/*.md`) is untracked: a `*.md` rule in `.gitignore` (added in `bd336ea`) ignores it. Tracked docs are `README.md`, `DEVLOG.md`, `NEXT_PROMPT.md` and `DEPLOY.md`.
- `origin/main` remains at `37c57a5 V2 Update` (Phase 2 build only).

## 3. Non-negotiable game invariants

These define LOOP HUNT and must survive every change:

1. **Only echoes/ghosts are valid weapon targets.** Live pilots never receive ordinary weapon damage and never block bullets.
2. **Server is authoritative** for movement, loop ownership/timestamps, fire rate, ammo, reloads, charge, shot origin, pellet cones, damage, eliminations, scoring, Anchor progress and results. Clients cannot fabricate hits, kills, loops or objective progress.
3. **Loop determinism is shared.** Client and server use the same `loopPoseAt` math with the server-synchronised clock. No client-only echo paths.
4. **Live bodies and echoes are visually identical.** Same model, proportions, materials, colour trim and animation language. No enemy nameplates, health bars, trails, rings or echo-only glows. Only the owner may see their own echo marker.
5. **Phase Backlash and Anchor Sync rules** remain as documented unless the user explicitly approves a gameplay change.
6. **No copyrighted assets.** Use original code/geometry/audio, or properly licensed CC0 assets with attribution. Avoid recognizable commercial-game designs.
7. **Existing gameplay, controls and HUD information are preserved** unless the user approves a change.

## 4. Requirements that must not be lost

### Approved V1 design

- **Seven unique sci-fi maps — all implemented in source:** Foundry Zero (M1), Orbital Rift: Kepler-9 and Cryo Vault: Vesper (M2 reworks), Neon Bazaar, Hades Deep, Xeno Archive and Iron Requiem (M2 new). All are structured multiplayer arenas with interconnected rooms, corridors, tunnels, chokepoints and multiple levels — **not open world**.
- **Stylized grounded sci-fi visual direction** with holographic neon accents. Detail comes from silhouettes, modular kits, props, lighting and atmosphere, not photoreal assets.
- **Performance target:** 60 FPS average and **1% low ≥ 50 FPS** at **1920×1080 on the current Intel UHD test machine**. Adaptive render scale on Low between **0.75 and 1.0**; Low is the default integrated-GPU profile.
- **Foundry Zero was the performance gate:** it proved the 1080p/60 FPS target in M1 before the remaining six maps were built. The six M2 maps were then measured on Low at 59.95 avg / 58.2–58.7 1% low / 0.75 scale (same session; Foundry also 59.95).
- **Detailed minimap:** north-up, current floor + level indicator, full tactical map on M, self/objectives/owner echo, no enemy radar except Loop Scan.
- **Optimized characters, weapons, effects, textures and environment assets** within explicit budgets.
- **Asset policy:** CC0 PBR textures/HDRIs plus original procedural/custom hard-surface meshes; licenses and credits documented. No copyrighted assets.
- **Characters:** armored humanoid pilots, helmet/visor, modular armor, player-color trim, third-person weapons, death/disintegration; live and echo identical.
- **Weapons:** redesign the existing four while preserving exact stats/behaviour; add reload/fire animations, muzzle lights, smoke and shell effects.
- **Teams:** FFA remains for V1; teams may come later. Minimap is neutral in V1.
- **Audio:** procedural music remains; CC0 realistic SFX may be layered.
- **Scope order:** vertical slice first (Foundry Zero + pilot + four weapons + minimap), then remaining maps, then optimization/QA. Keep a legacy visual fallback until the new pipeline is validated.

### Approved networking architecture

- The game uses the **existing centralized authoritative Node.js server hosted on the VPS**.
- The central server manages **all** multiplayer rooms.
- Players create and manage rooms through the existing website.
- A room closes when its logical host leaves.
- Players join through the website using a room code.
- Invite links remain website URL + room code.
- Map assets are **bundled in the client**.
- Maximum players remains **10**.
- Current code implements the approved room-close behavior: a room closes when its logical host leaves. The old in-server host migration has been removed (M4).

## 5. Working rules

- **Ask before major architectural or design decisions.** If a decision is genuinely blocking and the user is unavailable, choose a conservative default, state it clearly, and record it in `DESIGN_DECISIONS.md`.
- **Never claim a feature is complete without verifying it.** Run the relevant tests and report actual results, including failures and console errors.
- **Never invent implementation details.** Clearly distinguish implemented, planned, proposed, pending approval and rejected.
- **Do not delete existing documentation or overwrite important decisions with assumptions.**
- **Do not commit or push unless the user explicitly asks.** If asked, follow the repository’s attribution conventions.
- **Do not add networking architectures or hosting models that the user has not approved.** The approved networking architecture is the centralized authoritative Node.js server described above.
- **Do not convert the project to a different engine or framework** (React, Colyseus, Unity, etc.) without explicit approval. The established stack is TypeScript + Three.js + custom Node.js/WebSocket server.
- **Performance work is acceptance-critical.** Never trade measured frame time for unmeasured visual claims. Use hardware WebGL for visual/perf claims, not SwiftShader.

## 6. Testing and verification

Standard commands:

```bash
npm run typecheck
npm test                 # unit tests + assets/manifest.json validation
npm run build
npm run assets:validate # standalone asset manifest/file check
```

With the dev server running:

```bash
npm run qa:server
npm run qa:browser
npm run qa:perf
npm run qa:production
npm run qa:m1            # Foundry Zero + minimap + live/echo audit
npm run qa:m2            # all seven maps: HUD, minimap, tactical map, console errors
npm run qa:m3            # minimap floor switching, objectives, legend, settings, viewport fit
npm run qa:m4            # host-leave room close, lobby + in-match client return paths
npm run qa:m1-isolate    # diagnostic frame-cost isolation probe
```

QA-only flags (never enable on a public server):

- `LOOPHUNT_TEST_HOOKS=1` — enables the QA elimination hook.
- `LOOPHUNT_MATCH_MS=30000` — short match for results/sudden-death tests.
- `LOOPHUNT_MAP=<map-id>` — selects the map for `qa:perf` and `scripts/server-10p.ts`.

Latest verification (2026-12-11, real Chrome + hardware WebGL; M3/M4):

- TypeScript clean; **69/69 unit tests passing**; asset manifest validation passes; production build succeeds (911.28 kB JS / 236.76 kB gzip; 62.43 kB CSS).
- Full `qa:server` passes: smoke, scenarios, combat, beacon, Anchor Sync, 10-player, room lifecycle. **10-player capacity passes on all seven maps.**
- `qa:m1` and `qa:m2` pass; `qa:m2` covers all seven maps (HUD label, minimap pixels, tactical map open/close) with **0 console errors**.
- `qa:m3` passes: Classic objective markers, floor switching, 5-entry tactical legend, 1280×720 and 1920×1080 fit, minimap size/visibility/accessibility settings, **0 console errors**.
- `qa:m4` passes: lobby and in-match host leave return the guest to the menu with a `ROOM CLOSED` notice; the guest stays connected and opens a fresh room.
- Multi-room QA verifies two rooms on different maps, disjoint snapshots, host-close isolation, continued simulation in the other room, closed-code rejection and stale protocol/map-version rejection.
- Browser smoke, menu, quickplay, features, map capture (7 maps) and production QA pass with 0 console errors.
- Per-map 1080p Intel UHD Low (M2 session): **59.95 avg / 58.2–58.7 1% low / 0.75 scale**, 60–88 draws, 8.8k–15.5k tris. Foundry after M3: **60.00 avg / 58.1 1% low / 0.75 scale**; Medium 54.04 / High 52.31.
- Medium/High do not hit 60 on Intel UHD; the approved gate is Low at ≥0.75 adaptive scale. Do not claim Medium/High 60.
- M2 is **not yet visually signed off**; M3/M4 await user review. Do not claim user sign-off.

## 7. Documentation update workflow

Do **not** update project documentation automatically after every development task.

1. Finish the implementation and report results in chat.
2. Ask the user whether to update documentation.
3. If the user declines, or tells you to start the next milestone, continue with development and **defer docs**.
4. At the end of the day, or when the user asks, update the documentation set together:
   - `PROJECT_STATUS.md` with current state and handoff summary.
   - `CHANGELOG.md`.
   - `DEVELOPMENT_ROADMAP.md` if milestone status changed.
   - `DESIGN_DECISIONS.md` for new architectural/design decisions.
   - `TECHNICAL_ARCHITECTURE.md`, `README.md` and `CLAUDE.md` when the implementation materially changed.
5. Record exact files changed, tests performed, actual results, failures and the next task.
6. Before ending a long session, add a concise handoff summary to `PROJECT_STATUS.md`.

This workflow overrides the older “update after every significant task” rule.

## 8. New-session recovery checklist

1. Read this file.
2. Read `project-docs/PROJECT_STATUS.md`.
3. Check `git status --short` and recent commits.
4. Read the relevant architecture/roadmap/decision sections.
5. Identify the last verified milestone and unfinished work.
6. Continue from that state; do not repeat completed work without a reason.
7. If the next milestone has not been explicitly approved, do not start implementation — ask first.
