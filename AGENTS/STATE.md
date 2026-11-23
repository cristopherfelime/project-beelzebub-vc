# AGENTS/STATE.md — `project-beelzebub-vc` (`beelzebub-sandbox`)

## Current Bookmark
- **Phase:** **Beelzebub v2 Complete, Visually QA'd, Frontier-Audited & All Audit Fixes Verified** — ready for manual Git commit by Jeremie and project handoff directly into `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`
- **Last Updated:** 2026-11-23T22:57:00+08:00
- **Last Active Agent:** Jasmin (Gemini, Orchestrator Neon on Antigravity - 3, with Wave 1–2 builders & frontier auditor on Antigravity - 4..7; next dedicated project session routes Main Planner to Antigravity - 7 & delegates to Antigravity - 3..6)

---

## Completed Beelzebub v2 Inventory

- **Dual-Mode Browser App (`src/`):**
  - `src/App.tsx` + `src/styles/theme.css`: Academy Roadmap (default) & Free Sandbox (`1`–`7`), **Focus Mode** (`Hide/Show Sidebar`), non-sticky single-row topbar, collapsed `Jump to Unit (0-7)` sidebar drawer, quiet status counters filtered against registered Acts/Capstones, `Escape`-anywhere modal dismissal, deferred `URL.revokeObjectURL`.
  - **Curriculum (`src/curriculum/`):** **8 Acts / Units (`act0.ts`..`act7.ts`)**, **42 Chapters** (including Data Engineering, Polyglot Storage Selection `ch-1-6`, Sharding/Consistent Hashing/Quorums/WAL PITR `ch-2-6`, Rust/Go Systems, Production ML, Kubernetes/GKE `ch-5-3`, GenAI/RAG/Evals, System Analysis Back-of-the-Envelope Math & Security/IAM `ch-7-1`..`ch-7-5`), and **8 Capstones (`CAPSTONE_0`..`CAPSTONE_7`)**.
  - **Visuals & UX (`src/components/`):**
    - `RoadmapView.tsx`: **Duolingo-inspired winding S-curve Unit Path** (`Path View` / `Compact Grid`), collapsible Track Filter drawer, Unit Guidebooks, floating `START`/`RESUME` beacon, inline chapter/capstone preview regions, Capstone Trophy nodes.
    - `ChapterReader.tsx`: **Calm 4-Step Study Stepper** (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock` + `Full Scroll` toggle), shared `getQuizPassThreshold` gate, flashcard unlock banner.
    - `ArchNodeGraphics.tsx`: **10 pure-SVG offline architectural silhouettes + emblems** (`database`, `cache`, `cloud-storage`, `cdn-region`, `stream`, `container`, `shield`, `ai-chip`, `git-pipeline`, `client`) + `inferArchNodeKind()`.
    - `VisualDiagrams.tsx`: 3-layer zero-clip animated flow renderer with outer-gutter multi-row routing & top-layer clamped edge labels + **9 interactive Formula Visualizers** (incl. `ShardingReplicationVisualizer`).
    - `CapstoneHub.tsx`: Offline simulator + `git_audit.py` command workbench (`capstones/tools/`) + prompt kits + validated `GRADE_REPORT.json` import.
  - **Engines (`src/engines/`):** `deSimulator.ts`, `mlopsEngine.ts`, `systemsEngine.ts`, `sparkEngine.ts`, `gitEngine.ts`, `gcpEngine.ts`, `formulaEngine.ts`.
  - **Labs (`src/labs/`):** 7 interactive tracks (`DataEngineeringLab`, `MlOpsGenAiLab`, `RustGoLab`, `ScalaSparkLab`, `ChaosDrillsLab`, `RefreshCallbackLab`, `GitCloudLab` with dynamic stacked-tag DAG layout & 11 semantic GCP service shapes).
  - **Content Pools (`src/data/`):** **33** Chaos Drills + **120** progressively unlocked SM-2 Flashcards.
  - **Offline Capstone Packs (`capstones/`):** `cap-00/`..`cap-07/` docs & rubrics (`100` pts each) + Python 3.12 stdlib `capstones/tools/setup_team_sim.py` (pre-flight directory check, local `core.hooksPath = hooks`, executable `pre-receive` hook blocking direct `main` pushes) and `capstones/tools/git_audit.py` (NUL `-z` path scanning, `Revert "..."` conventional handling, reachable history blob/secret scanning, `--strict-exit`).

---

## Verified Baseline (2026-11-23T22:55 +08:00, Task `task-1020`)

All checks executed natively in WSL2 Ubuntu (`~/projects/project-beelzebub-vc`) AFTER all final code and test edits:

1. **Python & Capstone Tooling (`exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py`):**
   - **`13 passed in 0.55s`** (covers original `exercises/python` kata tests + `setup_team_sim.py` hooks/partial-init protection + `git_audit.py` historical deleted-secret detection, `-z` paths, tags, reverts, and `--strict-exit`).
2. **TypeScript (`npm run typecheck` -> `tsc --noEmit`):**
   - **Exit `0` (`0` errors, `strict: true`, `isolatedModules: true`).**
3. **Vitest Suite (`npm test` -> `vitest run`):**
   - **`Test Files: 7 passed (7)`**, **`Tests: 52 passed (52)`** in **`752ms`** (`deSimulator`, `progressStore`, `formulaEngine`, `mlopsEngine`, `gitAndGcpEngines`, `systemsAndSpark`, `curriculumIntegrity`).
4. **Production Build (`npm run build` -> `tsc --noEmit && vite build`):**
   - **`64 modules transformed`**, **`built in 921ms`** -> emitted `dist/index.html` (`0.85 kB`), `dist/assets/index-CivKdFnn.css` (`34.78 kB`), `dist/assets/index-BvTQnHzI.js` (`1,300.76 kB`).
   - *(Non-blocking note: single JS bundle exceeds Vite's default 500 kB chunk warning — good candidate for future lazy/manualChunk splitting once working in the dedicated Beelzebub project.)*
5. **Browser Preview Visual QA (`1280x800` & `768x900`):**
   - Verified Duolingo S-curve Roadmap landing (`8` Units, `50` nodes), Chapter 2.6 Step 2 in Focus Mode (3D database cylinders, cloud storage bucket, security shield crest, routed `PITR replay drill` arc), and Free Sandbox -> Git, GCP & K8s -> 11-service GCP Blueprint with `0` horizontal overflow (`overflowPx: 0`) and `0` error-boundary failures. All preview tabs and Vite dev daemons closed cleanly.
6. **Independent Read-Only Frontier Audit (`antigravity_antigravity_4`, Neon High):**
   - Audited state persistence, SVG geometry, interactive lab state, A11y semantics, curriculum metadata, and capstone tooling; caught 24 real edge cases across `progressStore.ts`, `App.tsx`, `ChapterReader.tsx`, `RoadmapView.tsx`, `ArchNodeGraphics.tsx`, `VisualDiagrams.tsx`, `GitCloudLab.tsx`, `CapstoneHub.tsx`, `act0/1/4/5/6.ts`, `setup_team_sim.py`, and `git_audit.py` — **100% resolved and regression-tested** in this state.

---

## Next Steps for Jeremie & Dedicated Beelzebub Workspace
1. Review `git status` and create your manual commit on `main` (e.g., Beelzebub v2 Academy + Visual Engine + Capstone Studio).
2. Open `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc` as its own dedicated T3 Code project using `AGENTS/HANDOFF.md` and the ready-to-paste Handoff Prompt.
