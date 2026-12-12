"""Event normalisation."""

from datetime import datetime, timezone


def parse_ts(value):
    """Return epoch seconds (int) for a non-negative int or ISO-8601 string, else None."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value >= 0 else None
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return int(parsed.timestamp())
    return None


def normalize(raw):
    """Return {"id", "ts", "value"} or None when the row is malformed."""
    if not isinstance(raw, dict):
        return None
    event_id = raw.get("id")
    ts = parse_ts(raw.get("ts"))
    if not isinstance(event_id, str) or not event_id or ts is None:
        return None
    return {"id": event_id, "ts": ts, "value": raw.get("value", 0)}


def normalize_all(rows):
    return [event for event in map(normalize, rows) if event is not None]
