"""Watermark bookkeeping for incremental loads.

State shape::

    {"watermark": int,          # epoch seconds of the newest accepted event, -1 = nothing yet
     "boundary_ids": [str, ...]}  # sorted ids already accepted at exactly `watermark`
"""


def initial_state():
    return {"watermark": -1, "boundary_ids": []}


def is_stale(ts, watermark):
    """True when an event is too old to be loaded again."""
    return ts <= watermark


def advance(state, accepted):
    """Return a new state after `accepted` events were loaded. Does not mutate `state`."""
    watermark = state["watermark"]
    boundary = set(state["boundary_ids"])
    for event in accepted:
        if event["ts"] > watermark:
            watermark = event["ts"]
            boundary = {event["id"]}
        elif event["ts"] == watermark:
            boundary.add(event["id"])
    return {"watermark": watermark, "boundary_ids": sorted(boundary)}
