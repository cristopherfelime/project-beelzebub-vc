# Python section: Ledger vs bank reconciliation

Implement `reconcile(ledger, bank)` in `solution.py`, then write your own tests in
`test_solution.py` (pytest or unittest style; import from `solution`). Your tests are
graded: they must be non-trivial, pass on your solution, and detect faulty
implementations. Work offline; use only the standard library.

## Specification

`ledger` and `bank` are lists of rows. A valid row is a dict with a string `ref` and an
integer `amount_cents` (negative values are refunds). Extra keys are ignored.

1. Validate each row in this order, first failing rule wins:
   - not a dict -> reason `"malformed_row"`
   - `ref` missing, not a str, or blank after `.strip()` -> `"missing_ref"`
   - `amount_cents` missing, not an `int`, or a `bool` -> `"bad_amount"`

   Invalid rows are excluded from matching and reported under `rejected`.
2. Normalise the ref with `ref.strip().upper()`.
3. Within each source, sum the amounts per normalised ref (split postings).
4. Return a dict with exactly these keys, all always present:
   - `"matched"`: sorted refs present on both sides with equal totals
   - `"amount_mismatch"`: list sorted by ref of
     `{"ref", "ledger_cents", "bank_cents", "delta_cents"}` for refs on both sides with
     different totals; `delta_cents = bank_cents - ledger_cents`
   - `"missing_in_bank"`: sorted refs only in the ledger
   - `"missing_in_ledger"`: sorted refs only in the bank
   - `"rejected"`: list of `{"source": "ledger" | "bank", "index": <position in that
     input list>, "reason": <reason>}`; all ledger rejections first, then bank, each in
     index order
5. Never mutate the inputs. The result must be deterministic.

Edit only the files in this directory. Do not add network, subprocess or file I/O.
