# INC-08: Revenue Backfill Corruption & Pool Starvation

- **Severity:** Sev-1
- **Service:** `revenue-airflow-dag`
- **Primary Workspace File:** `work/dag_runner.py`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, data symptoms, and pool context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-08-airflow-backfill-idempotency
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `task_instances.csv`) to trace why historical partitions stayed empty, rows duplicated, and the worker pool deadlocked.
4. **Remediate in `work/`:** Patch `incidents/inc-08-airflow-backfill-idempotency/work/dag_runner.py` while keeping all public function signatures intact.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-08-airflow-backfill-idempotency/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-08-airflow-backfill-idempotency --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
