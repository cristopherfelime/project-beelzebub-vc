# INC-04: Fraud Model Offline-to-Online Score Collapse

- **Severity:** Sev-1
- **Service:** `fraud-feature-pipeline`
- **Primary Workspace File:** `work/pit_join.py`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, customer impact, and pipeline overview.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-04-pit-leakage-ttl
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `eval_drift.csv`) to trace why offline validation diverged from online shadow performance and why training rows dropped.
4. **Remediate in `work/`:** Patch `incidents/inc-04-pit-leakage-ttl/work/pit_join.py` while keeping `init_schema` and `build_training_dataset` signatures compatible.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-04-pit-leakage-ttl/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-04-pit-leakage-ttl --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if stuck. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
