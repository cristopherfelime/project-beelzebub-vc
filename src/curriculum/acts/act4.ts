import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_4: ActDefinition = {
  id: 'act-4',
  number: 4,
  title: 'Production ML, Feature Stores & Experiment Lineage',
  subtitle:
    'Leakage-free temporal splits, deterministic GBDTs, cost-weighted evaluation, point-in-time feature joins, MLflow/Vertex lineage, A/B experimentation & SHAP governance, and PyTorch/FSDP distributed training',
  accent: '#3b82f6',
  professions: ['mlops', 'de', 'gcp'],
  summary:
    'Acts 4-6 focus on Tabular MLE, MLOps, and Applied GenAI Systems: turn offline notebook experiments into leak-free, calibrated, reproducible production pipelines backed by sklearn Pipelines, DuckDB/Feast, ONNX, MLflow, Vertex AI, CUPED A/B gates, TreeSHAP governance, and the PyTorch/HuggingFace + DDP/FSDP training bridge.',
  prerequisites: [
    'Act 0: Engineering Bedrock & Solo Craft',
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
        'Tabular MLE scope, why random train_test_split cheats on event streams, pre-split imputation bugs, mixed-type ColumnTransformer Pipelines, and delayed-label embargoes',
      estimatedMinutes: 25,
      professions: ['mlops', 'de'],
      intuition: {
        analogy:
          'Grading a weather forecaster by shuffling next Friday\'s storm report into Monday\'s study notes -- random splits turn forward prediction into open-book interpolation.',
        plainEnglish:
          'Time-ordered transaction and churn logs drift monotonically, so always slice chronologically by `decision_timestamp` with a delayed-label embargo gap rather than random `train_test_split`. Fit both numeric and categorical transformers (`StandardScaler`, `SimpleImputer`, out-of-fold target encoding) inside one `ColumnTransformer` + `Pipeline` strictly on `X_train` to block preprocessing and Point-in-Time leakage, verify zero label leaks via shuffled-label permutation tests, and gate PR-AUC on future holdouts.',
        keyTermIds: ['pit-leakage', 'target-encoding', 'pr-auc', 'data-contract', 'parquet'],
      },
      painFirst: {
        headline: '0.98 Validation AUC Collapses to 0.53 in Production Week 1',
        scenario:
          'A fraud model trained on six months of wallet transactions scores 0.98 ROC-AUC in notebook validation using random 80/20 `train_test_split`, then triggers constant false declines and misses actual chargebacks on launch day.',
        failureCost:
          'Weeks of wasted engineering cycles, blocked legitimate customer payouts, and unbudgeted manual review queue overload.',
      },
      sections: [
        {
          heading: 'Track Scope & Three Silent Leakage Vectors in Tabular ML',
          paragraphs: [
            'Acts 4-6 center on **Tabular MLE + MLOps + Applied GenAI Systems** -- the highest-leverage production surface for fraud, risk, recommendation, and LLM platforms (with Chapter `4.7` bridging PyTorch `nn.Module`, `DataLoader`, AMP, and FSDP training invariants).',
            'Target leakage happens whenever training features encode outcomes that could only exist after the prediction moment (for example, `chargeback_status`, `ticket_closed_minutes`, or post-incident account freeze flags). Worked trace: on a 100,000-row wallet log spanning 365 days, suppose Q1-Q3 average ticket size is `$42` while a Q4 holiday attack wave drives fraud amounts to `$68` (shifting global mean to `$51` and global std from `18` to `34`). Calling `StandardScaler().fit_transform(df)` before slicing leaks that future Q4 mean/variance shift into regularized linear/neural models and breaks training-serving parity, while pre-split target encoding, post-event target leakage, or random temporal splitting across the Q4 wave artificially inflates validation ROC-AUC from `0.81` to `0.97`.',
            'Preprocessing leakage occurs when `StandardScaler`, `SimpleImputer`, target encoding, or SMOTE oversampling runs on the full DataFrame before splitting. Meanwhile, temporal and entity leakage arises when events from the same user or merchant appear on both sides of a random split, or when `ColumnTransformer` defaults to `remainder="drop"` and silently strips categorical columns if only `NUM_COLS` are listed.',
          ],
          bullets: [
            'Always define an explicit `decision_timestamp` matching exact inference-time availability.',
            'Audit every column with a "could I query this value 50ms before clicking Approve?" check.',
            'Wrap BOTH numeric and categorical transformers inside one `ColumnTransformer` + `Pipeline` fit strictly on `X_train`.',
          ],
          takeaway:
            'If a feature correlates suspiciously closely with the label or boosts AUC overnight, verify timestamp causality before celebrating.',
        },
        {
          heading: 'Why Random train_test_split Cheats on Time-Ordered Data',
          paragraphs: [
            'Financial transactions, churn behavior, and user slang drift monotonically over calendar time. Random shuffling mixes Tuesday afternoon rows (`14:10 UTC`, right after a compromised merchant went rogue) into training and Tuesday morning rows (`11:05 UTC`) into validation, turning forward forecasting into easy interpolation across a 3-hour gap.',
            'In production, you always train on `[t0, T_split]` and predict unseen future behavior on `[T_split + embargo, T_end]`. Rolling-origin expanding-window temporal CV (or `TimeSeriesSplit`) mirrors real deployment and measures true degradation across week-over-week distribution drift.',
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
            'Fraud labels and churn labels often take days or weeks to mature (`label_maturity_days = 7`). Consider a stolen card burst spanning Day 180 (`23:40`) through Day 182 (`04:15`): splitting cleanly at Day 181 `00:00` without an embargo leaks an active fraud ring whose Monday chargeback is already confirmed in train while Tuesday transactions sit in validation, AND lets a 7-day rolling velocity feature compute across the boundary.',
            'Insert an embargo gap at least as wide as your longest rolling feature window or label confirmation delay between `max(train_ts)` and `min(val_ts)`, run a shuffled-label permutation sanity check (`AUC` must collapse near `0.50`), and assert `train_df["event_ts"].max() + embargo <= val_df["event_ts"].min()` in CI.',
          ],
          takeaway:
            'Temporal cutoffs + mixed-type Pipeline isolation + maturity embargoes eliminate optimistic offline scores before a single model registers.',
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
              sublabel: 'Num + Cat transforms train-only',
              lane: 1,
              badge: 'Train Only',
              accent: 'green',
              detail:
                'Learns medians, one-hot vocabularies, and scaling parameters strictly from training rows.',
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
              title: '2. Fit Mixed-Type Preprocessing Strictly on Train',
              activeNodeIds: ['embargo-gap', 'fit-pipeline'],
              activeEdgeIndices: [2],
              caption:
                'Numeric and categorical transformers compute medians, scalers, and encodings on X_train only inside an sklearn Pipeline.',
            },
            {
              title: '3. Transform Future Validation Blindly',
              activeNodeIds: ['time-cutoff', 'fit-pipeline', 'transform-val'],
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
          title: 'Pre-Split Scaling + Random Split vs Temporal Cutoff + Full Num/Cat Pipeline',
          language: 'python',
          badLabel: 'Leaks scaler stats, shuffles across time, and omits categoricals',
          badCode: `from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

# BUG 1: Fits scaler on ALL rows (future mean/variance leaks into linear/NN models & breaks serving parity!)
X_scaled = StandardScaler().fit_transform(df[NUM_COLS])

# BUG 2: Random shuffle mixes future user events into train & drops CAT_COLS!
X_train, X_val, y_train, y_val = train_test_split(
    X_scaled, df["is_fraud"], test_size=0.2, random_state=42
)`,
          goodLabel: 'Chronological embargo + ColumnTransformer (Num + Cat) in full Pipeline',
          goodCode: `from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

cutoff = pd.Timestamp("2026-09-01T00:00:00Z")
embargo = pd.Timedelta(days=7)

train_df = df[df["event_ts"] < cutoff]
val_df = df[df["event_ts"] >= cutoff + embargo]
assert train_df["event_ts"].max() + embargo <= val_df["event_ts"].min()

# ColumnTransformer defaults to remainder="drop" -- explicitly wire BOTH numeric and categorical columns!
preproc = ColumnTransformer(
    transformers=[
        ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), NUM_COLS),
        ("cat", Pipeline([("imp", SimpleImputer(strategy="most_frequent")), ("ohe", OneHotEncoder(handle_unknown="ignore"))]), CAT_COLS),
    ],
    remainder="drop",
)
clf_pipe = Pipeline([
    ("preproc", preproc),
    ("clf", HistGradientBoostingClassifier(random_state=42)),
])
clf_pipe.fit(train_df[NUM_COLS + CAT_COLS], train_df["is_fraud"])
val_probs = clf_pipe.predict_proba(val_df[NUM_COLS + CAT_COLS])[:, 1]`,
          explanation:
            'Cutting chronologically with a 7-day embargo, wiring both `NUM_COLS` and `CAT_COLS` inside `ColumnTransformer` (so `remainder="drop"` does not silently discard categoricals), and fitting the full `Pipeline` strictly on `train_df` prevents leakage and training-serving mismatch.',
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
      gcpNotes: {
        services: ['BigQuery', 'Vertex AI Workbench', 'Cloud Storage'],
        pattern:
          'Slice historical BigQuery or Parquet training snapshots strictly by UTC `event_timestamp` with a delayed-label embargo before extracting `X_train`/`X_val`, and fit preprocessing inside one reproducible sklearn `Pipeline`.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: develop temporal split validation and sklearn Pipelines locally on Parquet/DuckDB ($0), keep GCS snapshots inside the 5 GB Always Free `us-central1` tier, and never leave Vertex AI Workbench GPU notebooks running idle.',
        cloudCrosswalk: {
          aws: 'Amazon SageMaker Processing + Data Wrangler temporal splits on S3 Parquet',
          azure: 'Azure ML Data Assets + tabular pipeline preprocessing components on ADLS Gen2',
          altDataStack: 'DuckDB + Polars + scikit-learn ColumnTransformer/Pipeline + pytest temporal assertions',
        },
      },
      quiz: [
        {
          id: 'q-4-1-1',
          question:
            'Why does fitting `SimpleImputer` and `StandardScaler` on the full DataFrame before splitting contaminate evaluation?',
          codeSnippet: `X_imp = SimpleImputer(strategy="median").fit_transform(df[NUM_COLS])
X_sc = StandardScaler().fit_transform(X_imp)
X_train, X_val = X_sc[:8000], X_sc[8000:]`,
          options: [
            {
              id: 'a',
              label: 'StandardScaler caches batch statistics across rows and throws a ValueError if future validation samples contain unseen outliers.',
              explanation:
                'Incorrect: StandardScaler computes global mean and variance silently without raising errors on outliers.',
            },
            {
              id: 'b',
              label: 'Validation medians, means, and variances leak into training feature scaling, inflating offline scores.',
              explanation:
                'Correct! Pre-split transforms let future validation mean and variance shape training feature scaling (distorting regularized linear/neural models and breaking serving parity).',
            },
            {
              id: 'c',
              label: 'SimpleImputer converts integer counters into float64 columns only when called before chronological slicing.',
              explanation:
                'Incorrect: SimpleImputer outputs floating arrays regardless of when slicing occurs.',
            },
            {
              id: 'd',
              label: 'Fitting transformers before slicing prevents `OneHotEncoder` from assigning deterministic column indices.',
              explanation:
                'Incorrect: the issue here is statistical data leakage from `X_val` into `X_train`, not column index determinism.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-1-2',
          question:
            'What silent bug occurs in the `ColumnTransformer` pipeline below when `df` contains `NUM_COLS` plus `CAT_COLS` (`merchant_country`, `payment_rail`)?',
          codeSnippet: `preproc = ColumnTransformer([
    ("num", Pipeline([("imp", SimpleImputer()), ("sc", StandardScaler())]), NUM_COLS),
])
pipe = Pipeline([("preproc", preproc), ("clf", LGBMClassifier(random_state=42))])
pipe.fit(train_df[NUM_COLS + CAT_COLS], train_df["is_fraud"])`,
          options: [
            {
              id: 'a',
              label: 'ColumnTransformer automatically one-hot encodes every object column using sorted frequency buckets.',
              explanation:
                'Incorrect: ColumnTransformer never guesses encoders for unlisted columns.',
            },
            {
              id: 'b',
              label: 'Pipeline raises a KeyError at `fit()` time unless every column passed in the DataFrame appears in a transformer tuple.',
              explanation:
                'Incorrect: ColumnTransformer does not raise an error for unselected columns by default.',
            },
            {
              id: 'c',
              label: 'LightGBM intercepts the raw DataFrame before `preproc` and applies native categorical binning automatically.',
              explanation:
                'Incorrect: `pipe.fit` passes only `preproc.transform(...)` output to the estimator.',
            },
            {
              id: 'd',
              label: 'Default `remainder="drop"` silently discards `CAT_COLS`, so the classifier trains without categorical features.',
              explanation:
                'Correct! Unless `CAT_COLS` has an explicit transformer branch (or `remainder="passthrough"` is used appropriately), `ColumnTransformer` drops unlisted columns silently.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-1-3',
          question:
            'For timestamped fintech fraud transactions where chargebacks take up to 7 days to settle, which split strategy matches production?',
          options: [
            {
              id: 'a',
              label: 'Chronological cutoff with a >= 7-day embargo gap between train end and validation start.',
              explanation:
                'Correct! Forward-time splits with a maturity embargo avoid leaking ongoing fraud sequences or future drift.',
            },
            {
              id: 'b',
              label: 'Random 5-fold StratifiedKFold across all six months so positive fraud rates balance evenly per fold.',
              explanation:
                'Incorrect: random shuffling mixes future chargeback patterns into folds predicting earlier timestamps.',
            },
            {
              id: 'c',
              label: 'StratifiedGroupKFold grouped by `user_id` without sorting or cutting by `event_ts`.',
              explanation:
                'Incorrect: grouping by user still lets future merchant-wide fraud waves leak backward into past validation windows.',
            },
            {
              id: 'd',
              label: 'Apply SMOTE oversampling to the full dataset first, then split chronologically at midnight.',
              explanation:
                'Incorrect: pre-split SMOTE synthesizes neighbors across future and past boundaries, leaking validation structure.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-1-4',
          question:
            'How does naive global target encoding of `merchant_id` across the full training DataFrame cause overfitting even inside a chronological split?',
          options: [
            {
              id: 'a',
              label: 'It forces `StandardScaler` to center rare merchant IDs to negative infinities during inference.',
              explanation:
                'Incorrect: smoothed averages stay bounded between 0 and 1.',
            },
            {
              id: 'b',
              label: 'Global target encoding requires `OneHotEncoder` to double matrix dimensionality before splitting.',
              explanation:
                'Incorrect: target encoding outputs a single numeric column per categorical feature.',
            },
            {
              id: 'c',
              label: 'A row encodes its own label into the category average, letting trees memorize rare-ID targets.',
              explanation:
                'Correct! Without out-of-fold cross-fitting (`TargetEncoder(cv=5)`) or strictly causal backward means plus additive smoothing, in-row labels leak into the feature.',
            },
            {
              id: 'd',
              label: 'It converts numeric transaction amounts into unordered string hashes before tree splitting.',
              explanation:
                'Incorrect: target encoding only transforms categorical columns into smoothed target expectations.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-1-5',
          question:
            'You permute `y_train` randomly as a sanity check and validation ROC-AUC remains `0.74`. What does this prove?',
          options: [
            {
              id: 'a',
              label: 'Your ensemble regularized effectively and learned generalizable class priors despite label noise.',
              explanation:
                'Incorrect: random labels share zero true causal signal with future validation outcomes.',
            },
            {
              id: 'b',
              label: 'An ID, timestamp order, or post-event proxy in `X` leaked target structure across splits.',
              explanation:
                'Correct! With shuffled training labels, any validation metric meaningfully above random baseline (0.50 ROC-AUC) proves silent structural leakage.',
            },
            {
              id: 'c',
              label: 'Validation ROC-AUC should be replaced with overall Accuracy before tuning hyperparameters.',
              explanation:
                'Incorrect: metric choice does not explain why a model trained on noise predicts validation targets.',
            },
            {
              id: 'd',
              label: 'Adding more boosting trees (`n_estimators=2000`) is needed to converge under label permutation.',
              explanation:
                'Incorrect: fitting deeper or longer on shuffled labels cannot fix structural leakage.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-07'],
      relatedDrillIds: ['mlops-feast-pit-leakage'],
      relatedExercisePath: 'exercises/python',
      relatedIncidentPaths: ['incidents/inc-04-pit-leakage-ttl'],
      relatedDsaKatas: ['asof_binary_search'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'eval-pit',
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
      intuition: {
        analogy:
          'Baking the same sourdough recipe with a weighed gram scale and locked oven timer instead of scooping flour by eye -- every rerun and serving container must produce identical scores.',
        plainEnglish:
          'Match GBDT tree growth to data regime -- bounding LightGBM leaf-wise `num_leaves < 2^max_depth` alongside `min_child_samples`, pinning `deterministic=True` and `force_col_wise=True` against multi-thread float32 drift, and freezing explicit category vocabularies rather than re-inferring Pandas codes. Drive early stopping strictly on a temporal validation slice, export standalone ONNX graphs with `zipmap=False`, and assert `np.allclose(..., atol=1e-5)` parity in CI.',
        keyTermIds: ['gbdt', 'early-stopping', 'onnx', 'target-encoding', 'finops'],
      },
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
            'XGBoost (depth-wise / level-wise) grows every node at a given depth before descending (`max_depth`, `max_bin`), producing balanced trees that resist localized overfitting when `min_child_weight` and `reg_lambda` are tuned. At `max_depth = 6`, a full balanced binary tree caps at `2^6 = 64` leaves and `2^6 - 1 = 63` internal split nodes.',
            'LightGBM (leaf-wise / best-first) splits whichever leaf anywhere in the tree yields the largest loss reduction (`num_leaves`), training much faster on wide datasets. Because `num_leaves` operates globally across depths, leaving `num_leaves = 256` with `max_depth = -1` on 12,000 rows lets LightGBM grow a depth-24 asymmetric path isolating tiny 5-sample noisy clusters! Always bind `num_leaves < 2^(max_depth)` (for example `num_leaves = 31` with `max_depth = 6`) alongside `min_child_samples = 40`.',
            'CatBoost grows symmetric (oblivious) trees where every node at the same depth shares the exact same feature and split threshold (turning a depth-6 tree into a fast 6-bit comparison table), making inference branchless, cache-friendly, and strongly regularized out of the box.',
          ],
          bullets: [
            'LightGBM gotcha: default `num_leaves=31` with `max_depth=4` (`2^4 = 16`) silently caps leaves at 16, whereas `num_leaves=128` with `max_depth=-1` overfits small folds.',
            'For 10k-500k tabular rows with high-cardinality categoricals, CatBoost ordered target statistics often avoid manual encoding leakage.',
          ],
          takeaway:
            'Match growth strategy to data regime: bound `num_leaves < 2^(max_depth)` + `min_child_samples` in LightGBM, constrain `max_depth` in XGBoost, or exploit symmetric CatBoost trees.',
        },
        {
          heading: 'Native Categoricals vs Frozen Encodings & Early Stopping',
          paragraphs: [
            'One-hot encoding high-cardinality columns fragments sparse tree splits and explodes memory. Native categorical handling in LightGBM (`categorical_feature`) and CatBoost (`cat_features`) partitions categories by sorted gradient statistics -- provided category vocabularies are frozen consistently between training and inference. If training infers Pandas `category` integer codes (`{"MY": 0, "SG": 1, "TH": 2}`) dynamically and a serving batch lacks `"MY"`, re-casting `astype("category")` renumbers `"SG"` -> `0` and silently routes Singapore traffic down Malaysia tree branches!',
            'Freeze an explicit `OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)` or explicit ordered `CategoricalDtype` list (including `__UNK__`), and always pass a strictly future temporal validation slice to `early_stopping(stopping_rounds=50)` so boosting halts before memorizing stale noise.',
          ],
          takeaway:
            'Freeze explicit category vocabularies (never re-infer Pandas category codes at inference) and drive `early_stopping` exclusively from a temporal validation slice.',
        },
        {
          heading: 'Deterministic Seeds & Verified ONNX Export for Serving',
          paragraphs: [
            'True reproducibility requires pinning `random_state` / `seed`, `deterministic=True` and `force_col_wise=True` (in LightGBM so OpenMP thread reduction across `n_jobs=2` vs `n_jobs=16` never alters float32 histogram sums), `colsample_bytree` / `subsample` seeds, and exact wheel lockfiles.',
            'Exporting GBDTs to ONNX (`onnxmltools` / `skl2onnx` / built-in CatBoost `save_model(..., format="onnx")`) decouples serving from Python `lightgbm`/`xgboost` wheels, cutting cold start and achieving sub-millisecond scoring in FastAPI or Rust/Go services. Always pass `zipmap=False` directly to `onnxmltools.convert_lightgbm(...)` (or `options={id(model): {"zipmap": False}}` when using `skl2onnx.convert_sklearn(...)`) -- otherwise output `1` returns a Python `list[dict]` instead of a 2D NumPy matrix and crashes `probs[:, 1]` -- and assert `np.allclose(py_probs, onnx_probs, atol=1e-5)` so float64-to-float32 boundary flips near split thresholds are caught in CI.',
          ],
          takeaway:
            'A model build is only reproducible when `deterministic=True` + frozen categorical schema + `zipmap: False` ONNX parity assertions pass automatically.',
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
          goodLabel: 'Deterministic LightGBM + temporal early stopping + ONNX zipmap=False parity assertion',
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
onnx_model = convert_lightgbm(
    model,
    initial_types=[("features", FloatTensorType([None, X_train.shape[1]]))],
    zipmap=False,  # Direct kwarg in onnxmltools (use options={id(model): {"zipmap": False}} in skl2onnx.convert_sklearn)
)
sess = ort.InferenceSession(onnx_model.SerializeToString(), providers=["CPUExecutionProvider"])
onnx_probs = sess.run(None, {"features": X_val.astype(np.float32)})[1][:, 1]
py_probs = model.predict_proba(X_val)[:, 1]
assert np.allclose(py_probs, onnx_probs, atol=1e-5)`,
          explanation:
            'Pinning `deterministic=True`, `force_col_wise=True`, bounded `num_leaves`, temporal early stopping, `zipmap=False` directly in `onnxmltools.convert_lightgbm(...)` (vs `options={id(model): {"zipmap": False}}` in `skl2onnx.convert_sklearn(...)` so output 1 is a numeric 2D array rather than Python ZipMap dicts), and ONNX parity checks eliminates training-to-serving drift.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why LightGBM Leaf-Wise Growth Requires num_leaves < 2^max_depth',
          summary:
            'A full binary tree of depth d has 2^d leaves and 2^d - 1 internal split nodes; leaf-wise growth without depth/leaf caps isolates noisy outliers.',
          formula: 'max_balanced_leaves = 2^(max_depth)  |  internal_split_nodes = 2^(max_depth) - 1',
          deepDive: [
            'Level-wise XGBoost with `max_depth=6` creates up to `2^6 = 64` leaves symmetrically (with `63` internal splits); leaf-wise LightGBM with `num_leaves=64` and `max_depth=-1` can grow a depth-25 path on noisy tail clusters.',
            'Pairing `max_depth=6`, `num_leaves=31` (or `<= 48`, strictly below `64`), and `min_child_samples=40` gives leaf-wise speed while blocking single-sample memorization.',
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
      gcpNotes: {
        services: ['Vertex AI Training (Custom CPU Jobs)', 'Artifact Registry', 'Cloud Storage'],
        pattern:
          'Train deterministic LightGBM/XGBoost tabular models on CPU VMs (`e2-standard-4`), export verified `.onnx` bundles (`zipmap: False`) to GCS, and serve sub-10ms ONNX inference on scale-to-zero Cloud Run.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: tabular GBDTs train faster and cheaper on multi-core CPUs locally ($0) or short CPU jobs (`~$0.05/run`) than spinning up GPU VMs or 24/7 Vertex Endpoints.',
        cloudCrosswalk: {
          aws: 'Amazon SageMaker XGBoost/LightGBM Built-in + SageMaker Neo / ONNX Runtime on Lambda/Fargate',
          azure: 'Azure ML Tabular Training + ONNX Model Zoo / Azure Container Apps CPU serving',
          altDataStack: 'LightGBM / XGBoost / CatBoost + onnxmltools (zipmap: False) + onnxruntime',
        },
      },
      quiz: [
        {
          id: 'q-4-2-1',
          question:
            'Why does the ONNX inference snippet below crash at `[:, 1]` with `TypeError: list indices must be integers or slices, not tuple`?',
          codeSnippet: `onnx_model = convert_lightgbm(
    model,
    initial_types=[("features", FloatTensorType([None, n_cols]))],
)
sess = ort.InferenceSession(onnx_model.SerializeToString(), providers=["CPUExecutionProvider"])
probs = sess.run(None, {"features": X_val.astype(np.float32)})[1][:, 1]`,
          options: [
            {
              id: 'a',
              label: '`FloatTensorType([None, n_cols])` returns a sparse CSR matrix that requires `.toarray()` before indexing.',
              explanation:
                'Incorrect: input shape `[None, n_cols]` defines a dense tensor; the crash comes from the ZipMap output operator.',
            },
            {
              id: 'b',
              label: '`CPUExecutionProvider` drops class probability tensors and returns only predicted integer labels.',
              explanation:
                'Incorrect: output index `0` holds predicted labels while index `1` holds per-class probabilities.',
            },
            {
              id: 'c',
              label: 'Omitting `zipmap=False` in `convert_lightgbm` makes output `1` a list of dicts instead of an ndarray.',
              explanation:
                'Correct! `onnxmltools.convert_lightgbm(..., zipmap=False)` disables the ZipMap operator directly (whereas `skl2onnx.convert_sklearn` uses `options={id(model): {"zipmap": False}}`), returning a dense `(N, 2)` float array instead of `[{0: p0, 1: p1}, ...]`.',
            },
            {
              id: 'd',
              label: 'Passing `X_val.astype(np.float32)` truncates binary labels unless `Int64TensorType` is appended to outputs.',
              explanation:
                'Incorrect: casting input features to `float32` matches `FloatTensorType`; output 1 is a ZipMap dict list rather than a 2D array.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-2-2',
          question:
            'How many leaves and internal split nodes can a full balanced binary tree of `max_depth = 6` contain, and how should LightGBM `num_leaves` be set relative to that bound?',
          options: [
            {
              id: 'a',
              label: '`2^6 = 64` max leaves (`63` internal splits); keep `num_leaves < 64` (e.g., `31`) to curb overfitting.',
              explanation:
                'Correct! A depth-6 binary tree has `2^6 = 64` leaves and `2^6 - 1 = 63` internal splits; bounding `num_leaves` below `2^max_depth` prevents narrow jagged trees.',
            },
            {
              id: 'b',
              label: '`2^6 - 1 = 63` max leaves (`64` internal splits); set `num_leaves = 128` so leaf-wise splitting matches XGBoost.',
              explanation:
                'Incorrect: `2^d - 1` counts internal split nodes, not leaves, and `num_leaves=128` exceeds a depth-6 balanced tree.',
            },
            {
              id: 'c',
              label: '`6 * 2 = 12` max leaves (`11` internal splits); keep `num_leaves <= 12` whenever `deterministic=True` is set.',
              explanation:
                'Incorrect: binary tree leaves grow exponentially as `2^depth`, not linearly as `2 * depth`.',
            },
            {
              id: 'd',
              label: '`2^6 = 64` max leaves; set `max_depth = -1` alongside `num_leaves = 256` to ensure leaf-wise symmetry.',
              explanation:
                'Incorrect: unconstrained depth with `num_leaves=256` grows deep asymmetric paths that memorize small noisy pockets.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-2-3',
          question:
            'Even with `random_state=42`, why can LightGBM training on 2 vCPUs locally vs 16 vCPUs in CI still diverge slightly unless `deterministic=True` is set?',
          codeSnippet: `model = lgb.LGBMClassifier(
    n_estimators=800,
    max_depth=6,
    num_leaves=31,
    random_state=42,
    n_jobs=16,
)`,
          options: [
            {
              id: 'a',
              label: '`random_state=42` only seeds NumPy feature shuffling and ignores LightGBM tree split selection.',
              explanation:
                'Incorrect: `random_state` seeds bagging and feature subsampling inside LightGBM.',
            },
            {
              id: 'b',
              label: '`n_jobs=16` automatically turns off `early_stopping` callbacks in distributed histogram mode.',
              explanation:
                'Incorrect: multi-threaded `n_jobs` still runs `early_stopping` on validation metrics.',
            },
            {
              id: 'c',
              label: 'LightGBM switches from leaf-wise splitting to CatBoost oblivious trees whenever `n_jobs > 8`.',
              explanation:
                'Incorrect: `n_jobs` only controls parallel CPU threads, not tree growth algorithms.',
            },
            {
              id: 'd',
              label: 'Floating-point addition is non-associative across varying OpenMP thread reduction orders.',
              explanation:
                'Correct! Varying `n_jobs` changes float32 gradient histogram summation order; setting `deterministic=True` and `force_col_wise=True` enforces reproducible binning.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-2-4',
          question:
            'Why should CI assert `np.allclose(py_probs, onnx_probs, atol=1e-5)` right after exporting a GBDT model to ONNX?',
          options: [
            {
              id: 'a',
              label: 'Because `onnxruntime` quantizes float32 tree thresholds to int8 dynamically on first session load.',
              explanation:
                'Incorrect: `InferenceSession` executes serialized operator precisions verbatim unless explicitly quantized.',
            },
            {
              id: 'b',
              label: 'To prove input column order, float32 casts, NaN routing, and ZipMap output settings match native Python.',
              explanation:
                'Correct! Schema mismatches, float64-to-float32 boundary flips, or incorrect output extraction silently corrupt serving probabilities if unchecked.',
            },
            {
              id: 'c',
              label: 'Because `np.allclose` recompiles `.onnx` TreeEnsembleClassifier nodes into CUDA TensorRT engines automatically.',
              explanation:
                'Incorrect: `np.allclose` is strictly an assertion checking array parity.',
            },
            {
              id: 'd',
              label: 'To verify that `pickle.dump` and `onnxmltools` share identical memory addresses during FastAPI warm-up.',
              explanation:
                'Incorrect: ONNX deployment replaces pickle artifacts with portable `.onnx` graphs.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-2-5',
          question:
            'What architectural property distinguishes CatBoost oblivious (symmetric) trees from XGBoost level-wise and LightGBM leaf-wise trees?',
          options: [
            {
              id: 'a',
              label: 'CatBoost freezes the same single feature across all depths of a tree, preventing multi-feature interactions.',
              explanation:
                'Incorrect: different depths test different features; all nodes sharing the same depth share one split.',
            },
            {
              id: 'b',
              label: 'CatBoost grows only whichever single leaf maximizes gain, creating highly asymmetric decision paths.',
              explanation:
                'Incorrect: best-first leaf-wise splitting describes LightGBM, not CatBoost.',
            },
            {
              id: 'c',
              label: 'Every node at depth d shares the identical feature and threshold, yielding fast branchless regularization.',
              explanation:
                'Correct! Symmetric depth splits act like compact decision tables that resist local overfitting and evaluate with simple bitmasking.',
            },
            {
              id: 'd',
              label: 'CatBoost requires pre-fitting `OneHotEncoder` on all categorical columns before ordered boosting starts.',
              explanation:
                'Incorrect: CatBoost handles raw categoricals natively via ordered target statistics without external one-hot encoding.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-08', 'fc-mlops-12'],
      relatedDrillIds: ['mlops-onnx-zipmap-typeerror', 'mlops-feast-pit-leakage'],
      relatedExercisePath: 'exercises/python',
      relatedDsaKatas: ['RunningMedian'],
      roleCoreTracks: ['mlops'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'eval-pit',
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
      intuition: {
        analogy:
          'An airport metal detector set to never beep achieves 99% accuracy on peaceful flyers while letting every weapon walk aboard -- rare-class decisions must weigh false-alarm cost against missed-disaster cost.',
        plainEnglish:
          'Under 1-2% fraud or rare Manglish scam skew, Accuracy and Weighted F1 mask missed positives, so gate models on PR-AUC, Macro-F1, and critical-slice Recall. Because `scale_pos_weight` inflates raw log-odds by `+ln(w)`, apply post-hoc calibration on an unseen `X_cal` slice (`sigmoid` under 1,000 positives, `isotonic` above) via `FrozenEstimator`, then set the Bayes-optimal decision threshold `p* = C_FP / (C_FP + C_FN)` instead of naive `0.50`.',
        keyTermIds: ['pr-auc', 'calibration', 'gbdt', 'psi', 'golden-dataset'],
      },
      step1AnchorVisualId: 'struct-4-3-cost-threshold-curve',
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
            'Worked confusion-matrix trace on `N = 100,000` transactions with `1.5%` fraud (`1,500` positives, `98,500` negatives): suppose a model catches `80%` of fraud (`TP = 1,200`, `FN = 300`). At `FPR = 1.0%`, false alarms hit `FP = 985` so `Precision = 1200 / (1200 + 985) = 54.9%`. Push operating recall slightly higher so `FPR` reaches `5.0%` (`FP = 4,925`, `TN = 93,575`): ROC-AUC stays above `0.91` and overall Accuracy reads `94.8%`, yet `Precision = 1200 / (1200 + 4925) = 19.6%` -- four out of every five alerts are false declines!',
            'Precision-Recall AUC (`average_precision_score` / PR-AUC) evaluates `Precision = TP / (TP + FP)` directly against `Recall`, keeping false alarms front and center relative to true fraud volume.',
          ],
          bullets: [
            'A random dummy baseline gets ROC-AUC = 0.50 regardless of skew, whereas random PR-AUC equals the positive base rate (0.015 for 1.5% fraud).',
            'On multi-class support routing (e.g., Manglish scam tickets), pair per-class Recall gates with unweighted Macro-F1.',
          ],
          takeaway:
            'Replace Accuracy and Weighted F1 with PR-AUC, Macro-F1, and explicit critical-slice Recall gates.',
        },
        {
          heading: 'Class-Weighted Loss, Calibration & Brier Score Reality',
          paragraphs: [
            'Setting `scale_pos_weight = 10` or `class_weight="balanced"` forces trees to attend to rare positives -- but it shifts predicted log-odds sharply upward by `+ln(w) = +ln(10) = +2.303`! Worked trace: an item whose true posterior fraud risk is `p_true = 0.020` (`logit = -3.892`) receives shifted logit `-3.892 + 2.303 = -1.589`, yielding raw score `p_raw = 0.169` -- an 8.4x inflation! Feeding `0.169` straight into a true-prior decision threshold (`t* = 0.013`) floods ops teams with false positives.',
            'Before feeding probabilities into business thresholds, measure calibration via Reliability Diagrams and Brier Score (`mean((y - p)^2)`), and fit post-hoc calibration strictly on a held-out chronological calibration slice `X_cal` (never `X_train`, which learns from overfit in-sample leaves). Choose **`method="sigmoid"`** (Platt scaling, 2 logistic parameters) whenever calibration positives are **`< 1,000`** (e.g., 15-30 fraud positives in 5,000 rows), and reserve **`method="isotonic"`** only for large calibration slices (`>= 1,000` positives) where non-parametric step functions will not overfit sparse tail noise.',
          ],
          takeaway:
            'Recalibrate probabilities on unseen `X_cal` using `FrozenEstimator` (`sklearn >= 1.6`), choosing Platt `sigmoid` under `< 1,000` positives and `isotonic` only once positives reach `>= 1,000`.',
        },
        {
          heading: 'Asymmetric Cost-Weighted Decision Thresholds',
          paragraphs: [
            'Defaulting to `threshold = 0.50` assumes a false positive (manual review or extra OTP prompt costing `$2`) hurts exactly as much as a false negative (missed fraud costing `$150`). Production systems optimize expected cost directly.',
            'With calibrated probabilities `p(y=1|x)`, flagging minimizes expected loss when `(1 - p) * C_FP <= p * C_FN`, solving cleanly to `t* = C_FP / (C_FP + C_FN)`. At `$2` review cost vs `$150` missed fraud loss, `t* = 2 / 152 = 0.0132`; at `$4` vs `$196`, `t* = 4 / 200 = 0.020` -- orders of magnitude below `0.50`.',
          ],
          takeaway:
            'Separate probability ranking (calibration + PR-AUC) from the business threshold (`t*` tuned on asymmetric `C_FP` vs `C_FN`).',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'response-curve',
          id: 'struct-4-3-cost-threshold-curve',
          title: 'Cost-Weighted Classification Threshold & Expected Loss Curve',
          subtitle:
            'Compare expected loss ($ per 1,000 txns at 1.5% fraud, C_FP=$2 review vs C_FN=$150 missed fraud) at Bayes-optimal p* vs naive 0.50.',
          presets: [
            {
              id: 'cost-optimal-p-star',
              label: 'Asymmetric Cost-Optimal Threshold (p*)',
              xLabel: 'Calibrated Decision Threshold (t)',
              yLabel: 'Loss ($/1k)',
              xMin: 0,
              xMax: 0.8,
              yMin: 0,
              yMax: 2500,
              dangerStartX: 0.25,
              dangerLabel: 'High-FN Zone (Missed Fraud)',
              focusX: 0.013,
              focusY: 490,
              focusLabel: 'p* = 0.013 ($490/1k)',
              status: 'nominal',
              statusLabel: 'Min Loss $490 / 1k txns',
              caption:
                'With calibrated probabilities and C_FP = $2 vs C_FN = $150, flagging whenever p >= C_FP / (C_FP + C_FN) = 0.0132 hits the expected-loss valley ($490 per 1,000 txns), catching ~88% of fraud while keeping manual review volume controlled.',
              points: [
                { x: 0.0, y: 1970 },
                { x: 0.013, y: 490 },
                { x: 0.05, y: 640 },
                { x: 0.1, y: 860 },
                { x: 0.2, y: 1210 },
                { x: 0.3, y: 1520 },
                { x: 0.4, y: 1780 },
                { x: 0.5, y: 1990 },
                { x: 0.65, y: 2150 },
                { x: 0.8, y: 2230 },
              ],
            },
            {
              id: 'naive-half-accuracy-trap',
              label: 'Naive 0.50 Accuracy-Trap Threshold',
              xLabel: 'Calibrated Decision Threshold (t)',
              yLabel: 'Loss ($/1k)',
              xMin: 0,
              xMax: 0.8,
              yMin: 0,
              yMax: 2500,
              dangerStartX: 0.25,
              dangerLabel: 'High-FN Zone (Missed Fraud)',
              focusX: 0.5,
              focusY: 1990,
              focusLabel: 't = 0.50 ($1,990/1k)',
              status: 'critical',
              statusLabel: '98.5% Acc | $1,990 Loss',
              caption:
                'Defaulting to t = 0.50 assumes false alarms cost as much as missed fraud. Overall Accuracy looks 98.5% healthy while ~87% of $150 fraud cases slip past unflagged, quadrupling expected loss to $1,990 per 1,000 txns.',
              points: [
                { x: 0.0, y: 1970 },
                { x: 0.013, y: 490 },
                { x: 0.05, y: 640 },
                { x: 0.1, y: 860 },
                { x: 0.2, y: 1210 },
                { x: 0.3, y: 1520 },
                { x: 0.4, y: 1780 },
                { x: 0.5, y: 1990 },
                { x: 0.65, y: 2150 },
                { x: 0.8, y: 2230 },
              ],
            },
          ],
        },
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
          title: 'Accuracy Gate at 0.5 vs PR-AUC + Sample-Safe Calibration + Cost Threshold',
          language: 'python',
          badLabel: 'Weighted loss treated as calibrated 0.5 cutoff + Accuracy gate',
          badCode: `model = LGBMClassifier(class_weight="balanced", random_state=42)
model.fit(X_train, y_train)
preds = (model.predict_proba(X_val)[:, 1] >= 0.5).astype(int)
# Accuracy looks 94%+ while rare fraud Recall collapses or probabilities are wildly inflated!
assert accuracy_score(y_val, preds) >= 0.92`,
          goodLabel: 'Calibrate on X_cal (sigmoid < 1k positives, FrozenEstimator sklearn >= 1.6) + Cost Cutoff',
          goodCode: `from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator  # Requires scikit-learn >= 1.6 (replaces cv="prefit")
from sklearn.metrics import average_precision_score, brier_score_loss

base_model.fit(X_train, y_train)
# Use Platt "sigmoid" when calibration positives < 1,000 (e.g. 15-30 positives in 5k rows);
# reserve "isotonic" for >= 1,000 positives so step functions do not overfit tail noise.
cal_method = "isotonic" if int(y_cal.sum()) >= 1000 else "sigmoid"
calibrator = CalibratedClassifierCV(FrozenEstimator(base_model), method=cal_method)
calibrator.fit(X_cal, y_cal)

probs = calibrator.predict_proba(X_test)[:, 1]
pr_auc = average_precision_score(y_test, probs)
brier = brier_score_loss(y_test, probs)

c_fp, c_fn = 2.0, 150.0  # $2 review cost vs $150 missed fraud loss
optimal_threshold = c_fp / (c_fp + c_fn)  # ~0.0132
flagged = probs >= optimal_threshold`,
          explanation:
            'Fitting `CalibratedClassifierCV(FrozenEstimator(base_model), ...)` (`scikit-learn >= 1.6`) strictly on `X_cal`, choosing `sigmoid` whenever `y_cal` has `< 1,000` positives (and `isotonic` only when `>= 1,000`), and gating at `c_fp / (c_fp + c_fn)` aligns decisions with real expected loss.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Bayes-Optimal Threshold Derivation & Platt vs Isotonic Sample Bounds',
          summary:
            'Why `scale_pos_weight = w` shifts predicted log-odds by `ln(w)` and why sparse positive counts demand Platt `sigmoid` scaling.',
          formula: 'Expected Loss(predict 1) = (1 - p) * C_FP <= p * C_FN  ==>  p >= C_FP / (C_FP + C_FN)',
          deepDive: [
            'If `C_FP = $5` (step-up OTP or manual queue) and `C_FN = $200` (fraud payout), flagging minimizes expected cost whenever `p >= 5 / 205 = 0.0244`.',
            'Training with `scale_pos_weight = 10` shifts raw log-odds by `+ln(10) ~= +2.30`; recalibrate on `X_cal` using `method="sigmoid"` when `y_cal` contains `< 1,000` positives (only 2 fitted parameters) and `method="isotonic"` only when positives reach `>= 1,000`.',
            'Note `from sklearn.frozen import FrozenEstimator` requires `scikit-learn >= 1.6` (replacing deprecated `cv="prefit"`).',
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
      gcpNotes: {
        services: ['Vertex AI Evaluation', 'BigQuery ML', 'Cloud Monitoring'],
        pattern:
          'Log PR-AUC, Brier calibration curves, per-slice Macro-F1, and Bayes threshold cost matrices offline during training and mirror score distributions around `t*` into Cloud Monitoring.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: compute Platt/isotonic calibration, Brier curves, and Manglish adversarial slice suites locally in scikit-learn ($0) rather than launching cloud evaluation endpoints.',
        cloudCrosswalk: {
          aws: 'Amazon SageMaker Model Monitor Bias/Metrics + Clarify slice evaluation',
          azure: 'Azure ML Responsible AI Error Analysis & Calibration Scorecards',
          altDataStack: 'scikit-learn CalibratedClassifierCV (FrozenEstimator) + average_precision_score + pytest slice gates',
        },
      },
      quiz: [
        {
          id: 'q-4-3-1',
          question:
            'Your held-out calibration slice `X_cal` has 5,000 rows containing only 22 positive fraud cases (`0.44%`). What bug occurs in the code below?',
          codeSnippet: `from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator  # scikit-learn >= 1.6

cal = CalibratedClassifierCV(FrozenEstimator(base_model), method="isotonic")
cal.fit(X_cal, y_cal)`,
          options: [
            {
              id: 'a',
              label: '`FrozenEstimator` re-trains `base_model` hyperparameters inside `cal.fit()` unless `cv=5` is passed explicitly.',
              explanation:
                'Incorrect: `FrozenEstimator` freezes `base_model` parameters (introduced in scikit-learn 1.6 to replace `cv="prefit"`).',
            },
            {
              id: 'b',
              label: 'Isotonic calibration requires `y_cal` positive counts to equal negative counts (`50/50`) via SMOTE prior to fitting.',
              explanation:
                'Incorrect: oversampling prior to calibration distorts base-rate priors; calibration needs real prevalence.',
            },
            {
              id: 'c',
              label: '`CalibratedClassifierCV` throws a RuntimeError whenever `brier_score_loss` exceeds `0.01` during `fit()`.',
              explanation:
                'Incorrect: `CalibratedClassifierCV` fits silently without checking Brier thresholds.',
            },
            {
              id: 'd',
              label: '`isotonic` overfits `< 1,000` positives into jagged steps; use `method="sigmoid"` for 22 positives.',
              explanation:
                'Correct! Non-parametric isotonic regression needs `>= 1,000` positives; Platt `sigmoid` fits 2 smooth parameters safely on 22 positives.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-3-2',
          question:
            'A manual fraud review costs `$4` (`C_FP = 4`) while a missed fraud chargeback costs `$196` (`C_FN = 196`). Given calibrated probabilities, what is the Bayes-optimal decision threshold?',
          options: [
            {
              id: 'a',
              label: '0.50 (standard symmetric log-loss boundary minimizing unweighted binary classification error rate).',
              explanation:
                'Incorrect: `0.50` minimizes expected cost only when false positives and false negatives cost the exact same amount.',
            },
            {
              id: 'b',
              label: '0.98 (`C_FN / (C_FP + C_FN)` so only near-certain transactions escalate to the manual review queue).',
              explanation:
                'Incorrect: `0.98` flips the numerator and denominator and would miss almost every fraud attempt.',
            },
            {
              id: 'c',
              label: '0.02 (`4 / (4 + 196)`)',
              explanation:
                'Correct! Expected cost of flagging is `(1 - p) * 4 <= p * 196`, which solves cleanly to `p >= 4 / 200 = 0.02`.',
            },
            {
              id: 'd',
              label: '0.25 (square root of the cost ratio `sqrt(4 / 196)` to smooth extreme probability skew).',
              explanation:
                'Incorrect: expected loss minimization is linear in probabilities, giving `C_FP / (C_FP + C_FN)` directly.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-3-3',
          question:
            'On a `1.5%` positive fraud dataset, why can ROC-AUC stay above `0.91` while Precision at operational thresholds drops to `0.14`?',
          options: [
            {
              id: 'a',
              label: 'ROC-AUC evaluates strictly at `threshold = 0.50` whereas PR-AUC sweeps thresholds from `0.0` to `1.0`.',
              explanation:
                'Incorrect: both ROC-AUC and PR-AUC integrate across all probability thresholds.',
            },
            {
              id: 'b',
              label: 'FPR divides FP by the huge negative count (`98.5%`), hiding false-alarm volume exposed by Precision.',
              explanation:
                'Correct! On 100,000 rows (`98,500` negatives, `1,500` positives at `1.5%` prevalence), even a `10%` FPR produces ~9,850 false alarms, overwhelming up to `1,500` true positives in `Precision = TP / (TP + FP)` (`~0.13`).',
            },
            {
              id: 'c',
              label: 'ROC-AUC drops false positives completely from its denominator whenever `class_weight="balanced"` is enabled.',
              explanation:
                'Incorrect: `FPR = FP / (FP + TN)` always includes false positives; huge `TN` dilutes the ratio.',
            },
            {
              id: 'd',
              label: 'Platt `sigmoid` calibration alters feature rank ordering, collapsing Precision without affecting ROC-AUC.',
              explanation:
                'Incorrect: monotonic 1D calibration preserves exact rank order (and therefore ROC-AUC and PR-AUC).',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-3-4',
          question:
            'Why does training LightGBM with `scale_pos_weight = 10` break downstream cost-threshold decisions at `t* = 0.024` unless post-hoc calibration runs?',
          codeSnippet: `model = LGBMClassifier(scale_pos_weight=10, random_state=42)
model.fit(X_train, y_train)
raw_p = model.predict_proba(X_test)[:, 1]
flagged = raw_p >= (5.0 / 205.0)  # BUG: raw_p is shifted by +ln(10)!`,
          options: [
            {
              id: 'a',
              label: 'Positive log-odds shift upward by `+ln(10) ~= +2.30`, inflating `raw_p` far above true posterior odds.',
              explanation:
                'Correct! Feeding uncalibrated class-weighted probabilities into a true-prior Bayes cutoff `C_FP / (C_FP + C_FN)` floods review queues with false positives.',
            },
            {
              id: 'b',
              label: '`scale_pos_weight=10` disables sigmoid activation on LightGBM leaf outputs, returning unbounded raw logits.',
              explanation:
                'Incorrect: `predict_proba` still applies a sigmoid to log-odds, just shifted by `+ln(w)`.',
            },
            {
              id: 'c',
              label: 'Bayes cutoffs require unweighted Accuracy to exceed `95%` before `predict_proba` outputs converge.',
              explanation:
                'Incorrect: probability calibration depends on log-odds alignment (`Brier` / log-loss), not Accuracy.',
            },
            {
              id: 'd',
              label: '`scikit-learn >= 1.6` ignores `scale_pos_weight` inside `FrozenEstimator` wrappers unless `method="isotonic"`.',
              explanation:
                'Incorrect: `FrozenEstimator` preserves whatever probabilities `base_model.predict_proba` produces and calibrates them on `X_cal`.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-3-5',
          question:
            'What happens if you fit `CalibratedClassifierCV` on the exact same `X_train` rows used to train a deep GBDT?',
          options: [
            {
              id: 'a',
              label: 'Brier score becomes negative because squared error subtracts in-sample training log-loss twice.',
              explanation:
                'Incorrect: Brier score (`mean((y - p)^2)`) is strictly non-negative (`>= 0`).',
            },
            {
              id: 'b',
              label: 'Unweighted Macro-F1 converges to overall Accuracy regardless of class imbalance or slice distribution.',
              explanation:
                'Incorrect: Macro-F1 still averages per-class F1 equally across majority and minority classes.',
            },
            {
              id: 'c',
              label: 'ONNX export rejects the wrapped calibrator unless `zipmap=True` is passed to `convert_lightgbm`.',
              explanation:
                'Incorrect: calibration leakage is a statistical split failure, not an ONNX conversion constraint.',
            },
            {
              id: 'd',
              label: 'The calibrator learns from inflated in-sample scores and leaves unseen production scores overconfident.',
              explanation:
                'Correct! Always fit post-hoc calibrators on a held-out chronological `X_cal` slice (or internal CV folds, never training predictions).',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-02', 'fc-mlops-09'],
      relatedDrillIds: ['mlops-manglish-macro-f1'],
      relatedExercisePath: 'exercises/python',
      relatedDsaKatas: ['RunningMedian'],
      roleCoreTracks: ['mlops', 'applied-genai'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'eval-pit',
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
      intuition: {
        analogy:
          'Reading the exact bank balance printed on a receipt five minutes before checkout rather than peeking at next week\'s frozen account statement -- while ensuring both cashier and auditor use the same UTC clock.',
        plainEnglish:
          'Feature stores prevent Point-in-Time leakage and offline/online training-serving skew by materializing one shared UTC `FeatureView` to both DuckDB/Parquet or BigQuery offline tables and low-latency online KV stores. Build historical training frames with `ASOF LEFT JOIN` (`feature_ts <= event_ts`) and put TTL expiration inside `SELECT CASE WHEN ... ELSE 0 END` -- never inside `WHERE`, which silently drops cold-start and inactive users.',
        keyTermIds: ['pit-leakage', 'duckdb', 'parquet', 'bigquery-partitioning', 'backfill'],
      },
      step1AnchorVisualId: 'struct-4-4-pit-asof-lanes',
      painFirst: {
        headline: 'Python Training Script Uses Pandas Merge; Java/Go API Computes Different Rolling Windows Live',
        scenario:
          'Offline training joins the latest user summary snapshot to historical labels (leaking future account freezes), while the live API computes 24h failed login counts using local timezone midnight instead of UTC sliding windows.',
        failureCost:
          'Double failure: leaked offline validation hides weak signals AND training-serving skew degrades real-time scoring accuracy.',
      },
      sections: [
        {
          heading: 'Point-in-Time ASOF JOIN Semantics & Cold-Start TTL Guards',
          paragraphs: [
            'A feature store solves two distinct failure modes: historical correctness (Point-in-Time joins) and serving parity (single feature definition materialized to both offline and online stores).',
            'Trace three edge-case users on a `24h` TTL window: (1) `user-881` triggers a checkout label at `10:00Z` with feature snapshots at `08:00Z` (`failed_tx=1`) and post-chargeback `10:05Z` (`failed_tx=9`, account frozen). Only `08:00Z` satisfies `feature_ts <= event_ts`. (2) Cold-start `user-992` has zero prior features -> `ASOF LEFT JOIN` keeps the row with `0` defaults (`INNER JOIN` would silently drop new signups!). (3) Returning `user-404` has a `73h`-old feature (`> 24h` TTL). Putting `event_ts - feature_ts <= INTERVAL \'24 hours\'` in `WHERE` silently deletes `user-404` (often dropping 30-40% of inactive users!), whereas checking TTL inside `SELECT CASE WHEN ... THEN f.col ELSE 0 END` preserves cardinality and matches online Redis `EX 86400` eviction.',
            'When multiple feature mutations share the exact same `feature_ts`, break ties deterministically with a monotonic sequence (`lsn` / `event_seq`) so repeated offline backfills produce bit-identical feature matrices.',
          ],
          bullets: [
            'In DuckDB: use `ASOF LEFT JOIN` with TTL inside `SELECT CASE WHEN ... ELSE <default> END`, never inside `WHERE`.',
            'In CI: assert `len(pit_df) == len(labels_df)` and `(pit_df.loc[valid, "valid_feature_ts"] <= pit_df.loc[valid, "event_ts"]).all()`.',
          ],
          takeaway:
            'Point-in-time joins require BOTH an upper time bound (`feature_ts <= event_ts`) and `SELECT`-level TTL fallback preserving cold-start and stale rows.',
        },
        {
          heading: 'Eliminating Training-Serving Skew Across Offline & Online Stores',
          paragraphs: [
            'Offline training reads wide columnar history from DuckDB/Parquet or BigQuery; online inference needs sub-10ms key-value lookups by `entity_id` from Redis or Bigtable.',
            'Timezone and rounding skew silently breaks dual-path pipelines: if offline SQL runs `date_trunc(\'day\', event_ts)` in UTC+0 while a live Java/Go microservice evaluates `LocalDate.now(ZoneId.of("Asia/Kuala_Lumpur"))` (UTC+8), `failed_tx_today` resets 8 hours early in production! Materializing both offline history and online KV snapshots from one shared UTC `FeatureView` (`feast materialize-incremental`) eliminates dual-language formula drift.',
          ],
          takeaway:
            'Never compute the same windowed feature twice in two different languages or timezones; materialize once from shared UTC definitions.',
        },
        {
          heading: 'Local Feast Stack vs GCP Vertex AI Feature Store',
          paragraphs: [
            'Locally, Feast pairs DuckDB/Parquet (offline store) with Redis or SQLite (online store) inside Docker Compose for `$0`. Everything works identically offline and in CI with sub-5ms online lookups.',
            'On GCP, Vertex AI Feature Store pairs BigQuery tables/views (historical PIT offline source) with Bigtable or Optimized online serving endpoints synced via BigQuery schedules. Remember online serving nodes incur ~$95+/mo fixed hourly billing even at 0 QPS -- only provision them when production multi-region traffic justifies continuous capacity.',
          ],
          takeaway:
            'Prototype Feast locally with DuckDB + Redis first; enable Vertex online serving nodes only when live multi-region SLAs demand it.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-4-4-pit-asof-lanes',
          title: 'Point-in-Time ASOF Feature Join & TTL Boundary',
          subtitle:
            'Trace backward-only `feature.ts <= event.ts` matching, SELECT-level 24h TTL fallback for stale/cold users, and post-event leakage rejection.',
          presets: [
            {
              id: 'pit-asof-strict-ttl',
              label: 'Strict feature.ts <= event.ts + TTL Window',
              xAxisLabel: 'UTC Event Timeline -> (24h TTL Lookback Window, Checkout at 10:00Z)',
              status: 'nominal',
              statusLabel: 'Zero Leakage + TTL Safe',
              caption:
                'ASOF LEFT JOIN selects f1 (08:00Z, failed_tx=1) strictly <= 10:00Z inside the 24h TTL window, ignores post-chargeback f2 (10:05Z), and uses SELECT CASE WHEN to default >24h stale (f0) or cold-start users to 0 without dropping label rows.',
              lanes: [
                { id: 'lane-feat', label: 'Feature Log (f.ts)' },
                { id: 'lane-lbl', label: 'Label (event.ts)' },
                { id: 'lane-ttl', label: '24h TTL / Stale' },
                { id: 'lane-out', label: 'Training Row Out' },
              ],
              events: [
                {
                  id: 'f-stale',
                  laneIndex: 0,
                  label: 'f0: 73h old',
                  startPct: 2,
                  endPct: 24,
                  accent: 'yellow',
                  detail:
                    'Returning user-404 feature snapshot is 73h old (beyond 24h TTL); SELECT CASE WHEN emits default 0 instead of dropping the row in WHERE.',
                },
                {
                  id: 'f-valid',
                  laneIndex: 0,
                  label: 'f1: 08:00Z (tx=1)',
                  startPct: 36,
                  endPct: 64,
                  accent: 'green',
                  detail:
                    'Latest user-881 feature strictly <= 10:00Z and inside 24h TTL; matched deterministically in O(N log N) by DuckDB ASOF LEFT JOIN.',
                },
                {
                  id: 'f-future',
                  laneIndex: 0,
                  label: 'f2: 10:05Z (SKIP)',
                  startPct: 72,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Post-chargeback freeze (failed_tx=9) arrived 5 min AFTER checkout; excluded by l.event_ts >= f.feature_ts.',
                },
                {
                  id: 'lbl-checkout',
                  laneIndex: 1,
                  label: 'Label: 10:00Z',
                  startPct: 54,
                  endPct: 82,
                  accent: 'blue',
                  detail:
                    'Checkout decision event at 10:00Z defines the strict upper causal timestamp boundary for feature lookup.',
                },
                {
                  id: 'ttl-win',
                  laneIndex: 2,
                  label: 'Valid 24h TTL Lookback',
                  startPct: 28,
                  endPct: 68,
                  accent: 'purple',
                  detail:
                    'Mirrors online Redis EX 86400 eviction: expired or cold-start entities receive deterministic 0 defaults while keeping row cardinality intact.',
                },
                {
                  id: 'row-clean',
                  laneIndex: 3,
                  label: 'Join f1 (tx=1) | Stale/Cold -> 0',
                  startPct: 36,
                  endPct: 92,
                  accent: 'green',
                  detail:
                    'Asserts len(pit_df) == len(labels_df) and valid_feature_ts <= event_ts with zero offline/online skew.',
                },
              ],
              markers: [
                { id: 'm-ttl', label: 'TTL Cutoff (D-1 10:00Z)', atPct: 28, accent: 'yellow' },
                { id: 'm-evt', label: 'event.ts (10:00Z)', atPct: 68, accent: 'orange' },
              ],
            },
            {
              id: 'pit-future-leakage',
              label: 'Future Feature Leakage Contaminates Training',
              xAxisLabel: 'UTC Event Timeline -> (Plain Merge on user_id + WHERE TTL Filter Bug)',
              status: 'critical',
              statusLabel: 'Target Leakage + Row Drop',
              caption:
                'Merging the latest row per user_id joins post-chargeback f2 (10:05Z, failed_tx=9) backward onto the 10:00Z checkout label while a WHERE-clause TTL filter silently drops 73h-stale and cold-start rows -- inflating offline AUC to 0.98 before crashing live.',
              lanes: [
                { id: 'lane-feat', label: 'Feature Log (f.ts)' },
                { id: 'lane-lbl', label: 'Label (event.ts)' },
                { id: 'lane-ttl', label: '24h TTL / Stale' },
                { id: 'lane-out', label: 'Training Row Out' },
              ],
              events: [
                {
                  id: 'f-stale-bad',
                  laneIndex: 0,
                  label: 'f0: 73h old',
                  startPct: 2,
                  endPct: 24,
                  accent: 'yellow',
                  detail:
                    'Putting event_ts - feature_ts <= 24h in WHERE turns ASOF LEFT JOIN into an inner filter, dropping 30-40% of inactive users.',
                },
                {
                  id: 'f-valid-bad',
                  laneIndex: 0,
                  label: 'f1: 08:00Z (lost)',
                  startPct: 27,
                  endPct: 53,
                  accent: 'blue',
                  detail:
                    'drop_duplicates("user_id", keep="last") discards valid pre-event snapshot f1 in favor of post-event row f2.',
                },
                {
                  id: 'f-future-bad',
                  laneIndex: 0,
                  label: 'f2: 10:05Z (LEAK)',
                  startPct: 68,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Post-chargeback account freeze (failed_tx=9) leaks future outcome directly into the 10:00Z training row.',
                },
                {
                  id: 'lbl-bad',
                  laneIndex: 1,
                  label: 'Label: 10:00Z',
                  startPct: 40,
                  endPct: 66,
                  accent: 'blue',
                  detail:
                    'Historical label receives a feature vector that did not exist until 5 minutes after transaction approval.',
                },
                {
                  id: 'ttl-bad',
                  laneIndex: 2,
                  label: 'WHERE TTL Drops Stale',
                  startPct: 2,
                  endPct: 46,
                  accent: 'red',
                  detail:
                    'Silently drops cold-start user-992 and >24h stale user-404 from training even though live serving must score them.',
                },
                {
                  id: 'row-leak',
                  laneIndex: 3,
                  label: 'Corrupt: f2.ts > event.ts',
                  startPct: 50,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'Offline validation celebrates 0.98 AUC from future freeze flags, then collapses on Day 1 live traffic where f2 has not happened yet.',
                },
              ],
              markers: [
                { id: 'm-evt-bad', label: 'event.ts (10:00Z)', atPct: 52, accent: 'orange' },
                { id: 'm-leak-bad', label: 'Future f2 (10:05Z)', atPct: 84, accent: 'red' },
              ],
            },
          ],
        },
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
          goodLabel: 'DuckDB ASOF LEFT JOIN with SELECT-level 24h TTL CASE (preserves cold-start & stale users)',
          goodCode: `import duckdb

pit_df = duckdb.sql("""
    SELECT
        l.user_id,
        l.event_ts,
        l.is_fraud,
        CASE
            WHEN f.feature_ts IS NOT NULL
             AND l.event_ts - f.feature_ts <= INTERVAL '24 hours'
            THEN f.feature_ts
            ELSE NULL
        END AS valid_feature_ts,
        CASE
            WHEN f.feature_ts IS NOT NULL
             AND l.event_ts - f.feature_ts <= INTERVAL '24 hours'
            THEN COALESCE(f.failed_tx_24h, 0)
            ELSE 0
        END AS failed_tx_24h,
        CASE
            WHEN f.feature_ts IS NOT NULL
             AND l.event_ts - f.feature_ts <= INTERVAL '24 hours'
            THEN COALESCE(f.velocity_1h, 0.0)
            ELSE 0.0
        END AS velocity_1h
    FROM labels_df AS l
    ASOF LEFT JOIN features_df AS f
      ON l.user_id = f.user_id
     AND l.event_ts >= f.feature_ts
""").df()

assert len(pit_df) == len(labels_df)  # Never silently drop cold-start or >24h stale entities!
valid_mask = pit_df["valid_feature_ts"].notna()
assert (pit_df.loc[valid_mask, "valid_feature_ts"] <= pit_df.loc[valid_mask, "event_ts"]).all()`,
          explanation:
            'Putting `l.event_ts - f.feature_ts <= INTERVAL \'24 hours\'` inside `WHERE` turns `ASOF LEFT JOIN` into a silent row filter that drops returning users whose latest feature expired (>24h ago)! Moving the TTL check into `SELECT CASE WHEN ... ELSE <default> END` preserves all cold-start and stale-feature rows while defaulting expired snapshots identically to online Redis TTL eviction.',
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
          title: 'Preserving Cold-Start & Stale-TTL Entities (Never Filter in WHERE)',
          summary:
            'Putting a TTL predicate inside WHERE silently deletes users whose prior snapshot expired (>24h), breaking LEFT JOIN cardinality.',
          deepDive: [
            'Filtering `WHERE l.event_ts - f.feature_ts <= INTERVAL \'24 hours\'` drops returning users who were inactive for 2 days -- yet online serving MUST still score those users using Redis-evicted default zeros!',
            'Use `ASOF LEFT JOIN` with TTL `CASE WHEN ... THEN f.col ELSE default END` in `SELECT`, and assert `len(pit_df) == len(labels_df)` in pytest.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Feature Store', 'BigQuery', 'Cloud Storage'],
        pattern:
          'Store historical feature tables in partitioned BigQuery tables for ASOF SQL offline training and register FeatureViews backed by BigQuery sources when promoting from local Feast (DuckDB + Redis) to GCP.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: Vertex AI Feature Store online serving nodes (Bigtable/Optimized) incur ~$95+/mo fixed hourly spend even at 0 QPS, wiping out `$10/mo` in ~3 days. Develop locally with Feast + DuckDB + Redis ($0) and run cloud BigQuery ASOF queries inside the 1 TB/mo Always Free scan quota.',
        cloudCrosswalk: {
          aws: 'SageMaker Feature Store (S3 Iceberg/Parquet offline + DynamoDB low-latency online store)',
          azure: 'Azure ML Managed Feature Store (ADLS Gen2 Delta/Parquet offline + Azure Managed Redis online)',
          altDataStack: 'Self-hosted Feast (DuckDB/Iceberg offline + Redis/Valkey online) or Tecton / Chalk',
        },
      },
      quiz: [
        {
          id: 'q-4-4-1',
          question:
            'What silent training bias does this DuckDB `ASOF LEFT JOIN` query introduce for returning users who have a feature row from 3 days ago?',
          codeSnippet: `SELECT l.user_id, l.event_ts, l.is_fraud, f.failed_tx_24h
FROM labels_df AS l
ASOF LEFT JOIN features_df AS f
  ON l.user_id = f.user_id AND l.event_ts >= f.feature_ts
WHERE f.feature_ts IS NULL
   OR l.event_ts - f.feature_ts <= INTERVAL '24 hours'`,
          options: [
            {
              id: 'a',
              label: '`WHERE` drops rows with stale `>24h` features; move TTL into `SELECT CASE WHEN ... ELSE 0 END`.',
              explanation:
                'Correct! `ASOF LEFT JOIN` matches the 3-day-old row so `f.feature_ts` is non-null, and then `WHERE` deletes the label row completely instead of imputing default zeros.',
            },
            {
              id: 'b',
              label: '`ASOF LEFT JOIN` matches rows where `f.feature_ts > l.event_ts` whenever `f.feature_ts IS NULL` is included.',
              explanation:
                'Incorrect: `l.event_ts >= f.feature_ts` strictly blocks future feature timestamps; the bug is `WHERE` dropping stale-TTL users.',
            },
            {
              id: 'c',
              label: 'DuckDB sorts `features_df` lexicographically by `user_id`, inverting timestamps inside each entity partition.',
              explanation:
                'Incorrect: DuckDB ASOF enforces ordering on the inequality join key (`event_ts >= feature_ts`).',
            },
            {
              id: 'd',
              label: 'Checking `INTERVAL \'24 hours\'` in `WHERE` causes `COALESCE` to materialize yesterday\'s values into Redis automatically.',
              explanation:
                'Incorrect: DuckDB offline SQL does not touch Redis online materialization.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-4-2',
          question:
            'For a training label at `T = 10:00`, `user-881` has feature snapshots at `09:00` and `12:00`. Which snapshot must a Point-in-Time join select?',
          options: [
            {
              id: 'a',
              label: 'The `12:00` row because `12:00` captures same-day behavioral patterns closest to end-of-day reconciliation.',
              explanation:
                'Incorrect: `12:00 > 10:00` leaks future post-decision information backward into training.',
            },
            {
              id: 'b',
              label: 'The `09:00` row because it is the latest snapshot satisfying `feature_ts <= label_ts` within TTL.',
              explanation:
                'Correct! Point-in-time ASOF joins restrict exposure strictly to feature values already known at or before `10:00`.',
            },
            {
              id: 'c',
              label: 'Interpolate linearly between `09:00` and `12:00` using `(f_09 + f_12) / 2` to smooth intra-hour noise.',
              explanation:
                'Incorrect: interpolating with `12:00` still leaks future post-event signals unavailable at `10:00`.',
            },
            {
              id: 'd',
              label: 'Drop `user-881` from the training set whenever two feature rows occur within the same 24-hour window.',
              explanation:
                'Incorrect: valid pre-decision history exists at `09:00` and matches what online serving sees at `10:00`.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-4-3',
          question:
            'You test PIT parity between DuckDB offline joins and online Redis `get_online_features`, and discover a feature skew bug:',
          codeSnippet: `# Offline SQL: date_trunc('day', event_ts) at UTC+0
# Live Java API: LocalDate.now(ZoneId.of("Asia/Kuala_Lumpur")) failed_tx_today`,
          options: [
            {
              id: 'a',
              label: 'DuckDB `ASOF LEFT JOIN` requires `ZoneId` timezone strings instead of UTC `TIMESTAMP` columns.',
              explanation:
                'Incorrect: UTC `TIMESTAMP` is ideal; the skew arises because the live Java API recomputes features independently in UTC+8.',
            },
            {
              id: 'b',
              label: 'Redis hashes evict `Asia/Kuala_Lumpur` keys 8 hours earlier than DuckDB Parquet files.',
              explanation:
                'Incorrect: Redis TTLs track relative seconds, not timezone offsets; the bucket boundary itself differs.',
            },
            {
              id: 'c',
              label: 'Re-implementing windowed features in two languages/timezones causes silent training-serving skew.',
              explanation:
                'Correct! Materializing both offline Parquet and online Redis from one shared UTC FeatureView definition prevents boundary skew.',
            },
            {
              id: 'd',
              label: 'Online serving should run `ASOF LEFT JOIN` across 6 months of Parquet files on every API request.',
              explanation:
                'Incorrect: scanning columnar history per API call adds seconds of latency; pre-materialize latest state into Redis/online KV.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-4-4',
          question:
            'Why use `ASOF LEFT JOIN` rather than `INNER JOIN` when building historical training sets with cold-start users?',
          options: [
            {
              id: 'a',
              label: 'DuckDB only supports inequality timestamp predicates (`event_ts >= feature_ts`) inside `INNER JOIN`.',
              explanation:
                'Incorrect: `ASOF LEFT JOIN` supports inequality timestamp predicates natively in DuckDB.',
            },
            {
              id: 'b',
              label: 'Using `ASOF LEFT JOIN` instructs Feast to bypass TTL expiration checks during `materialize-incremental`.',
              explanation:
                'Incorrect: `LEFT JOIN` retains rows while TTL `CASE` handles expired features.',
            },
            {
              id: 'c',
              label: 'Standard `INNER JOIN` converts numeric velocity counts into categorical strings during backfill jobs.',
              explanation:
                'Incorrect: join type never mutates column data types.',
            },
            {
              id: 'd',
              label: '`INNER JOIN` drops cold-start users with zero history, biasing training away from live traffic.',
              explanation:
                'Correct! Live scoring serves brand-new users with empty histories daily; `LEFT JOIN` preserves them for consistent default imputation.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-4-5',
          question:
            'What creates the steepest fixed hourly cloud spend when practicing Vertex AI Feature Store for low-QPS experiments?',
          options: [
            {
              id: 'a',
              label: 'Provisioning an always-on online serving node (Bigtable/Optimized endpoint) left idle 24/7.',
              explanation:
                'Correct! Dedicated online serving nodes bill continuously (~$95+/mo minimum); iterate locally on Feast + DuckDB + Redis ($0).',
            },
            {
              id: 'b',
              label: 'Running a partitioned BigQuery ASOF offline join scanning 150 GB of historical feature rows per month.',
              explanation:
                'Incorrect: 150 GB/month stays cleanly within BigQuery\'s 1 TB/month Always-Free query scan tier.',
            },
            {
              id: 'c',
              label: 'Storing 2 GB of Parquet feature snapshots inside a Standard US Cloud Storage bucket.',
              explanation:
                'Incorrect: 5 GB of US Standard GCS storage sits within Always-Free limits.',
            },
            {
              id: 'd',
              label: 'Defining more than 20 feature views inside a local `feature_store.yaml` targeting SQLite and Redis.',
              explanation:
                'Incorrect: local Feast repositories carry zero cloud billing charges.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-01', 'fc-mlops-03', 'fc-gcp-08'],
      relatedDrillIds: ['mlops-feast-pit-leakage', 'mlops-asof-where-ttl-drop'],
      relatedExercisePath: 'exercises/python',
      relatedIncidentPaths: ['incidents/inc-04-pit-leakage-ttl'],
      relatedDsaKatas: ['asof_binary_search'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'eval-pit',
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
      intuition: {
        analogy:
          'Stamping every medication bottle with its batch number, recipe revision, and lab certificate so any defective lot can be recalled and reproduced in seconds instead of guessing which unlabeled jar went to pharmacies.',
        plainEnglish:
          'Record a 4-tuple lineage coordinate (`git_sha` from a clean tree, `dataset_sha256`, deterministic hyperparams/seeds, and lockfile hash) in MLflow alongside an explicit `ModelSignature` matching ONNX outputs. Mint immutable registry versions via `mlflow.register_model(model_info.model_uri, ...)` and swap `@champion` / `@challenger` aliases atomically for instant rollback, while passing immutable snapshot URIs or `dataset_sha256` into cached KFP v2 CPU pipeline steps.',
        keyTermIds: ['mlflow', 'kfp', 'onnx', 'git-object-model', 'finops'],
      },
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
            'Logging `accuracy=0.91` alone is useless for operations. Every registered model run must record four immutable coordinates: exact `git_sha` (paired with a clean-tree check rejecting dirty notebooks), cryptographic `dataset_sha256` (or Lakehouse snapshot ID), hyperparameters + random seeds (`deterministic=True`, `random_state=42`), and the exact dependency lockfile (`uv.lock`) hash.',
            'Locally, MLflow tracks runs against SQLite or Postgres plus local artifact storage (`mlruns/`) at `$0`. When scoring drifts on Monday morning, querying that 4-tuple lets engineers check out Friday\'s commit SHA, re-pull Friday\'s hashed Parquet snapshot, and reproduce bit-exact validation predictions in minutes rather than guessing which overwritten file trained `prod_model.pkl`.',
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
            'Model Registry stages ("Staging", "Production") gave way in modern MLflow 2.9+ and Vertex AI Model Registry to immutable numeric versions (`v1`, `v2`, `v3`, `v4`) paired with mutable named aliases (`challenger`, `champion`, `rollback`). Note the subtle MLflow API return distinction: `model_info = mlflow.onnx.log_model(...)` returns a `ModelInfo` object (carrying `.model_uri`, NOT `.version`!), so calling `model_info.version` throws `AttributeError`; pass `mv = mlflow.register_model(model_info.model_uri, "fraud_gbdt")` to mint immutable `mv.version`, then attach `set_registered_model_alias("fraud_gbdt", "champion", mv.version)`.',
            'If `v4` regresses live false-decline rates, flipping `champion -> v3` rolls back atomically in milliseconds while preserving `v4` intact for forensics. Always attach an explicit `ModelSignature` (`infer_signature` + `input_example`) and run `mlflow.models.predict` smoke checks in CI so renamed columns or unexpected nulls fail upfront before container rollout.',
          ],
          takeaway:
            'Register `.model_uri` to mint immutable versions, validate strict input signatures, and promote/roll back atomically via aliases.',
        },
        {
          heading: 'Vertex AI Pipelines (KFP v2) Component Caching & Credit Discipline',
          paragraphs: [
            'Kubeflow Pipelines v2 (`kfp.dsl`) compiled to JSON and executed on Vertex AI Pipelines orchestrates typed DAG components (`Dataset`, `Model`, `Metrics`) with automatic Cloud Storage lineage. Remember how KFP v2 computes cache keys: it hashes component image URIs, command arguments, input parameters, and upstream artifact URI strings -- NOT the raw bytes inside a mutable GCS blob! Overwriting `gs://ml-bucket/train_latest.parquet` in place leaves the URI string identical, so KFP v2 skips prep in `0.1s` and trains on stale cached outputs unless you pass an immutable snapshot URI or explicit `dataset_sha256` input.',
            'Cost breakdown: Vertex AI Pipelines charges `$0.03` orchestration per run plus component VMs (10 min on CPU `e2-standard-4` costs `~$0.02`, totaling `~$0.05/run` -- vs accidentally attaching an L4 GPU at `~$0.85/hr` to Python feature prep). Keep `enable_caching=True` on CPU-only tabular components and isolate GPUs strictly to deep-learning training nodes.',
          ],
          takeaway:
            'Pass immutable URIs or `dataset_sha256` into cached KFP v2 steps, keep tabular prep on cheap CPU VMs, and promote via registry aliases.',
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
              activeNodeIds: ['git-data', 'sig-check', 'registry-ver', 'alias-swap'],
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
          goodLabel: 'Log 4-tuple lineage + register model_uri + immutable alias promotion',
          goodCode: `import hashlib, subprocess
import mlflow
import numpy as np
import onnxruntime as ort
from mlflow import MlflowClient
from mlflow.models import infer_signature

git_sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
data_sha = hashlib.sha256(open("data/train_pit.parquet", "rb").read()).hexdigest()

x_sample = np.asarray(X_val[:5], dtype=np.float32)
sess = ort.InferenceSession(onnx_model.SerializeToString(), providers=["CPUExecutionProvider"])
raw_outs = sess.run(None, {sess.get_inputs()[0].name: x_sample})
onnx_outputs = {out.name: val for out, val in zip(sess.get_outputs(), raw_outs)}  # [label, probabilities]

with mlflow.start_run(run_name=f"gbdt-{git_sha[:7]}"):
    mlflow.log_params({"git_sha": git_sha, "dataset_sha256": data_sha, "seed": 42})
    mlflow.log_metrics({"pr_auc": 0.892, "brier": 0.021, "macro_f1": 0.84})
    sig = infer_signature(x_sample, onnx_outputs)
    # log_model returns ModelInfo (has .model_uri, NOT .version!)
    model_info = mlflow.onnx.log_model(onnx_model, artifact_path="model", signature=sig)

mv = mlflow.register_model(model_info.model_uri, "fraud_gbdt")
client = MlflowClient()
client.set_registered_model_alias("fraud_gbdt", "champion", mv.version)`,
          explanation:
            'Inferring `signature = infer_signature(x_sample, onnx_outputs)` from the actual `onnxruntime` `[label, probabilities]` output dict matches the 2-output ONNX graph contract cleanly (unlike logging `calibrator.predict_proba` alone), and `mlflow.register_model(model_info.model_uri, ...)` tracks immutable `ModelVersion.version` back to `git_sha` and `dataset_sha256`.',
        },
      ],
      internalsCallouts: [
        {
          title: 'How KFP v2 Cache Keys Invalidate Safely Across Code & Input Changes',
          summary:
            'KFP v2 hashes component container image URI, command args, parameter values, and upstream artifact URIs.',
          deepDive: [
            'Passing `dataset_sha256` or snapshot timestamps as an explicit component input ensures cache invalidation whenever data updates, without forcing manual `enable_caching=False`.',
            'Never mutate files at a fixed path inside GCS without changing the artifact URI or metadata hash -- stale caches silently reuse old feature tables.',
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
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: Vertex AI Pipelines charges $0.03/run plus VM compute (~$0.10-$0.40 per cached CPU run on `e2-standard-4` when `enable_caching=True`). Compile and unit-test KFP v2 specs locally ($0), never attach GPUs to Python prep steps, and set GCS lifecycle rules on intermediate pipeline artifacts.',
        cloudCrosswalk: {
          aws: 'Amazon SageMaker Experiments + SageMaker Model Registry + SageMaker Pipelines',
          azure: 'Azure ML Managed MLflow Tracking + Azure ML Model Registry + Azure ML Pipelines',
          altDataStack: 'Self-hosted MLflow 2.x (Postgres + S3/MinIO) + Weights & Biases / Metaflow',
        },
      },
      quiz: [
        {
          id: 'q-4-5-1',
          question:
            'Why does the MLflow registration code below raise `AttributeError: \'ModelInfo\' object has no attribute \'version\'`?',
          codeSnippet: `with mlflow.start_run():
    mv = mlflow.onnx.log_model(
        onnx_model,
        artifact_path="model",
        signature=sig,
    )
client.set_registered_model_alias("fraud_gbdt", "champion", mv.version)`,
          options: [
            {
              id: 'a',
              label: '`mlflow.onnx.log_model` strips registry metadata unless `pip_requirements` pins `onnxruntime` explicitly.',
              explanation:
                'Incorrect: `pip_requirements` governs environment reproducibility, not `ModelInfo` attributes.',
            },
            {
              id: 'b',
              label: '`set_registered_model_alias` accepts legacy stage names (`"Production"`) rather than integer `ModelVersion` numbers.',
              explanation:
                'Incorrect: aliases take numeric version strings (e.g., `"4"`), which come from `ModelVersion`, not `ModelInfo`.',
            },
            {
              id: 'c',
              label: '`log_model` returns `ModelInfo` (`.model_uri`); pass it to `mlflow.register_model(...)` for `mv.version`.',
              explanation:
                'Correct! Call `mv = mlflow.register_model(model_info.model_uri, "fraud_gbdt")` to get the registered `ModelVersion` object with `.version`.',
            },
            {
              id: 'd',
              label: 'ONNX artifacts cannot be assigned MLflow Registry aliases unless wrapped inside a Python `pyfunc` class first.',
              explanation:
                'Incorrect: MLflow Model Registry tracks ONNX artifacts natively once registered via `register_model`.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-5-2',
          question:
            'A KFP v2 pipeline has `enable_caching=True`. A data engineer overwrites `gs://ml-bucket/train_latest.parquet` in place with new rows, re-runs the pipeline with identical parameters, and sees the prep step skip in 0.1s. Why?',
          codeSnippet: `@dsl.pipeline(name="fraud-train")
def pipe(dataset_uri: str = "gs://ml-bucket/train_latest.parquet"):
    prep = prep_op(uri=dataset_uri)  # enable_caching=True (default)`,
          options: [
            {
              id: 'a',
              label: 'Vertex AI Pipelines caches outputs permanently for 30 days regardless of input string changes.',
              explanation:
                'Incorrect: KFP v2 invalidates the cache immediately whenever any input parameter or URI changes.',
            },
            {
              id: 'b',
              label: 'Passing a constant `dataset_uri` disables `infer_signature` schema enforcement inside downstream steps.',
              explanation:
                'Incorrect: schema checks happen at registration/inference, independent of KFP DAG cache key hashing.',
            },
            {
              id: 'c',
              label: 'BigQuery `enable_caching=True` overrides Cloud Storage timestamps unless `e2-standard-4` VMs are selected.',
              explanation:
                'Incorrect: cache keys are computed by Vertex Pipelines control plane, independent of VM machine type.',
            },
            {
              id: 'd',
              label: 'KFP v2 hashes URI strings and params, not mutable GCS bytes; pass `dataset_sha256` or versioned URIs.',
              explanation:
                'Correct! Mutating a fixed path leaves the KFP cache key identical; pass an immutable snapshot URI or explicit `dataset_sha256` input.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-5-3',
          question:
            'Which 4-tuple of provenance metadata is strictly required to reconstruct an exact ML experiment months later?',
          options: [
            {
              id: 'a',
              label: 'Validation ROC-AUC, container hostname, training author email, and UTC wall-clock runtime.',
              explanation:
                'Incorrect: none of these let you reproduce splits, code state, randomness, or numerical libraries.',
            },
            {
              id: 'b',
              label: 'Git commit SHA (clean tree), dataset SHA-256/snapshot, hyperparams + seeds, and locked dependencies.',
              explanation:
                'Correct! All four coordinates are necessary to deterministically rebuild identical preprocessing, splits, and tree weights.',
            },
            {
              id: 'c',
              label: 'Only the exported `.onnx` model binary plus the GCS bucket URI where predictions are written.',
              explanation:
                'Incorrect: `.onnx` stores inference operators only, omitting training data provenance and code commits.',
            },
            {
              id: 'd',
              label: 'Cloud IAM service account email, Kubernetes namespace, and Prometheus `/metrics` scrape interval.',
              explanation:
                'Incorrect: deployment runtime metadata cannot reconstruct how training splits and hyperparams produced the model.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-5-4',
          question:
            'Why do modern MLflow 2.9+ and Vertex AI Model Registries prefer immutable versions (`v3`, `v4`) paired with mutable aliases (`champion`, `challenger`) over overwriting files or legacy stages?',
          options: [
            {
              id: 'a',
              label: 'Aliases give atomic promotion and instant rollback while preserving prior artifacts intact for audits.',
              explanation:
                'Correct! Flipping `champion` from `v4` back to `v3` takes milliseconds while keeping `v4` available for incident debugging.',
            },
            {
              id: 'b',
              label: 'Named aliases automatically sign container images with Cosign and upload SBOMs to Artifact Registry.',
              explanation:
                'Incorrect: container signing belongs to CI/CD supply-chain gates, not ML model registry aliases.',
            },
            {
              id: 'c',
              label: 'Immutable numeric versions automatically compress ONNX weights by 4x via INT8 quantization on push.',
              explanation:
                'Incorrect: registries store uploaded binaries verbatim without altering numerical weights.',
            },
            {
              id: 'd',
              label: 'Using aliases allows teams to promote dirty uncommitted notebook runs without failing `git status` checks.',
              explanation:
                'Incorrect: CI lineage gates should still block promotion of dirty-tree runs.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-5-5',
          question:
            'What production error does logging an explicit MLflow `ModelSignature` (`infer_signature`) plus `input_example` prevent before deployment?',
          options: [
            {
              id: 'a',
              label: 'It forces `xgboost` and `lightgbm` to share identical binary serialization headers inside Docker.',
              explanation:
                'Incorrect: signatures define input/output tensor schemas rather than unifying library internal formats.',
            },
            {
              id: 'b',
              label: 'Renamed columns, dtype drifts, or unexpected nulls fail validation upfront instead of corrupting trees.',
              explanation:
                'Correct! Explicit signatures and `mlflow.models.predict` smoke tests reject schema skew before an image ever deploys.',
            },
            {
              id: 'c',
              label: 'It removes the need for `ASOF LEFT JOIN` temporal cutoffs in upstream Feature Store backfills.',
              explanation:
                'Incorrect: signatures validate column names and types, not historical temporal causality.',
            },
            {
              id: 'd',
              label: 'It enables `enable_caching=True` inside Vertex AI Pipelines without passing dataset hashes.',
              explanation:
                'Incorrect: model signatures run at model logging/serving time and do not govern upstream KFP prep caching.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-06', 'fc-gcp-09'],
      relatedDrillIds: ['mlops-feast-pit-leakage', 'gcp-vertex-idle-l4-burn'],
      relatedExercisePath: 'exercises/python',
      roleCoreTracks: ['mlops', 'data-engineer'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'drift-slo',
    },
    {
      id: 'ch-4-6',
      actId: 'act-4',
      number: '4.6',
      title: 'Online Experimentation (A/B Testing, Power, SRM, CUPED), SHAP & Model Governance',
      subtitle:
        'Statistical power & MDE sizing, Sample Ratio Mismatch chi-square checks, peeking inflation, CUPED variance reduction, TreeSHAP attribution, and model governance',
      estimatedMinutes: 30,
      professions: ['mlops', 'de', 'gcp'],
      intuition: {
        analogy:
          'Weighing two racing kayaks only after confirming the starting line was not tilted (SRM), subtracting each paddler\'s pre-race handicap (CUPED) to spot small speed gains faster, and checking who actually pulled the oar (SHAP).',
        plainEnglish:
          'Size A/B experiments upfront from Minimum Detectable Effect and avoid daily fixed-horizon peeking, gating every readout first on a Sample Ratio Mismatch chi-square check (`p < 0.001` halts analysis). Reduce estimator variance by `1 - rho^2` with CUPED using strictly pre-assignment covariates (`ts < assign_ts`), and pair exact TreeSHAP additive explanations with proxy-bias audits and living Model Cards before promotion.',
        keyTermIds: ['cuped', 'srm', 'shap', 'p99-latency', 'data-contract'],
      },
      step1AnchorVisualId: 'struct-4-6-cuped-variance-curve',
      painFirst: {
        headline: 'Day-2 Early Peek Ships a Challenger With 53/47 Sample Ratio Mismatch & Proxy Bias',
        scenario:
          'A team stops an online fraud/checkout A/B test on Day 2 as soon as p hits `0.041`. A sticky cache bucket skewed treatment/control splits to 53%/47% (SRM), Day-7 delayed chargebacks never matured, and a compliance audit later flags `postal_code` SHAP dominance acting as an unmonitored proxy.',
        failureCost:
          'False-positive model launches, silent revenue leakage, skewed customer harm, and regulatory non-compliance under PDPA / EU AI Act audits.',
      },
      sections: [
        {
          heading: '1. Statistical Power, Minimum Detectable Effect (MDE) & The Peeking Penalty',
          paragraphs: [
            'Before routing 1% or 50% traffic to a challenger model, compute the required sample size per variant (`n ~= 16 * sigma^2 / MDE^2` for `80%` power at `alpha = 0.05`, or exact two-proportion variance). Underpowered tests miss real regressions (high Type II beta) while making lucky noise spikes look heroic.',
            'Checking `p < 0.05` every morning in a fixed-horizon t-test inflates false positives above 25%-30% ("peeking penalty"). Commit upfront to a fixed test duration spanning full weekly/payday seasonality (e.g., 14 days), OR use valid anytime sequential testing (alpha-spending / O\'Brien-Fleming boundaries or mSPRT always-valid p-values) paired with hard business guardrail metrics (p99 latency, chargeback rate, checkout crash rate).',
          ],
          bullets: [
            'Always randomize on the independent user/merchant unit rather than per-request when measuring retention or delayed chargebacks.',
            'Track primary OEC (Overall Evaluation Criterion) alongside non-negotiable guardrail gates.',
          ],
          takeaway:
            'Size sample counts from MDE before launch, span full weekly/label maturity cycles, and never early-stop fixed-horizon tests on daily peeks.',
        },
        {
          heading: '2. Sample Ratio Mismatch (SRM) Chi-Square Gating',
          paragraphs: [
            'Never trust any lift metric until you verify **Sample Ratio Mismatch (SRM)**. If your router targets a `50/50` split across 100,000 users and observes `51,200` control vs `48,800` treatment, the chi-square goodness-of-fit test (`scipy.stats.chisquare`) yields `p << 0.001` -- proving assignment bias, bot filtering skew, or telemetry loss.',
            'An SRM invalidates causal inference completely: treatment arms are no longer comparable in expectation. Halt the test, fix hashing/logging/caching skew, and discard contaminated windows before reading downstream conversion or fraud metrics.',
          ],
          takeaway:
            'Run automated SRM chi-square gates (`p < 0.001` triggers hard invalidation) ahead of every A/B lift calculation.',
        },
        {
          heading: '3. CUPED Variance Reduction & The Strict Pre-Experiment Covariate Rule',
          paragraphs: [
            'High user variance makes subtle MDEs slow to detect. **CUPED** (Controlled-experiment Using Pre-Experiment Data) adjusts each unit metric `Y` using a strongly correlated pre-assignment covariate `X`: `Y_cuped = Y - theta * (X - E[X])` where `theta = Cov(Y, X) / Var(X)`. Because `E[X_treat] = E[X_ctrl]` under valid randomization, `Y_cuped` stays unbiased while cutting variance by `(1 - rho^2)` -- at `rho = 0.7`, required sample size drops by ~49%!',
            'Strict causal invariant: **`X` MUST be measured strictly BEFORE experiment assignment (`ts < assigned_ts`)**. Using an in-experiment or post-treatment covariate (`post_assignment_clicks`) leaks treatment effects into `X` and biases the Average Treatment Effect (ATE).',
          ],
          takeaway:
            'CUPED shrinks experiment duration via `1 - rho^2` variance reduction -- strictly using pre-assignment covariates.',
        },
        {
          heading: '4. TreeSHAP Attribution, Model Cards & PDPA / EU AI Act Governance',
          paragraphs: [
            'Tree split counts exaggerate high-cardinality numeric features. **TreeSHAP** (`shap.TreeExplainer`) computes exact polynomial-time Shapley values (`O(T * L * D^2)`) satisfying local accuracy (`base_value + sum(shap_i) == f(x)`), auditing global feature reliance and per-prediction reason codes for customer appeals.',
            'Combine SHAP audits (flagging protected/proxy attributes like postcode or gender) with versioned **Model Cards** documenting intended use, slice performance (e.g., Manglish recall), calibration bounds, training/eval data lineage, PDPA consent/retention boundaries, and EU AI Act high-risk human-oversight controls.',
          ],
          takeaway:
            'Pair exact TreeSHAP attribution with proxy-bias checks and living Model Cards before releasing regulated scoring models.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'response-curve',
          id: 'struct-4-6-cuped-variance-curve',
          title: 'CUPED Variance Reduction Curve (1 - rho^2) vs Pre-Experiment Correlation',
          subtitle:
            'Remaining estimator variance Var(Y_cuped) / Var(Y) = 1 - rho^2 as correlation between outcome Y and strictly pre-assignment covariate X_pre rises.',
          presets: [
            {
              id: 'cuped-strong-covariate',
              label: 'Strong Pre-Covariate (rho = 0.70, 49% Variance Cut)',
              xLabel: 'Pre-Experiment Correlation |rho(Y, X_pre)|',
              yLabel: 'Rem. Var %',
              xMin: 0,
              xMax: 1,
              yMin: 0,
              yMax: 115,
              focusX: 0.7,
              focusY: 51,
              focusLabel: 'rho=0.70: 51% Var (-49%)',
              status: 'nominal',
              statusLabel: '49% Sample Size Saved',
              caption:
                'When pre-experiment user spend correlates rho = 0.70 with experiment-window spend (measured strictly before assignment ts < assign_ts), CUPED cuts variance to 1 - 0.70^2 = 51%, nearly halving required sample size and experiment duration without biasing ATE.',
              points: [
                { x: 0.0, y: 100.0 },
                { x: 0.15, y: 97.8 },
                { x: 0.3, y: 91.0 },
                { x: 0.45, y: 79.8 },
                { x: 0.6, y: 64.0 },
                { x: 0.7, y: 51.0 },
                { x: 0.8, y: 36.0 },
                { x: 0.9, y: 19.0 },
                { x: 0.95, y: 9.8 },
              ],
            },
            {
              id: 'cuped-weak-covariate',
              label: 'Weak Covariate (rho = 0.15)',
              xLabel: 'Pre-Experiment Correlation |rho(Y, X_pre)|',
              yLabel: 'Rem. Var %',
              xMin: 0,
              xMax: 1,
              yMin: 0,
              yMax: 115,
              focusX: 0.15,
              focusY: 97.8,
              focusLabel: 'rho=0.15: 97.8% Var (-2.2%)',
              status: 'watch',
              statusLabel: '2.2% Cut (Minimal Gain)',
              caption:
                'With a noisy or cold-start covariate (rho = 0.15), 1 - 0.15^2 = 97.8% of variance remains -- yielding only a 2.2% sample-size reduction. Never substitute an in-experiment covariate to chase higher rho; post-assignment X biases treatment lift.',
              points: [
                { x: 0.0, y: 100.0 },
                { x: 0.15, y: 97.8 },
                { x: 0.3, y: 91.0 },
                { x: 0.45, y: 79.8 },
                { x: 0.6, y: 64.0 },
                { x: 0.7, y: 51.0 },
                { x: 0.8, y: 36.0 },
                { x: 0.9, y: 19.0 },
                { x: 0.95, y: 9.8 },
              ],
            },
          ],
        },
        {
          kind: 'animated-flow',
          id: 'vis-4-6-ab-governance',
          title: 'Online Experimentation, CUPED Variance Reduction & SHAP Governance Flow',
          subtitle:
            'Deterministic bucketing, pre-assignment covariates, SRM chi-square gating, TreeSHAP audits, and Model Card sign-off',
          nodes: [
            {
              id: 'hash-assign',
              label: 'Deterministic Assignment',
              sublabel: 'hash(user_id + salt) 50/50',
              lane: 0,
              badge: 'Step 1',
              accent: 'blue',
              detail:
                'Assigns stable user/merchant cohorts deterministically before exposure without caching bias.',
            },
            {
              id: 'pre-cov',
              label: 'Pre-Experiment Covariate',
              sublabel: 'ts < assign_ts (rho=0.7)',
              lane: 0,
              badge: 'CUPED X',
              accent: 'purple',
              detail:
                'Fetches strictly pre-treatment baseline metrics so CUPED covariate expectations match across arms.',
            },
            {
              id: 'srm-gate',
              label: 'SRM Chi-Square Gate',
              sublabel: 'p >= 0.001 required',
              lane: 1,
              badge: 'Validity',
              accent: 'red',
              detail:
                'Rejects any experiment showing assignment or logging imbalance (`chi2 p < 0.001`) before lift analysis.',
            },
            {
              id: 'cuped-eval',
              label: 'CUPED + Guardrails',
              sublabel: 'Var*(1-rho^2) + p99 SLO',
              lane: 1,
              badge: 'Inference',
              gcpService: 'BigQuery',
              accent: 'green',
              detail:
                'Computes variance-reduced ATE lift alongside non-negotiable latency, chargeback, and crash guardrails.',
            },
            {
              id: 'treeshap-audit',
              label: 'TreeSHAP Proxy Audit',
              sublabel: 'Local + global attributions',
              lane: 2,
              badge: 'Explainability',
              gcpService: 'Vertex XAI',
              accent: 'orange',
              detail:
                'Verifies additive Shapley attributions on holdout predictions and checks proxy feature dominance.',
            },
            {
              id: 'model-card',
              label: 'Model Card & Governance',
              sublabel: 'PDPA + EU AI Act sign-off',
              lane: 2,
              badge: 'Release Gate',
              accent: 'green',
              detail:
                'Records slice metrics, SHAP summary, human-oversight rules, and champion promotion audit trail.',
            },
          ],
          edges: [
            { from: 'hash-assign', to: 'srm-gate', label: 'Cohort counts', animated: true },
            { from: 'hash-assign', to: 'cuped-eval', label: 'Outcome Y', animated: true },
            { from: 'pre-cov', to: 'cuped-eval', label: 'Pre-ts X', animated: true },
            { from: 'srm-gate', to: 'cuped-eval', label: 'SRM PASS', animated: true },
            { from: 'cuped-eval', to: 'treeshap-audit', label: 'Verify drivers', animated: true },
            { from: 'treeshap-audit', to: 'model-card', label: 'Publish card', animated: true },
          ],
          steps: [
            {
              title: '1. Bucket Cohorts & Lock Pre-Assignment Covariates',
              activeNodeIds: ['hash-assign', 'pre-cov', 'srm-gate', 'cuped-eval'],
              activeEdgeIndices: [0, 2],
              caption:
                'Hash stable entity IDs into arms and pull strictly pre-assignment covariates X (`ts < assign_ts`).',
            },
            {
              title: '2. Gate on Sample Ratio Mismatch First',
              activeNodeIds: ['hash-assign', 'srm-gate', 'cuped-eval'],
              activeEdgeIndices: [0, 3],
              caption:
                'Verify observed cohort counts match expected split weights via chi-square (`p >= 0.001`) before reading any lift.',
            },
            {
              title: '3. Compute CUPED Lift & Guardrail Checks',
              activeNodeIds: ['hash-assign', 'pre-cov', 'srm-gate', 'cuped-eval'],
              activeEdgeIndices: [1, 2, 3],
              caption:
                'CUPED slashes estimator variance by `(1 - rho^2)` while latency and safety guardrails prevent harmful rollouts.',
            },
            {
              title: '4. Audit TreeSHAP & Publish Governance Model Card',
              activeNodeIds: ['cuped-eval', 'treeshap-audit', 'model-card'],
              activeEdgeIndices: [4, 5],
              caption:
                'TreeSHAP checks driver sanity and proxy bias before signing off the PDPA/EU AI Act Model Card.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-4-6-ab-cuped-sim',
          simId: 'mlops-ab-cuped',
          title: 'A/B Power, SRM Chi-Square & CUPED Simulator',
          subtitle:
            'Test Sample Ratio Mismatch chi-square gating, pre-assignment CUPED variance reduction (1 - rho^2), and fixed-horizon sample sizing inside the MLOps Lab',
          targetTrack: 'mlops',
        },
      ],
      codeComparisons: [
        {
          title: 'Peeking + Contaminated CUPED vs SRM Chi-Square + Pre-Assignment CUPED + TreeSHAP',
          language: 'python',
          badLabel: 'Skips SRM, peeks daily, and leaks post-treatment covariate into CUPED',
          badCode: `# BUG 1: Zero SRM check on 53/47 skew!
# BUG 2: Uses post_assign_clicks measured AFTER treatment started -> corrupts ATE!
theta = np.cov(df["y"], df["post_assign_clicks"])[0, 1] / np.var(df["post_assign_clicks"])
df["y_cuped"] = df["y"] - theta * (df["post_assign_clicks"] - df["post_assign_clicks"].mean())
if ttest_ind(treat["y_cuped"], ctrl["y_cuped"]).pvalue < 0.05:  # Peeking Day 2!
    ship_to_100_percent()`,
          goodLabel: 'SRM Chi-Square Gate + Pre-Treatment CUPED + TreeSHAP Additivity Audit',
          goodCode: `import numpy as np
import shap
from scipy.stats import chisquare, ttest_ind

def check_srm(obs_counts: list[int], expected_ratios: list[float], alpha: float = 0.001) -> None:
    total = sum(obs_counts)
    expected = [total * r for r in expected_ratios]
    _, p_val = chisquare(f_obs=obs_counts, f_exp=expected)
    if p_val < alpha:
        raise ValueError(f"SRM detected (p={p_val:.2e} < {alpha}) -- halt and debug assignment!")

def apply_cuped(y: np.ndarray, x_pre: np.ndarray) -> np.ndarray:
    # INVARIANT: x_pre MUST be recorded strictly BEFORE randomization timestamp!
    var_x = float(np.var(x_pre, ddof=1))
    theta = float(np.cov(y, x_pre, ddof=1)[0, 1] / var_x) if var_x > 0 else 0.0
    return y - theta * (x_pre - float(np.mean(x_pre)))

check_srm([n_ctrl, n_treat], [0.5, 0.5])
explainer = shap.TreeExplainer(gbdt_model)
shap_vals = explainer.shap_values(X_audit)  # Exact additivity: base + sum(shap) == margin`,
          explanation:
            'Running `check_srm(...)` at `alpha = 0.001` catches assignment or logging skew before looking at lift, computing CUPED exclusively with pre-assignment `x_pre` cuts variance safely without biasing ATE, and `shap.TreeExplainer` audits exact feature attributions.',
        },
      ],
      internalsCallouts: [
        {
          title: 'CUPED Variance Reduction Derivation & Covariate Contamination',
          summary:
            'Linearly regressing out pre-assignment `X` shrinks estimator variance by factor `1 - rho^2`.',
          formula: 'Var(Y_cuped) = Var(Y) * (1 - rho(Y, X)^2)  |  theta* = Cov(Y, X) / Var(X)',
          deepDive: [
            'If pre-experiment spend correlates `rho = 0.70` with experiment-window spend, `1 - 0.70^2 = 0.51`, cutting variance and required sample size nearly in half.',
            'If `X` is measured AFTER assignment (`X` affected by treatment), subtracting `theta * X` subtracts real treatment effect and flips or destroys ATE estimates.',
          ],
        },
        {
          title: 'Why TreeSHAP Beats Built-In Split Count Feature Importance',
          summary:
            'Default `feature_importances_` (split count) over-credits continuous high-cardinality noise columns.',
          deepDive: [
            'TreeSHAP solves exact cooperative game-theory Shapley values over tree ensembles in `O(T * L * D^2)` (`T` trees, `L` leaves, `D` depth).',
            'Every individual decision carries exact signed additive explanations (`base_value + sum(phi_j) == raw_margin`), supporting adverse-action reasons and proxy-attribute auditing.',
          ],
        },
      ],
      gcpNotes: {
        services: ['BigQuery', 'Vertex Explainable AI', 'Cloud Logging'],
        pattern:
          'Store deterministic experiment assignment events and pre-assignment CUPED covariates in BigQuery, validate SRM in scheduled SQL/Python jobs, and log TreeSHAP / Feature Attribution checks into Vertex Model Registry metadata.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: compute TreeSHAP, SRM chi-square gates, and CUPED variance checks locally in Python (`shap.TreeExplainer` + `scipy.stats`, $0) instead of provisioning dedicated Vertex Explainable AI GPU nodes.',
        cloudCrosswalk: {
          aws: 'Amazon SageMaker Clarify (SHAP/bias) + AWS AppConfig Feature Flags / CloudWatch Evidently',
          azure: 'Azure ML Responsible AI Dashboard (SHAP, error analysis & model cards)',
          altDataStack: 'GrowthBook / Eppo / Statsig + SciPy SRM/CUPED + shap.TreeExplainer',
        },
      },
      quiz: [
        {
          id: 'q-4-6-1',
          question:
            'A 50/50 checkout model experiment collects `51,200` Control users and `48,800` Treatment users (`chi2 p = 3.1e-14`), and CUPED pulls `x_cov` from post-assignment session latency. What two flaws invalidate the +4.2% lift?',
          codeSnippet: `check_srm([51200, 48800], [0.5, 0.5])  # p = 3.1e-14!
y_adj = apply_cuped(y_outcome, x_cov=post_assignment_latency)`,
          options: [
            {
              id: 'a',
              label: '`chisquare` requires expected ratios to sum to `100` rather than probabilities summing to `1.0`.',
              explanation:
                'Incorrect: converting `0.5 * total` yields exact expected counts of `50,000` each.',
            },
            {
              id: 'b',
              label: 'A `51.2% / 48.8%` split stays within standard `+-5%` sampling noise for 100k users and needs no SRM check.',
              explanation:
                'Incorrect: for `N = 100,000`, binomial SD is only `~158` users (`0.16%`); a `1,200`-user swing is >7.5 sigma (`p = 3.1e-14`).',
            },
            {
              id: 'c',
              label: 'CUPED `theta` should equal `1.0` whenever `x_cov` is measured in milliseconds instead of revenue units.',
              explanation:
                'Incorrect: `Cov(Y, X) / Var(X)` automatically handles unit scaling; the flaw is using a post-assignment covariate.',
            },
            {
              id: 'd',
              label: 'Severe SRM (`p < 0.001`) invalidates randomization, and post-assignment covariates bias the ATE.',
              explanation:
                'Correct! Stop immediately on SRM and restrict CUPED covariates strictly to pre-assignment history (`ts < assign_ts`).',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-6-2',
          question:
            'If a pre-experiment covariate `X` correlates with outcome `Y` at `rho = 0.70`, by roughly what factor does CUPED reduce estimator variance and required sample size?',
          options: [
            {
              id: 'a',
              label: 'Variance drops by `rho^2 = 49%` (`Var_cuped = 0.51 * Var_raw`), cutting required sample size ~2x.',
              explanation:
                'Correct! `Var(Y_cuped) = Var(Y) * (1 - rho^2) = 1 - 0.49 = 0.51`, halving sample size at identical power.',
            },
            {
              id: 'b',
              label: 'Variance drops linearly by `1 - rho = 30%` only after running the experiment for 14 full days.',
              explanation:
                'Incorrect: the exact variance reduction factor is `1 - rho^2`, not `1 - rho`, and holds from any valid pre-assignment sample.',
            },
            {
              id: 'c',
              label: 'CUPED shrinks sample variance to zero whenever `theta = Cov(Y, X) / Var(X)` exceeds `0.5`.',
              explanation:
                'Incorrect: residual unexplained variance `(1 - rho^2) * Var(Y)` remains unless `rho = 1.0`.',
            },
            {
              id: 'd',
              label: 'Required sample size increases by `1 + rho^2` to compensate for estimating `theta` on combined arms.',
              explanation:
                'Incorrect: estimating `theta` pooled across arms subtracts almost zero degrees of freedom and strictly lowers variance.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-6-3',
          question:
            'Why does checking `ttest_ind(...).pvalue < 0.05` every morning for 14 days and shipping the moment it crosses `0.05` break statistical rigor?',
          options: [
            {
              id: 'a',
              label: 'Repeated peeking forces `TreeExplainer` SHAP attributions to lose local additivity across cohorts.',
              explanation:
                'Incorrect: SHAP additivity operates on model predictions, independent of experiment peeking.',
            },
            {
              id: 'b',
              label: 'Running daily `t`-tests converts user-level hash assignments into request-level random shuffling.',
              explanation:
                'Incorrect: assignment units remain deterministic, though repeated hypothesis testing inflates Type I error.',
            },
            {
              id: 'c',
              label: 'Repeated fixed-horizon peeking inflates false-positive rate far past 5%; use fixed horizon or mSPRT.',
              explanation:
                'Correct! Checking 14 correlated daily slices under fixed-horizon `alpha = 0.05` lifts false-positive rates above 25%; pre-commit to duration or use sequential alpha-spending/mSPRT.',
            },
            {
              id: 'd',
              label: 'Daily t-tests drop delayed chargeback labels permanently from BigQuery `ASOF LEFT JOIN` tables.',
              explanation:
                'Incorrect: BigQuery retains rows, though stopping early before label maturity misses delayed fraud costs.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-6-4',
          question:
            'Which invariant check confirms a `shap.TreeExplainer` output matches your GBDT model predictions correctly?',
          codeSnippet: `explainer = shap.TreeExplainer(model)
phi = explainer.shap_values(X_sample)`,
          options: [
            {
              id: 'a',
              label: 'All Shapley values `phi` across features are strictly positive (`>= 0`) and sum to `1.0` per sample row.',
              explanation:
                'Incorrect: Shapley attributions are signed contributions (negative lowers predicted risk, positive raises it) summing to `f(x) - expected_value`.',
            },
            {
              id: 'b',
              label: 'Local accuracy: `explainer.expected_value + phi.sum(axis=1)` equals the model raw margin (or prob).',
              explanation:
                'Correct! Exact additivity guarantees attributions faithfully decompose every single prediction.',
            },
            {
              id: 'c',
              label: 'The top TreeSHAP feature matches LightGBM built-in `split` count importance across all leaves.',
              explanation:
                'Incorrect: split counts are biased toward continuous high-cardinality features and often diverge from true marginal SHAP attribution.',
            },
            {
              id: 'd',
              label: 'Running `TreeExplainer` removes any correlated proxy attributes from `X_sample` automatically.',
              explanation:
                'Incorrect: SHAP surfaces proxy reliance so engineers can investigate and remediate features -- it does not scrub columns itself.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-6-5',
          question:
            'Under PDPA and EU AI Act high-risk model governance, what must accompany a fraud or credit model release beyond PR-AUC?',
          options: [
            {
              id: 'a',
              label: 'Deleting training data hashes and SHAP logs immediately after export so user attributes cannot be audited.',
              explanation:
                'Incorrect: governance requires auditable lineage and explainability records, while PII itself is scrubbed/minimized.',
            },
            {
              id: 'b',
              label: 'Disabling human review fallbacks so every calibrated score above `t*` executes irreversible account bans automatically.',
              explanation:
                'Incorrect: high-risk governance explicitly mandates human-oversight escalation and appeal paths.',
            },
            {
              id: 'c',
              label: 'A living Model Card documenting intended scope, slice metrics, SHAP proxy audits, retention & oversight.',
              explanation:
                'Correct! Model Cards connect technical lineage, per-slice fairness/performance, SHAP driver audits, and human-in-the-loop governance.',
            },
            {
              id: 'd',
              label: 'Replacing chronological embargo splits with ungrouped random splits so minority slices match overall accuracy.',
              explanation:
                'Incorrect: random splits leak future behavior and invalidate offline safety measurements.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-04', 'fc-mlops-09', 'fc-mlops-10', 'fc-mlops-11', 'fc-theory-10'],
      relatedDrillIds: ['mlops-ab-test-srm', 'mlops-manglish-macro-f1', 'mlops-feast-pit-leakage'],
      relatedExercisePath: 'exercises/data-platform',
      relatedDsaKatas: ['WeightedRouter', 'RunningMedian'],
      roleCoreTracks: ['mlops', 'data-engineer'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'ab-cuped',
    },
    {
      id: 'ch-4-7',
      actId: 'act-4',
      number: '4.7',
      title: 'PyTorch, HuggingFace & Distributed Training Bridge',
      subtitle:
        'nn.Module lifecycle, DataLoader num_workers/pin_memory bottlenecks, torch.amp BF16 vs FP16 GradScaler, model.eval()/inference_mode, and DDP vs FSDP/ZeRO sharding',
      estimatedMinutes: 35,
      professions: ['mlops', 'genai', 'systems', 'gcp'],
      intuition: {
        analogy:
          'Running a kitchen where eight chefs each own one section of a 112-page cookbook (FSDP / ZeRO-3) instead of squeezing the entire 112-page binder onto every tiny cutting board (DDP OOM), while locking the oven settings before serving customers (`eval()` + `inference_mode()`).',
        plainEnglish:
          'Eliminate GPU starvation with multi-worker `pin_memory=True` DataLoaders and dynamic padding, run BF16 mixed precision on Ampere/Ada/L4 GPUs without `GradScaler`, and shard the `16 bytes/param` mixed-precision AdamW footprint (`112 GB` for 7B) across `N` devices via FSDP `FULL_SHARD` / ZeRO-3 (`16P/N = 14 GB/GPU` on 8 GPUs). In production serving, always pair `model.eval()`, `torch.inference_mode()`, and `safetensors` weights so Dropout, BatchNorm, and retained autograd graphs never corrupt latency or VRAM.',
        keyTermIds: ['zero-offload', 'qlora', 'oom-killer', 'kv-cache', 'finops'],
      },
      step1AnchorVisualId: 'struct-4-7-zero-sharding-budget',
      painFirst: {
        headline: 'PyTorch API Returns Random Dropout Scores, Leaks VRAM & Starves GPU at 18% Utilization',
        scenario:
          'A team serves a PyTorch classifier without calling `model.eval()` or `torch.inference_mode()`, trains with `DataLoader(num_workers=0, pin_memory=False)` while padding every batch to `max_length=512`, and crashes a 24 GB GPU with OOM trying to fit a 7B mixed-precision AdamW step under naive `DDP`.',
        failureCost:
          'Non-deterministic live predictions, autograd VRAM OOM crashes in serving, 4x slower GPU training runs, and wasted multi-GPU cluster spend.',
      },
      sections: [
        {
          heading: '1. nn.Module Lifecycle, model.eval() & torch.inference_mode()',
          paragraphs: [
            'Every PyTorch `nn.Module` separates parameter registration (`__init__`) from execution (`forward`) and carries a stateful `self.training` flag defaulting to `True`. Leaving `model` in default training mode in a serving endpoint keeps `nn.Dropout` masking random activations on every request (producing `0.731` vs `0.414` on identical inputs!) and lets `nn.BatchNorm` mutate its `running_mean` and `running_var` under live traffic.',
            'Pair `model.eval()` once at startup with `with torch.inference_mode():` around every validation or live inference forward pass. Prefer `torch.inference_mode()` over `torch.no_grad()`: besides skipping autograd graph allocation (which otherwise spikes concurrent burst VRAM 2x-4x into CUDA OOM and triggers a progressive leak if any raw output tensor is retained, e.g., `recent_scores.append(logits)`), `inference_mode()` also skips tensor version-counter tracking and view metadata overhead for faster forward execution.',
          ],
          bullets: [
            'Persist and load weights with `safetensors` (zero-copy mmap, safe against arbitrary `pickle` deserialization RCE) or `torch.load(..., weights_only=True)`.',
            'Never forget `optimizer.zero_grad(set_to_none=True)` inside training loops: zeroing grads in-place allocates extra zero buffers and keeps gradient memory pinned.',
          ],
          takeaway:
            'Always invoke `model.eval()` at startup and wrap live scoring inside `torch.inference_mode()` so Dropout, BatchNorm, and autograd never corrupt serving.',
        },
        {
          heading: '2. DataLoader Bottlenecks & HuggingFace Training Hygiene',
          paragraphs: [
            'When `nvidia-smi` shows GPU utilization oscillating between `0%` and `95%` (averaging `18%`), the GPU is starved waiting on CPU data loading. Default `DataLoader(num_workers=0)` decodes, tokenizes, and collates batches synchronously on the main Python thread while the GPU sits idle, and `pin_memory=False` forces an extra host pageable-to-pinned copy before H2D DMA transfers.',
            'Fix host bottlenecks with `num_workers = 4..8`, `pin_memory=True`, `persistent_workers=True` (avoids respawning worker processes every epoch), and `prefetch_factor=2`. On HuggingFace `transformers`, export `TOKENIZERS_PARALLELISM=false` before forking `DataLoader` workers (avoids Rust Rayon thread deadlocks), use `DataCollatorWithPadding` (dynamic per-batch longest-sequence padding instead of wasting FLOPs padding short 40-token tickets to `512`), and load `.safetensors` checkpoints cleanly.',
          ],
          takeaway:
            'Feed GPUs continuously with `num_workers > 0`, `pin_memory=True`, `persistent_workers=True`, `TOKENIZERS_PARALLELISM=false`, and dynamic batch padding.',
        },
        {
          heading: '3. torch.amp Mixed Precision: BF16 vs FP16 & GradScaler',
          paragraphs: [
            'Full FP32 training wastes Tensor Core throughput and doubles activation VRAM. `torch.amp.autocast("cuda", dtype=...)` runs GEMMs/convolutions in 16-bit while preserving FP32 reductions for numerically sensitive ops (`LayerNorm`, `softmax`, cross-entropy).',
            'Understand the bit layout difference: **FP16** (`1` sign, `5` exponent, `10` mantissa bits) caps dynamic range at `65,504` (`~6e-5` min normal), so tiny gradients underflow to `0.0` unless wrapped with `torch.amp.GradScaler("cuda")` to multiply loss upward before `backward()` and unscale prior to `optimizer.step()`. **BF16** (`1` sign, `8` exponent, `7` mantissa bits) matches FP32 dynamic range up to `~3.4e38`, preventing gradient underflow/overflow on Ampere+ GPUs (RTX 30xx/40xx, A100, L4, H100) so `GradScaler` is unnecessary.',
          ],
          takeaway:
            'Prefer `bfloat16` AMP on RTX 4070/L4/A100+ without `GradScaler`; reserve `GradScaler` strictly for `float16` to guard against 5-bit exponent underflow.',
        },
        {
          heading: '4. DDP vs FSDP / ZeRO Sharding & Memory Math',
          paragraphs: [
            'Mixed-precision AdamW training consumes **`16 bytes/param`** before activations: `2` bytes BF16 weights + `2` bytes BF16 gradients + `4` bytes FP32 master weights + `4` bytes Adam `m` + `4` bytes Adam `v`. On a **7B-parameter** model (`P = 7e9`), static model+optimizer state alone demands **`7e9 * 16 = 112 GB`** (not counting activations!).',
            '**DDP (`DistributedDataParallel`)** replicates all `112 GB` of weights, gradients, and Adam states across every GPU and all-reduces gradients per bucket -- so a 7B model still OOMs every 24 GB or 80 GB card individually! **FSDP (`FullyShardedDataParallel`) / DeepSpeed ZeRO** partitions state across `N` ranks: **ZeRO-1** shards optimizer states (`4P + 12P/N`, dropping 7B on 8 GPUs to `38.5 GB/GPU`), **ZeRO-2** shards optimizer + gradients (`2P + 14P/N`, `26.25 GB/GPU`), and **ZeRO-3 / FSDP `FULL_SHARD`** shards parameters too (`16P/N`, dropping 7B static footprint across 8 GPUs from `112 GB` to `14 GB/GPU`), paired with `gradient_accumulation_steps` and `activation_checkpointing` to fit tight VRAM.',
          ],
          takeaway:
            'DDP replicates all `16 bytes/param` across GPUs; FSDP `FULL_SHARD` (ZeRO-3) divides weights, gradients, and Adam states by `N` GPUs.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'memory-budget',
          id: 'struct-4-7-zero-sharding-budget',
          title: 'Distributed Training GPU Memory per Device for 7B Model',
          subtitle:
            'Compare 16 bytes/param mixed-precision AdamW (112 GB static) sharded via FSDP / ZeRO-3 across 8 GPUs vs replicated DDP against a 24 GB L4 GPU ceiling.',
          presets: [
            {
              id: 'fsdp-zero3-8gpus-l4',
              label: 'FSDP / ZeRO-3 Across 8 GPUs (Inside 24 GB L4)',
              totalCapacity: 24,
              unit: 'GB',
              softThreshold: 20,
              hardThreshold: 24,
              softLabel: '20 GB Safe',
              hardLabel: '24 GB',
              status: 'nominal',
              statusLabel: '18.5 / 24 GB per GPU',
              caption:
                'FSDP FULL_SHARD (ZeRO-3) divides all 16 bytes/param across N = 8 ranks (112 GB / 8 = 14.0 GB/GPU static state) plus 4.5 GB checkpointed activations and all-gather buffers = 18.5 GB/GPU (77.1%), fitting cleanly inside 24 GB L4 VRAM.',
              segments: [
                {
                  id: 'zero3-params-grads',
                  label: 'BF16 Params + Grads (4P/8)',
                  value: 3.5,
                  accent: 'green',
                  detail:
                    'Sharded 2P BF16 weights (1.75 GB) + 2P BF16 gradients (1.75 GB) per rank; layers are all-gathered just-in-time and freed immediately after forward/backward.',
                },
                {
                  id: 'zero3-master',
                  label: 'FP32 Master Shard (4P/8)',
                  value: 3.5,
                  accent: 'blue',
                  detail:
                    '1/8th of the 28 GB FP32 master weights (3.5 GB/GPU) preserved in full precision for stable AdamW parameter updates.',
                },
                {
                  id: 'zero3-adam',
                  label: 'AdamW m+v Shard (8P/8)',
                  value: 7.0,
                  accent: 'purple',
                  detail:
                    '1/8th of the 56 GB first/second AdamW moment buffers (7.0 GB/GPU) updated strictly on owned parameter shards.',
                },
                {
                  id: 'zero3-acts',
                  label: 'Checkpt Acts + All-Gather',
                  value: 4.5,
                  accent: 'orange',
                  detail:
                    'Activation checkpointing, micro-batching, and transient FSDP layer all-gather + CUDA runtime buffers stay bounded within 4.5 GB/GPU.',
                },
              ],
            },
            {
              id: 'ddp-16p-oom-breach',
              label: 'Single-Device / DDP 16P Replication (OOM Breach)',
              totalCapacity: 24,
              unit: 'GB',
              hardThreshold: 24,
              hardLabel: '24 GB L4 OOM',
              status: 'critical',
              statusLabel: 'CUDA OOM (116.5 GB Needed)',
              caption:
                'DDP replicates all 16 bytes/param (2P weights + 2P grads + 4P FP32 master + 8P AdamW m/v = 112.0 GB) plus 4.5 GB activations/CUDA = 116.5 GB on EVERY GPU -- overflowing a 24 GB L4 by +92.5 GB (and even crashing an 80 GB A100/H100).',
              segments: [
                {
                  id: 'ddp-params-grads',
                  label: 'BF16 Params + Grads (4P)',
                  value: 28.0,
                  accent: 'orange',
                  detail:
                    'Full replicated 7B BF16 weights (14.0 GB) + full BF16 gradients (14.0 GB) already exceed a 24 GB L4 before optimizer states even allocate.',
                },
                {
                  id: 'ddp-master',
                  label: 'FP32 Master Weights (4P)',
                  value: 28.0,
                  accent: 'purple',
                  detail:
                    'Full replicated 28.0 GB FP32 master copy stored identically on every DDP rank.',
                },
                {
                  id: 'ddp-adam',
                  label: 'AdamW m+v States (8P)',
                  value: 56.0,
                  accent: 'red',
                  detail:
                    'Full replicated 56.0 GB FP32 AdamW momentum + variance buffers (8 bytes/param) dominate static VRAM and trigger instant CUDA OOM.',
                },
                {
                  id: 'ddp-acts',
                  label: 'Checkpt Acts + CUDA',
                  value: 4.5,
                  accent: 'yellow',
                  detail:
                    'Activations and CUDA runtime workspace add another 4.5 GB on top of 112.0 GB static state (116.5 GB total per rank).',
                },
              ],
            },
          ],
        },
        {
          kind: 'animated-flow',
          id: 'vis-4-7-pytorch-dist',
          title: 'PyTorch DataLoader -> BF16 AMP -> FSDP Sharding -> eval()/inference_mode Flow',
          subtitle:
            'End-to-end training throughput, 16 bytes/param ZeRO/FSDP sharding, safetensors export, and deterministic serving',
          nodes: [
            {
              id: 'dataloader-workers',
              label: 'Pinned DataLoader',
              sublabel: 'workers=4, pin_memory=True',
              lane: 0,
              badge: 'No Starve',
              accent: 'blue',
              detail:
                'Async worker processes + dynamic padding + pinned host RAM stream batches via DMA without stalling CUDA kernels.',
            },
            {
              id: 'bf16-amp',
              label: 'torch.amp (BF16)',
              sublabel: '8-bit exp, no GradScaler',
              lane: 0,
              badge: 'Tensor Core',
              accent: 'orange',
              detail:
                'Executes matmuls in BF16 matching FP32 dynamic range while keeping master weights/norms stable.',
            },
            {
              id: 'fsdp-shard',
              label: 'FSDP FULL_SHARD',
              sublabel: '16P / N bytes across GPUs',
              lane: 1,
              badge: 'ZeRO-3',
              accent: 'purple',
              detail:
                'All-gathers layer weights just-in-time for forward/backward and drops non-owned shards to fit 7B+ models.',
            },
            {
              id: 'grad-ckpt',
              label: 'Grad Accum & Checkpoint',
              sublabel: 'Trades ~25% FLOPs for VRAM',
              lane: 1,
              badge: 'VRAM Guard',
              accent: 'yellow',
              detail:
                'Recomputes activations during backward and accumulates micro-batches cleanly inside 8-24 GB GPUs.',
            },
            {
              id: 'safetensors-ckpt',
              label: 'safetensors Checkpoint',
              sublabel: 'No pickle RCE + git_sha',
              lane: 2,
              badge: 'Signed Artifact',
              accent: 'green',
              detail:
                'Serializes tensor buffers safely alongside model config and training dataset/git lineage.',
            },
            {
              id: 'serve-eval',
              label: 'eval() + inference_mode()',
              sublabel: 'Frozen Dropout/BN, 0 graph',
              lane: 2,
              badge: 'Deterministic',
              accent: 'green',
              detail:
                'Locks Dropout and BatchNorm running statistics and disables autograd graph allocation in serving.',
            },
          ],
          edges: [
            { from: 'dataloader-workers', to: 'bf16-amp', label: 'DMA H2D batch', animated: true },
            { from: 'bf16-amp', to: 'fsdp-shard', label: 'BF16 fwd/bwd', animated: true },
            { from: 'grad-ckpt', to: 'fsdp-shard', label: 'Bound activations', dashed: true },
            { from: 'fsdp-shard', to: 'safetensors-ckpt', label: 'Consolidate rank 0', animated: true },
            { from: 'safetensors-ckpt', to: 'serve-eval', label: 'Load weights', animated: true },
            { from: 'dataloader-workers', to: 'grad-ckpt', label: 'Micro-batches', dashed: true },
          ],
          steps: [
            {
              title: '1. Eliminate CPU DataLoader Starvation',
              activeNodeIds: ['dataloader-workers', 'bf16-amp'],
              activeEdgeIndices: [0],
              caption:
                'Multi-worker pinned-memory DataLoaders + dynamic collator padding feed BF16 Tensor Cores without idle gaps.',
            },
            {
              title: '2. Shard 16 Bytes/Param State via FSDP & Activation Checkpointing',
              activeNodeIds: ['dataloader-workers', 'bf16-amp', 'fsdp-shard', 'grad-ckpt'],
              activeEdgeIndices: [1, 2, 5],
              caption:
                'FSDP shards parameters, gradients, and AdamW states across N GPUs while checkpointing cuts activation RAM.',
            },
            {
              title: '3. Export Safe Non-Pickle Weights',
              activeNodeIds: ['fsdp-shard', 'safetensors-ckpt'],
              activeEdgeIndices: [3],
              caption:
                'Save consolidated rank-0 `.safetensors` artifacts instead of unsafe Python `pickle` `.bin` files.',
            },
            {
              title: '4. Enforce eval() + inference_mode() in Production',
              activeNodeIds: ['safetensors-ckpt', 'serve-eval'],
              activeEdgeIndices: [4],
              caption:
                'Freeze Dropout/BatchNorm and bypass autograd graphs to ensure repeatable scoring and constant VRAM.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Starved DataLoader + Train-Mode Serving vs Pinned BF16 + Hardened eval()/inference_mode()',
          language: 'python',
          badLabel: 'num_workers=0 starves GPU, missing eval()/inference_mode() spikes burst VRAM 2x-4x & leaks retained graphs',
          badCode: `# Training loop bug: synchronous CPU load + no pin_memory + no grad_scaler for FP16!
loader = DataLoader(dataset, batch_size=32, num_workers=0, pin_memory=False)
for x, y in loader:
    loss = criterion(model(x.cuda()), y.cuda())
    loss.backward(); optimizer.step(); optimizer.zero_grad()

# Serving bug: model stays in train() mode, omits inference_mode() (2x-4x burst VRAM),
# and retains raw logits across requests -> progressive autograd VRAM leak!
recent_scores: list[torch.Tensor] = []

@app.post("/score")
def predict(x: list[list[float]]):
    logits = model(torch.tensor(x, device="cuda"))
    recent_scores.append(logits)
    return {"prob": torch.sigmoid(logits).tolist()}`,
          goodLabel: 'Pinned persistent DataLoader + BF16 autocast + eval()/inference_mode() serving',
          goodCode: `import os
import torch
from torch.utils.data import DataLoader

os.environ["TOKENIZERS_PARALLELISM"] = "false"  # Prevent HF tokenizer deadlock across forked workers

train_loader = DataLoader(
    dataset,
    batch_size=32,
    shuffle=True,
    num_workers=4,
    pin_memory=True,
    persistent_workers=True,
    prefetch_factor=2,
)
for x, y in train_loader:
    x, y = x.to("cuda", non_blocking=True), y.to("cuda", non_blocking=True)
    optimizer.zero_grad(set_to_none=True)
    with torch.amp.autocast("cuda", dtype=torch.bfloat16):  # 8-bit exponent -> no GradScaler needed
        loss = criterion(model(x), y)
    loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
    optimizer.step()

# Serving startup & endpoint:
model.eval()  # Freeze Dropout masks and BatchNorm running statistics!

@app.post("/score")
def predict(x: list[list[float]]):
    with torch.inference_mode():  # Disables autograd graph retention + version counters
        inp = torch.tensor(x, dtype=torch.float32, device="cuda")
        return {"prob": torch.sigmoid(model(inp)).tolist()}`,
          explanation:
            'Setting `num_workers=4`, `pin_memory=True`, `persistent_workers=True`, and `non_blocking=True` overlaps CPU tokenization with CUDA execution; BF16 `autocast` avoids FP16 underflow without `GradScaler`; and `model.eval()` + `torch.inference_mode()` keeps live predictions deterministic without 2x-4x concurrent burst activation graphs or retained `recent_scores` VRAM leaks.',
        },
        {
          title: 'Single-GPU / Replicated DDP OOM vs FSDP FULL_SHARD + BF16 MixedPrecision',
          language: 'python',
          badLabel: 'DDP replicates full 112 GB AdamW state for a 7B model on every 24 GB GPU -> OOM',
          badCode: `from torch.nn.parallel import DistributedDataParallel as DDP

# BUG: Each GPU rank still holds FULL weights (14GB) + grads (14GB) + FP32 master+Adam (84GB) = 112 GB!
model = load_7b_bf16_model().to(local_rank)
ddp_model = DDP(model, device_ids=[local_rank])  # Immediate CUDA OOM on 24GB/80GB GPUs!`,
          goodLabel: 'FSDP FULL_SHARD shards parameters, gradients & AdamW states across N ranks',
          goodCode: `import torch
from functools import partial
from torch.distributed.fsdp import FullyShardedDataParallel as FSDP, MixedPrecision, ShardingStrategy
from torch.distributed.fsdp.wrap import transformer_auto_wrap_policy
from transformers.models.llama.modeling_llama import LlamaDecoderLayer

bf16_policy = MixedPrecision(
    param_dtype=torch.bfloat16,
    reduce_dtype=torch.bfloat16,
    buffer_dtype=torch.bfloat16,
)
wrap_policy = partial(transformer_auto_wrap_policy, transformer_layer_cls={LlamaDecoderLayer})

# Shards 16 bytes/param across N GPUs (e.g., 8 GPUs -> 112 GB / 8 = 14 GB/GPU static state!)
fsdp_model = FSDP(
    model,
    sharding_strategy=ShardingStrategy.FULL_SHARD,
    mixed_precision=bf16_policy,
    auto_wrap_policy=wrap_policy,
    device_id=torch.cuda.current_device(),
)`,
          explanation:
            'While `DDP` duplicates the entire `16 bytes/param` mixed-precision AdamW footprint on every rank, `FSDP` with `ShardingStrategy.FULL_SHARD` (ZeRO-3) partitions parameters, gradients, and optimizer states evenly across ranks, enabling 7B+ models to train cleanly inside multi-GPU nodes.',
        },
      ],
      internalsCallouts: [
        {
          title: '16 Bytes/Param Mixed-Precision AdamW Memory Breakdown & ZeRO / FSDP Sharding',
          summary:
            'Why a 7B parameter model needs ~112 GB under DDP before activations, and how ZeRO stages 1/2/3 divide that footprint by N.',
          formula: 'DDP = 16P  |  ZeRO-1 = 4P + 12P/N  |  ZeRO-2 = 2P + 14P/N  |  ZeRO-3 / FSDP FULL_SHARD = 16P/N',
          deepDive: [
            'Optimizer state holds `4B fp32_w + 4B m + 4B v = 12P` (i.e., `4P master + 8P m/v`). **ZeRO-1** shards that `12P` across `N` GPUs (`4P + 12P/N`), shrinking a 7B model on 8 GPUs from `112 GB` to `38.5 GB/GPU`.',
            '**ZeRO-2** also shards `2P` gradients (`2P + 14P/N`, `26.25 GB/GPU` on 7B/8 GPUs); **ZeRO-3 / FSDP `FULL_SHARD`** shards the `2P` BF16 parameters as well (`16P/N = 14 GB/GPU`) using inter-GPU all-gather/reduce-scatter collectives.',
          ],
        },
        {
          title: 'FP16 vs BF16 Bit Geometry & Why FP16 Needs GradScaler',
          summary:
            'Exponent bit width (`5` vs `8` bits) determines whether small gradients underflow to exact zero.',
          formula: 'FP16: 1s/5e/10m (max 65,504, min 6.1e-5)  |  BF16: 1s/8e/7m (max 3.4e38, min 1.18e-38)',
          deepDive: [
            'In FP16, gradients smaller than `~6e-5` flush to zero, stalling training unless `torch.amp.GradScaler` multiplies loss by `2^16` before `backward()` and unscales gradients prior to clipping and `optimizer.step()`.',
            'BF16 keeps the identical 8-bit exponent of IEEE-754 FP32 (losing 3 mantissa precision bits rather than dynamic range), removing `GradScaler` complexity completely on Ampere/Ada/Hopper GPUs.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Custom Training (Spot GPUs)', 'Cloud Run GPU', 'Cloud Storage'],
        pattern:
          'Develop and unit-test `nn.Module`, `DataLoader`, BF16 AMP, and QLoRA/FSDP loops locally on your RTX 4070 (`8 GB` VRAM) using gradient accumulation, then burst strictly bounded Spot training jobs on Vertex AI saving `.safetensors` checkpoints directly to GCS.',
        creditGuardrail:
          'Protect both your `$10/mo GDP` recurring credits (`us-central1`) and `$300 Trial`: run PyTorch development and small fine-tunes on your local RTX 4070 (`$0`), use optional Tier-2B `colab-labs/colab-02-pytorch-amp-profiler/lab.ipynb` (`200 CUs/mo` included in Google AI Pro, L4 `22.5 GB` VRAM at `~1.6 CU/hr` with `runtime.unassign()`) as a `$0`-extra-GCP GPU training/profiling burst alongside local RTX 4070 development, or run short-lived Spot GPU jobs that auto-terminate on completion -- NEVER deploy 24/7 Vertex AI GPU Online Endpoints (`~$540-$680/mo`) for experiments.',
        cloudCrosswalk: {
          aws: 'Amazon SageMaker Training (SMDDP / FSDP) / EC2 g5/p4d Spot instances',
          azure: 'Azure ML Distributed PyTorch / DeepSpeed ZeRO jobs on NC/ND Spot VMs',
          altDataStack: 'PyTorch FSDP / DeepSpeed / HuggingFace Accelerate + Ray Train + safetensors on Databricks or on-prem GPUs',
        },
      },
      quiz: [
        {
          id: 'q-4-7-1',
          question:
            'Why does the FastAPI PyTorch endpoint below return non-deterministic scores (`0.731` vs `0.414`) on identical payloads and eventually OOM GPU VRAM?',
          codeSnippet: `model = FraudMLP().to("cuda")
model.load_state_dict(torch.load("fraud_mlp.pt", weights_only=True))
recent_scores: list[torch.Tensor] = []

@app.post("/score")
def score(x: list[list[float]]):
    inp = torch.tensor(x, dtype=torch.float32, device="cuda")
    logits = model(inp)
    recent_scores.append(logits)  # Retains autograd graph on each request!
    return {"prob": torch.sigmoid(logits).tolist()}`,
          options: [
            {
              id: 'a',
              label: 'Missing `model.eval()` + `torch.inference_mode()` leaves Dropout stochastic, shifts BatchNorm, and leaks autograd VRAM.',
              explanation:
                'Correct! Call `model.eval()` once to freeze Dropout/BatchNorm, and wrap scoring in `with torch.inference_mode():` to prevent 2x-4x concurrent burst activation graphs and stop `recent_scores.append(logits)` from pinning autograd graphs in VRAM.',
            },
            {
              id: 'b',
              label: 'Running `nn.Module` inference in `float32` disables deterministic CUDA tensor kernels unless `GradScaler` rescales every output logit.',
              explanation:
                'Incorrect: `GradScaler` is used solely for FP16 backward gradient scaling during training, never for float32 inference.',
            },
            {
              id: 'c',
              label: 'Calling `model(x)` inside FastAPI spawns hidden worker subprocesses on every batch unless `persistent_workers=False` is configured.',
              explanation:
                'Incorrect: `persistent_workers` belongs to `DataLoader`, not synchronous `nn.Module` forward passes.',
            },
            {
              id: 'd',
              label: 'Setting `batch_size=1` prevents PyTorch `BatchNorm2d` layers from reading stored running mean and variance during live inference.',
              explanation:
                'Incorrect: `BatchNorm` uses stored running statistics cleanly even for `batch_size=1` once `model.eval()` has been called.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-4-7-2',
          question:
            'Your GPU training loop hovers at 18% utilization between steps while CPU core 0 sits pegged at 100%. Inspect the snippet -- what bottlenecks throughput?',
          codeSnippet: `loader = DataLoader(
    hf_dataset,
    batch_size=32,
    num_workers=0,
    pin_memory=False,
    collate_fn=pad_all_to_fixed_512,
)`,
          options: [
            {
              id: 'a',
              label: 'PyTorch `DataLoader` forces `pin_memory=True` on CPU workers automatically when `num_workers=0`, exhausting PCIe host bandwidth.',
              explanation:
                'Incorrect: `pin_memory=False` keeps host tensors in pageable RAM, forcing an extra staging copy before DMA transfer.',
            },
            {
              id: 'b',
              label: 'Setting `TOKENIZERS_PARALLELISM=true` doubles GPU Tensor Core throughput by streaming unpadded variable-length lists directly to CUDA.',
              explanation:
                'Incorrect: HuggingFace tokenizers deadlock when forked alongside `num_workers > 0` unless `TOKENIZERS_PARALLELISM=false`, and CUDA batches still need dynamic collator padding.',
            },
            {
              id: 'c',
              label: 'HuggingFace `.safetensors` files decompress weights dynamically on each mini-batch inside the main Python thread, blocking GPU feeds.',
              explanation:
                'Incorrect: `.safetensors` weights load once into memory via mmap before training; batch preparation is what blocked the main thread.',
            },
            {
              id: 'd',
              label: 'Single-process `num_workers=0` plus missing `pin_memory=True` and static max-len padding starves the GPU between steps.',
              explanation:
                'Correct! Use `num_workers >= 4`, `pin_memory=True` (+ `non_blocking=True`), `persistent_workers=True`, and dynamic per-batch padding.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-4-7-3',
          question:
            'Why does `torch.amp.autocast("cuda", dtype=torch.bfloat16)` avoid `GradScaler`, whereas `dtype=torch.float16` requires `GradScaler`?',
          codeSnippet: `with torch.amp.autocast("cuda", dtype=torch.bfloat16):
    loss = model(x).loss
loss.backward()
optimizer.step()`,
          options: [
            {
              id: 'a',
              label: 'BF16 reserves 10 mantissa bits and 5 exponent bits, overflowing past `65,504` unless paired with `torch.amp.GradScaler`.',
              explanation:
                'Incorrect: `5` exponent / `10` mantissa describes FP16; BF16 has `8` exponent and `7` mantissa bits.',
            },
            {
              id: 'b',
              label: 'BF16 uses an 8-bit exponent (range `~3.4e38`) matching FP32, avoiding underflow so `GradScaler` is unnecessary.',
              explanation:
                'Correct! BF16 shares FP32 exponent width (`1s/8e/7m`), so small gradients stay representable without loss-scaling gymnastics.',
            },
            {
              id: 'c',
              label: 'FP16 eliminates gradient underflow without loss scaling because PyTorch casts AdamW momentum and variance tensors to FP16 too.',
              explanation:
                'Incorrect: AdamW keeps FP32 master/moment states, and FP16 activations/gradients need `GradScaler` specifically because of 5-bit exponent underflow.',
            },
            {
              id: 'd',
              label: 'Enabling `torch.amp.autocast(dtype=torch.bfloat16)` disables backpropagation on `nn.Linear` layers unless `.to(torch.float16)` is called.',
              explanation:
                'Incorrect: `autocast` propagates gradients cleanly through `nn.Linear` and `Conv2d` in BF16.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-4-7-4',
          question:
            'Roughly how much static GPU memory per GPU does a **7B-parameter** model require for weights, gradients, FP32 master copy, and AdamW states under standard `DDP` (before activations)?',
          options: [
            {
              id: 'a',
              label: 'Around `~28 GB` (`4 bytes/param`), because DDP shards optimizer `m`/`v` states equally across all `8` GPUs before the first backward pass.',
              explanation:
                'Incorrect: standard `DDP` replicates optimizer states on every rank; sharding optimizer states requires ZeRO / FSDP.',
            },
            {
              id: 'b',
              label: 'Around `~14 GB` (`2 bytes/param`), because `bf16` weights shrink AdamW momentum, variance, and FP32 master weights down to 16-bit floats.',
              explanation:
                'Incorrect: `14 GB` covers only BF16 parameters alone (`2 * 7e9`), omitting gradients, FP32 master weights, and Adam `m`/`v`.',
            },
            {
              id: 'c',
              label: 'Around `~112 GB` (`16 bytes/param`), replicated across every DDP rank without ZeRO/FSDP sharding.',
              explanation:
                'Correct! `2B` BF16 weights + `2B` grads + `4B` FP32 copy + `4B` `m` + `4B` `v` = `16 * 7e9 = 112 GB` per GPU under DDP.',
            },
            {
              id: 'd',
              label: 'Around `~56 GB` (`8 bytes/param`), because PyTorch stores only gradients and BF16 weights when `DDP` initializes NCCL buckets.',
              explanation:
                'Incorrect: AdamW adds `8 bytes/param` for `m` and `v` plus `4 bytes/param` for FP32 master weights.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-4-7-5',
          question:
            'When a 7B BF16 training run OOMs on an 8x 24 GB GPU node under `DDP`, which distributed strategy shrinks static memory by `N = 8` without switching to FP32?',
          options: [
            {
              id: 'a',
              label: 'Use `FSDP` (`FULL_SHARD`) + `activation_checkpointing` + BF16 `MixedPrecision` + gradient accumulation across ranks.',
              explanation:
                'Correct! `FSDP FULL_SHARD` (ZeRO-3) reduces `112 GB` static state down to `14 GB/GPU`, while activation checkpointing bounds sequence memory.',
            },
            {
              id: 'b',
              label: 'Switch `DistributedDataParallel` to `DataParallel` on thread 0 so GPU 0 automatically offloads optimizer tensors over PCIe.',
              explanation:
                'Incorrect: legacy single-process `DataParallel` worsens GPU 0 imbalance and adds Python GIL overhead.',
            },
            {
              id: 'c',
              label: 'Increase `DataLoader` `prefetch_factor` to `64` and `num_workers` to `32` so host CPU memory buffers all transformer activations.',
              explanation:
                'Incorrect: `DataLoader` buffers input batches in host RAM and never reduces GPU model/optimizer or activation memory.',
            },
            {
              id: 'd',
              label: 'Replace `safetensors` checkpoints with Python `pickle` `.bin` weights and disable `torch.cuda.synchronize()` between backward hooks.',
              explanation:
                'Incorrect: checkpoint format does not reduce training VRAM, and disabling synchronization cannot shrink AdamW optimizer footprint.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-17'],
      relatedDrillIds: ['mlops-pytorch-eval-mode-dropout-drift', 'gcp-vertex-idle-l4-burn'],
      relatedExercisePath: 'exercises/python',
      relatedLabTrack: 'mlops',
      relatedLabTab: 'vram',
      roleCoreTracks: ['mlops', 'applied-genai'],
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
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-04 --repo ~/beelzebub-capstones/cap-04 --json --out VERIFY_REPORT.json',
  summary:
    'Build a 100% offline reproducible ML pipeline: DuckDB/Feast Point-in-Time ASOF feature joins with temporal embargo splits, deterministic LightGBM/XGBoost training + ONNX parity tests, probability calibration + cost-weighted thresholds, and MLflow/Vertex-ready lineage artifacts.',
  asmodeusScaffoldCmd: 'mkdir -p ~/beelzebub-capstones/cap-04 && cd ~/beelzebub-capstones/cap-04 && git init -b main && uv init --package --python 3.12 --vcs none',
  gcpOptionalExtension:
    'Optional GCP extension: compile your KFP v2 pipeline spec JSON (`kfp.compiler.Compiler().compile(...)`) locally ($0) and optionally run ONE cached Vertex AI Pipelines execution (~$0.10-$0.40) using partitioned BigQuery sources without leaving any Vertex Feature Store online serving node or GPU endpoint alive.',
  cloudLabMode: {
    labId: 'lab-05-ephemeral-burst',
    labPath: 'cloud-labs/lab-05-ephemeral-burst/vertex-kfp',
    title: 'Tier-2 Cloud Lab: Cached CPU Vertex AI Pipelines (KFP v2) Burst',
    estMonthlyUsd: '$0.10-$0.40 per cached CPU KFP v2 run ($0 idle)',
    deployCmd:
      'python3 cloud-labs/lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py --dry-run && (gcloud storage buckets describe "gs://${PROJECT_ID}-vertex-staging" >/dev/null 2>&1 || gcloud storage buckets create "gs://${PROJECT_ID}-vertex-staging" --project="${PROJECT_ID}" --location=us-central1 --uniform-bucket-level-access) && python3 cloud-labs/lab-05-ephemeral-burst/vertex-kfp/run_cpu_pipeline.py --project "${PROJECT_ID}" --staging-bucket "gs://${PROJECT_ID}-vertex-staging" --submit',
    auditCmd:
      'python3 cloud-labs/tools/cloud_audit.py --project "${PROJECT_ID}" --lab-id lab-05-ephemeral-burst --json --strict-exit > CLOUD_AUDIT.json',
    teardownCmd:
      '(gcloud storage rm -r "gs://${PROJECT_ID}-vertex-staging/kfp-root" 2>/dev/null || true) && bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-05-ephemeral-burst/vertex-kfp "${PROJECT_ID}" lab-05-ephemeral-burst',
    guardrails: [
      'Run --dry-run offline ($0) first to confirm enable_caching=True and CPU-only e2-standard-4 machine specs.',
      'Pin region us-central1 to protect both $10/mo GDP recurring credits and $300 Trial.',
      'Never leave a Vertex Feature Store online serving node (~$95+/mo) or 24/7 GPU Endpoint (~$540+/mo) deployed.',
      'Run cloud_audit.py --strict-exit after every burst and verify zeroBillableIdle: true.',
    ],
  },
  gitRequirements: [
    'Initialize a clean repository (`main` protected workflow via feature branches `feat/...`, `fix/...`) with Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`).',
    'Never commit `.env`, `mlruns/`, large raw datasets, or `.pyc`/`__pycache__/` artifacts (`.gitignore` enforced).',
    'Create an annotated milestone tag (`git tag -a v0.4.0 -m "capstone 4 submission"`) on the final tested `main` commit.',
    'Run `python3 capstones/tools/git_audit.py <repo_path> --json --require-tag --min-conventional-rate 0.90 --max-direct-main 2` and pass with zero hygiene errors.',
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
        'Passes `git_audit.py --require-tag --min-conventional-rate 0.90 --max-direct-main 2` cleanly, follows branch/Conventional Commit discipline, and delivers passing pytest suite.',
    },
  ],
  localSimCommand:
    'mkdir -p ~/beelzebub-capstones/cap-04 && git -C ~/beelzebub-capstones/cap-04 init -b main',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-04-pit-gbdt`) with branch protection requiring pull requests on `main`.',
    'Develop PIT join, deterministic GBDT + ONNX export, and calibration/eval modules across feature branches (`feat/pit-join`, `feat/gbdt-onnx`, `feat/eval-lineage`).',
    'Ensure GitHub Actions or local `pytest` executes leakage traps, ONNX parity assertions, and calibration checks before merging each PR.',
    'Tag the completed `main` release (`git tag -a v0.4.0 -m "capstone 4 complete"`), run `python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-04 --json --require-tag --min-conventional-rate 0.90 --max-direct-main 2 > GIT_AUDIT.json`, and feed the output to the Solo AI Grader.',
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
  "passed": <true if totalScore >= 80 and audit_passed == true>,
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
