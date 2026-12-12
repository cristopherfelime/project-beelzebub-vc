# Beelzebub Production Incident Triage Arena

Welcome to the **Production Incident Triage Arena** (`incidents/`). Each directory simulates a real 2:00 AM PagerDuty escalation where an offline data, ML, GenAI, streaming, IaC, database, or container service is failing in production.

Every incident drill runs **100% offline** using only `exercises/python/.venv/bin/python` (Python 3.12 stdlib + `sqlite3` + `pydantic` + `pytest`).

---

## Non-Destructive PagerDuty Triage Workflow (`arena.py`)

Keep `broken_service/` pristine as the baseline and work inside an isolated, gitignored `work/` sandbox created by `incidents/arena.py`:

1. **List Incidents & Workspace Status:**
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py list
   ```
2. **Initialize a Sandbox (`broken_service/` -> `work/`):**
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init <incident-id>
   ```
3. **Read the Symptom-Only Alert:** Open `incidents/<incident-id>/PAGER_ALERT.md` (and `INCIDENT_BRIEF.md`) for the PagerDuty alert payload, customer impact, SLO breach, and environment architecture.
4. **Triage Noisy Production Artifacts:** Inspect `incidents/<incident-id>/artifacts/` (240+ line noisy `app.log` streams, CSV time series, SQL plans, Terraform drift reports, lock dumps, or container captures) with `grep`, `rg`, `awk`, or `less` to isolate root causes from normal traffic noise.
5. **Reproduce & Patch in `work/`:**
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py verify <incident-id> --target work
   ```
   Edit the service/config files inside `incidents/<incident-id>/work/` without breaking public interfaces. Re-run `verify` until every invariant prints `[PASS]` and exits `0`.
6. **Progressive Hints & Reset Controls:**
   - Stuck? Open `incidents/<incident-id>/HINTS.md` for three progressive collapsed hints (symptom triage -> root cause -> verification checklist).
   - Start over cleanly:
     ```bash
     exercises/python/.venv/bin/python incidents/arena.py reset <incident-id>
     ```
   - Remove `work/` completely when finished:
     ```bash
     exercises/python/.venv/bin/python incidents/arena.py reset <incident-id> --clean
     ```
7. **Compare Against `reference_fix/` (After Passing Only!):** Inspect `incidents/<incident-id>/reference_fix/` and run `arena.py verify <incident-id> --target reference_fix`.

---

## Incident Catalog

| Incident ID | Service & Observed Failure Domain | Primary Artifacts | Editable Files in `work/` | Arena Command |
| --- | --- | --- | --- | --- |
| `inc-01-oom-exit137` | `event-worker` restart storm (`Exit 137`) and readiness churn | `app.log`, `kubectl_describe.txt`, `metrics.csv` | `worker.py`, `deployment.yaml` | `exercises/python/.venv/bin/python incidents/arena.py init inc-01-oom-exit137` |
| `inc-02-sql-seqscan-scd2` | `warehouse-sync` query latency spike & dimension integrity errors | `app.log`, `explain_analyze.txt`, `metrics.csv` | `scd2_loader.py` | `exercises/python/.venv/bin/python incidents/arena.py init inc-02-sql-seqscan-scd2` |
| `inc-03-kafka-poison-dlq` | `payments-ledger-consumer` lag freeze & reconciliation drift | `app.log`, `consumer_lag.csv` | `consumer.py` | `exercises/python/.venv/bin/python incidents/arena.py init inc-03-kafka-poison-dlq` |
| `inc-04-pit-leakage-ttl` | `fraud-feature-pipeline` offline/online score collapse & row drop | `app.log`, `eval_drift.csv` | `pit_join.py` | `exercises/python/.venv/bin/python incidents/arena.py init inc-04-pit-leakage-ttl` |
| `inc-05-rag-injection-mrl` | `support-rag-agent` ranking regression & tool guardrail bypass | `app.log`, `eval_slices.csv` | `rag_agent.py` | `exercises/python/.venv/bin/python incidents/arena.py init inc-05-rag-injection-mrl` |
| `inc-06-k8s-rolling-502` | `checkout-api` rollout HTTP 502 burst & broker connect failure | `app.log`, `ingress_502.csv`, `kubectl_events.txt` | `app_config.py`, `deployment.yaml` | `exercises/python/.venv/bin/python incidents/arena.py init inc-06-k8s-rolling-502` |
| `inc-07-iac-wif-drift` | `beelzebub-ingest-api` Cloud Run budget burn, CI auth & deploy failure | `app.log`, `plan_drift.txt` | `main.tf`, `ci-deploy.yml` | `exercises/python/.venv/bin/python incidents/arena.py init inc-07-iac-wif-drift` |
| `inc-08-airflow-backfill-idempotency` | `revenue-airflow-dag` backfill partition corruption & pool starvation | `app.log`, `task_instances.csv` | `dag_runner.py` | `exercises/python/.venv/bin/python incidents/arena.py init inc-08-airflow-backfill-idempotency` |
| `inc-09-db-deadlock-migration-lock` | `ledger-service` concurrent transfer aborts & migration query stall | `app.log`, `pg_locks_dump.txt` | `ledger_migrator.py` | `exercises/python/.venv/bin/python incidents/arena.py init inc-09-db-deadlock-migration-lock` |
| `inc-10-docker-dns-split-listener` | `consumer-api` / `redpanda` Compose unreachability & image hygiene | `app.log`, `docker_inspect.txt` | `consumer_api.py`, `Dockerfile`, `docker-compose.yml`, `.dockerignore` | `exercises/python/.venv/bin/python incidents/arena.py init inc-10-docker-dns-split-listener` |
| `inc-11-privacy-pii-erasure-leak` | `sea-fintech-rag-pipeline` RAG PII leak, DSAR zombie data & residency drift | `app.log`, `dsar_audit_report.csv`, `residency_scan.txt` | `privacy_pipeline.py`, `residency_config.json` | `exercises/python/.venv/bin/python incidents/arena.py init inc-11-privacy-pii-erasure-leak` |
| `inc-12-revenue-reconciliation` | `merchant-revenue-ledger` Finance vs Product multi-currency reconciliation & cutoff drift | `app.log`, `finance_vs_product_ticket.txt`, `merchant_settlement_sample.jsonl`, `reconciliation_diff.csv` | `ingest.py`, `transform.py`, `report.py`, `test_service.py`, `DELIVERABLES.md` | `exercises/python/.venv/bin/python incidents/arena.py init inc-12-revenue-reconciliation` |

---

## Automated Harness Validation

Verify that all 12 incident alerts, progressive hints, spoiler-free `broken_service/` baselines, passing `reference_fix/` implementations, and `arena.py` `work/` lifecycles behave deterministically:

```bash
exercises/python/.venv/bin/pytest -q incidents/test_incidents.py
```
