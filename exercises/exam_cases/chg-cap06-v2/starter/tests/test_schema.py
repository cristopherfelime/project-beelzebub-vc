import pytest

from gate.schema import validate_card


def test_valid_card_passes():
    validate_card({"model_id": "m", "auc": 0.9, "slices": {"eu": 0.88}})
    validate_card({"model_id": "m", "auc": 0.9})


@pytest.mark.parametrize(
    "card",
    [
        "nope",
        {"model_id": "", "auc": 0.9},
        {"model_id": "m", "auc": 1.5},
        {"model_id": "m", "auc": True},
        {"model_id": "m", "auc": 0.9, "slices": {"eu": 2.0}},
        {"model_id": "m", "auc": 0.9, "slices": []},
    ],
)
def test_invalid_cards_raise(card):
    with pytest.raises(ValueError):
        validate_card(card)
