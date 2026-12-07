# `project-beelzebub-vc` — Project Context & Architecture Reference (v3.1)

## 1. Purpose & Scope

**Beelzebub v3.1** (`beelzebub-sandbox`) is Jeremie's **Tier-1 100% offline** Interactive Engineering Academy, Visual Simulator Sandbox, Browser SQLite WASM Crucible, Noisy Incident Arena, Spaced-Repetition (`[Refresh Callback]`) Trainer, and AI/CLI-Graded Capstone Studio — plus **optional Tier-2A CLI Live GCP Cloud Labs (`cloud-labs/`)** bounded to a recurring **`$10/month` Google Developer Program (GDP) credit** + GCP Always Free Tier and **optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`)** running on **`200 Compute Units/month`** via Google AI Pro at **`$0` extra GCP billing**.

It teaches **Data Engineering -> MLOps -> GenAI Engineering**, **System Analysis & Design** (sharding, consistent hashing, `W+R>N` quorums, WAL/PITR RPO/RTO clones, polyglot storage selection, Erlang-C / capacity math), **Global & SEA Data Privacy Laws & Privacy-by-Design** (Indonesia UU PDP + PP 33/2026 [eff. Jan 16, 2027], Malaysia PDPA Amendment 2024, EU GDPR, Singapore PDPA, US CCPA/CPRA, HIPAA, EU AI Act, crypto-shredding, DSAR erasure & regional cloud residency), **GCP + Vertex AI + Kubernetes (GKE) + VPC/WIF Security + `$10/mo` FinOps**, **DuckDB, Polars, dbt & PySpark**, **Rust & Go Systems**, **Scala / Spark / JVM**, and **Git Solo + Team Mastery**.

---

## 2. System Architecture & Module Map

### 2.1 Browser Application (`src/`, 100% Offline)
- **Entry, Code-Splitting & Shell (`index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`):**
  - `vite.config.ts` `manualChunks` splits `react-vendor`, `sql-wasm`, `app-core` (including `ArchNodeGraphics`, `AiStudioTip`, `ColabGpuTip`, `colabLabsIndex`, `MathExpression`, `GlossaryContext`, `mathAstEngine`, `glossaryEngine`), `crucible-data`, `sandbox-labs`, `sandbox-labs-de`, `sandbox-labs-mlops`, `sandbox-labs-cloud` (including `privacyEngine`), and `act-0`..`act-7` (`87` modules -> `125.69 kB` initial entry chunk, `121.02 kB` `app-core`, `127.89 kB` `ChapterReader`, `147.27 kB` `sandbox-labs-cloud`, `53.67 kB` CSS, `688,280 B` `dist/sql-wasm.wasm`, zero `>500 kB` chunk warnings, `0` static `sandbox-labs-cloud` or `sandbox-labs-mlops` imports from `ChapterReader`).
  - **Dual Workspace Modes:** `Academy Roadmap` (default) and `Free Sandbox` (7 tracks, keyboard shortcuts `1`–`7`), plus Focus Mode, full-width layout alignment (`src/styles/theme.css` with zero `64ch`/`74ch` width caps), collapsible `<AiStudioTip />` reminders across 11 UI views, collapsible `<ColabGpuTip />` GPU burst cards across `RoadmapView`, `ChapterReader` (Acts 4–6), `CapstoneHub` (`cap-04`..`cap-07`), and `MlOpsGenAiLab`, `InterviewCrucibleModal` launcher, and accessible Focus-Trapped JSON Snapshot / Mobile Nav modals (`Escape`-dismissible in capture phase).
- **Contracts & State (`src/types/sandbox.ts`, `src/types/sql-js.d.ts`, `src/state/progressStore.ts`):**
  - `ProgressSnapshot` `version: 2` (`localStorage` key `beelzebub.sandbox.progress.v1`) with `v1 -> v2` migration, SSR/Node safety (`getSafeLocalStorage()`), SM-2 `scheduleReview`, `getQuizPassThreshold`, `activeRoleTrack`, `gcpBudgetMode` (`'gdp-10-monthly' | 'trial-300-onetime'`), `diagnosticResult`, `interviewHistory`, `cloudLabAudits`, strict `validateCapstoneGradeJson` & `validateCloudAuditJson` (rejecting mismatched violation counts, contradictory `zeroBillableIdle`, and unsafe map keys).
- **Curriculum (`src/curriculum/`):**
  - `src/curriculum/types.ts`: `ProfessionTag`, `FormulaId` (9), `EmbeddedSimId` (18, incl. `mlops-ab-cuped`, `mlops-drift-slo`, `mlops-rag-eval`), `ChapterIntuition`, `step1AnchorVisualId`, `StructuralDiagramVisualSpec` (5 variants: `memory-budget`, `ring-quorum`, `timeline-lanes`, `response-curve`, `matrix-grid`), `VisualSpec`, `ChapterDefinition` (incl. `relatedIncidentPaths`, `relatedDsaKatas`, `roleCoreTracks`), `CapstoneCloudLabMode`.
  - `src/curriculum/actIndex.ts`: Zero-static-act slim index registering **8 Acts (`act-0`..`act-7`), 54 Chapters (`ch-0-1`..`ch-7-7`, incl. `ch-1-9` and `ch-7-7`) with 1:1 `visualsCount` parity (`113` visuals), 8 Capstones (`cap-00`..`cap-07`)**, with lazy `loadActModule(actId)` and `loadAllCapstones()`.
  - `src/curriculum/colabLabsIndex.ts`: Pure zero-React, zero-browser-global index (`COLAB_LABS`, `getColabLabById`, `getColabLabsForChapter`, `getColabLabsForCapstone`, `getColabLabsForMlOpsTab`) indexing all **5** Tier-2B Colab notebooks across **11** Acts 4–6 chapters (`ch-4-2`, `ch-4-3`, `ch-4-5`, `ch-4-6`, `ch-4-7`, `ch-5-2`, `ch-6-1`, `ch-6-2`, `ch-6-3`, `ch-6-5`, `ch-6-6`), **4** capstones (`cap-04`..`cap-07`), and all **6** `MlOpsGenAiLab` tabs.
  - `src/curriculum/registry.ts` + `src/curriculum/acts/act0.ts`..`act7.ts` + `src/curriculum/extras/act01Extras.ts`..`act67Extras.ts`: **54/54 Intuition First blocks**, **29 Structural SVG Diagrams** (`>= 3` per Act across all 5 primitives, `53` animated-flow, `113` total visuals), **270 quiz questions** (`5` per chapter, balanced anti-bias), **174 flashcards**, and **56 Chaos Drills** (plus Tier-2B Colab pointers in `act4.ts`..`act6.ts` GCP cost guardrails).
- **Browser SQLite WASM Runner (`src/utils/browserSqlRunner.ts`, `public/sql-wasm.wasm`):**
  - Loads bundled `sql-wasm.wasm` (`688,280 B`) via Vite `BASE_URL` (browser) or `import.meta.url` (Node Vitest), masks comments/quoted literals before DDL blocking, executes deterministic read-only queries, and verifies `EXPLAIN QUERY PLAN` B-Tree seeks.
- **Academy Components (`src/components/`):**
  - `RoadmapView.tsx`: Winding S-curve Unit Path (`h1 -> h2 -> h3` outline), **Role Fast-Track Selector** (`role="group"` + `aria-pressed`) scoping `START`/`CONTINUE` beacon to core chapters, diagnostic launcher badge, Unit Guidebooks, Trophy nodes, `<AiStudioTip />`, and `<ColabGpuTip />` pack banner for `mlops`, `applied-genai`, and `full-staff` tracks.
  - `ChapterReader.tsx` + `GlossaryContext.tsx` + `InlineText.tsx`: 4-step study stepper + Full Scroll, **54/54 Intuition First** cards (`>= 3` linked glossary terms) + **Step 1 Visual Anchors**, **136-term offline glossary** with inline dotted-underline popovers, collapsible `<AiStudioTip />` (Steps 1 & 2) and `<ColabGpuTip />` (mapped Acts 4–6 chapters), Practice Bridge (`exercises/python/.venv/bin/python` copy commands for `arena.py`, `kata.py timed-dsa`, and `kata.py reset/test`), and threaded `gcpBudgetMode`.
  - `InterviewCrucibleModal.tsx`: 15-minute auto-timed Diagnostic Exam + 30-minute locked-on-submit Mixed Interview Sprint with recall flip gate and focus restoration control.
  - `ArchNodeGraphics.tsx`, `VisualDiagrams.tsx`, `StructuralDiagrams.tsx` & `MathExpression.tsx`: 10 semantic SVG silhouettes + animated flow diagrams (with lazy `GitCloudLab` suspense boundary) + **29 native Structural SVG Diagrams** across 5 primitives + **9 interactive Formula Visualizers** & **58 Step 3 Internals formulas** rendered via pure offline Math AST + Live Equation Ribbon.
  - `CapstoneHub.tsx`: Mission selector (`cap-00`..`cap-07`), Mode A (`setup_team_sim.py`, `git_audit.py`, `verify_capstone.py` exact per-capstone commands), Mode B (GitHub PRs), Mode C (`CLOUD_AUDIT.json` import for live GCP capstones), Tier-2B `<ColabGpuTip />` companion cards for `cap-04`..`cap-07`, `GRADE_REPORT.json` import, and prompt kits.
- **Pure Simulation Engines (`src/engines/`, 15 modules, ZERO React imports, Node-testable):**
  - `deSimulator.ts`, `mlopsEngine.ts` (incl. Colab L4 `22.5 GB` & A100 `40/80 GB` VRAM targets, `estimateColabCuBudget` across 6 Colab GPU/TPU tiers on a `200 CU/mo` budget, A/B SRM/Power/CUPED, PSI/KS drift & scaled SLO burn-rate, structured RAG chunking/Recall@k/MRR/NDCG@k/injection firewall), `systemsEngine.ts`, `sparkEngine.ts`, `gitEngine.ts`, `gcpEngine.ts` (strict CEL WIF evaluator, VPC/DNS/IAM tracer, `$10/mo` vs `$300` FinOps & AWS/Azure compare), `privacyEngine.ts` (7 privacy jurisdictions incl. ID UU PDP + PP 33/2026 [eff. Jan 16, 2027], MY PDPA 2024, EU GDPR, SG PDPA, US CCPA/CPRA, HIPAA, EU AI Act; cross-border residency evaluator; 72h multi-jurisdiction breach triage; DSAR crypto-shredding planner; multi-country SEA/global PII scrubber), `formulaEngine.ts` (Erlang-C Little's Law, mass-conserving Spark salting, Qwen/Llama GQA KV-cache, K8s HPA blocker, continuous RTO + `FORMULA_EQUATION_SPECS`), `mathAstEngine.ts` (pure tokenizer/parser/substitution for fractions, scripts, Greek symbols & paths), `glossaryEngine.ts` (136-term offline registry across 8 domains + whole-word/code-safe matcher), `structuralVisualEngine.ts` (5 deterministic SVG layout computers), `assessmentEngine.ts`, `sqlCrucibleEngine.ts` (8 SQL + 5 Design Pushback scenarios), `interviewEngine.ts` (`ROLE_TRACKS`, diagnostic, sprint), `inlineMarkdown.ts`.
- **Interactive Sandbox Labs (`src/labs/`, Shortcuts `1`–`7`, 22 Registered Lab Activities):**
  1. `DataEngineeringLab.tsx` (`de`, 5 tabs incl. WASM SQL & Design Crucible)
  2. `MlOpsGenAiLab.tsx` (`mlops`, 6 tabs incl. Colab L4/A100 VRAM targets, interactive `200 CU/mo` Colab GPU burst estimator, and `<ColabGpuTip />` across all 6 tabs)
  3. `RustGoLab.tsx` (`rust-go`, 3 tabs)
  4. `ScalaSparkLab.tsx` (`scala-spark`, 3 tabs)
  5. `ChaosDrillsLab.tsx` (`chaos`, 56 drills with hypothesis gate)
  6. `RefreshCallbackLab.tsx` (`refresh`, 174 flashcards with active-recall prompt)
  7. `GitCloudLab.tsx` (`git-cloud`, 4 tabs incl. `$10/mo` FinOps, Network/IAM Tracer, and Tab 4 `Privacy Laws & Residency (ID/MY/GDPR)` powered by `privacyEngine.ts`, reduced-motion guarded)
- **Automated Frontend Tests (`src/__tests__/` — `12` files, `118` tests):**
  - `progressStore.test.ts`, `deSimulator.test.ts`, `mlopsEngine.test.ts` (9 tests incl. Colab L4/A100 VRAM targets & 6-tier `estimateColabCuBudget`), `systemsAndSpark.test.ts`, `formulaEngine.test.ts`, `gitAndGcpEngines.test.ts`, `privacyEngine.test.ts` (13 tests covering all 7 privacy jurisdictions, cross-border residency, 72h breach triage, DSAR crypto-shredding, and precedence-safe SEA PII scrubbing), `inlineMarkdown.test.ts`, `mathAstEngine.test.ts` (10 tests), `glossaryAndStructural.test.ts` (9 tests), `assessmentAndCrucible.test.ts` (11 tests), `curriculumIntegrity.test.ts` (11 tests enforcing 1:1 `actIndex.ts` parity across 54 chapters / 270 quizzes / 174 flashcards / 56 drills, 54/54 `intuition`, `>= 2`/Act & `>= 20` total `structural-diagram` coverage across all 5 primitives, `ROLE_TRACKS` sync, on-disk incident/exercise path existence incl. `exercises/privacy`, quiz/drill anti-bias, 100% flashcard/drill reachability, Tier-2B `COLAB_LABS` on-disk/mapping/offline/emoji hygiene, and zero `react` imports across all 15 pure engines incl. `privacyEngine.ts`, `mathAstEngine.ts`, `glossaryEngine.ts`, `structuralVisualEngine.ts`).

### 2.2 Offline Capstone Packs, Incidents, Exercises & Optional Cloud / Colab Labs
- **Capstones (`capstones/`):** `cap-00`..`cap-07` (`SPEC.md`, `GRADING_RUBRIC.json`, `GRADER_PROMPT.md`, `datasets/`, `docker-compose.yml`), plus Python 3.12 stdlib `setup_team_sim.py` (`--teammates 0..N`, `--strict-hooks`), `git_audit.py` (reachable blob/secret scan, `main`-reachable reverts, annotated tags, clean working tree), and `verify_capstone.py` (`HPA`, `USER root`, K8s requests, Cloud Run throttling/ingress, per-capstone conventional rate).
- **Incidents (`incidents/`):** `inc-01`..`inc-10` + `arena.py` (`init` -> `work/`, `verify` auto-selecting `.venv`, `reset`).
- **Exercises (`exercises/`):** `kata.py` + `Makefile` managing **10 packs / 11 targets**: `python`, `sql-de` (SQLite, runnable dbt-DuckDB, mock PySpark, `polars-duckdb`), `dsa`, `genai`, `data-platform`, `iac`, `privacy` (6 pure stdlib Privacy-by-Design katas, 14 pytest tests), `go`, `rust`, `scala`.
- **Optional Tier-2A Cloud Labs (`cloud-labs/`):** `bootstrap/` (`$10/mo` `EXCLUDE_ALL_CREDITS` budget, zero-soft-delete GCS, AR `DELETE` policy, WIF), `lab-01`..`lab-05` (with Vertex REST & Gemini thinking-token budget cap), `tools/cloud_audit.py` (`CLOUD_AUDIT.json`, REST featurestores, stopped-VM disks, non-US Cloud Run, global AR/GCS caps, disabled secrets), `tools/teardown_lab.sh`.
- **Optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`):** `README.md` (4-pool workflow, dynamic CU table, 90-day FIFO rollover, VS Code Colab extension idle-drain warning, zero-secrets policy), **5** clean-output (`outputs: []`) `.ipynb` notebooks (`colab-01-gbdt-shap-onnx`..`colab-05-hybrid-rag-rerank-docling`) mapped to Acts 4–6 (`200 CUs/mo` AI Pro pool, `$0` extra GCP spend, `AUTO_UNASSIGN = True` -> `runtime.unassign()`), and offline `tools/test_colab_labs.py` (`34` tests).
- **CI / Environment (`.github/workflows/ci.yml`, `scripts/bootstrap_wsl_toolchains.sh`, `.devcontainer/devcontainer.json`):** CI enforces `npm run typecheck`, `npm test`, `npm run build`, offline/purity check, `uv sync --frozen` + 11-suite `pytest` (`265` tests incl. `exercises/privacy` and `colab-labs/tools/test_colab_labs.py`), and zero-dep `verify-go-rust`.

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
  exercises/genai exercises/data-platform exercises/iac exercises/privacy \
  capstones/tools/test_capstone_tools.py \
  incidents/test_incidents.py \
  cloud-labs/tools/test_cloud_audit.py \
  colab-labs/tools/test_colab_labs.py
```