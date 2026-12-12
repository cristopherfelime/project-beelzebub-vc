# Profile 05: Spark -- Skewed Keys and Plan Comparison

- **Profile ID:** `spark` (Rollout Order: 5)
- **Lesson Links:** Chapter `2.5` (`ch-2-5`)
- **Compose Project:** `beelzebub-lab-spark`
- **Pinned Image:** `apache/spark:3.5.3-scala2.12-java17-python3-ubuntu` (`pull_policy: never`)
- **Loopback Port:** `127.0.0.1:14040` (Spark UI `4040`)
- **Minimum Resources (Unmeasured Baseline):** `2 CPU`, `3072 MB RAM`, `3072 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (pure-Python hash-partition simulator for plain vs salted two-stage aggregation; see `exercises/sql-de/pyspark_katas.py`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-spark (isolated network: lab)
              |
              +--> apache/spark:3.5.3 (local[2], 127.0.0.1:14040 -> 4040)
                    |-- ./jobs/skew_job.py (mounted :ro)
                    |-- volume: spark-work (scratch outputs)
                    +-- 50,000 rows, 100 merchants, 70% hot-key skew (8 partitions)
```

## Deterministic Seed and Baseline

`seed` registers the deterministic dataset generator: 50,000 synthetic order rows across 100 merchant keys where `merchant_000` accounts for 70% of all rows, shuffled across `8` hash partitions.

## Controlled Failure (`fault`)

Runs the unsalted `plain` aggregation (`groupBy("merchant_id").agg(sum("amount_cents"), count("*"))`). Because all 35,000 rows of `merchant_000` hash to a single shuffle partition, the straggler partition holds ~37,000 rows while median partitions hold ~1,900 rows (`imbalance_ratio > 15x`).

## Learner Task

Compare the `plain` and `salted` execution plans in `jobs/skew_job.py`:
1. Add a deterministic salt (`row_id % 8`) for stage-1 partial aggregation on `(merchant_id, salt)`.
2. Strip the salt in stage-2 final aggregation on `merchant_id`.
3. Verify identical per-merchant aggregates and checksum while bringing `imbalance_ratio` below `2.5`.

## Exact Commands

```bash
python3 local-labs/labctl.py check --profile spark --offline
python3 local-labs/labctl.py up --profile spark --offline
python3 local-labs/labctl.py seed --profile spark
python3 local-labs/labctl.py fault --profile spark
python3 local-labs/labctl.py verify --profile spark --report /tmp/lab-spark.json
python3 local-labs/labctl.py down --profile spark --report /tmp/lab-spark.json
```

## Expected Before / After Comparison

| Metric | Before (`plain`) | After (`salted`) |
| --- | --- | --- |
| Max / median partition imbalance | `> 15.0x` | `< 2.0x` (threshold `<= 2.5`) |
| Max partition rows | `~36800` | `~6300` |
| Aggregate checksum match | baseline | exact match (`true`) |

## Explanation and Scoped Teardown

When a single key dominates shuffle volume, adding more executors cannot speed up the single straggler task. Two-stage salted aggregation fans the hot key evenly across all shuffle partitions during the heavy partial reduce, then merges the tiny intermediate totals in stage 2 with identical numeric output.

`down` runs `docker compose -p beelzebub-lab-spark down -v --remove-orphans` and removes only this profile's disposable run state.
