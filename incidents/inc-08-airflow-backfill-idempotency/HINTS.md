# INC-08 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Examine `artifacts/task_instances.csv`: look at `logical_date` vs `partition_written`, `rows_in_partition` across `try_number=1` and `try_number=2`, and `sensor_mode` for the 4 waiting tasks.
2. Scan `artifacts/app.log` for partition-date mismatches, retry duplicate warnings, and `pool=default_pool slots=4/4` saturation messages.
3. Inspect `extract_and_load_partition` and `get_dag_definition` in `work/dag_runner.py`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Wall-Clock Date Drift:** `extract_and_load_partition` uses `datetime.now(timezone.utc).date().isoformat()` instead of the DAG run's `logical_date`, routing historical backfills into today's partition.
2. **Non-Idempotent Partial Append:** The loader executes plain `INSERT INTO daily_merchant_revenue` and calls `conn.commit()` *before* downstream steps can fail, so retries or crash recoveries leave partial/duplicate rows instead of atomically replacing the target partition.
3. **Sensor Pool Deadlock:** All 4 sensor tasks (`wait_orders_p0`..`p3`) use `mode="poke"`, holding all 4 worker slots continuously while waiting on `stage_upstream_partitions` which also needs a slot in the same 4-slot pool.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`extract_and_load_partition(conn, logical_date, fail_after_write=False)`:**
   - Parse/normalize `partition_date = logical_date[:10]` directly from `logical_date` (never `datetime.now()`).
   - Wrap the partition overwrite inside a single transaction (`BEGIN IMMEDIATE ... COMMIT`, rolling back on any exception):
     `DELETE FROM daily_merchant_revenue WHERE partition_date = ?` followed by `INSERT INTO daily_merchant_revenue ...` for `event_date = partition_date`.
   - Raise `RuntimeError` for `fail_after_write=True` *before* `COMMIT` so `ROLLBACK` preserves atomicity with zero partial rows.
2. **`get_dag_definition()`:**
   - Change the 4 sensor tasks from `mode="poke"` to `mode="reschedule"` (or `"deferrable"`) so waiting sensors release worker pool slots between checks, allowing `stage_upstream_partitions` and `build_revenue_mart` to complete.
3. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-08-airflow-backfill-idempotency/verify.py --target work
   ```

</details>
