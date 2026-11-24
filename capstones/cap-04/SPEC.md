# Capstone 4: Leakage-Free PIT Feature Pipeline, Calibrated GBDT & Lineage Bundle

**Mode:** Solo AI-Graded (`solo`) | **Difficulty:** Advanced | **Estimated Time:** 6-8 hours  
**Act Covered:** Act 4 (Chapters 4.1 - 4.5)

---

## Mission Overview

Turn a realistic, noisy, imbalanced fintech fraud/churn dataset into a **100% offline reproducible ML training & evaluation pipeline** that enforces temporal causality at every step:

1. **Point-in-Time (PIT) Feature Join (`ASOF JOIN` + TTL)** via DuckDB or local Feast (`get_historical_features`) that proves zero future feature leakage (`feature_ts <= event_ts`).
2. **Chronological Cutoff + Maturity Embargo + Pipeline Isolation** where `SimpleImputer`, `StandardScaler`, and categorical encoders fit strictly on `X_train`—never across validation or test data.
3. **Deterministic GBDT Training & ONNX Export** (LightGBM or XGBoost) with pinned random seeds, temporal early stopping, bounded leaf complexity, and automated `onnxruntime` numerical parity assertions (`np.allclose(..., atol=1e-5)`).
4. **Imbalanced Evaluation, Calibration & Cost-Weighted Thresholding** using PR-AUC, Macro-F1, rare-class slice Recall, Brier Score before/after held-out calibration (`CalibratedClassifierCV`), and Bayes-optimal cutoff `t* = C_FP / (C_FP + C_FN)`.
5. **Reproducible Experiment Lineage & Registry Metadata** capturing `git_sha`, `dataset_sha256`, model signature JSON, hyperparameters/seeds, and registry promotion aliases (`challenger` -> `champion`).

---

## Standalone Offline Workspace Setup

Initialize a standalone offline Python 3.12 repository with `git` and `uv`:

```bash
mkdir -p ~/beelzebub-capstones/cap-04
cd ~/beelzebub-capstones/cap-04
git init -b main
uv init --python 3.12
uv add duckdb lightgbm scikit-learn onnxruntime skl2onnx
uv add --dev pytest
```

Starter leakage/TTL fixtures (~200 labeled rows with ~3% fraud, regional code-switched slice, cold-start users, plus future `feature_ts > event_ts` leak rows and `>24h` stale TTL rows) are bundled at `capstones/datasets/cap-04/fraud_labels.csv` and `capstones/datasets/cap-04/feature_history.csv`.

*(Optional external tooling: if you separately have `asmodeus` installed, you may scaffold with `asmodeus new cap-04-pit-gbdt --flavor python-hex`.)*

---

## Architecture & Required Deliverables

```text
cap-04/
├── .gitignore                   # Ignores .env, .venv/, __pycache__/, mlruns/, *.pyc, raw data
├── pyproject.toml               # Pinned dependencies (duckdb, lightgbm/xgboost, scikit-learn, onnxruntime, pytest)
├── src/
│   ├── data_gen.py              # Deterministic synthetic imbalanced event + feature stream generator (seed=42)
│   ├── pit_features.py          # DuckDB ASOF LEFT JOIN (or Feast) with configurable TTL & timestamp assertions
│   ├── split_pipeline.py        # Chronological train/cal/val/test split + embargo + sklearn ColumnTransformer
│   ├── train_gbdt.py            # Deterministic GBDT + temporal early stopping + ONNX export & parity check
│   ├── evaluate.py              # PR-AUC, Macro-F1, Brier score, calibration on X_cal, cost threshold C_FP/(C_FP+C_FN)
│   └── lineage.py               # Logs git_sha, dataset_sha256, schema signature, hyperparams, MLflow/JSON manifest
├── artifacts/
│   ├── model.onnx               # Valid ONNX inference graph (or generated reproducibly by pipeline CLI)
│   ├── lineage_manifest.json    # Committed lightweight JSON metadata (no giant data dumps or secrets)
│   └── kfp_pipeline.json        # Optional: locally compiled KFP v2 DAG spec ($0)
└── tests/
    ├── test_pit_leakage.py      # Adversarial tests proving future features and pre-split scaling fail loudly
    ├── test_onnx_parity.py      # Asserts LightGBM/XGBoost probabilities match onnxruntime within atol=1e-5
    └── test_calibration_eval.py # Verifies cost threshold != 0.5, Brier improvement, and slice Recall gates
```

---

## Technical Requirements & Invariants

### 1. Synthetic Imbalanced Event Stream & PIT Join
- Generate at least 5,000 timestamped entity decisions (`user_id`, `event_ts`, `is_fraud` at ~1.5%-3% base rate, plus a code-switched rare slice tag) and a separate append-only `feature_history` table (`user_id`, `feature_ts`, `failed_tx_24h`, `velocity_1h`, `device_risk`).
- Intentionally inject future post-incident feature rows (`feature_ts > event_ts`, e.g., post-chargeback `failed_tx_24h = 9`) and stale rows beyond a 24-hour TTL.
- Implement `build_pit_dataset(...)` using DuckDB `ASOF LEFT JOIN` (or Feast `get_historical_features`) enforcing `feature_ts <= event_ts` AND `event_ts - feature_ts <= INTERVAL '24 hours'`.
- Preserve cold-start users via `LEFT JOIN` + consistent default imputation rather than dropping them with `INNER JOIN`.

### 2. Temporal Split, Maturity Embargo & Pipeline Isolation
- Partition strictly by `event_ts` into `train`, `cal` (calibration), `val` (early stopping), and `test` (final report) with an explicit embargo gap (`>= 3 days` or configurable `embargo_hours`) between `train` and `val`/`test`.
- Fit all preprocessing inside `sklearn.pipeline.Pipeline` / `ColumnTransformer` strictly on `X_train`; assert `max(train.event_ts) + embargo <= min(val.event_ts)`.

### 3. Deterministic GBDT & ONNX Export
- Train LightGBM (`deterministic=True`, `force_col_wise=True`, bounded `max_depth` and `num_leaves`) or XGBoost (`seed=42`, `tree_method="hist"`) with `early_stopping` driven by `X_val`.
- Re-running training twice with identical inputs must yield identical validation PR-AUC and predictions.
- Export the fitted tree model to ONNX (`FloatTensorType` fixed input signature) and verify `np.allclose(py_probs, onnx_probs, atol=1e-5)`.

### 4. Calibration & Cost-Weighted Thresholding
- Compute baseline uncalibrated Brier score, fit `CalibratedClassifierCV(FrozenEstimator(...), method="sigmoid" | "isotonic")` strictly on `(X_cal, y_cal)`, and report post-calibration Brier score on `X_test`.
- Compute PR-AUC (`average_precision_score`), unweighted Macro-F1, and per-slice Recall.
- Compute optimal decision threshold using `C_FP = 2.0` and `C_FN = 150.0` (`t* = C_FP / (C_FP + C_FN)`), plus total expected business cost compared against naive `0.50` thresholding.

### 5. Lineage Tracking & Optional GCP Extension
- Emit `artifacts/lineage_manifest.json` (and optionally local MLflow tracking under ignored `mlruns/`) containing: `git_sha`, `is_dirty_tree`, `dataset_sha256`, `model_signature` (input column names + dtypes), `hyperparams`, `seed`, `metrics`, and `registry_alias` (`"champion"`).
- **Optional GCP Extension ($0 local compile / <$0.10 cloud):** Compile a Kubeflow Pipelines v2 DAG (`kfp.dsl`) to `artifacts/kfp_pipeline.json` locally (`$0`). If running in GCP, enable `enable_caching=True`, use CPU-only VMs (`e2-standard-4`), and **do not** provision always-on Vertex Feature Store online nodes or 24/7 GPU endpoints.

---

## Git Workflow & Audit Requirements

1. Work on feature branches (`feat/pit-join`, `feat/gbdt-onnx`, `feat/eval-lineage`) and merge cleanly into `main` using Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
2. Keep `.env`, `mlruns/`, `.venv/`, `__pycache__/`, and large Parquet fixtures out of Git commits.
3. Tag your final passing `main` commit with an annotated SemVer tag:
   ```bash
   git tag -a v0.4.0 -m "capstone 4: pit pipeline, calibrated gbdt, onnx & lineage"
   ```
4. Run the deterministic auditor and Capstone verifier:
   ```bash
   python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-04 --json --require-tag --min-conventional-rate 0.90 --max-direct-main 2 > GIT_AUDIT.json
   python3 capstones/tools/verify_capstone.py --capstone cap-04 --repo ~/beelzebub-capstones/cap-04 --json --out VERIFY_REPORT.json
   ```
5. Pass `GIT_AUDIT.json` + [GRADER_PROMPT.md](./GRADER_PROMPT.md) to your AI Grader, produce `GRADE_REPORT.json`, and import it into **Beelzebub UI -> Capstone Hub**.
