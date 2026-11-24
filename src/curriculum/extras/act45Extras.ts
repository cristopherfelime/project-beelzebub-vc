import type { ExtraContentPack } from '../types';

export const ACT_45_EXTRAS: ExtraContentPack = {
  flashcards: [
    // ======================== K8S (6 existing + 6 new = 12 cards) ========================
    {
      id: 'fc-k8s-01',
      tag: 'k8s',
      prompt:
        'How does Kubernetes assign Guaranteed, Burstable, and BestEffort QoS classes, and which gets evicted first on node OOM?',
      hint: 'Compare requests vs limits across all containers in the Pod.',
      answer:
        'Guaranteed requires equal non-zero CPU and memory requests and limits on every container; Burstable sets partial or unequal requests/limits; BestEffort sets none. Under node memory pressure, kubelet evicts BestEffort first, Burstable exceeding requests second, and Guaranteed last.',
      pitfall:
        'Leaving `resources` omitted on inference Deployments assigns BestEffort QoS so serving pods die first during node pressure.',
    },
    {
      id: 'fc-k8s-02',
      tag: 'k8s',
      prompt:
        'What causes OOMKilled with Exit Code 137 in Kubernetes, and how do requests.memory vs limits.memory behave differently?',
      hint: 'Scheduler bin-packing vs Linux cgroup v2 memory.max enforcement.',
      answer:
        'Exit Code 137 equals 128 + 9 (SIGKILL) from the Linux kernel cgroup OOM killer when container RSS plus page-cache usage exceeds resources.limits.memory (cgroup memory.max). resources.requests.memory only reserves capacity on a node during scheduling and sets OOM score weighting; it does not cap memory growth.',
      pitfall:
        'Sizing memory limits strictly to model file size on disk without accounting for Python runtime overhead, ONNX buffers, request batching, and worker forks.',
    },
    {
      id: 'fc-k8s-03',
      tag: 'k8s',
      prompt:
        'Why can setting tight resources.limits.cpu cause tail-latency spikes on multi-threaded ML workers even when node CPU looks idle?',
      hint: 'Think Linux CFS bandwidth quota (cpu.cfs_quota_us / cpu.max) across 100ms periods.',
      answer:
        'Kubernetes enforces limits.cpu using Linux CFS bandwidth quotas over short 100ms windows. A 4-thread ONNX or Uvicorn worker with a 1000m (1 vCPU) limit burns its entire 100ms quota in 25ms across 4 cores, then stalls frozen for the remaining 75ms of that period even on an empty host.',
      pitfall:
        'Blindly setting CPU requests == CPU limits on latency-sensitive inference APIs solely to chase Guaranteed QoS, causing artificial 75ms CFS throttling pauses.',
    },
    {
      id: 'fc-k8s-04',
      tag: 'k8s',
      prompt:
        'Distinguish startupProbe, readinessProbe, and livenessProbe for ML model-serving containers.',
      hint: 'Slow model weight warm-up vs traffic gating vs deadlock recovery.',
      answer:
        'startupProbe holds off readiness and liveness checks until slow model loading finishes (for example, 45s weight download + warm-up). readinessProbe gates whether Kubernetes adds the Pod IP to Service EndpointSlices so live traffic only hits warmed workers. livenessProbe restarts the container when the event loop is genuinely deadlocked.',
      pitfall:
        'Omitting readinessProbe sends user traffic straight into cold pods (502 errors), while an impatient livenessProbe kills slow-loading pods in an endless CrashLoopBackOff.',
    },
    {
      id: 'fc-k8s-05',
      tag: 'k8s',
      prompt:
        'State the Kubernetes HPA replica scaling formula and the manifest prerequisite required for percentage-based CPU/memory targets.',
      hint: 'desiredReplicas = ceil(currentReplicas * (currentMetric / targetMetric)).',
      answer:
        'HPA computes desiredReplicas = ceil(currentReplicas * (currentMetricValue / desiredMetricValue)) bounded by minReplicas and maxReplicas, with stabilization windows to damp flapping. Utilization percentage targets require resources.requests to be defined on every container, otherwise HPA reports <unknown> and refuses to scale.',
      pitfall:
        'Deploying an HPA targeting averageUtilization: 70 without resources.requests.cpu, leaving scaling silently stuck at minReplicas during traffic surges.',
    },
    {
      id: 'fc-k8s-06',
      tag: 'k8s',
      prompt:
        'How does Kubernetes schedule NVIDIA GPUs onto inference pods, and how do GKE Autopilot, GKE Standard, and kind/k3d differ?',
      hint: 'Integer GPU limits, taints/tolerations, and managed vs local dev clusters.',
      answer:
        'GPU scheduling relies on the NVIDIA device plugin (`nvidia.com/gpu: 1` integer limits, no overcommit) and tolerations matching GPU taints. GKE Autopilot bills per-pod requests dynamically; GKE Standard bills node pools 24/7 unless autoscaled to 0; kind/k3d validate manifests locally at $0.',
      pitfall:
        'Testing probes and YAML specs on a 24/7 GKE GPU pool instead of validating locally on kind/k3d first.',
    },
    {
      id: 'fc-k8s-09',
      tag: 'k8s',
      prompt: 'Which four `kubectl` commands diagnose CrashLoopBackOff pods, OOM events, and live pod resource usage?',
      hint: 'Inspect Pod events, previous container logs, sorted namespace events, and metrics-server usage.',
      answer:
        '`kubectl describe pod <pod>` reveals probe/OOM/scheduling events; `kubectl logs <pod> --previous` shows stdout before the crash; `kubectl top pods` checks live CPU/RAM against limits; `kubectl get events --sort-by=.lastTimestamp` timelines recent cluster failures.',
      pitfall:
        'Running `kubectl logs <pod>` without `--previous` on a restarting pod misses the Python traceback that caused the prior exit.',
    },
    {
      id: 'fc-k8s-10',
      tag: 'k8s',
      prompt: 'How do you monitor and immediately roll back a broken Kubernetes Deployment rollout via CLI?',
      hint: '`rollout status`, `rollout history`, and `rollout undo`.',
      answer:
        'Watch deploy progress with `kubectl rollout status deployment/<name>`; inspect past ReplicaSet revisions with `kubectl rollout history deployment/<name>`; revert instantly to the previous healthy ReplicaSet with `kubectl rollout undo deployment/<name>` (or `--to-revision=N`).',
      pitfall:
        'Deleting broken pods manually while leaving the bad Deployment image tag live -- Kubernetes immediately recreates failing pods.',
    },
    {
      id: 'fc-k8s-11',
      tag: 'k8s',
      prompt: 'Why add a `lifecycle.preStop` sleep hook before a Kubernetes pod handles `SIGTERM`?',
      hint: 'Async `EndpointSlice` / `kube-proxy` iptables propagation vs instant Uvicorn shutdown.',
      answer:
        '`SIGTERM` reaches the container concurrently with `EndpointSlice` removal across cluster nodes (~1-3s propagation lag). Adding `lifecycle: { preStop: { exec: { command: ["sleep", "5"] } } }` keeps the pod accepting in-flight packets while load balancers finish draining it from endpoints.',
      pitfall:
        'Setting `preStop` sleep longer than `terminationGracePeriodSeconds` (default 30s) causes `SIGKILL` to cut off graceful shutdown.',
    },
    {
      id: 'fc-k8s-12',
      tag: 'k8s',
      prompt: 'Why do Kubernetes pods fail all DNS lookups immediately after adding an egress `NetworkPolicy`?',
      hint: 'Check port 53 UDP/TCP access to `kube-dns` in `kube-system`.',
      answer:
        'Once a Pod matches any `policyTypes: [Egress]` `NetworkPolicy`, all unlisted outbound traffic is denied by default -- including CoreDNS lookups. You must explicitly allow UDP and TCP port `53` egress to `kube-system` / `k8s-app: kube-dns`.',
      pitfall:
        'Allowing only outbound TCP 443 and 5432 in egress rules leaves pods failing with `Temporary failure in name resolution`.',
    },
    {
      id: 'fc-k8s-13',
      tag: 'k8s',
      prompt: 'How do multi-stage Docker builds and BuildKit `--mount=type=cache` speed up slim Python/ML containers?',
      hint: 'Separate build compilers from runtime layers and avoid baking wheel caches into final images.',
      answer:
        'Use a builder stage with `RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev` to persist downloaded wheels across CI builds on host cache without storing them inside image layers, then copy `.venv` into a slim runtime stage.',
      pitfall:
        'Running `pip install` without BuildKit cache mounts or leaving `gcc`/headers in the final runtime stage bloats images by hundreds of MB.',
    },
    {
      id: 'fc-k8s-14',
      tag: 'k8s',
      prompt: 'What three habits keep Terraform state safe during team refactors and CI deployments?',
      hint: 'Saved plan files, `state mv` over destroy/recreate, and remote backend locking.',
      answer:
        '1) Use a locking remote backend (`gcs` or S3+DynamoDB) -- never bypass with `-lock=false`. 2) Inspect `terraform plan -out=tfplan` and apply that exact plan. 3) Use `terraform state mv` (or `moved {}` blocks) when renaming resources instead of destroying and recreating live infra.',
      pitfall:
        'Renaming a Terraform resource block without `moved {}` or `state mv` destroys the existing database/bucket before recreating it.',
    },

    // ======================== GCP (4 cards) ========================
    {
      id: 'fc-gcp-08',
      tag: 'gcp',
      prompt:
        'Compare Vertex AI Feature Store vs local Feast (DuckDB/Parquet + Redis) for offline PIT training and online serving.',
      hint: 'Managed BigQuery + online serving nodes (~$95+/mo) vs $0 local containers.',
      answer:
        'Vertex AI Feature Store uses BigQuery tables/views as the historical source for point-in-time joins and syncs values into low-latency Bigtable or Optimized online serving endpoints. Local Feast mirrors the exact same FeatureView + ASOF semantics using Parquet/DuckDB offline and Redis online at $0.',
      pitfall:
        'Provisioning an always-on Vertex AI Feature Store online serving node for a low-QPS demo, burning ~$95+/mo of $300 trial credits while idle.',
    },
    {
      id: 'fc-gcp-09',
      tag: 'gcp',
      prompt:
        'How do Vertex AI Pipelines (KFP v2) step caching and Model Registry aliases cut cost and preserve lineage?',
      hint: 'Component caching + immutable versions + mutable champion/challenger pointers.',
      answer:
        'KFP v2 pipelines track typed artifact lineage ($0.03/run) and skip unchanged preprocessing steps when `enable_caching=True`. Vertex Model Registry stores immutable numbered versions while mutable aliases (`champion`, `challenger`) switch endpoint traffic safely.',
      pitfall:
        'Attaching GPUs to Python preprocessing steps or disabling caching wastes hours of GPU spend on identical feature runs.',
    },
    {
      id: 'fc-gcp-10',
      tag: 'gcp',
      prompt:
        'How do Cloud Run scale-to-zero and Artifact Registry cleanup policies prevent idle spend on container registries and APIs?',
      hint: 'min-instances=0 vs >=1, plus unpruned multi-GB ML layers.',
      answer:
        'Cloud Run with min-instances=0 scales down to zero active containers after idle timeout and incurs $0 compute charges (2M requests/mo Always Free), whereas min-instances >= 1 bills 24/7 idle CPU/RAM. Artifact Registry retention cleanup policies automatically delete untagged or old multi-GB ML images past N versions.',
      pitfall:
        'Pushing dozens of 3 GB PyTorch/CUDA images from CI without an Artifact Registry cleanup policy or leaving min-instances=1 on staging APIs.',
    },
    {
      id: 'fc-gcp-11',
      tag: 'gcp',
      prompt:
        'Why does a single idle 24/7 Vertex AI Online Endpoint on g2-standard-4 + L4 GPU drain a $300 GCP trial budget in under two weeks?',
      hint: 'Compute ~$0.75-$0.95/hr x 730 hours/month vs Batch Prediction and Cloud Run.',
      answer:
        'An always-on Vertex AI Online Endpoint running 1x g2-standard-4 + NVIDIA L4 bills roughly $0.75-$0.95/hour (~$540-$680/month) regardless of request count. For offline scoring use Vertex Batch Prediction (ephemeral VMs that terminate on completion); for bursty GPU APIs use Cloud Run GPU with scale-to-zero or undeploy Vertex endpoints immediately after demos.',
      pitfall:
        'Deploying a Vertex Online Endpoint for a Friday demo and forgetting to run endpoint.undeploy_all() over the weekend.',
    },

    // ======================== GIT (4 cards) ========================
    {
      id: 'fc-git-10',
      tag: 'git',
      prompt:
        'Why is `git reset --hard && git push --force` forbidden on shared `main` after a bad canary rollout, and what should replace it?',
      hint: 'Rewriting shared history vs appending an inverse compensating commit.',
      answer:
        'Force-resetting `main` rewrites commit history that teammates already pulled, causing diverged histories, accidental re-introduction of bad commits when someone merges old `main`, and broken audit trails. Always use `git revert`, which creates a new forward commit undoing the bad diff cleanly while preserving immutable history.',
      pitfall:
        'Bypassing branch protection during an outage to force-push `main`, turning a single bad deploy into a multi-hour repo recovery incident.',
    },
    {
      id: 'fc-git-11',
      tag: 'git',
      prompt:
        'Why does `git revert <merge-sha>` fail on a `--no-ff` PR merge commit, and what does `-m 1` specify?',
      hint: 'Two parents: mainline (`main`) vs merged feature branch.',
      answer:
        'A merge commit has two parents, so Git cannot guess which branch side represents the baseline to keep. Passing `-m 1` designates parent 1 (the mainline `main` commit immediately before the merge) as the preserved state and generates a single commit inverting everything introduced by parent 2 (the merged feature branch).',
      pitfall:
        'Running `git revert -m 2 <merge-sha>`, which keeps the broken feature branch and deletes all other commits that landed on `main` prior to the merge!',
    },
    {
      id: 'fc-git-12',
      tag: 'git',
      prompt:
        'Explain the Git "revert-the-revert" trap when re-landing a feature branch that was previously reverted on `main`.',
      hint: 'Git 3-way merge looks at the common ancestor, and the reverted commits are already in `main` history.',
      answer:
        'After reverting a PR merge on `main`, the original feature commits remain ancestors of `main`. If you later merge that same feature branch again without reverting the revert commit, Git sees those original commits as already merged and silently drops their changes, leaving only newer commits!',
      pitfall:
        'Opening a follow-up fix commit on the old reverted branch and merging it back to `main`, wondering why half the feature disappeared in production.',
    },
    {
      id: 'fc-git-13',
      tag: 'git',
      prompt:
        'When should release ops use annotated SemVer tags (`git tag -a v1.0.1 -m "..."`) and `git cherry-pick -x`?',
      hint: 'Immutable tag objects with tagger metadata vs lightweight pointers.',
      answer:
        'Annotated tags (`git tag -a v1.0.1 -m "..."`) create full Git objects recording tagger, timestamp, and release notes, which `git describe` and CI release pipelines expect (unlike bare lightweight pointers). `git cherry-pick -x <sha>` ports an approved fix between release branches while appending `(cherry picked from commit ...)` for traceability.',
      pitfall:
        'Forgetting `git push origin v1.0.1` after creating a local tag (normal `git push` skips tags) or moving an already-deployed SemVer tag instead of bumping `v1.0.2`.',
    },

    // ======================== MLOPS (6 new cards) ========================
    {
      id: 'fc-mlops-10',
      tag: 'mlops',
      prompt: 'What is Sample Ratio Mismatch (SRM) in online A/B tests, and how do you detect it?',
      hint: 'Compare observed control/treatment counts against expected allocation via chi-square.',
      answer:
        'SRM occurs when actual user assignment diverges significantly from the configured split (e.g., 54%/46% instead of 50%/50%, tested via Pearson chi-square `p < 0.001`). It signals broken hashing, variant timeouts dropping exposure logs, or bot filtering bias that invalidates all lift metrics.',
      pitfall:
        'Celebrating a +4% conversion lift before running a chi-square SRM check -- the apparent lift is just selection bias from dropped variant sessions.',
    },
    {
      id: 'fc-mlops-11',
      tag: 'mlops',
      prompt: 'How does CUPED reduce A/B experiment variance and shorten required test duration?',
      hint: 'Subtract `theta * (X - E[X])` using a pre-experiment covariate `X`.',
      answer:
        'CUPED computes adjusted metric `Y_cuped = Y - theta * (X - mean(X))` where `X` is the user\'s pre-experiment baseline (and `theta = Cov(Y, X) / Var(X)`). Removing pre-existing user variance shrinks standard error without biasing the treatment difference.',
      pitfall:
        'Using an in-experiment post-assignment variable as covariate `X`, which leaks treatment effect and biases lift.',
    },
    {
      id: 'fc-mlops-12',
      tag: 'mlops',
      prompt: 'Why does `onnxmltools` / `skl2onnx` classification output crash `probs[:, 1]` unless `zipmap: False` is set?',
      hint: 'Default `list[dict[int, float]]` probability maps vs dense `float32[N, C]` NumPy arrays.',
      answer:
        'Tree converters default `zipmap=True`, wrapping class probabilities as a Python `list` of per-row `{0: p0, 1: p1}` dicts. Pass `zipmap=False` directly to `onnxmltools.convert_lightgbm(...)` (or `options={id(model): {\'zipmap\': False}}` to `skl2onnx.convert_sklearn(...)`) to emit a contiguous 2D NumPy `ndarray` supporting `probs[:, 1]` slicing.',
      pitfall:
        'Converting LightGBM/XGBoost models without an integration assertion testing exact ONNX Runtime output shape and `ndarray` type.',
    },
    {
      id: 'fc-mlops-13',
      tag: 'mlops',
      prompt: 'Why do OpenTelemetry Python spans detach into orphan traces when offloading work to `ThreadPoolExecutor`?',
      hint: 'Python `contextvars` are thread-local by default.',
      answer:
        'OTel stores the active parent span inside a thread-local `contextvars.Context`. Worker threads in `ThreadPoolExecutor` start with empty context unless wrapped via `ctx = contextvars.copy_context(); executor.submit(ctx.run, fn, ...)` or explicit carrier propagation.',
      pitfall:
        'Assuming `asyncio.to_thread` automatically propagates trace context on older wrappers or custom thread pools without verifying `parent_span_id` in traces.',
    },
    {
      id: 'fc-mlops-14',
      tag: 'mlops',
      prompt: 'State the standard Population Stability Index (PSI) thresholds for production feature and score drift monitoring.',
      hint: 'Compare `< 0.1`, `0.1-0.25`, and `> 0.25` over fixed training bin edges.',
      answer:
        '`PSI = sum((Actual% - Expected%) * ln(Actual% / Expected%))` computed across frozen training decile edges: `< 0.10` indicates negligible drift, `0.10-0.25` signals moderate shift worth watching, and `> 0.25` triggers a drift alert/retraining review.',
      pitfall:
        'Recomputing quantile bin edges on the live window every day instead of reusing fixed training bin boundaries (and skipping zero-count smoothing).',
    },
    {
      id: 'fc-mlops-15',
      tag: 'mlops',
      prompt: 'Which three automated rollback gates protect a canary ML model deployment?',
      hint: 'System SLOs, errors, and live score distribution shifts.',
      answer:
        'Gate canary promotion on: 1) Tail latency (`p99` <= baseline + SLO budget), 2) HTTP `5xx` / timeout rate (zero regression), and 3) Output prediction distribution stability (`PSI` / mean predicted probability shift within bounds).',
      pitfall:
        'Checking only HTTP 200 status codes during canary rollout while a buggy feature parser makes the model output constant 0.01 scores.',
    },
    {
      id: 'fc-gcp-16',
      tag: 'gcp',
      prompt: 'Why does VPC Peering fail across A<->B<->C hops, and when does Cloud NAT hit 64,512 SNAT port exhaustion?',
      hint: 'Non-transitive peering vs Private Service Connect (PSC) vs NAT ports per VM.',
      answer:
        'VPC Peering is non-transitive (A cannot route to C through B); use Private Service Connect (PSC) or direct peering instead. One Cloud NAT IP holds 64,512 usable SNAT ports shared across VMs (`max_vms = floor(64512 / min_ports_per_vm)`), so 80 VMs at 1,024 ports exhaust a single IP and drop connections.',
      pitfall:
        'Provisioning paid `$18+/mo` Cloud Load Balancers or `$15-$36/mo` NAT/VPC Connectors on a `$10/mo` budget when Cloud Run `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker` costs `$0` idle.',
    },
    {
      id: 'fc-gcp-17',
      tag: 'gcp',
      prompt: 'Explain KMS/CMEK envelope encryption and zero-downtime Secret Manager rotation under GCP Always Free bounds.',
      hint: '64 KiB KMS payload cap, DEK vs KEK wrapping, and <= 6 active secret versions.',
      answer:
        'Because Cloud KMS encrypts at most 64 KiB per call, apps generate a local 256-bit Data Encryption Key (DEK) to encrypt bulk data with AES-GCM and call KMS only to wrap/unwrap the DEK with the Customer-Managed Key (CMEK/KEK). For secrets, stay `<= 6` active versions (Always Free) and rotate via add new version -> dual-accept/reload -> disable old version.',
      pitfall:
        'Trying to send multi-MB payloads directly to KMS `encrypt`, hardcoding secret payloads inside `terraform.tfstate`, or destroying the sole active secret version before pods reload.',
    },
    {
      id: 'fc-mlops-16',
      tag: 'mlops',
      prompt: 'Why do high-cardinality labels like `user_id` OOM Prometheus, and how should PromQL aggregate histograms?',
      hint: 'Series multiplication across buckets vs `sum by (le) (rate(...[5m]))` + OTel tail sampling.',
      answer:
        'Every unique `(metric, labelset, bucket)` creates an in-memory TSDB head series; adding `user_id` or `request_id` creates millions of series that blow up RAM into Exit 137. Keep bounded labels (`route`, `status`), use `histogram_quantile(0.99, sum by (le, route) (rate(dur_bucket[5m])))`, and route high-cardinality trace IDs to OTel Collector tail-based sampling.',
      pitfall:
        'Averaging per-pod `histogram_quantile` gauges instead of summing raw `_bucket` rates by `(le)` first, or copying `user_id` baggage into Prometheus labels.',
    },
    {
      id: 'fc-mlops-17',
      tag: 'mlops',
      prompt: 'Why pair `model.eval()` + `torch.inference_mode()` in PyTorch serving, and how do BF16 and FSDP save VRAM?',
      hint: 'Dropout/BatchNorm/autograd vs 8-bit BF16 exponent vs 16 bytes/param sharding.',
      answer:
        '`model.eval()` freezes Dropout randomness and switches BatchNorm to running stats, while `torch.inference_mode()` disables autograd graph retention and tensor version tracking. BF16 shares FP32 8-bit dynamic range (needing no `GradScaler` unlike FP16), and FSDP/ZeRO-3 shards the `16 bytes/param` mixed-precision AdamW footprint across `N` GPUs (`16P / N`).',
      pitfall:
        'Leaving a PyTorch classifier in default `train()` mode behind FastAPI so identical requests return jittery scores and leak CUDA autograd graphs until OOM.',
    },
  ],

  drills: [
    {
      id: 'k8s-oomkilled-137',
      track: 'k8s',
      severity: 'critical',
      title: 'K1: Scoring Pod Enters CrashLoopBackOff with OOMKilled (Exit Code 137)',
      symptom:
        'Production LightGBM + FastAPI scoring pods serve 40 requests, spike briefly during vectorized batch preprocessing, and immediately restart with Last State: Terminated, Reason: OOMKilled, Exit Code: 137.',
      artifactTitle: 'k8s/deployment.yaml + kubectl describe pod',
      artifactCode: `resources:
  requests:
    cpu: "500m"
    memory: "256Mi"
  limits:
    cpu: "500m"
    memory: "512Mi"   # Model + Python + ONNX + batch RSS peaks at 740Mi!
---
Last State:     Terminated
  Reason:       OOMKilled
  Exit Code:    137`,
      question:
        'Why did Linux terminate the container with Exit Code 137 even though the Kubernetes node still had 8 GiB of free RAM?',
      options: [
        {
          id: 'a',
          label: 'Exit Code 137 means kubelet sent SIGKILL after consecutive livenessProbe HTTP timeouts on port 8000.',
          explanation:
            'Failed livenessProbes trigger graceful SIGTERM (Exit Code 143) unless the app hangs past gracePeriod; Reason: OOMKilled proves cgroup memory exhaustion.',
        },
        {
          id: 'b',
          label: 'Setting `cpu: 500m` throttled Python GC threads so uncollected batch arrays doubled heap usage.',
          explanation:
            'CPU limits trigger CFS period throttling and latency spikes rather than cgroup OOMKilled Exit 137.',
        },
        {
          id: 'c',
          label: 'requests.memory=256Mi capped container RAM at 256 MiB inside the Linux cgroup v2 memory controller.',
          explanation:
            'requests.memory only guides scheduler placement and OOM score weighting; limits.memory sets the hard cgroup kill ceiling.',
        },
        {
          id: 'd',
          label: 'Container RSS hit its `limits.memory: 512Mi` cgroup ceiling, triggering SIGKILL (128+9=137).',
          explanation:
            'Kubernetes maps limits.memory to cgroup memory.max; peaking at 740 MiB triggers immediate kernel SIGKILL regardless of spare host RAM.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['oomkilled', '137', 'cgroup', 'limits.memory', 'sigkill'],
      rootCause:
        'Container memory limit (512 MiB) was sized below measured peak RSS (740 MiB including model weights, Python/ONNX runtime arenas, and request batching buffers).',
      preventionRule:
        'Benchmark peak RSS under max batch concurrency (plus ~30% safety headroom), set `requests.memory` == realistic baseline and `limits.memory` safely above peak RSS (e.g., 1Gi), and avoid unguarded multi-worker forks inside one pod.',
    },
    {
      id: 'k8s-missing-readiness-502',
      track: 'k8s',
      severity: 'critical',
      title: 'K2: Rolling Deploy Drops 502s for 25s Because readinessProbe Is Missing',
      symptom:
        'Every `kubectl rollout` of the ML API causes NGINX Ingress to return HTTP 502 Bad Gateway for ~20 seconds, and pods sometimes restart mid-startup before finishing model loading.',
      artifactTitle: 'k8s/deployment.yaml (broken canary spec)',
      artifactCode: `containers:
  - name: fraud-scorer
    image: us-docker.pkg.dev/demo/ml/fraud-api:v1.0.1
    ports:
      - containerPort: 8000
    # Model load + ONNX session warm-up takes ~18 seconds
    livenessProbe:
      httpGet:
        path: /health
        port: 8000
      initialDelaySeconds: 5
      periodSeconds: 5
      failureThreshold: 3   # Killed at 20s before 18s+ warm-up finishes!`,
      question:
        'Which TWO Kubernetes probe mistakes explain both the 502 responses and the premature container restarts?',
      options: [
        {
          id: 'a',
          label: 'Kubernetes Services require `hostNetwork: true` when Ingress proxies traffic directly to port 8000.',
          explanation:
            'Standard ClusterIP Services route cleanly to pod containerPort 8000 over CNI networking without hostNetwork.',
        },
        {
          id: 'b',
          label: '`initialDelaySeconds: 5` pauses CoreDNS EndpointSlice propagation for newly scheduled pods.',
          explanation:
            'Service EndpointSlice readiness depends on the Pod Ready condition driven by readinessProbe, not initialDelaySeconds on livenessProbe.',
        },
        {
          id: 'c',
          label: 'Missing `readinessProbe` leaks cold pods to Services, while tight `livenessProbe` kills warming pods.',
          explanation:
            'Without readinessProbe, kubelet sends traffic immediately before port 8000 binds (502s); without startupProbe, livenessProbe kills the pod at ~20s.',
        },
        {
          id: 'd',
          label: 'Container images from Artifact Registry require TCP socket probes rather than `httpGet` health checks.',
          explanation:
            'Registry source has zero impact on probe protocols; `httpGet` probes on `/ready` and `/healthz` are standard.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['readinessprobe', 'startupprobe', 'livenessprobe', '502', 'warm-up'],
      rootCause:
        'Absent `readinessProbe` exposed unready pods to Service load balancing, and missing `startupProbe` caused `livenessProbe` to assassinate slow-loading ML containers.',
      preventionRule:
        'Add a `startupProbe` covering worst-case cold load (`failureThreshold * periodSeconds > warm-up`), a `readinessProbe` checking model-loaded state (`/ready`), and a lightweight `livenessProbe` (`/live`) that only restarts deadlocks.',
    },
    {
      id: 'gcp-vertex-idle-l4-burn',
      track: 'gcp',
      severity: 'critical',
      title: 'C8: Idle 24/7 Vertex AI L4 Endpoint Drains $300 Trial Credits Over the Weekend',
      symptom:
        'Billing alert emails fire Monday morning: $312 spent in 15 days even though the fraud scoring endpoint handled only 42 test requests during a Friday demo.',
      artifactTitle: 'deploy_vertex_endpoint.py',
      artifactCode: `endpoint = aiplatform.Endpoint.create(display_name="fraud-demo-l4")
model.deploy(
    endpoint=endpoint,
    machine_type="g2-standard-4",
    accelerator_type="NVIDIA_L4",
    accelerator_count=1,
    min_replica_count=1,   # Stays provisioned 24/7!
    max_replica_count=2,
)`,
      question:
        'Why did Vertex AI charge over $300 in 15 days for just 42 test requests?',
      options: [
        {
          id: 'a',
          label: 'Custom JSON Vertex Endpoints charge $7.40 per prediction payload regardless of replica uptime.',
          explanation:
            'Dedicated Vertex AI Online Endpoints bill hourly for provisioned VM and GPU uptime, not a multi-dollar per-request fee.',
        },
        {
          id: 'b',
          label: '`min_replica_count=1` kept g2-standard-4 + L4 GPU provisioned 24/7 (~$0.85/hr = ~$300 in 15 days).',
          explanation:
            'Dedicated GPU endpoints bill continuously for uptime hours even at zero QPS; `min_replica_count=1` burns ~$612/mo while idle.',
        },
        {
          id: 'c',
          label: 'NVIDIA L4 GPUs include an Always Free quota only in `us-central1`, so deploying elsewhere billed.',
          explanation:
            'Dedicated GPUs are excluded from GCP Always Free tier across every region worldwide.',
        },
        {
          id: 'd',
          label: 'Setting `max_replica_count=2` pre-allocates and charges two standby L4 GPUs throughout the deployment.',
          explanation:
            'The idle baseline replica floor is controlled by `min_replica_count=1`; `max_replica_count` only caps burst autoscaling.',
        },
      ],
      correctOptionId: 'b',
      diagnosticKeywords: ['min_replica_count', 'idle', 'hourly', 'gpu', 'endpoint'],
      rootCause:
        'Always-on GPU Online Endpoint (`min_replica_count=1`) incurred continuous 24/7 VM + NVIDIA L4 hourly billing despite near-zero request volume.',
      preventionRule:
        'Run `endpoint.undeploy_all()` immediately after demos, use `Vertex Batch Prediction` for offline jobs, use Cloud Run (CPU or scale-to-zero GPU) for bursty demos, and configure Cloud Billing Budgets at 25%/50%/80%.',
    },
    {
      id: 'git-revert-merge-commit',
      track: 'git',
      severity: 'important',
      title: 'G5: Reverting a Bad Canary Merge Commit Fails and Teammate Suggests Force-Reset',
      symptom:
        'PR #14 (`feat/canary-v2`) merged `--no-ff` onto protected `main`, breaking `/predict` readiness in staging. Running `git revert a9f31c2` aborts with an error, and a teammate offers to run `git reset --hard HEAD~1 && git push --force`.',
      artifactTitle: 'terminal incident trace',
      artifactCode: `$ git revert a9f31c2
error: commit a9f31c2 is a merge but no -m option was given.
fatal: revert failed

# Teammate proposal (DANGEROUS):
$ git reset --hard HEAD~1 && git push --force origin main`,
      question:
        'What is the safe, audit-compliant recovery command on shared `main`?',
      options: [
        {
          id: 'a',
          label: 'Run `git revert -m 1 a9f31c2` (mainline parent 1) via a recovery PR instead of force-pushing.',
          explanation:
            'Selecting `-m 1` preserves mainline `main` before PR #14 merged and creates a clean forward undo commit without breaking protected history.',
        },
        {
          id: 'b',
          label: 'Run `git reset --hard HEAD~1 && git push --force origin main` so bad commits vanish from log.',
          explanation:
            'Force-resetting shared `main` diverges teammate checkouts, violates branch protection, and erases incident audit history.',
        },
        {
          id: 'c',
          label: 'Run `git revert -m 2 a9f31c2` so Git reverses parent 2 back to the earlier `main` tip.',
          explanation:
            'Parent 2 is the merged feature branch tip; `-m 2` keeps the broken feature and reverts prior commits on `main`!',
        },
        {
          id: 'd',
          label: 'Delete `origin/main` temporarily and force-push a local branch built from the pre-merge release tag.',
          explanation:
            'Deleting `main` breaks open PRs, fails branch protection, and destroys shared commit lineage.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['revert', '-m 1', 'merge', 'parent', 'mainline'],
      rootCause:
        'Merge commits have two parents (`main` as parent 1, feature branch as parent 2), so `git revert` requires `-m 1` to identify mainline history; force-resetting shared `main` violates team Git safety.',
      preventionRule:
        'Always roll back merged PRs with `git revert -m 1 <merge-sha>`, keep `main` protected against force pushes, and remember to revert the revert commit before re-landing the fixed feature branch later.',
    },
    {
      id: 'k8s-networkpolicy-dns-drop',
      track: 'k8s',
      severity: 'critical',
      title: 'K3: Egress NetworkPolicy Breaks Every Service With DNS Lookup Failures',
      symptom:
        'Right after applying a zero-trust egress `NetworkPolicy` allowing Postgres (5432) and HTTPS (443), pods begin throwing `socket.gaierror: [Errno -3] Temporary failure in name resolution`.',
      artifactTitle: 'k8s/netpol-egress.yaml + pod_error.log',
      artifactCode: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: fraud-api-egress
  namespace: ml-prod
spec:
  podSelector:
    matchLabels:
      app: fraud-api
  policyTypes:
    - Egress
  egress:
    - to:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: db-prod
      ports:
        - protocol: TCP
          port: 5432
    - ports:
        - protocol: TCP
          port: 443
# Pod traceback:
# httpx.ConnectError: [Errno -3] Temporary failure in name resolution
# psycopg.OperationalError: could not translate host name "pg-rw.db-prod.svc.cluster.local"`,
      question:
        'Why did adding `fraud-api-egress` cause both external HTTPS and internal Postgres DNS lookups to fail?',
      options: [
        {
          id: 'a',
          label: 'CoreDNS runs on TLS port 853 inside `ml-prod` rather than port 443, so HTTPS egress rules block it.',
          explanation:
            'In-cluster CoreDNS (`kube-dns`) serves standard DNS over UDP and TCP port 53 inside `kube-system`, not port 853.',
        },
        {
          id: 'b',
          label: 'Setting `namespaceSelector` without `podSelector` enables Ingress isolation and rejects DNS replies.',
          explanation:
            'A `namespaceSelector` alone safely targets all pods in that namespace, and Kubernetes NetworkPolicy is stateful for established reply traffic.',
        },
        {
          id: 'c',
          label: 'CNI plugins disable `/etc/resolv.conf` cluster search domains whenever `policyTypes: [Egress]` is set.',
          explanation:
            'Kubelet still injects `/etc/resolv.conf` normally; packets sent to the CoreDNS ClusterIP on port 53 were simply dropped by the CNI firewall.',
        },
        {
          id: 'd',
          label: 'Enabling Egress denies unlisted traffic, blocking UDP/TCP port 53 lookups to `kube-dns`.',
          explanation:
            'Once any `Egress` policy attaches to a pod, all non-listed outbound ports fail -- including UDP/TCP 53 to CoreDNS in `kube-system`.',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['networkpolicy', 'egress', 'dns', '53', 'kube-dns'],
      rootCause:
        'Applying an `Egress` NetworkPolicy triggered default-deny for unlisted outbound traffic, dropping UDP/TCP port 53 DNS packets to CoreDNS (`kube-dns`) in `kube-system`.',
      preventionRule:
        'Whenever adding `policyTypes: [Egress]`, include an explicit egress allow rule for `namespaceSelector: kubernetes.io/metadata.name=kube-system` + `podSelector: k8s-app=kube-dns` on both `UDP` and `TCP` port `53`.',
    },
    {
      id: 'k8s-rolling-502-prestop',
      track: 'k8s',
      severity: 'critical',
      title: 'K4: Rolling Update Drops 502s Even With Passing readinessProbe Due to EndpointSlice Drain Race',
      symptom:
        'Pods pass `startupProbe` and `readinessProbe`, yet every rolling deploy triggers ~1.5 seconds of `502 Bad Gateway` errors (`upstream prematurely closed connection`) from NGINX Ingress.',
      artifactTitle: 'k8s/deployment.yaml + ingress_err.log',
      artifactCode: `containers:
  - name: scorer-api
    image: us-docker.pkg.dev/ml/scorer:v2.4.0
    command: ["uvicorn", "app:api", "--host", "0.0.0.0", "--port", "8080"]
    readinessProbe:
      httpGet: { path: /ready, port: 8080 }
      periodSeconds: 5
    # No lifecycle.preStop hook configured!
    terminationGracePeriodSeconds: 30

# Timeline during rolling update (t = 0.00s pod deletion starts):
# t=0.00s  kubelet sends SIGTERM to PID 1 (uvicorn) AND triggers EndpointSlice removal
# t=0.04s  uvicorn closes listening socket :8080 and exits cleanly (code 0)
# t=0.40s  INGRESS -> 10.24.3.18:8080 (still in stale nginx/kube-proxy table!) -> RST -> HTTP 502
# t=1.35s  EndpointSlice controller finishes propagating removal across all node proxies`,
      question:
        'Why do requests still hit a terminating pod for ~1.3s after `SIGTERM` closes Uvicorn?',
      options: [
        {
          id: 'a',
          label: 'Uvicorn ignores `readinessProbe` state changes unless `--graceful-timeout` exceeds `terminationGracePeriodSeconds`.',
          explanation:
            'Wait-free socket closure at `t=0.04s` happened because Uvicorn drained immediately upon receiving `SIGTERM` before endpoints updated.',
        },
        {
          id: 'b',
          label: '`SIGTERM` kills the app in 40ms while `EndpointSlice` / proxy removal propagates asynchronously (~1.3s).',
          explanation:
            'Kubelet sends `SIGTERM` concurrently with async control-plane endpoint removal; adding a `preStop` sleep keeps the socket open during drain propagation.',
        },
        {
          id: 'c',
          label: 'Kubernetes Service `ClusterIP` buffers rejected TCP SYN packets for 5 seconds before failing over.',
          explanation:
            'Stale iptables/IPVS or Ingress upstream tables actively route new packets to the dead pod IP until EndpointSlice updates arrive, returning immediate RST/502.',
        },
        {
          id: 'd',
          label: 'Setting `terminationGracePeriodSeconds: 30` delays `EndpointSlice` deletion until 30 seconds pass.',
          explanation:
            '`terminationGracePeriodSeconds` only sets the deadline before `SIGKILL`; endpoint deletion starts immediately upon pod termination.',
        },
      ],
      correctOptionId: 'b',
      diagnosticKeywords: ['prestop', 'sigterm', 'endpointslice', 'drain', '502'],
      rootCause:
        'Pod `SIGTERM` was delivered in parallel with asynchronous `EndpointSlice` / Ingress / `kube-proxy` table updates, so Uvicorn exited in 40ms while traffic kept arriving for ~1.35s.',
      preventionRule:
        'Add `lifecycle: { preStop: { exec: { command: ["sleep", "5"] } } }` (with `terminationGracePeriodSeconds >= 30`) so the pod drains in-flight connections while proxy tables remove its IP.',
    },
    {
      id: 'mlops-ab-test-srm',
      track: 'mlops',
      severity: 'critical',
      title: 'M4: Online 50/50 Experiment Reports +4.2% Conversion Lift Alongside 54% / 46% Split',
      symptom:
        'Checkout ranking v2 shows a statistically significant `+4.2%` conversion lift (`p = 0.0003`) over baseline, yet total site orders dipped slightly after ramp-up.',
      artifactTitle: 'exp_checkout_v2_report.json',
      artifactCode: `{
  "experiment_id": "checkout_ranker_v2",
  "window_utc": "2026-11-22T00:00:00Z/2026-11-23T00:00:00Z",
  "configured_split": { "control": 0.50, "treatment": 0.50 },
  "observed_exposures": {
    "control": 54120,
    "treatment": 45880,
    "total": 100000
  },
  "observed_share": { "control": 0.5412, "treatment": 0.4588 },
  "srm_chi_square_stat": 678.976,
  "srm_p_value": 1.12e-149,
  "reported_conversion": {
    "control": 0.0812,
    "treatment": 0.0846,
    "lift_pct": "+4.19%"
  },
  "client_timeout_events": { "control": 92, "treatment": 8180 }
}`,
      question:
        'Why should you immediately block shipping `checkout_ranker_v2` despite `lift_pct: "+4.19%"`?',
      options: [
        {
          id: 'a',
          label: 'Severe Sample Ratio Mismatch (`p = 1.1e-149`) from treatment drops biases lift and invalidates results.',
          explanation:
            'Variant timeouts dropped ~8,180 slower/mobile sessions before exposure logging, creating survivorship bias where only fast high-intent buyers remained.',
        },
        {
          id: 'b',
          label: '100,000 total exposures is underpowered for a 50/50 binomial conversion experiment at 8% baseline.',
          explanation:
            'At 50k users per arm and 8% baseline conversion, the experiment easily detects ~0.4% absolute differences; selection bias, not power, broke the read.',
        },
        {
          id: 'c',
          label: 'Chi-square `p < 0.05` on observed exposures confirms the treatment bucket achieved true significance.',
          explanation:
            'An ultra-low SRM chi-square p-value proves the randomization split itself is broken, NOT that the business conversion metric improved.',
        },
        {
          id: 'd',
          label: 'Applying CUPED variance reduction after test completion removes the 54%/46% exposure imbalance safely.',
          explanation:
            'CUPED cannot correct missing non-random dropped exposures (SRM); you must fix the instrumentation/timeout bug and restart the test.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['srm', 'sample ratio', 'mismatch', 'chi-square', 'split'],
      rootCause:
        'A severe Sample Ratio Mismatch (`54.12% / 45.88%`, `p = 1.12e-149`) caused by 8,180 treatment timeouts prior to exposure tracking skewed remaining traffic toward high-intent users.',
      preventionRule:
        'Run an automated SRM chi-square goodness-of-fit gate (`p < 0.001` = auto-fail) on every experiment BEFORE computing lift, log assignment upstream of model scoring, and monitor arm-specific error/latency.',
    },
    {
      id: 'mlops-onnx-zipmap-typeerror',
      track: 'mlops',
      severity: 'important',
      title: 'M5: ONNX Runtime Inference Crashes With `TypeError` on `probs[:, 1]` Slicing',
      symptom:
        'Offline sklearn/LightGBM training metrics passed, then the FastAPI ONNX serving container crashes on the first request with `TypeError: list indices must be integers or slices, not tuple`.',
      artifactTitle: 'export_onnx.py + inference_traceback.log',
      artifactCode: `# export_onnx.py
import onnx
from onnxmltools import convert_lightgbm
from onnxmltools.convert.common.data_types import FloatTensorType

onnx_model = convert_lightgbm(
    gbm_clf,
    initial_types=[("input", FloatTensorType([None, 18]))],
) # Default options leave ZipMap operator appended to probabilities!
onnx.save_model(onnx_model, "artifacts/fraud_gbm.onnx")

# serve.py traceback during /predict:
#   labels, probs = session.run(None, {"input": x_f32})
#   fraud_scores = probs[:, 1]
# File "/app/serve.py", line 47, in predict
#   fraud_scores = probs[:, 1]
# TypeError: list indices must be integers or slices, not tuple
# type(probs) -> <class 'list'>, probs[0] -> {0: 0.914, 1: 0.086}`,
      question:
        'Why did `session.run(...)` return a Python `list[dict]` instead of a 2D NumPy probability array?',
      options: [
        {
          id: 'a',
          label: 'Passing `None` as the output names argument forces ONNX Runtime to return raw Python map objects.',
          explanation:
            '`session.run(None, ...)` simply requests all model outputs; the ZipMap node inside the exported graph itself emits `seq(map(int64, float))`.',
        },
        {
          id: 'b',
          label: 'FloatTensorType `[None, 18]` dynamic batch dims return list objects unless batch size is pinned to 1.',
          explanation:
            'Dynamic `None` batch axes work natively with contiguous NumPy `float32[N, C]` output tensors once ZipMap is disabled.',
        },
        {
          id: 'c',
          label: '`convert_lightgbm` defaulted to `zipmap=True`, emitting `list[dict]` instead of a `float32` matrix.',
          explanation:
            'Tree ONNX converters append a ZipMap node by default; pass `zipmap=False` directly to `onnxmltools.convert_lightgbm(...)` (or `options={id(model): {\'zipmap\': False}}` for `skl2onnx.convert_sklearn`) to yield a clean 2D NumPy `ndarray`.',
        },
        {
          id: 'd',
          label: 'LightGBM classifiers must be exported with `DoubleTensorType` to preserve 2D probability slicing.',
          explanation:
            'ONNX Runtime inference runs fastest on `FloatTensorType` (`float32`), and input precision has nothing to do with ZipMap output wrapping.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['zipmap', 'onnx', 'dict', 'numpy', 'probability'],
      rootCause:
        '`onnxmltools.convert_lightgbm` left `zipmap=True` enabled by default, appending a ZipMap node that converted the 2D probability tensor into `list[dict[int, float]]`.',
      preventionRule:
        'Pass `zipmap=False` directly to `onnxmltools.convert_lightgbm(...)` (or `options={id(model): {"zipmap": False}}` in `skl2onnx.convert_sklearn(...)`) at ONNX export time AND assert `isinstance(probs, np.ndarray) and probs.ndim == 2` in export smoke tests.',
    },
    {
      id: 'mlops-otel-async-context-drop',
      track: 'mlops',
      severity: 'subtle',
      title: 'M6: OpenTelemetry Inference Spans Detach Into Orphan Traces Under Thread-Pool Offloading',
      symptom:
        'Latency dashboards show `POST /score` spans ending at 42ms while `onnx_inference` spans appear as disconnected root traces with `parent_span_id: null` and distinct `trace_id`s.',
      artifactTitle: 'app.py + otel_collector_dump.json',
      artifactCode: `executor = ThreadPoolExecutor(max_workers=4)

@app.post("/score")
async def score_tx(req: ScoreRequest):
    with tracer.start_as_current_span("POST /score"):
        loop = asyncio.get_running_loop()
        # Offload CPU-bound ONNX scoring to avoid blocking asyncio event loop:
        fut = loop.run_in_executor(executor, run_onnx_inference, req.features)
        return await fut

def run_onnx_inference(features: list[float]) -> dict:
    with tracer.start_as_current_span("onnx_inference"):
        return {"score": float(model_run(features))}

# Exported spans in Collector:
# {"name": "POST /score",    "trace_id": "9f1a...01", "span_id": "aa11", "parent_id": null}
# {"name": "onnx_inference", "trace_id": "4c88...77", "span_id": "bb22", "parent_id": null}`,
      question:
        'Why did `onnx_inference` start a brand-new `trace_id` with `parent_id: null` instead of nesting under `POST /score`?',
      options: [
        {
          id: 'a',
          label: 'OpenTelemetry BatchSpanProcessor flushes thread spans under randomized trace IDs unless async.',
          explanation:
            'The span processor only buffers and exports finished spans; parent-child linkage happens at span creation time via active context.',
        },
        {
          id: 'b',
          label: 'Python `asyncio` disables `tracer.start_as_current_span` across `await` boundaries by design.',
          explanation:
            'Asyncio tasks automatically copy `contextvars` across `await`; only raw `executor.submit` / `loop.run_in_executor` worker threads lose context.',
        },
        {
          id: 'c',
          label: 'Sync helper functions called from `async def` endpoints require `start_span` instead of `start_as_current_span`.',
          explanation:
            '`start_as_current_span` works properly inside synchronous functions when the parent context is attached to that thread.',
        },
        {
          id: 'd',
          label: '`loop.run_in_executor` runs on worker threads without copying Python `contextvars` trace context.',
          explanation:
            'Because `contextvars` do not cross `ThreadPoolExecutor` boundaries automatically, wrap tasks with `contextvars.copy_context().run` (or `asyncio.to_thread`).',
        },
      ],
      correctOptionId: 'd',
      diagnosticKeywords: ['opentelemetry', 'contextvars', 'thread', 'trace', 'span'],
      rootCause:
        'Offloading `run_onnx_inference` via `loop.run_in_executor` ran it on a pool thread lacking the caller\'s `contextvars.Context`, breaking OpenTelemetry parent trace propagation.',
      preventionRule:
        'Wrap executor submissions with `ctx = contextvars.copy_context(); loop.run_in_executor(executor, ctx.run, fn, ...)` (or use `asyncio.to_thread`, which copies context automatically in Python 3.9+) and verify `parent_id` linkage in trace tests.',
    },
    {
      id: 'gcp-nat-port-exhaustion-vpc-peering',
      track: 'gcp',
      severity: 'critical',
      title: 'C10: Hub-Spoke VPC Peering Drops DB Traffic & Cloud NAT Exhausts SNAT Ports at 80 VMs',
      symptom:
        'Batch workers in `ml-app-vpc` fail connecting to `db-vpc` across `hub-vpc`, and outbound webhook calls intermittently fail with `NAT_ALLOCATION_FAILED` during a scale-out from 50 to 80 VMs.',
      artifactTitle: 'network_audit.tf + cloud_nat_telemetry.log',
      artifactCode: `# VPC Peering topology:
#   ml-app-vpc (10.10.0.0/20) <---peered---> hub-vpc (10.20.0.0/20)
#   hub-vpc    (10.20.0.0/20) <---peered---> db-vpc  (10.30.0.0/20)
# Worker in ml-app-vpc -> 10.30.0.12:5432: Connection timed out!
#
# Cloud NAT config on hub-vpc:
#   nat_ips           = 1 static external IP (64,512 usable SNAT ports)
#   min_ports_per_vm  = 1024
#   active_vms        = 80   (80 * 1024 = 81,920 ports requested!)
# Log: resource_exhaustion: NAT_ALLOCATION_FAILED on gateway hub-nat`,
      question:
        'Why do BOTH cross-VPC database packets and outbound NAT webhook connections fail under this configuration?',
      options: [
        {
          id: 'a',
          label: 'Cloud NAT automatically opens external ephemeral ports only inside `asia-southeast1` and blocks outbound TCP 443 across `us-central1` subnets.',
          explanation:
            'Cloud NAT operates in every GCP region including `us-central1`; failure happened because 80 VMs at 1,024 ports/VM demanded 81,920 ports from one 64,512-port IP.',
        },
        {
          id: 'b',
          label: 'VPC Peering is non-transitive (`ml-app` -> `db-vpc` fails) and `80 * 1024 = 81,920` exceeds 1 NAT IP `64,512` SNAT ports.',
          explanation:
            'Peering never routes across two hops (`A <-> B <-> C` leaves `A -> C` unreachable), and 1 NAT IP supports at most `floor(64512 / 1024) = 63` VMs.',
        },
        {
          id: 'c',
          label: 'Serverless VPC Access Connectors reserve 64,512 UDP ports per Cloud Run revision, starving standard Compute Engine VMs sharing `hub-vpc`.',
          explanation:
            'Serverless VPC Connectors consume subnet IP addresses rather than Cloud NAT TCP SNAT port allocations.',
        },
        {
          id: 'd',
          label: 'Cloud DNS private zones block cross-VPC TCP handshakes whenever `INGRESS_TRAFFIC_ALL` and IAM `roles/run.invoker` are enabled together.',
          explanation:
            'Cloud Run ingress/IAM controls have no effect on Compute Engine VPC peering transitivity or NAT SNAT port capacity.',
        },
      ],
      correctOptionId: 'b',
      diagnosticKeywords: ['peering', 'transitive', 'nat', 'ports', 'exhaustion', 'psc'],
      rootCause:
        'Non-transitive VPC peering blocked two-hop routing from `ml-app-vpc` to `db-vpc` via `hub-vpc`, while static `min_ports_per_vm = 1024` across 80 VMs exceeded one Cloud NAT IP\'s 64,512 SNAT ports.',
      preventionRule:
        'Connect services across VPCs directly via Private Service Connect (PSC) instead of multi-hop peering, enable Dynamic Port Allocation (or add NAT IPs), and avoid unnecessary NAT/LB gateways on `$10/mo` Cloud Run setups by using `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker`.',
    },
    {
      id: 'mlops-prometheus-cardinality-oom',
      track: 'mlops',
      severity: 'critical',
      title: 'M7: Prometheus Server Enters Exit 137 OOM Loop After Adding `user_id` & `request_id` Labels',
      symptom:
        'Twenty minutes after deploying an observability PR on the fraud scorer, the Prometheus pod memory climbs past 15.9 GiB, scrapes time out, and Kubernetes kills Prometheus with `OOMKilled (Exit 137)`.',
      artifactTitle: 'metrics.py + prom_tsdb_status.txt',
      artifactCode: `# metrics.py (newly merged PR):
SCORE_LATENCY = Histogram(
    "ml_score_latency_seconds",
    "Inference latency seconds",
    labelnames=["route", "user_id", "request_id"],  # Unbounded IDs!
    buckets=[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0],
)
# Each request calls: SCORE_LATENCY.labels(route="/predict", user_id=uid, request_id=rid).observe(dt)
# TSDB status before crash:
#   head_series: 4,820,000   (370,000 unique requests * 13 implicit _bucket/_sum/_count series = 4,810,000 + ~10k baseline!)
#   process_resident_memory_bytes: 17,072,496,640  -> OOMKilled (Exit 137)`,
      question:
        'Why did adding `user_id` and `request_id` to a Prometheus `Histogram` trigger a 16 GiB RAM OOM crash?',
      options: [
        {
          id: 'a',
          label: 'Setting `rate(...[5m])` forces Prometheus to decompress every historical WAL chunk into TSDB head memory every 15-second scrape.',
          explanation:
            'Prometheus queries evaluate on pre-indexed chunks; the memory spike came from creating millions of active TSDB head series during scrapes.',
        },
        {
          id: 'b',
          label: 'OTel Collector `tail_sampling` rewrites gauge metrics into 64-bit histogram buckets unless `baggage` headers are stripped at ingress.',
          explanation:
            'OpenTelemetry trace sampling manages spans independently and never injects labels into Python Prometheus client histograms.',
        },
        {
          id: 'c',
          label: 'Unbounded `user_id`/`request_id` histogram labels explode TSDB head series (`4.82M`), exhausting container RAM.',
          explanation:
            'Each unique label tuple creates ~13 active time series (10 buckets + `+Inf`, `_sum`, `_count`) held in the TSDB head block (~3-5 KB/series).',
        },
        {
          id: 'd',
          label: 'Exposing `/metrics` on FastAPI `async def` endpoints pins OpenMP thread arenas in memory until Linux cgroup `memory.max` terminates the pod.',
          explanation:
            'OpenMP thread arenas occur inside the inference container, whereas the OOMKilled Exit 137 occurred inside the Prometheus TSDB pod.',
        },
      ],
      correctOptionId: 'c',
      diagnosticKeywords: ['cardinality', 'label', 'prometheus', 'tsdb', 'series', 'oom'],
      rootCause:
        'High-cardinality per-request identifiers (`user_id`, `request_id`) multiplied across 13 implicit Histogram sub-series created millions of uncompacted TSDB head series, exhausting Prometheus RAM.',
      preventionRule:
        'Restrict Prometheus metric labels strictly to low-cardinality enums (`route`, `status`, `model_alias`), place `user_id`/`request_id` on OTel spans, structured JSON logs, or exemplars, and aggregate percentiles via `histogram_quantile(0.99, sum by (le, route) (rate(...[5m])))`.',
    },
    {
      id: 'mlops-pytorch-eval-mode-dropout-drift',
      track: 'mlops',
      severity: 'important',
      title: 'M8: PyTorch Serving Returns Different Fraud Scores for Identical Payloads & Leaks VRAM',
      symptom:
        'Two identical POST `/score` requests sent 100ms apart return `0.731` and `0.414`, running BatchNorm statistics shift silently under traffic, concurrent bursts spike peak VRAM 2x-4x, and GPU memory grows steadily over 2,000 requests until `CUDA out of memory`.',
      artifactTitle: 'pytorch_serve.py',
      artifactCode: `model = FraudMLP(in_features=32)  # Contains nn.BatchNorm1d + nn.Dropout(0.3)
model.load_state_dict(torch.load("artifacts/fraud_mlp.pt", weights_only=True))
model.to("cuda")
recent_scores: list[torch.Tensor] = []
# Missing model.eval()! Model remains in default training=True mode!

@app.post("/score")
def score_batch(x: list[list[float]]):
    # Missing torch.inference_mode()! Builds autograd graphs (2x-4x burst VRAM)
    # AND appending raw logits retains every autograd graph in VRAM across requests!
    tensor_x = torch.tensor(x, dtype=torch.float32, device="cuda")
    logits = model(tensor_x)
    recent_scores.append(logits)
    return {"probs": torch.sigmoid(logits).tolist()}`,
      question:
        'Why do identical payloads yield unstable scores (`0.731` vs `0.414`) while GPU VRAM climbs toward OOM?',
      options: [
        {
          id: 'a',
          label: 'Missing `model.eval()` and `torch.inference_mode()` keeps Dropout active, shifts BatchNorm, and leaks autograd VRAM.',
          explanation:
            'In default training mode, `Dropout` masks random neurons per request and `BatchNorm` mutates running stats; without `inference_mode()`, forward passes allocate 2x-4x burst activation graphs and `recent_scores.append(logits)` pins every graph in VRAM until OOM.',
        },
        {
          id: 'b',
          label: 'Using `torch.amp.autocast(dtype=torch.bfloat16)` without `GradScaler` overflows 8-bit exponents during deterministic CPU inference.',
          explanation:
            'BF16 matches FP32 8-bit exponent range (`~3.4e38`) and does not require `GradScaler`, nor was AMP used in this snippet.',
        },
        {
          id: 'c',
          label: 'Loading `.safetensors` weights into `nn.Module` triggers `DataLoader(pin_memory=True)` to duplicate tensor buffers on every POST.',
          explanation:
            'Serving single HTTP payloads invokes `model(tensor_x)` directly without `DataLoader` workers.',
        },
        {
          id: 'd',
          label: 'Running PyTorch inference on `RTX 4070` disables CUDA tensor determinism unless `FSDP(FULL_SHARD)` shards attention weights first.',
          explanation:
            'FSDP shards multi-GPU distributed training state and is unrelated to Dropout randomness or autograd graph retention during single-GPU serving.',
        },
      ],
      correctOptionId: 'a',
      diagnosticKeywords: ['eval', 'dropout', 'batchnorm', 'inference_mode', 'autograd'],
      rootCause:
        'Serving left `nn.Module` in default `training=True` mode (randomizing Dropout masks and polluting BatchNorm running statistics) and omitted `torch.inference_mode()`, spiking concurrent burst VRAM 2x-4x with forward activation graphs while `recent_scores.append(logits)` pinned every graph in VRAM until CUDA OOM.',
      preventionRule:
        'Always call `model.eval()` once after loading weights, wrap live forward passes in `with torch.inference_mode():` (preferred over `no_grad()` for skipping version-counter tracking), detach/convert cached scalars with `.item()`, and add a determinism regression test.',
    },
  ],
};
