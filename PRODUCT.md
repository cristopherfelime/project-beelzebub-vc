# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user:** Jeremie (single-learner personal mastery workstation).
- **Situation & job:** Building deep production engineering intuition, interview and role readiness across Data Engineering, MLOps, GenAI Engineering, Distributed Systems, Rust/Go, Scala/Spark, GCP/Kubernetes, and Git workflows, and completing hands-on local coding, incident triage, and Git/FinOps-audited capstone reps.
- **Other audiences:** None confirmed (personal workstation scope; external or team distribution is deliberately undecided).

## Product Purpose

**Beelzebub** (`beelzebub-sandbox`) is a **100%-offline Tier-1** interactive engineering academy, deterministic visual simulator sandbox, Chaos Drill & broken-repo incident arena, browser SQLite WASM SQL/Design Crucible, SM-2 spaced-repetition (`[Refresh Callback]`) trainer, and AI-graded Capstone Studio — paired with **optional Tier-2A CLI Live GCP Cloud Labs (`cloud-labs/`)** bounded to a recurring `$10/month` Google Developer Program (GDP) credit + GCP Always Free Tier and **optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`)** using **`200 Compute Units/month`** via Google AI Pro at `$0` extra GCP spend.

It exists so Jeremie can learn from realistic production failures first, test architectural math and failure modes in live deterministic simulators (plus real in-browser SQLite query execution), drill timed role diagnostics and mock interviews, and practice local polyglot katas and Git/Terraform workflows without mandatory cloud spend. Success means sustained, distraction-free study sessions that build real systems intuition and verified deliverables.

## Positioning

A local-first dual-mode engineering mastery workbench that pairs:
- A calm, Duolingo-inspired winding S-curve Academy Roadmap (**8 Units / 54 Chapters / 270 mastery questions / 8 Capstones**, including `ch-1-9` Lakehouse Crypto-Shredding & Cross-Border Residency and `ch-7-7` Global & SEA Data Privacy Laws) with **Role Fast-Tracks** (`Full Staff`, `Data Engineer`, `MLOps`, `Applied GenAI`, `Cloud & Platform SRE`), a **15-minute Diagnostic Exam**, and a **30-minute Timed Mock-Interview Crucible**, while preserving non-blocking freedom to jump directly into any of **7 interactive Free Sandbox tracks (`1`–`7`)** or `Unlock All` flashcards.
- Visual-first semantic architecture diagrams built from recognizable pure-SVG silhouettes (not generic boxes), **29 native interactive Structural SVG Diagrams** across all **5 primitives** (`memory-budget`, `ring-quorum`, `timeline-lanes`, `response-curve`, `matrix-grid`), **9 interactive engineering formula visualizers** backed by a pure offline **Math AST + Live Equation Ribbon** (`mathAstEngine.ts` + `MathExpression.tsx`) covering all 9 formulas and 58 Step 3 internals, plus a **136-term offline glossary** with inline dotted-underline popovers and **54/54 Intuition First + Step 1 Visual Anchors**.
- Honest production pedagogy — pain-first failure hooks, real capacity/cost math (supporting both **$10/mo GDP Monthly** and **$300 Free-Trial** GCP modes), in-browser **sql.js WASM SQLite (`688,280 B`)** execution + `EXPLAIN QUERY PLAN` seek verification, local bare-remote Git `pre-receive` hook team simulation (`setup_team_sim.py`), full-history Git secret/hygiene auditing (`git_audit.py`), offline reference verification (`verify_capstone.py`), noisy broken-repo incidents (`incidents/arena.py`), and validated `GRADE_REPORT.json` / `CLOUD_AUDIT.json` import.

## Operating Context

- **Primary environment:** Desktop/laptop web browser running alongside a WSL2 Ubuntu terminal and IDE (reading chapters and experimenting in simulators, running `exercises/kata.py` or `incidents/arena.py`, verifying capstones, optionally running Tier-2B `colab-labs/` GPU burst notebooks within Google AI Pro's `200 CUs/mo` pool or Tier-2A Terraform + `cloud_audit.py` zero-idle verification against a `$10/mo` GDP sandbox project, and importing JSON reports back into Capstone Hub).
- **Secondary viewports:** Clean responsive tablet and mobile fallback (`390px` phone through `1280px+` desktop, with `.table-scroll` wrappers, wrapping mode switches/badges, and usability at `200%` browser zoom).
- **Local state & backup ritual:** All progress persists locally in `localStorage` (`beelzebub.sandbox.progress.v1`) with backward-compatible `v1 -> v2` migration, active role fast-track (`activeRoleTrack`), `gcpBudgetMode`, `diagnosticResult`, `interviewHistory`, `cloudLabAudits`, strict schema/bounds/prototype-key validation, and full JSON Export/Import backup plus guarded two-step reset.
- **Dev workflow:** Vite dev server (`npm run dev`, shell `index.html`) with code-split production bundles (`87` modules, `125.69 kB` entry chunk, `121.02 kB` `app-core`, `127.89 kB` `ChapterReader`, `147.27 kB` `sandbox-labs-cloud`, `0` `>500 kB` warnings) and live-mode support configured in `.impeccable/live/config.json`.

## Capabilities and Constraints

### Confirmed Capabilities
- **Dual Workspace Modes (`src/App.tsx`):** `Academy Roadmap` (default) and `Free Sandbox` (7 tracks via keyboard shortcuts `1`–`7`), plus `InterviewCrucibleModal.tsx` (15m Diagnostic Exam + 30m Mixed Interview Sprint), collapsible `<AiStudioTip />` quota-saver prompts across 11 UI views, and collapsible `<ColabGpuTip />` GPU burst cards across `RoadmapView`, `ChapterReader`, `CapstoneHub`, and `MlOpsGenAiLab`.
- **Curriculum (`src/curriculum/`):** 8 Acts / Units (`act0.ts`..`act7.ts`), lazy-loaded per-Act via slim `actIndex.ts`, **54 Chapters** (including `ch-1-9` Lakehouse Data Governance, Crypto-Shredding & Cross-Border Residency and `ch-7-7` Global & SEA Data Privacy Laws covering Indonesia UU PDP + PP 33/2026 [eff. Jan 16, 2027], Malaysia PDPA Amendment 2024, EU GDPR, Singapore PDPA, US CCPA/CPRA, HIPAA, and EU AI Act) with 4-step study stepper (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock`, plus `Full Scroll` toggle), Focus Mode (`Hide/Show Sidebar`), full-width layout alignment (zero `64ch`/`74ch` constraints), **54/54 Intuition First** cards (`>= 3` glossary terms each) & **Step 1 Visual Anchors**, **136-term offline glossary** with dotted-underline popovers, **29 native Structural SVG Diagrams** across all 8 Acts (`113` total visuals), **58 Step 3 Math AST internals**, deterministic quiz shuffling, Practice Bridge copy commands (`arena.py`, `kata.py`), `colabLabsIndex.ts` mapping 5 optional Tier-2B GPU notebooks, and 8 Capstones (`CAPSTONE_0`..`CAPSTONE_7`).
- **Interactive Simulators & Labs (`src/engines/`, `src/labs/`, `src/utils/`):**
  1. **Data Engineering (`DataEngineeringLab.tsx`):** Kafka lag/DLQ, Docker DNS & `.env`, Airflow `SqlSensor`/Flink/Iceberg, DuckDB/Polars vs Spark crossover, and **Tab 5 (`SQL & Design Crucible`)** with **8 SQL challenges** (in-browser `sql.js` WASM SQLite execution + `EXPLAIN QUERY PLAN`) and **5 Staff System-Design Pushback** scenarios.
  2. **MLOps & GenAI (`MlOpsGenAiLab.tsx`, 6 tabs):** VRAM/QLoRA budgeter (with Colab L4 `22.5 GB` & A100 `40/80 GB` targets + `200 CU/mo` `estimateColabCuBudget` estimator on Tab 1); Hybrid RAG (`Dense + BM25 + RRF`) & MRL `pgvector`, Manglish fertility / Macro-F1 / Feast PIT, **A/B SRM, Power & CUPED**, **PSI/KS Drift & Multi-Window OTel SLO Burn-Rate**, and **RAG Chunking, Retrieval Eval & Prompt-Injection Defense**.
  3. **Rust & Go Systems (`RustGoLab.tsx`):** 3 tabs (`rust`, `go`, `memory`).
  4. **Scala, Spark & JVM (`ScalaSparkLab.tsx`):** 3 tabs (`spark`, `scala`, `theory`).
  5. **Chaos Drills (`ChaosDrillsLab.tsx`):** **56** production incident triage drills (including ID PP 33/2026, MY PDPA 2024 biometric/DPO, lakehouse crypto-shredding, and cross-border residency leaks) with hypothesis gating & wrong-option lockout.
  6. **Refresh Callback (`RefreshCallbackLab.tsx`):** **174** SM-2 spaced-repetition flashcards with active-recall draft prompt before flip (`Unlock All` override available).
  7. **Git, GCP & K8s (`GitCloudLab.tsx`, 4 tabs):** Live Git DAG + reflog, 11-service semantic GCP Blueprint + `$10/mo` GDP / `$300` Free-Trial estimator, **VPC, DNS & WIF IAM Path Tracer**, and **Tab 4: Privacy Laws & Residency (ID/MY/GDPR)** powered by `src/engines/privacyEngine.ts` (7-jurisdiction reference matrix, cross-border residency/transfer evaluator, 72h multi-jurisdiction breach triage simulator, DSAR crypto-shredding planner, and multi-country SEA PII scrubber).
- **Offline Capstones, Incidents & Katas (`capstones/`, `incidents/`, `exercises/`):**
  - **8 on-disk capstone packs (`cap-00/`..`cap-07/`):** datasets, `docker-compose.yml` (`cap-01,02,05,06,07`), Python 3.12 stdlib `setup_team_sim.py`, `git_audit.py`, and `verify_capstone.py`, plus `cap-07` Mode C live GCP FinOps/IAM checks.
  - **10 noisy broken-repo incident labs (`incidents/inc-01`..`inc-10`) + `arena.py`:** isolated `work/` staging, spoiler-free `PAGER_ALERT.md` / `HINTS.md` / `INCIDENT_BRIEF.md`, `reference_fix/`, and `verify.py`.
  - **10 exercise packs / 11 `kata.py` targets (`exercises/`):** `python`, `sql-de` (25 SQLite katas, runnable dbt-DuckDB mini project, mock PySpark, `polars-duckdb`), `dsa` (20 katas), `genai` (12 katas), `data-platform` (9 katas), `iac` (HCL/WIF/CI policy verifier), `privacy` (6 pure stdlib Privacy-by-Design katas, 14 pytest tests), `go`, `rust`, and `scala`.
- **Optional Tier-2A Live GCP Cloud Labs (`cloud-labs/`):** 5 ephemeral Terraform labs (`lab-01-lakehouse-bq`..`lab-05-ephemeral-burst`), `bootstrap/` (`$10/mo` budget alerts with `EXCLUDE_ALL_CREDITS`, GitHub OIDC WIF, zero-soft-delete state bucket, AR `DELETE` policy), `tools/cloud_audit.py` (emits `CLOUD_AUDIT.json` verifying zero billable idle resources across Compute/stopped-VM disks/Cloud SQL/GKE/BigQuery/Vertex/Cloud Run/NAT/AR/GCS/Secrets), and `tools/teardown_lab.sh`.
- **Optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`):** 5 clean-output (`outputs: []`) `.ipynb` notebooks (`colab-01-gbdt-shap-onnx`..`colab-05-hybrid-rag-rerank-docling`) mapped across Acts 4–6 and `cap-04`..`cap-07` inside Google AI Pro's `200 CUs/mo` 90-day FIFO pool (`$0` extra GCP spend), enforcing `runtime.unassign()` + VS Code Colab extension disconnect guardrails and offline nbformat/AST/secret/emoji checks via `colab-labs/tools/test_colab_labs.py` (`34` tests).

### Binding Technical & Product Constraints
1. **Tier-1 100% Offline-First, Forever:** Zero external runtime requests inside `src/`, `public/sql-wasm.wasm`, `index.html`, `exercises/`, `incidents/`, or `capstones/tools/` — no CDN stylesheets/scripts, no Google Fonts, no external image hotlinks, no telemetry, and no remote API calls. Only local bundled `/sql-wasm.wasm` (`BASE_URL`-aware) and inline SVGs are allowed in the web app. Optional live GCP CLI execution lives strictly in Tier-2A `cloud-labs/` and Capstone Mode C, and optional GPU notebook bursts live strictly in Tier-2B `colab-labs/`.
2. **Strict Pure-Engine / UI Separation:** Simulation, math, and state logic (`src/engines/`, `src/state/`) must never import `react` and must stay safe in Node (`window`/`localStorage`-guarded).
3. **Local-First Data Safety:** Preserve backward-compatible `localStorage` migrations (`v1 -> v2 -> ...`), strict bounds/prototype-key validation, and JSON Export/Import backup.
4. **Non-Blocking Dual-Mode Freedom:** Never gate Free Sandbox tracks (`1`–`7`), Role Fast-Tracks, or the `Unlock All` flashcard override behind forced linear lockouts.
5. **Zero-Regression Verification & Git Hygiene:** All changes must pass `npm run typecheck`, `npm test` (`12/12` files, `118/118` tests), `npm run build`, and the full 11-suite `pytest` pipeline (`265` tests); Jeremie handles all `git commit`/`git tag`/`git push` manually; zero secrets in working tree or Git history.
6. **Deliberately Undecided:** Multi-user sync, hosted SaaS deployment, public sharing/open-source distribution, and team cohort features are out of scope unless explicitly requested later.

## Brand Commitments

- **Name & Core Terminology:** **Beelzebub** (`beelzebub-sandbox`), **Academy Roadmap**, **Free Sandbox**, **Chaos Drills**, **Refresh Callback**, **Capstone Hub**, **Interview Crucible**.
- **Voice & Pedagogy:** Strictly technical, grounded, pain-first production postmortem pedagogy with honest failure modes, real math, and candid `$10/mo` / `$300` cloud cost guardrails — zero marketing fluff.
- **Explicitly Binding Visual & Asset Constraints (user-specified):**
  - **Calm, anti-clutter study UX:** Landing focused on the Duolingo-inspired winding S-curve Unit Path with minimal non-sticky header chrome and collapsed unit/filter/role drawers; progressive chapter reading with Focus Mode, 4-step stepper (plus Full Scroll), generous negative space, and full-width lesson sections and cards aligned cleanly to the active reading/focus column.
  - **Visual-first semantic diagrams:** Architecture diagrams, system flowcharts, formulas, charts, and UI chrome stay crisp interactive inline SVG/React using recognizable silhouettes rather than uniform boxes, with zero clipped edge labels or text-on-border collisions.
  - **Selective offline-bundled illustrative imagery only:** Generated raster artwork (none added yet) would be reserved strictly for atmospheric accents — never architecture flowcharts or chrome — with zero baked-in text and local Vite bundling only.

## Evidence on Hand

- **Curriculum & Content:** `src/curriculum/acts/act0.ts`..`act7.ts` (8 Acts, 54 Chapters, 54/54 Intuition First blocks, 113 visuals incl. 29 Structural SVG Diagrams, 270 balanced quiz questions), `src/curriculum/actIndex.ts` (slim lazy index), `src/curriculum/colabLabsIndex.ts` (pure 5-lab Tier-2B registry), `src/curriculum/registry.ts`, `src/data/chaosDrills.ts` (56 drills), `src/data/flashcards.ts` (174 SM-2 cards).
- **Pure Engines & Visuals:** `src/engines/` (15 pure Node-safe files: 9 interactive formulas, Math AST + Live Equation Ribbon on all 9 formulas & 58 Step 3 internals, 136-term offline glossary, 5 structural diagram layout engines, `privacyEngine.ts` covering 7 privacy jurisdictions + cross-border residency + 72h breach triage + DSAR crypto-shredding + multi-country SEA PII redaction, 8 SQL Crucible + 5 Design Pushback scenarios, Role Tracks/Diagnostic/Sprint engine, plus Colab L4/A100 VRAM targets & `estimateColabCuBudget` in `mlopsEngine.ts`), `src/utils/browserSqlRunner.ts` + `public/sql-wasm.wasm` (`688,280 B`), `src/state/progressStore.ts`, `src/components/{ArchNodeGraphics,VisualDiagrams,StructuralDiagrams,MathExpression,GlossaryContext,AiStudioTip,ColabGpuTip,InlineText}.tsx`.
- **Capstones, Incidents, Cloud Labs, Colab Labs & Exercises:** `capstones/cap-00/`..`cap-07/` + `setup_team_sim.py` + `git_audit.py` + `verify_capstone.py`; `incidents/inc-01`..`inc-10` + `arena.py`; `cloud-labs/bootstrap` + `lab-01..05` + `cloud_audit.py` + `teardown_lab.sh`; `colab-labs/colab-01..05` + `test_colab_labs.py`; `exercises/{python,sql-de,dsa,genai,data-platform,iac,privacy,go,rust,scala}` + `kata.py`; Vitest (`12` files, `118` tests) + Python `pytest` (`11` suites, `265` tests).
- **Absences (do not fabricate):** No external user testimonials, customer logos, user counts, telemetry, SaaS login flows, or live browser cloud SDK calls exist. Future work must never invent them.

## Product Principles

1. **Offline Tier-1 Sovereignty, Bounded Tier-2 Cloud & GPU Bursts:** Every lesson, diagram, simulator, WASM SQL runner, exercise pack, and incident arena works identically offline; optional Tier-2A GCP drills enforce hard `$10/mo` budgets and zero-idle verification, while optional Tier-2B Colab notebooks stay within Google AI Pro's `200 CUs/mo` 90-day FIFO pool at `$0` extra GCP spend.
2. **Calm Comprehension Over Dashboard Noise:** Favor progressive disclosure, focused reading, and clear visual hierarchy over dense status walls.
3. **Interactive Clarity Over Static Boxes:** Teach complex systems through recognizable semantic visual forms, in-browser SQLite execution, and live deterministic feedback loops.
4. **Honest Production Realism:** Lead with real failure modes, real Erlang-C / GQA / statistical formulas, noisy logs, real Git discipline, and real billing traps.
5. **Guided Path Without Lock-In:** Support role-scoped fast tracks, timed diagnostics, and spaced-repetition mastery while keeping every sandbox lab and review override immediately reachable.

## Accessibility & Inclusion

Required standard: **WCAG 2.1 AA** plus visual and cognitive study guardrails:

1. **Contrast & Non-Color Encoding:** At least **4.5:1** contrast for body text, monospace code (`--accent-text`, `--ok-text`, `--warn-text`, `--err-text`), captions, and SVG labels on dark surfaces, and **3:1** for large headings, borders, active SVG strokes, and UI controls. Never convey meaning by color alone.
2. **Full Keyboard Operability & Focus Visibility:** Every interactive surface — S-curve nodes, SVG diagrams, Git DAG commits, GCP blueprint nodes, tabs, drawers, and modals — must be `Tab`-reachable, activatable via `Enter`/`Space`, and show an unmistakable `:focus-visible` indicator. Modals (`InterviewCrucibleModal`, Progress modal, mobile drawer) trap `Tab` focus safely even when controls disable themselves and dismiss via capture-phase `Escape` without leaking to underlying popovers.
3. **Strict ARIA & Semantic HTML:** Complete `role="tablist"` + `role="tab"` + `aria-selected` + `aria-controls` + `role="tabpanel"` + `aria-labelledby` across every multi-tab lab (`DataEngineeringLab`, `MlOpsGenAiLab`, `RustGoLab`, `ScalaSparkLab`, `GitCloudLab`); `role="group"` + `aria-pressed` for mode toggles/filters/quiz choices; `<h1> -> <h2> -> <h3>` document outline; programmatic `<label>` / `aria-label` on all controls.
4. **Motion & Cognitive Safety:** Respect `@media (prefers-reduced-motion: reduce)` across CSS animations and both `VisualDiagrams.tsx` and `GitCloudLab.tsx` SMIL `<animateMotion>` flows; never auto-play animations on load.
5. **Responsive & Zoom Integrity:** Zero horizontal page overflow (`scrollWidth <= clientWidth`) from `390px` mobile through `1280px+` desktop and `200%` zoom, with `.table-scroll` around all tables and wrapping mobile controls.
