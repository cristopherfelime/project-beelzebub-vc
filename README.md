# Beelzebub v3.2 — Offline Engineering Academy, Visual Sandbox & Cloud/Incident Crucible

**Beelzebub** (`beelzebub-sandbox`) is a **Tier-1 100% offline** interactive engineering academy, visual simulator sandbox, browser SQLite WASM SQL/Design Crucible, noisy broken-repo incident arena, and AI/CLI-graded Capstone Studio — paired with **optional Tier-2A Live GCP Cloud Labs (`cloud-labs/`)** bounded strictly to a recurring **`$10/month` Google Developer Program (GDP) credit** + GCP Always Free Tier and **optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`)** running on **`200 Compute Units/month`** via Google AI Pro at **`$0` extra GCP billing**.

It covers **Data Engineering -> MLOps -> GenAI Engineering**, **System Analysis & Design**, **Global & SEA Data Privacy Laws & Privacy-by-Design** (Indonesia UU PDP + PP 33/2026 [eff. Jan 16, 2027], Malaysia PDPA Amendment 2024, EU GDPR, Singapore PDPA, US CCPA/CPRA, HIPAA, EU AI Act, crypto-shredding, DSAR erasure & regional cloud residency), **GCP + Vertex AI + Kubernetes (GKE) + VPC/WIF Security + FinOps**, **DuckDB, Polars, dbt & PySpark**, **Rust & Go Systems**, **Scala / Spark / JVM**, and **Git Solo + Team Mastery**.

Zero external CDNs, zero Google Fonts, zero telemetry, zero remote API calls anywhere in `src/` — everything in the web workbench executes locally in your browser (including an offline `688,280 B` `sql.js` SQLite WASM engine, `136`-term inline technical glossary, and pure offline Math AST + Structural SVG rendering) or via local toolchains in `exercises/`, `incidents/`, and `capstones/`.

---

## How to interpret your results

Use **Skills demonstrated** on the roadmap to import a full practice report. Run individual tests with `-k` while debugging, then run the pack without a filter to generate evidence. The Acts 0–2 checkpoint lists the exact remaining work, including analytics, a repaired reconciliation incident and a mixed interview sprint.

An exam can receive a passing practice score with a self-review. Independent credit requires a declared, unassisted timed attempt within the suggested limits and a recorded offline human design review. These are local declarations. They do not establish identity or seniority. No reviewer is needed to study or unlock lessons. SQL and design drafts survive reload in the same browser tab. Save your own copy before closing it. The exam export omits your answers.

Import matching verification and grading reports before submitting a portfolio packet. The verified submission must match the packet's baseline or updated release digest. Offline fixtures and local service runs appear separately. Optional labs can demonstrate a reference repair. For an interview, document the changes you made yourself and one result you reproduced.

## Quickstart (Browser App + Local Crucibles)

```bash
npm install
npm run dev
```

Run the **Day-1 Kata Practice Loop**, **Noisy Incident Arena**, and full verification suites natively inside WSL2 Ubuntu:

```bash
# Typecheck, Vitest (18 files / 188 tests), and code-split Vite build
npm run typecheck
npm test
npm run build

# Practice loop: populate .practice/ starters, test practice (default), or verify solutions
exercises/python/.venv/bin/python exercises/kata.py reset all
exercises/python/.venv/bin/python exercises/kata.py test analytics --target practice --report /tmp/analytics-report.json
exercises/python/.venv/bin/python exercises/kata.py test all --target solutions --python-only

# Offline Graduation Exam local CLI (Python / Maintenance / Change Request)
exercises/python/.venv/bin/python exercises/exam_runner.py list --json

# Triage a noisy production incident (inc-01..inc-12)
python3 incidents/arena.py init inc-12-revenue-reconciliation
python3 incidents/arena.py verify inc-12-revenue-reconciliation --target work --report /tmp/inc12-report.json

# Optional local service labs (100% offline preflight, zero network pulls)
exercises/python/.venv/bin/python local-labs/labctl.py preflight --profile all --offline --json

# Full offline Python suite (413 tests across 18 suites)
BEELZEBUB_TARGET=solutions exercises/python/.venv/bin/pytest -q \
  exercises/test_kata_runner.py exercises/test_exam_runner.py \
  exercises/python exercises/sql-de exercises/analytics exercises/math exercises/dsa \
  exercises/genai exercises/data-platform exercises/privacy exercises/iac \
  capstones/tools/test_capstone_tools.py capstones/tools/test_conformance.py capstones/tools/test_portfolio_packet.py \
  local-labs/test_local_labs.py \
  incidents/test_incidents.py \
  cloud-labs/tools/test_cloud_audit.py \
  colab-labs/tools/test_colab_labs.py
```

---

## Dual-Mode Workspace Architecture

1. **Academy Roadmap & Interview Crucible (Default View):**
   - **Duolingo-Inspired Unit Path (`Path View` / `Compact Grid`):** Dark-mode winding S-curve across **8 Units (Acts 0–7)**, **54 Chapters** (`270` anti-bias balanced quiz questions, including `ch-1-9` Lakehouse Crypto-Shredding & Cross-Border Residency and `ch-7-7` Global & SEA Data Privacy Laws), **Role Fast-Tracks** (`Full Staff`, `Data Engineer`, `MLOps`, `Applied GenAI`, `Cloud & Platform SRE`), Unit Guidebooks, role-scoped `START`/`CONTINUE` beacon, inline chapter popovers, and Capstone Trophy nodes.
   - **15m Diagnostic Exam & 30m Mock-Interview Crucible (`InterviewCrucibleModal.tsx`):** Auto-timed 16-question multi-Act diagnostic recommending weak chapters, plus a 30-minute mixed sprint (Chaos Drills + SQL Crucible + System-Design Pushback + Flashcards) with local history tracking.
   - **Comprehension-First Chapter Reader (`ChapterReader.tsx` + `GlossaryContext.tsx` + `AiStudioTip.tsx` + `ColabGpuTip.tsx`):** **Focus Mode**, full-width layout alignment (zero `64ch`/`74ch` constraints), **4-Step Study Stepper** (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock` + `Full Scroll` toggle), **54/54 Intuition First** cards (`>= 3` linked glossary terms each) & **Step 1 Visual Anchors**, **136-term offline technical glossary** with inline dotted-underline popovers (`glossaryEngine.ts`), collapsible **`<AiStudioTip />`** quota-saver prompts across 11 UI views, collapsible **`<ColabGpuTip />`** GPU burst cards for mapped Acts 4–6 chapters, and **Practice Bridge** 1-click copy commands for `incidents/arena.py` and `exercises/kata.py`.
   - **Structural SVGs, Math AST & Formula Explorers (`VisualDiagrams.tsx` + `StructuralDiagrams.tsx` + `MathExpression.tsx` + `ArchNodeGraphics.tsx`):** **10 distinct semantic vector silhouettes**, **29 native interactive Structural SVG Diagrams** across all 8 Acts (`>= 3` per Act, `115` total chapter visuals incl. `22` embedded sims with inline `gcp-privacy` embeds in `ch-1-9` and `ch-7-7` and `53` edge-coherent `animated-flow` diagrams) covering all **5 primitives** (`memory-budget`, `ring-quorum`, `timeline-lanes`, `response-curve`, `matrix-grid`), plus **9 interactive Formula Visualizers** and **58 Step 3 Internals formulas** rendered via a **pure offline Math AST + Live Equation Ribbon** (`mathAstEngine.ts`), and full **WAI-ARIA 1.2 keyboard tablist navigation** (`useTablistKeyboardNav.ts`) across all multi-tab labs and modals.
   - **Capstone Hub (`capstones/`):** **8 Capstone missions (`cap-00`..`cap-07`)** with Mode A (local bare `origin.git` simulator + `git_audit.py` + `verify_capstone.py`), Mode B (GitHub PRs), Mode C (optional live GCP `cloud_audit.py` -> `CLOUD_AUDIT.json` import), `GRADE_REPORT.json` validation, and team/grader prompt kits.

2. **Free Sandbox (7 Interactive Tracks, Keys `1`–`7`):**

| Key | Track ID | Lab | What You Explore & Simulate |
| --- | --- | --- | --- |
| `1` | `de` | **Data Engineering** | Kafka/Redpanda lag & DLQ; Docker DNS & `.env`; Airflow `SqlSensor` & Flink/Iceberg; DuckDB/Polars vs Spark crossover; and **Tab 5: SQL & Design Crucible** (**8** live `sql.js` WASM SQLite challenges with `EXPLAIN QUERY PLAN` + **5** Staff System-Design Pushback scenarios). |
| `2` | `mlops` | **MLOps & GenAI** | **6 tabs:** 1B–70B VRAM & QLoRA budgeter (with Colab L4 `22.5 GB` & A100 `40/80 GB` targets + `200 CU/mo` Colab GPU burst estimator on Tab 1); Hybrid RAG (`Dense + BM25 + RRF`) & `pgvector`/MRL; Manglish fertility, PR-AUC & Feast PIT; **A/B SRM, Power & CUPED**; **PSI/KS Drift & Multi-Window OTel SLO Burn-Rate**; and **RAG Chunking, Retrieval Eval & Prompt-Injection Defense**. |
| `3` | `rust-go` | **Rust & Go Systems** | 3 tabs (`Rust`, `Go`, `Memory`): ownership, borrowing, async channels, bounded worker pools, context cancellation, and concurrency hazards. |
| `4` | `scala-spark` | **Scala, Spark & JVM** | 3 tabs (`Spark`, `Scala`, `Theory`): Catalyst physical/logical plans, skew & shuffle partitioning, AQE diagnostics, and JVM GC/memory pressure. |
| `5` | `chaos` | **Chaos Drills** | **56** production incident triage drills across `de`, `mlops`, `genai`, `rust`, `go`, `scala`, `vm`, `git`, `gcp`, and `k8s` (including Indonesia PP 33/2026, Malaysia PDPA 2024 biometric/DPO, lakehouse crypto-shredding, and cross-border residency leaks) with active hypothesis gating and wrong-option lockout. |
| `6` | `refresh` | **Refresh Callback** | **174** SM-2 spaced-repetition flashcards with active-recall draft box, progressively unlocked via chapter quizzes (`Unlock All` override available). |
| `7` | `git-cloud` | **Git, GCP & K8s** | **4 tabs:** Live Git DAG & reflog (`commit`, `branch`, `checkout`, `merge`, `rebase`, `cherry-pick`, `reset`, `revert`, `stash`); 11-service GCP Blueprint with **`$10/mo` GDP Monthly** vs **`$300` Trial** FinOps comparison (GCP/AWS/Azure); **VPC, DNS & WIF IAM Path Tracer**; and **Tab 4: Privacy Laws & Residency (ID/MY/GDPR)** (7-jurisdiction matrix, cross-border residency evaluator, 72h breach triage simulator, DSAR crypto-shredding planner, and multi-country SEA PII scrubber). |

---

## Exercises (`exercises/`), Incidents (`incidents/`), Capstones (`capstones/`), Cloud Labs (`cloud-labs/`) & Colab GPU Burst Labs (`colab-labs/`)

- **Polyglot Exercises (`exercises/` — 10 packs / 11 `kata.py` targets):** `python/` (12 katas), `sql-de/` (25 SQLite + `EXPLAIN QUERY PLAN` katas, `dbt_mini_project/` runnable in DuckDB, mock `pyspark_katas.py`, and `polars_duckdb/`), `dsa/` (20 DE & Systems katas), `genai/` (12 katas), `data-platform/` (9 katas), `iac/` (Terraform/OpenTofu/WIF/CI policy verifier), `privacy/` (6 pure stdlib Privacy-by-Design katas covering SEA/global PII scrubbing, per-subject crypto-shredding vaults, cross-border transfer gating, 72h breach triage, 5-store DSAR erasure orchestration, and DPIA/EU AI Act consent validation), `go/`, `rust/` (zero external crates), and `scala/`. Unified CLI in `exercises/kata.py` (`doctor`, `reset`, `test`, `timed-dsa`).
- **Noisy Broken-Repo Incidents (`incidents/` — `inc-01`..`inc-11`):** Spoiler-free `PAGER_ALERT.md`, `HINTS.md`, `INCIDENT_BRIEF.md`, noisy logs/dumps, `broken_service/`, `reference_fix/`, `verify.py`, and isolated `work/` staging via `incidents/arena.py`. Covers OOM Exit 137, SQL Seq-Scan/SCD-2, Kafka Poison DLQ, PIT Leakage, RAG Injection/MRL, K8s Rolling 502, IaC/WIF Drift, Airflow Backfill Idempotency & Pool Starvation, Postgres Deadlock & Migration Lock Stall, Docker Split-Listener DNS, and `inc-11-privacy-pii-erasure-leak` (SEA PII RAG leakage, zombie lakehouse erasure & `asia-southeast2` residency drift).
- **Capstones (`capstones/`):** Python 3.12 stdlib `setup_team_sim.py` (`--teammates 0..N` + custom `--member`), `git_audit.py`, and `verify_capstone.py` across `cap-00`..`cap-07` (with local `docker-compose.yml` labs and dirty starter datasets).
- **Optional Tier-2A Live GCP Cloud Labs (`cloud-labs/`):** 5 ephemeral Terraform/gcloud labs (`lab-01-lakehouse-bq`..`lab-05-ephemeral-burst`) + `bootstrap/` (`$10/mo` `EXCLUDE_ALL_CREDITS` budget, zero-soft-delete GCS state, AR `DELETE` policy, keyless GitHub OIDC WIF), `tools/cloud_audit.py` (`CLOUD_AUDIT.json` zero-idle verifier), and `tools/teardown_lab.sh`.
- **Optional Tier-2B Google Colab GPU Burst Labs (`colab-labs/`):** 5 clean-output (`outputs: []`) CUDA notebooks (`colab-01-gbdt-shap-onnx`..`colab-05-hybrid-rag-rerank-docling`) mapped to Acts 4–6 and `cap-04`..`cap-07`, defaulting to NVIDIA L4 (`22.5 GB VRAM`, `~1.6 CU/hr`) with A100 (`40/80 GB`) burst support inside Google AI Pro's `200 CUs/mo` 90-day FIFO pool (`$0` extra GCP spend), enforcing `runtime.unassign()` + VS Code Colab extension disconnect guardrails and offline verification via `colab-labs/tools/test_colab_labs.py` (`34` tests).

---

## Progress Persistence, Code Splitting & Offline Guarantee

- Progress persists locally under `localStorage` key `beelzebub.sandbox.progress.v1` with `v1 -> v2` migration in `src/state/progressStore.ts`, full JSON Export/Import (preserving diagnostic, interview history, role fast-track, and `cloudLabAudits`), and guarded two-step reset.
- Vite production builds are cleanly code-split via `src/curriculum/actIndex.ts` + `vite.config.ts` `manualChunks` (`88` modules -> `126.08 kB` entry chunk, `121.53 kB` `app-core` incl. `useTablistKeyboardNav.ts`, `ColabGpuTip.tsx`, and `colabLabsIndex.ts`, `128.05 kB` `ChapterReader`, `150.86 kB` `sandbox-labs-cloud` incl. `privacyEngine.ts`; individual `act-0`..`act-7` chunks load lazily on demand and `ChapterReader` has zero static imports of `sandbox-labs-cloud` or `sandbox-labs-mlops`).
- **Tier-1 100% Offline Guarantee:** No external `<link>`/`<script>` tags, Google Fonts, `@import url(...)`, telemetry, or remote `fetch()` calls exist anywhere in `src/`, `index.html`, or `capstones/tools/`. All SQLite WASM assets load locally from `public/sql-wasm.wasm` (`688,280 B`) via Vite `BASE_URL`.
