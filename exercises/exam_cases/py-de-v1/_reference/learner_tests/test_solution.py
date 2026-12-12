from solution import reconcile


def test_split_postings_are_summed():
    ledger = [{"ref": "A1", "amount_cents": 400}, {"ref": "A1", "amount_cents": 600}]
    bank = [{"ref": "A1", "amount_cents": 1000}]
    result = reconcile(ledger, bank)
    assert result["matched"] == ["A1"]
    assert result["amount_mismatch"] == []


def test_refs_are_normalised_by_strip_and_case():
    result = reconcile([{"ref": " tx-9 ", "amount_cents": 5}], [{"ref": "TX-9", "amount_cents": 5}])
    assert result["matched"] == ["TX-9"]
    assert result["missing_in_bank"] == []


def test_mismatch_reports_bank_minus_ledger():
    result = reconcile([{"ref": "B", "amount_cents": 100}], [{"ref": "B", "amount_cents": 130}])
    assert result["amount_mismatch"] == [
        {"ref": "B", "ledger_cents": 100, "bank_cents": 130, "delta_cents": 30}
    ]


def test_invalid_rows_are_rejected_with_reasons():
    ledger = [{"ref": "A", "amount_cents": True}, "oops", {"ref": "  ", "amount_cents": 1}]
    result = reconcile(ledger, [])
    assert result["rejected"] == [
        {"source": "ledger", "index": 0, "reason": "bad_amount"},
        {"source": "ledger", "index": 1, "reason": "malformed_row"},
        {"source": "ledger", "index": 2, "reason": "missing_ref"},
    ]


def test_missing_sides_are_sorted():
    result = reconcile([{"ref": "Z", "amount_cents": 1}, {"ref": "M", "amount_cents": 1}], [{"ref": "Q", "amount_cents": 2}])
    assert result["missing_in_bank"] == ["M", "Z"]
    assert result["missing_in_ledger"] == ["Q"]
