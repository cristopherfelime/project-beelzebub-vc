from orders.validate import clean_order


def test_valid_row_is_normalised_with_defaults():
    row = {"order_id": "o1", "day": "2026-01-02", "amount_cents": 500}
    assert clean_order(row) == {
        "order_id": "o1", "day": "2026-01-02", "amount_cents": 500, "status": "paid", "updated_at": 0,
    }


def test_malformed_rows_return_none():
    assert clean_order("x") is None
    assert clean_order({"order_id": "", "day": "2026-01-02", "amount_cents": 1}) is None
    assert clean_order({"order_id": "o", "day": "01/02/2026", "amount_cents": 1}) is None
    assert clean_order({"order_id": "o", "day": "2026-01-02", "amount_cents": True}) is None
    assert clean_order({"order_id": "o", "day": "2026-01-02", "amount_cents": 1, "status": "x"}) is None
