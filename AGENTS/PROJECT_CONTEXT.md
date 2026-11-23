# `project-beelzebub-vc` — Project Context & Architecture Reference

## 1. Purpose & Career Alignment

**Beelzebub** (`beelzebub-sandbox`) is Jeremie's **100% offline** interactive engineering sandbox, runtime chaos-drill arena, spaced-repetition `[Refresh Callback]` deck, and polyglot exercise workspace. It is designed specifically to reinforce his **Data Engineering**, **MLOps**, **AI/GenAI Engineering**, **Rust**, **Go**, and **Scala / Apache Spark** mastery for *Apollo*, *Artemis*, *Poseidon*, and *Hephaestus* without depending on cloud subscriptions or internet access.

---

## 2. System Architecture & Module Map

### 2.1 Browser Application (`src/`)
- **Entry & Shell:** `index.html`, `src/main.tsx`, `src/App.tsx` (6-track sidebar navigation, keyboard shortcuts `1`–`6`, mastery progress header, JSON export/import/two-step reset modal).
- **Shared Contracts & State:**
  - `src/types/sandbox.ts`: strict cross-module interfaces (`TrackId`, `LabMeta`, `ChaosDrill`, `Flashcard`, `ReviewRating`, `CardReviewState`, `SolvedDrillRecord`, `ProgressSnapshot`).
  - `src/state/progressStore.ts`: SM-2 scheduler (`scheduleReview`), `getDueCards`, `computeMasteryStats`, Node-safe `loadProgress`/`saveProgress` (`localStorage` key `beelzebub.sandbox.progress.v1`), and validated JSON backup helpers.
  - `src/styles/theme.css`: 100% offline dark slate/ember theme with semantic tokens (`--bg-canvas`, `--accent`, etc.) and utility classes.
- **Pure Simulation Engines (`src/engines/`, ZERO React imports, Node-testable):**
  - `src/engines/deSimulator.ts`: Kafka/Redpanda offsets + `rewind_batch` livelock vs DLQ routing (`C3`), 4-Hop boundary trace & Docker DNS (`P1` / `C1`), Airflow `SqlSensor` (`poke` vs `reschedule`), Flink watermarks & late data, Iceberg time-travel snapshots, DuckDB/Polars vs Spark crossover calculator.
  - `src/engines/mlopsEngine.ts`: 1B–70B quantization & KV-cache VRAM calculator (RTX 4070 8 GB, 32 GB RAM, Vertex AI L4 24 GB), Hybrid RAG (`Dense + BM25 + RRF`), MRL truncation + L2 normalization, `pgvector` (`vector` 2,000-dim vs `halfvec` 4,000-dim) vs Qdrant, Manglish subword fertility (`P4`), imbalanced multi-label Precision/Recall/Macro-F1/PR-AUC explorer, Feast Point-in-Time leakage detector.
  - `src/engines/systemsEngine.ts`: Rust ownership/borrow-checker step simulator (`RUST_PRESETS`), Go goroutine/channel/context deadlock & throughput simulator, Python ↔ Rust ↔ Go idiom table.
  - `src/engines/sparkEngine.ts`: Spark lazy DAG stage & shuffle planner (`groupByKey` vs `reduceByKey`, skew straggler multiplier), Scala `Option`/`Either`/`Try`/`sealed trait`/`Dataset[T]` explorer, CAP/PACELC, Raft/KRaft quorum `(N/2)+1`, WAL/Debezium CDC, LSM vs B-tree, delivery semantics.
- **Interactive React Labs (`src/labs/`):**
  - `DataEngineeringLab.tsx` (`de`)
  - `MlOpsGenAiLab.tsx` (`mlops`)
  - `RustGoLab.tsx` (`rust-go`)
  - `ScalaSparkLab.tsx` (`scala-spark`)
  - `ChaosDrillsLab.tsx` (`chaos`) backed by `src/data/chaosDrills.ts` (18 production failure drills)
  - `RefreshCallbackLab.tsx` (`refresh`) backed by `src/data/flashcards.ts` (63 flashcards, 9 per tag across 7 tags)
- **Automated Tests (`src/__tests__/`):**
  - `progressStore.test.ts`, `deSimulator.test.ts`, `mlopsEngine.test.ts`, `systemsAndSpark.test.ts` (explicit `vitest` imports, Node environment).

### 2.2 Offline Polyglot Exercise Packs (`exercises/`)
- `exercises/python/` (`uv` + Python 3.12 + Pydantic v2 + `pytest`): bounded micro-batch deduper, strict `Decimal` validation, async retry/backoff.
- `exercises/rust/` (zero external crates, `cargo test`): ownership, borrowing, `Result`/`Option`, channel concurrency katas.
- `exercises/go/` (zero external modules, `go test -race -v ./...`): bounded worker pool, `context.Context` cancellation, fan-in channel katas.
- `exercises/scala/` (Scala 2.13.15 + ScalaTest 3.2.19, `sbt test`): `sealed trait` + `Either` validation + pure functional `reduceByKey` windowed aggregation.

---

## 3. Non-Negotiable Invariants
1. **100% Offline:** Never introduce CDN scripts/fonts, remote API fetches, or external image URLs.
2. **Engine Purity:** Keep `src/engines/` and `src/state/` free of `react` and safe when `window`/`localStorage` are undefined.
3. **Contract Stability:** Keep `src/types/sandbox.ts` exports and `src/App.tsx` lab prop contracts intact.
4. **Git & Log Hygiene:** Never commit or push autonomously. Keep `AGENTS/AGENTS_LOGS/` gitignored; always update `AGENTS/STATE.md` when status changes.

---

## 4. Verification Commands
- Web sandbox: `npm run typecheck`, `npm test`, `npm run build`
- Python exercises: `uv --directory exercises/python run pytest -q`
- Rust/Go/Scala exercises (once toolchains installed per `project-asmodeus-vc/docs/TOOLCHAINS.md`): `cargo test`, `go test -race ./...`, `sbt test`
