# `project-beelzebub-vc` — Project Context & Architecture Reference (v3)

## 1. Purpose & Scope

**Beelzebub v3** (`beelzebub-sandbox`) is Jeremie's **Tier-1 100% offline** Interactive Engineering Academy, Visual Simulator Sandbox, Browser SQLite WASM Crucible, Noisy Incident Arena, Spaced-Repetition (`[Refresh Callback]`) Trainer, and AI/CLI-Graded Capstone Studio — plus an **optional Tier-2 CLI Live GCP Cloud Lab (`cloud-labs/`)** bounded to a recurring **`$10/month` Google Developer Program (GDP) credit** + GCP Always Free Tier.

It teaches **Data Engineering -> MLOps -> GenAI Engineering**, **System Analysis & Design** (sharding, consistent hashing, `W+R>N` quorums, WAL/PITR RPO/RTO clones, polyglot storage selection, Erlang-C / capacity math), **GCP + Vertex AI + Kubernetes (GKE) + VPC/WIF Security + `$10/mo` FinOps**, **DuckDB, Polars, dbt & PySpark**, **Rust & Go Systems**, **Scala / Spark / JVM**, and **Git Solo + Team Mastery**.

---

## 2. System Architecture & Module Map

### 2.1 Browser Application (`src/`, 100% Offline)
- **Entry, Code-Splitting & Shell (`index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`):**
  - `vite.config.ts` `manualChunks` splits `react-vendor`, `sql-wasm`, `app-core` (including `ArchNodeGraphics`), `crucible-data`, `sandbox-labs`, `sandbox-labs-de`, `sandbox-labs-mlops`, `sandbox-labs-cloud`, and `act-0`..`act-7` (`120.48 kB` initial entry chunk, zero `>500 kB` chunk warnings, zero static cloud import from `ChapterReader`).
  - **Dual Workspace Modes:** `Academy Roadmap` (default) and `Free Sandbox` (7 tracks, keyboard shortcuts `1`–`7`), plus Focus Mode, `InterviewCrucibleModal` launcher, and accessible Focus-Trapped JSON Snapshot / Mobile Nav modals (`Escape`-dismissible in capture phase).
- **Contracts & State (`src/types/sandbox.ts`, `src/types/sql-js.d.ts`, `src/state/progressStore.ts`):**
  - `ProgressSnapshot` `version: 2` (`localStorage` key `beelzebub.sandbox.progress.v1`) with `v1 -> v2` migration, SSR/Node safety (`getSafeLocalStorage()`), SM-2 `scheduleReview`, `getQuizPassThreshold`, `activeRoleTrack`, `gcpBudgetMode` (`'gdp-10-monthly' | 'trial-300-onetime'`), `diagnosticResult`, `interviewHistory`, `cloudLabAudits`, strict `validateCapstoneGradeJson` & `validateCloudAuditJson` (rejecting mismatched violation counts, contradictory `zeroBillableIdle`, and unsafe map keys).
- **Curriculum (`src/curriculum/`):**
  - `src/curriculum/types.ts`: `ProfessionTag`, `FormulaId` (9), `EmbeddedSimId` (18, incl. `mlops-ab-cuped`, `mlops-drift-slo`, `mlops-rag-eval`), `VisualSpec`, `ChapterDefinition` (incl. `relatedIncidentPaths`, `relatedDsaKatas`, `roleCoreTracks`), `CapstoneCloudLabMode`.
  - `src/curriculum/actIndex.ts`: Zero-static-act slim index registering **8 Acts (`act-0`..`act-7`), 52 Chapters (`ch-0-1`..`ch-7-6`), 8 Capstones (`cap-00`..`cap-07`)**, with lazy `loadActModule(actId)` and `loadAllCapstones()`.
  - `src/curriculum/registry.ts` + `src/curriculum/acts/act0.ts`..`act7.ts` + `src/curriculum/extras/act01Extras.ts`..`act67Extras.ts`: **260 quiz questions** (`5` per chapter, balanced `65/65/65/65`), **164 flashcards**, and **52 Chaos Drills**.
- **Browser SQLite WASM Runner (`src/utils/browserSqlRunner.ts`, `public/sql-wasm.wasm`):**
  - Loads bundled `sql-wasm.wasm` (`688,280 B`) via Vite `BASE_URL` (browser) or `import.meta.url` (Node Vitest), masks comments/quoted literals before DDL blocking, executes deterministic read-only queries, and verifies `EXPLAIN QUERY PLAN` B-Tree seeks.
- **Academy Components (`src/components/`):**
  - `RoadmapView.tsx`: Winding S-curve Unit Path (`h1 -> h2 -> h3` outline), **Role Fast-Track Selector** (`role="group"` + `aria-pressed`) scoping `START`/`CONTINUE` beacon to core chapters, diagnostic launcher badge, Unit Guidebooks, Trophy nodes.
  - `ChapterReader.tsx`: 4-step study stepper + Full Scroll, Practice Bridge (`exercises/python/.venv/bin/python` copy commands for `arena.py`, `kata.py timed-dsa`, and `kata.py reset/test`), and threaded `gcpBudgetMode`.
  - `InterviewCrucibleModal.tsx`: 15-minute auto-timed Diagnostic Exam + 30-minute locked-on-submit Mixed Interview Sprint with recall flip gate and focus restoration control.
  - `ArchNodeGraphics.tsx` & `VisualDiagrams.tsx`: 10 semantic SVG silhouettes + animated flow diagrams (with lazy `GitCloudLab` suspense boundary) + **9 interactive Formula Visualizers**.
  - `CapstoneHub.tsx`: Mission selector (`cap-00`..`cap-07`), Mode A (`setup_team_sim.py`, `git_audit.py`, `verify_capstone.py` exact per-capstone commands), Mode B (GitHub PRs), Mode C (`CLOUD_AUDIT.json` import for live GCP capstones), `GRADE_REPORT.json` import, and prompt kits.
- **Pure Simulation Engines (`src/engines/`, ZERO React imports, Node-testable):**
  - `deSimulator.ts`, `mlopsEngine.ts` (incl. A/B SRM/Power/CUPED, PSI/KS drift & scaled SLO burn-rate, structured RAG chunking/Recall@k/MRR/NDCG@k/injection firewall), `systemsEngine.ts`, `sparkEngine.ts`, `gitEngine.ts`, `gcpEngine.ts` (strict CEL WIF evaluator, VPC/DNS/IAM tracer, `$10/mo` vs `$300` FinOps & AWS/Azure compare), `formulaEngine.ts` (Erlang-C Little's Law, mass-conserving Spark salting, Qwen/Llama GQA KV-cache, K8s HPA blocker, continuous RTO), `assessmentEngine.ts`, `sqlCrucibleEngine.ts` (8 SQL + 5 Design Pushback scenarios), `interviewEngine.ts` (`ROLE_TRACKS`, diagnostic, sprint), `inlineMarkdown.ts`.
- **Interactive Sandbox Labs (`src/labs/`, Shortcuts `1`–`7`):**
  1. `DataEngineeringLab.tsx` (`de`, 5 tabs incl. WASM SQL & Design Crucible)
  2. `MlOpsGenAiLab.tsx` (`mlops`, 6 tabs)
  3. `RustGoLab.tsx` (`rust-go`, 3 tabs)
  4. `ScalaSparkLab.tsx` (`scala-spark`, 3 tabs)
  5. `ChaosDrillsLab.tsx` (`chaos`, 52 drills with hypothesis gate)
  6. `RefreshCallbackLab.tsx` (`refresh`, 164 flashcards with active-recall prompt)
  7. `GitCloudLab.tsx` (`git-cloud`, 3 tabs incl. `$10/mo` FinOps & Network/IAM Tracer, reduced-motion guarded)
- **Automated Frontend Tests (`src/__tests__/` — `9` files, `82` tests):**
  - `progressStore.test.ts`, `deSimulator.test.ts`, `mlopsEngine.test.ts`, `systemsAndSpark.test.ts`, `formulaEngine.test.ts`, `gitAndGcpEngines.test.ts`, `inlineMarkdown.test.ts`, `assessmentAndCrucible.test.ts`, `curriculumIntegrity.test.ts` (enforces 1:1 `actIndex.ts` parity, `ROLE_TRACKS` sync, on-disk incident/exercise path existence, quiz/drill anti-bias, 100% flashcard/drill reachability, and zero `react` imports in pure engines).

### 2.2 Offline Capstone Packs, Incidents, Exercises & Optional Cloud Labs
- **Capstones (`capstones/`):** `cap-00`..`cap-07` (`SPEC.md`, `GRADING_RUBRIC.json`, `GRADER_PROMPT.md`, `datasets/`, `docker-compose.yml`), plus Python 3.12 stdlib `setup_team_sim.py` (`--teammates 0..N`, `--strict-hooks`), `git_audit.py` (reachable blob/secret scan, `main`-reachable reverts, annotated tags, clean working tree), and `verify_capstone.py` (`HPA`, `USER root`, K8s requests, Cloud Run throttling/ingress, per-capstone conventional rate).
- **Incidents (`incidents/`):** `inc-01`..`inc-10` + `arena.py` (`init` -> `work/`, `verify` auto-selecting `.venv`, `reset`).
- **Exercises (`exercises/`):** `kata.py` + `Makefile` managing **9 packs / 10 targets**: `python`, `sql-de` (SQLite, runnable dbt-DuckDB, mock PySpark, `polars-duckdb`), `dsa`, `genai`, `data-platform`, `iac`, `go`, `rust`, `scala`.
- **Optional Tier-2 Cloud Labs (`cloud-labs/`):** `bootstrap/` (`$10/mo` `EXCLUDE_ALL_CREDITS` budget, zero-soft-delete GCS, AR `DELETE` policy, WIF), `lab-01`..`lab-05` (with Vertex REST & Gemini thinking-token budget cap), `tools/cloud_audit.py` (`CLOUD_AUDIT.json`, REST featurestores, stopped-VM disks, non-US Cloud Run, global AR/GCS caps, disabled secrets), `tools/teardown_lab.sh`.
- **CI / Environment (`.github/workflows/ci.yml`, `scripts/bootstrap_wsl_toolchains.sh`, `.devcontainer/devcontainer.json`):** CI enforces `npm run typecheck`, `npm test`, `npm run build`, offline/purity check, `uv sync --frozen` + 9-suite `pytest`, and zero-dep `verify-go-rust`.

---

## 3. Non-Negotiable Invariants
1. **Tier-1 100% Offline Forever:** Zero external `<link>`/`<script>` tags, zero Google Fonts, zero remote images, zero telemetry, zero remote `fetch()` anywhere in `src/`, `index.html`, or `capstones/tools/`.
2. **Engine Purity:** Keep `src/engines/` and `src/state/` free of `react` and safe when `window`/`localStorage` are undefined.
3. **Git & Log Hygiene:** Jeremie performs all `git commit`, `git tag`, and `git push` manually. Keep `AGENTS/AGENTS_LOGS/` immutable and gitignored; clean `.practice/` and `incidents/*/work/` folders after testing.
4. **Persona & Formatting:** Jasmin persona uses **kaomojis ONLY — zero Unicode emojis** in code, docs, tests, logs, and responses.
5. **Antigravity Account Routing Rule:** NEVER use Account `#1` (`antigravity`) or Account `#2` (`antigravity_antigravity_2`). Keep coordinator and delegates strictly on Accounts `#3`–`#7` (`antigravity_antigravity_3`..`7`).
6. **PowerShell -> WSL Quoting Rule:** When calling `wsl -e bash -lc '...'` from Windows PowerShell, avoid `"`, unquoted `()`, or `|` inside the single-quoted argument.

---

## 4. Verification Commands (WSL2 Ubuntu)
```bash
npm run typecheck && npm test && npm run build
exercises/python/.venv/bin/pytest -q \
  exercises/python exercises/sql-de exercises/dsa \
  exercises/genai exercises/data-platform exercises/iac \
  capstones/tools/test_capstone_tools.py \
  incidents/test_incidents.py \
  cloud-labs/tools/test_cloud_audit.py
```