"""Incremental batch processing."""

from .dedupe import dedupe
from .loader import normalize_all
from .watermark import advance, initial_state, is_stale


def process(raw_events, state=None):
    """Load one batch. Returns (accepted_events, new_state)."""
    state = initial_state() if state is None else state
    events = normalize_all(raw_events)
    fresh = [event for event in events if not is_stale(event["ts"], state["watermark"])]
    unique = dedupe(fresh, state["boundary_ids"])
    return unique, advance(state, unique)
