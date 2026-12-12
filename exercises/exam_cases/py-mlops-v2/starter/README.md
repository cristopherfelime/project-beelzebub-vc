# Python section: Rolling-window rate limiter

Implement `RollingRateLimiter` in `solution.py`, then write your own tests in
`test_solution.py` (pytest or unittest style; import from `solution`). Your tests are
graded: they must be non-trivial, pass on your solution, and detect faulty
implementations. Work offline; use only the standard library. Time is passed in
explicitly; never read the wall clock.

## Specification

```python
limiter = RollingRateLimiter(limit=3, window_seconds=10)
limiter.allow("tenant-a", 0.0)      # -> True / False
limiter.remaining("tenant-a", 0.0)  # -> int
```

- Constructor: `limit` must be an `int` (not `bool`) `>= 1`; `window_seconds` must be an
  `int` or `float` (not `bool`), finite and `> 0`. Otherwise raise `ValueError`.
- `key` must be a non-empty `str`; `ts` must be an `int` or `float` (not `bool`) and
  finite. Otherwise raise `ValueError` (from `allow` and `remaining`).
- Each key has its own independent window.
- An earlier allowed event at time `t` counts against a request at `ts` iff
  `ts - window_seconds < t <= ts` (half-open: an event exactly `window_seconds` old no
  longer counts).
- `allow(key, ts)` returns `True` and records the event when fewer than `limit` events
  count; otherwise returns `False` and records nothing (denied requests do not consume
  quota).
- `allow` and `remaining` raise `ValueError` when `ts` is earlier than the latest `ts`
  that `allow` has been called with for that key. Equal timestamps are fine.
- `remaining(key, ts)` returns `max(0, limit - counting events)` and never records
  anything.
