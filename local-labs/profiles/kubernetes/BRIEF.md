# Profile 06: Kubernetes -- Unhealthy Release and Rollback on kind

- **Profile ID:** `kubernetes` (Rollout Order: 6)
- **Lesson Links:** Chapter `5.3` (`ch-5-3`)
- **Cluster Name / Context:** `beelzebub-lab-kubernetes` / `kind-beelzebub-lab-kubernetes`
- **Pinned Images:** `kindest/node:v1.30.6`, `registry.k8s.io/e2e-test-images/agnhost:2.52` (`imagePullPolicy: Never`)
- **Loopback Port:** `127.0.0.1:18088` (NodePort `30088`)
- **Minimum Resources (Unmeasured Baseline):** `2 CPU`, `4096 MB RAM`, `6144 MB disk`
- **Offline Alternative:** `--mode offline-fixture` (pure-Python RollingUpdate state machine with readiness gating and synthetic probes; see `incidents/inc-06-k8s-rolling-502`)

## Architecture Sketch

```text
  labctl.py (local host)
       |
       +--> kind cluster beelzebub-lab-kubernetes (apiServer: 127.0.0.1)
              |-- context: kind-beelzebub-lab-kubernetes
              |-- namespace: beelzebub-lab
              |-- Deployment lab-api (replicas: 2, maxUnavailable: 0, maxSurge: 1)
              +-- Service lab-api (NodePort 30088 -> 127.0.0.1:18088)
```

## Deterministic Seed and Baseline

`seed` applies `manifest.yaml` (revision 1) inside `namespace: beelzebub-lab` with 2 Ready replicas of `agnhost:2.52` serving the readiness check on port `8080`, and confirms the active kube context matches `kind-beelzebub-lab-kubernetes`.

## Controlled Failure (`fault`)

Applies `release-v2-unhealthy.yaml` (revision 2), which misconfigures the readiness probe port (`8081` where nothing listens). Because `maxUnavailable: 0` and `maxSurge: 1` are enforced, Kubernetes creates 1 surge pod that stays `NotReady` while preserving both existing Ready v1 replicas (`ready_replicas = 2`, rollout stalled).

## Learner Task

Inspect deployment conditions and rollout history, confirm context safety (`kind-beelzebub-lab-kubernetes`), and roll back the unhealthy release (`kubectl rollout undo deployment/lab-api -n beelzebub-lab`) so:
1. Active context is strictly `kind-beelzebub-lab-kubernetes`.
2. Ready replicas never dropped below desired count (`2`) during the bad rollout.
3. Rollback restores full readiness (`2/2` Ready, `0` unready pods) with probe error rate `<= 0.01`.

## Exact Commands

```bash
python3 local-labs/labctl.py check --profile kubernetes --offline
python3 local-labs/labctl.py up --profile kubernetes --offline
python3 local-labs/labctl.py seed --profile kubernetes
python3 local-labs/labctl.py fault --profile kubernetes
python3 local-labs/labctl.py verify --profile kubernetes --report /tmp/lab-k8s.json
python3 local-labs/labctl.py down --profile kubernetes --report /tmp/lab-k8s.json
```

## Expected Before / After Comparison

| Metric | Before (`fault` v2 stalled) | After (`verify` rolled back) |
| --- | --- | --- |
| Desired / Ready replicas | `2 / 2` (1 unready surge pod) | `2 / 2` (`0` unready) |
| Rollout status | Stalled on revision `2` | Complete on revision `3` (v1 template) |
| Probe error rate | `0.005` (bounded) | `0.0` |

## Explanation and Scoped Teardown

Pairing `maxUnavailable: 0` with an accurate `readinessProbe` prevents broken releases from terminating healthy pods or receiving service traffic. Rollback (`rollout undo`) restores the last known-good ReplicaSet immediately without waiting on image rebuilds.

`down` runs `kind delete cluster --name beelzebub-lab-kubernetes` and never touches other Kubernetes contexts or clusters.
