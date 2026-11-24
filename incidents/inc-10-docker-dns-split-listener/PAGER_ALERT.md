# PagerDuty Alert: INC-10 (`Sev-1`)

```text
Incident ID   : PD-41215 / INC-10
Severity      : Sev-1 (Containerized Service Unreachable & Startup CrashLoop)
Triggered At  : 2026-11-24T01:05:00Z
Service       : consumer-api & redpanda (Docker Compose Stack)
Monitor       : Container Health Probe, Host Port Reachability & Image Security Gate
```

## SLO Breach & Customer Impact

- **Ingress Availability Breach:** Port-mapped HTTP requests (`http://localhost:8080/healthz`) from the host or reverse proxy fail with `Connection reset by peer`, even while the `consumer-api` container process reports it is listening inside the container.
- **Startup Crash & Broker Disconnection:** `consumer-api` fails immediately on container startup before the broker finishes booting, and subsequent broker metadata refreshes return an unreachable loopback address inside the consumer's network namespace.
- **Container Security & Supply-Chain Alert:** Image vulnerability and hygiene scanning flagged privileged container execution and secret file inclusion in the Docker build context.

## Observed Symptoms

1. External traffic sent to the published container port `8080` cannot reach the HTTP listener inside `consumer-api`.
2. Consumer worker connections to the Redpanda broker fail with `ConnectionRefusedError` against `127.0.0.1:19092` on startup and on metadata refresh.
3. Container build and runtime audits report root user privileges and missing build-context exclusions.

## Environment & Architecture

- **Service:** `consumer-api` (`consumer_api.py`), containerized via `Dockerfile` and orchestrated alongside `redpanda` in `docker-compose.yml`.
- **Workspace Files (`work/`):**
  - `work/consumer_api.py` — HTTP bind and broker bootstrap config (`get_bind_config`, `get_broker_bootstrap`, `ConsumerApiService`).
  - `work/Dockerfile` — Container build and runtime image definition.
  - `work/docker-compose.yml` — Multi-container Compose definition for `redpanda` and `consumer-api`.
  - `work/.dockerignore` — Docker build-context exclusion rules (if present).
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Compose container startup, broker metadata, proxy probe, and image scanner logs.
  - `artifacts/docker_inspect.txt` — Combined `docker inspect` metadata and `ss -tlnp` socket binding capture.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-10-docker-dns-split-listener

# 2. Inspect artifacts/ and patch incidents/inc-10-docker-dns-split-listener/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-10-docker-dns-split-listener --target work
```
