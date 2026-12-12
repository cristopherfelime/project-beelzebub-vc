import pytest

from rollout.policy import load_policy


def test_defaults_are_loaded():
    assert load_policy() == {"max_error_rate": 0.05, "warn_error_rate": 0.02, "min_requests": 100}


def test_overrides_are_applied():
    assert load_policy({"min_requests": 10})["min_requests"] == 10


def test_unknown_keys_and_bad_ranges_are_rejected():
    with pytest.raises(ValueError):
        load_policy({"typo": 1})
    with pytest.raises(ValueError):
        load_policy({"warn_error_rate": 0.5})
    with pytest.raises(ValueError):
        load_policy({"min_requests": -1})
