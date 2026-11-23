# Beelzebub v2 — Offline Engineering Academy, Interactive Visual Sandbox & Capstone Studio

**Beelzebub** (`beelzebub-sandbox`) is a **100% offline** engineering academy, interactive visual simulator, Chaos incident arena, and AI-graded capstone studio covering **Data Engineering -> MLOps -> GenAI Engineering**, **System Analysis & Design**, **GCP + Vertex AI + Kubernetes (GKE)**, **DuckDB & Polars**, **Rust & Go Systems**, **Scala / Spark / JVM**, and **Git Solo + Team Mastery**.

Zero external CDNs, zero Google Fonts, zero telemetry, zero remote API calls—everything executes locally in your browser via deterministic TypeScript/SVG engines or via local toolchains in `exercises/` and `capstones/`.

---

## Quickstart

```bash
npm install
npm run dev
```

Verify the full TypeScript, Vitest, Vite build, and Python/Capstone test pipelines locally:

```bash
npm run typecheck
npm test
npm run build
exercises/python/.venv/bin/pytest -q exercises/python capstones/tools/test_capstone_tools.py
```

---

## Dual-Mode Workspace Architecture

1. **Academy Roadmap (Default View):**
   - **Duolingo-Inspired Unit Path (`Path View` / `Compact Grid`):** Dark-mode winding S-curve across **8 Units (Acts 0–7)**, **42 Chapters**, Unit Guidebooks, floating `START` / `RESUME` beacon, inline chapter popovers, and Capstone Trophy nodes.
   - **Distraction-Free Chapter Reader:** **Focus Mode** (`Hide/Show Sidebar`) plus a **4-Step Study Stepper** (`1. Story & Concepts`, `2. Visuals & Labs`, `3. Code & Internals`, `4. Quiz & Unlock`, with optional `Full Scroll` toggle).
   - **Semantic SVG Architecture Diagrams (`VisualDiagrams.tsx` + `ArchNodeGraphics.tsx`):** Every step-by-step animated architecture flow renders distinct 100%-offline vector silhouettes (3D database cylinders, in-memory cache chips, cloud object buckets, regional/edge domes, partitioned event stream drums, chamfered K8s/compute hexagons, security shields, neural AI accelerator chips, Git/DAG pipeline cards, and client frames) plus **9 interactive Formula Visualizers**.
   - **Capstone Hub (`capstones/`):** **8 Capstone missions** (`cap-00` through `cap-07`) with `SPEC.md`, `GRADING_RUBRIC.json`, `GRADER_PROMPT.md`, plus `TEAMMATE_PROMPT.md` & `GITHUB_MODE.md` for collaborative missions.

2. **Free Sandbox (7 Interactive Tracks, Keys `1`–`7`):**

| Key | Track ID | Lab | What You Explore & Simulate |
| --- | --- | --- | --- |
| `1` | `de` | **Data Engineering** | Kafka/Redpanda partition lag & DLQ routing; Docker DNS & `load_dotenv(override=...)`; Airflow `SqlSensor`; Flink watermarks & side outputs; Iceberg time-travel; DuckDB/Polars vs Spark crossover; Hadoop -> Poseidon mapping. |
| `2` | `mlops` | **MLOps & GenAI** | 1B–70B VRAM & quantization budgeter (`FP16`, `BF16`, `INT8`, `Q4_K_M`, `QLoRA-4bit`); Hybrid RAG (`Dense + BM25 + RRF`); `pgvector` vs `halfvec` & MRL normalization; Manglish tokenizer fertility; Macro-F1 / PR-AUC threshold tuning; Feast PIT leakage checks. |
| `3` | `rust-go` | **Rust & Go Systems** | Ownership, borrowing, lifetimes, async channels, bounded worker pools, context cancellation, and concurrency hazards. |
| `4` | `scala-spark` | **Scala, Spark & JVM** | Catalyst physical/logical plans, skew & shuffle partitioning, AQE diagnostics, and JVM GC/memory pressure. |
| `5` | `chaos` | **Chaos Drills** | **33** production incident triage drills across `de`, `mlops`, `genai`, `rust`, `go`, `scala`, `vm`, `git`, `gcp`, and `k8s` with root-cause & prevention verification. |
| `6` | `refresh` | **Refresh Callback** | **120** SM-2 spaced-repetition flashcards progressively unlocked as you pass chapter mastery quizzes (plus an `Unlock All` study override). |
| `7` | `git-cloud` | **Git, GCP & K8s** | Live interactive Git commit-graph DAG (`commit`, `branch`, `checkout`, `merge`, `rebase`, `cherry-pick`, `reset`, `revert`, `stash`, live `reflog`) plus an 11-service GCP + Vertex AI + GKE topology and `$300` Free-Trial credit estimator. |

---

## Capstones & Offline Local Team Simulator (`capstones/`)

Every Capstone validates real engineering deliverables plus Git hygiene using **Python 3.12 stdlib-only** scripts in `capstones/tools/` (see [capstones/README.md](capstones/README.md)):

- `python3 capstones/tools/setup_team_sim.py` — provisions an offline bare `origin.git` with an executable `hooks/pre-receive` guard rejecting direct pushes to `main` (unless `BEELZEBUB_SIM_ADMIN=1`), alongside separate `workspace-you/`, `workspace-teammate/`, and optional `workspace-reviewer/` clones + `PR_BOARD.md`.
- `python3 capstones/tools/git_audit.py` — inspects commits, branches, Conventional Commit rate, merge/rebase discipline, reverts, tags, and accidental secret patterns into deterministic JSON (`GIT_AUDIT.json`) for your AI Grader -> `GRADE_REPORT.json` -> UI import in **Capstone Hub**.

---

## Progress Persistence, Migration & Backup

- Progress persists locally under `localStorage` key `beelzebub.sandbox.progress.v1` with automatic `v1 -> v2` schema migration in `src/state/progressStore.ts`.
- Click **Progress JSON** in the top bar (or sidebar footer) to copy/download your `ProgressSnapshot` `.json` backup, import a snapshot, or perform a guarded two-step reset.

---

## Offline Polyglot Exercises (`exercises/`)

- `exercises/python/` — Python 3.12 + Pydantic v2 data & MLOps exercises (`pytest`)
- `exercises/rust/` — Cargo / Rust systems katas (`zero external crates`)
- `exercises/go/` — Go concurrency & pipeline katas (`zero external modules`)
- `exercises/scala/` — Scala 2.13 / Spark katas (`ScalaTest`)

---

## 100% Offline Guarantee

- No `<link>` or `<script>` pointing to external hosts in `index.html`.
- No `@import url(...)` or remote font/image assets in `src/styles/theme.css` or TSX components—all architectural icons, node silhouettes, diagrams, and formula charts are pure self-contained inline SVGs.
- No `fetch()` calls to third-party APIs anywhere in `src/` or `capstones/tools/`.
