"""Multi-stage rollout evaluation."""

from .gate import decide
from .policy import load_policy


def evaluate_rollout(stages, overrides=None):
    """Walk stages in order; stop at the first stage that is not promoted."""
    policy = load_policy(overrides)
    verdicts = []
    for stage in stages:
        verdict = decide(stage, policy)
        verdicts.append({"stage": stage["name"], "verdict": verdict})
        if verdict != "promote":
            return {"decision": verdict, "stopped_at": stage["name"], "verdicts": verdicts}
    return {"decision": "promote", "stopped_at": None, "verdicts": verdicts}
