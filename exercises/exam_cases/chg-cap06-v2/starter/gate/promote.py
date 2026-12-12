"""Champion / candidate promotion decision."""

from .metrics import delta
from .schema import validate_card

MIN_GAIN = 0.005


def evaluate_candidate(candidate, champion, min_gain=MIN_GAIN):
    validate_card(candidate)
    validate_card(champion)
    gain = delta(candidate["auc"], champion["auc"])
    return {"model_id": candidate["model_id"], "gain": gain, "promote": gain >= min_gain}
