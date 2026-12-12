from rollout.gate import decide
from rollout.policy import load_policy

POLICY = load_policy()


def stage(requests, errors):
    return {"name": "canary", "requests": requests, "errors": errors}


def test_healthy_stage_is_promoted():
    assert decide(stage(1000, 5), POLICY) == "promote"


def test_degraded_stage_is_held():
    assert decide(stage(1000, 30), POLICY) == "hold"


def test_unhealthy_stage_is_rolled_back():
    assert decide(stage(1000, 80), POLICY) == "rollback"


def test_thresholds_are_inclusive():
    assert decide(stage(1000, 20), POLICY) == "hold"
    assert decide(stage(1000, 50), POLICY) == "rollback"
