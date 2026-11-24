# PagerDuty Alert: INC-01 (`Sev-1`)

```text
Incident ID   : PD-40891 / INC-01
Severity      : Sev-1 (High Urgency)
Triggered At  : 2026-11-23T23:45:00Z
Service       : prod-ingest / Deployment/event-worker
Monitor       : K8s Pod Restart Burn & Ingestion Consumer Lag
```

## SLO Breach & Customer Impact

- **Ingestion Lag SLO Breach:** Event processing backlog crossed 180,000 queued messages across 6 partitions.
- **Availability Impact:** Downstream billing and analytics consumers report intermittent 502/connection-reset windows during pod churn while restart counts climbed to 6 within 18 minutes.

## Observed Symptoms

1. `Deployment/event-worker` pods restart roughly every 3.5 minutes under steady `~300 events/s` ingestion traffic.
2. Pod status transitions to `Terminated` with `Exit Code 137` after steady process memory growth where garbage collection reclaims almost nothing.
3. Kubernetes deployment rollout checks flagged configuration hygiene gaps on pod scheduling, sizing, and traffic readiness routing.

## Environment & Architecture

- **Service:** `event-worker` (`worker.py`), an in-memory event ingestion worker deployed via Kubernetes (`deployment.yaml`) in namespace `prod-ingest`.
- **Workspace Files (`work/`):**
  - `work/worker.py` — Event processing & deduplication worker (`EventWorker`).
  - `work/deployment.yaml` — Kubernetes `Deployment` manifest for `event-worker`.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Structured worker runtime telemetry across multiple restart windows.
  - `artifacts/kubectl_describe.txt` — Snapshot of `kubectl describe pod` from the affected ReplicaSet.
  - `artifacts/metrics.csv` — Time-series pod memory, cache size, throughput, and restart counters.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-01-oom-exit137

# 2. Inspect artifacts/ and patch incidents/inc-01-oom-exit137/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-01-oom-exit137 --target work
```
