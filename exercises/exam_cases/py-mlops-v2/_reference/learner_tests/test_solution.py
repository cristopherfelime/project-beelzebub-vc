import pytest

from solution import RollingRateLimiter


def test_allows_up_to_limit_then_denies():
    limiter = RollingRateLimiter(2, 10)
    assert [limiter.allow("k", 0), limiter.allow("k", 1), limiter.allow("k", 2)] == [True, True, False]


def test_event_exactly_window_old_expires():
    limiter = RollingRateLimiter(1, 10)
    assert limiter.allow("k", 0) is True
    assert limiter.allow("k", 9.5) is False
    assert limiter.allow("k", 10) is True


def test_denied_requests_do_not_consume_quota():
    limiter = RollingRateLimiter(1, 10)
    limiter.allow("k", 0)
    limiter.allow("k", 5)
    assert limiter.allow("k", 10) is True


def test_keys_are_independent():
    limiter = RollingRateLimiter(1, 10)
    assert limiter.allow("a", 0) is True
    assert limiter.allow("b", 0) is True
    assert limiter.remaining("a", 0) == 0


def test_out_of_order_timestamp_rejected():
    limiter = RollingRateLimiter(2, 10)
    limiter.allow("k", 5)
    with pytest.raises(ValueError):
        limiter.allow("k", 4)


def test_invalid_arguments_raise():
    with pytest.raises(ValueError):
        RollingRateLimiter(0, 10)
    with pytest.raises(ValueError):
        RollingRateLimiter(1, float("nan"))
    limiter = RollingRateLimiter(1, 10)
    with pytest.raises(ValueError):
        limiter.allow("", 0)
    with pytest.raises(ValueError):
        limiter.allow("k", True)
