"""Rolling-window rate limiter. See README.md for the specification."""

from __future__ import annotations


class RollingRateLimiter:
    def __init__(self, limit, window_seconds):
        raise NotImplementedError("implement RollingRateLimiter")

    def allow(self, key, ts):
        raise NotImplementedError

    def remaining(self, key, ts):
        raise NotImplementedError
