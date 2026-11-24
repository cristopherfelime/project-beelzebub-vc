# Capstone 5: Production Model Serving, Kubernetes Canary Incident, Safe Git Revert & Postmortem

**Mode:** 2-AI-Teammate Collab (`collab-2`) | **Difficulty:** Staff | **Estimated Time:** 8-10 hours  
**Act Covered:** Act 5 (Chapters 5.1 - 5.5)

---

## Mission Overview

Ship a production-hardened FastAPI + ONNX model-serving system into Kubernetes & Cloud Run manifests across a choreographed **multi-agent team simulation** (default 3-person cast: `Jeremie`, `Ezra Sim` as Feature Dev, `Jasmin Reviewer` as Strict SRE Reviewer, customizable via `--teammates` / `--member`)—and survive an intentional broken canary deployment on `main` using **forward-only `git revert -m 1`**, a reviewed **hotfix PR**, an **annotated SemVer release tag (`v1.0.1`)**, and a **blameless postmortem**.

---

## Provision the Offline 2-Teammate Git Simulation

```bash
python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2 --seed-datasets --strict-hooks
```

Provisioned workspaces under `~/beelzebub-capstones/cap-05`:
- `origin.git/` — bare central remote with `hooks/pre-receive` blocking direct pushes to `main` (and force-pushes/deletes/secrets with `--strict-hooks`)
- `workspace-you/` — `Jeremie <jeremie@sim.local>` (Tech Lead / On-Call Incident Commander, containing tracked `PR_BOARD.md` and `data/` drift CSVs when `--seed-datasets` is passed)
- `workspace-teammate/` — `Ezra Sim <ezra@sim.local>` (Feature Dev, or custom `--member` #1)
- `workspace-reviewer/` — `Jasmin Reviewer <jasmin@sim.local>` (Strict SRE Reviewer, or custom `--member` #2)

Primary standalone Python 3.12 setup inside `workspace-you/` (100% offline-ready):
```bash
cd ~/beelzebub-capstones/cap-05/workspace-you
uv init --python 3.12
uv add fastapi uvicorn onnxruntime prometheus-client pydantic
uv add --dev pytest httpx pyyaml
```
*(Optional external tooling: if you separately have `asmodeus` installed, you may scaffold with `asmodeus new cap-05-k8s-ml-ops --flavor python-hex`.)*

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
- `k8s/deployment.yaml` sets `spec.selector`, `spec.template.metadata.labels`, `resources.requests` (`cpu`, `memory`), and `resources.limits.memory >= 256Mi` safely above measured peak RSS (for example `512Mi` request / `1Gi` limit) to avoid Linux `OOMKilled` Exit 137, while omitting tight `limits.cpu` to prevent 100ms CFS worker stalls.
- Defines `startupProbe`, `readinessProbe` (`/ready`), `livenessProbe` (`/live`), and `lifecycle.preStop` graceful connection-drain hook (`exec: command: ["sh", "-c", "sleep 2"]` or HTTP drain) so rolling updates drain in-flight HTTP requests before `SIGTERM`.
- `k8s/hpa.yaml` scales `minReplicas >= 2` up to `maxReplicas` using `averageUtilization: 65` backed by `requests.cpu`.
- `cloudrun/service.yaml` configures `autoscaling.knative.dev/minScale: "0"`, `run.googleapis.com/cpu-throttling: "true"`, and `run.googleapis.com/ingress: "all"` so zero traffic incurs $0 compute and $0 LB spend.
- Bundled drift verification fixtures live at `capstones/datasets/cap-05/baseline_features.csv` and `drifted_features.csv` (deterministic `compute_psi > 0.25` + feature nulls).

---

## Mandatory Canary Outage & Safe Git Recovery Choreography

Follow [TEAMMATE_PROMPT.md](./TEAMMATE_PROMPT.md) strictly so the Git history in `origin.git` captures authentic multi-author release operations (planted defect specifics live only inside `TEAMMATE_PROMPT.md` so you triage the outage authentically):

1. **Initial Feature PRs -> Tag `v1.0.0`**: Land initial API + Dockerfile + K8s manifests across your team roster, review on tracked `PR_BOARD.md`, merge `--no-ff`, and tag `v1.0.0`.
2. **Canary Incident Drill (`feat/canary-v2-broken`)**: Your teammate agent runs Phase B from `TEAMMATE_PROMPT.md`, introducing a realistic production canary regression onto `main`.
3. **Incident Triage & Safe `git revert -m 1`**: Inspect the failing canary diff, runtime service behavior, and `PR_BOARD.md` alerts. You MUST NEVER run `git reset --hard` or force-push `main`! Instead, create a rollback branch (`revert/canary-rollback`), run `git revert -m 1 --no-commit <bad-merge-sha>`, commit with Conventional prefix `revert(canary): rollback broken canary manifest (#3)`, get reviewer approval in `PR_BOARD.md`, and merge `--no-ff` onto `main`.
4. **Hotfix PR + `POSTMORTEM.md` + `v1.0.1` Annotated Tag**: Open `hotfix/canary-remediation`, remediate all root causes, add automated regression checks in `tests/test_k8s_manifests.py`, author `POSTMORTEM.md`, merge `--no-ff` onto `main`, and push annotated SemVer tag:
   ```bash
   git tag -a v1.0.1 -m "release(v1.0.1): remediate canary regression and add manifest guardrails"
   git push origin v1.0.1
   ```

---

## Local Offline Container & Manifest Verification ($0 Local Track)

Copy `capstones/cap-05/docker-compose.yml` and `capstones/cap-05/prometheus.yml` into `workspace-you/` (or adapt them to your build context) to verify multi-stage container serving, `/ready` health gating, and `/metrics` scraping locally without cloud spend:

```bash
docker compose up --build -d
curl -i http://127.0.0.1:8000/live
curl -i http://127.0.0.1:8000/ready
curl -s http://127.0.0.1:8000/metrics | head -n 25
# Inspect Prometheus targets at http://127.0.0.1:9090/targets
docker compose down --volumes
```

Validate Kubernetes manifest schema locally offline (no live cluster required):

```bash
kubectl apply --dry-run=client -f k8s/
```

---

## Deterministic Git Hygiene Audit Command

Run against the central bare remote (`origin.git`) and run the Capstone verifier against `workspace-you/` before grading:

```bash
python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-05/origin.git --json --require-tag --require-revert --max-direct-main 2 > GIT_AUDIT.json
python3 capstones/tools/verify_capstone.py --capstone cap-05 --repo ~/beelzebub-capstones/cap-05/workspace-you --json --out VERIFY_REPORT.json
```

All policy checks MUST pass:
- `hygiene-clean`: PASS
- `require-tag`: PASS (`annotated_tag_count >= 1`, including `v1.0.1`)
- `require-revert`: PASS (`revert_commits >= 1`)
- `max-direct-main`: PASS (`direct_main_commits <= 2`)
- `history.multi_author`: `true` (`author_count >= 2`, ideally `3` across Jeremie, Ezra Sim, Jasmin Reviewer)
