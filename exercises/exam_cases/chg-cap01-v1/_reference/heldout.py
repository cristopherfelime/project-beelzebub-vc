"""Held-out harness for chg-cap01-v1 (never copied into learner workspaces)."""

import copy
import os
import random
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "_common"))
from harness import Recorder, use_target  # noqa: E402

SEED = 20261221
use_target()
from orders.revenue import daily_revenue, dedupe_orders  # noqa: E402


def row(order_id, day, amount, status="paid", updated_at=0):
    return {"order_id": order_id, "day": day, "amount_cents": amount, "status": status, "updated_at": updated_at}


def oracle(rows):
    winners = {}
    for r in rows:
        if not isinstance(r, dict) or r.get("status", "paid") not in ("paid", "cancelled"):
            continue
        winners_key = r["order_id"]
        cur = winners.get(winners_key)
        if cur is None or r.get("updated_at", 0) >= cur.get("updated_at", 0):
            winners[winners_key] = r
    totals = {}
    for r in winners.values():
        if r.get("status", "paid") == "cancelled":
            continue
        totals[r["day"]] = totals.get(r["day"], 0) + r["amount_cents"]
    return dict(sorted(totals.items()))


D1, D2 = "2026-02-01", "2026-02-02"
rec = Recorder()
rec.eq("core", lambda: daily_revenue([row("a", D1, 10, updated_at=1), row("a", D1, 30, updated_at=4)]), {D1: 30})
rec.eq("core", lambda: daily_revenue([row("a", D1, 10, updated_at=9), row("a", D1, 30, updated_at=4)]), {D1: 10})
rec.eq("core", lambda: daily_revenue([row("a", D1, 10, updated_at=3), row("a", D1, 11, updated_at=3)]), {D1: 11})
rec.eq("core", lambda: daily_revenue([row("a", D1, 10, updated_at=1), row("a", D1, 10, "cancelled", updated_at=2), row("b", D2, 4)]), {D2: 4})
rec.eq("core", lambda: daily_revenue([row("a", D1, 10, updated_at=1), row("a", D2, 10, updated_at=2)]), {D2: 10})
rec.eq("core", lambda: daily_revenue([row("a", D1, 10, "cancelled", updated_at=1), row("a", D1, 25, updated_at=2)]), {D1: 25})
for k in range(4):
    rng = random.Random(SEED + k)
    rows = [
        row(f"o{rng.randrange(8)}", rng.choice([D1, D2, "2026-02-03"]), rng.randrange(1, 900),
            rng.choice(["paid", "paid", "cancelled"]), rng.randrange(0, 6))
        for _ in range(25)
    ]
    rec.eq("core", lambda rows=rows: daily_revenue(copy.deepcopy(rows)), oracle(rows))

rec.eq("edge", lambda: daily_revenue([row("a", D1, 100, "cancelled"), row("b", D1, 5)]), {D1: 5})
rec.eq("edge", lambda: daily_revenue([None, {"order_id": "a"}, row("z", D1, True), row("b", D1, 9)]), {D1: 9})
rec.eq("edge", lambda: list(daily_revenue([row("a", "2026-03-01", 1), row("b", "2026-01-01", 1)])), ["2026-01-01", "2026-03-01"])
rec.eq("edge", lambda: daily_revenue([]), {})
rec.eq("edge", lambda: daily_revenue([{"order_id": "a", "day": D1, "amount_cents": 5}, row("a", D1, 8, updated_at=1)]), {D1: 8})
rec.eq("edge", lambda: daily_revenue([{"order_id": "a", "day": D1, "amount_cents": 5}, {"order_id": "a", "day": D1, "amount_cents": 7}]), {D1: 7})
rec.eq(
    "edge",
    lambda: [(o["order_id"], o["amount_cents"]) for o in dedupe_orders([row("b", D1, 1, updated_at=1), row("a", D1, 2), row("b", D1, 3, updated_at=2)])],
    [("b", 3), ("a", 2)],
)


def not_mutated():
    rows = [row("a", D1, 10, updated_at=1), row("a", D1, 20, updated_at=2)]
    before = copy.deepcopy(rows)
    daily_revenue(rows)
    return rows == before


rec.flag("edge", not_mutated())
rec.emit()
