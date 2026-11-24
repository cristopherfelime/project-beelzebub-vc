# PagerDuty Alert: INC-06 (`Sev-1`)

```text
Incident ID   : PD-41055 / INC-06
Severity      : Sev-1 (Checkout Outage During Deploys)
Triggered At  : 2026-11-23T23:33:10Z
Service       : prod-payments / Deployment/checkout-api
Monitor       : Ingress 502 Error Budget Burn & Pod CrashLoopBackOff
```

## SLO Breach & Customer Impact

- **Checkout Availability Breach:** Every rolling deployment triggers a ~30-second burst of HTTP `502 Bad Gateway` responses (`~110 req/s` dropped) across active payment checkouts.
- **Deployment Rollout Stall:** Newly scheduled pods fail immediately on startup with connection-refused errors when trying to connect to the message broker, preventing healthy rollout progression.

## Observed Symptoms

1. During pod rotation, ingress continues forwarding live checkout requests to terminating pods that close sockets immediately.
2. Despite Kubernetes injecting `KAFKA_BOOTSTRAP=redpanda:9092` into the cluster environment, newly started workers attempt to dial `127.0.0.1:19092` (`localhost:19092`).
3. Kubernetes deployment manifests lack rollout safety, pod readiness gating, and container security hardening.

## Environment & Architecture

- **Service:** `checkout-api` (`app_config.py`, `deployment.yaml`, `.env`), deployed as 3 replicas in namespace `prod-payments` behind an ingress controller and an internal Redpanda/Kafka cluster (`redpanda:9092`).
- **Workspace Files (`work/`):**
  - `work/app_config.py` — Service configuration loader (`load_service_config`).
  - `work/deployment.yaml` — Kubernetes `Deployment` manifest for `checkout-api`.
  - `work/.env` — Local development configuration defaults present in the container image.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Combined ingress, pod lifecycle, and worker startup logs.
  - `artifacts/ingress_502.csv` — Per-second HTTP 200/502 counts and active endpoint counts during rollout.
  - `artifacts/kubectl_events.txt` — Captured Kubernetes events from namespace `prod-payments`.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-06-k8s-rolling-502

# 2. Inspect artifacts/ and patch incidents/inc-06-k8s-rolling-502/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-06-k8s-rolling-502 --target work
```
