"""C3 Mathematics for Engineering Decisions Katas (Reference Solutions).

Pure Python 3.12 standard library only (zero numpy/scipy/pandas, 100% offline).
"""

from __future__ import annotations

import math
import random
from statistics import NormalDist
from typing import Sequence, TypedDict


class VectorAnalysisResult(TypedDict):
    dot_product: float
    norm_a: float
    norm_b: float
    cosine_similarity: float | None
    relationship: str
    truncated_dim: int | None
    truncated_a_unit: list[float] | None
    truncated_b_unit: list[float] | None
    truncated_cosine_similarity: float | None


class BinomialDistributionResult(TypedDict):
    n_trials: int
    p_event: float
    n_samples: int
    seed: int
    exact_pmf: dict[int, float]
    pmf_sum: float
    expected_value: float
    theoretical_variance: float
    empirical_counts: dict[int, int]
    empirical_pmf: dict[int, float]
    empirical_mean: float
    empirical_variance: float


class BayesFraudResult(TypedDict):
    population: int
    prevalence: float
    sensitivity: float
    specificity: float
    tp: float
    fp: float
    fn: float
    tn: float
    posterior_fraud_given_alert: float | None
    negative_predictive_value: float | None
    alert_rate: float | None
    false_alarm_ratio: float | None


class GradientStep(TypedDict):
    step: int
    x: float
    loss: float
    grad: float


class GradientDescentResult(TypedDict):
    analytic_grad_x0: float
    finite_diff_grad_x0: float
    grad_check_abs_error: float
    stability_limit: float
    regime: str
    trajectory: list[GradientStep]
    final_x: float
    final_loss: float
    converged: bool
    diverged: bool


class InferenceResult(TypedDict):
    seed: int
    point_estimate: float
    confidence_level: float
    ci_low: float
    ci_high: float
    ci_width: float
    null_mean: float
    contains_null: bool
    alpha: float
    num_hypotheses: int
    bonferroni_alpha: float
    fwer_uncorrected: float
    multiple_testing_warning: bool


class ExperimentDesignResult(TypedDict):
    baseline_rate: float
    treatment_rate: float
    mde: float
    alpha: float
    power: float
    treatment_allocation: float
    required_control_n: int
    required_treatment_n: int
    required_total_n: int
    balanced_total_n: int
    allocation_imbalance_factor: float
    imbalance_warning: bool
    planned_peeks: int
    peeking_warning: bool
    peeking_upper_bound_fwer: float
    bonferroni_per_peek_alpha: float


_STD_NORMAL = NormalDist(0.0, 1.0)


def _as_finite_float(value: object, name: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{name} must be a real number, got {type(value).__name__}")
    out = float(value)
    if not math.isfinite(out):
        raise ValueError(f"{name} must be finite, got {value!r}")
    return out


def _as_strict_int(value: object, name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{name} must be an integer, got {type(value).__name__}")
    return value


def _l2_norm(vec: Sequence[float]) -> float:
    return math.sqrt(sum(x * x for x in vec))


def _clamp_unit(value: float) -> float:
    return max(-1.0, min(1.0, value))


def analyze_vectors(
    a: Sequence[float],
    b: Sequence[float],
    *,
    truncate_dim: int | None = None,
) -> VectorAnalysisResult:
    """Compute dot product, L2 norms, cosine similarity, and optional MRL truncation."""
    vec_a = [_as_finite_float(v, "a") for v in a]
    vec_b = [_as_finite_float(v, "b") for v in b]
    if not vec_a or len(vec_a) != len(vec_b):
        raise ValueError("Vectors a and b must be non-empty and have identical lengths")

    dot = sum(x * y for x, y in zip(vec_a, vec_b))
    norm_a = _l2_norm(vec_a)
    norm_b = _l2_norm(vec_b)

    if norm_a == 0.0 or norm_b == 0.0:
        cos_sim: float | None = None
        relationship = "zero-norm"
    else:
        cos_sim = _clamp_unit(dot / (norm_a * norm_b))
        if abs(cos_sim) <= 1e-9:
            relationship = "orthogonal"
        elif cos_sim >= 1.0 - 1e-9:
            relationship = "parallel"
        elif cos_sim <= -1.0 + 1e-9:
            relationship = "anti-parallel"
        else:
            relationship = "oblique"

    truncated_a_unit: list[float] | None = None
    truncated_b_unit: list[float] | None = None
    truncated_cos: float | None = None
    if truncate_dim is not None:
        tdim = _as_strict_int(truncate_dim, "truncate_dim")
        if tdim < 1 or tdim > len(vec_a):
            raise ValueError(f"truncate_dim must be in [1, {len(vec_a)}], got {tdim}")
        sub_a = vec_a[:tdim]
        sub_b = vec_b[:tdim]
        t_norm_a = _l2_norm(sub_a)
        t_norm_b = _l2_norm(sub_b)
        if t_norm_a > 0.0:
            truncated_a_unit = [x / t_norm_a for x in sub_a]
        if t_norm_b > 0.0:
            truncated_b_unit = [x / t_norm_b for x in sub_b]
        if truncated_a_unit is not None and truncated_b_unit is not None:
            truncated_cos = _clamp_unit(
                sum(x * y for x, y in zip(truncated_a_unit, truncated_b_unit))
            )
    else:
        tdim = None

    return {
        "dot_product": dot,
        "norm_a": norm_a,
        "norm_b": norm_b,
        "cosine_similarity": cos_sim,
        "relationship": relationship,
        "truncated_dim": tdim,
        "truncated_a_unit": truncated_a_unit,
        "truncated_b_unit": truncated_b_unit,
        "truncated_cosine_similarity": truncated_cos,
    }


def simulate_binomial_distribution(
    n_trials: int,
    p_event: float,
    n_samples: int,
    *,
    seed: int = 42,
) -> BinomialDistributionResult:
    """Compute exact normalized binomial PMF and deterministic seeded empirical draws."""
    n = _as_strict_int(n_trials, "n_trials")
    m = _as_strict_int(n_samples, "n_samples")
    seed_i = _as_strict_int(seed, "seed")
    p = _as_finite_float(p_event, "p_event")

    if n < 1:
        raise ValueError(f"n_trials must be >= 1, got {n}")
    if m < 1:
        raise ValueError(f"n_samples must be >= 1, got {m}")
    if p < 0.0 or p > 1.0:
        raise ValueError(f"p_event must be in [0, 1], got {p}")

    q = 1.0 - p
    raw_pmf: dict[int, float] = {}
    for k in range(n + 1):
        raw_pmf[k] = float(math.comb(n, k)) * (p**k) * (q ** (n - k))
    raw_total = sum(raw_pmf.values())
    exact_pmf = {k: val / raw_total for k, val in raw_pmf.items()}
    pmf_sum = sum(exact_pmf.values())

    rng = random.Random(seed_i)
    counts: dict[int, int] = {k: 0 for k in range(n + 1)}
    draws: list[int] = []
    for _ in range(m):
        successes = sum(1 for _ in range(n) if rng.random() < p)
        counts[successes] += 1
        draws.append(successes)

    empirical_pmf = {k: counts[k] / m for k in range(n + 1)}
    emp_mean = sum(draws) / m
    if m > 1:
        emp_var = sum((x - emp_mean) ** 2 for x in draws) / (m - 1)
    else:
        emp_var = 0.0

    return {
        "n_trials": n,
        "p_event": p,
        "n_samples": m,
        "seed": seed_i,
        "exact_pmf": exact_pmf,
        "pmf_sum": pmf_sum,
        "expected_value": n * p,
        "theoretical_variance": n * p * q,
        "empirical_counts": counts,
        "empirical_pmf": empirical_pmf,
        "empirical_mean": emp_mean,
        "empirical_variance": emp_var,
    }


def evaluate_bayes_fraud(
    population: int,
    prevalence: float,
    sensitivity: float,
    specificity: float,
) -> BayesFraudResult:
    """Compute expected confusion counts and safe Bayes fraud posterior probability."""
    pop = _as_strict_int(population, "population")
    prev = _as_finite_float(prevalence, "prevalence")
    sens = _as_finite_float(sensitivity, "sensitivity")
    spec = _as_finite_float(specificity, "specificity")

    if pop < 0:
        raise ValueError(f"population must be >= 0, got {pop}")
    for name, val in (("prevalence", prev), ("sensitivity", sens), ("specificity", spec)):
        if val < 0.0 or val > 1.0:
            raise ValueError(f"{name} must be in [0, 1], got {val}")

    positives = pop * prev
    negatives = pop * (1.0 - prev)
    tp = positives * sens
    fn = positives * (1.0 - sens)
    tn = negatives * spec
    fp = negatives * (1.0 - spec)

    alerts = tp + fp
    non_alerts = tn + fn

    posterior = (tp / alerts) if alerts > 0.0 else None
    npv = (tn / non_alerts) if non_alerts > 0.0 else None
    alert_rate = (alerts / pop) if pop > 0 else None
    false_alarm_ratio = (fp / alerts) if alerts > 0.0 else None

    return {
        "population": pop,
        "prevalence": prev,
        "sensitivity": sens,
        "specificity": spec,
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "posterior_fraud_given_alert": posterior,
        "negative_predictive_value": npv,
        "alert_rate": alert_rate,
        "false_alarm_ratio": false_alarm_ratio,
    }


def run_quadratic_gradient_descent(
    x0: float,
    curvature_k: float,
    learning_rate: float,
    steps: int,
    *,
    x_star: float = 0.0,
    offset: float = 0.0,
    fd_eps: float = 1e-6,
) -> GradientDescentResult:
    """Check analytic vs finite-difference gradient and simulate quadratic GD."""
    x_init = _as_finite_float(x0, "x0")
    k = _as_finite_float(curvature_k, "curvature_k")
    eta = _as_finite_float(learning_rate, "learning_rate")
    n_steps = _as_strict_int(steps, "steps")
    target = _as_finite_float(x_star, "x_star")
    c_off = _as_finite_float(offset, "offset")
    eps = _as_finite_float(fd_eps, "fd_eps")

    if k <= 0.0:
        raise ValueError(f"curvature_k must be > 0, got {k}")
    if eta <= 0.0:
        raise ValueError(f"learning_rate must be > 0, got {eta}")
    if n_steps < 1:
        raise ValueError(f"steps must be >= 1, got {n_steps}")
    if eps <= 0.0:
        raise ValueError(f"fd_eps must be > 0, got {eps}")

    def loss_fn(x: float) -> float:
        return 0.5 * k * ((x - target) ** 2) + c_off

    def grad_fn(x: float) -> float:
        return k * (x - target)

    analytic_grad_x0 = grad_fn(x_init)
    finite_diff_grad_x0 = (loss_fn(x_init + eps) - loss_fn(x_init - eps)) / (2.0 * eps)
    grad_check_abs_error = abs(analytic_grad_x0 - finite_diff_grad_x0)

    stability_limit = 2.0 / k
    if math.isclose(eta, stability_limit, rel_tol=1e-12, abs_tol=1e-12):
        regime = "marginal_oscillation"
    elif eta < stability_limit:
        regime = "convergent"
    else:
        regime = "divergent_overshoot"

    trajectory: list[GradientStep] = []
    x_curr = x_init
    initial_err = abs(x_init - target)
    overflow_stopped = False

    for step_idx in range(n_steps + 1):
        loss_curr = loss_fn(x_curr)
        grad_curr = grad_fn(x_curr)
        if not (math.isfinite(x_curr) and math.isfinite(loss_curr) and math.isfinite(grad_curr)):
            overflow_stopped = True
            break
        trajectory.append(
            {
                "step": step_idx,
                "x": x_curr,
                "loss": loss_curr,
                "grad": grad_curr,
            }
        )
        if step_idx == n_steps:
            break
        x_next = x_curr - eta * grad_curr
        if not math.isfinite(x_next) or abs(x_next) > 1e140:
            overflow_stopped = True
            break
        x_curr = x_next

    final_pt = trajectory[-1]
    final_err = abs(final_pt["x"] - target)
    diverged = (regime == "divergent_overshoot" and (overflow_stopped or final_err > initial_err))
    converged = (
        regime == "convergent"
        and not overflow_stopped
        and (final_err <= 1e-6 or (initial_err > 0.0 and final_err < initial_err))
    )

    return {
        "analytic_grad_x0": analytic_grad_x0,
        "finite_diff_grad_x0": finite_diff_grad_x0,
        "grad_check_abs_error": grad_check_abs_error,
        "stability_limit": stability_limit,
        "regime": regime,
        "trajectory": trajectory,
        "final_x": final_pt["x"],
        "final_loss": final_pt["loss"],
        "converged": converged,
        "diverged": diverged,
    }


def _percentile(sorted_vals: Sequence[float], q: float) -> float:
    n = len(sorted_vals)
    pos = q * (n - 1)
    lo = math.floor(pos)
    hi = math.ceil(pos)
    if lo == hi:
        return sorted_vals[lo]
    frac = pos - lo
    return sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac


def bootstrap_ci_and_multiple_testing(
    samples: Sequence[float],
    *,
    n_resamples: int = 1000,
    confidence_level: float = 0.95,
    null_mean: float = 0.0,
    num_hypotheses: int = 1,
    seed: int = 42,
) -> InferenceResult:
    """Run deterministic bootstrap CI and compute Bonferroni / FWER diagnostics."""
    vals = [_as_finite_float(v, "samples") for v in samples]
    if len(vals) < 2:
        raise ValueError("samples must contain at least 2 finite values")
    resamples = _as_strict_int(n_resamples, "n_resamples")
    if resamples < 50:
        raise ValueError(f"n_resamples must be >= 50, got {resamples}")
    conf = _as_finite_float(confidence_level, "confidence_level")
    if conf <= 0.0 or conf >= 1.0:
        raise ValueError(f"confidence_level must be in (0, 1), got {conf}")
    null_val = _as_finite_float(null_mean, "null_mean")
    m_hyp = _as_strict_int(num_hypotheses, "num_hypotheses")
    if m_hyp < 1:
        raise ValueError(f"num_hypotheses must be >= 1, got {m_hyp}")
    seed_i = _as_strict_int(seed, "seed")

    n = len(vals)
    point_estimate = sum(vals) / n
    rng = random.Random(seed_i)
    boot_means: list[float] = []
    for _ in range(resamples):
        total = 0.0
        for _ in range(n):
            total += vals[rng.randrange(n)]
        boot_means.append(total / n)
    boot_means.sort()

    alpha = 1.0 - conf
    ci_low = _percentile(boot_means, alpha / 2.0)
    ci_high = _percentile(boot_means, 1.0 - alpha / 2.0)
    ci_width = ci_high - ci_low
    contains_null = ci_low <= null_val <= ci_high

    bonferroni_alpha = alpha / m_hyp
    fwer_uncorrected = 1.0 - ((1.0 - alpha) ** m_hyp)

    return {
        "seed": seed_i,
        "point_estimate": point_estimate,
        "confidence_level": conf,
        "ci_low": ci_low,
        "ci_high": ci_high,
        "ci_width": ci_width,
        "null_mean": null_val,
        "contains_null": contains_null,
        "alpha": alpha,
        "num_hypotheses": m_hyp,
        "bonferroni_alpha": bonferroni_alpha,
        "fwer_uncorrected": fwer_uncorrected,
        "multiple_testing_warning": m_hyp > 1,
    }


def _two_proportion_total_n(
    p1: float, p2: float, alpha: float, power: float, r: float
) -> tuple[int, int, int]:
    z_alpha = _STD_NORMAL.inv_cdf(1.0 - alpha / 2.0)
    z_beta = _STD_NORMAL.inv_cdf(power)
    p_bar = (1.0 - r) * p1 + r * p2
    se_null = math.sqrt(p_bar * (1.0 - p_bar) * (1.0 / (1.0 - r) + 1.0 / r))
    se_alt = math.sqrt((p1 * (1.0 - p1)) / (1.0 - r) + (p2 * (1.0 - p2)) / r)
    raw_total = ((z_alpha * se_null + z_beta * se_alt) / abs(p2 - p1)) ** 2
    total_est = max(2, math.ceil(raw_total))
    n_treat = max(1, math.ceil(r * total_est))
    n_ctrl = max(1, math.ceil((1.0 - r) * total_est))
    return n_ctrl, n_treat, n_ctrl + n_treat


def design_ab_experiment(
    baseline_rate: float,
    mde: float,
    *,
    alpha: float = 0.05,
    power: float = 0.80,
    treatment_allocation: float = 0.50,
    planned_peeks: int = 1,
) -> ExperimentDesignResult:
    """Compute two-sample proportion power, imbalance penalty, and peeking caution."""
    p1 = _as_finite_float(baseline_rate, "baseline_rate")
    delta = _as_finite_float(mde, "mde")
    a = _as_finite_float(alpha, "alpha")
    pwr = _as_finite_float(power, "power")
    r = _as_finite_float(treatment_allocation, "treatment_allocation")
    peeks = _as_strict_int(planned_peeks, "planned_peeks")

    if p1 <= 0.0 or p1 >= 1.0:
        raise ValueError(f"baseline_rate must be in (0, 1), got {p1}")
    if delta <= 0.0:
        raise ValueError(f"mde must be > 0, got {delta}")
    p2 = p1 + delta
    if p2 <= 0.0 or p2 >= 1.0:
        raise ValueError(f"baseline_rate + mde must be in (0, 1), got {p2}")
    if a <= 0.0 or a >= 1.0:
        raise ValueError(f"alpha must be in (0, 1), got {a}")
    if pwr <= 0.0 or pwr >= 1.0:
        raise ValueError(f"power must be in (0, 1), got {pwr}")
    if r <= 0.0 or r >= 1.0:
        raise ValueError(f"treatment_allocation must be in (0, 1), got {r}")
    if peeks < 1:
        raise ValueError(f"planned_peeks must be >= 1, got {peeks}")

    n_ctrl, n_treat, total_n = _two_proportion_total_n(p1, p2, a, pwr, r)
    _, _, balanced_n = _two_proportion_total_n(p1, p2, a, pwr, 0.5)

    imbalance_factor = 1.0 / (4.0 * r * (1.0 - r))
    imbalance_warning = abs(r - 0.5) > 1e-9
    peeking_warning = peeks > 1
    peeking_upper_bound_fwer = 1.0 - ((1.0 - a) ** peeks)
    bonferroni_per_peek_alpha = a / peeks

    return {
        "baseline_rate": p1,
        "treatment_rate": p2,
        "mde": delta,
        "alpha": a,
        "power": pwr,
        "treatment_allocation": r,
        "required_control_n": n_ctrl,
        "required_treatment_n": n_treat,
        "required_total_n": total_n,
        "balanced_total_n": balanced_n,
        "allocation_imbalance_factor": imbalance_factor,
        "imbalance_warning": imbalance_warning,
        "planned_peeks": peeks,
        "peeking_warning": peeking_warning,
        "peeking_upper_bound_fwer": peeking_upper_bound_fwer,
        "bonferroni_per_peek_alpha": bonferroni_per_peek_alpha,
    }
