# Offline Engineering Kata Crucible (`exercises/`)

These standalone exercise packs run **100% offline** in WSL/Linux (zero network calls, zero external telemetry, zero live cloud credentials required). Every active-recall pack ships with matching `starter/` (`NotImplementedError` / `TODO` / `todo!()` / `???`) and reference solutions so you can drill implementation in non-destructive `.practice/` sandboxes via `exercises/kata.py`.

## Quick Commands

Use `exercises/kata.py` directly (zero `make` dependency required) or `make` inside `exercises/`:

```bash
exercises/python/.venv/bin/python exercises/kata.py doctor
exercises/python/.venv/bin/python exercises/kata.py reset all
exercises/python/.venv/bin/python exercises/kata.py test python
exercises/python/.venv/bin/python exercises/kata.py test all --target practice --python-only
exercises/python/.venv/bin/python exercises/kata.py test all --target solutions --python-only
exercises/python/.venv/bin/python exercises/kata.py timed-dsa --minutes 25
```

Note: `kata.py test` and `Makefile` default to `--target practice` so learner runs never silently grade reference solutions. Pass `--target solutions` explicitly only to verify bundled references, and `--report <path>` to emit a privacy-safe JSON execution report.

Or run `pytest` directly from the repository root using the pinned offline virtualenv (`Python 3.12 + pydantic + duckdb + polars + pytest`):

```bash
exercises/python/.venv/bin/pytest -q exercises/python exercises/sql-de exercises/dsa exercises/genai exercises/data-platform exercises/iac exercises/privacy
```

Optional compiled toolchains for WSL2 Ubuntu (`go`, `rustup`/`cargo`, `temurin-17` + `sbt`, `opentofu`, `make`) can be checked or installed via [`scripts/bootstrap_wsl_toolchains.sh`](../scripts/bootstrap_wsl_toolchains.sh) or opened pre-configured in [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json).

---

## 1. Python Production Engineering (`exercises/python/`)

Pinned environment: Python 3.12 + Pydantic v2 + DuckDB + Polars + pytest (`exercises/python/.venv/`).

- Core drills (`challenges.py` + `test_challenges.py`) and 12 active-recall katas (`starter/katas.py`, `solutions/katas.py`, `test_solutions.py`):
  1. `BoundedMicroBatchDeduper` (`OrderedDict` O(`max_seen`) LRU)
  2. `FinancialEvent` + `parse_financial_event` (strict Pydantic v2 `Decimal`, float rejection)
  3. `retry_with_deadline` (injectable `jitter_fn`, `retryable_exceptions` filter, pre-call deadline guard)
  4. `stream_jsonl_with_quarantine` (line-by-line JSONL ingestion + quarantine envelope)
  5. `OrderService` + `OrderRepositoryPort` (`typing.Protocol` Hexagonal Ports/Adapters DI)
  6. `TokenBucketLimiter` (deterministic clock-injected rate limiter)
  7. `CircuitBreaker` (`closed` / `open` / `half_open` resilience state machine)
  8. `VersionGuardedUpsertStore` (rejects `incoming.version <= stored.version`)
  9. `scrub_pii` (redacts emails, Malaysian MyKad with/without hyphens, phones, Luhn-valid PANs)
  10. `WatermarkWindowTracker` (`watermark = max_ts - max_ooo` + `late_side_output`)
  11. `ConsistentHashRing` (virtual-node BLAKE2b shard routing)
  12. `compute_psi` (Population Stability Index drift with epsilon smoothing)

Run offline:

```bash
exercises/python/.venv/bin/python exercises/kata.py test python --target solutions
```

---

## 2. SQL, Polars, DuckDB, dbt & PySpark Crucible (`exercises/sql-de/`)

- **25 SQLite 3.53.1 Production SQL Katas** (`seed_db.py`, `starter/queries.py`, `solutions/queries.py`, `test_sql_crucible.py`): Top-N `DENSE_RANK()`, CDC deduplication, 7-day rolling revenue, MoM growth with safe zero-division, gaps-and-islands streaks, retention cohorts, 30m user sessionization, conversion funnel, Pareto revenue share, first/last-touch attribution, SCD Type 2 current-state audit & overlap detector, Point-in-Time AS-OF feature join with 24h TTL preserving cold-start users, recursive org GMV rollup, integer-cent net-settlement reconciliation, orphan payments, 2-sigma anomaly orders, peak concurrent sessions, `FILTER` pivot, recursive calendar spine gap-fill, sargable composite index lookup verified with `EXPLAIN QUERY PLAN`, multi-change batch dedup, 90d cohort LTV, median/p95 latency, and version-guarded `ON CONFLICT DO UPDATE`.
- **Real Polars + DuckDB Pack (`exercises/sql-de/polars_duckdb/`)**: `starter/katas.py`, `solutions/katas.py`, `test_polars_duckdb.py` (`kata.py test polars-duckdb`) covering `pl.scan_parquet` predicate/projection pushdown verified via `.explain()`, `collect(engine="streaming")` parity, safe `Datetime("us")` vs year-2262 `ns` overflow, and DuckDB Hive-partitioned Parquet pruning + `ASOF LEFT JOIN` with 24h `CASE WHEN` TTL.
- **Offline DuckDB Jinja-Template dbt Simulator (`exercises/sql-de/dbt_mini_project/`)**: `dbt_project.yml`, `seeds/`, reference models (`stg_orders.sql`, incremental version-guarded `fct_orders.sql`, `dim_merchant_snapshot.sql`, `assert_single_current_scd2.sql`), matching `starter/` templates (`kata.py reset dbt-duckdb` / `kata.py test dbt-duckdb --target practice`), and `test_dbt_runner.py` compiling a deterministic dbt Jinja subset into DuckDB SQL without invoking `dbt-core` CLI.
- **In-Process Python PySpark API Mock Harness (`exercises/sql-de/starter/pyspark_katas.py`, `pyspark_katas.py`, `test_pyspark_mock.py`)**: Exercises broadcast join hinting, AQE + deterministic salted skew join, `Window.partitionBy` CDC deduplication, and Catalyst plan inspection against a Python mock harness (not a JVM Spark execution engine).

Run offline:

```bash
exercises/python/.venv/bin/python exercises/kata.py test sql-de --target solutions
exercises/python/.venv/bin/python exercises/kata.py test polars-duckdb --target solutions
```

---

## 3. Data Structures & Algorithms (`exercises/dsa/`)

20 Data-Engineering & Systems interview katas (`starter/problems.py`, `solutions/problems.py`, `test_dsa.py`):
`top_k_frequent_keys`, `merge_session_intervals`, `dag_topological_sort`, `BoundedTTLCache`, `ConsistentHashRing`, `SlidingWindowRateLimiter`, `k_way_merge_sorted_runs`, `SimpleBloomFilter`, `PrefixRouteTrie`, `RunningMedian`, `WeightedRouter`, `reservoir_sample`, `MiniBM25Index`, `reciprocal_rank_fusion`, `levenshtein_distance`, `entity_resolution_clusters`, `schedule_max_profit_jobs`, `CircularRingBuffer`, `asof_binary_search`, and `detect_deadlock_wait_graph`.

Run offline (or start a 25-minute timed drill):

```bash
exercises/python/.venv/bin/python exercises/kata.py test dsa --target solutions
exercises/python/.venv/bin/python exercises/kata.py timed-dsa --minutes 25
```

---

## 4. GenAI Engineering, Hybrid RAG, Guardrails & Evals (`exercises/genai/`)

12 offline katas (`starter/katas.py`, `solutions/katas.py`, `test_genai.py`) covering Act 6 (`ch-6-1` through `ch-6-6`):
1. `calc_kv_cache_and_vram_budget` (exact GQA KV formula for Llama-3 8B vs Qwen2.5 7B, FP16 vs FP8, 8 GB RTX 4070 vs 24 GB L4 concurrency)
2. `estimate_ttft_tpot_and_fertility` (Manglish/code-switched subword fertility vs English prose)
3. `symmetric_int8_quantize_dequantize` (group-wise symmetric scale + MSE)
4. `compute_qlora_memory_and_param_budget` (`2 * r * d * modules * L` trainable params + NF4/BF16/paged-8bit/checkpointing VRAM)
5. `truncate_and_renorm_mrl` + `HybridRrfRetriever` (MRL L2 unit-norm preservation + weighted Dense/BM25 RRF fusion)
6. `estimate_hnsw_memory_and_acl_filter` (pgvector `vector` `<=2k` vs `halfvec` `<=4k` RAM + pre-filter vs post-filter tenant ACL starvation)
7. `StructuredRetryExecutor` (strict Pydantic v2 validation + bounded error-feedback retries + fail-closed)
8. `McpToolPolicyFirewall` (allowlist, server-side tenant scope, numeric caps, human confirmation, idempotency replay)
9. `compute_retrieval_metrics` + `aggregate_retrieval_metrics` (`Recall@k`, `MRR`, `NDCG@k` excluding unanswerable empty `gold_ids`)
10. `debiased_pairwise_judge` + `evaluate_ci_gate` (order-swapped `TIE_POSITION_INCONSISTENT` + per-slice regression gates)
11. `structure_aware_markdown_chunker` (heading-aware chunking keeping tables and fenced code blocks atomic)
12. `CheckpointableAgentRunner` + `owasp_llm_input_output_guard` (crash-safe idempotent step resume + OWASP LLM01/LLM02/LLM06 guards)

Run offline:

```bash
exercises/python/.venv/bin/python exercises/kata.py test genai --target solutions
```

---

## 5. Data Platform, Storage Internals, Orchestration & Experimentation (`exercises/data-platform/`)

9 offline katas (`starter/katas.py`, `solutions/katas.py`, `test_data_platform.py`) covering `ch-0-6`, `ch-1-1`, `ch-1-4`, `ch-1-5`, `ch-1-6`, and `ch-4-6`:
1. `MiniColumnarRowGroupStore` (zone-map min/max row-group pruning + column projection)
2. `MiniLsmTree` (MemTable + WAL recovery + sorted SSTables + tombstone deletion + compaction)
3. `IdempotentBackfillScheduler` (explicit `logical_date` atomic partition swap + concurrency cap)
4. `DeferrableVsPokeSensorSimulator` (`poke` worker deadlock vs `reschedule` / `deferrable` slots)
5. `MiniIcebergCatalog` (immutable snapshots, CAS pointer swap, time-travel reads, small-file compaction)
6. `BigQueryCostGuardrailLinter` (rejects `SELECT *`, missing `require_partition_filter`, non-sargable filters, enforces `maximum_bytes_billed`)
7. `StorageArchitectureAdvisor` + `OutboxCdcRelay` / `IdempotentOutboxConsumer`
8. `JwtAuthAndIdempotencyMiddleware` + `sign_jwt_hs256` (stdlib HMAC-SHA256 `alg` allowlist, claims/clock-skew checks, `Idempotency-Key` replay/409 conflict)
9. `OnlineAbExperimentAnalyzer` (chi-square SRM detector `p < 0.001`, MDE sample size, CUPED variance reduction)

Run offline:

```bash
exercises/python/.venv/bin/python exercises/kata.py test data-platform --target solutions
```

---

## 6. Go Concurrency & HTTP Service (`exercises/go/`)

Zero external modules (`go 1.23`):
- `pool.go`, `starter/pool.go`, `solutions/pool.go`: Bounded `workers * 2` channel backpressure, explicit producer goroutine joining, context cancellation without goroutine leaks, generic `FanIn[T]`.
- `http_server.go`, `starter/http_server.go`, `solutions/http_server.go`: Hardened `http.Server` (`ReadHeaderTimeout`, timeouts, `slog` middleware) + `ServeWithGracefulShutdown` with `%w` wrapping.
- `pool_test.go`: Table-driven tests, HTTP shutdown test, and `BenchmarkRunWorkerPool`.

Run offline (requires local `go` toolchain):

```bash
cd exercises/go && go test -race -v -bench=. ./...
```

---

## 7. Rust Ownership, Scoped Threads & Async (`exercises/rust/`)

Zero external crates (pure `std`):
- `src/lib.rs`, `starter/lib.rs`, `solutions/lib.rs`: Borrowing/lifetimes, typed error parsing, zero-copy `&str` aggregation, and `std::thread::scope` zero-copy `parallel_chunk_reduce` / `parallel_square_sum` propagating panics & arithmetic overflow via `Result<i64, WorkerError>`.
- `src/traits_and_async.rs`, `starter/traits_and_async.rs`, `solutions/traits_and_async.rs`: Static `<S: EventSink>` vs dynamic `Box<dyn EventSink>` dispatch + minimal `std::future::Future` / `Waker` / `Box::pin` `block_on` executor.
- `tests/integration_tests.rs`: Integration tests validating zero-copy parsing, panic/overflow propagation, and async executor behavior.

Run offline (requires local `cargo`/`rustc`):

```bash
cd exercises/rust && cargo test
```

---

## 8. Scala Functional Transforms (`exercises/scala/`)

Scala 2.13.15 + ScalaTest 3.2.19:
- `src/main/scala/Exercises.scala`, `starter/Exercises.scala`, `solutions/Exercises.scala`: Chained `Either[ValidationError, ValidTxn]` `for`-comprehension (`validateTxn`), exhaustive sealed ADT pattern matching, `reduceByKeyWindowed`, and skew-mitigating two-stage `saltedWindowReduce`.
- `src/test/scala/ExercisesSpec.scala`: Unit tests covering short-circuit validation order and salted hot-key parity.

Run offline (requires local `sbt` with cached deps):

```bash
cd exercises/scala && sbt test
```

---

## 9. Infrastructure as Code & Policy Verifier (`exercises/iac/`)

Terraform / OpenTofu GCP Cloud Run + GitHub OIDC Workload Identity Federation blueprint + offline policy suite (`test_iac_offline.py`):
- `main.tf`, `variables.tf`, `outputs.tf`, `modules/cloud_run_wif/main.tf`: GCS remote state backend, scale-to-zero Cloud Run (`min_instance_count = 0`, `cpu_idle = true`), strict WIF `attribute_condition` (`assertion.repository` + `assertion.ref`), dedicated runtime/deployer SAs, least-privilege IAM, and zero static keys.
- `ci-deploy-template.yml`: Keyless GitHub Actions OIDC deploy template (`id-token: write`).
- `starter/main.tf`, `starter/ci-deploy-template.yml`: Active-recall starters copied into `.practice/` via `kata.py reset iac` (`kata.py test iac --target practice`).

Run offline policy checks:

```bash
exercises/python/.venv/bin/python exercises/kata.py test iac --target solutions
```

---

## 10. Data Privacy Laws & Privacy-by-Design (`exercises/privacy/`)

6 offline pure-stdlib katas (`starter/katas.py`, `solutions/katas.py`, `test_privacy_katas.py`) covering `ch-1-9` and `ch-7-7` (Indonesia UU PDP + PP 33/2026 + PP 71/2019 + OJK/BI, Malaysia PDPA Amendment 2024, Singapore PDPA, EU GDPR, EU AI Act, US CCPA/CPRA, US HIPAA):
1. `scrub_sea_pii` (ISO/IEC 7812 IIN + Luhn PAN before 16-digit Indonesian NIK with official 38 BPS provinces + female `+40` calendar validation, NPWP, Malaysian MyKad with `08`/`01`/`60` phone & PB guards, email, and SEA phones)
2. `CryptoShredVault` (+ `SubjectKeyShreddedError` per-subject DEK envelope encryption, length-prefixed AAD framing, ACL-before-shred checks, and immutable-ciphertext cryptographic erasure)
3. `evaluate_cross_border_transfer` (Indonesia PP 71/2019 `asia-southeast2` PSE mandate, OJK/BI fintech safeguards, MY PDPA 2024 biometric explicit consent + TIA, EU GDPR `europe-*` EEA residency + Schrems II, SG PDPA, US CCPA/CPRA, and healthcare HIPAA BAA overlay)
4. `triage_breach_deadlines` (72h vs 1440h multi-jurisdiction breach clocks, direct processor liability, safe-harbor vs Indonesia PP 33/2026 precautionary brief scoping)
5. `plan_dsar_erasure` (deterministic 5-store DSAR orchestration: RAG ACL revoke, OLTP delete/pseudonymize, Kafka tombstones, Iceberg & backup KMS crypto-shredding)
6. `validate_dpia_and_consent` (Purpose Limitation + mandatory DPIA & EU AI Act Annex III high-risk triggers)

Run offline:

```bash
exercises/python/.venv/bin/python exercises/kata.py test privacy --target solutions
```
