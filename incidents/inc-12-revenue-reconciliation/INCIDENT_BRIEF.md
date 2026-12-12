# INC-12: Merchant Revenue Reconciliation Discrepancy

- **Severity:** Sev-2 (Finance Close & Executive Reporting Mismatch)
- **Service:** `merchant-revenue-recon` (`ingest.py`, `transform.py`, `report.py`, `test_service.py`)
- **Primary Workspace Files:** `work/ingest.py`, `work/transform.py`, `work/report.py`, `work/test_service.py`, `work/DELIVERABLES.md`

---

## Arena Workflow

1. **Read the Ticket & Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) and [`artifacts/finance_vs_product_ticket.txt`](artifacts/finance_vs_product_ticket.txt) to understand the Finance vs Product dispute and stakeholder context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-12-revenue-reconciliation
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `finance_vs_product_ticket.txt`, `merchant_settlement_sample.jsonl`, `reconciliation_diff.csv`) and run the existing unit tests in `work/test_service.py` to reproduce the discrepancy while observing that baseline checks currently pass.
4. **Add Regression Test & Patch Minimal Code:**
   - Write a regression test in `work/test_service.py` that reproduces the discrepancy (must fail against the original `broken_service/` and pass once patched).
   - Apply a minimal patch across `work/ingest.py`, `work/transform.py`, and `work/report.py` without breaking existing baseline reports.
   - Complete `work/DELIVERABLES.md` with your reproduction steps, idempotent backfill plan, PR summary, and response to the reviewer change request.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-12-revenue-reconciliation/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-12-revenue-reconciliation --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare your patch and handoff notes against [`reference_fix/`](reference_fix/).
