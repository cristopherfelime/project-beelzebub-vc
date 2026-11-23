import type { ExtraContentPack } from '../types';

export const ACT_45_EXTRAS: ExtraContentPack = {
  flashcards: [
    // ======================== K8S (6 cards) ========================
    {
      id: 'fc-k8s-01',
      tag: 'k8s',
      prompt:
        'How does Kubernetes assign Guaranteed, Burstable, and BestEffort QoS classes, and why does it matter during node RAM exhaustion?',
      hint: 'Compare requests vs limits across every container in the Pod.',
      answer:
        'Guaranteed requires every container to set non-zero CPU and memory requests strictly equal to limits. Burstable applies when at least one container has a request or limit that differs (or lacks a limit). BestEffort applies when no container sets any CPU or memory requests/limits. Under node memory pressure, kubelet evicts BestEffort pods first, Burstable pods exceeding requests second, and Guaranteed pods last.',
      pitfall:
        'Leaving resources unset on an ML inference Deployment assigns BestEffort QoS, making production serving pods the very first victim when another job spikes node RAM.',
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
        'How does Kubernetes schedule NVIDIA GPUs onto inference pods, and how do GKE Autopilot, GKE Standard, and local kind/k3d differ?',
      hint: 'Whole-integer resource limits, node taints/tolerations, and managed vs local control planes.',
      answer:
        'GPU scheduling relies on the NVIDIA device plugin advertising nvidia.com/gpu, integer-only pod limits (nvidia.com/gpu: 1, no overcommit), and tolerations matching GPU node taints (such as nvidia.com/gpu=present:NoSchedule). GKE Autopilot bills per-pod vCPU/RAM/GPU requests and provisions GPU nodes dynamically; GKE Standard bills underlying node pools 24/7 unless autoscaled to 0; kind/k3d validate manifests and probes locally at $0.',
      pitfall:
        'Testing Kubernetes YAML directly against a 24/7 GKE GPU pool instead of validating probes, QoS, and HPA locally on kind/k3d first.',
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
        'How do Vertex AI Pipelines (KFP v2) step caching and Vertex AI Model Registry aliases protect reproducibility and $300 credits?',
      hint: 'DAG component caching + immutable model versions + mutable aliases.',
      answer:
        'Vertex AI Pipelines (KFP v2) tracks lineage across typed Input/Output artifacts ($0.03 orchestration fee per run) and skips re-running unchanged heavy prep components when enable_caching=True. Vertex AI Model Registry stores immutable versions while mutable aliases (champion, challenger) let endpoints switch models cleanly.',
      pitfall:
        'Disabling caching or attaching GPUs to Python preprocessing components instead of isolating GPUs strictly to the training step.',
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
          label:
            'The container RSS exceeded its own cgroup memory.max cap (`limits.memory: 512Mi`), triggering SIGKILL (128+9=137) regardless of spare host RAM.',
          explanation:
            'Correct! Kubernetes enforces `limits.memory` as a hard Linux cgroup memory ceiling per container. Even with plenty of host RAM free, peaking at 740 MiB inside a 512 MiB limit triggers immediate cgroup OOM kill.',
        },
        {
          id: 'b',
          label:
            'Exit Code 137 indicates the livenessProbe timed out waiting for HTTP 200.',
          explanation:
            'Incorrect: probe timeouts trigger SIGTERM (Exit 143) from kubelet, not OOMKilled Exit 137.',
        },
        {
          id: 'c',
          label:
            'Setting `cpu: 500m` caused Python garbage collection to double memory allocation.',
          explanation:
            'Incorrect: tight CPU limits cause CFS latency throttling, not cgroup OOMKilled Exit 137.',
        },
        {
          id: 'd',
          label:
            'requests.memory=256Mi capped container RAM at 256 MiB instead of 512 MiB.',
          explanation:
            'Incorrect: `requests.memory` guides scheduler placement; `limits.memory` is the hard cgroup kill ceiling.',
        },
      ],
      correctOptionId: 'a',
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
          label:
            'Missing `readinessProbe` routes traffic into cold pods immediately, and an aggressive `livenessProbe` without `startupProbe` kills pods while warming up.',
          explanation:
            'Correct! Without a `readinessProbe`, kubelet marks the Pod Ready the instant container PID 1 starts, routing Service traffic to an unbound port 8000 (502s). Meanwhile `livenessProbe` fires after 5s and kills the warming pod after 3 failures (~15-20s).',
        },
        {
          id: 'b',
          label:
            'Kubernetes Services require `hostNetwork: true` to reach port 8000.',
          explanation:
            'Incorrect: standard ClusterIP Services route cleanly to pod `containerPort: 8000` once endpoints are Ready.',
        },
        {
          id: 'c',
          label:
            '`initialDelaySeconds: 5` on livenessProbe automatically disables Service DNS propagation.',
          explanation:
            'Incorrect: DNS and Service EndpointSlices depend on Ready condition (`readinessProbe`), not `livenessProbe`.',
        },
        {
          id: 'd',
          label:
            'Container images from Artifact Registry require TCP probes instead of HTTP probes.',
          explanation:
            'Incorrect: `httpGet` probes on `/ready` and `/healthz` are the standard production pattern.',
        },
      ],
      correctOptionId: 'a',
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
          label:
            'Vertex AI Online Endpoints with `min_replica_count=1` keep the `g2-standard-4` + L4 GPU VM running 24/7 (~$0.85/hr = ~$612/mo), billing per uptime hour regardless of traffic.',
          explanation:
            'Correct! Dedicated GPU endpoints bill continuously for provisioned machine + accelerator hours, NOT per inference request. Leaving `min_replica_count=1` alive 24/7 drains $300 in ~14-15 days.',
        },
        {
          id: 'b',
          label:
            'Each prediction payload in JSON costs $7.50 per request on Vertex AI.',
          explanation:
            'Incorrect: custom container Vertex Endpoints charge VM + GPU hours, not $7.50/request.',
        },
        {
          id: 'c',
          label:
            'Always Free tier covers unlimited L4 GPUs only in `us-central1`, so another region billed.',
          explanation:
            'Incorrect: GPUs have zero Always Free tier in any GCP region.',
        },
        {
          id: 'd',
          label:
            'Setting `max_replica_count=2` automatically pre-allocates and bills 2 GPUs at all times.',
          explanation:
            'Incorrect: `min_replica_count=1` determines the idle baseline (1 GPU 24/7); `max_replica_count` only caps autoscaling.',
        },
      ],
      correctOptionId: 'a',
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
          label:
            'Run `git revert -m 1 a9f31c2` (selecting mainline parent 1) on a recovery branch or approved PR rather than force-pushing `git reset --hard`.',
          explanation:
            'Correct! `-m 1` selects parent 1 (the `main` branch before PR #14 merged), generating a clean forward rollback commit without rewriting shared history or breaking branch protection.',
        },
        {
          id: 'b',
          label:
            'Run `git reset --hard HEAD~1 && git push --force origin main` because it keeps git log shorter.',
          explanation:
            'Incorrect: rewriting shared `main` breaks every teammate checkout, bypasses audit trails, and fails on protected branches.',
        },
        {
          id: 'c',
          label:
            'Run `git revert -m 2 a9f31c2` so Git restores `main` back to before the merge.',
          explanation:
            'Incorrect: parent 2 is the merged feature branch tip! `-m 2` would keep the broken feature and undo prior `main` commits.',
        },
        {
          id: 'd',
          label:
            'Delete the `main` branch on `origin` and recreate it from an old local tag.',
          explanation:
            'Incorrect: destructive branch deletion destroys history, breaks open PRs, and fails branch protection.',
        },
      ],
      correctOptionId: 'a',
      rootCause:
        'Merge commits have two parents (`main` as parent 1, feature branch as parent 2), so `git revert` requires `-m 1` to identify mainline history; force-resetting shared `main` violates team Git safety.',
      preventionRule:
        'Always roll back merged PRs with `git revert -m 1 <merge-sha>`, keep `main` protected against force pushes, and remember to revert the revert commit before re-landing the fixed feature branch later.',
    },
  ],
};
