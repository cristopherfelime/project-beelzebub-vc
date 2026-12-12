# Mathematics for Engineering Decisions Katas (`exercises/math/`)

Standalone **100% offline**, pure Python 3.12 stdlib kata pack (zero `numpy`, `scipy`, or `pandas` required) supporting the C3 supplemental lessons linked to Acts 4 and 6.

## Included Katas & Public Contracts

All public `TypedDict` contracts (`VectorAnalysisResult`, `BinomialDistributionResult`, `BayesFraudResult`, `GradientStep`, `GradientDescentResult`, `InferenceResult`, `ExperimentDesignResult`) are declared directly in `starter/math_foundations.py` so you can solve `.practice/math_foundations.py` without peeking at `solutions/math_foundations.py`.

1. **`analyze_vectors(a, b, *, truncate_dim=None) -> VectorAnalysisResult`** (Acts 4 & 6) -- Dot product, L2 norms, cosine similarity (orthogonal, parallel, anti-parallel, zero-norm -> `None`), and Matryoshka Representation Learning (MRL) truncated slice re-normalization.
2. **`simulate_binomial_distribution(n_trials, p_event, n_samples, *, seed=42) -> BinomialDistributionResult`** (Chapters 4.1-4.3) -- Exact normalized binomial PMF (sums to `1.0`), theoretical expected value `n * p` and variance `n * p * (1 - p)`, and deterministic seeded empirical simulation with histogram, mean, and sample variance.
3. **`evaluate_bayes_fraud(population, prevalence, sensitivity, specificity) -> BayesFraudResult`** (Chapters 4.1-4.3) -- Expected fraud confusion counts (`tp`, `fp`, `fn`, `tn`), Bayes posterior `P(fraud | alert)`, NPV, alert rate, false-alarm ratio, and zero-denominator safe handling (`None` when `tp + fp == 0`).
4. **`run_quadratic_gradient_descent(x0, curvature_k, learning_rate, steps, *, x_star=0.0, offset=0.0, fd_eps=1e-6) -> GradientDescentResult`** (Chapter 4.7) -- Analytic vs central finite-difference gradient verification, gradient descent trajectory on `0.5 * k * (x - x*)^2 + c`, and stability classification (`eta < 2/k` convergent, `eta == 2/k` marginal oscillation, `eta > 2/k` divergent overshoot) with strictly finite outputs.
5. **`bootstrap_ci_and_multiple_testing(samples, *, n_resamples=1000, confidence_level=0.95, null_mean=0.0, num_hypotheses=1, seed=42) -> InferenceResult`** (Chapter 4.6) -- Deterministic fixed-seed percentile bootstrap confidence interval, null-value inclusion check, Bonferroni adjusted alpha (`alpha / m`), and uncorrected family-wise error rate `1 - (1 - alpha)^m`.
6. **`design_ab_experiment(baseline_rate, mde, *, alpha=0.05, power=0.80, treatment_allocation=0.50, planned_peeks=1) -> ExperimentDesignResult`** (Chapter 4.6) -- Two-sample proportion power sample size using stdlib `statistics.NormalDist().inv_cdf`, unequal allocation penalty (`1 / (4 * r * (1 - r))`) and imbalance warning (`r != 0.5`), and optional-stopping peeking inflation caution.

## Offline Commands

Run reference solutions via pytest directly:

```bash
BEELZEBUB_TARGET=solutions exercises/python/.venv/bin/pytest -q exercises/math
```

Or drill in an isolated `.practice/` sandbox once wired into `exercises/kata.py`:

```bash
BEELZEBUB_TARGET=practice exercises/python/.venv/bin/pytest -q exercises/math
```
