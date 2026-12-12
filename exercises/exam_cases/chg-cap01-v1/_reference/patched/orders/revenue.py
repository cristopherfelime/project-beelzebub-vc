"""Daily revenue reporting."""

from .validate import clean_order


def dedupe_orders(rows):
    """Keep the winning row per order_id: greatest updated_at, ties to the later row.

    Winners are returned in order of each order_id's first appearance.
    """
    winners = {}
    for row in rows:
        order = clean_order(row)
        if order is None:
            continue
        current = winners.get(order["order_id"])
        if current is None or order["updated_at"] >= current["updated_at"]:
            winners[order["order_id"]] = order
    return list(winners.values())


def daily_revenue(rows):
    """Return {day: total_cents} over non-cancelled orders, days ascending."""
    totals = {}
    for order in dedupe_orders(rows):
        if order["status"] == "cancelled":
            continue
        totals[order["day"]] = totals.get(order["day"], 0) + order["amount_cents"]
    return dict(sorted(totals.items()))
