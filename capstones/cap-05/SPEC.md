# Capstone 5: Production Model Serving, Kubernetes Canary Incident, Safe Git Revert & Postmortem

**Mode:** 2-AI-Teammate Collab (`collab-2`) | **Difficulty:** Staff | **Estimated Time:** 8-10 hours  
**Act Covered:** Act 5 (Chapters 5.1 - 5.5)

---

## Mission Overview

Ship a production-hardened FastAPI + ONNX model-serving system into Kubernetes & Cloud Run manifests across a choreographed **3-person team simulation** (`Jeremie`, `Ezra Sim` as Feature Dev, `Jasmin Reviewer` as Strict SRE Reviewer)—and survive an intentional broken canary deployment on `main` using **forward-only `git revert -m 1`**, a reviewed **hotfix PR**, an **annotated SemVer release tag (`v1.0.1`)**, and a **blameless postmortem**.

---

## Provision the Offline 2-Teammate Git Simulation

```bash
python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2
```

Provisioned workspaces under `~/beelzebub-capstones/cap-05`:
- `origin.git/` — bare central remote with `hooks/pre-receive` blocking direct pushes to `main`
- `workspace-you/` — `Jeremie <jeremie@sim.local>` (Tech Lead / On-Call Incident Commander)
- `workspace-teammate/` — `Ezra Sim <ezra@sim.local>` (Feature Dev)
- `workspace-reviewer/` — `Jasmin Reviewer <jasmin@sim.local>` (Strict SRE Reviewer)
- `PR_BOARD.md` — shared offline pull-request review & incident board

Optional scaffold inside `workspace-you/`:
```bash
asmodeus new cap-05-k8s-ml-ops --flavor python-hex
```

---

## Required Deliverables (`main` Final State)

```text
├── .gitignore                   # Excludes .env, __pycache__/, .venv/, *.pyc, logs/
├── .dockerignore                # Excludes .env, .git, tests/, mlruns/, __pycache__/
├── Dockerfile                   # Multi-stage uv/slim build -> non-root USER 10001 -> exec ENTRYPOINT
├── pyproject.toml
├── app/
│   ├── main.py                  # FastAPI: /live, /ready (model warm gate), /predict (bounded queue), /metrics
│   ├── inference.py             # ONNX Runtime session + thread-pool offload (never blocks asyncio loop)
│   └── drift.py                 # Population Stability Index (PSI) & feature-null counter instrumentation
├── k8s/
│   ├── deployment.yaml          # startupProbe, readinessProbe, livenessProbe, requests/limits (no Exit 137)
│   ├── service.yaml             # ClusterIP Service targeting containerPort 8000
│   └── hpa.yaml                 # HorizontalPodAutoscaler v2 targeting requests.cpu utilization
├── cloudrun/
│   └── service.yaml             # Knative/Cloud Run service manifest with minScale: "0" scale-to-zero
├── deploy/
│   └── scorer.service           # Hardened systemd unit (StartLimit*, MemoryHigh, MemoryMax, OOMScoreAdjust)
├── tests/
│   ├── test_serving_probes.py   # Verifies /ready=503 before warm-up, /ready=200 after, 503 backpressure cap
│   ├── test_k8s_manifests.py    # Parses YAML manifests and asserts probes, memory bounds, HPA, Cloud Run min=0
│   └── test_drift_psi.py        # Verifies PSI thresholds (<0.1 stable vs >=0.25 alert)
├── PR_BOARD.md                  # Full multi-PR review log + Canary incident block + Revert & Hotfix approvals
└── POSTMORTEM.md                # Blameless incident postmortem with UTC timeline, root cause & CI prevention
```

---

## Technical Requirements & Invariants

### 1. FastAPI + ONNX Serving & Backpressure
- `/live` returns `200 OK` whenever the event loop is healthy.
- `/ready` returns `503 Service Unavailable` until the ONNX model finishes loading & warm-up prediction succeeds, then returns `200 OK`.
- `/predict` offloads CPU-bound ONNX scoring off the asyncio event loop (`asyncio.to_thread` or bounded worker pool) and caps in-flight queue depth via `asyncio.Semaphore` + short timeout returning `503` under Little's Law saturation (`rho >= 0.85`).
- `/metrics` exposes Prometheus gauges/histograms (`ml_prediction_score`, `ml_feature_null_total`, `inference_latency_seconds`) plus a `compute_psi(...)` drift detector.

### 2. Multi-Stage Non-Root Dockerfile & Tight-RAM systemd Unit
- Two-stage build: `uv sync --frozen --no-dev` in builder stage -> copy `/app/.venv` + `app/` into `python:3.12-slim` as `USER 10001`.
- Exec-form `ENTRYPOINT ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`.
- Include `deploy/scorer.service` demonstrating `StartLimitIntervalSec`, `StartLimitBurst`, `MemoryHigh`, `MemoryMax`, and positive `OOMScoreAdjust=+500` for 1 GB `e2-micro` safety.

### 3. Kubernetes (`k8s/`) & Cloud Run (`cloudrun/`) Manifests
- `k8s/deployment.yaml` sets `resources.requests` (`cpu`, `memory`) and `resources.limits.memory` safely above measured peak RSS (for example `512Mi` request / `1Gi` limit — NOT `128Mi` that causes `OOMKilled` Exit 137), and omits tight `limits.cpu` to prevent 100ms CFS worker stalls.
- Defines `startupProbe`, `readinessProbe` (`/ready`), and `livenessProbe` (`/live`).
- `k8s/hpa.yaml` scales `minReplicas >= 2` up to `maxReplicas` using `averageUtilization: 65` backed by `requests.cpu`.
- `cloudrun/service.yaml` configures `autoscaling.knative.dev/minScale: "0"` so zero traffic incurs $0 compute spend.

---

## Mandatory Canary Outage & Safe Git Recovery Choreography

Follow [TEAMMATE_PROMPT.md](./TEAMMATE_PROMPT.md) strictly so the Git history in `origin.git` captures authentic multi-author release operations:

1. **Initial Feature PRs -> Tag `v1.0.0`**: Land initial API + Dockerfile + K8s manifests across `Jeremie` (`workspace-you`) and `Ezra Sim` (`workspace-teammate`), reviewed by `Jasmin Reviewer` (`workspace-reviewer`), merged `--no-ff`, and tagged `v1.0.0`.
2. **Intentional Broken Canary (`feat/canary-v2-broken`)**: `Ezra Sim` introduces a canary Deployment manifest omitting `readinessProbe` and setting `limits.memory: 128Mi` (simulating Exit 137 + 502 outage) and merges `--no-ff` onto `main` as `v1.1.0-canary`.
3. **Incident Triage & Safe `git revert -m 1`**: `Jasmin Reviewer` logs the staging outage on `PR_BOARD.md`. `Jeremie` NEVER runs `git reset --hard` or force-pushes `main`! Instead, create a rollback branch (`revert/canary-rollback`), run `git revert -m 1 --no-commit <bad-merge-sha>`, commit with Conventional prefix `revert(canary): rollback broken canary manifest (#3)`, get `Jasmin Reviewer` approval, and merge `--no-ff` onto `main`.
4. **Hotfix PR + `POSTMORTEM.md` + `v1.0.1` Annotated Tag**: Open `hotfix/canary-probes-memory`, restore `readinessProbe`/`startupProbe` + `1Gi` memory limit, add regression test in `tests/test_k8s_manifests.py` that catches `<256Mi` limits or missing `readinessProbe`, author `POSTMORTEM.md`, merge `--no-ff` onto `main`, and push annotated SemVer tag:
   ```bash
   git tag -a v1.0.1 -m "release(v1.0.1): restore readinessProbe and 1Gi memory limit"
   git push origin v1.0.1
   ```

---

## Deterministic Git Hygiene Audit Command

Run against the central bare remote (`origin.git`) before grading:

```bash
python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-05/origin.git --json --require-tag --require-revert --max-direct-main 2 > GIT_AUDIT.json
```

All policy checks MUST pass:
- `hygiene-clean`: PASS
- `require-tag`: PASS (`annotated_tag_count >= 1`, including `v1.0.1`)
- `require-revert`: PASS (`revert_commits >= 1`)
- `max-direct-main`: PASS (`direct_main_commits <= 2`)
- `history.multi_author`: `true` (`author_count >= 2`, ideally `3` across Jeremie, Ezra Sim, Jasmin Reviewer)
