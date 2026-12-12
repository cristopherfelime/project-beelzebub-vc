"""Rolling-window rate limiter. See README.md for the specification."""

from __future__ import annotations

import math


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


class RollingRateLimiter:
    def __init__(self, limit, window_seconds):
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            raise ValueError("limit must be an int >= 1")
        if not _is_number(window_seconds) or window_seconds <= 0:
            raise ValueError("window_seconds must be a finite number > 0")
        self._limit = limit
        self._window = window_seconds
        self._events = {}
        self._latest = {}

    def _check(self, key, ts):
        if not isinstance(key, str) or not key:
            raise ValueError("key must be a non-empty str")
        if not _is_number(ts):
            raise ValueError("ts must be a finite number")
        latest = self._latest.get(key)
        if latest is not None and ts < latest:
            raise ValueError("ts is earlier than the latest seen for this key")

    def _count(self, key, ts):
        return sum(1 for t in self._events.get(key, ()) if ts - self._window < t <= ts)

    def allow(self, key, ts):
        self._check(key, ts)
        self._latest[key] = ts
        if self._count(key, ts) >= self._limit:
            return False
        self._events.setdefault(key, []).append(ts)
        return True

    def remaining(self, key, ts):
        self._check(key, ts)
        return max(0, self._limit - self._count(key, ts))
