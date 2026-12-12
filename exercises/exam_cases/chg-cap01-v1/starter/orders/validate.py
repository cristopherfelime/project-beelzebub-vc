"""Row validation."""

import re

_DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
STATUSES = ("paid", "cancelled")


def clean_order(row):
    """Return a normalised order dict or None when the row is malformed.

    Keys: order_id (non-empty str), day (YYYY-MM-DD str), amount_cents (int, not bool),
    status ("paid" | "cancelled"), updated_at (int, not bool; defaults to 0 when absent).
    """
    if not isinstance(row, dict):
        return None
    order_id, day, amount = row.get("order_id"), row.get("day"), row.get("amount_cents")
    status, updated_at = row.get("status", "paid"), row.get("updated_at", 0)
    if not isinstance(order_id, str) or not order_id:
        return None
    if not isinstance(day, str) or not _DAY.match(day):
        return None
    if isinstance(amount, bool) or not isinstance(amount, int):
        return None
    if status not in STATUSES:
        return None
    if isinstance(updated_at, bool) or not isinstance(updated_at, int):
        return None
    return {"order_id": order_id, "day": day, "amount_cents": amount, "status": status, "updated_at": updated_at}
