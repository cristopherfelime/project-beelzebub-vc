# Profile 07: Prometheus and Grafana -- Saturation vs. Latency Under Bounded Load

- **Profile ID:** `prometheus-grafana` (Rollout Order: 7)
- **Lesson Links:** Chapter `5.4` (`ch-5-4`)
- **Compose Project:** `beelzebub-lab-prometheus-grafana`
- **Pinned Images:** `prom/prometheus:v2.55.1`, `grafana/grafana:11.3.0`, `python:3.12.7-slim-bookworm` (`pull_policy: never`)
- **Loopback Ports:** `127.0.0.1:19090` (Prometheus), `127.0.0.1:13000` (Grafana), `127.0.0.1:18090` (Synthetic App)
- **Minimum Resources (Unmeasured Baseline):** `1 CPU`, `1024 MB RAM`, `2048 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (deterministic queueing simulator with admission control; see `incidents/inc-01-oom-exit137` and `capstones/cap-05`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> docker compose -p beelzebub-lab-prometheus-grafana (isolated network: lab)
              |-- app (python:3.12.7-slim-bookworm, 127.0.0.1:18090 -> 8090)
              |-- prometheus (prom/prometheus:v2.55.1, 127.0.0.1:19090 -> 9090)
              +-- grafana (grafana/grafana:11.3.0, 127.0.0.1:13000 -> 3000)
                    +-- provisioned datasource + lab_latency.json dashboard
```

## Deterministic Seed and Baseline

`seed` validates reproducible Grafana dashboard provisioning (`lab_latency.json` + datasource config) and Prometheus scrape config (`prometheus.yml`), and records low-load baseline latency percentiles (`p50`, `p95`, `p99`) and saturation (`< 0.35`).

## Controlled Failure (`fault`)

Drives bounded synthetic overload (240 requests across concurrency bursts up to 32) without admission control. Unbounded queueing drives worker saturation to `>= 0.90` and pushes `p99` latency above `400 ms` (well past the `150 ms` SLO).

## Learner Task

Inspect the provisioned Grafana dashboard (`lab_latency.json`) and Prometheus latency/saturation series, then apply bounded admission control (concurrency cap `8` with fast `503` load-shedding for excess requests) so:
1. Dashboard provisioning is reproducible (`lab_latency.json` panels verified).
2. Saturation correlates positively with latency (`pearson_r > 0.70`).
3. Admission control restores served `p99` latency under `150 ms`.

## Exact Commands

```bash
python3 local-labs/labctl.py check --profile prometheus-grafana --offline
python3 local-labs/labctl.py up --profile prometheus-grafana --offline
python3 local-labs/labctl.py seed --profile prometheus-grafana
python3 local-labs/labctl.py fault --profile prometheus-grafana
python3 local-labs/labctl.py verify --profile prometheus-grafana --report /tmp/lab-prom.json
python3 local-labs/labctl.py down --profile prometheus-grafana --report /tmp/lab-prom.json
```

## Expected Before / After Comparison

| Metric | Before (`fault`, no cap) | After (`verify`, admission cap = 8) |
| --- | --- | --- |
| Served `p50` / `p95` / `p99` (`ms`) | `~180` / `~420` / `~520` | `~30` / `~80` / `~110` (`<= 150 ms`) |
| Peak saturation | `0.98` | `0.78` |
| Saturation-latency correlation (`r`) | n/a | `> 0.85` |

## Explanation and Scoped Teardown

By Little's Law (`L = lambda * W`), once arrival rate exceeds service capacity, unbounded queues grow until every request suffers catastrophic tail latency. Bounding in-flight concurrency and shedding excess load immediately keeps served `p99` predictable inside the SLO.

`down` runs `docker compose -p beelzebub-lab-prometheus-grafana down -v --remove-orphans` and removes only this profile's disposable volumes and state.
