# INC-11: SEA Fintech RAG PII Leak, DSAR Zombie Data & Residency Drift

- **Severity:** Sev-1 (Regulatory Privacy Breach — 72h Statutory Clock)
- **Service:** `sea-fintech-rag-pipeline`
- **Primary Workspace Files:** `work/privacy_pipeline.py`, `work/residency_config.json`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty escalation payload, regulatory clock impact, and environment architecture.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-11-privacy-pii-erasure-leak
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `dsar_audit_report.csv`, `residency_scan.txt`) to trace how raw national IDs entered the RAG store, why erased subjects reappeared in Iceberg snapshots, and why regional compliance checks tripped.
4. **Remediate in `work/`:** Patch `incidents/inc-11-privacy-pii-erasure-leak/work/privacy_pipeline.py` and `incidents/inc-11-privacy-pii-erasure-leak/work/residency_config.json` without breaking public function/class signatures.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-11-privacy-pii-erasure-leak/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-11-privacy-pii-erasure-leak --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
