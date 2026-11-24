# PagerDuty Alert: INC-08 (`Sev-1`)

```text
Incident ID   : PD-41139 / INC-08
Severity      : Sev-1 (Warehouse Backfill Corruption & DAG Deadlock)
Triggered At  : 2026-11-24T00:30:00Z
Service       : revenue-airflow-dag (daily_merchant_revenue_v2)
Monitor       : Backfill Partition Integrity & Worker Pool Saturation
```

## SLO Breach & Customer Impact

- **Data Integrity Breach:** Finance reconciliation detected empty historical revenue partitions (`2025-03-10`..`2025-03-12`) after a backfill run, while today's live partition accumulated inflated duplicate merchant rows (`2x`–`3x` revenue totals) following task retries.
- **Pipeline Availability Breach:** The `default_pool` (`4` worker slots) has been `100%` occupied for over `45 minutes` with zero tasks completing, starving upstream staging jobs and stalling downstream revenue mart builds indefinitely.

## Observed Symptoms

1. Triggering a historical backfill for `logical_date=2025-03-10` populates the wrong date partition instead of the target backfill date.
2. When a partition load fails mid-execution or retries, duplicate records accumulate in `daily_merchant_revenue` for the same merchant and partition.
3. Four waiting tasks consume all `4` worker slots in `default_pool`, preventing `stage_upstream_partitions` from ever acquiring a slot to make upstream data ready.

## Environment & Architecture

- **Service:** `revenue-airflow-dag` (`dag_runner.py`), an offline Airflow DAG & SQLite warehouse simulator managing partitioned loads (`raw_events` -> `daily_merchant_revenue`) and a 4-slot worker pool schedule (`get_dag_definition`).
- **Workspace Files (`work/`):**
  - `work/dag_runner.py` — Warehouse schema, `extract_and_load_partition`, `run_backfill_range`, and `get_dag_definition`.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Airflow scheduler, worker-pool slot usage, and partition ETL execution logs.
  - `artifacts/task_instances.csv` — Task instance state, pool slot usage, sensor mode, target partition, and row counts.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-08-airflow-backfill-idempotency

# 2. Inspect artifacts/ and patch incidents/inc-08-airflow-backfill-idempotency/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-08-airflow-backfill-idempotency --target work
```
