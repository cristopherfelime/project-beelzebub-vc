"""Held-out harness for py-mlops-v2 (never copied into learner workspaces)."""

import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_common"))
from harness import Recorder, load_reference, use_target  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SEED = 20261202

ref = load_reference("exam_ref_solution", os.path.join(HERE, "patched", "solution.py"))
use_target()
import solution  # noqa: E402


def stream(seed):
    rng = random.Random(seed)
    limit = rng.randrange(1, 6)
    window = rng.choice([2, 3.5, 5, 10])
    clock = {k: 0.0 for k in "abc"}
    ops = []
    t = 0
    for _ in range(120):
        t += rng.choice([0, 0, 0.5, 1, 2, 3])
        key = rng.choice("abc")
        ops.append((key, t, rng.random() < 0.3))
    return limit, window, ops


def drive(cls, limit, window, ops):
    limiter = cls(limit, window)
    seen = []
    for key, ts, probe in ops:
        seen.append(limiter.remaining(key, ts) if probe else limiter.allow(key, ts))
    return seen


rec = Recorder()
for i in range(6):
    limit, window, ops = stream(SEED + i)
    want = drive(ref.RollingRateLimiter, limit, window, ops)
    rec.eq("core", lambda: drive(solution.RollingRateLimiter, limit, window, ops), want)

rec.eq("core", lambda: drive(solution.RollingRateLimiter, 2, 4, [("k", 0, False), ("k", 1, False), ("k", 2, False), ("k", 4, False), ("k", 5, False)]), [True, True, False, True, True])


def boundary():
    lim = solution.RollingRateLimiter(1, 10)
    return [lim.allow("k", 0), lim.allow("k", 9.999), lim.allow("k", 10), lim.remaining("k", 10), lim.remaining("k", 19.999), lim.remaining("k", 20)]


rec.eq("edge", boundary, [True, False, True, 0, 0, 1])


def denied_not_recorded():
    lim = solution.RollingRateLimiter(2, 10)
    out = [lim.allow("k", 0), lim.allow("k", 1), lim.allow("k", 2), lim.allow("k", 3), lim.allow("k", 10)]
    out.append(lim.allow("k", 11))
    return out


rec.eq("edge", denied_not_recorded, [True, True, False, False, True, True])


def remaining_is_read_only():
    lim = solution.RollingRateLimiter(2, 10)
    return [lim.remaining("k", 0), lim.remaining("k", 0), lim.allow("k", 0), lim.remaining("k", 0), lim.remaining("k", 100)]


rec.eq("edge", remaining_is_read_only, [2, 2, True, 1, 2])


def keys_independent():
    lim = solution.RollingRateLimiter(1, 10)
    return [lim.allow("a", 0), lim.allow("b", 0), lim.allow("a", 1), lim.allow("b", 1)]


rec.eq("edge", keys_independent, [True, True, False, False])


def make_limiter(*args):
    return lambda: solution.RollingRateLimiter(*args)


for bad in [(0, 10), (-1, 10), (True, 10), (1.5, 10), (1, 0), (1, -3), (1, float("nan")), (1, float("inf")), (1, True), (1, "5")]:
    rec.raises("edge", make_limiter(*bad), ValueError)

lim = solution.RollingRateLimiter(2, 10)
lim.allow("k", 5)
for key, ts in [("", 6), (None, 6), (3, 6), ("k", True), ("k", float("nan")), ("k", float("inf")), ("k", "7"), ("k", 4.999)]:
    rec.raises("edge", lambda key=key, ts=ts: lim.allow(key, ts), ValueError)
    rec.raises("edge", lambda key=key, ts=ts: lim.remaining(key, ts), ValueError)
rec.eq("edge", lambda: lim.allow("k", 5), True)
rec.emit()
