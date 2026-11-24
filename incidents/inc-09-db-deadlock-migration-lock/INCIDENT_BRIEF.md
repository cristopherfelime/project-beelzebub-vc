# INC-09: Ledger Transfer Failures & Migration Lock Stall

- **Severity:** Sev-1
- **Service:** `ledger-service`
- **Primary Workspace File:** `work/ledger_migrator.py`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, customer symptoms, and database lock context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-09-db-deadlock-migration-lock
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `pg_locks_dump.txt`) to diagnose why concurrent transfers failed and why schema rollout stalled live queries.
4. **Remediate in `work/`:** Patch `incidents/inc-09-db-deadlock-migration-lock/work/ledger_migrator.py` while keeping `DeadlockError`, `AccountLedger`, and `get_migration_sql` interfaces intact.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-09-db-deadlock-migration-lock/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-09-db-deadlock-migration-lock --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
