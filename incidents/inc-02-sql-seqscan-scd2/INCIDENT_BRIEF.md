# INC-02: Warehouse Latency Spike & Dimension Integrity Failure

- **Severity:** Sev-1 (Data Integrity) / Sev-2 (Latency SLO)
- **Service:** `warehouse-sync`
- **Primary Workspace File:** `work/scd2_loader.py`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert details, SLO breach, and environment overview.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-02-sql-seqscan-scd2
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `explain_analyze.txt`, `metrics.csv`) to identify why query latency and dimension integrity broke.
4. **Remediate in `work/`:** Patch `incidents/inc-02-sql-seqscan-scd2/work/scd2_loader.py` while keeping all existing function signatures intact.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-02-sql-seqscan-scd2/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-02-sql-seqscan-scd2 --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if you need progressive guidance. Once `verify.py --target work` passes, review [`reference_fix/`](reference_fix/).
