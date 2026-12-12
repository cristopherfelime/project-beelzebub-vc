# INC-12: Merchant Revenue Reconciliation Discrepancy

Inherited multi-file Python maintenance drill for **C2 (Business Analytics and Inherited Code)** using the synthetic MYR/SGD merchant payments domain shared with `cap-01`.

- Start here: [`INCIDENT_BRIEF.md`](INCIDENT_BRIEF.md)
- Escalation & ticket details: [`PAGER_ALERT.md`](PAGER_ALERT.md)
- Progressive hints (if stuck): [`HINTS.md`](HINTS.md)
- Diagnostic evidence: [`artifacts/`](artifacts/)
- Verification script: [`verify.py`](verify.py)

## Quickstart

```bash
exercises/python/.venv/bin/python incidents/arena.py init inc-12-revenue-reconciliation
exercises/python/.venv/bin/python incidents/inc-12-revenue-reconciliation/verify.py --target work
```
