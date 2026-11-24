# PagerDuty Alert: INC-04 (`Sev-1`)

```text
Incident ID   : PD-40988 / INC-04
Severity      : Sev-1 (Production Fraud Scoring Degradation)
Triggered At  : 2026-11-23T23:55:00Z
Service       : fraud-feature-pipeline & fraud-eval
Monitor       : Shadow Online PR-AUC Parity & Label Completeness
```

## SLO Breach & Customer Impact

- **Model Quality SLO Breach:** Fraud classifier `PR-AUC` reached `0.9912` on offline validation sets, but collapsed to `0.6241` (`-0.3671` drop) in live shadow scoring immediately after promotion.
- **Training Coverage Breach:** Out of `10,000` labeled transactions expected in the training dataset export, only `6,210` rows (`37.9%` missing) reached model training.

## Observed Symptoms

1. Offline validation metrics look nearly perfect while live production shadow scoring severely underperforms on real checkout traffic.
2. Users with sparse or intermittent transaction history ("cold-start" or infrequent shoppers) are almost completely absent from the generated training set.
3. Feature audit jobs flagged anomalous timestamp alignment between transaction label events and joined user risk counters.

## Environment & Architecture

- **Service:** `fraud-feature-pipeline` (`pit_join.py`), an offline SQLite/SQL dataset builder joining `fraud_labels` (`event_id`, `user_id`, `event_ts`, `is_fraud`) with `user_features` (`user_id`, `feature_ts`, `chargeback_count_24h`, `failed_txn_24h`) using a configurable `ttl_seconds` window (`86400s` = 24h).
- **Workspace Files (`work/`):**
  - `work/pit_join.py` — Schema setup and `build_training_dataset(conn, ttl_seconds=86400)`.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Feature pipeline extraction, row-count audit, and model evaluation logs.
  - `artifacts/eval_drift.csv` — Daily offline vs. shadow online `PR-AUC`, row counts, dropped cold-start counts, and leakage audit metrics.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-04-pit-leakage-ttl

# 2. Inspect artifacts/ and patch incidents/inc-04-pit-leakage-ttl/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-04-pit-leakage-ttl --target work
```
