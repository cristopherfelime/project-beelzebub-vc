# Capstone 03 Spec: Systems Concurrency & Memory-Safe Data Processor

- **Capstone ID:** `cap-03`
- **Act:** Act 3 — Go & Rust Systems Engineering for Data & AI Infrastructure
- **Mode:** `solo` (Solo AI-Graded)
- **Difficulty:** Advanced (`4-6 hours`)
- **Audit Command:** `python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-03 --json --require-tag --min-conventional-rate 0.85 --max-direct-main 0 > GIT_AUDIT.json`

---

## 1. Mission Overview

Choose **Track A (Go)** or **Track B (Rust)** to implement a deterministic, backpressure-safe, offline data processing engine that eliminates the Python GIL and unbounded memory/goroutine pitfalls studied in Act 3.

### Track A: Concurrent Go Bounded Worker Pool (`go test -race -v ./...`)
Build a bounded fan-out / fan-in streaming ingestion CLI & library (`cmd/ingest` + `internal/pool`) that:
- Accepts an explicit `context.Context` with timeout/cancellation (`context.WithTimeout` / signal cancellation);
- Processes NDJSON/CSV event batches using a **fixed-size worker pool** (`N` workers reading from a bounded `jobs` channel + `errgroup.WithContext` or `sync.WaitGroup`);
- Guarantees **zero goroutine leaks** on cancellation (`select { case out <- res: case <-ctx.Done(): return ctx.Err() }`), **only producers close channels**, and **zero deadlocks** on early failure;
- Uses structural interfaces (`type Sink interface { Write(context.Context, Record) error }`), wraps domain errors with `%w`, and handles inspection via `errors.Is` / `errors.As`;
- Supports graceful shutdown (`srv.Shutdown(ctx)` or clean worker draining) and passes **`go test -race -v ./...`** with zero data races.

### Track B: Zero-Copy Rust Partitioned Log / Parquet Processor (`cargo test`)
Build a memory-safe partitioned log/record processor crate (`src/lib.rs` + `src/main.rs`) that:
- Parses structured event records using **zero-copy borrowed slices** (`&str`, `&[u8]`, or `Cow<'a, str>` / Arrow record batches) where possible rather than cloning every field unconditionally;
- Models domain/parse/IO errors explicitly using `Result<T, ProcessError>` (`thiserror` or clean `Display` + `Error` impls + `?` propagation) — **ZERO `.unwrap()` or `.expect()` on untrusted input paths**;
- Supports bounded concurrent batch processing using Rayon or Tokio (`tokio::sync::mpsc` actor / tightly scoped `{ ... }` locks — **NEVER hold `std::sync::MutexGuard` across `.await`**);
- Optional bonus: expose a `PyO3` module releasing the GIL via `py.allow_threads(...)` or zero-copy Arrow buffer pass-through;
- Passes **`cargo test`** and **`cargo clippy --all-targets`** (if clippy is installed) cleanly with zero warnings on core modules.

---

## 2. Shared Engineering Deliverables (Both Tracks)

1. **`BENCHMARK_AND_DESIGN.md`**:
   - Explain why Go or Rust was chosen for this workload compared to single-process CPython (GIL contention, `PyObject` overhead vs contiguous buffers, GC pauses vs RAII `Drop` or Go concurrent GC).
   - Document backpressure sizing, cancellation/shutdown behavior, and a local offline benchmark table (throughput rows/sec and peak RSS memory across 10k / 100k synthetic records).
2. **Automated Test Suite**:
   - **Go:** Table-driven unit + concurrency tests verifying worker pool correctness, early context cancellation without goroutine leaks (`runtime.NumGoroutine()` check), wrapped sentinel error detection (`errors.Is`), and clean pass under `go test -race -v ./...`.
   - **Rust:** Unit + integration tests verifying zero-copy parsing, malformed record error propagation (no panics), concurrent shard aggregation without data races or async lock stalls, and clean pass under `cargo test`.
3. **Git Workflow Requirements**:
   - Initialize your repo with `main` as default branch (`git init -b main`), create an initial seed commit, then implement **all** features and tests on feature branches (`feat/...`, `test/...`, `docs/...`), merging via `--no-ff` onto `main` (`max_direct_main: 0` after the seed commit!).
   - Use Conventional Commits (`>= 85%`), keep `.gitignore` clean (no `target/`, no binaries, no `.env`), and create an annotated release tag (`git tag -a v0.1.0 -m "cap-03 release"`).

---

## 3. Audit & Grading Submission

1. Initialize and build in `~/beelzebub-capstones/cap-03` (or your private GitHub clone):
   ```bash
   mkdir -p ~/beelzebub-capstones/cap-03 && cd ~/beelzebub-capstones/cap-03 && git init -b main
   ```
2. On final `main` at tag `v0.1.0`, capture full test output (you can generate deterministic 50k benchmark payloads via `python3 capstones/datasets/cap-03/generate_events.py --rows 50000 --format ndjson --out data/events.ndjson`):
   - Track A: `go test -race -v ./...`
   - Track B: `cargo test`
3. Run the offline Git hygiene auditor and Capstone verifier:
   ```bash
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-03 --json --require-tag --min-conventional-rate 0.85 --max-direct-main 0 > GIT_AUDIT.json
   python3 capstones/tools/verify_capstone.py --capstone cap-03 --repo ~/beelzebub-capstones/cap-03 --json --out VERIFY_REPORT.json
   ```
4. Pass `GIT_AUDIT.json`, `VERIFY_REPORT.json`, test logs, `BENCHMARK_AND_DESIGN.md`, and [GRADER_PROMPT.md](./GRADER_PROMPT.md) to your AI Grader to produce `GRADE_REPORT.json`.
5. Import `GRADE_REPORT.json` inside **Beelzebub -> Capstone Hub**.
