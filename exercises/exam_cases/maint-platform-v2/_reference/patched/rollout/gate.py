"""Single-stage decision."""

from .health import error_rate, validate_stage


def decide(stage, policy):
    """Return "promote", "hold" or "rollback" for one canary stage."""
    validate_stage(stage)
    if stage["requests"] < policy["min_requests"]:
        return "hold"
    rate = error_rate(stage["requests"], stage["errors"])
    if rate >= policy["max_error_rate"]:
        return "rollback"
    if rate >= policy["warn_error_rate"]:
        return "hold"
    return "promote"
