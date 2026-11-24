# INC-05: Support RAG Retrieval & Guardrail Incident

- **Severity:** Sev-1
- **Service:** `support-rag-agent`
- **Primary Workspace File:** `work/rag_agent.py`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, SLO breaches, and service context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-05-rag-injection-mrl
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `eval_slices.csv`) to diagnose the retrieval regression, unauthorized tool activity, and citation drift.
4. **Remediate in `work/`:** Patch `incidents/inc-05-rag-injection-mrl/work/rag_agent.py` without changing public function/class signatures.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-05-rag-injection-mrl/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-05-rag-injection-mrl --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
