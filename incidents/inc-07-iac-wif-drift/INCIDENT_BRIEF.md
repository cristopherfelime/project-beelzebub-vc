# INC-07: Cloud Run Budget Spike, CI Auth & Deploy Failure

- **Severity:** Sev-1 (IAM/CI Security) / Sev-2 (Cost Drift)
- **Service:** `beelzebub-ingest-api`
- **Primary Workspace Files:** `work/main.tf`, `work/ci-deploy.yml`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, cost/security symptoms, and pipeline context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-07-iac-wif-drift
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `plan_drift.txt`) to isolate the infrastructure drift, IAM exposure, and deployment failure.
4. **Remediate in `work/`:** Patch `incidents/inc-07-iac-wif-drift/work/main.tf` and `incidents/inc-07-iac-wif-drift/work/ci-deploy.yml`.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-07-iac-wif-drift/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-07-iac-wif-drift --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
