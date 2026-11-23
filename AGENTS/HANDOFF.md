# `project-beelzebub-vc` — Full Maintainer & Cold-Start Handoff Guide (v2)

Welcome, future Jasmin (Gemini) or Ezra (Claude)! This document is the self-contained handoff brief for continuing development of **Beelzebub v2** (`beelzebub-sandbox`) directly inside its own dedicated repository (`\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`).

Always read `AGENTS/PROJECT_CONTEXT.md` and `AGENTS/STATE.md` on cold start, and append a new immutable session log under `AGENTS/AGENTS_LOGS/` (never overwrite prior logs) whenever completing a milestone.

---

## 1. Where Things Stand Right Now

**Beelzebub v2** has been upgraded from the v1 6-tab sandbox into a **100% offline, full-depth 8-Unit / 42-Chapter Interactive Engineering Academy, Visual Simulator Sandbox & Capstone Studio**:

| Layer | Current Inventory & State | Key Files |
| --- | --- | --- |
| **App Shell & UX** | Dual-mode switcher (`Academy Roadmap` default + `Free Sandbox` `1`–`7`), **Focus Mode** (`Hide/Show Sidebar`), slim non-sticky topbar, collapsed `Jump to Unit (0-7)` sidebar drawer, `Escape`-anywhere JSON snapshot modal, `v1 -> v2` auto-migration | `src/App.tsx`, `src/styles/theme.css`, `src/state/progressStore.ts` |
| **Roadmap UI** | Duolingo-inspired dark winding S-curve Unit Path (`Path View` / `Compact Grid`), collapsible Track Filter drawer, Unit Guidebooks, floating `START`/`RESUME` beacon, inline chapter/capstone disclosure regions (`role="region"`), Trophy nodes | `src/components/RoadmapView.tsx` |
| **Chapter Reader** | Calm **4-Step Study Stepper** (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock` + `Full Scroll` toggle), Focus Mode toggle, shared `getQuizPassThreshold` quiz gate unlocking `[Refresh Callback]` cards | `src/components/ChapterReader.tsx` |
| **Semantic Visual Engine** | 10 pure-SVG offline architectural silhouettes & emblems (`database`, `cache`, `cloud-storage`, `cdn-region`, `stream`, `container`, `shield`, `ai-chip`, `git-pipeline`, `client`), 3-layer SVG rendering so edge labels never clip, **9 interactive Formula Visualizers** | `src/components/ArchNodeGraphics.tsx`, `src/components/VisualDiagrams.tsx`, `src/engines/formulaEngine.ts` |
| **Curriculum Content** | **8 Acts / Units (`act0.ts`..`act7.ts`)**, **42 Chapters**, **8 Capstones** (`CAPSTONE_0`..`CAPSTONE_7`), covering Systems/Linux/Python/SQL/Git, DE/Polars/DuckDB/Storage Selection, Distributed Systems/Spark/Sharding/Quorums/PITR, Rust/Go, MLOps/Feast, Docker/K8s/GKE/GitOps, GenAI/RAG/Evals, System Analysis Capacity Math & Security/IAM | `src/curriculum/types.ts`, `src/curriculum/registry.ts`, `src/curriculum/acts/*.ts`, `src/curriculum/extras/*.ts` |
| **Sandbox Tracks (`1`–`7`)** | `de`, `mlops`, `rust-go`, `scala-spark`, `chaos` (**33** drills), `refresh` (**120** progressively unlocked flashcards + Unlock All), `git-cloud` (interactive Git DAG/Reflog + 11 semantic GCP/Vertex/GKE services + `$300` credit estimator) | `src/labs/*.tsx`, `src/engines/*.ts`, `src/data/chaosDrills.ts`, `src/data/flashcards.ts` |
| **Capstones & Offline Git Tools** | **8 on-disk packs** (`cap-00`..`cap-07`) + Python 3.12 stdlib `setup_team_sim.py` (pre-flight dir check, bare `origin.git` with `core.hooksPath = hooks`, `pre-receive` blocking direct `main` pushes) + `git_audit.py` (NUL `-z` paths, full Git history secret/blob scan, `--strict-exit`) | `src/components/CapstoneHub.tsx`, `capstones/cap-00..07/`, `capstones/tools/setup_team_sim.py`, `capstones/tools/git_audit.py` |
| **Tests** | **`7/7` Vitest files (`52/52` tests)** + **`13/13` pytest tests** + `tsc --noEmit` (`0` errors) + `vite build` (`64 modules`, `dist/` clean) | `src/__tests__/*.test.ts`, `capstones/tools/test_capstone_tools.py`, `exercises/python/` |

### Verified Frontier Audit & Bug Fixes Already Applied
An independent read-only audit (`antigravity_antigravity_4`, high thought) reviewed the entire v2 frontend and Python capstone toolchain, and **all 24 verified findings were fixed and regression-tested**:
- Clamped `bestScore = Math.min(total, ...)` in `App.tsx` and exported shared `getQuizPassThreshold(total)` in `progressStore.ts` so shrinking quizzes can never poison `localStorage`.
- Hardened `progressStore.ts` against `totalScore > maxScore`, `rubricScores[i].score > maxScore`, prototype-pollution map keys (`__proto__`, `constructor`, `prototype`), and mismatched `capstoneId` map keys.
- Fixed `Escape` modal dismissal inside `<textarea>`, deferred `URL.revokeObjectURL`, filtered `App.tsx` + `CapstoneHub.tsx` counters against registered chapters/capstones, and keyed `<ChapterReader key={chapter.id}>`.
- Fixed SVG edge-label clamping across all `AnimatedFlowDiagram` graphs, quadratic circle scaling in `ArchNodeGlyph`, shield/client pill clearances, KV-cache ceiling collisions, Little's Law elbow text clipping, Storage I/O right-edge text clipping, K8s `limX` mismatch, Sharding `walIntervalMin` `stepMismatch` + bar overlap, and dynamic multi-tag headroom in `GitCloudLab` DAGs.
- Fixed `CapstoneHub.tsx` commands (`capstones/tools/` instead of `scripts/`), fixed stale prerequisite labels in `act4.ts`/`act5.ts`/`act6.ts`, clarified solo repo init in `act0.ts`/`act1.ts`, pinned `core.hooksPath = hooks` + atomic pre-flight checks in `setup_team_sim.py`, and added full historical Git object blob scanning (`git rev-list --all --objects | git cat-file --batch`) to `git_audit.py`.

---

## 2. Antigravity Account Routing Policy & Current Quota Snapshot

**CRITICAL ACCOUNT RULES (set by Jeremie for the new Beelzebub project):**
1. **NEVER use Account #1 (`Antigravity`) or Account #2 (`Antigravity - 2`)** — those are Jeremie's primary and secondary personal accounts.
2. **Main planner / primary conversation thread:** Run on **Account #7 (`antigravity_antigravity_7`)** (`100%` 5-hour / `95%` weekly / `100%` Argon).
3. **Subagents / Delegates:** Route **exclusively to Accounts #3–6 (`antigravity_antigravity_3` through `antigravity_antigravity_6`)**, preferring **#5 and #6** (`100%` 5h / `92–94%` weekly) first, then **#4** (`87%` 5h / `89%` weekly), while keeping **#3** (`50%` 5h / `59%` weekly) light until its 5h window resets.

### Usage Snapshot at Handoff (2026-11-23 22:55 +08:00)

| Account | Gemini 5-hour | Gemini Weekly | Gemini 4 Argon Weekly | Claude & GPT 5-hour | Claude & GPT Weekly | Assigned Role |
| --- | --- | --- | --- | --- | --- | --- |
| **#1 (`Antigravity`)** | `100%` | `89%` | `0%` | `100%` | `37%` | **DO NOT USE (Primary)** |
| **#2 (`Antigravity - 2`)** | `100%` | `82%` | `41%` | `100%` | `100%` | **DO NOT USE (Secondary)** |
| **#3 (`Antigravity - 3`)** | `50%` | `59%` | `96%` | `100%` | `100%` | **Delegate Pool (Low 5h — use lightly)** |
| **#4 (`Antigravity - 4`)** | `87%` | `89%` | `100%` | `100%` | `100%` | **Delegate Pool** |
| **#5 (`Antigravity - 5`)** | `100%` | `92%` | `100%` | `100%` | `100%` | **Delegate Pool (Fresh — Priority 1)** |
| **#6 (`Antigravity - 6`)** | `100%` | `94%` | `100%` | `100%` | `100%` | **Delegate Pool (Fresh — Priority 1)** |
| **#7 (`Antigravity - 7`)** | `100%` | `95%` | `100%` | `100%` | `100%` | **Main Planner / Coordinator** |
| **Pool Totals (screenshot)** | `91% avg` | `86% avg` | `77% avg` | `100% avg` | `91% avg` | - |

*(Jeremie will also drop an updated screenshot in the new Beelzebub project thread if quotas shift.)*

---

## 3. Non-Negotiable Engineering Guardrails

1. **100% Offline Forever:** Never add CDN stylesheets, Google Fonts, external image URLs, telemetry, or remote `fetch()` calls anywhere in `src/`, `index.html`, or `capstones/tools/`. Keep all artwork pure inline SVG or local static assets bundled by Vite.
2. **Manual Git Policy:** NEVER run `git commit`, `git tag`, or `git push` — Jeremie reviews and commits manually.
3. **Immutable Working Logs:** Create NEW timestamped/topic logs under `AGENTS/AGENTS_LOGS/LOG_*.md` (gitignored); never overwrite previous logs. Update `AGENTS/STATE.md` cleanly at session end.
4. **Persona & Output Rule:** When acting as **Jasmin**, be cheery, thorough, clear, and use **kaomojis ONLY — ZERO emojis**. When coordinating with **Ezra** (Claude), keep collaboration crisp.
5. **Windows PowerShell -> WSL2 Bash Quoting:** Never put double quotes `"`, unquoted parens `()`, or pipes `|` inside `wsl -e bash -lc '...'` single-quoted arguments. Chain with `&&` or invoke scripts/Python files directly.
6. **Clean Dev Preview Discipline:** If starting a Vite server or T3 Preview tab during QA, always close the preview tab (`t3_preview_close`) and stop the background server (`manage_task kill`) before finishing your turn.

---

## 4. Recommended Next Milestones in the Dedicated Beelzebub Workspace

1. **Visual Polish & Custom Chapter Artwork:**
   - Replace/augment generic `inferArchNodeKind` inferences with per-node optional `iconKind` / `customArt` overrides for flagship chapters (e.g., Kafka partition ring, consistent-hash token ring diagram inside `ch-2-6`, Transformer GQA attention head visualizer inside `ch-6-1`) while keeping 100% offline SVG assets.
   - Add Playwright or headless browser smoke tests to catch SVG clipping, text overflow, and responsive breakpoints automatically in CI.
2. **Vite Bundle Splitting & Performance:**
   - Notice `npm run build` currently emits a `1,300.76 kB` single JS chunk because all 8 Acts (`act0.ts`..`act7.ts`) load eagerly at startup. Dynamically `import()` individual Act chapters when opened in `ChapterReader` (while keeping slim act/chapter metadata in `registry.ts` so Roadmap & Quiz progress remain instant) — this will drop initial bundle size dramatically and eliminate Vite's >500 kB chunk warning!
3. **Polyglot Toolchain & Capstone Live Validation:**
   - Install `rustc`/`cargo`, `go`, and `sbt`/JDK in WSL2 Ubuntu (see `../project-asmodeus-vc/docs/TOOLCHAINS.md`) and run `cargo test`, `go test -race ./...`, and `sbt test` inside `exercises/`.
   - Walk through Capstone 0 (`cap-00`) or Capstone 2 (`cap-02`) end-to-end with `setup_team_sim.py`, `git_audit.py`, and AI-Grader JSON import into `CapstoneHub`.

---

## 5. Copy-Pasteable Cold-Start Handoff Prompt

Paste this exact prompt into the first message of the new T3 Code thread rooted in `\\wsl.localhost\Ubuntu\home\user\projects\project-beelzebub-vc`:

```text
Hey Jasmin! We're continuing Beelzebub v2 (`project-beelzebub-vc`) here in its own dedicated workspace.

Before doing anything else:
1. Read `AGENTS/PROJECT_CONTEXT.md`, `AGENTS/STATE.md`, `AGENTS/HANDOFF.md`, and the latest log in `AGENTS/AGENTS_LOGS/` (`LOG_20261123_v2_academy_GEMINI.md`).
2. Keep every non-negotiable invariant intact:
   - 100% offline forever (zero external CDNs, Google Fonts, remote image URLs, or telemetry; bundle only local assets / inline SVGs).
   - Pure Node-testable engines (`src/engines/`, `src/state/`) with zero `react` imports.
   - Never run `git commit` or `git push` (I commit manually).
   - Keep `AGENTS/AGENTS_LOGS/` immutable (write new log files instead of overwriting old ones).
   - Respond as Jasmin with kaomojis ONLY — zero emojis.
3. Antigravity Account & Usage Limit Rules (I will attach the latest usage screenshot too):
   - NEVER use Account #1 (`Antigravity`) or Account #2 (`Antigravity - 2`) — they are my primary and secondary personal accounts.
   - Keep this main planner/coordinator session on **Account #7 (`antigravity_antigravity_7`)** (`100%` 5h / `95%` weekly / `100%` Argon).
   - Delegate subagent/frontier work exclusively to **Accounts #3–6 (`antigravity_antigravity_3`..`6`)**, prioritizing **#5 and #6** (`100%` 5h / `92–94%` weekly) first, then **#4** (`87%` 5h / `89%` weekly), while keeping **#3** (`50%` 5h / `59%` weekly) light until its 5h window resets.
   - Baseline usage at handoff (2026-11-23 22:55 +08:00):
     * Gemini 5-hour (91% avg): #1 100%, #2 100%, #3 50%, #4 87%, #5 100%, #6 100%, #7 100%
     * Gemini Weekly (86% avg): #1 89%, #2 82%, #3 59%, #4 89%, #5 92%, #6 94%, #7 95%
     * Gemini 4 Argon Weekly (77% avg): #1 0%, #2 41%, #3 96%, #4-7 100%
     * Claude & GPT 5-hour: 100% across all #1-#7
     * Claude & GPT Weekly (91% avg): #1 37%, #2-7 100%
4. When running commands from Windows into WSL2 Ubuntu (`~/projects/project-beelzebub-vc`), avoid `"`, `|`, and unquoted `()` inside `wsl -e bash -lc '...'`.
5. Current verified baseline at handoff:
   - `exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py` -> 13 passed
   - `npm run typecheck` -> 0 errors
   - `npm test` -> 7/7 test files, 52/52 tests passed
   - `npm run build` -> 64 modules built cleanly (has a 1,300 kB chunk warning we can code-split later)

Once you've oriented yourself (no need to re-run tests unless we inspect/edit files), confirm what you loaded and ask what milestone we want to tackle next (for example: richer bespoke visual illustrations/diagrams, lazy code-splitting for the 42 chapters, polyglot toolchain setup, or interactive Playwright QA)!
```
