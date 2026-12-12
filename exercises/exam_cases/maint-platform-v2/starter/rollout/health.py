"""Stage health helpers."""


def validate_stage(stage):
    for key in ("name", "requests", "errors"):
        if key not in stage:
            raise ValueError(f"stage is missing '{key}'")
    if stage["requests"] < 0 or stage["errors"] < 0:
        raise ValueError("requests and errors must be >= 0")
    if stage["errors"] > stage["requests"]:
        raise ValueError("errors cannot exceed requests")


def error_rate(requests, errors):
    if requests <= 0:
        return 0.0
    return errors / requests
