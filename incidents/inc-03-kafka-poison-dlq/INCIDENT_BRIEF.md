# INC-03: Payments Consumer Lag Surge & Ledger Drift

- **Severity:** Sev-1
- **Service:** `payments-ledger-consumer`
- **Primary Workspace File:** `work/consumer.py`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, customer impact, and service context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-03-kafka-poison-dlq
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `consumer_lag.csv`) to trace why consumer offsets stalled and ledger totals drifted.
4. **Remediate in `work/`:** Patch `incidents/inc-03-kafka-poison-dlq/work/consumer.py` while keeping `LedgerConsumer` method signatures compatible.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-03-kafka-poison-dlq/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-03-kafka-poison-dlq --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare with [`reference_fix/`](reference_fix/).
