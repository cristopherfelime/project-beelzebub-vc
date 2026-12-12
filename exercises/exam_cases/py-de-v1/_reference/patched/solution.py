"""Ledger vs bank reconciliation. See README.md for the specification."""

from __future__ import annotations


def _collect(rows, source, totals, rejected):
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            reason = "malformed_row"
        else:
            ref = row.get("ref")
            amount = row.get("amount_cents")
            if not isinstance(ref, str) or not ref.strip():
                reason = "missing_ref"
            elif isinstance(amount, bool) or not isinstance(amount, int):
                reason = "bad_amount"
            else:
                reason = None
        if reason is not None:
            rejected.append({"source": source, "index": index, "reason": reason})
            continue
        key = ref.strip().upper()
        totals[key] = totals.get(key, 0) + amount


def reconcile(ledger, bank):
    ledger_totals, bank_totals, rejected = {}, {}, []
    _collect(ledger, "ledger", ledger_totals, rejected)
    _collect(bank, "bank", bank_totals, rejected)
    matched, mismatch = [], []
    for ref in sorted(set(ledger_totals) & set(bank_totals)):
        if ledger_totals[ref] == bank_totals[ref]:
            matched.append(ref)
        else:
            mismatch.append(
                {
                    "ref": ref,
                    "ledger_cents": ledger_totals[ref],
                    "bank_cents": bank_totals[ref],
                    "delta_cents": bank_totals[ref] - ledger_totals[ref],
                }
            )
    return {
        "matched": matched,
        "amount_mismatch": mismatch,
        "missing_in_bank": sorted(set(ledger_totals) - set(bank_totals)),
        "missing_in_ledger": sorted(set(bank_totals) - set(ledger_totals)),
        "rejected": rejected,
    }
