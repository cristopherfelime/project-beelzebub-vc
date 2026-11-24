# INC-10: Containerized Consumer Unreachable & Compose Failure

- **Severity:** Sev-1
- **Services:** `consumer-api`, `redpanda`
- **Primary Workspace Files:** `work/consumer_api.py`, `work/Dockerfile`, `work/docker-compose.yml`, `work/.dockerignore`

---

## Arena Workflow

1. **Read the Alert:** Start with [`PAGER_ALERT.md`](PAGER_ALERT.md) for the PagerDuty alert payload, network symptoms, and container security context.
2. **Initialize Sandbox Workspace:** Create an isolated, gitignored `work/` directory from `broken_service/`:
   ```bash
   exercises/python/.venv/bin/python incidents/arena.py init inc-10-docker-dns-split-listener
   ```
3. **Triage Production Artifacts:** Inspect [`artifacts/`](artifacts/) (`app.log`, `docker_inspect.txt`) to diagnose why container traffic, broker DNS resolution, startup ordering, and image hygiene fail.
4. **Remediate in `work/`:** Patch the files under `incidents/inc-10-docker-dns-split-listener/work/` (including adding `.dockerignore`) without changing public function/class signatures.
5. **Verify Remediation:** Run the offline verification suite until every check reports `[PASS]` and exits `0`:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-10-docker-dns-split-listener/verify.py --target work
   # Or via the arena CLI:
   exercises/python/.venv/bin/python incidents/arena.py verify inc-10-docker-dns-split-listener --target work
   ```
6. **Progressive Hints & Reference:** Check [`HINTS.md`](HINTS.md) if blocked. Once `verify.py --target work` passes, compare against [`reference_fix/`](reference_fix/).
