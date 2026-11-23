# `project-beelzebub-vc` — Project Context & Architecture Reference (v2)

## 1. Purpose & Scope

**Beelzebub v2** (`beelzebub-sandbox`) is Jeremie's **100% offline** Interactive Engineering Academy, Visual Simulator Sandbox, Chaos Drill Arena, Spaced-Repetition (`[Refresh Callback]`) Trainer, and AI-Graded Capstone Studio.

It teaches **Data Engineering -> MLOps -> GenAI Engineering**, **System Analysis & Design** (sharding, consistent hashing, read replicas, `W+R>N` quorums, WAL/PITR RPO/RTO clones, polyglot storage selection across Postgres/Redis/Cassandra/DuckDB/BigQuery, back-of-the-envelope capacity math), **GCP + Vertex AI + Kubernetes (GKE) + `$300` Free-Trial FinOps**, **DuckDB & Polars**, **Rust & Go Systems**, **Scala / Spark / JVM**, and **Git Solo + Team Mastery** without requiring external internet access or cloud accounts.

---

## 2. System Architecture & Module Map

### 2.1 Browser Application (`src/`)
- **Entry & Shell:** `index.html`, `src/main.tsx`, `src/App.tsx`
  - **Dual Workspace Modes:** `Academy Roadmap` (default) and `Free Sandbox` (7 tracks, keyboard shortcuts `1`–`7`).
  - **Distraction-Free UX:** Non-sticky slim top bar with **Focus Mode** (`Hide/Show Sidebar`), collapsed `Jump to Unit (0-7)` sidebar drawer, quiet status pills (`Ch`, `Cap`, `Drills`, `Cards`), and validated JSON export/import/two-step reset modal (`Escape`-dismissible everywhere).
- **Contracts & State (`src/types/sandbox.ts`, `src/state/progressStore.ts`):**
  - `ProgressSnapshot` `version: 2` (`localStorage` key `beelzebub.sandbox.progress.v1`) with automatic `v1 -> v2` migration, SSR/headless safety (`getSafeLocalStorage()`), SM-2 scheduler (`scheduleReview`), shared `getQuizPassThreshold`, progressive flashcard unlocking (`getUnlockedCards`), strict schema validation rejecting `totalScore > maxScore`, item score bounds, and prototype/mismatched map keys.
- **Curriculum & Capstones (`src/curriculum/`):**
  - `src/curriculum/types.ts`: `ProfessionTag`, `FormulaId` (9 formula explorers), `EmbeddedSimId` (14 simulator anchors), `VisualSpec`, `ChapterDefinition`, `ActDefinition`, `CapstoneDefinition`, `ExtraContentPack`.
  - `src/curriculum/registry.ts`: Registers **8 Acts (`act0.ts`..`act7.ts`, 42 Chapters total)** and **8 Capstones (`cap-00`..`cap-07`)**.
  - `src/curriculum/extras/`: `act01Extras.ts`, `act23Extras.ts`, `act45Extras.ts`, `act67Extras.ts` merging **57** academy flashcards + **15** chaos drills with the original v1 packs into **`120` flashcards** and **`33` chaos drills**.
- **Academy Components (`src/components/`):**
  - `RoadmapView.tsx`: Duolingo-inspired dark-mode winding **S-curve Unit Path** (`Path View` / `Compact Grid`), collapsible Track Filter drawer, Unit Guidebook drawers, floating `START`/`RESUME` beacon, inline chapter/capstone preview regions, and trophy nodes.
  - `ChapterReader.tsx`: Calm **4-Step Study Stepper** (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock`, plus `Full Scroll` toggle), Focus Mode button, mastery quiz gate unlocking `[Refresh Callback]` cards, and sibling chapter navigation.
  - `ArchNodeGraphics.tsx`: Pure offline vector component providing **10 distinct semantic architectural silhouettes + glyph emblems** (`database` 3D cylinder, `cache`, `cloud-storage` object bucket, `cdn-region` edge dome, `stream` partitioned pipe drum, `container` K8s hexagon pod, `shield` guardrail crest, `ai-chip` silicon die with pins, `git-pipeline` card, `client` display) inferred automatically by `inferArchNodeKind()`.
  - `VisualDiagrams.tsx`: Animated SVG workflow renderer (3-layer z-order: edges/tokens -> semantic silhouettes/badges -> clamped top-layer edge labels + symbol legend) plus **9 interactive Formula Visualizers**.
  - `CapstoneHub.tsx`: Mission selector rail across Capstones 0–7, rubric breakdown, **Mode A** (`setup_team_sim.py` + `git_audit.py`) / **Mode B** (Private GitHub PRs) workflow guides, AI Grader/Teammate prompt copy-kits, and validated `GRADE_REPORT.json` import.
- **Pure Simulation Engines (`src/engines/`, ZERO React imports, Node-testable):**
  - `deSimulator.ts`, `mlopsEngine.ts`, `systemsEngine.ts`, `sparkEngine.ts`, `gitEngine.ts`, `gcpEngine.ts`, `formulaEngine.ts` (all **9** interactive formula engines).
- **Interactive Sandbox Labs (`src/labs/`, Shortcuts `1`–`7`):**
  1. `DataEngineeringLab.tsx` (`de`)
  2. `MlOpsGenAiLab.tsx` (`mlops`)
  3. `RustGoLab.tsx` (`rust-go`)
  4. `ScalaSparkLab.tsx` (`scala-spark`)
  5. `ChaosDrillsLab.tsx` (`chaos`, 33 drills)
  6. `RefreshCallbackLab.tsx` (`refresh`, 120 progressively unlocked flashcards + `Unlock All` override)
  7. `GitCloudLab.tsx` (`git-cloud`, live Git DAG + Reflog simulator + 11-service semantic GCP Blueprint + `$300` credit estimator)
- **Automated Frontend Tests (`src/__tests__/`):**
  - `progressStore.test.ts`, `deSimulator.test.ts`, `mlopsEngine.test.ts`, `systemsAndSpark.test.ts`, `formulaEngine.test.ts`, `gitAndGcpEngines.test.ts`, `curriculumIntegrity.test.ts` (Node-environment Vitest suites).

### 2.2 Offline Capstone Packs & Git Tooling (`capstones/`)
- `capstones/cap-00/`..`cap-07/`: `SPEC.md`, `GRADING_RUBRIC.json` (100 pts aligned 1:1 with `ActDefinition`/TS rubrics), `GRADER_PROMPT.md`, plus `TEAMMATE_PROMPT.md` & `GITHUB_MODE.md` for collaborative missions (`cap-02`, `cap-05`, `cap-07`).
- `capstones/tools/` (Python 3.12 stdlib only + `git` CLI):
  - `setup_team_sim.py`: Pre-flight checks all target directories, creates bare `origin.git` with local `core.hooksPath = hooks` + executable `pre-receive` hook blocking direct `main` pushes (`BEELZEBUB_SIM_ADMIN=1` override), clones `workspace-you/`, `workspace-teammate/` (`Ezra Sim`), and optional `workspace-reviewer/` (`Jasmin Reviewer`), and seeds `PR_BOARD.md`.
  - `git_audit.py`: Evaluates Conventional Commits + `Revert "..."` commits, branch/merge topology, direct-`main` counts, tags (`%(refname:short)\t%(objecttype)`), clean working tree, NUL-delimited `-z` tracked paths, and full reachable Git object history (`git rev-list --all --objects` + `git cat-file --batch`) to catch leaked `.env`/key/secret blobs even after `git rm && git commit`, plus optional `--strict-exit` (exit `2` on policy failure).
  - `test_capstone_tools.py`: Offline `pytest` suite covering team simulator hooks/isolation and Git audit hygiene/history checks.

### 2.3 Offline Polyglot Exercise Packs (`exercises/`)
- `exercises/python/` (`uv` + Python 3.12 + Pydantic v2 + `pytest`)
- `exercises/rust/` (zero external crates)
- `exercises/go/` (zero external modules)
- `exercises/scala/` (Scala 2.13.15 + ScalaTest 3.2.19)

---

## 3. Non-Negotiable Invariants
1. **100% Offline:** Zero external CDN `<link>`/`<script>` tags, zero Google Fonts, zero remote images, zero `fetch()` calls anywhere in `src/` or `capstones/tools/`.
2. **Engine Purity:** Keep `src/engines/` and `src/state/` free of `react` and safe when `window`/`localStorage` are undefined.
3. **Git & Log Hygiene:** Jeremie performs all `git commit`, `git tag`, and `git push` manually. Keep `AGENTS/AGENTS_LOGS/` immutable and gitignored; keep `AGENTS/STATE.md` and `AGENTS/HANDOFF.md` current.
4. **Persona & Formatting:** Jasmin persona uses **kaomojis ONLY — zero emojis** in user-facing responses and docs.
5. **Antigravity Account Routing Rule:** NEVER use Account #1 (`Antigravity`) or Account #2 (`Antigravity - 2`). Keep main planner/session on **Account #7 (`antigravity_antigravity_7`)** and delegate subagents exclusively to **Accounts #3–6 (`antigravity_antigravity_3`..`6`)**, prioritizing #5 and #6 first.
6. **PowerShell -> WSL Quoting Rule:** When calling `wsl -e bash -lc '...'` from Windows PowerShell, NEVER embed double quotes `"`, unquoted parentheses `()`, or pipes `|` inside the single-quoted string.

---

## 4. Verification Commands (WSL2 Ubuntu)
```bash
npm run typecheck
npm test
npm run build
exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py
```
