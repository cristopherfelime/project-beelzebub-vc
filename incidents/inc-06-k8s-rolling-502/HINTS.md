# INC-06 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Read `artifacts/kubectl_events.txt` from top to bottom — examine why the newly created pod failed (`ConnectionRefusedError` port `19092`) and why the old pod dropped connections on `Killing`.
2. Inspect `artifacts/ingress_502.csv` during the rollout phase and correlate `http_502` with `active_endpoints`.
3. Check `work/app_config.py`, `work/.env`, and `work/deployment.yaml` together.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Env Precedence Bug:** `load_service_config` in `work/app_config.py` copies `environ` and then unconditionally overwrites `config[key] = value` for every entry in `.env` (`override=True` behavior), allowing local `KAFKA_BOOTSTRAP=localhost:19092` in `.env` to clobber Kubernetes-injected cluster variables.
2. **Deployment Manifest & Rollout Hygiene Gaps (`work/deployment.yaml`):**
   - `env` hardcodes `KAFKA_BOOTSTRAP: "localhost:19092"` instead of `"redpanda:9092"`.
   - `spec.selector.matchLabels` and `spec.template.metadata.labels` are missing.
   - `spec.strategy.rollingUpdate.maxUnavailable` is not set to `0`.
   - Missing `startupProbe`, `readinessProbe`, and `livenessProbe`.
   - Missing `lifecycle.preStop` drain sleep (`>= 5s`) and `terminationGracePeriodSeconds` (`>= 15s`), so `SIGTERM` kills the process before `EndpointSlice` removal propagates to ingress.
   - Missing `securityContext.runAsNonRoot: true`.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`work/app_config.py`:** Change loop to `config.setdefault(key, value)` (or `if key not in config:`) so process/cluster `environ` always takes precedence over `.env` fallback defaults.
2. **`work/deployment.yaml`:**
   - Add matching `spec.selector.matchLabels` and `spec.template.metadata.labels` (e.g. `app: checkout-api`).
   - Set `spec.strategy.rollingUpdate.maxUnavailable: 0`.
   - Set `terminationGracePeriodSeconds: 30` and `securityContext.runAsNonRoot: true`.
   - Configure `startupProbe`, `readinessProbe`, `livenessProbe` and `lifecycle.preStop` (`sleep 10` via `exec` or `sleep.seconds`).
   - Update `KAFKA_BOOTSTRAP` env var to `"redpanda:9092"`.
3. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-06-k8s-rolling-502/verify.py --target work
   ```

</details>
