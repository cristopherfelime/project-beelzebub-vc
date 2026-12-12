# Beelzebub Optional Local Infrastructure Labs (`local-labs/`)

Optional local software labs that let you operate real pinned containers and clusters on your own machine while keeping every existing 100% offline Beelzebub path (`src/`, `exercises/`, `incidents/`, `capstones/tools/`) completely intact.

No GCP account, GPU, GitHub login, or model API key is required. Every profile also ships a deterministic `--mode offline-fixture` engine (stdlib Python + SQLite) so you can run the full lifecycle without Docker or `kind`.

---

## Rollout Order and Requirements

Resource numbers below are recorded baseline floors (`requirements_measured: false` until verified on a target host). Run profiles **one at a time** in rollout order on lower-memory laptops.

| Order | Profile ID | Lessons | Driver | Pinned Images | Loopback Ports | Min CPU | Min RAM | Min Disk |
| :---: | --- | --- | --- | --- | --- | :---: | :---: | :---: |
| 1 | [`postgres`](profiles/postgres/BRIEF.md) | `0.3`, `2.6` | `compose` | `postgres:16.4-alpine` | `127.0.0.1:15432` | `1` | `512 MB` | `1024 MB` |
| 2 | [`dbt-core`](profiles/dbt-core/BRIEF.md) | `1.3`, `1.7` | `compose` | `postgres:16.4-alpine`, `ghcr.io/dbt-labs/dbt-postgres:1.8.2` | `127.0.0.1:15433` | `2` | `1536 MB` | `2048 MB` |
| 3 | [`airflow`](profiles/airflow/BRIEF.md) | `1.4` | `compose` | `apache/airflow:2.10.3-python3.12` | `127.0.0.1:18080` | `2` | `3072 MB` | `4096 MB` |
| 4 | [`redpanda`](profiles/redpanda/BRIEF.md) | `2.2`, `2.3` | `compose` | `docker.redpanda.com/redpandadata/redpanda:v24.2.8` | `127.0.0.1:19192`, `127.0.0.1:19644` | `1` | `1536 MB` | `2048 MB` |
| 5 | [`spark`](profiles/spark/BRIEF.md) | `2.5` | `compose` | `apache/spark:3.5.3-scala2.12-java17-python3-ubuntu` | `127.0.0.1:14040` | `2` | `3072 MB` | `3072 MB` |
| 6 | [`kubernetes`](profiles/kubernetes/BRIEF.md) | `5.3` | `kind` | `kindest/node:v1.30.6`, `registry.k8s.io/e2e-test-images/agnhost:2.52` | `127.0.0.1:18088` | `2` | `4096 MB` | `6144 MB` |
| 7 | [`prometheus-grafana`](profiles/prometheus-grafana/BRIEF.md) | `5.4` | `compose` | `prom/prometheus:v2.55.1`, `grafana/grafana:11.3.0`, `python:3.12.7-slim-bookworm` | `127.0.0.1:19090`, `127.0.0.1:13000`, `127.0.0.1:18090` | `1` | `1024 MB` | `2048 MB` |
| 8 | [`local-model`](profiles/local-model/BRIEF.md) | `6.3`–`6.5` | `compose` | `ghcr.io/ggml-org/llama.cpp:server-b5000` | `127.0.0.1:18081` | `4` | `6144 MB` | `1024 MB` |

### Low-Memory Sequential Route (Peak RAM `<= 6144 MB`, or `<= 4096 MB` without `local-model`)

Never run two lab profiles concurrently. Complete one profile and run scoped teardown before starting the next:

```bash
for profile in postgres dbt-core airflow redpanda spark kubernetes prometheus-grafana local-model; do
  python3 local-labs/labctl.py check --profile "$profile" --offline
  # Run up -> seed -> fault -> verify -> down for one profile at a time
  python3 local-labs/labctl.py down --profile "$profile"
done
```

---

## Offline and Safety Guarantees

1. **Zero Pulls, Downloads, or Implicit Builds:** `labctl.py` always invokes Docker Compose with `--pull never --no-build` and rejects `pull`, `push`, `build`, `prune`, `rmi`, and `login` verbs at the runner guard layer. When `--offline` is active (or anytime an image is missing), preflight reports the exact missing image and exits with code `2` without starting or downloading anything.
2. **Optional Online Provisioning Only:** `labctl.py provision --profile <id>` prints the explicit `docker pull <pinned-tag>` commands you may choose to run yourself while online; the launcher never executes them.
3. **Loopback-Only Bindings and Isolated Networks:** Every published port binds strictly to `127.0.0.1:<host>:<container>` (never `0.0.0.0`), every compose file defines an isolated bridge network `lab`, and `kubernetes` binds `apiServerAddress` and `listenAddress` strictly to `127.0.0.1`.
4. **No Privileged Host Access or Real Credentials:** Every spec forbids `privileged: true`, host namespaces (`network_mode`, `pid: host`, `docker.sock`), arbitrary host path binds, and `:latest` image tags. Synthetic data and `lab_only_synthetic` placeholders only.
5. **Collision Refusal and Scoped Teardown:** Every compose project and `kind` cluster is prefixed `beelzebub-lab-<id>`. `labctl.py` refuses (exit code `3`) to reuse or tear down an unrelated Docker project or container colliding on project name or host port. `down` removes only `beelzebub-lab-<id>` containers, project-scoped volumes, and the disposable state directory (`local-labs/.local-lab-state/<id>`).
6. **Recoverable Failure Journal:** Each profile maintains an atomic `journal.json` and append-only `failures.log` inside its disposable `--state-dir`. If a run is interrupted mid-step, the next `up` or `down` logs the interruption and performs scoped recovery automatically.
7. **Browser Boundary:** The browser UI never controls Docker or opens network sockets; you run `labctl.py` in your local terminal and import the resulting privacy-safe JSON report.

---

## Launcher CLI (`local-labs/labctl.py`)

```bash
# List all 8 profiles in rollout order
python3 local-labs/labctl.py list
python3 local-labs/labctl.py list --json

# Preflight one profile or all 8 (never starts containers or pulls images)
python3 local-labs/labctl.py preflight --profile all --offline
python3 local-labs/labctl.py preflight --profile postgres --offline --json

# Full lifecycle (local-service with cached Docker images)
python3 local-labs/labctl.py check --profile postgres --offline
python3 local-labs/labctl.py up --profile postgres --offline
python3 local-labs/labctl.py seed --profile postgres
python3 local-labs/labctl.py fault --profile postgres
python3 local-labs/labctl.py verify --profile postgres --remediation reference --report /tmp/lab-postgres.json
python3 local-labs/labctl.py down --profile postgres --report /tmp/lab-postgres.json

# Full lifecycle without Docker (100% stdlib offline fixture)
python3 local-labs/labctl.py up --profile dbt-core --mode offline-fixture
python3 local-labs/labctl.py seed --profile dbt-core
python3 local-labs/labctl.py fault --profile dbt-core
python3 local-labs/labctl.py verify --profile dbt-core --teardown --report /tmp/lab-dbt.json
```

Exit codes: `0` passed/ready, `1` failed, `2` missing prerequisite, `3` refused (collision or unsafe spec), `4` usage/step-order error, `130` interrupted.

---

## Importing `beelzebub.local_lab_report.v1` into the Browser UI

`verify --report <path>` (and `down --report <path>` to record `teardown_clean: true` and recompute the SHA-256 digest) atomically writes a privacy-safe JSON file conforming to `beelzebub.local_lab_report.v1` (see [`sample_local_lab_report_v1.json`](sample_local_lab_report_v1.json)):

```json
{
  "schema_version": "beelzebub.local_lab_report.v1",
  "profile_id": "postgres",
  "execution_mode": "local-service",
  "status": "passed",
  "checks_run": [
    {"id": "report_reconciles", "passed": true, "detail": "..."}
  ],
  "before_after_metrics": {
    "before": {"rows_examined": 200000},
    "after": {"rows_examined": 3288}
  },
  "teardown_clean": true,
  "completed_at": "2026-12-12T00:00:00Z",
  "digest": "sha256:..."
}
```

Reports never contain absolute host paths, stack traces, raw container logs, or credentials (validated before write by `assert_report_privacy`).

To record your local lab evidence in Beelzebub:
1. Run `verify --teardown --report <file.json>` (or `verify --report <file.json>` followed by `down --report <file.json>`).
2. Open the Beelzebub app -> **Roadmap** -> **Skills / Local CLI Evidence Import** panel.
3. Paste the contents of `<file.json>` into the importer. Beelzebub records `execution_mode` (`local-service` vs `offline-fixture`) separately from browser simulation and optional cloud audits.

---

## Running Offline Validation Tests

```bash
exercises/python/.venv/bin/pytest -q local-labs/test_local_labs.py
```
