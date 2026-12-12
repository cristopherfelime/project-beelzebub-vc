"""Rollout policy.

Keys:
  max_error_rate  - a stage whose error rate is at or above this is rolled back.
  warn_error_rate - a stage at or above this (but below max) is held.
  min_requests    - minimum requests a stage must have served before it can be judged.
                    A stage that served fewer has no verdict yet and must be held.

Verdicts: "promote" (healthy), "hold" (keep the canary where it is, no verdict yet or
degraded), "rollback" (unhealthy).
"""

DEFAULTS = {"max_error_rate": 0.05, "warn_error_rate": 0.02, "min_requests": 100}


def load_policy(overrides=None):
    policy = dict(DEFAULTS)
    for key, value in (overrides or {}).items():
        if key not in DEFAULTS:
            raise ValueError(f"unknown policy key: {key}")
        policy[key] = value
    if not 0 <= policy["warn_error_rate"] <= policy["max_error_rate"] <= 1:
        raise ValueError("warn_error_rate must be between 0 and max_error_rate")
    if policy["min_requests"] < 0:
        raise ValueError("min_requests must be >= 0")
    return policy
