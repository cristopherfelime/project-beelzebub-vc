# INC-10 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Read `artifacts/docker_inspect.txt`: look at `ss -tlnp` local bind address (`127.0.0.1:8080`), `Config.User` (`root`), `KAFKA_BOOTSTRAP`, Redpanda's `--advertise-kafka-addr`, and `State.Health` (`<none>`).
2. Scan `artifacts/app.log` for `ConnectionRefusedError`, `connection_reset_by_peer`, and `image-scanner` warnings.
3. Inspect `work/consumer_api.py`, `work/Dockerfile`, `work/docker-compose.yml`, and check whether `work/.dockerignore` exists.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Loopback Container Bind:** Both `consumer_api.py` (`get_bind_config`), `Dockerfile` (`CMD --host 127.0.0.1`), and `docker-compose.yml` (`APP_HOST: "127.0.0.1"`) bind the HTTP server to `127.0.0.1` instead of `0.0.0.0`, making port `8080` unreachable across Docker's bridge/port forwarding.
2. **Split-Listener / DNS Mismatch:** Inside a Docker Compose network, `localhost` refers to the *consumer's own container namespace*, not the Redpanda container. Both `consumer_api.py` (`KAFKA_BOOTSTRAP`) and `redpanda` (`--advertise-kafka-addr internal://localhost:19092`) advertise `localhost:19092` instead of the internal Compose DNS listener `redpanda:9092`.
3. **Startup Race & Container Hygiene:** `redpanda` lacks a `healthcheck` and `consumer-api` uses list-form `depends_on: [redpanda]` without `condition: service_healthy`; `Dockerfile` runs as `USER root` and uses `COPY . .` with no `.dockerignore` excluding `.env` secrets.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`work/consumer_api.py`:** Default `APP_HOST` to `"0.0.0.0"` and `KAFKA_BOOTSTRAP` to `"redpanda:9092"`.
2. **`work/Dockerfile`:** Create and switch to a non-root `USER` (e.g. `appuser`), copy only required source files (`COPY --chown=... consumer_api.py /app/consumer_api.py`), and set `CMD` `--host` to `"0.0.0.0"`.
3. **`work/docker-compose.yml`:**
   - On `redpanda`: bind `0.0.0.0:9092` / `0.0.0.0:19092`, set `--advertise-kafka-addr internal://redpanda:9092,external://localhost:19092`, and configure a `healthcheck` (`test: ["CMD", "rpk", "cluster", "health"]`, etc.).
   - On `consumer-api`: set `APP_HOST: "0.0.0.0"`, `KAFKA_BOOTSTRAP: "redpanda:9092"`, and `depends_on: { redpanda: { condition: service_healthy } }`.
4. **`work/.dockerignore`:** Create `.dockerignore` excluding `.env`, `.env.*`, `.git`, `.venv`, `__pycache__`, `*.pyc`.
5. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-10-docker-dns-split-listener/verify.py --target work
   ```

</details>
