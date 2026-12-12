"""Duplicate suppression."""


def dedupe(events, seen_ids=()):
    """Drop events whose id was seen before (in `seen_ids` or earlier in this batch).

    The first occurrence wins and input order is preserved.
    """
    seen = set(seen_ids)
    unique = []
    for event in events:
        if event["id"] in seen:
            continue
        seen.add(event["id"])
        unique.append(event)
    return unique
