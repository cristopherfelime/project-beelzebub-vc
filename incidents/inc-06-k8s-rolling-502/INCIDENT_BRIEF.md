# INC-06: Checkout API Rollout 502 Burst & Broker Failure

- **Severity:** Sev-1
- **Namespace / Workload:** `prod-payments` / `Deployment/checkout-api`
- **Primary Workspace Files:** `work/app_config.py`, `work/deployment.yaml`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, SLO breach, and rollout context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-06-k8s-rolling-502
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `ingress_502.csv`, `kubectl_events.txt`) to investigate the rollout 502 spike and startup broker errors.
4. **Remediate in `work/`:** Patch `incidents/inc-06-k8s-rolling-502/work/app_config.py` and `incidents/inc-06-k8s-rolling-502/work/deployment.yaml` while preserving function signatures.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-06-k8s-rolling-502/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-06-k8s-rolling-502 --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if stuck. Once `verify.py --target work` passes, review [`reference_fix/`](reference_fix/).
