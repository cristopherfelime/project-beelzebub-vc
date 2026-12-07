# Capstone 1 Specification (`cap-01`): Idempotent DuckDB + Polars Medallion SCD-2 Lakehouse

**Mode:** Solo AI-Graded (`solo`) | **Act:** Act 1 (Storage, Data Modeling, DuckDB/Polars, Airflow & BigQuery) | **Target Time:** 4-6 Hours

---

## 1. Mission Objective

Build a **100% offline local Medallion Lakehouse** powered by **DuckDB + Polars LazyFrames** (no heavy Spark cluster or paid cloud warehouse required). Your pipeline ingests multi-day raw event and merchant dimension feeds into immutable **Bronze** Parquet files, validates/cleanses/quarantines records into **Silver**, and materializes **Gold** Hive-partitioned Parquet marts (`dt=YYYY-MM-DD/`) plus a **Slowly Changing Dimension Type 2 (`dim_merchant_scd2`)** table with true replay idempotency.

---

## 2. Project Setup, Starter Datasets & Suggested Layout

```bash
mkdir cap-01-medallion-lakehouse && cd cap-01-medallion-lakehouse
git init -b main
uv init --python 3.12
uv add polars duckdb pydantic
uv add --dev pytest mypy
```

Starter dirty multi-day fixtures are bundled in `project-beelzebub-vc` under `capstones/datasets/cap-01/` (`day1_orders.jsonl`, `day2_orders.jsonl`, `merchants_day1.csv`, `merchants_day2_multichange.csv`, which includes multiple chronological updates for the same `merchant_id` inside one backfill batch).

Recommended layout:

```text
cap-01-medallion-lakehouse/
├── .gitignore              # Ignore data/, *.parquet, *.duckdb, .venv/, .env, __pycache__/
├── .env.example            # Non-secret config template only
├── src/lakehouse/
│   ├── bronze.py           # Raw CSV/JSONL -> immutable Bronze Parquet (dt=YYYY-MM-DD)
│   ├── silver.py           # Polars LazyFrame pushdown -> validated Silver + quarantine Parquet
│   ├── gold_scd2.py        # DuckDB / Polars SCD Type 2 builder + partitioned fact mart
│   ├── quality.py          # Data quality contract assertions (PK uniqueness, SCD2 invariants)
│   └── cli.py              # Idempotent CLI runner accepting --run-date YYYY-MM-DD
├── sql/
│   └── optional_bq_guardrailed.sql  # Optional BigQuery PARTITION BY + CLUSTER BY + dry-run guide
├── docs/
│   └── EXECUTION_PLANS.md  # Captured DuckDB EXPLAIN + Polars .explain() pruning proofs
└── tests/
    └── test_lakehouse.py   # Offline pytest verifying pushdown, SCD2 transitions & idempotency
```

---

## 3. Core Technical Requirements

### A. Lazy Pushdown & Columnar Storage (`bronze.py`, `silver.py`)
- Write **Bronze** as Parquet partitioned by ingestion date (`dt=YYYY-MM-DD/`), preserving raw source columns plus `_ingested_at` and `_source_file`.
- In **Silver**, use `polars.scan_parquet(...)` (NEVER eager `read_parquet()` or calling `.collect()` before `.filter()` and `.select()`!).
- Compute deterministic `event_id = uuid.uuid5(...)` from `(source, natural_key, event_ts)` and store money strictly in integer minor units (`amount_cents: Int64`) or `Decimal(18, 2)` -- zero `float64` rounding drift.
- Route corrupt/negative/null-key records to `data/quarantine/dt=YYYY-MM-DD/bad_rows.parquet` while valid rows flow cleanly into Silver.

### B. True SCD Type 2 & Replay Idempotency (`gold_scd2.py`)
- Maintain `dim_merchant_scd2` with columns:
  - `merchant_sk` (deterministic surrogate key from `(merchant_id, valid_from)`)
  - `merchant_id` (natural key)
  - `tier`, `settlement_country`, `fee_bps` (tracked attributes)
  - `row_hash` (SHA-256 / deterministic hash of tracked attributes)
  - `valid_from`, `valid_to` (`9999-12-31T23:59:59Z` for active rows)
  - `is_current` (`bool`)
  - `payload_version` (`int` or monotonic batch timestamp)
- **Idempotency Requirement**:
  - Re-running `--run-date 2026-11-20` with identical inputs MUST produce the exact same row count and `row_hash` state (zero duplicate SCD-2 versions!).
  - Re-running `--run-date 2026-11-20` with a **corrected Silver payload** (higher `payload_version` or changed `row_hash`) MUST update/supersede stale outputs rather than silently dropping corrections via blind `ON CONFLICT DO NOTHING`!
- Partition Gold analytical fact table (`fct_orders_daily`) in Hive layout `data/gold/fct_orders/dt=YYYY-MM-DD/part-0.parquet` via partition replacement (`insert_overwrite` / atomic swap).

### C. Data Quality Gate & Execution Plan Diagnostics (`quality.py`, `docs/EXECUTION_PLANS.md`)
- Assert after every run:
  1. Exactly ONE row per `merchant_id` has `is_current = true` in `dim_merchant_scd2`.
  2. Zero overlapping `[valid_from, valid_to)` intervals per `merchant_id`.
  3. Zero negative `amount_cents` or null primary keys in Gold.
- Capture and commit `docs/EXECUTION_PLANS.md` showing:
  - Polars `.explain()` output proving `SELECTION` and `PROJECT` pushdown on `scan_parquet`.
  - DuckDB `EXPLAIN` output proving Hive partition pruning / row-group skipping when filtering `WHERE dt = '2026-11-20'`.

### D. Optional Guardrailed GCP Extension (`sql/optional_bq_guardrailed.sql`)
*(100% optional for your $10/mo GDP recurring credit + GCP Always Free account; no live cloud calls required to pass `cap-01`!)*
- Provide BigQuery DDL + analytical query with:
  - `PARTITION BY dt` and `CLUSTER BY merchant_id, currency`
  - `OPTIONS (require_partition_filter = true)`
  - Explicit column projection (no `SELECT *`) and documentation of `bq query --dry_run` + `QueryJobConfig(maximum_bytes_billed=100 * 1024 * 1024)` so accidental scans never exceed pennies.

---

## 4. Git Workflow & Offline Audit Gate

1. Build each layer (`feat/bronze-ingest`, `feat/silver-lazy-validation`, `feat/gold-scd2-duckdb`, `docs/explain-plans`) on separate feature branches using Conventional Commits.
2. Merge feature branches onto `main` with `--no-ff` (zero direct feature commits on `main`).
3. Keep `data/`, `*.parquet`, `*.duckdb`, `.venv/`, `.env` out of Git via `.gitignore` (commit only tiny synthetic CSV/JSONL test fixtures under `tests/fixtures/` if < 50 KB).
4. Create an annotated tag: `git tag -a v0.1.0 -m "cap-01 medallion scd2 submission"`.
5. Run the Beelzebub Git auditor and Capstone verifier:
   ```bash
   python3 capstones/tools/git_audit.py /path/to/cap-01-medallion-lakehouse \
     --json --require-tag --max-direct-main 0 > GIT_AUDIT.json
   python3 capstones/tools/verify_capstone.py --capstone cap-01 \
     --repo /path/to/cap-01-medallion-lakehouse --json --out VERIFY_REPORT.json
   ```

---

## 5. Submission & Grading Flow

1. Verify `uv run pytest -v` passes offline and `GIT_AUDIT.json` reports `"audit_passed": true`.
2. Provide `GIT_AUDIT.json`, `pytest` output, `docs/EXECUTION_PLANS.md`, and [GRADER_PROMPT.md](./GRADER_PROMPT.md) to your AI Grader.
3. Import the resulting `GRADE_REPORT.json` into **Beelzebub UI -> Capstone Hub -> Import GRADE_REPORT.json**.
