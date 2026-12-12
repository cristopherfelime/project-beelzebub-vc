"""Model card validation."""


def _is_score(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and 0.0 <= value <= 1.0


def validate_card(card):
    if not isinstance(card, dict):
        raise ValueError("model card must be an object")
    if not isinstance(card.get("model_id"), str) or not card["model_id"]:
        raise ValueError("model_id must be a non-empty string")
    if not _is_score(card.get("auc")):
        raise ValueError("auc must be a number in [0, 1]")
    slices = card.get("slices", {})
    if not isinstance(slices, dict) or not all(isinstance(k, str) and _is_score(v) for k, v in slices.items()):
        raise ValueError("slices must map names to numbers in [0, 1]")
