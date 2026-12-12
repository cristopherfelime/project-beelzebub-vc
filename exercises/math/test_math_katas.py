from __future__ import annotations

import importlib.util
import math
import os
from pathlib import Path
import sys
from types import ModuleType

import pytest


def _load_module(unique_name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(unique_name, file_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[unique_name] = module
    spec.loader.exec_module(module)
    return module


_BASE_DIR = Path(__file__).resolve().parent
_TARGET = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
if _TARGET not in {"solutions", "practice"}:
    raise ValueError(
        f"Unsupported BEELZEBUB_TARGET={_TARGET!r}; expected 'solutions' or 'practice'."
    )

starter_mod = _load_module("_beelzebub_math_starter", _BASE_DIR / "starter" / "math_foundations.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "math_foundations.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. "
            "Initialize .practice/math_foundations.py from starter/math_foundations.py first."
        )
    solutions = _load_module("_beelzebub_math_practice", _target_path)
else:
    solutions = _load_module(
        "_beelzebub_math_solutions", _BASE_DIR / "solutions" / "math_foundations.py"
    )


def test_kata_01_vectors_orthogonal_parallel_zero_norm_and_mrl_truncation() -> None:
    orth = solutions.analyze_vectors([1.0, 0.0, 0.0], [0.0, 5.0, 0.0])
    assert orth["dot_product"] == pytest.approx(0.0)
    assert orth["norm_a"] == pytest.approx(1.0)
    assert orth["norm_b"] == pytest.approx(5.0)
    assert orth["cosine_similarity"] == pytest.approx(0.0)
    assert orth["relationship"] == "orthogonal"

    par = solutions.analyze_vectors([3.0, 4.0], [6.0, 8.0])
    assert par["dot_product"] == pytest.approx(50.0)
    assert par["norm_a"] == pytest.approx(5.0)
    assert par["norm_b"] == pytest.approx(10.0)
    assert par["cosine_similarity"] == pytest.approx(1.0)
    assert par["relationship"] == "parallel"

    zero = solutions.analyze_vectors([0.0, 0.0, 0.0], [1.0, 2.0, 3.0])
    assert zero["cosine_similarity"] is None
    assert zero["relationship"] == "zero-norm"

    # Matryoshka truncated slice re-normalization (Acts 4 & 6 retrieval embeddings)
    mrl = solutions.analyze_vectors([3.0, 4.0, 10.0, -2.0], [3.0, 4.0, -10.0, 2.0], truncate_dim=2)
    assert mrl["truncated_dim"] == 2
    assert mrl["truncated_a_unit"] == pytest.approx([0.6, 0.8])
    assert mrl["truncated_b_unit"] == pytest.approx([0.6, 0.8])
    assert mrl["truncated_cosine_similarity"] == pytest.approx(1.0)
    assert mrl["cosine_similarity"] is not None
    assert mrl["cosine_similarity"] < 0.0

    # Zero-norm truncated slice safely returns None
    mrl_zero = solutions.analyze_vectors([0.0, 0.0, 4.0], [1.0, 2.0, 3.0], truncate_dim=2)
    assert mrl_zero["truncated_a_unit"] is None
    assert mrl_zero["truncated_cosine_similarity"] is None


def test_kata_02_binomial_pmf_normalization_expected_value_and_determinism() -> None:
    r1 = solutions.simulate_binomial_distribution(10, 0.3, 4000, seed=123)
    r2 = solutions.simulate_binomial_distribution(10, 0.3, 4000, seed=123)
    assert r1 == r2

    assert r1["pmf_sum"] == pytest.approx(1.0, abs=1e-12)
    assert sum(r1["exact_pmf"].values()) == pytest.approx(1.0, abs=1e-12)
    assert sum(r1["empirical_pmf"].values()) == pytest.approx(1.0, abs=1e-12)
    assert r1["expected_value"] == pytest.approx(3.0)
    assert r1["theoretical_variance"] == pytest.approx(2.1)
    assert r1["exact_pmf"][0] == pytest.approx(0.7**10, rel=1e-9)
    assert abs(r1["empirical_mean"] - 3.0) < 0.1
    assert abs(r1["empirical_variance"] - 2.1) < 0.25

    # Boundary p=0.0 and p=1.0 stay exact and finite
    edge_zero = solutions.simulate_binomial_distribution(5, 0.0, 50, seed=7)
    assert edge_zero["exact_pmf"][0] == pytest.approx(1.0)
    assert edge_zero["expected_value"] == pytest.approx(0.0)
    assert edge_zero["empirical_mean"] == pytest.approx(0.0)


def test_kata_03_bayes_fraud_confusion_counts_and_zero_denominator_safety() -> None:
    # Base-rate fallacy check: 1% fraud prevalence, 95% sensitivity, 95% specificity
    # Expected on 10,000 txns: TP=95, FN=5, TN=9405, FP=495 -> P(fraud|alert)=95/590 ~= 0.161017
    res = solutions.evaluate_bayes_fraud(
        population=10_000,
        prevalence=0.01,
        sensitivity=0.95,
        specificity=0.95,
    )
    assert res["tp"] == pytest.approx(95.0)
    assert res["fn"] == pytest.approx(5.0)
    assert res["tn"] == pytest.approx(9405.0)
    assert res["fp"] == pytest.approx(495.0)
    assert res["tp"] + res["fp"] + res["fn"] + res["tn"] == pytest.approx(10_000.0)
    assert res["posterior_fraud_given_alert"] == pytest.approx(95.0 / 590.0, rel=1e-9)
    assert res["false_alarm_ratio"] == pytest.approx(495.0 / 590.0, rel=1e-9)
    assert res["alert_rate"] == pytest.approx(590.0 / 10_000.0, rel=1e-9)

    # Zero-denominator cases: tp + fp == 0 must return None, never ZeroDivisionError
    no_alerts = solutions.evaluate_bayes_fraud(
        population=10_000,
        prevalence=0.0,
        sensitivity=0.90,
        specificity=1.0,
    )
    assert no_alerts["tp"] == pytest.approx(0.0)
    assert no_alerts["fp"] == pytest.approx(0.0)
    assert no_alerts["posterior_fraud_given_alert"] is None
    assert no_alerts["false_alarm_ratio"] is None

    empty_pop = solutions.evaluate_bayes_fraud(0, 0.05, 0.9, 0.9)
    assert empty_pop["posterior_fraud_given_alert"] is None
    assert empty_pop["alert_rate"] is None


def test_kata_04_gradient_check_convergence_and_overshoot_divergence() -> None:
    # k = 4.0 -> stability limit = 2 / 4 = 0.5
    conv = solutions.run_quadratic_gradient_descent(
        x0=5.0,
        curvature_k=4.0,
        learning_rate=0.2,
        steps=25,
        x_star=1.0,
        offset=2.0,
    )
    assert conv["analytic_grad_x0"] == pytest.approx(16.0)
    assert conv["finite_diff_grad_x0"] == pytest.approx(16.0, abs=1e-6)
    assert conv["grad_check_abs_error"] < 1e-6
    assert conv["stability_limit"] == pytest.approx(0.5)
    assert conv["regime"] == "convergent"
    assert conv["converged"] is True
    assert conv["diverged"] is False
    assert conv["final_x"] == pytest.approx(1.0, abs=1e-5)
    assert conv["final_loss"] == pytest.approx(2.0, abs=1e-5)

    # Marginal oscillation at eta == 2/k
    marg = solutions.run_quadratic_gradient_descent(
        x0=3.0, curvature_k=2.0, learning_rate=1.0, steps=10, x_star=0.0
    )
    assert marg["regime"] == "marginal_oscillation"
    assert marg["converged"] is False
    assert marg["diverged"] is False
    assert abs(marg["final_x"]) == pytest.approx(3.0)

    # Divergent overshoot at eta > 2/k (all returned trajectory numbers strictly finite)
    div = solutions.run_quadratic_gradient_descent(
        x0=2.0, curvature_k=4.0, learning_rate=0.6, steps=20, x_star=0.0
    )
    assert div["regime"] == "divergent_overshoot"
    assert div["diverged"] is True
    assert div["converged"] is False
    assert abs(div["final_x"]) > 2.0
    assert all(
        math.isfinite(pt["x"]) and math.isfinite(pt["loss"]) and math.isfinite(pt["grad"])
        for pt in div["trajectory"]
    )


def test_kata_05_bootstrap_ci_null_coverage_bonferroni_and_fwer() -> None:
    # Null-centered symmetric sample -> 95% CI should contain 0.0
    null_samples = [-1.2, -0.8, -0.4, -0.1, 0.0, 0.1, 0.4, 0.8, 1.2]
    r1 = solutions.bootstrap_ci_and_multiple_testing(
        null_samples, n_resamples=1000, confidence_level=0.95, null_mean=0.0, num_hypotheses=1, seed=99
    )
    r2 = solutions.bootstrap_ci_and_multiple_testing(
        null_samples, n_resamples=1000, confidence_level=0.95, null_mean=0.0, num_hypotheses=1, seed=99
    )
    assert r1 == r2
    assert r1["point_estimate"] == pytest.approx(0.0)
    assert r1["ci_low"] < 0.0 < r1["ci_high"]
    assert r1["contains_null"] is True
    assert r1["multiple_testing_warning"] is False
    assert r1["bonferroni_alpha"] == pytest.approx(0.05)
    assert r1["fwer_uncorrected"] == pytest.approx(0.05)

    # Shifted positive sample with m=20 hypotheses -> excludes 0.0 and flags FWER inflation
    shifted = [5.0 + x for x in null_samples]
    multi = solutions.bootstrap_ci_and_multiple_testing(
        shifted, n_resamples=1000, confidence_level=0.95, null_mean=0.0, num_hypotheses=20, seed=99
    )
    assert multi["contains_null"] is False
    assert multi["multiple_testing_warning"] is True
    assert multi["bonferroni_alpha"] == pytest.approx(0.05 / 20.0)
    assert multi["fwer_uncorrected"] == pytest.approx(1.0 - (0.95**20), rel=1e-9)
    assert multi["fwer_uncorrected"] > 0.60


def test_kata_06_ab_experiment_power_imbalance_penalty_and_peeking_caution() -> None:
    balanced = solutions.design_ab_experiment(
        baseline_rate=0.10,
        mde=0.02,
        alpha=0.05,
        power=0.80,
        treatment_allocation=0.50,
        planned_peeks=1,
    )
    # Standard 10% -> 12% conversion at alpha=0.05, power=0.80 needs ~3,835-3,850 per arm (~7,680 total)
    assert 7_500 <= balanced["required_total_n"] <= 7_900
    assert balanced["required_control_n"] == balanced["required_treatment_n"]
    assert balanced["allocation_imbalance_factor"] == pytest.approx(1.0)
    assert balanced["imbalance_warning"] is False
    assert balanced["peeking_warning"] is False
    assert balanced["peeking_upper_bound_fwer"] == pytest.approx(0.05)

    # Unequal 90/10 split increases total required N by ~2.78x and triggers imbalance + peeking warnings
    skewed = solutions.design_ab_experiment(
        baseline_rate=0.10,
        mde=0.02,
        alpha=0.05,
        power=0.80,
        treatment_allocation=0.10,
        planned_peeks=5,
    )
    assert skewed["allocation_imbalance_factor"] == pytest.approx(1.0 / (4.0 * 0.10 * 0.90))
    assert skewed["required_total_n"] > balanced["required_total_n"] * 2.5
    assert skewed["imbalance_warning"] is True
    assert skewed["peeking_warning"] is True
    assert skewed["peeking_upper_bound_fwer"] == pytest.approx(1.0 - (0.95**5), rel=1e-9)
    assert skewed["bonferroni_per_peek_alpha"] == pytest.approx(0.01)


def test_invalid_inputs_rejected() -> None:
    with pytest.raises(ValueError):
        solutions.analyze_vectors([1.0, float("nan")], [1.0, 2.0])
    with pytest.raises(ValueError):
        solutions.simulate_binomial_distribution(5, 1.5, 100)
    with pytest.raises(ValueError):
        solutions.evaluate_bayes_fraud(100, -0.1, 0.9, 0.9)
    with pytest.raises(ValueError):
        solutions.run_quadratic_gradient_descent(1.0, -2.0, 0.1, 10)
    with pytest.raises(ValueError):
        solutions.bootstrap_ci_and_multiple_testing([1.0])
    with pytest.raises(ValueError):
        solutions.design_ab_experiment(0.95, 0.10)


@pytest.mark.skipif(
    _TARGET == "practice",
    reason="Starter stub check runs only against default solutions target",
)
def test_all_6_starter_katas_raise_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        starter_mod.analyze_vectors([1.0, 0.0], [0.0, 1.0])
    with pytest.raises(NotImplementedError):
        starter_mod.simulate_binomial_distribution(5, 0.5, 10)
    with pytest.raises(NotImplementedError):
        starter_mod.evaluate_bayes_fraud(100, 0.05, 0.9, 0.9)
    with pytest.raises(NotImplementedError):
        starter_mod.run_quadratic_gradient_descent(1.0, 2.0, 0.1, 5)
    with pytest.raises(NotImplementedError):
        starter_mod.bootstrap_ci_and_multiple_testing([1.0, 2.0, 3.0])
    with pytest.raises(NotImplementedError):
        starter_mod.design_ab_experiment(0.10, 0.02)
