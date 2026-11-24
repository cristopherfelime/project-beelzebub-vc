# INC-01 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Inspect `artifacts/app.log` around the `WARN` and `ERROR` lines and compare `rss_mib`, `limit_mib`, `seen_events_len`, and `gc_reclaimed_mib` over time.
2. Check `artifacts/metrics.csv` to see how `seen_events_len` correlates with `rss_mib` before each restart.
3. Review `artifacts/kubectl_describe.txt` for container memory `Limits`, `Requests`, `Readiness` / `Liveness` status, and pod labels vs selector fields in `work/deployment.yaml`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. In `work/worker.py`, `EventWorker.seen_events` is a plain `dict` that grows without bound (`O(N)` memory over unique event IDs), so garbage collection cannot reclaim prior entries and process RSS climbs linearly until the Linux cgroup memory limit kills the process with `Exit 137`.
2. In `work/deployment.yaml`:
   - `spec.selector.matchLabels` and `spec.template.metadata.labels` are missing, violating Kubernetes `apps/v1` `Deployment` requirements.
   - Memory `limits` is set to `"128Mi"` with no `requests.memory`, under-provisioning Python worker RSS + cache headroom.
   - No `readinessProbe` (or `livenessProbe`) is configured, so traffic hits unready containers during pod restarts.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`work/worker.py`:**
   - Replace the unbounded `dict` with `collections.OrderedDict` bounded by `self.max_cache_size` (validate positive `max_cache_size`).
   - On duplicate hit, call `self.seen_events.move_to_end(event_id)`.
   - On new insert exceeding `self.max_cache_size`, evict the least-recently-used entry via `self.seen_events.popitem(last=False)`.
2. **`work/deployment.yaml`:**
   - Add matching `spec.selector.matchLabels` and `spec.template.metadata.labels` (e.g., `app: event-worker`).
   - Set `resources.requests.memory` >= `256Mi` (e.g., `512Mi`) and `resources.limits.memory` >= `512Mi` (e.g., `1Gi`), with `limits >= requests`.
   - Add a `readinessProbe` (and `livenessProbe`), e.g. `httpGet` on `/readyz` port `8080`.
3. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-01-oom-exit137/verify.py --target work
   ```

</details>
