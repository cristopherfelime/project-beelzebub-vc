import pytest

from rollout.health import error_rate, validate_stage


def test_error_rate_is_a_fraction():
    assert error_rate(200, 10) == 0.05


def test_error_rate_with_no_requests_is_zero():
    assert error_rate(0, 0) == 0.0


def test_validate_stage_rejects_bad_stages():
    with pytest.raises(ValueError):
        validate_stage({"name": "s", "requests": 5, "errors": 9})
    with pytest.raises(ValueError):
        validate_stage({"name": "s", "requests": -1, "errors": 0})
    with pytest.raises(ValueError):
        validate_stage({"requests": 1, "errors": 0})
