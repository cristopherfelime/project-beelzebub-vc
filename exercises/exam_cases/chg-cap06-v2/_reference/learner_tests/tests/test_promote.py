import pytest

from gate.metrics import delta
from gate.promote import evaluate_candidate


def card(model_id, auc, **slices):
    return {"model_id": model_id, "auc": auc, "slices": slices}


def test_delta_rounds_to_six_decimals():
    assert delta(0.80, 0.78) == 0.02


def test_promotes_when_gain_meets_threshold():
    result = evaluate_candidate(card("m2", 0.91), card("m1", 0.90))
    assert result["promote"] is True
    assert result["gain"] == 0.01
    assert result["model_id"] == "m2"


def test_gain_exactly_at_threshold_promotes():
    assert evaluate_candidate(card("m2", 0.905), card("m1", 0.90))["promote"] is True


def test_small_gain_is_not_promoted():
    assert evaluate_candidate(card("m2", 0.902), card("m1", 0.90))["promote"] is False


def test_custom_min_gain():
    assert evaluate_candidate(card("m2", 0.902), card("m1", 0.90), min_gain=0.001)["promote"] is True


def test_invalid_cards_raise():
    with pytest.raises(ValueError):
        evaluate_candidate({"model_id": "m", "auc": 3}, card("m1", 0.9))


def test_result_shape_includes_blocked_slices():
    result = evaluate_candidate(card("m2", 0.92), card("m1", 0.90))
    assert result == {"model_id": "m2", "gain": 0.02, "promote": True, "blocked_slices": []}


def test_slice_regression_blocks_promotion_despite_gain():
    result = evaluate_candidate(card("m2", 0.95, eu=0.70), card("m1", 0.90, eu=0.80))
    assert result["promote"] is False
    assert result["blocked_slices"] == ["eu"]


def test_drop_of_exactly_max_slice_drop_is_allowed():
    result = evaluate_candidate(card("m2", 0.95, eu=0.78), card("m1", 0.90, eu=0.80))
    assert result["blocked_slices"] == []
    assert result["promote"] is True


def test_missing_champion_slice_counts_as_regressed_and_names_are_sorted():
    result = evaluate_candidate(card("m2", 0.95, us=0.5), card("m1", 0.90, us=0.9, apac=0.7, eu=0.7))
    assert result["blocked_slices"] == ["apac", "eu", "us"]


def test_custom_max_slice_drop():
    result = evaluate_candidate(card("m2", 0.95, eu=0.70), card("m1", 0.90, eu=0.80), max_slice_drop=0.15)
    assert result["blocked_slices"] == [] and result["promote"] is True
