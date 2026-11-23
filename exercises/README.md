# Offline Polyglot Exercise Packs (`exercises/`)

These four standalone exercise suites run **100% offline** in WSL/Linux (zero network calls once your language toolchains are installed). See your companion toolchain guide in `project-asmodeus-vc/docs/TOOLCHAINS.md` for local SDK installation and verification steps.

## How to Study With These Packs

Each language folder includes complete, passing reference implementations AND `# STUDY CHALLENGE` / `// STUDY CHALLENGE` markers showing which function bodies to clear when practicing active-recall implementation from scratch!

---

## 1. Python (`exercises/python/`)

Covers:
- Bounded LRU micro-batch deduplicator (`BoundedMicroBatchDeduper`)
- Strict Pydantic v2 `Decimal` monetary event validator (`FinancialEvent` + `parse_financial_event`)
- Async exponential backoff with wall-clock deadline (`retry_with_deadline`)

Run offline:

```bash
cd exercises/python
uv run pytest -q
```

---

## 2. Rust (`exercises/rust/`)

Zero external crates — uses pure `std` so `cargo test` executes completely offline!

Covers:
- Ownership & lifetimes (`longest_non_empty`, `append_tag`)
- Typed `Result` / `Option` parsing (`parse_ledger_line`, `ParseEventError`)
- Zero-copy `&str` slice aggregation (`aggregate_counts`)
- `std::thread` + `std::sync::mpsc` worker sum (`parallel_square_sum`)

Run offline:

```bash
cd exercises/rust
cargo test
```

---

## 3. Go (`exercises/go/`)

Zero external Go modules (`go 1.23`) — uses standard library only!

Covers:
- Bounded concurrent worker pool with deterministic result ordering (`RunWorkerPool`)
- Leak-free `select { case <-ctx.Done(): ... }` cancellation
- Generic `FanIn[T any]` multi-channel multiplexer

Run offline with the race detector enabled:

```bash
cd exercises/go
go test -race -v ./...
```

---

## 4. Scala (`exercises/scala/`)

Covers:
- Closed domain error ADTs (`sealed trait ValidationError` + `case class` / `case object`)
- Right-biased `Either[ValidationError, ValidTxn]` validation (`validateTxn`)
- Pure functional `reduceByKey`-style tumbling window aggregation (`reduceByKeyWindowed`)

Run offline (after caching ScalaTest dependencies once):

```bash
cd exercises/scala
sbt test
```
