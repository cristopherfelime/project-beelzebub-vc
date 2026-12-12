from rollout.engine import evaluate_rollout
from rollout.gate import decide
from rollout.policy import load_policy


def stage(name, requests, errors):
    return {"name": name, "requests": requests, "errors": errors}


def test_canary_with_no_traffic_is_held_not_promoted():
    assert decide(stage("canary", 0, 0), load_policy()) == "hold"


def test_min_requests_boundary_is_inclusive():
    policy = load_policy()
    assert decide(stage("canary", 99, 0), policy) == "hold"
    assert decide(stage("canary", 100, 0), policy) == "promote"


def test_rollout_stops_at_low_traffic_stage():
    result = evaluate_rollout([stage("1%", 500, 0), stage("10%", 12, 0), stage("50%", 9000, 0)])
    assert result["decision"] == "hold"
    assert result["stopped_at"] == "10%"
