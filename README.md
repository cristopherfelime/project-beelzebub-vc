# Beelzebub — Offline Systems & AI Engineering Sandbox

**Beelzebub** (`beelzebub-sandbox`) is a **100% offline** interactive engineering sandbox, Chaos drill arena, and spaced-repetition callback trainer covering distributed data pipelines, MLOps/GenAI systems, Rust/Go concurrency, Scala/Spark/JVM internals, and polyglot code kata exercises.

Zero external CDNs, zero Google Fonts, zero telemetry, zero remote API calls—everything executes locally in your browser (with deterministic TypeScript engines) or via local toolchains in `exercises/`.

---

## Quickstart

```bash
npm install
npm run dev
```

Verify the full TypeScript + Vitest + Vite pipeline locally:

```bash
npm run typecheck
npm test
npm run build
```

---

## The 6 Interactive Tracks (Shortcuts `1`–`6`)

| Shortcut | Track ID | Lab | What You Explore & Simulate |
| --- | --- | --- | --- |
| `1` | `de` | **Data Engineering Lab** | Kafka/Redpanda partition lag, poison-pill `DataError` vs transient `OperationalError` & DLQ routing; 4-hop Docker DNS & `load_dotenv(override=...)` boundary trace; Airflow `SqlSensor` `poke` vs `reschedule`; Flink event-time watermarks & side outputs; Iceberg snapshot time-travel, DuckDB/Polars vs Spark crossover, and Hadoop → Poseidon mapping. |
| `2` | `mlops` | **MLOps & GenAI Lab** | 1B–70B VRAM & quantization budgeter (`FP16`, `BF16`, `INT8`, `Q4_K_M`, `QLoRA-4bit`) against RTX 4070 (8 GB), 32 GB System RAM, and Vertex AI L4 (24 GB); Hybrid RAG (`Dense + BM25 + RRF`) over Malaysian fintech tickets; `pgvector` `vector` (2,000-dim) vs `halfvec` (4,000-dim) & MRL L2 normalization; Manglish tokenizer fertility, imbalanced multi-label threshold / Macro-F1 / PR-AUC, and Feast Point-in-Time leakage detection. |
| `3` | `rust-go` | **Rust & Go Systems Lab** | Ownership, borrowing, lifetimes, async channels, worker pools, cancellation, and concurrency hazards simulated in deterministic state machines. |
| `4` | `scala-spark` | **Scala, Spark & JVM Lab** | Catalyst/Tungsten execution plans, skew & shuffle partitioning, AQE diagnostics, and JVM GC/memory pressure trade-offs. |
| `5` | `chaos` | **Chaos Drills** | Incident response triage drills across DE, MLOps, GenAI, Rust, Go, Scala, and JVM artifacts with root-cause and prevention rule verification. |
| `6` | `refresh` | **Refresh Callback** | SM-2 spaced-repetition flashcards (`again`, `hard`, `good`, `easy`) with automatic due-queue tracking in the sidebar badge. |

---

## Progress Persistence, SM-2 & Backup

- Progress is stored locally under `localStorage` key `beelzebub.sandbox.progress.v1` (safe in headless/Node environments where `window`/`localStorage` is absent).
- Click **Progress & Backup** in the top header to:
  - **Export JSON** (copy to clipboard or download an offline `.json` snapshot)
  - **Import JSON** (strictly validated against `ProgressSnapshot` v1 schema)
  - **Reset Progress** (guarded two-step confirmation)

---

## Offline Polyglot Exercises (`exercises/`)

Alongside the browser sandbox, the `exercises/` directory contains local coding labs you can compile and run offline with native toolchains:

- `exercises/python/` — Python data & MLOps exercises (`.venv/` & `.pytest_cache/` ignored by Git)
- `exercises/rust/` — Cargo / Rust systems katas (`target/` ignored)
- `exercises/go/` — Go concurrency & pipeline katas
- `exercises/scala/` — Scala / Spark / sbt exercises (`target/` ignored)

---

## Architecture Layout

```text
src/
├── types/sandbox.ts          # Shared TrackId, ChaosDrill, Flashcard & ProgressSnapshot contracts
├── state/progressStore.ts    # Pure SM-2 scheduler, due filtering, mastery metrics & JSON I/O
├── styles/theme.css          # 100% offline industrial slate/ember design system
├── engines/
│   ├── deSimulator.ts        # Deterministic DE simulators (Kafka, DNS, Airflow, Flink, Iceberg)
│   ├── mlopsEngine.ts        # Deterministic MLOps/GenAI calculators (VRAM, RAG, MRL, Eval, PIT)
│   ├── systemsEngine.ts      # Rust & Go systems simulation engine
│   └── sparkEngine.ts        # Scala, Spark & JVM simulation engine
├── labs/
│   ├── DataEngineeringLab.tsx
│   ├── MlOpsGenAiLab.tsx
│   ├── RustGoLab.tsx
│   ├── ScalaSparkLab.tsx
│   ├── ChaosDrillsLab.tsx
│   └── RefreshCallbackLab.tsx
├── data/
│   ├── chaosDrills.ts
│   └── flashcards.ts
├── __tests__/                # Vitest unit suites (Node environment)
├── App.tsx                   # 6-track shell, shortcuts 1-6, mastery bars, JSON progress modal
└── main.tsx
```

---

## 100% Offline Guarantee

- No `<link>` or `<script>` pointing to external hosts in `index.html`.
- No `@import url(...)` or remote font/image references in `src/styles/theme.css`.
- No `fetch()` calls to third-party APIs anywhere in `src/`.
