import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_4: ActDefinition = {
  id: 'act-4',
  number: 4,
  title: 'Production ML, Feature Stores & Experiment Lineage',
  subtitle:
    'Leakage-free temporal splits, deterministic GBDTs, cost-weighted evaluation, point-in-time feature joins, and MLflow/Vertex lineage',
  accent: '#3b82f6',
  professions: ['mlops', 'de', 'gcp'],
  summary:
    'Turn offline notebook experiments into leak-free, calibrated, reproducible production training pipelines backed by DuckDB/Feast, ONNX exports, MLflow, and Vertex AI.',
  prerequisites: [
    'Act 1: Data Engineering & Polyglot Storage Foundations',
    'Act 2: Distributed Systems, Streaming, Spark & Database Scaling',
  ],
  capstoneId: 'cap-04',
  chapters: [
    {
      id: 'ch-4-1',
      actId: 'act-4',
      number: '4.1',
      title: 'Production ML Framing, Temporal Splits & Data Leakage Traps',
      subtitle:
        'Why random train_test_split cheats on event streams, pre-split imputation bugs, and delayed-label embargoes',
      estimatedMinutes: 25,
      professions: ['mlops', 'de'],
      painFirst: {
        headline: '0.98 Validation AUC Collapses to 0.53 in Production Week 1',
        scenario:
          'A fraud model trained on six months of wallet transactions scores 0.98 ROC-AUC in notebook validation using random 80/20 `train_test_split`, then triggers constant false declines and misses actual chargebacks on launch day.',
        failureCost:
          'Weeks of wasted engineering cycles, blocked legitimate customer payouts, and unbudgeted manual review queue overload.',
      },
      sections: [
        {
          heading: 'Three Silent Leakage Vectors in Tabular & Event ML',
          paragraphs: [
            'Target leakage happens whenever training features encode outcomes that could only exist after the prediction moment (for example, `chargeback_status`, `ticket_closed_minutes`, or post-incident account freeze flags).',
            'Preprocessing leakage occurs when `StandardScaler`, `SimpleImputer`, target encoding, or SMOTE oversampling runs on the full DataFrame before splitting. Validation rows subtly leak their mean, variance, and target distribution into training folds.',
            'Temporal and entity leakage arises when events from the same user, card, or merchant appear on both sides of a random split, allowing the tree to memorize future behavioral spikes rather than generalize forward in time.',
          ],
          bullets: [
            'Always define an explicit `decision_timestamp` matching exact inference-time availability.',
            'Audit every column with a "could I query this value 50ms before clicking Approve?" check.',
            'Wrap all scalers, encoders, and imputers inside a single `sklearn.pipeline.Pipeline` fit strictly on `X_train`.',
          ],
          takeaway:
            'If a feature correlates suspiciously closely with the label or boosts AUC overnight, verify timestamp causality before celebrating.',
        },
        {
          heading: 'Why Random train_test_split Cheats on Time-Ordered Data',
          paragraphs: [
            'Financial transactions, churn behavior, and user slang drift monotonically over calendar time. Random shuffling mixes Tuesday afternoon rows into training and Tuesday morning rows into validation, turning forecasting into interpolation.',
            'In production, you always train on `[t0, T_split]` and predict unseen future behavior on `[T_split + embargo, T_end]`. Rolling-origin expanding-window temporal CV (or `TimeSeriesSplit`) mirrors real deployment.',
          ],
          bullets: [
            'Sort records chronologically by `event_timestamp` before slicing train, validation, and holdout test windows.',
            'Use `StratifiedGroupKFold` only for truly static cross-sectional entities; for timestamped streams, enforce strict time cutoffs.',
          ],
          takeaway:
            'Your validation split must emulate the future you actually deploy into, never a shuffled snapshot of the same week.',
        },
        {
          heading: 'Entity Grouping and Delayed-Label Embargoes',
          paragraphs: [
            'Fraud labels and churn labels often take days or weeks to mature (`label_maturity_days = 7`). Splitting cleanly at midnight without an embargo gap leaks partially resolved fraud rings whose Monday transaction is labeled fraud while Wednesday transactions sit in validation.',
            'Insert an embargo gap at least as wide as your longest rolling feature window or label confirmation delay between the end of training and start of validation, and check entity overlap across split boundaries when appropriate.',
          ],
          takeaway:
            'Temporal cutoffs + pipeline isolation + maturity embargoes eliminate optimistic offline scores before a single model registers.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-4-1-temporal-split',
          title: 'Leakage-Free Temporal Split & Pipeline Fit Flow',
          subtitle:
            'Chronological cutoff, delayed-label embargo, and train-only transformer fitting before holdout evaluation',
          nodes: [
            {
              id: 'raw-events',
              label: 'Raw Event Log',
              sublabel: 'Timestamped orders + labels',
              lane: 0,
              badge: 'Step 1',
              accent: 'blue',
              detail:
                'Immutable source table sorted strictly by event_timestamp with explicit decision cutoffs.',
            },
            {
              id: 'time-cutoff',
              label: 'Temporal Cutoff',
              sublabel: 'Train <= T0 | Val > T0',
              lane: 0,
              badge: 'No Shuffle',
              accent: 'orange',
              detail:
                'Strict chronological boundary prevents future weeks from teaching past validation rows.',
            },
            {
              id: 'embargo-gap',
              label: 'Label Embargo Gap',
              sublabel: 'Drop [T0, T0 + 7d] overlap',
              lane: 1,
              badge: 'Anti-Leak',
              accent: 'yellow',
              detail:
                'Buffers delayed chargeback or churn windows so rolling aggregations never bridge train and val.',
            },
            {
              id: 'fit-pipeline',
              label: 'Pipeline.fit(X_train)',
              sublabel: 'Impute + encode train only',
              lane: 1,
              badge: 'Train Only',
              accent: 'green',
              detail:
                'Learns medians, target encodings, and scaling parameters strictly from training rows.',
            },
            {
              id: 'transform-val',
              label: 'Pipeline.transform(Val)',
              sublabel: 'Frozen stats on future rows',
              lane: 2,
              badge: 'Unbiased',
              accent: 'purple',
              detail:
                'Applies frozen training statistics to future validation and test windows without refitting.',
            },
            {
              id: 'ci-gate',
              label: 'Leakage CI Assertions',
              sublabel: 'Verify max(train_ts) < min(val_ts)',
              lane: 2,
              badge: 'Gate',
              accent: 'green',
              detail:
                'Automated pytest checks assert zero timestamp inversion and zero post-event feature columns.',
            },
          ],
          edges: [
            { from: 'raw-events', to: 'time-cutoff', label: 'Sort event_ts', animated: true },
            { from: 'time-cutoff', to: 'embargo-gap', label: 'Train slice + gap', animated: true },
            { from: 'embargo-gap', to: 'fit-pipeline', label: 'Clean X_train', animated: true },
            { from: 'fit-pipeline', to: 'transform-val', label: 'Frozen transform', animated: true },
            { from: 'time-cutoff', to: 'transform-val', label: 'Future X_val', dashed: true },
            { from: 'transform-val', to: 'ci-gate', label: 'Assert invariants', animated: true },
          ],
          steps: [
            {
              title: '1. Chronological Split & Embargo',
              activeNodeIds: ['raw-events', 'time-cutoff', 'embargo-gap'],
              activeEdgeIndices: [0, 1],
              caption:
                'Sort events by decision_timestamp, cut at T0, and drop the embargo window so delayed labels never bleed across folds.',
            },
            {
              title: '2. Fit Preprocessing Strictly on Train',
              activeNodeIds: ['embargo-gap', 'fit-pipeline'],
              activeEdgeIndices: [2],
              caption:
                'Imputers, scalers, and encoders compute statistics on X_train only inside an sklearn Pipeline.',
            },
            {
              title: '3. Transform Future Validation Blindly',
              activeNodeIds: ['fit-pipeline', 'transform-val'],
              activeEdgeIndices: [3, 4],
              caption:
                'Frozen training transforms evaluate future validation rows identically to live serving.',
            },
            {
              title: '4. Enforce Temporal Assertions in CI',
              activeNodeIds: ['transform-val', 'ci-gate'],
              activeEdgeIndices: [5],
              caption:
                'Tests prove max(train_ts) + embargo <= min(val_ts) before model training commits are accepted.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Pre-Split Scaling + Random Split vs Temporal Cutoff + Pipeline',
          language: 'python',
          badLabel: 'Leaks scaler stats and future events across random split',
          badCode: `from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

# BUG 1: Fits scaler on ALL rows (future + test leakage!)
X_scaled = StandardScaler().fit_transform(df[FEATURE_COLS])

# BUG 2: Random shuffle splits user transactions across time!
X_train, X_val, y_train, y_val = train_test_split(
    X_scaled, df["is_fraud"], test_size=0.2, random_state=42
)`,
          goodLabel: 'Chronological cutoff with embargo + Pipeline fit only on X_train',
          goodCode: `from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

cutoff = pd.Timestamp("2026-09-01T00:00:00Z")
embargo = pd.Timedelta(days=7)

train_df = df[df["event_ts"] < cutoff]
val_df = df[df["event_ts"] >= cutoff + embargo]
assert train_df["event_ts"].max() + embargo <= val_df["event_ts"].min()

preproc = ColumnTransformer([
    ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), NUM_COLS),
])
X_train = preproc.fit_transform(train_df[FEATURE_COLS])
X_val = preproc.transform(val_df[FEATURE_COLS])`,
          explanation:
            'Cutting chronologically with a 7-day embargo and fitting preprocessing exclusively on `train_df` guarantees validation reflects genuine forward-time generalization.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why Target Encoding Without Out-of-Fold Masking Overfits High-Cardinality IDs',
          summary:
            'Encoding merchant_id or device_fingerprint using global target averages lets trees memorize rare-ID labels directly.',
          formula: 'TE_smoothed(c) = (sum_y_train_fold(c) + m * prior) / (count_train_fold(c) + m)',
          deepDive: [
            'Fit target encoders inside training folds (or strictly backward-looking expanding means by timestamp) rather than across the entire dataset.',
            'Add additive Bayesian smoothing weight `m` (e.g., `m=20`) so low-count categories shrink toward the global positive rate.',
            'In sklearn 1.3+, `TargetEncoder(cv=5, smooth="auto")` handles cross-fitting internally when placed inside `Pipeline`.',
          ],
        },
        {
          title: 'Shuffled-Label Permutation Sanity Check for Silent Leakage',
          summary:
            'Randomly permuting y_train must collapse validation metrics to random baseline; anything higher proves feature leakage.',
          deepDive: [
            'If a classifier trained on randomly shuffled labels still achieves AUC > 0.55 on validation, a row index, file order, or ID proxy leaked target signal.',
            'Check feature importances on the baseline tree: any single feature accounting for >60% gain on tabular behavioral data deserves immediate causal auditing.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-4-1-1',
          question:
            'Why does fitting `SimpleImputer` and `StandardScaler` on the full DataFrame before splitting contaminate evaluation?',
          options: [
            {
              id: 'a',
              label: 'Validation medians/means leak into training scaling and imputation, inflating offline metrics optimistically.',
              explanation:
                'Correct! Pre-split transforms let future validation distributions shape training feature representations.',
            },
            {
              id: 'b',
              label: 'StandardScaler throws a ValueError if fitted on more than 10,000 rows.',
              explanation: 'Incorrect: StandardScaler handles arbitrarily large arrays.',
            },
            {
              id: 'c',
              label: 'SimpleImputer converts float64 columns to strings.',
              explanation: 'Incorrect: SimpleImputer preserves numeric dtypes.',
            },
            {
              id: 'd',
              label: 'Fitting after splitting makes training non-deterministic.',
              explanation:
                'Incorrect: median and variance estimates are completely deterministic given a training split.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-1-2',
          question:
            'For timestamped fintech fraud transactions where chargebacks take up to 7 days to settle, which split strategy matches production?',
          options: [
            {
              id: 'a',
              label: 'Random 5-fold StratifiedKFold across all 6 months of transactions.',
              explanation:
                'Incorrect: random shuffling lets future chargeback spikes inform past validation rows.',
            },
            {
              id: 'b',
              label: 'Chronological cutoff with a >= 7-day embargo gap between train end and validation start.',
              explanation:
                'Correct! Forward-time splits with a maturity embargo avoid leaking ongoing fraud sequences or future drift.',
            },
            {
              id: 'c',
              label: 'Drop timestamps and sort alphabetically by `user_id`.',
              explanation:
                'Incorrect: ignoring timestamps reintroduces future-to-past leakage within each user history.',
            },
            {
              id: 'd',
              label: 'Train and validate on the exact same month using SMOTE before splitting.',
              explanation:
                'Incorrect: pre-split SMOTE generates synthetic neighbors from validation rows, causing severe overfitting.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-1-3',
          question:
            'Which check provides a fast empirical detector when you suspect an upstream ID or join leaked future target info?',
          options: [
            {
              id: 'a',
              label: 'Increase `max_depth` from 6 to 16 and compare training accuracy.',
              explanation: 'Incorrect: deeper trees only memorize faster.',
            },
            {
              id: 'b',
              label: 'Inspect top feature importances for post-event timestamps/flags and verify `feature_ts <= decision_ts`.',
              explanation:
                'Correct! Auditing causal timestamps and top-gain features exposes post-outcome columns immediately.',
            },
            {
              id: 'c',
              label: 'Switch from Parquet to CSV to preserve column formatting.',
              explanation: 'Incorrect: storage format does not change temporal causality.',
            },
            {
              id: 'd',
              label: 'Replace ROC-AUC with overall Accuracy.',
              explanation: 'Incorrect: Accuracy masks rare-class performance and says nothing about leakage.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-07'],
      relatedDrillIds: ['mlops-feast-pit-leakage'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-4-2',
      actId: 'act-4',
      number: '4.2',
      title: 'Tabular GBDTs & Deterministic Reproducibility — XGBoost, LightGBM, CatBoost',
      subtitle:
        'Level-wise vs leaf-wise vs oblivious growth, native categoricals, temporal early stopping, seeds, and ONNX parity',
      estimatedMinutes: 25,
      professions: ['mlops', 'de'],
      painFirst: {
        headline: 'Same Dataset, Same Hyperparams — Yet Re-Training Shifts Production Scores & Breaks ONNX Export',
        scenario:
          'Yesterday’s LightGBM training run scored 0.88 PR-AUC; today’s identical CI rerun shifts predictions, crashes in serving because Pandas `category` integer codes renumbered, and drifts from the exported ONNX graph.',
        failureCost:
          'Non-reproducible model audits, broken category mappings in serving, and silent score divergence between batch training and C++ ONNX Runtime.',
      },
      sections: [
        {
          heading: 'Tree Growth Architectures: Level-Wise, Leaf-Wise & Oblivious',
          paragraphs: [
            'XGBoost (depth-wise / level-wise) grows every node at a given depth before descending (`max_depth`, `max_bin`), producing balanced trees that resist localized overfitting when `min_child_weight` and `reg_lambda` are tuned.',
            'LightGBM (leaf-wise / best-first) splits whichever leaf anywhere in the tree yields the largest loss reduction (`num_leaves`), training much faster on wide datasets—but small data with unconstrained `num_leaves` quickly creates deep jagged branches unless `num_leaves <= 2^(max_depth) - 1` and `min_child_samples` are bounded.',
            'CatBoost grows symmetric (oblivious) trees where every node at the same depth shares the exact same feature and split threshold, making inference branchless, fast, and strongly regularized out of the box.',
          ],
          bullets: [
            'LightGBM gotcha: default `num_leaves=31` with `max_depth=4` wastes capacity or overfits if `max_depth=-1` on tiny folds.',
            'For 10k-500k tabular rows with high-cardinality categoricals, CatBoost ordered target statistics often avoid manual encoding leakage.',
          ],
          takeaway:
            'Match growth strategy to data regime: bound `num_leaves` + `min_child_samples` in LightGBM, constrain `max_depth` in XGBoost, or exploit symmetric CatBoost trees.',
        },
        {
          heading: 'Native Categoricals vs Frozen Encodings & Early Stopping',
          paragraphs: [
            'One-hot encoding high-cardinality columns fragments sparse tree splits and explodes memory. Native categorical handling in LightGBM (`categorical_feature`) and CatBoost (`cat_features`) partitions categories by sorted gradient statistics—provided category vocabularies are frozen consistently between training and inference.',
            'Always pass a strictly future temporal validation set to `early_stopping(stopping_rounds=50)`. Stopping on K-fold random splits or the training loss over-allocates trees right before regime shift.',
          ],
          takeaway:
            'Freeze explicit category vocabularies (including `__UNK__`) and drive `early_stopping` exclusively from a temporal validation slice.',
        },
        {
          heading: 'Deterministic Seeds & Verified ONNX Export for Serving',
          paragraphs: [
            'True reproducibility requires pinning `random_state` / `seed`, `deterministic=True` (in LightGBM), `colsample_bytree` / `subsample` seeds, fixed thread ordering when needed, and exact library versions.',
            'Exporting GBDTs to ONNX (`onnxmltools` / `skl2onnx` / built-in CatBoost `save_model(..., format="onnx")`) decouples serving from Python `lightgbm`/`xgboost` wheels, cutting cold start and achieving sub-millisecond scoring in FastAPI or Rust/Go services. Never ship an ONNX artifact without asserting `np.allclose(py_probs, onnx_probs, atol=1e-5)` on golden holdout rows.',
          ],
          takeaway:
            'A model build is only reproducible when fixed seeds + pinned feature schema + ONNX parity assertions pass automatically.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-4-2-gbdt-onnx',
          title: 'Deterministic GBDT Training -> Early Stopping -> ONNX Parity Flow',
          subtitle:
            'Pinned seeds, temporal validation early stopping, ONNX conversion, and numerical parity gating',
          nodes: [
            {
              id: 'pinned-splits',
              label: 'Frozen Train/Val Splits',
              sublabel: 'Fixed vocab + Parquet hash',
              lane: 0,
              badge: 'Seeded',
              accent: 'blue',
              detail:
                'Freezes category mappings and deterministic chronological train/val partitions.',
            },
            {
              id: 'gbdt-fit',
              label: 'GBDT Fit (XGB/LGBM)',
              sublabel: 'deterministic=True, seed=42',
              lane: 0,
              badge: 'Deterministic',
              accent: 'orange',
              detail:
                'Trains histogram/leaf-wise trees with pinned random seeds and bounded num_leaves/max_depth.',
            },
            {
              id: 'early-stop',
              label: 'Temporal Early Stop',
              sublabel: 'Best iteration on PR-AUC',
              lane: 1,
              badge: 'Val Guard',
              accent: 'yellow',
              detail:
                'Stops boosting when temporal validation metric plateaus for 50 rounds, preventing tree overfit.',
            },
            {
              id: 'onnx-export',
              label: 'ONNX Graph Export',
              sublabel: 'FloatTensorType schema lock',
              lane: 1,
              badge: 'Portable',
              accent: 'purple',
              detail:
                'Converts tree ensemble into standalone .onnx graph runnable without heavy Python training deps.',
            },
            {
              id: 'parity-gate',
              label: 'ONNX Parity Assertion',
              sublabel: 'max |p_py - p_onnx| <= 1e-5',
              lane: 2,
              badge: 'CI Proof',
              accent: 'green',
              detail:
                'Compares native Python predictions against onnxruntime InferenceSession on golden fixtures.',
            },
            {
              id: 'bundle-out',
              label: 'Signed Serving Bundle',
              sublabel: 'model.onnx + schema.json',
              lane: 2,
              badge: 'Ready',
              accent: 'green',
              detail:
                'Produces minimal low-latency bundle ready for FastAPI, Cloud Run, or Kubernetes pods.',
            },
          ],
          edges: [
            { from: 'pinned-splits', to: 'gbdt-fit', label: 'Determinism', animated: true },
            { from: 'gbdt-fit', to: 'early-stop', label: 'Eval each round', animated: true },
            { from: 'early-stop', to: 'onnx-export', label: 'best_iteration', animated: true },
            { from: 'onnx-export', to: 'parity-gate', label: 'onnxruntime', animated: true },
            { from: 'parity-gate', to: 'bundle-out', label: 'allclose PASS', animated: true },
          ],
          steps: [
            {
              title: '1. Pin Seeds & Vocabularies',
              activeNodeIds: ['pinned-splits', 'gbdt-fit'],
              activeEdgeIndices: [0],
              caption:
                'Lock random seeds, deterministic histogram accumulation, and categorical vocabularies before boosting.',
            },
            {
              title: '2. Early Stop on Temporal Validation',
              activeNodeIds: ['gbdt-fit', 'early-stop'],
              activeEdgeIndices: [1],
              caption:
                'Monitor validation PR-AUC every round and restore best_iteration instead of training fixed huge n_estimators.',
            },
            {
              title: '3. Export Standalone ONNX Graph',
              activeNodeIds: ['early-stop', 'onnx-export'],
              activeEdgeIndices: [2],
              caption:
                'Serialize tree splits and feature input signature to .onnx with explicit float32 column order.',
            },
            {
              title: '4. Assert Numerical Parity in CI',
              activeNodeIds: ['onnx-export', 'parity-gate', 'bundle-out'],
              activeEdgeIndices: [3, 4],
              caption:
                'Verify native GBDT probabilities match onnxruntime within 1e-5 before packaging the serving artifact.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Unseeded GBDT + Unverified Pickle vs Deterministic LightGBM + ONNX Parity Check',
          language: 'python',
          badLabel: 'Unseeded training + unsafe pickle with no parity test',
          badCode: `import lightgbm as lgb, pickle

# Non-deterministic multi-thread splits, unconstrained leaves, no early stop!
model = lgb.LGBMClassifier(n_estimators=1000, num_leaves=256)
model.fit(X_train, y_train)
with open("model.pkl", "wb") as f:
    pickle.dump(model, f)  # Breaks across lightgbm/numpy upgrades!`,
          goodLabel: 'Deterministic LightGBM + temporal early stopping + ONNX parity assertion',
          goodCode: `import lightgbm as lgb
import numpy as np
import onnxruntime as ort
from onnxmltools import convert_lightgbm
from onnxmltools.convert.common.data_types import FloatTensorType

model = lgb.LGBMClassifier(
    n_estimators=1200, learning_rate=0.03,
    max_depth=6, num_leaves=31, min_child_samples=40,
    subsample=0.8, colsample_bytree=0.8,
    random_state=42, deterministic=True, force_col_wise=True, n_jobs=4,
)
model.fit(
    X_train, y_train,
    eval_set=[(X_val, y_val)],
    callbacks=[lgb.early_stopping(stopping_rounds=50, verbose=False)],
)
onnx_model = convert_lightgbm(model, initial_types=[("features", FloatTensorType([None, X_train.shape[1]]))])
sess = ort.InferenceSession(onnx_model.SerializeToString(), providers=["CPUExecutionProvider"])
onnx_probs = sess.run(None, {"features": X_val.astype(np.float32)})[1][:, 1]
py_probs = model.predict_proba(X_val)[:, 1]
assert np.allclose(py_probs, onnx_probs, atol=1e-5)`,
          explanation:
            'Pinning `deterministic=True`, `force_col_wise=True`, bounded `num_leaves`, temporal early stopping, and ONNX parity checks eliminates drift between training notebooks and serving containers.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why LightGBM Leaf-Wise Growth Requires num_leaves <= 2^max_depth - 1',
          summary:
            'A single deep leaf-wise branch can isolate outliers long before balanced depth limits kick in.',
          formula: 'max_balanced_leaves = 2^(max_depth) - 1  (e.g., depth=6 -> num_leaves <= 31..48)',
          deepDive: [
            'Level-wise XGBoost with depth=6 creates at most 64 leaves symmetrically; leaf-wise LightGBM with num_leaves=64 and max_depth=-1 can grow a depth-25 path on noisy tail clusters.',
            'Pairing `max_depth=6`, `num_leaves=31`, and `min_child_samples=40` gives leaf-wise speed while blocking single-sample memorization.',
          ],
        },
        {
          title: 'Floating-Point Sum Non-Associativity Across Thread Counts',
          summary:
            'Parallel histogram reduction across varying CPU thread counts changes float32 summation order slightly.',
          deepDive: [
            'Even with `random_state=42`, LightGBM/XGBoost histogram binning can vary across `n_jobs=2` vs `n_jobs=16` unless `deterministic=True` fixes summation order.',
            'Record `n_jobs`, `python_version`, `lightgbm.__version__`, and `onnxruntime.__version__` alongside training seeds in experiment metadata.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-4-2-1',
          question:
            'What happens in LightGBM if you set `num_leaves=128` with default `max_depth=-1` on a noisy 20,000-row dataset?',
          options: [
            {
              id: 'a',
              label: 'LightGBM ignores `num_leaves` and defaults to depth 3.',
              explanation: 'Incorrect: LightGBM honors `num_leaves=128`.',
            },
            {
              id: 'b',
              label: 'Leaf-wise best-first splitting can grow very deep asymmetric paths, severely overfitting rare training quirks.',
              explanation:
                'Correct! Without bounding `max_depth` and `min_child_samples`, leaf-wise splitting chases tiny pockets of training noise.',
            },
            {
              id: 'c',
              label: 'ONNX export automatically prunes the tree back to 15 leaves.',
              explanation: 'Incorrect: ONNX faithfully serializes every trained tree node.',
            },
            {
              id: 'd',
              label: 'CatBoost symmetric splitting overrides `num_leaves` inside LightGBM.',
              explanation: 'Incorrect: LightGBM and CatBoost are independent libraries.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-2-2',
          question:
            'Why should CI assert `np.allclose(py_probs, onnx_probs, atol=1e-5)` right after exporting a GBDT model to ONNX?',
          options: [
            {
              id: 'a',
              label: 'To verify feature ordering, float32 cast behavior, and tree threshold operators match native predictions before shipping.',
              explanation:
                'Correct! Mismatched input tensor column ordering, missing-value encoding, or zipmap formatting silently corrupts live ONNX probabilities.',
            },
            {
              id: 'b',
              label: 'Because `onnxruntime` re-trains tree leaf values on first load.',
              explanation: 'Incorrect: onnxruntime executes static graph inference only.',
            },
            {
              id: 'c',
              label: 'To enable GPU TensorRT execution inside Python pickle files.',
              explanation: 'Incorrect: ONNX replaces pickle rather than modifying pickle files.',
            },
            {
              id: 'd',
              label: 'Because `np.allclose` compresses `.onnx` files by 50%.',
              explanation: 'Incorrect: `np.allclose` is purely a numerical verification assertion.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-2-3',
          question:
            'What distinguishes CatBoost’s oblivious (symmetric) trees from XGBoost level-wise and LightGBM leaf-wise trees?',
          options: [
            {
              id: 'a',
              label: 'Every node at depth d tests the exact same feature and split threshold across the entire tree.',
              explanation:
                'Correct! Symmetric split conditions make oblivious trees act as regularized decision tables with ultra-fast branchless evaluation.',
            },
            {
              id: 'b',
              label: 'CatBoost can only split on continuous float64 features.',
              explanation: 'Incorrect: CatBoost is famous for native ordered categorical statistics.',
            },
            {
              id: 'c',
              label: 'CatBoost ignores early stopping sets completely.',
              explanation: 'Incorrect: CatBoost natively supports `eval_set` and `early_stopping_rounds`.',
            },
            {
              id: 'd',
              label: 'Oblivious trees cannot output calibrated probabilities.',
              explanation: 'Incorrect: logloss GBDTs output log-odds mapped via sigmoid to probabilities.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-08'],
      relatedDrillIds: ['mlops-feast-pit-leakage'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-4-3',
      actId: 'act-4',
      number: '4.3',
      title: 'Imbalanced Classification, Calibration & Cost-Weighted Thresholds',
      subtitle:
        'Why 98% accuracy fails on 1-2% fraud, PR-AUC vs ROC-AUC, Macro-F1 Manglish traps, and calibrated Bayes thresholds',
      estimatedMinutes: 30,
      professions: ['mlops', 'genai'],
      painFirst: {
        headline: '98.5% Accuracy Model Approved by CI Misses 87% of Fraud & Manglish Scam Tickets',
        scenario:
          'A fintech support router and fraud scorer clears an `accuracy >= 0.94` CI gate. In production, nearly every rare Malaysian Manglish scam escalation (`duit lesap xleh masuk`) goes straight to general billing.',
        failureCost:
          'Unmitigated scam losses, delayed account freezes, and false confidence from aggregate metrics dominated by majority classes.',
      },
      sections: [
        {
          heading: 'The Accuracy Paradox & Why ROC-AUC Looks Optimistic Under 1-2% Skew',
          paragraphs: [
            'When 98% of transactions are legitimate, a trivial constant predictor outputting `0` scores 98% Accuracy. Weighted F1 repeats the same trap by weighting metrics by class support.',
            'Even ROC-AUC (`TPR` vs `FPR = FP / (FP + TN)`) looks deceptively strong on rare positives because a massive denominator of true negatives (`TN = 98,000`) absorbs thousands of false positives (`FP = 1,000 -> FPR = 1.0%`) while Precision plunges below 15%.',
            'Precision-Recall AUC (`average_precision_score` / PR-AUC) evaluates `Precision = TP / (TP + FP)` directly against `Recall`, keeping false alarms front and center relative to true fraud volume.',
          ],
          bullets: [
            'A random dummy baseline gets ROC-AUC = 0.50 regardless of skew, whereas random PR-AUC equals the positive base rate (0.02 for 2% fraud).',
            'On multi-class support routing (e.g., Manglish scam tickets), pair per-class Recall gates with unweighted Macro-F1.',
          ],
          takeaway:
            'Replace Accuracy and Weighted F1 with PR-AUC, Macro-F1, and explicit critical-slice Recall gates.',
        },
        {
          heading: 'Class-Weighted Loss, Calibration & Brier Score Reality',
          paragraphs: [
            'Setting `scale_pos_weight = N_neg / N_pos` or `class_weight="balanced"` forces the model to pay attention to rare classes—but it shifts predicted log-odds sharply upward! Raw outputs from weighted trees or focal loss are NOT calibrated probabilities.',
            'Before feeding probabilities into business thresholds, measure calibration via Reliability Diagrams and Brier Score (`mean((y - p)^2)`), and fit Platt scaling (`CalibratedClassifierCV(method="sigmoid")`) or Isotonic regression (`method="isotonic"`) strictly on a held-out calibration slice—never on training rows.',
          ],
          takeaway:
            'Always recalibrate probabilities on unseen data after applying `scale_pos_weight` or oversampling.',
        },
        {
          heading: 'Asymmetric Cost-Weighted Decision Thresholds',
          paragraphs: [
            'Defaulting to `threshold = 0.50` assumes a false positive (manual review or extra OTP prompt costing $2) hurts exactly as much as a false negative (missed fraud costing $150). Production systems optimize expected cost directly.',
            'With well-calibrated probabilities `p(y=1|x)`, the Bayes-optimal decision cutoff minimizes expected loss at `t* = C_FP / (C_FP + C_FN)`. At `$2` review cost vs `$150` missed fraud cost, `t* = 2 / 152 ~= 0.013`—far below 0.50!',
          ],
          takeaway:
            'Separate probability ranking (calibration + PR-AUC) from the business threshold (`t*` tuned on asymmetric `C_FP` vs `C_FN`).',
        },
      ],
      visuals: [
        {
          kind: 'formula-explorer',
          id: 'vis-4-3-pr-matrix',
          formulaId: 'pr-threshold-matrix',
          title: 'Imbalanced Precision-Recall & Accuracy Trap Explorer',
          subtitle:
            'Slide decision threshold and rare positive base rate to observe Accuracy illusions vs Recall & F1',
        },
        {
          kind: 'embedded-sim',
          id: 'vis-4-3-manglish-sim',
          simId: 'mlops-manglish',
          title: 'Manglish Tokenizer Fertility & Imbalanced Threshold Simulator',
          subtitle:
            'Jump directly into MLOps Lab Tab 3 to test Manglish BPE fragmentation, Macro-F1, and PR-AUC interactively',
          targetTrack: 'mlops',
        },
      ],
      codeComparisons: [
        {
          title: 'Accuracy Gate at 0.5 vs PR-AUC + Post-Weighted Calibration + Cost Threshold',
          language: 'python',
          badLabel: 'Weighted loss treated as calibrated 0.5 cutoff + Accuracy gate',
          badCode: `model = LGBMClassifier(class_weight="balanced", random_state=42)
model.fit(X_train, y_train)
preds = (model.predict_proba(X_val)[:, 1] >= 0.5).astype(int)
# Accuracy looks 94%+ while rare fraud Recall collapses or probabilities are wildly inflated!
assert accuracy_score(y_val, preds) >= 0.92`,
          goodLabel: 'Calibrate on held-out slice + optimize asymmetric cost threshold',
          goodCode: `from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import average_precision_score, brier_score_loss

base_model.fit(X_train, y_train)
# Calibrate on dedicated temporal calibration slice (X_cal, y_cal)
calibrator = CalibratedClassifierCV(FrozenEstimator(base_model), method="isotonic")
calibrator.fit(X_cal, y_cal)

probs = calibrator.predict_proba(X_test)[:, 1]
pr_auc = average_precision_score(y_test, probs)
brier = brier_score_loss(y_test, probs)

c_fp, c_fn = 2.0, 150.0  # $2 review cost vs $150 fraud loss
optimal_threshold = c_fp / (c_fp + c_fn)
flagged = probs >= optimal_threshold`,
          explanation:
            'Isolating calibration onto `X_cal` preserves honest probability estimates, while `c_fp / (c_fp + c_fn)` aligns alerts with real business loss rather than an arbitrary 0.5 cutoff.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Bayes-Optimal Threshold Derivation & Log-Odds Shift from Class Weights',
          summary:
            'Why `scale_pos_weight = w` shifts predicted log-odds by `ln(w)` and how cost weighting derives `t*`.',
          formula: 'Expected Loss(predict 1) = (1 - p) * C_FP <= p * C_FN  ==>  p >= C_FP / (C_FP + C_FN)',
          deepDive: [
            'If `C_FP = $5` (step-up OTP or manual queue) and `C_FN = $200` (fraud payout), flagging makes sense whenever `p >= 5 / 205 = 0.0244`.',
            'Remember that training with `scale_pos_weight = 10` inflates raw log-odds by `+ln(10) ~= +2.30`; either adjust log-odds analytically or fit Platt/Isotonic calibration before applying `t*`.',
          ],
        },
        {
          title: 'Why Manglish & Code-Switched Classes Suffer Higher Token & Slice Drift',
          summary:
            'Rare regional phrasing splits into high-entropy subwords and sits underrepresented in global cross-entropy.',
          deepDive: [
            'English-centric BPE splits `xleh` or `takde` into 2-char fragments, diluting token signal unless regional slices are explicitly audited in CI.',
            'Track per-slice Recall (e.g., `fraud_scam_security` and `manglish_code_switched`) alongside global Macro-F1 so majority categories cannot mask slice regressions.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-4-3-1',
          question:
            'On a 1.5% positive fraud dataset, why can ROC-AUC stay above 0.91 while Precision at operational thresholds sits at 0.14?',
          options: [
            {
              id: 'a',
              label: 'FPR divides false positives by the massive negative population (98.5%), hiding high FP volume relative to true positives.',
              explanation:
                'Correct! Precision divides TP by (TP + FP), directly exposing false-alarm noise against rare fraud counts where ROC-AUC stays optimistic.',
            },
            {
              id: 'b',
              label: 'ROC-AUC excludes false positives from its formula completely.',
              explanation: 'Incorrect: FPR = FP / (FP + TN) includes FP, just diluted by huge TN.',
            },
            {
              id: 'c',
              label: 'PR-AUC ignores threshold sweeps and only evaluates at 0.5.',
              explanation: 'Incorrect: PR-AUC integrates across all probability thresholds.',
            },
            {
              id: 'd',
              label: 'Isotonic calibration permanently locks Precision to 1.0.',
              explanation: 'Incorrect: calibration aligns probabilities without altering rank order or eliminating errors.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-3-2',
          question:
            'A manual review costs $4 (`C_FP = 4`) while a missed fraud transaction costs $196 (`C_FN = 196`). Given calibrated probabilities, what is the Bayes-optimal decision threshold?',
          options: [
            { id: 'a', label: '0.50', explanation: 'Incorrect: 0.50 assumes equal FP and FN costs.' },
            {
              id: 'b',
              label: '0.02 (4 / (4 + 196))',
              explanation:
                'Correct! When missing a positive costs 49x more than a false alarm, expected cost is minimized at p >= 4 / 200 = 0.02.',
            },
            { id: 'c', label: '0.98', explanation: 'Incorrect: 0.98 would miss nearly all fraud.' },
            { id: 'd', label: '0.25', explanation: 'Incorrect: 0.25 ignores the 49:1 cost ratio.' },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-3-3',
          question:
            'What mistake happens if you fit `CalibratedClassifierCV` on the exact same training data used to train an overfit GBDT?',
          options: [
            {
              id: 'a',
              label: 'The calibrator learns from inflated in-sample scores and fails to correct overconfidence on unseen production traffic.',
              explanation:
                'Correct! Calibration must be fit on held-out calibration folds or a separate chronological slice.',
            },
            {
              id: 'b',
              label: 'Brier score drops below zero.',
              explanation: 'Incorrect: squared error Brier score is always >= 0.',
            },
            {
              id: 'c',
              label: 'LightGBM turns off categorical split support.',
              explanation: 'Incorrect: calibration wraps post-fit probabilities only.',
            },
            {
              id: 'd',
              label: 'Macro-F1 equals Accuracy automatically.',
              explanation: 'Incorrect: Macro-F1 remains unweighted per-class average.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-02', 'fc-mlops-09'],
      relatedDrillIds: ['mlops-manglish-macro-f1'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-4-4',
      actId: 'act-4',
      number: '4.4',
      title: 'Feature Stores & Point-in-Time Joins — Feast & Vertex AI Feature Store',
      subtitle:
        'ASOF JOIN temporal semantics, eliminating offline/online training-serving skew, and local Feast vs Vertex AI Feature Store',
      estimatedMinutes: 25,
      professions: ['mlops', 'de', 'gcp'],
      painFirst: {
        headline: 'Python Training Script Uses Pandas Merge; Java/Go API Computes Different Rolling Windows Live',
        scenario:
          'Offline training joins the latest user summary snapshot to historical labels (leaking future account freezes), while the live API computes 24h failed login counts using local timezone midnight instead of UTC sliding windows.',
        failureCost:
          'Double failure: leaked offline validation hides weak signals AND training-serving skew degrades real-time scoring accuracy.',
      },
      sections: [
        {
          heading: 'Point-in-Time ASOF JOIN Semantics & TTL Guards',
          paragraphs: [
            'A feature store solves two distinct failure modes: historical correctness (Point-in-Time joins) and serving parity (single feature definition materialized to both offline and online stores).',
            'Given an entity table `(entity_id, event_timestamp)` and feature history `(entity_id, feature_ts, event_values)`, a Point-in-Time `ASOF JOIN` selects the most recent feature record satisfying `feature_ts <= event_timestamp` AND `event_timestamp - feature_ts <= ttl`.',
            'Any join omitting `feature_ts <= event_timestamp` pulls tomorrow’s feature mutations back into yesterday’s training rows; omitting TTL lets 2-year-stale stale metrics impersonate fresh activity.',
          ],
          bullets: [
            'In SQL/DuckDB: `SELECT ... FROM labels l ASOF JOIN features f ON l.user_id = f.user_id AND l.event_ts >= f.feature_ts`.',
            'In Feast: `store.get_historical_features(entity_df=labels_df, features=[...])` enforces ASOF + TTL automatically.',
          ],
          takeaway:
            'Point-in-time joins require BOTH an upper time bound (`feature_ts <= event_ts`) and a staleness TTL floor.',
        },
        {
          heading: 'Eliminating Training-Serving Skew Across Offline & Online Stores',
          paragraphs: [
            'Offline training reads wide columnar history from DuckDB/Parquet or BigQuery; online inference needs sub-10ms key-value lookups by `entity_id` from Redis or Bigtable.',
            'When the batch backfill pipeline writes features into the offline store AND the exact same `FeatureView` logic materializes the latest value per entity into the online store (`feast materialize-incremental`), training and serving consume identical computed values rather than two divergent SQL/Python re-implementations.',
          ],
          takeaway:
            'Never compute the same windowed feature twice in two different languages; materialize once from shared definitions.',
        },
        {
          heading: 'Local Feast Stack vs GCP Vertex AI Feature Store',
          paragraphs: [
            'Locally, Feast pairs DuckDB/Parquet (offline store) with Redis or SQLite (online store) inside Docker Compose for $0. Everything works identically offline and in CI.',
            'On GCP, Vertex AI Feature Store pairs BigQuery tables/views (historical PIT offline source) with Bigtable or Optimized online serving endpoints synced via BigQuery materialized schedules. Beware the fixed hourly baseline of online serving nodes on small budgets.',
          ],
          takeaway:
            'Prototype Feast locally with DuckDB + Redis first; enable Vertex online serving nodes only when live multi-region SLAs demand it.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-4-4-feature-store',
          title: 'Offline-to-Online Feature Materialization & PIT Flow',
          subtitle:
            'Shared FeatureView definitions feeding historical ASOF joins and low-latency online inference without skew',
          nodes: [
            {
              id: 'event-stream',
              label: 'Raw Feature Events',
              sublabel: 'user_id + feature_ts',
              lane: 0,
              badge: 'Source',
              accent: 'blue',
              detail:
                'Append-only user transaction counters and behavioral events stamped with creation time.',
            },
            {
              id: 'offline-store',
              label: 'Offline Feature Store',
              sublabel: 'Parquet/DuckDB or BQ',
              lane: 0,
              badge: 'Historical',
              gcpService: 'BigQuery',
              accent: 'orange',
              detail:
                'Columnar append history partitioned by date for cheap historical time-travel lookups.',
            },
            {
              id: 'asof-join',
              label: 'ASOF PIT Join + TTL',
              sublabel: 'feature_ts <= event_ts',
              lane: 1,
              badge: 'No Leakage',
              accent: 'green',
              detail:
                'Pairs each training label timestamp exclusively with features already known at that exact instant.',
            },
            {
              id: 'materialize',
              label: 'Incremental Materialize',
              sublabel: 'Latest valid state -> Online',
              lane: 1,
              badge: 'Sync Job',
              accent: 'purple',
              detail:
                'Shared FeatureView materializes latest window per entity into the online key-value store.',
            },
            {
              id: 'online-store',
              label: 'Online KV Store',
              sublabel: 'Redis or Vertex Online',
              lane: 2,
              badge: '<5ms Lookup',
              gcpService: 'Vertex FS',
              accent: 'yellow',
              detail:
                'Stores only the latest feature vector per entity key for single-digit millisecond API fetches.',
            },
            {
              id: 'live-api',
              label: 'FastAPI / ONNX Scorer',
              sublabel: 'Zero skew vs training',
              lane: 2,
              badge: 'Serving',
              accent: 'green',
              detail:
                'Fetches online vector + evaluates ONNX graph with identical feature semantics used at training time.',
            },
          ],
          edges: [
            { from: 'event-stream', to: 'offline-store', label: 'Append Parquet/BQ', animated: true },
            { from: 'offline-store', to: 'asof-join', label: 'ASOF <= label_ts', animated: true },
            { from: 'offline-store', to: 'materialize', label: 'Shared FeatureView', animated: true },
            { from: 'materialize', to: 'online-store', label: 'Upsert latest', animated: true },
            { from: 'online-store', to: 'live-api', label: 'get_online_features', animated: true },
            { from: 'asof-join', to: 'live-api', label: 'Parity contract', dashed: true },
          ],
          steps: [
            {
              title: '1. Land Timestamped Feature History',
              activeNodeIds: ['event-stream', 'offline-store'],
              activeEdgeIndices: [0],
              caption:
                'Write immutable feature records with explicit `feature_ts` into Parquet/DuckDB or BigQuery.',
            },
            {
              title: '2. Build Leakage-Free Training Sets via ASOF Join',
              activeNodeIds: ['offline-store', 'asof-join'],
              activeEdgeIndices: [1],
              caption:
                'Historical training queries enforce `feature_ts <= label_ts` and TTL limits so future updates never leak.',
            },
            {
              title: '3. Materialize Latest Snapshots to Online Store',
              activeNodeIds: ['offline-store', 'materialize', 'online-store'],
              activeEdgeIndices: [2, 3],
              caption:
                'The same FeatureView definition upserts the newest valid values per entity into Redis or Vertex Online Store.',
            },
            {
              title: '4. Score Live Traffic with Zero Skew',
              activeNodeIds: ['online-store', 'live-api', 'asof-join'],
              activeEdgeIndices: [4, 5],
              caption:
                'Serving reads sub-5ms online vectors guaranteed to match the training distribution contract.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Leaky Plain Merge vs DuckDB ASOF Point-in-Time Join + Feast Contract',
          language: 'python',
          badLabel: 'Naive merge joins future post-chargeback features onto earlier labels',
          badCode: `# BUG: Joins latest row per user_id regardless of timestamp!
train_df = labels_df.merge(
    features_df.sort_values("feature_ts").drop_duplicates("user_id", keep="last"),
    on="user_id",
    how="left",
)`,
          goodLabel: 'DuckDB ASOF JOIN enforcing feature_ts <= event_ts within 24h TTL',
          goodCode: `import duckdb

pit_df = duckdb.sql("""
    SELECT
        l.user_id,
        l.event_ts,
        l.is_fraud,
        f.feature_ts,
        COALESCE(f.failed_tx_24h, 0) AS failed_tx_24h,
        COALESCE(f.velocity_1h, 0.0) AS velocity_1h
    FROM labels_df AS l
    ASOF LEFT JOIN features_df AS f
      ON l.user_id = f.user_id
     AND l.event_ts >= f.feature_ts
    WHERE f.feature_ts IS NULL
       OR l.event_ts - f.feature_ts <= INTERVAL '24 hours'
""").df()

assert (pit_df["feature_ts"].dropna() <= pit_df.loc[pit_df["feature_ts"].notna(), "event_ts"]).all()`,
          explanation:
            'DuckDB’s native `ASOF LEFT JOIN` matches each `event_ts` strictly against the newest feature snapshot at or before `event_ts`, and the TTL filter drops stale records older than 24 hours.',
        },
      ],
      internalsCallouts: [
        {
          title: 'How ASOF JOIN Executes in O(N log N) Without Quadratic Cross-Products',
          summary:
            'Naive inequality SQL joins (`l.event_ts >= f.feature_ts` + `ROW_NUMBER()`) blow up memory; ASOF binary-searches sorted entity timelines.',
          formula: 'f*(e, t) = argmax_{f.ts <= t AND (t - f.ts) <= TTL} f.ts',
          deepDive: [
            'Both DuckDB and BigQuery optimize sorted-time ASOF lookups cleanly when clustered by `(entity_id, feature_ts)`.',
            'If multiple feature updates share an identical timestamp, break ties deterministically with a secondary monotonic sequence ID (`lsn`) so backfills reproduce bit-for-bit.',
          ],
        },
        {
          title: 'Handling Cold-Start / Missing Online Features Gracefully',
          summary:
            'When an entity has no feature row within TTL, both offline ASOF LEFT JOIN and online lookups must impute identically.',
          deepDive: [
            'Never drop `NULL` left-joined entities silently in offline training (`INNER JOIN`), or your model never sees cold-start users that hit production daily!',
            'Encode missing-flag indicators or identical default zeros inside the serving/pipeline contract.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Feature Store', 'BigQuery', 'Cloud Storage'],
        pattern:
          'Store historical feature tables in partitioned BigQuery tables for ASOF SQL offline training and register FeatureViews backed by BigQuery sources when promoting from local Feast (DuckDB + Redis) to GCP.',
        creditGuardrail:
          'Vertex AI Feature Store online serving nodes (Bigtable or Optimized endpoints) incur ~$95+/mo fixed hourly billing even at 0 QPS. Develop locally with Feast + Redis + DuckDB ($0) and delete online feature-store nodes immediately after cloud integration tests.',
      },
      quiz: [
        {
          id: 'q-4-4-1',
          question:
            'In a Point-in-Time feature join for a label timestamp `T = 10:00`, two feature rows exist for `user-881` at `09:00` and `12:00`. Which must be joined?',
          options: [
            {
              id: 'a',
              label: 'The `12:00` row because it is the most complete recent value.',
              explanation: 'Incorrect: `12:00 > 10:00` leaks future post-event state into training.',
            },
            {
              id: 'b',
              label: 'The `09:00` row because it satisfies `feature_ts <= label_ts` within TTL.',
              explanation:
                'Correct! Point-in-time ASOF joins only expose feature values that already existed at or before the label timestamp.',
            },
            {
              id: 'c',
              label: 'The average of `09:00` and `12:00`.',
              explanation: 'Incorrect: averaging still leaks the `12:00` future signal.',
            },
            {
              id: 'd',
              label: 'Drop `user-881` completely.',
              explanation: 'Incorrect: valid pre-decision history exists at `09:00`.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-4-2',
          question:
            'Why use `ASOF LEFT JOIN` instead of `INNER JOIN` when building historical training sets with a 24h TTL?',
          options: [
            {
              id: 'a',
              label: 'INNER JOIN silently drops new cold-start users who had zero prior history, creating sample selection bias vs live traffic.',
              explanation:
                'Correct! Live serving receives brand-new users with empty feature histories; LEFT JOIN preserves them for consistent fallback imputation.',
            },
            {
              id: 'b',
              label: 'DuckDB does not support INNER JOIN on Parquet files.',
              explanation: 'Incorrect: DuckDB supports full SQL joins.',
            },
            {
              id: 'c',
              label: 'LEFT JOIN automatically creates a Redis cluster.',
              explanation: 'Incorrect: materialization populates Redis separately.',
            },
            {
              id: 'd',
              label: 'ASOF LEFT JOIN removes the need for `feature_ts` columns.',
              explanation: 'Incorrect: ASOF joins explicitly depend on ordered timestamp columns.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-4-3',
          question:
            'What is the biggest $300 GCP trial credit trap when practicing Vertex AI Feature Store?',
          options: [
            {
              id: 'a',
              label: 'Running a BigQuery ASOF query under 1 TB/month.',
              explanation: 'Incorrect: BigQuery grants 1 TB/month of Always Free query scan.',
            },
            {
              id: 'b',
              label: 'Leaving an always-on online serving node provisioned 24/7 (~$95+/mo fixed baseline) for a low-QPS lab.',
              explanation:
                'Correct! Online serving nodes bill hourly whether idle or busy; use local Redis + Feast ($0) for daily iteration.',
            },
            {
              id: 'c',
              label: 'Storing 2 GB of Parquet files in Cloud Storage.',
              explanation: 'Incorrect: 5 GB Standard US storage is Always Free.',
            },
            {
              id: 'd',
              label: 'Defining feature names longer than 12 characters.',
              explanation: 'Incorrect: naming length does not affect billing.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-01', 'fc-mlops-03', 'fc-gcp-08'],
      relatedDrillIds: ['mlops-feast-pit-leakage'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'mlops',
    },
    {
      id: 'ch-4-5',
      actId: 'act-4',
      number: '4.5',
      title: 'Experiment Tracking, Data Lineage & Registries — MLflow & Vertex AI Pipelines (KFP v2)',
      subtitle:
        'Immutable git-SHA + dataset-hash lineage, model signatures, alias promotion, and KFP v2 caching discipline',
      estimatedMinutes: 25,
      professions: ['mlops', 'gcp', 'git'],
      painFirst: {
        headline: 'Friday’s Production Model Regresses — Nobody Knows Which CSV Snapshot or Commit Built It',
        scenario:
          'A team overwrote `train_v2.parquet` in place, ran `model.fit()` from an uncommitted dirty notebook, and overwrote `prod_model.pkl` on GCS. When Monday’s fraud false positives spike, rolling back is guesswork.',
        failureCost:
          'Zero auditability, inability to reproduce last week’s stable baseline, and prolonged production degradation.',
      },
      sections: [
        {
          heading: 'Four-Tuple Reproducibility: Code, Data, Params & Environment',
          paragraphs: [
            'Logging `accuracy=0.91` alone is useless for operations. Every registered model run must record four immutable coordinates: exact `git_sha` (plus dirty-tree check), cryptographic `dataset_sha256` (or Lakehouse snapshot ID), hyperparameters + random seeds, and serving package lockfile hash.',
            'Locally, MLflow tracks runs against SQLite or Postgres plus local artifact storage (`mlruns/`) at $0 with full lineage comparison across runs.',
          ],
          bullets: [
            'Fail production promotion if `git status --porcelain` was dirty during training.',
            'Log confusion matrices, calibrated threshold curves, and slice metrics (e.g., Manglish recall) as structured run artifacts.',
          ],
          takeaway:
            'If you cannot reconstruct the exact git commit, dataset hash, and dependency lockfile from a model ID, it is not production-ready.',
        },
        {
          heading: 'Model Signatures & Alias-Based Promotion (challenger -> champion)',
          paragraphs: [
            'Model Registry stages ("Staging", "Production") gave way in modern MLflow 2.9+ and Vertex AI Model Registry to immutable numeric versions (`v1`, `v2`, `v3`) paired with mutable named aliases (`challenger`, `champion`, `rollback`).',
            'Enforce an explicit Model Signature (`infer_signature` or `Schema` JSON) describing input column names, nullable rules, and exact float32/int64 dtypes so upstream schema drift fails loudly at validation time instead of silently passing shifted columns into trees.',
          ],
          takeaway:
            'Promote models by moving aliases over immutable registry versions, never by overwriting files in place.',
        },
        {
          heading: 'Vertex AI Pipelines (KFP v2) Component Caching & Credit Discipline',
          paragraphs: [
            'Kubeflow Pipelines v2 (`kfp.dsl`) compiled to JSON and executed on Vertex AI Pipelines orchestrates typed DAG components (`Dataset`, `Model`, `Metrics`) with automatic Cloud Storage artifact lineage and Vertex Model Registry registration.',
            'Vertex AI Pipelines bills only $0.03 orchestration per run plus the underlying component VMs. Keep `enable_caching=True` (default in KFP v2) so iterating on downstream training or evaluation steps reuses cached feature-prep outputs instead of re-paying BigQuery/VM compute.',
          ],
          takeaway:
            'Enable KFP v2 component caching, isolate GPU compute to training components only, and promote via registry aliases.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-4-5-lineage-registry',
          title: 'Experiment Lineage -> Registry Signature -> KFP v2 Promotion Flow',
          subtitle:
            'Reproducible 4-tuple tracking, cached KFP v2 DAG steps, signature validation, and champion/challenger aliases',
          nodes: [
            {
              id: 'git-data',
              label: 'Git SHA + Data Hash',
              sublabel: 'Commit + Parquet sha256',
              lane: 0,
              badge: 'Lineage',
              accent: 'blue',
              detail:
                'Pins exact source code commit and cryptographic dataset digest before training executes.',
            },
            {
              id: 'kfp-prep',
              label: 'KFP v2 Prep Component',
              sublabel: 'enable_caching=True (CPU)',
              lane: 0,
              badge: 'Cached Step',
              gcpService: 'Vertex Pipe',
              accent: 'orange',
              detail:
                'Runs PIT join and split generation on cheap CPU VM; future runs hit cache when inputs match.',
            },
            {
              id: 'train-track',
              label: 'Train + MLflow Log',
              sublabel: 'Params, PR-AUC, ONNX',
              lane: 1,
              badge: 'Tracked',
              gcpService: 'GCS',
              accent: 'purple',
              detail:
                'Logs deterministic seeds, slice metrics, calibration curve, and ONNX artifact to GCS/MLflow.',
            },
            {
              id: 'sig-check',
              label: 'Signature & Gate Check',
              sublabel: 'Schema + Slice Recall >= min',
              lane: 1,
              badge: 'Eval Gate',
              accent: 'yellow',
              detail:
                'Validates strict input tensor schema and refuses promotion if critical slice metrics regress.',
            },
            {
              id: 'registry-ver',
              label: 'Model Registry v4',
              sublabel: 'Immutable artifact version',
              lane: 2,
              badge: 'Immutable',
              gcpService: 'Vertex Reg',
              accent: 'green',
              detail:
                'Stores immutable versioned weights + metadata linked to parent experiment run and dataset hash.',
            },
            {
              id: 'alias-swap',
              label: 'Alias: champion -> v4',
              sublabel: 'Atomic alias pointer',
              lane: 2,
              badge: 'Promote',
              accent: 'green',
              detail:
                'Moves champion alias onto v4 (while preserving v3 for instant alias rollback if needed).',
            },
          ],
          edges: [
            { from: 'git-data', to: 'kfp-prep', label: 'Inputs + SHA', animated: true },
            { from: 'kfp-prep', to: 'train-track', label: 'Cached Dataset', animated: true },
            { from: 'train-track', to: 'sig-check', label: 'Metrics + ONNX', animated: true },
            { from: 'sig-check', to: 'registry-ver', label: 'Pass -> Register', animated: true },
            { from: 'registry-ver', to: 'alias-swap', label: 'Set alias', animated: true },
            { from: 'git-data', to: 'registry-ver', label: 'Audit trace', dashed: true },
          ],
          steps: [
            {
              title: '1. Stamp Code & Data Provenance',
              activeNodeIds: ['git-data', 'kfp-prep'],
              activeEdgeIndices: [0],
              caption:
                'Record git commit SHA and Parquet/BigQuery snapshot hash; KFP v2 skips prep recomputation on cache hits.',
            },
            {
              title: '2. Log Metrics, Calibration & ONNX Artifact',
              activeNodeIds: ['kfp-prep', 'train-track'],
              activeEdgeIndices: [1],
              caption:
                'Log deterministic training seeds, PR-AUC, Brier score, and exported ONNX binary in MLflow / GCS.',
            },
            {
              title: '3. Gate on Signature & Rare-Class Slices',
              activeNodeIds: ['train-track', 'sig-check'],
              activeEdgeIndices: [2],
              caption:
                'Verify strict input column types and confirm rare-class Recall beats the incumbent champion.',
            },
            {
              title: '4. Register Immutable Version & Move Alias',
              activeNodeIds: ['sig-check', 'registry-ver', 'alias-swap'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'Create immutable version v4 in Model Registry and atomically move the champion alias.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Ad-Hoc File Overwrite vs MLflow Lineage + Signature + Alias Promotion',
          language: 'python',
          badLabel: 'Overwrites production pickle without git SHA, data hash, or schema signature',
          badCode: `# BUG: Unversioned overwrite destroys rollback provenance!
model.fit(pd.read_parquet("data.parquet"), y)
joblib.dump(model, "gs://prod-bucket/models/fraud_latest.joblib")`,
          goodLabel: 'Log 4-tuple lineage, MLflow signature, and immutable alias promotion',
          goodCode: `import hashlib, subprocess
import mlflow
from mlflow import MlflowClient
from mlflow.models import infer_signature

git_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
data_sha = hashlib.sha256(open("data/train_pit.parquet", "rb").read()).hexdigest()

with mlflow.start_run(run_name=f"gbdt-{git_sha[:7]}") as run:
    mlflow.log_params({"git_sha": git_sha, "dataset_sha256": data_sha, "seed": 42})
    mlflow.log_metrics({"pr_auc": 0.892, "brier": 0.021, "macro_f1": 0.84})
    sig = infer_signature(X_val[:5], calibrator.predict_proba(X_val[:5]))
    mv = mlflow.onnx.log_model(onnx_model, artifact_path="model", signature=sig, registered_model_name="fraud_gbdt")

client = MlflowClient()
client.set_registered_model_alias("fraud_gbdt", "champion", mv.version)`,
          explanation:
            'Every promoted version traces deterministically back to `git_sha` and `dataset_sha256`, validates input types via `signature`, and allows zero-downtime rollback by moving the `champion` alias.',
        },
      ],
      internalsCallouts: [
        {
          title: 'How KFP v2 Cache Keys Invalidate Safely Across Code & Input Changes',
          summary:
            'KFP v2 hashes component container image URI, command args, parameter values, and upstream artifact URIs.',
          deepDive: [
            'Passing `dataset_sha256` or snapshot timestamps as an explicit component input ensures cache invalidation whenever data updates, without forcing manual `enable_caching=False`.',
            'Never mutate files at a fixed path inside GCS without changing the artifact URI or metadata hash—stale caches silently reuse old feature tables.',
          ],
        },
        {
          title: 'MLflow `Model.load_input_example` & Serving Contract Testing',
          summary:
            'Logging an `input_example` alongside `signature` allows CI to run `mlflow.models.predict` smoke checks before deployment.',
          deepDive: [
            'Schema validation catches renamed columns, string-encoded booleans, and unexpected `NaN` columns in integer fields prior to container builds.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Pipelines (KFP v2)', 'Vertex AI Model Registry', 'Cloud Storage'],
        pattern:
          'Compile KFP v2 (`@dsl.component` + `@dsl.pipeline`) locally, validate component unit logic offline, and trigger Vertex AI Pipelines only for verified releases registering immutable versions into Vertex AI Model Registry.',
        creditGuardrail:
          'Vertex AI Pipelines charges $0.03 per run plus underlying Compute Engine VMs. Keep `enable_caching=True`, use `e2-standard-4` CPU machines for data prep and tabular GBDTs (avoid GPUs on tabular trees), and set GCS lifecycle rules on intermediate pipeline artifacts.',
      },
      quiz: [
        {
          id: 'q-4-5-1',
          question:
            'Which set of metadata constitutes the minimum 4-tuple needed to reproduce an ML experiment run months later?',
          options: [
            {
              id: 'a',
              label: 'Git commit SHA, dataset snapshot hash, hyperparameters/seeds, and locked runtime environment.',
              explanation:
                'Correct! All four coordinates are required to reconstruct identical splits, code, randomness, and library numerics.',
            },
            {
              id: 'b',
              label: 'Accuracy score, hostname, author name, and wall-clock time.',
              explanation: 'Incorrect: none of these let you rebuild the exact artifact.',
            },
            {
              id: 'c',
              label: 'Only the `.onnx` binary file.',
              explanation: 'Incorrect: `.onnx` stores inference weights, not how data/splits/code produced them.',
            },
            {
              id: 'd',
              label: 'Cloud Storage bucket name and IAM role.',
              explanation: 'Incorrect: bucket locations alone do not preserve mutable overwrite provenance.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-5-2',
          question:
            'Why do modern MLflow and Vertex AI Model Registries favor immutable numeric versions plus mutable aliases (`champion`, `challenger`)?',
          options: [
            {
              id: 'a',
              label: 'Aliases allow atomic promotion and instant rollback without mutating or deleting historical model artifacts.',
              explanation:
                'Correct! Moving `champion` from `v4` back to `v3` takes milliseconds while keeping `v4` intact for postmortem debugging.',
            },
            {
              id: 'b',
              label: 'Aliases encrypt model weights automatically with AES-256.',
              explanation: 'Incorrect: aliases are registry pointers, not encryption.',
            },
            {
              id: 'c',
              label: 'Numeric versions cannot store ONNX files.',
              explanation: 'Incorrect: versions store any serialized model format.',
            },
            {
              id: 'd',
              label: 'Aliases bypass signature checks in production.',
              explanation: 'Incorrect: signatures stay attached to each immutable version.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-5-3',
          question:
            'How does `enable_caching=True` in Vertex AI Pipelines (KFP v2) save $300 GCP trial credits during pipeline iteration?',
          options: [
            {
              id: 'a',
              label: 'Unchanged upstream prep/split steps reuse previously materialized GCS outputs instead of re-provisioning VMs and re-scanning BigQuery.',
              explanation:
                'Correct! Caching isolates re-execution strictly to modified components and downstream steps.',
            },
            {
              id: 'b',
              label: 'It waives all GPU VM charges across Vertex AI Endpoints.',
              explanation: 'Incorrect: online endpoints bill independently per VM/GPU hour.',
            },
            {
              id: 'c',
              label: 'It shrinks Docker container images by 90%.',
              explanation: 'Incorrect: caching skips DAG step execution, not image sizes.',
            },
            {
              id: 'd',
              label: 'It converts Python tasks automatically into BigQuery SQL.',
              explanation: 'Incorrect: Python components still run in containers when cache misses occur.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-06', 'fc-gcp-09'],
      relatedDrillIds: ['mlops-feast-pit-leakage', 'gcp-vertex-idle-l4-burn'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'mlops',
    },
  ],
};

export const CAPSTONE_4: CapstoneDefinition = {
  id: 'cap-04',
  actId: 'act-4',
  title: 'Capstone 4: Leakage-Free PIT Pipeline, Calibrated GBDT & Lineage Bundle',
  mode: 'solo',
  difficulty: 'advanced',
  estimatedHours: '6-8 hours',
  summary:
    'Build a 100% offline reproducible ML pipeline: DuckDB/Feast Point-in-Time ASOF feature joins with temporal embargo splits, deterministic LightGBM/XGBoost training + ONNX parity tests, probability calibration + cost-weighted thresholds, and MLflow/Vertex-ready lineage artifacts.',
  asmodeusScaffoldCmd: 'asmodeus new cap-04-pit-gbdt --flavor python-hex',
  gcpOptionalExtension:
    'Optional GCP extension: compile your KFP v2 pipeline spec JSON (`kfp.compiler.Compiler().compile(...)`) locally ($0) and optionally run ONE cached Vertex AI Pipelines execution (~$0.05) using partitioned BigQuery sources without leaving any Vertex Feature Store online serving node or GPU endpoint alive.',
  gitRequirements: [
    'Initialize a clean repository (`main` protected workflow via feature branches `feat/...`, `fix/...`) with Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`).',
    'Never commit `.env`, `mlruns/`, large raw datasets, or `.pyc`/`__pycache__/` artifacts (`.gitignore` enforced).',
    'Create an annotated milestone tag (`git tag -a v0.4.0 -m "capstone 4 submission"`) on the final tested `main` commit.',
    'Run `python3 capstones/tools/git_audit.py <repo_path> --json --require-tag --max-direct-main 2` and pass with zero hygiene errors.',
  ],
  acceptanceCriteria: [
    'Point-in-Time feature join module (`ASOF JOIN` via DuckDB or Feast `get_historical_features`) enforces `feature_ts <= event_ts` within configurable TTL, proven by an automated pytest leakage test that fails on future timestamps.',
    'Chronological train/calibration/validation/test split includes an explicit maturity embargo and fits `ColumnTransformer` preprocessing exclusively on `X_train`.',
    'Deterministic GBDT trainer (LightGBM or XGBoost) uses pinned seeds, temporal early stopping, exports `.onnx`, and passes `np.allclose(..., atol=1e-5)` parity verification in pytest.',
    'Evaluation module computes PR-AUC, Macro-F1, Brier calibration before/after Platt/Isotonic calibration on `X_cal`, and selects Bayes-optimal threshold `C_FP / (C_FP + C_FN)` rather than hardcoded `0.5`.',
    'Lineage artifact (`artifacts/lineage_manifest.json` or MLflow local run + optional KFP v2 compiled `pipeline.json`) logs `git_sha`, `dataset_sha256`, model signature JSON, hyperparams, and registry alias metadata.',
  ],
  rubric: [
    {
      id: 'pit-leakage-pipeline',
      label: 'PIT Feature Join & Leakage-Free Splits',
      maxScore: 25,
      description:
        'Verified ASOF feature join (`feature_ts <= event_ts` + TTL), chronological cutoff with embargo, and train-only sklearn Pipeline fitting backed by adversarial pytest leakage tests.',
    },
    {
      id: 'gbdt-reproducibility-onnx',
      label: 'Deterministic GBDT & ONNX Parity',
      maxScore: 25,
      description:
        'Pinned seeds, temporal early stopping, bounded tree complexity, valid ONNX export, and automated `onnxruntime` numerical parity tests (`atol <= 1e-5`).',
    },
    {
      id: 'imbalanced-eval-calibration',
      label: 'Imbalanced Eval, Calibration & Cost Threshold',
      maxScore: 20,
      description:
        'Reports PR-AUC, Macro-F1, rare-class slice Recall, Brier score improvement via calibration on `X_cal`, and explicit asymmetric cost threshold `C_FP / (C_FP + C_FN)`.',
    },
    {
      id: 'lineage-mlflow-vertex',
      label: 'Experiment Lineage, Signatures & Registry Spec',
      maxScore: 15,
      description:
        'Logs git SHA, dataset SHA-256, input schema signature, and alias promotion metadata (MLflow local tracking and/or KFP v2 compiled JSON).',
    },
    {
      id: 'git-hygiene-testing',
      label: 'Git Audit, Conventional Commits & Tests',
      maxScore: 15,
      description:
        'Passes `git_audit.py --require-tag --max-direct-main 2` cleanly, follows branch/Conventional Commit discipline, and delivers passing pytest suite.',
    },
  ],
  localSimCommand:
    'mkdir -p ~/beelzebub-capstones/cap-04 && git -C ~/beelzebub-capstones/cap-04 init -b main',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-04-pit-gbdt`) with branch protection requiring pull requests on `main`.',
    'Develop PIT join, deterministic GBDT + ONNX export, and calibration/eval modules across feature branches (`feat/pit-join`, `feat/gbdt-onnx`, `feat/eval-lineage`).',
    'Ensure GitHub Actions or local `pytest` executes leakage traps, ONNX parity assertions, and calibration checks before merging each PR.',
    'Tag the completed `main` release (`git tag -a v0.4.0 -m "capstone 4 complete"`), run `git_audit.py --json --require-tag`, and feed the output to the Solo AI Grader.',
  ],
  graderPrompt: `You are the strict Staff MLOps Grader evaluating Beelzebub Capstone 4 (cap-04).
Inspect the learner's repository, pytest results, lineage artifacts, and GIT_AUDIT.json output.
Verify every rubric criterion below and return ONLY valid JSON matching CapstoneGradeRecord (no prose outside JSON unless wrapped in \`\`\`json):

Required JSON schema:
{
  "capstoneId": "cap-04",
  "mode": "solo",
  "graderAgent": "Staff MLOps Grader",
  "totalScore": <0-100 sum of rubricScores>,
  "maxScore": 100,
  "passed": <true if totalScore >= 75 and audit_passed == true>,
  "summary": "<concise 2-sentence engineering assessment>",
  "rubricScores": [
    {"criterionId": "pit-leakage-pipeline", "label": "PIT Feature Join & Leakage-Free Splits", "score": <0-25>, "maxScore": 25, "passed": <bool>, "notes": "..."},
    {"criterionId": "gbdt-reproducibility-onnx", "label": "Deterministic GBDT & ONNX Parity", "score": <0-25>, "maxScore": 25, "passed": <bool>, "notes": "..."},
    {"criterionId": "imbalanced-eval-calibration", "label": "Imbalanced Eval, Calibration & Cost Threshold", "score": <0-20>, "maxScore": 20, "passed": <bool>, "notes": "..."},
    {"criterionId": "lineage-mlflow-vertex", "label": "Experiment Lineage, Signatures & Registry Spec", "score": <0-15>, "maxScore": 15, "passed": <bool>, "notes": "..."},
    {"criterionId": "git-hygiene-testing", "label": "Git Audit, Conventional Commits & Tests", "score": <0-15>, "maxScore": 15, "passed": <bool>, "notes": "..."}
  ],
  "gitHygieneNotes": ["<observations from GIT_AUDIT.json>"],
  "revisionRequests": ["<specific actionable gaps if any, else []>"],
  "gradedAt": <current epoch ms integer>
}

Deduction triggers:
- Pre-split scaling/imputation or missing embargo -> cap pit-leakage-pipeline at <= 12/25.
- Missing ONNX numerical parity test -> deduct 10 points from gbdt-reproducibility-onnx.
- Hardcoded 0.5 threshold or Accuracy-only gating -> cap imbalanced-eval-calibration at <= 8/20.
- GIT_AUDIT.json audit_passed == false or committed .env/mlruns artifacts -> cap git-hygiene-testing at <= 5/15 and set passed: false.`,
  specPath: 'capstones/cap-04/SPEC.md',
};
