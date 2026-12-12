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


def test_result_shape_is_exact():
    assert evaluate_candidate(card("m2", 0.92), card("m1", 0.90)) == {"model_id": "m2", "gain": 0.02, "promote": True}
