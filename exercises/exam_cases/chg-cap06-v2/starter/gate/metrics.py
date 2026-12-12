"""Metric helpers."""


def delta(a, b):
    """Difference a - b rounded to 6 decimals (avoids float noise at thresholds)."""
    return round(a - b, 6)
