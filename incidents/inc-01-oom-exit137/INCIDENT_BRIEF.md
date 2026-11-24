# INC-01: Ingestion Worker Restart Storm (`Exit Code 137`)

- **Severity:** Sev-1
- **Namespace / Workload:** `prod-ingest` / `Deployment/event-worker`
- **Primary Workspace Files:** `work/worker.py`, `work/deployment.yaml`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty payload, customer impact, and environment context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-01-oom-exit137
   ```
3. **Triage Production Artifacts:** Investigate [`artifacts/`](artifacts/) (`app.log`, `kubectl_describe.txt`, `metrics.csv`) using your shell tools (`grep`, `rg`, `awk`, `less`) to separate incident signals from normal traffic noise.
4. **Remediate in `work/`:** Patch the broken code and Kubernetes manifest under `incidents/inc-01-oom-exit137/work/` without altering public class/function names.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-01-oom-exit137/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-01-oom-exit137 --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) only if blocked during triage. Once `verify.py --target work` passes, compare your changes against [`reference_fix/`](reference_fix/).
