# Profile 03: Airflow -- Failed Partition Recovery and Idempotent Backfill

- **Profile ID:** `airflow` (Rollout Order: 3)
- **Lesson Links:** Chapter `1.4` (`ch-1-4`)
- **Compose Project:** `beelzebub-lab-airflow`
- **Pinned Image:** `apache/airflow:2.10.3-python3.12` (`pull_policy: never`)
- **Loopback Port:** `127.0.0.1:18080` (webserver `8080`)
- **Minimum Resources (Unmeasured Baseline):** `2 CPU`, `3072 MB RAM`, `4096 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (pure-Python partition runner with append vs overwrite semantics; see `incidents/inc-08-airflow-backfill-idempotency` and `exercises/data-platform`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-airflow (isolated network: lab)
              |
              +--> apache/airflow:2.10.3-python3.12 (127.0.0.1:18080 -> 8080)
                    |-- ./dags/lab_partitions.py (mounted :ro)
                    |-- volume: airflow-data (SQLite metadata + partition outputs)
                    +-- 7 daily partitions: 2026-10-01 .. 2026-10-07
```

## Deterministic Seed and Baseline

`seed` materializes 7 deterministic daily source files (`2026-10-01` through `2026-10-07`), each containing 20 synthetic revenue events (140 source rows total, exact known `total_cents`).

## Controlled Failure (`fault`)

1. Processes the 7-day range where partition `2026-10-04` fails mid-load (leaving 6 of 7 partitions complete).
2. Re-runs `2026-10-03` using non-idempotent `append` mode, duplicating all 20 rows in that partition (`duplicate_rows = 20`, `failed_partitions = 1`).

## Learner Task

Inspect `dags/lab_partitions.py` and run an idempotent `overwrite` backfill across all 7 partitions so:
1. All 7 daily partitions finish with status `success`.
2. Zero duplicate `(partition_date, event_id)` rows exist in the output store.
3. Output revenue matches source truth to the cent.

## Exact Commands

```bash
python3 local-labs/labctl.py check --profile airflow --offline
python3 local-labs/labctl.py up --profile airflow --offline
python3 local-labs/labctl.py seed --profile airflow
python3 local-labs/labctl.py fault --profile airflow
python3 local-labs/labctl.py verify --profile airflow --report /tmp/lab-airflow.json
python3 local-labs/labctl.py down --profile airflow --report /tmp/lab-airflow.json
```

## Expected Before / After Comparison

| Metric | Before (`fault`) | After (`verify`) |
| --- | --- | --- |
| Successful partitions | `6 / 7` | `7 / 7` |
| Duplicate rows | `20` | `0` |
| Output vs source delta (`cents`) | Non-zero (missing + duplicate) | `0` |

## Explanation and Scoped Teardown

Backfills are only safe when each partition task writes atomically by replacing its own partition slice (`DELETE WHERE partition_date = ds` + `INSERT`, or staging-then-rename) rather than appending blindly.

`down` runs `docker compose -p beelzebub-lab-airflow down -v --remove-orphans` and cleans only this profile's disposable state.
