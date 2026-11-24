# INC-02 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Read `artifacts/explain_analyze.txt` carefully: check the `QUERY PLAN` / `Seq Scan` output on `orders` and the audit query results on `dim_merchant_scd2`.
2. Inspect `artifacts/metrics.csv` around `23:36:00Z` and `23:40:00Z` to correlate `rows_scanned` (`5,000,000`) and `index_hit_ratio` (`0.04`) with `duplicate_current_merchants`.
3. Look at `work/scd2_loader.py` across all three functions: `init_schema`, `get_merchant_day_sql_and_params`, and `apply_scd2_batch`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Query Plan / Indexing:**
   - `init_schema` does not create a composite index on `orders(merchant_id, created_at)`.
   - Even with an index, `WHERE merchant_id = ? AND substr(created_at, 1, 10) = ?` applies a function (`substr`) to the indexed column, making the predicate non-sargable and forcing a full-table `SCAN orders`.
2. **SCD Type 2 Batch Logic:**
   - `apply_scd2_batch` closes existing `is_current = 1` rows only once before the insert loop, does not wrap work in an atomic transaction (`BEGIN IMMEDIATE`), does not deduplicate or sort out-of-order/same-timestamp changes per merchant, and inserts every row in the batch as `is_current = 1` with `effective_to = NULL`.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`init_schema(conn)`:**
   - Add `CREATE INDEX IF NOT EXISTS idx_orders_merchant_created ON orders (merchant_id, created_at);`
   - Add `CREATE INDEX IF NOT EXISTS idx_dim_merchant_current ON dim_merchant_scd2 (merchant_id, is_current, effective_from);`
2. **`get_merchant_day_sql_and_params(merchant_id, day)`:**
   - Rewrite predicate as a sargable half-open UTC timestamp range:
     `WHERE merchant_id = ? AND created_at >= ? AND created_at < ? ORDER BY created_at`
     with `[day + "T00:00:00Z", (day + 1d) + "T00:00:00Z")` so `EXPLAIN QUERY PLAN` reports `SEARCH orders USING INDEX`.
3. **`apply_scd2_batch(conn, changes)`:**
   - Guard with explicit atomic transaction (`BEGIN IMMEDIATE ... COMMIT` / `ROLLBACK` on error, or `SAVEPOINT` if already in a transaction).
   - Stage changes, deduplicate identical `(merchant_id, effective_from)` pairs (last write wins), sort chronologically per merchant via `ROW_NUMBER()`, ignore stale/duplicate replays (`effective_from <= cur_effective_from` or unchanged tier), and chain `effective_to = next_effective_from` + `is_current = 0` before inserting the next row as `is_current = 1`.
4. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-02-sql-seqscan-scd2/verify.py --target work
   ```

</details>
