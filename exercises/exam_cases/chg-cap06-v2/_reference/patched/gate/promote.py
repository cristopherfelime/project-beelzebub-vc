"""Champion / candidate promotion decision."""

from .metrics import delta
from .schema import validate_card

MIN_GAIN = 0.005
MAX_SLICE_DROP = 0.02


def evaluate_candidate(candidate, champion, min_gain=MIN_GAIN, max_slice_drop=MAX_SLICE_DROP):
    validate_card(candidate)
    validate_card(champion)
    gain = delta(candidate["auc"], champion["auc"])
    candidate_slices = candidate.get("slices", {})
    blocked = sorted(
        name
        for name, value in champion.get("slices", {}).items()
        if name not in candidate_slices or delta(value, candidate_slices[name]) > max_slice_drop
    )
    return {
        "model_id": candidate["model_id"],
        "gain": gain,
        "promote": gain >= min_gain and not blocked,
        "blocked_slices": blocked,
    }
