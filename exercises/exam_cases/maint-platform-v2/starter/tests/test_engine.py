import pytest

from rollout.engine import evaluate_rollout


def s(name, requests, errors):
    return {"name": name, "requests": requests, "errors": errors}


def test_all_healthy_stages_promote():
    result = evaluate_rollout([s("1%", 500, 1), s("10%", 5000, 20)])
    assert result["decision"] == "promote"
    assert result["stopped_at"] is None
    assert [v["verdict"] for v in result["verdicts"]] == ["promote", "promote"]


def test_rollout_stops_at_first_problem():
    result = evaluate_rollout([s("1%", 500, 1), s("10%", 1000, 90), s("50%", 9999, 0)])
    assert result["decision"] == "rollback"
    assert result["stopped_at"] == "10%"
    assert len(result["verdicts"]) == 2


def test_no_stages_promotes_trivially():
    assert evaluate_rollout([]) == {"decision": "promote", "stopped_at": None, "verdicts": []}


def test_invalid_stage_raises():
    with pytest.raises(ValueError):
        evaluate_rollout([s("bad", 1, 2)])
