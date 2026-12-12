"""Daily revenue reporting."""

from .validate import clean_order


def dedupe_orders(rows):
    """Keep the first valid row seen for each order_id (first-appearance order)."""
    seen = {}
    for row in rows:
        order = clean_order(row)
        if order is None:
            continue
        seen.setdefault(order["order_id"], order)
    return list(seen.values())


def daily_revenue(rows):
    """Return {day: total_cents} over non-cancelled orders, days ascending."""
    totals = {}
    for order in dedupe_orders(rows):
        if order["status"] == "cancelled":
            continue
        totals[order["day"]] = totals.get(order["day"], 0) + order["amount_cents"]
    return dict(sorted(totals.items()))
