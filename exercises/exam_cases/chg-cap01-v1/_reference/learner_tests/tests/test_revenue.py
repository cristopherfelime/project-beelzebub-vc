from orders.revenue import daily_revenue, dedupe_orders


def row(order_id, day, amount, status="paid", updated_at=0):
    return {"order_id": order_id, "day": day, "amount_cents": amount, "status": status, "updated_at": updated_at}


def test_revenue_is_summed_per_day():
    rows = [row("a", "2026-01-02", 100), row("b", "2026-01-02", 50), row("c", "2026-01-01", 7)]
    assert daily_revenue(rows) == {"2026-01-01": 7, "2026-01-02": 150}


def test_days_are_ascending():
    rows = [row("a", "2026-03-01", 1), row("b", "2026-01-01", 1)]
    assert list(daily_revenue(rows)) == ["2026-01-01", "2026-03-01"]


def test_cancelled_orders_are_excluded():
    assert daily_revenue([row("a", "2026-01-01", 100, "cancelled"), row("b", "2026-01-01", 5)]) == {"2026-01-01": 5}


def test_malformed_rows_are_skipped():
    assert daily_revenue([None, {"order_id": "a"}, row("b", "2026-01-01", 9)]) == {"2026-01-01": 9}


def test_empty_input_gives_empty_report():
    assert daily_revenue([]) == {}


def test_dedupe_keeps_first_appearance_order():
    rows = [row("b", "2026-01-01", 1), row("a", "2026-01-01", 2), row("b", "2026-01-01", 3)]
    assert [o["order_id"] for o in dedupe_orders(rows)] == ["b", "a"]


def test_duplicate_order_latest_update_wins():
    rows = [row("a", "2026-01-01", 100, updated_at=1), row("a", "2026-01-01", 999, updated_at=2)]
    assert daily_revenue(rows) == {"2026-01-01": 999}


def test_older_correction_arriving_later_does_not_win():
    rows = [row("a", "2026-01-01", 200, updated_at=5), row("a", "2026-01-01", 100, updated_at=3)]
    assert daily_revenue(rows) == {"2026-01-01": 200}


def test_tie_goes_to_the_later_row():
    rows = [row("a", "2026-01-01", 100, updated_at=5), row("a", "2026-01-01", 120, updated_at=5)]
    assert daily_revenue(rows) == {"2026-01-01": 120}


def test_cancelled_winner_removes_the_order():
    rows = [row("a", "2026-01-01", 100, updated_at=1), row("a", "2026-01-01", 100, "cancelled", updated_at=2)]
    assert daily_revenue(rows) == {}
