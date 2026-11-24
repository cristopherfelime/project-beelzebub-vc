# INC-04 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Inspect `artifacts/eval_drift.csv`: compare `offline_val` vs `online_shadow` for `pr_auc`, `output_rows`, `cold_start_dropped`, and `future_leak_count`.
2. Scan `artifacts/app.log` for warning/error lines comparing `event_ts`, `feature_ts`, and `input_labels` vs `joined_rows`.
3. Inspect the SQL query in `work/pit_join.py` (`build_training_dataset`).

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Future Target Leakage:** The `latest_any_time` CTE picks `MAX(feature_ts)` globally per `user_id` without checking `f.feature_ts <= l.event_ts`. Fraud events cause post-chargeback snapshots to be written *after* `event_ts`, so offline training leaks post-event signals unavailable during live scoring.
2. **Silent Row Drops (`INNER JOIN` + `WHERE`):** Using inner `JOIN` plus `WHERE (l.event_ts - f.feature_ts) <= ?` drops both cold-start users (zero feature rows) and users whose latest valid snapshot is older than `ttl_seconds`, introducing severe selection bias.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. Use `LEFT JOIN user_features f ON f.user_id = l.user_id AND f.feature_ts <= l.event_ts` so 100% of `fraud_labels` rows are preserved and strictly causal snapshots (`feature_ts <= event_ts`) are candidates.
2. Rank causal matches per label event with `ROW_NUMBER() OVER (PARTITION BY l.event_id ORDER BY f.feature_ts DESC, f.rowid DESC)` and filter `WHERE rn = 1`.
3. Enforce `ttl_seconds` inside `CASE WHEN` column expressions (NOT in `WHERE`):
   - When `feature_ts IS NOT NULL AND (event_ts - feature_ts) <= ?`: emit `feature_ts`, `chargeback_count_24h`, `failed_txn_24h`.
   - Otherwise (cold-start, future-only, or stale `> ttl_seconds`): emit `feature_ts = None` (`NULL`), `chargeback_count_24h = 0`, `failed_txn_24h = 0`.
4. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-04-pit-leakage-ttl/verify.py --target work
   ```

</details>
