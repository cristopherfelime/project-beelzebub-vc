import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_5: ActDefinition = {
  id: 'act-5',
  number: 5,
  title: 'Serving, Kubernetes/GKE, Observability, IaC & Git Release Ops',
  subtitle:
    'Hardened multi-stage containers, Little\'s Law serving concurrency, Kubernetes/GKE probes & QoS, Prometheus cardinality & OTel tail-sampling, Terraform/OpenTofu IaC, VPC/PSC/DNS/KMS networking, and Git release rollbacks',
  accent: '#14b8a6',
  professions: ['mlops', 'k8s', 'gcp', 'git', 'systems'],
  summary:
    'Ship hardened non-root containers onto systemd hosts, Cloud Run, and Kubernetes/GKE without OOMKilled Exit 137 crashes or rollout 502s; prevent Prometheus high-cardinality OOMs with PromQL RED/USE and OTel tail-sampling; design VPC/CIDR, Private Service Connect, split-horizon DNS, mTLS, and KMS/CMEK secrets within $10/mo GDP & $300 Trial guardrails; manage Terraform/OpenTofu IaC + ArgoCD GitOps; and execute safe team Git rollbacks.',
  prerequisites: [
    'Act 0: Engineering Bedrock & Solo Craft',
    'Act 4: Production ML, Feature Stores & Experiment Lineage',
  ],
  capstoneId: 'cap-05',
  chapters: [
    {
      id: 'ch-5-1',
      actId: 'act-5',
      number: '5.1',
      title: 'Production Containers, Security Hygiene & Tight-RAM Linux Ops',
      subtitle:
        'Multi-stage uv BuildKit builds, non-root USER 10001, .dockerignore, multi-arch & Trivy CVE scanning, systemd cgroup v2 guards, and Artifact Registry / Cloud Run',
      estimatedMinutes: 25,
      professions: ['mlops', 'gcp', 'systems'],
      intuition: {
        analogy:
          'Shipping a production ML API in a single-stage root image is like moving into a spotless kitchen while still dragging the entire construction lumber yard, power saws, and house keys inside -- and leaving no circuit breaker on the stove.',
        plainEnglish:
          'Multi-stage BuildKit builds copy only the frozen runtime into a digest-pinned non-root container (`USER 10001`) so `SIGTERM` drains PID 1 cleanly, `.dockerignore` and Trivy block leaked secrets and CVEs, systemd cgroup v2 limits (`MemoryHigh`, `MemoryMax`, `OOMScoreAdjust`) isolate OOM killer blasts before databases die, and Cloud Run scale-to-zero eliminates idle compute cost.',
        keyTermIds: ['distroless', 'cgroup', 'oom-killer', 'sigterm', 'cloud-run'],
      },
      painFirst: {
        headline: '2.8 GB Root Docker Image Leaks `.env`, Fails CVE Scan & OOM-Kills Postgres on 1 GB Host',
        scenario:
          'A single-stage Python Dockerfile ships gcc, build-essential, and local `.env` secrets as `root`, pulls unpinned base tags with critical CVEs, and omits cgroup caps on a tight 1 GB host--killing Postgres first on a memory spike while bloating Artifact Registry.',
        failureCost:
          'Baked-in credential leaks, unpatched container vulnerabilities, slow Cloud Run cold starts, and storage/VM outages.',
      },
      sections: [
        {
          heading: 'Multi-Stage BuildKit Cache, Non-Root USER 10001 & Strict .dockerignore',
          paragraphs: [
            'Training tools (`build-essential`, `gcc`, `pytest`, `.git`, `.env`) never belong in a serving image. Use a two-stage Dockerfile: sync runtime dependencies with `uv sync --frozen --no-dev` using a BuildKit cache mount (`--mount=type=cache,target=/root/.cache/uv`) in the builder stage, then copy only `/app/.venv` and inference code with `--chown=10001:10001` into a digest-pinned `python:3.12-slim` runtime stage.',
            'Always run as non-root `USER 10001`, set `PYTHONDONTWRITEBYTECODE=1` and `PYTHONUNBUFFERED=1`, maintain a strict `.dockerignore` (`.env*`, `.git`, `mlruns/`, `tests/`, `__pycache__`), scan every build with `trivy image --severity HIGH,CRITICAL --exit-code 1`, and publish multi-arch manifests (`docker buildx build --platform linux/amd64,linux/arm64`) so Apple Silicon dev builds and x86_64 cloud nodes share identical tested digests.',
          ],
          bullets: [
            'Multi-stage builds + BuildKit cache mounts shrink ML API images from 2.5+ GB down to ~180-320 MB and cut CI rebuild time.',
            'Exec-form `ENTRYPOINT ["uvicorn", ...]` places the server at PID 1 so `SIGTERM` drains in-flight requests cleanly.',
          ],
          takeaway:
            'Build with BuildKit caches in stage 1, copy `--chown=10001:10001` into a non-root digest-pinned runtime stage, block secrets via `.dockerignore`, and fail CI on Trivy HIGH/CRITICAL CVEs.',
        },
        {
          heading: 'Frugal Tight-RAM Linux Ops via systemd cgroup v2',
          paragraphs: [
            'When running small sidecars or workers on tight-RAM Linux hosts (such as a 1 GB Always-Free `e2-micro` VM), a bursty Python process triggers global `kswapd` thrashing unless bounded per unit.',
            'Guard each worker unit with `[Unit]` crash-loop throttling (`StartLimitIntervalSec=120`, `StartLimitBurst=5`) and `[Service]` cgroup v2 limits: `MemoryHigh` throttles allocation early, `MemoryMax` isolates hard OOM kills to that unit, and positive `OOMScoreAdjust=+500` sacrifices expendable workers before negative-scored databases (`-300`).',
          ],
          takeaway:
            'Pair `MemoryHigh` + `MemoryMax` + `OOMScoreAdjust` so leaky workers die cleanly before stateful processes.',
        },
        {
          heading: 'Artifact Registry Cleanup & Cloud Run Scale-to-Zero',
          paragraphs: [
            'Attach an Artifact Registry retention policy keeping only the latest 5 tagged releases and purging untagged manifests after 7 days so daily CI pushes do not exceed free/low-cost storage bounds.',
            'Deploy stateless HTTP inference on Cloud Run with `min-instances=0` (scale-to-zero) so idle periods incur $0 compute; enable `min-instances >= 1` only when p99 cold-start SLOs explicitly justify 24/7 billing.',
          ],
          takeaway:
            'Combine slim scanned multi-arch images, registry retention policies, and Cloud Run `min-instances=0` for secure, near-zero idle hosting.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-5-1-container-ops',
          title: 'Hardened Multi-Stage Build -> CVE Gate -> Artifact Registry -> Runtime Flow',
          subtitle:
            'BuildKit multi-arch packaging, Trivy CVE gating, registry pruning, Cloud Run scale-to-zero, and systemd cgroup caps',
          nodes: [
            {
              id: 'docker-build',
              label: 'BuildKit Multi-Arch',
              sublabel: 'uv cache -> USER 10001',
              lane: 0,
              badge: '~240 MB',
              accent: 'blue',
              detail:
                'Builds amd64/arm64 images with .dockerignore secret exclusions, BuildKit uv cache mount, and non-root USER 10001.',
            },
            {
              id: 'artifact-reg',
              label: 'Trivy Gate & Registry',
              sublabel: 'CVE scan + keep 5 tags',
              lane: 0,
              badge: 'Scanned',
              gcpService: 'ArtifactReg',
              accent: 'purple',
              detail:
                'Blocks HIGH/CRITICAL CVEs before pushing digest-pinned manifests; cleanup policy purges stale untagged layers.',
            },
            {
              id: 'cloud-run',
              label: 'Cloud Run (min=0)',
              sublabel: 'Scale-to-zero HTTPS API',
              lane: 1,
              badge: 'Serverless',
              gcpService: 'Cloud Run',
              accent: 'green',
              detail:
                'Spins non-root container up on HTTPS traffic and scales back to zero when idle.',
            },
            {
              id: 'e2-micro',
              label: 'Frugal systemd Host',
              sublabel: '1 GB RAM cgroup v2',
              lane: 1,
              badge: 'cgroup v2',
              gcpService: 'Compute Eng',
              accent: 'orange',
              detail:
                'Tight-RAM Linux host guarded by systemd StartLimit* and cgroup v2 MemoryHigh/MemoryMax limits.',
            },
            {
              id: 'worker-unit',
              label: 'Worker Unit (+500 OOM)',
              sublabel: 'MemoryHigh=384M Max=512M',
              lane: 2,
              badge: 'Expendable',
              accent: 'yellow',
              detail:
                'Soft reclaim starts at 384M; kernel kills worker first (+500 score) if RSS hits 512M.',
            },
            {
              id: 'db-unit',
              label: 'State / DB (-300 OOM)',
              sublabel: 'Protected core service',
              lane: 2,
              badge: 'Shielded',
              accent: 'green',
              detail:
                'Negative OOMScoreAdjust shields transactional storage from accidental worker memory spikes.',
            },
          ],
          edges: [
            { from: 'docker-build', to: 'artifact-reg', label: 'Trivy pass -> Push', animated: true },
            { from: 'artifact-reg', to: 'cloud-run', label: 'Deploy min=0', animated: true },
            { from: 'artifact-reg', to: 'e2-micro', label: 'Pull digest', dashed: true },
            { from: 'e2-micro', to: 'worker-unit', label: 'cgroup v2 cap', animated: true },
            { from: 'e2-micro', to: 'db-unit', label: 'Protect DB', animated: true },
            { from: 'cloud-run', to: 'db-unit', label: 'Authorized RPC', dashed: true },
          ],
          steps: [
            {
              title: '1. Package & Scan Multi-Arch Non-Root Container',
              activeNodeIds: ['docker-build', 'artifact-reg'],
              activeEdgeIndices: [0],
              caption:
                'Multi-stage BuildKit + .dockerignore strips compilers and secrets, passes Trivy CVE checks, and pushes a pruned digest.',
            },
            {
              title: '2. Serve Serverless Requests on Cloud Run',
              activeNodeIds: ['artifact-reg', 'cloud-run'],
              activeEdgeIndices: [1],
              caption:
                'Cloud Run deploys the scanned image with `min-instances=0` so zero traffic incurs zero idle compute.',
            },
            {
              title: '3. Guard Tight-RAM Workers via systemd cgroups',
              activeNodeIds: ['artifact-reg', 'e2-micro', 'worker-unit'],
              activeEdgeIndices: [2, 3],
              caption:
                'On 1 GB hosts, `MemoryHigh` throttles early and `MemoryMax` bounds worker leaks cleanly.',
            },
            {
              title: '4. Preserve Priority Ordering Under OOM',
              activeNodeIds: ['e2-micro', 'cloud-run', 'worker-unit', 'db-unit'],
              activeEdgeIndices: [4, 5],
              caption:
                'Positive `OOMScoreAdjust=+500` ensures expendable workers absorb kills before `-300` state stores.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Single-Stage Root Dockerfile vs Hardened BuildKit Multi-Stage + .dockerignore',
          language: 'dockerfile',
          badLabel: 'Root UID 0 image (~2.4 GB), leaks .env, shell CMD breaks SIGTERM',
          badCode: `FROM python:3.12
WORKDIR /app
COPY . .                 # Copies .env, .git, tests/, and __pycache__!
RUN pip install -r requirements.txt
CMD uvicorn app.main:app --host 0.0.0.0 --port 8000`,
          goodLabel: 'BuildKit cache, non-root USER 10001, .dockerignore, exec ENTRYPOINT',
          goodCode: `# .dockerignore:
# .git
# .env*
# mlruns/
# tests/
# __pycache__/

# syntax=docker/dockerfile:1.7
FROM python:3.12-slim@sha256:6c4b0f6c090425f6d6f000000000000000000000000000000000000000000000 AS builder
COPY --from=ghcr.io/astral-sh/uv:0.6 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \\
    uv sync --frozen --no-dev --no-install-project

FROM python:3.12-slim@sha256:6c4b0f6c090425f6d6f000000000000000000000000000000000000000000000
RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin appuser
WORKDIR /app
COPY --from=builder --chown=10001:10001 /app/.venv /app/.venv
COPY --chown=10001:10001 app/ /app/app/
ENV PATH="/app/.venv/bin:\${PATH}" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8000
# CI: docker buildx build --platform linux/amd64,linux/arm64 -t org/fraud-api:v1 . && trivy image --exit-code 1 --severity HIGH,CRITICAL org/fraud-api:v1
ENTRYPOINT ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`,
          explanation:
            'Pinning the base digest, excluding `.env` via `.dockerignore`, caching `uv` with BuildKit mounts without baking cache into image layers, copying with `--chown=10001:10001`, running as `USER 10001`, and gating CI with `trivy` + `buildx` multi-arch builds hardens both security and supply-chain portability.',
        },
      ],
      internalsCallouts: [
        {
          title: 'systemd Unit Configuration for Tight-RAM Linux Stability',
          summary:
            'Combine `[Unit]` start-limit throttling with `[Service]` `MemoryHigh`, `MemoryMax`, and `OOMScoreAdjust`.',
          formula: 'OOMKill Priority Score: -1000 (immune) ... 0 (default) ... +1000 (kill first)',
          deepDive: [
            '`StartLimitIntervalSec=120` + `StartLimitBurst=5` in `[Unit]` stops infinite crash-restart CPU burn; `Restart=on-failure` + `RestartSec=5s` in `[Service]` backs off safely.',
            'Set `MemoryHigh=384M` and `MemoryMax=512M` on worker units with `OOMScoreAdjust=500`, keeping your database unit at `OOMScoreAdjust=-300`.',
          ],
        },
        {
          title: 'Why Shell-Form CMD ("CMD uvicorn ...") Breaks Graceful Shutdown',
          summary:
            'Shell-form runs `/bin/sh -c`, which receives SIGTERM as PID 1 and often fails to propagate it to Python.',
          deepDive: [
            'Cloud Run and Kubernetes wait `terminationGracePeriodSeconds` (default 10-30s) before sending `SIGKILL`. Exec-form `["uvicorn", ...]` places uvicorn directly at PID 1 so in-flight requests drain gracefully.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Artifact Registry', 'Cloud Run', 'Compute Engine (e2-micro)'],
        pattern:
          'Publish scanned multi-arch digest-pinned images to Artifact Registry, deploy stateless inference APIs to Cloud Run (`min-instances=0`), and reserve frugal `e2-micro` systemd hosts for lightweight background daemons.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: stay under the 0.5 GB Artifact Registry free tier via `keep-2` + untagged cleanup rules, keep Cloud Run `min-instances=0` with `INGRESS_TRAFFIC_ALL` + IAM invoker (avoiding a `$18+/mo` LB), and use Always-Free `e2-micro` only in eligible US regions.',
        cloudCrosswalk: {
          aws: 'Amazon ECR (lifecycle policies + Inspector CVE scan) + AWS App Runner / ECS Fargate',
          azure: 'Azure Container Registry (acr purge + Defender scan) + Azure Container Apps (KEDA scale-to-zero)',
          altDataStack: 'Docker Buildx + GHCR / Harbor + Trivy CVE Gate + systemd cgroup v2',
        },
      },
      quiz: [
        {
          id: 'q-5-1-1',
          question:
            'On a 1 GB tight-RAM host running both a Python ML worker and PostgreSQL, what systemd cgroup configuration shields Postgres without inducing swap thrashing?',
          codeSnippet: `[Unit]
StartLimitIntervalSec=120
StartLimitBurst=5
[Service]
MemoryHigh=384M
MemoryMax=512M
OOMScoreAdjust=500`,
          options: [
            {
              id: 'a',
              label: 'Lowering `MemoryHigh` to `64M` while dropping `MemoryMax` lets the kernel slowly page out unused Python objects to swap instead of killing workers.',
              explanation:
                'Incorrect: an ultra-low `MemoryHigh` without `MemoryMax` forces continuous kernel reclaim thrashing and stalls every process.',
            },
            {
              id: 'b',
              label: 'Setting `OOMScoreAdjust=-900` on the worker and `+500` on PostgreSQL prioritizes keeping inference requests alive while Postgres restarts.',
              explanation:
                'Incorrect: `-900` shields the leaky worker and directs the kernel OOM killer straight at PostgreSQL.',
            },
            {
              id: 'c',
              label: '`MemoryHigh` throttles early, `MemoryMax` caps the cgroup, and `+500` kills the worker before `-300` Postgres.',
              explanation:
                'Correct! Combined `MemoryHigh` + `MemoryMax` bounds memory leaks cleanly to the unit, and positive `OOMScoreAdjust` puts the worker ahead of Postgres in the kill queue.',
            },
            {
              id: 'd',
              label: 'Running Docker with `--privileged` disables cgroup v2 `memory.max` limits so the kernel shares RAM dynamically.',
              explanation:
                'Incorrect: `--privileged` breaks container isolation and allows host starvation without protecting Postgres.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-1-2',
          question:
            'What security and reliability bugs exist simultaneously in the single-stage Dockerfile below?',
          codeSnippet: `FROM python:3.12
WORKDIR /app
COPY . .
RUN pip install -r requirements.txt
RUN rm -f .env
CMD uvicorn app.main:app --host 0.0.0.0 --port 8000`,
          options: [
            {
              id: 'a',
              label: 'Layer 3 retains `.env` permanently even after `rm`, container runs as root, and shell `CMD` masks `SIGTERM`.',
              explanation:
                'Correct! Immutable OCI layers keep `.env` in image history unless blocked in `.dockerignore`, running without `USER` leaves UID 0, and shell-form `CMD` spawns `/bin/sh` as PID 1.',
            },
            {
              id: 'b',
              label: '`RUN rm -f .env` securely purges `.env` across all prior layers once `docker build` compresses the final manifest.',
              explanation:
                'Incorrect: OCI tar layers are immutable; deleting a file in layer 5 adds a whiteout file while layer 3 still holds the plaintext secret.',
            },
            {
              id: 'c',
              label: 'Using `FROM python:3.12` prevents `pip` from resolving pre-compiled manylinux wheels on `linux/arm64` hosts.',
              explanation:
                'Incorrect: `python:3.12` supports multi-arch wheels, though it ships ~1 GB of compilers unneeded at runtime.',
            },
            {
              id: 'd',
              label: 'Shell-form `CMD` automatically translates `SIGTERM` into `SIGINT` for graceful Uvicorn draining.',
              explanation:
                'Incorrect: `/bin/sh -c` often fails to forward `SIGTERM` to child processes, causing abrupt `SIGKILL` drops.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-1-3',
          question:
            'Why use BuildKit `--mount=type=cache,target=/root/.cache/uv` inside a multi-stage Dockerfile instead of running `uv sync` without a mount?',
          options: [
            {
              id: 'a',
              label: 'BuildKit cache mounts disable SHA256 digest verification on `uv.lock` to speed up network fetches.',
              explanation:
                'Incorrect: `uv sync --frozen` still enforces exact lockfile hashes.',
            },
            {
              id: 'b',
              label: 'Cache mounts automatically share compiled `.venv` directories between `linux/amd64` and `linux/arm64` containers.',
              explanation:
                'Incorrect: compiled native extensions remain architecture-specific.',
            },
            {
              id: 'c',
              label: 'Cache mounts bypass SHA256 lockfile verification whenever `uv sync --frozen` detects repeated dependency graphs.',
              explanation:
                'Incorrect: `uv sync --frozen` continues enforcing exact `uv.lock` hashes regardless of cache mounts.',
            },
            {
              id: 'd',
              label: 'Wheel downloads persist on the builder host across runs without bloating committed image layers.',
              explanation:
                'Correct! `--mount=type=cache` accelerates repeated builds while keeping downloaded wheel archives out of the pushed OCI image layers.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-1-4',
          question:
            'Why does Cloud Run with `min-instances=0` incur $0 idle compute while `min-instances=1` consumes continuous credits?',
          options: [
            {
              id: 'a',
              label: 'Artifact Registry only bills layer storage per container image once `min-instances` is raised above zero.',
              explanation:
                'Incorrect: Artifact Registry storage billing depends on stored gigabytes regardless of Cloud Run scaling settings.',
            },
            {
              id: 'b',
              label: '`min-instances=0` scales containers down to zero between requests, while `1` keeps an instance billed 24/7.',
              explanation:
                'Correct! Use `min-instances=0` by default and reserve `>= 1` only when cold-start latency SLOs justify continuous billing.',
            },
            {
              id: 'c',
              label: 'Setting `min-instances=1` forces Cloud Run to provision dedicated single-tenant GPU VMs automatically.',
              explanation:
                'Incorrect: `min-instances` controls warm container count on standard CPU/memory unless GPU resources are explicitly configured.',
            },
            {
              id: 'd',
              label: 'Cloud Run Always-Free request quotas apply strictly to services whose `min-instances` equals at least one.',
              explanation:
                'Incorrect: Always-Free vCPU/memory-seconds and request quotas apply under scale-to-zero.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-1-5',
          question:
            'You develop on an Apple Silicon (`arm64`) laptop and deploy to x86_64 (`amd64`) Cloud Run/GKE nodes. What CI practice prevents `exec format error` and unverified base image drift?',
          options: [
            {
              id: 'a',
              label: 'Build multi-arch manifests via `docker buildx`, pin base images by SHA256 digest, and gate pushes with `trivy`.',
              explanation:
                'Correct! Multi-arch `buildx` builds valid `amd64`/`arm64` manifests, digest pinning blocks upstream tag mutation, and `trivy` catches critical CVEs.',
            },
            {
              id: 'b',
              label: 'Push your local `arm64` image with `:latest` tag so Cloud Run invokes transparent QEMU translation at runtime.',
              explanation:
                'Incorrect: Cloud Run requires `linux/amd64` binaries; pushing `arm64`-only images crashes on startup with `exec format error`.',
            },
            {
              id: 'c',
              label: 'Install `gcc` and `build-essential` inside the final runtime stage so containers recompile Python C extensions on boot.',
              explanation:
                'Incorrect: compiling at pod startup bloats image size, violates read-only rootfs hygiene, and blows up cold-start latency.',
            },
            {
              id: 'd',
              label: 'Copy `/app/.venv` with default `root:root` ownership and allow `--allow-privileged` overrides in production YAML.',
              explanation:
                'Incorrect: running as `root` widens container breakout blast radius and fails non-root admission policies.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-10', 'fc-k8s-13'],
      relatedDrillIds: ['vm-systemd-memoryhigh-oomscore'],
      relatedExercisePath: 'exercises/python',
      relatedIncidentPaths: ['incidents/inc-01-oom-exit137', 'incidents/inc-10-docker-dns-split-listener'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'gcp',
    },
    {
      id: 'ch-5-2',
      actId: 'act-5',
      number: '5.2',
      title: 'Model Serving, Queueing & Latency — Little\'s Law, FastAPI/ONNX/vLLM & Vertex AI Endpoints',
      subtitle:
        'Sync vs async queues, micro-batching trade-offs, Little\'s Law (L = lambda * W) instability at rho >= 0.8, and GPU endpoint billing traps',
      estimatedMinutes: 30,
      professions: ['mlops', 'gcp', 'systems'],
      intuition: {
        analogy:
          'A checkout counter at 60% busy clears lines smoothly, but once shoppers arrive at 94% of cashier speed every minor sneeze turns into a 20-minute queue -- and leaving a dedicated GPU endpoint idling overnight is like paying a 24-hour valet for an empty parking lot.',
        plainEnglish:
          "Little's Law (`L = lambda * W`) and M/M/1 queueing show that latency bends sharply past 80% utilization (`rho >= 0.8`), so inference APIs offload blocking ONNX work off the event loop, enforce bounded admission control, use vLLM continuous batching for GPU throughput, and default to Cloud Run scale-to-zero or Vertex Batch Prediction to protect FinOps budgets and p99 SLOs.",
        keyTermIds: ['littles-law', 'p99-latency', 'onnx', 'triton-vllm', 'cloud-run', 'finops'],
      },
      step1AnchorVisualId: 'struct-5-2-erlang-knee-curve',
      painFirst: {
        headline: 'API Hits 90% CPU and P99 Latency Jumps 15x While Idle Vertex L4 Endpoint Burns $500+',
        scenario:
          'A synchronous FastAPI endpoint runs ONNX inference sequentially inside async workers as traffic crosses 85% capacity, spiraling response queues out of control—meanwhile a forgotten Vertex AI L4 endpoint burns $300 in two weeks.',
        failureCost:
          'Cascading upstream gateway timeouts, retry storms, and full depletion of GCP trial credits from idle 24/7 GPU instances.',
      },
      sections: [
        {
          heading: "Little's Law (L = lambda * W) & The rho >= 0.8 Latency Elbow",
          paragraphs: [
            "Little's Law holds universally for any stable queue: `L = lambda * W`, where `L` is average in-flight requests, `lambda` is arrival rate (req/s), and `W` is average latency in seconds.",
            'In M/M/1 queueing dynamics, utilization `rho = lambda / mu` drives waiting time via `1 / (1 - rho)`. Below `rho = 0.7`, latency stays flat; once `rho >= 0.8` (and catastrophically past `0.9`), small traffic jitter causes queue depth `L` and P99 wait `W` to climb hyperbolically toward infinity.',
            'Running blocking CPU-bound ONNX/PyTorch inference directly inside an async `async def` FastAPI route freezes the single asyncio event loop across every concurrent connection. Offload CPU-bound inference to bounded worker pools (`run_in_executor` / process workers) or micro-batching queues with strict admission timeouts.',
          ],
          takeaway:
            'Keep steady-state serving utilization below ~70% (`rho < 0.7`) so tail queues absorb burst traffic without spiraling.',
        },
        {
          heading: 'Sync HTTP vs Async Job Queues & Micro-Batching Trade-Offs',
          paragraphs: [
            'Use synchronous HTTP (`/predict`) only for sub-100ms low-latency scoring with bounded timeouts and circuit breakers. Long document OCR, batch scoring, or heavy LLM pipelines belong behind asynchronous queues (Pub/Sub or Redis/Kafka) returning `202 Accepted` + job ID.',
            'Dynamic micro-batching (such as Triton or vLLM continuous batching) groups incoming requests up to `max_batch_size` or `max_queue_delay_ms` (e.g., 10ms) to saturate SIMD/GPU tensor cores. Batching boosts throughput dramatically at the cost of a bounded `<= max_queue_delay_ms` floor on individual P50 latency.',
          ],
          takeaway:
            'Micro-batching trades tiny fixed wait windows (5-15ms) for 3x-10x higher throughput; async queues isolate heavy jobs from HTTP timeouts.',
        },
        {
          heading: 'Vertex AI Online Endpoints vs Vertex Batch Prediction vs Cloud Run GPU',
          paragraphs: [
            'Vertex AI Online Endpoints provision dedicated VMs (such as `g2-standard-4` + 1x NVIDIA L4 at ~$0.75-$0.95/hr = ~$540-$680/mo) 24/7 whenever `min_replica_count >= 1`. Leaving ONE endpoint running burns through a $300 GCP trial credit budget in roughly two weeks—even at zero requests!',
            'Match architecture to real SLA: use Cloud Run CPU (with ONNX) for lightweight tabular models (<$5/mo or $0 idle), Vertex AI Batch Prediction for scheduled offline scoring (ephemeral compute that terminates on completion), or Cloud Run GPU with scale-to-zero for bursty L4 inference demos.',
          ],
          takeaway:
            'Never leave a `24/7` GPU Online Endpoint deployed for hobby/dev workloads; prefer ONNX on Cloud Run (`min=0`) or Vertex Batch Prediction.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'response-curve',
          id: 'struct-5-2-erlang-knee-curve',
          title: 'Erlang-C / M/M/1 Latency Knee vs Server Utilization (rho -> 1)',
          subtitle:
            'Inspect how E[W_total] = E[S] / (1 - rho) with E[S] = 10ms stays flat below rho = 0.70 and shoots vertical past the rho >= 0.80 saturation knee.',
          presets: [
            {
              id: 'healthy-headroom-rho-60',
              label: 'Healthy Headroom (rho = 0.60)',
              xLabel: 'Server Utilization rho = lambda / mu',
              yLabel: 'E[W] ms',
              xMin: 0,
              xMax: 1,
              yMin: 0,
              yMax: 250,
              dangerStartX: 0.8,
              dangerLabel: 'Knee >= 0.80',
              focusX: 0.6,
              focusY: 25,
              focusLabel: 'rho=0.60 (25ms)',
              status: 'nominal',
              statusLabel: '2.5x E[S] | Flat Queue',
              caption:
                'At E[S] = 10ms and utilization rho = 0.60, M/M/1 total latency is 10 / (1 - 0.60) = 25ms (15ms queue wait). Triggering HPA scale-up at 60-70% utilization leaves headroom to absorb traffic bursts before reaching the rho >= 0.80 cliff.',
              points: [
                { x: 0.1, y: 11.1 },
                { x: 0.25, y: 13.3 },
                { x: 0.4, y: 16.7 },
                { x: 0.5, y: 20.0 },
                { x: 0.6, y: 25.0 },
                { x: 0.7, y: 33.3 },
                { x: 0.8, y: 50.0 },
                { x: 0.85, y: 66.7 },
                { x: 0.9, y: 100.0 },
                { x: 0.94, y: 166.7 },
                { x: 0.96, y: 250.0 },
              ],
            },
            {
              id: 'saturation-knee-rho-94',
              label: 'Saturation Knee Breach (rho = 0.94)',
              xLabel: 'Server Utilization rho = lambda / mu',
              yLabel: 'E[W] ms',
              xMin: 0,
              xMax: 1,
              yMin: 0,
              yMax: 250,
              dangerStartX: 0.8,
              dangerLabel: 'Knee >= 0.80',
              focusX: 0.94,
              focusY: 166.7,
              focusLabel: '0.94 (167ms)',
              status: 'critical',
              statusLabel: '16.7x E[S] | Queue Cliff',
              caption:
                'Crossing past rho = 0.80 pushes the curve vertical: at rho = 0.94, total latency leaps to 10 / (1 - 0.94) = 166.7ms (15.7x wait overhead) while queue depth L = lambda * W explodes into upstream timeouts and retry storms unless bounded admission sheds overflow with HTTP 503.',
              points: [
                { x: 0.1, y: 11.1 },
                { x: 0.25, y: 13.3 },
                { x: 0.4, y: 16.7 },
                { x: 0.5, y: 20.0 },
                { x: 0.6, y: 25.0 },
                { x: 0.7, y: 33.3 },
                { x: 0.8, y: 50.0 },
                { x: 0.85, y: 66.7 },
                { x: 0.9, y: 100.0 },
                { x: 0.94, y: 166.7 },
                { x: 0.96, y: 250.0 },
              ],
            },
          ],
        },
        {
          kind: 'formula-explorer',
          id: 'vis-5-2-littles-law',
          formulaId: 'littles-law-queue',
          title: "Interactive Little's Law & Saturation Elbow (rho >= 0.8)",
          subtitle:
            'Adjust arrival rate lambda, service capacity mu, and micro-batch size to inspect the latency cliff',
        },
        {
          kind: 'animated-flow',
          id: 'vis-5-2-serving-routing',
          title: 'Serving Pattern Decision Flow: Cloud Run ONNX vs Async Queue vs Vertex Batch',
          subtitle:
            'Route workloads cleanly by latency SLA and hardware profile while guarding against $500+/mo idle L4 endpoints',
          nodes: [
            {
              id: 'client-req',
              label: 'Incoming Inference Load',
              sublabel: 'Real-time API vs Nightly Batch',
              lane: 0,
              badge: 'Traffic',
              accent: 'blue',
              detail:
                'Splits workload by SLA: <50ms tabular scoring, bursty GPU prompts, or bulk offline tables.',
            },
            {
              id: 'admission-ctrl',
              label: 'Queue & Admission Gate',
              sublabel: 'Bound L when rho -> 0.85',
              lane: 0,
              badge: 'Backpressure',
              accent: 'yellow',
              detail:
                'Rejects overflow with HTTP 429/503 when queue depth L breaches SLA instead of timing out all clients.',
            },
            {
              id: 'cloudrun-onnx',
              label: 'Cloud Run + ONNX CPU',
              sublabel: 'Scale-to-zero, ~3-15ms/req',
              lane: 1,
              badge: 'Low Cost',
              gcpService: 'Cloud Run',
              accent: 'green',
              detail:
                'Runs quantized LightGBM/XGBoost ONNX graphs on CPU with scale-to-zero and zero idle GPU burn.',
            },
            {
              id: 'vertex-batch',
              label: 'Vertex Batch Prediction',
              sublabel: 'Ephemeral VMs -> $0 idle',
              lane: 1,
              badge: 'Ephemeral',
              gcpService: 'VertexBatch',
              accent: 'purple',
              detail:
                'Spins up workers strictly for the duration of GCS/BigQuery batch scoring, then tears down.',
            },
            {
              id: 'vertex-online',
              label: 'Vertex Online L4 Endpoint',
              sublabel: '~$540-$680/mo if 24/7!',
              lane: 2,
              badge: 'High Burn',
              gcpService: 'Vertex AI',
              accent: 'red',
              detail:
                'Dedicated 24/7 L4 GPU endpoint; strictly undeploy after demos or use Cloud Run GPU scale-to-zero.',
            },
            {
              id: 'teardown-hook',
              label: 'Auto-Undeploy Guard',
              sublabel: 'Teardown after demo/CI',
              lane: 2,
              badge: 'Budget Safe',
              accent: 'green',
              detail:
                'Scripted `endpoint.undeploy_all()` + billing alert prevents silent weekend credit exhaustion.',
            },
          ],
          edges: [
            { from: 'client-req', to: 'admission-ctrl', label: 'Rate lambda', animated: true },
            { from: 'admission-ctrl', to: 'cloudrun-onnx', label: 'Tabular <50ms', animated: true },
            { from: 'admission-ctrl', to: 'vertex-batch', label: 'Bulk async', animated: true },
            { from: 'admission-ctrl', to: 'vertex-online', label: 'Dedicated GPU', dashed: true },
            { from: 'vertex-online', to: 'teardown-hook', label: 'Undeploy idle', animated: true },
            { from: 'cloudrun-onnx', to: 'teardown-hook', label: 'Scale -> 0', dashed: true },
          ],
          steps: [
            {
              title: '1. Enforce Admission Control Before rho >= 0.8',
              activeNodeIds: ['client-req', 'admission-ctrl'],
              activeEdgeIndices: [0],
              caption:
                'Monitor queue depth L = lambda * W and shed excess burst load fast instead of letting P99 latency blow up.',
            },
            {
              title: '2. Serve Tabular ONNX on Scale-to-Zero CPU',
              activeNodeIds: ['admission-ctrl', 'cloudrun-onnx'],
              activeEdgeIndices: [1],
              caption:
                'ONNX Runtime executes tree/linear inference in single-digit milliseconds on CPU without needing GPUs.',
            },
            {
              title: '3. Offload Bulk Scoring to Vertex Batch Prediction',
              activeNodeIds: ['admission-ctrl', 'vertex-batch'],
              activeEdgeIndices: [2],
              caption:
                'Batch Prediction provisions transient VMs for offline scoring and shuts them down automatically on completion.',
            },
            {
              title: '4. Guard Dedicated GPU Endpoints with Undeploy Automation',
              activeNodeIds: ['admission-ctrl', 'vertex-online', 'teardown-hook', 'cloudrun-onnx'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'A single idle 24/7 L4 VM costs ~$540-$680/mo; always undeploy endpoints immediately after demos.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Blocking Event Loop + Unbounded Queue vs Bounded Offload + Admission Cap',
          language: 'python',
          badLabel: 'Blocks asyncio event loop and accepts unbounded queue depth until timeout',
          badCode: `@app.post("/predict")
async def predict(req: PredictRequest):
    # BUG 1: Synchronous CPU-heavy ONNX call blocks the entire async event loop!
    # BUG 2: Zero concurrency cap lets Little's Law queue L spiral when traffic spikes!
    scores = session.run(None, {"features": to_array(req)})[1]
    return {"prob": float(scores[0, 1])}`,
          goodLabel: 'Offload CPU inference with single-thread ORT + bounded semaphore + 503 shedding',
          goodCode: `import asyncio
import onnxruntime as ort
from fastapi import FastAPI, HTTPException

app = FastAPI()
INFLIGHT_SEM = asyncio.Semaphore(16)  # Cap max in-flight queue depth L

# Pin intra/inter threads to 1 so 16 concurrent threadpool workers do NOT oversubscribe OpenMP!
sess_opts = ort.SessionOptions()
sess_opts.intra_op_num_threads = 1
sess_opts.inter_op_num_threads = 1
SESSION = ort.InferenceSession("model.onnx", sess_options=sess_opts, providers=["CPUExecutionProvider"])

@app.post("/predict")
async def predict(req: PredictRequest):
    try:
        await asyncio.wait_for(INFLIGHT_SEM.acquire(), timeout=0.05)
    except TimeoutError:
        raise HTTPException(status_code=503, detail="Queue saturated; retry with backoff")
    try:
        # Run CPU-bound ONNX outside the asyncio event loop thread
        prob = await asyncio.to_thread(run_onnx_predict, SESSION, req)
        return {"prob": prob}
    finally:
        INFLIGHT_SEM.release()`,
          explanation:
            'Moving synchronous CPU inference off the event loop preserves responsiveness for `/live` and `/ready` probes, setting `intra_op_num_threads = 1` prevents 16 concurrent `asyncio.to_thread` calls from spawning dozens of competing OpenMP threads, and the 50ms semaphore timeout enforces Little\'s Law bounds.',
        },
      ],
      internalsCallouts: [
        {
          title: "Why Latency Multiplies Above rho = 0.8 in Queueing Theory",
          summary:
            'Queue wait factor 1 / (1 - rho) rises slowly from rho=0.2 to 0.7, then shoots vertical past 0.85.',
          formula: 'E[W_total] = E[S] * (1 + rho / (1 - rho))  (M/M/1)  |  L = lambda * E[W_total]',
          deepDive: [
            'At `rho = 0.50`, queue wait adds 1x service time. At `rho = 0.90`, wait jumps to 9x service time; at `rho = 0.95`, 19x.',
            'Provision horizontal autoscaling (HPA / Cloud Run concurrency) to trigger around 60-70% utilization so scale-up completes BEFORE hitting the 85% cliff.',
          ],
        },
        {
          title: 'Continuous Batching in vLLM vs Static Micro-Batching',
          summary:
            'Autoregressive LLM generation finishes sequences at different lengths; static batching wastes GPU cycles waiting for the longest prompt.',
          deepDive: [
            'vLLM iteration-level (continuous) scheduling injects new requests at every decode token step and manages PagedAttention KV blocks dynamically, keeping GPU utilization high without stalling short replies.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Endpoints', 'Vertex AI Batch Prediction', 'Cloud Run GPU'],
        pattern:
          'Serve lightweight ONNX models on Cloud Run CPU (`min-instances=0`), schedule bulk jobs on Vertex Batch Prediction, and reserve Vertex Online Endpoints or Cloud Run GPU exclusively for genuine real-time deep-learning SLAs.',
        creditGuardrail:
          'CRITICAL $10/mo GDP & $300 TRIAL WARNING: One idle `24/7` `g2-standard-4` + NVIDIA L4 Vertex AI Endpoint (`min_replica_count=1`) costs ~$0.75-$0.95/hr (~$540-$680/mo), nuking `$10/mo` in ~12 hours and `$300` in ~14 days! Serve ONNX on Cloud Run CPU (`us-central1`, `min-instances=0`, `INGRESS_TRAFFIC_ALL` + IAM invoker, $0 idle), use Vertex Batch Prediction for offline jobs, run optional Tier-2B `colab-labs/colab-03-vllm-kvcache-bench/lab.ipynb` (`200 CUs/mo` included in Google AI Pro, `$0` extra GCP spend with `runtime.unassign()`) for L4 vLLM / KV-cache benchmarking, and always run `endpoint.undeploy_all()`.',
        cloudCrosswalk: {
          aws: 'SageMaker Serverless Inference / Async Inference / Batch Transform',
          azure: 'Azure ML Managed Online Endpoints / Batch Endpoints + Container Apps GPU',
          altDataStack: 'FastAPI + single-thread ONNX Runtime / Triton Inference Server / vLLM + Envoy rate limiting',
        },
      },
      quiz: [
        {
          id: 'q-5-2-1',
          question:
            'A FastAPI scorer uses `asyncio.Semaphore(16)` + `asyncio.to_thread` on a 4-vCPU container, yet P99 latency degrades 6x under 16 concurrent requests with high kernel context-switch overhead. What is missing?',
          codeSnippet: `SESSION = ort.InferenceSession("model.onnx", providers=["CPUExecutionProvider"])
INFLIGHT_SEM = asyncio.Semaphore(16)

@app.post("/predict")
async def predict(req: PredictRequest):
    async with INFLIGHT_SEM:
        return {"prob": await asyncio.to_thread(run_onnx_predict, SESSION, req)}`,
          options: [
            {
              id: 'a',
              label: '`asyncio.to_thread` enforces Python GIL serialization across `InferenceSession.run()`, blocking all 16 threads sequentially.',
              explanation:
                'Incorrect: ONNX Runtime C++ kernels release the GIL; the stall comes from unpinned per-session thread pools competing across 4 vCPUs.',
            },
            {
              id: 'b',
              label: '`ort.SessionOptions()` needs `intra_op_num_threads = 1` so 16 workers do not oversubscribe OpenMP threads.',
              explanation:
                'Correct! By default ONNX Runtime spawns up to N_CPU threads per call (`16 * 4 = 64` threads on 4 cores), causing severe context-switching thrash unless pinned to 1.',
            },
            {
              id: 'c',
              label: '`Semaphore(16)` holds the asyncio event loop lock until `run_onnx_predict` finishes, starving `/ready` probes.',
              explanation:
                'Incorrect: `await asyncio.to_thread` yields control back to the event loop while the worker thread executes.',
            },
            {
              id: 'd',
              label: 'Adding `max_queue_delay_ms=10` inside `CPUExecutionProvider` enables dynamic GPU tensor batching automatically.',
              explanation:
                'Incorrect: CPUExecutionProvider executes standard CPU kernels without Triton/GPU dynamic batching.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-2-2',
          question:
            'By Little\'s Law (`L = lambda * W`), an API receives `120 req/s` and mean latency climbs from `25ms` (`0.025s`) to `250ms` (`0.25s`) near saturation. What happens to average in-flight requests `L`?',
          options: [
            {
              id: 'a',
              label: 'In-flight requests fall from 30 to 3 because fewer requests complete each second under higher queue contention.',
              explanation:
                'Incorrect: slower response time (`W` rising) increases the number of concurrent in-flight requests `L` in the system.',
            },
            {
              id: 'b',
              label: 'Arrival rate `lambda` automatically drops to 12 req/s inside FastAPI as soon as `L` exceeds 10.',
              explanation:
                'Incorrect: upstream callers continue sending requests (and often retry) unless rejected via explicit admission control.',
            },
            {
              id: 'c',
              label: 'Little\'s Law applies strictly to bounded offline batch queues and breaks down for stateless HTTP servers.',
              explanation:
                'Incorrect: Little\'s Law (`L = lambda * W`) holds universally for any stable queueing system.',
            },
            {
              id: 'd',
              label: 'Average in-flight requests climb 10x from 3 to 30, multiplying memory and socket pressure.',
              explanation:
                'Correct! `120 * 0.025 = 3` concurrent requests vs `120 * 0.25 = 30`, compounding worker memory and file-descriptor demand.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-2-3',
          question:
            'In M/M/1 queueing theory (`E[W] = E[S] / (1 - rho)`), why should autoscalers trigger around `60-70%` utilization rather than `90%`?',
          options: [
            {
              id: 'a',
              label: 'ONNX Runtime switches from float32 to slower float64 kernels automatically once CPU exceeds 85%.',
              explanation:
                'Incorrect: compute precision never changes based on CPU load.',
            },
            {
              id: 'b',
              label: 'Horizontal pod autoscalers only sample metrics once every 30 minutes when utilization is under 90%.',
              explanation:
                'Incorrect: Kubernetes HPA polls Metrics Server every ~15 seconds by default.',
            },
            {
              id: 'c',
              label: 'Queue wait `1 / (1 - rho)` shoots up hyperbolically past `rho = 0.8`, exhausting SLOs before pods boot.',
              explanation:
                'Correct! At `rho = 0.90`, wait already multiplies 9x; triggering scale-out at ~65% absorbs traffic spikes while new replicas warm up.',
            },
            {
              id: 'd',
              label: 'Dynamic micro-batching disables request timeouts whenever utilization crosses `rho = 0.80`.',
              explanation:
                'Incorrect: timeouts remain active, which is why slow queues trigger cascading HTTP 504 retries.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-2-4',
          question:
            'Why does executing synchronous ONNX or PyTorch inference inside `async def predict(...)` without `to_thread` collapse server health checks?',
          codeSnippet: `@app.post("/predict")
async def predict(req: PredictRequest):
    scores = SESSION.run(None, {"features": to_array(req)})[1]
    return {"prob": float(scores[0, 1])}`,
          options: [
            {
              id: 'a',
              label: 'CPU inference blocks the single asyncio event loop thread, stalling all other sockets and `/ready` probes.',
              explanation:
                'Correct! Without `await asyncio.to_thread(...)` or a sync `def` worker pool, the event loop cannot multiplex `/live`, `/ready`, or parallel I/O until inference finishes.',
            },
            {
              id: 'b',
              label: 'ONNX Runtime forbids running `InferenceSession.run()` inside any process that imports `asyncio`.',
              explanation:
                'Incorrect: ONNX Runtime runs cleanly in FastAPI when dispatched to a worker thread or process pool.',
            },
            {
              id: 'c',
              label: 'Declaring `async def` duplicates ONNX model weights into thread-local memory on every POST call.',
              explanation:
                'Incorrect: `SESSION` is shared; the failure mode is event-loop blocking, not weight duplication.',
            },
            {
              id: 'd',
              label: 'FastAPI serializes responses with slower XML encoders unless `run_in_executor` wraps `SESSION.run`.',
              explanation:
                'Incorrect: FastAPI uses JSON serialization regardless of thread offloading.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-2-5',
          question:
            'You score 2 million records once nightly with a GPU model on a frugal budget. Which architecture eliminates idle GPU spend?',
          options: [
            {
              id: 'a',
              label: 'Keep one `g2-standard-4` + NVIDIA L4 Vertex Online Endpoint (`min_replica_count=1`) active 24/7 for sub-second triggers.',
              explanation:
                'Incorrect: a 24/7 L4 endpoint costs ~$540-$680/month for ~15 minutes of nightly work.',
            },
            {
              id: 'b',
              label: 'Deploy Cloud Composer 2 alongside `min-instances=2` on Cloud Run GPU so Airflow sleeps between epochs.',
              explanation:
                'Incorrect: Cloud Composer adds ~$265+/mo idle overhead and `min-instances=2` bills two GPUs 24/7.',
            },
            {
              id: 'c',
              label: 'Run synchronous HTTP `/predict` batches with no timeout from a CronJob into a single-pod Flask development server.',
              explanation:
                'Incorrect: synchronous HTTP batches hit gateway timeouts and lack ephemeral GPU teardown.',
            },
            {
              id: 'd',
              label: 'Run Vertex AI Batch Prediction (or Cloud Run GPU Jobs), which tears down compute on completion.',
              explanation:
                'Correct! Ephemeral batch workers bill strictly during the nightly scoring window and $0 for the other 23+ hours.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-11'],
      relatedDrillIds: ['gcp-vertex-idle-l4-burn'],
      relatedExercisePath: 'exercises/python',
      relatedIncidentPaths: ['incidents/inc-06-k8s-rolling-502'],
      relatedDsaKatas: ['SlidingWindowRateLimiter', 'WeightedRouter'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'gcp',
    },
    {
      id: 'ch-5-3',
      actId: 'act-5',
      number: '5.3',
      title: 'Kubernetes & GKE Deep Dive — Pods, QoS, OOMKilled Exit 137, Probes, HPA & GPU Scheduling',
      subtitle:
        'Control plane vs kubelet, QoS eviction rules, Linux cgroup Exit 137, CFS CPU throttling, probes, HPA math, GPU taints, and GKE Autopilot vs Standard',
      estimatedMinutes: 35,
      professions: ['k8s', 'mlops', 'gcp', 'systems'],
      intuition: {
        analogy:
          'Kubernetes scheduling is like assigning airplane seats by luggage reservation (`requests`), locking an overhead bin latch (`limits.memory`) that snaps shut with Exit 137 if overstuffed, and waiting 5 seconds at the boarding gate (`preStop`) so passengers stop walking down the jetbridge before the door closes.',
        plainEnglish:
          'The scheduler places Pods strictly by resource requests while kubelet enforces cgroup limits, QoS eviction tiers (`Guaranteed` vs `Burstable` vs `BestEffort`), and health probes (`startupProbe`, `readinessProbe`, `livenessProbe`). Pairing headroom above peak RSS against the OOM killer, a `preStop` drain sleep against rollout 502s, and request-backed HPA targets keeps ML deployments stable.',
        keyTermIds: ['k8s-qos', 'oom-killer', 'probes', 'prestop', 'hpa', 'cgroup'],
      },
      step1AnchorVisualId: 'struct-5-3-k8s-qos-oom',
      painFirst: {
        headline: 'Canary Deployment Drops 502s, Restarts Every 20s, Then Dies with OOMKilled Exit 137',
        scenario:
          'A teammate pushes a Deployment manifest missing `readinessProbe` and `startupProbe`, with `limits.memory: 512Mi` for a 740 MiB peak RSS ONNX container and `limits.cpu: 500m`. Users hit 502s during rollouts while kubelet restarts crashing pods endlessly.',
        failureCost:
          'Active customer outages during deploys, cascading CrashLoopBackOff restarts, and throttled P99 inference latency.',
      },
      sections: [
        {
          heading: 'Control Plane vs kubelet & Pod Lifecycle',
          paragraphs: [
            'The Kubernetes control plane (`kube-apiserver`, `etcd`, `kube-scheduler`, `kube-controller-manager`) acts as the declarative brain: `scheduler` binds unscheduled Pods onto nodes with sufficient `resources.requests`. On each node, `kubelet` instructs containerd to pull images, configures Linux cgroups + network namespaces, and runs probes.',
            'A Pod transitions through `Pending` (scheduling/pulling) -> `ContainerCreating` -> `Running` -> `Ready` (passing `readinessProbe` so Service `EndpointSlices` advertise its IP). Failing readiness pulls the Pod out of rotation cleanly without killing it; failing liveness kills and restarts the container.',
          ],
          takeaway:
            'The scheduler places Pods based strictly on `requests`, while `kubelet` and Linux cgroups enforce `limits` and health probes locally.',
        },
        {
          heading: 'QoS Classes, OOMKilled Exit 137 & Why CPU Limits Throttle Workers',
          paragraphs: [
            'Kubernetes assigns QoS per Pod: `Guaranteed` (`requests == limits > 0` for CPU & memory on all containers), `Burstable` (mixed or partial requests/limits), and `BestEffort` (zero requests/limits). Under node RAM scarcity, kubelet evicts `BestEffort` first, `Burstable` over request second, and `Guaranteed` last.',
            'If container RSS + page cache exceeds `limits.memory`, Linux cgroup v2 `memory.max` triggers an immediate kernel `SIGKILL` (`128 + 9 = Exit Code 137`, reported as `OOMKilled`). Meanwhile, setting a tight `limits.cpu` activates Linux CFS bandwidth quotas over 100ms cycles: a 4-thread worker capped at `500m` exhausts 50ms across 4 cores in 12.5ms and sleeps frozen for 87.5ms! In production, many SRE teams set `requests.cpu` accurately while omitting `limits.cpu` (or keeping generous burst) while always setting a realistic `limits.memory` above peak RSS.',
          ],
          takeaway:
            'Size `limits.memory` safely above measured peak RSS to avoid Exit 137, and watch tight `limits.cpu` for silent 100ms CFS latency spikes.',
        },
        {
          heading: 'Probes (`startup`/`readiness`/`liveness`), preStop Draining, HPA Math & GPU Scheduling',
          paragraphs: [
            'Heavy ML containers need all three probes: `startupProbe` protects slow weight loading; `readinessProbe` gates Service traffic until `/ready` confirms the model is warm; `livenessProbe` restarts only true runtime deadlocks.',
            'Crucially, **probes alone do NOT prevent 502s during rolling deploys**! When Kubernetes terminates a Pod, `kubelet` sends `SIGTERM` concurrently while the control plane asynchronously removes the Pod IP from `EndpointSlices` and reprograms `kube-proxy` / Ingress rules across nodes. Adding `lifecycle.preStop: { exec: { command: ["sh", "-c", "sleep 5"] } }` alongside `terminationGracePeriodSeconds: 30` gives load balancers time to finish draining before Uvicorn closes its listening socket.',
            'HorizontalPodAutoscaler (HPA) calculates `desiredReplicas = ceil(currentReplicas * (currentMetric / targetMetric))` using `resources.requests` as the 100% baseline. For GPU inference pods, the NVIDIA device plugin exposes `nvidia.com/gpu: 1` as a non-compressible integer limit alongside node `tolerations` matching GPU pool `taints`.',
          ],
          takeaway:
            'Pair `startupProbe` + `readinessProbe` + `lifecycle.preStop` sleep on ML pods, define `resources.requests` for HPA, and match GPU `tolerations`.',
        },
        {
          heading: 'GKE Autopilot vs GKE Standard vs Local kind/k3d',
          paragraphs: [
            'Local `kind` or `k3d` clusters validate every Deployment, HPA, probe, selector, and QoS YAML manifest at $0 on your workstation before touching cloud billing.',
            'On GCP, GKE Autopilot manages nodes automatically and bills per Pod `requests` (and GPU requests), removing node patching overhead -- while GKE Standard bills underlying VM node pools whether pods fill them or sit idle (unless Cluster Autoscaler scales pools to 0). Delete temporary GKE test clusters promptly.',
          ],
          takeaway:
            'Validate manifests on local `kind`/`k3d` first; choose GKE Autopilot for per-pod serverless node management or Standard scaled to zero for custom node pools.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'memory-budget',
          id: 'struct-5-3-k8s-qos-oom',
          title: 'Kubernetes Pod Memory Request / Limit: Guaranteed QoS vs Exit 137 OOMKilled',
          subtitle:
            'Compare a Guaranteed QoS ONNX pod (`requests == limits == 1024Mi`) against a tight Burstable 512Mi ceiling breached by a 128Mi burst spike.',
          presets: [
            {
              id: 'guaranteed-qos-onnx-headroom',
              label: 'Guaranteed QoS with Safe ONNX Headroom',
              totalCapacity: 1024,
              unit: 'MiB',
              softThreshold: 768,
              hardThreshold: 1024,
              softLabel: '75% Target',
              hardLabel: 'Req=Lim',
              status: 'nominal',
              statusLabel: 'Guaranteed QoS (Safe)',
              caption:
                'Setting requests.memory == limits.memory == 1024 MiB (with equal CPU request/limit) assigns Guaranteed QoS (evicted last under node pressure). Steady ONNX serving uses 720 MiB (70.3%), preserving 304 MiB headroom for burst tensors and OS page cache.',
              segments: [
                {
                  id: 'python-uvicorn',
                  label: 'Python + Uvicorn Base',
                  value: 180,
                  accent: 'blue',
                  detail:
                    'Python interpreter, FastAPI ASGI runtime, and single-threaded worker buffers accounted inside cgroup memory.current.',
                },
                {
                  id: 'onnx-weights',
                  label: 'ONNX Runtime + Weights',
                  value: 340,
                  accent: 'green',
                  detail:
                    'Pre-loaded ONNX inference graph and operator arenas warmed before startupProbe and readinessProbe pass.',
                },
                {
                  id: 'req-buffers-cache',
                  label: 'Request Arena + Cache',
                  value: 200,
                  accent: 'purple',
                  detail:
                    'Concurrent tensor batches plus reclaimable OS page cache stay below the 768 MiB target and well clear of the 1024 MiB Guaranteed ceiling.',
                },
              ],
            },
            {
              id: 'spike-128mi-exit-137',
              label: '128Mi Spike Breaching Limit (Exit 137)',
              totalCapacity: 512,
              unit: 'MiB',
              softThreshold: 256,
              hardThreshold: 512,
              softLabel: 'Req 256Mi',
              hardLabel: 'Lim 512Mi',
              status: 'critical',
              statusLabel: 'OOMKilled (Exit 137)',
              caption:
                'A Burstable pod (`requests: 256Mi`, `limits: 512Mi`) idling at 460 MiB RSS receives a 128 MiB concurrent inference spike (total 588 MiB > 512 MiB memory.max), triggering an instant Linux kernel SIGKILL (`128 + 9 = Exit 137 OOMKilled`) and CrashLoopBackOff.',
              segments: [
                {
                  id: 'base-runtime-oom',
                  label: 'Python + Uvicorn',
                  value: 140,
                  accent: 'blue',
                  detail:
                    'Baseline container RSS before ONNX model weights and request tensors allocate.',
                },
                {
                  id: 'onnx-graph-oom',
                  label: 'ONNX Graph + Buffers',
                  value: 320,
                  accent: 'orange',
                  detail:
                    'Loaded ONNX model weights plus steady request buffers push RSS to 460 MiB -- already well over the 256 MiB Burstable request and only 52 MiB shy of memory.max.',
                },
                {
                  id: 'spike-128mi',
                  label: '128Mi Burst Spike',
                  value: 128,
                  accent: 'red',
                  detail:
                    'A 128 MiB burst batch drives memory.current to 588 MiB (+76 MiB over the 512 MiB limit), causing cgroup v2 to terminate the container with Exit 137.',
                },
              ],
            },
          ],
        },
        {
          kind: 'formula-explorer',
          id: 'vis-5-3-k8s-sizing',
          formulaId: 'k8s-pod-sizing',
          title: 'Kubernetes Pod QoS, Exit 137, HPA & GKE Cost Simulator',
          subtitle:
            'Adjust memory request/limit vs peak RSS and traffic RPS to watch QoS class, OOMKilled Exit 137, and HPA replicas update live',
        },
        {
          kind: 'animated-flow',
          id: 'vis-5-3-k8s-flow',
          title: 'Kubernetes Scheduler, Probes, cgroup Exit 137 & HPA Loop',
          subtitle:
            'How Pod requests guide scheduling, probes gate Service endpoints, cgroup limits enforce Exit 137, and HPA scales replicas',
          nodes: [
            {
              id: 'k8s-sched',
              label: 'kube-scheduler',
              sublabel: 'Fits resources.requests',
              lane: 0,
              badge: 'Control Plane',
              gcpService: 'GKE',
              accent: 'blue',
              detail:
                'Places Pod onto a node having free CPU/RAM matching requests and GPU taints/tolerations.',
            },
            {
              id: 'startup-probe',
              label: 'startupProbe',
              sublabel: 'Protects 20s model load',
              lane: 0,
              badge: 'Boot Guard',
              accent: 'yellow',
              detail:
                'Suppresses liveness/readiness failures while ONNX or LLM weights load into memory.',
            },
            {
              id: 'readiness-probe',
              label: 'readinessProbe (/ready)',
              sublabel: 'Gates Service Endpoints',
              lane: 1,
              badge: 'Traffic Gate',
              accent: 'green',
              detail:
                'Adds Pod IP to Service EndpointSlices only once the model is warmed and ready to serve.',
            },
            {
              id: 'cgroup-guard',
              label: 'Linux cgroup v2 Guard',
              sublabel: 'RSS > limit -> Exit 137',
              lane: 1,
              badge: 'OOM Guard',
              accent: 'red',
              detail:
                'Enforces memory.max (Exit 137 OOMKilled if exceeded) and CFS cpu.max quotas.',
            },
            {
              id: 'svc-traffic',
              label: 'Service / Ingress',
              sublabel: 'preStop sleep -> Zero 502',
              lane: 2,
              badge: '200 OK',
              accent: 'green',
              detail:
                'Load-balances client requests across Ready pods while preStop drains async EndpointSlice propagation cleanly.',
            },
            {
              id: 'hpa-loop',
              label: 'HPA Controller',
              sublabel: 'ceil(rep * curr/target)',
              lane: 2,
              badge: 'Autoscale',
              gcpService: 'GKE',
              accent: 'purple',
              detail:
                'Polls Metrics Server every 15s and scales Deployment replicas against requests.cpu target.',
            },
          ],
          edges: [
            { from: 'k8s-sched', to: 'startup-probe', label: 'Bind node -> Start', animated: true },
            { from: 'startup-probe', to: 'readiness-probe', label: 'Boot complete', animated: true },
            { from: 'readiness-probe', to: 'svc-traffic', label: 'Add EndpointIP', animated: true },
            { from: 'k8s-sched', to: 'cgroup-guard', label: 'Apply limits', dashed: true },
            { from: 'cgroup-guard', to: 'hpa-loop', label: 'Metrics sample', animated: true },
            { from: 'hpa-loop', to: 'k8s-sched', label: 'Scale replicas', animated: true },
          ],
          steps: [
            {
              title: '1. Schedule by Requests & Apply cgroup Bounds',
              activeNodeIds: ['k8s-sched', 'cgroup-guard'],
              activeEdgeIndices: [3],
              caption:
                'Scheduler places the Pod based on `requests` (plus GPU tolerations); kubelet sets cgroup `memory.max` from `limits.memory`.',
            },
            {
              title: '2. Shield Slow Model Load with startupProbe',
              activeNodeIds: ['k8s-sched', 'startup-probe'],
              activeEdgeIndices: [0],
              caption:
                'Container downloads/warms weights safely under `startupProbe` before `livenessProbe` ever triggers.',
            },
            {
              title: '3. Open Traffic via readinessProbe & Drain Safely With preStop',
              activeNodeIds: ['startup-probe', 'readiness-probe', 'svc-traffic'],
              activeEdgeIndices: [1, 2],
              caption:
                'Service endpoints attach the Pod only after `/ready` returns 200, and `preStop: sleep 5` prevents rollout 502s during EndpointSlice propagation.',
            },
            {
              title: '4. Measure Utilization & Autoscale Replicas via HPA',
              activeNodeIds: ['cgroup-guard', 'hpa-loop', 'k8s-sched'],
              activeEdgeIndices: [4, 5],
              caption:
                'HPA divides actual usage by `requests` and requests new Pods when traffic exceeds target CPU.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Invalid Canary Deployment (Exit 137 + 502s) vs Valid Hardened Deployment + HPA',
          language: 'yaml',
          badLabel: 'Missing selector, probes, preStop & securityContext + tiny 128Mi limit',
          badCode: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: fraud-scorer
spec:
  replicas: 1
  template:            # INVALID K8s YAML: missing spec.selector.matchLabels & template.metadata.labels!
    spec:
      containers:
        - name: api
          image: ghcr.io/org/fraud-api:canary
          resources:
            requests: { cpu: "100m", memory: "128Mi" }
            limits:   { cpu: "200m", memory: "128Mi" }  # Peak RSS is 420Mi -> Exit 137!
          livenessProbe:
            httpGet: { path: /health, port: 8000 }
            initialDelaySeconds: 2`,
          goodLabel: 'Valid selector/labels, securityContext, preStop drain, probes & HPA',
          goodCode: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: fraud-scorer
spec:
  replicas: 2
  selector:
    matchLabels: { app: fraud-scorer }
  template:
    metadata:
      labels: { app: fraud-scorer }
    spec:
      terminationGracePeriodSeconds: 30
      containers:
        - name: api
          image: ghcr.io/org/fraud-api@sha256:6c4b0f6c090425f6d6f000000000000000000000000000000000000000000000
          ports: [{ containerPort: 8000 }]
          securityContext:
            runAsNonRoot: true
            runAsUser: 10001
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts:
            - { name: tmp, mountPath: /tmp }
          lifecycle:
            preStop:
              exec: { command: ["sh", "-c", "sleep 5"] } # Drain async EndpointSlice removal!
          resources:
            requests: { cpu: "500m", memory: "512Mi" }
            limits:   { memory: "1Gi" }               # Avoids Exit 137 & CFS CPU throttle
          startupProbe:
            httpGet: { path: /live, port: 8000 }
            periodSeconds: 5
            failureThreshold: 12
          readinessProbe:
            httpGet: { path: /ready, port: 8000 }
            periodSeconds: 5
            failureThreshold: 2
          livenessProbe:
            httpGet: { path: /live, port: 8000 }
            periodSeconds: 15
            failureThreshold: 3
      volumes:
        - { name: tmp, emptyDir: {} }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: fraud-scorer-hpa
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: fraud-scorer }
  minReplicas: 2
  maxReplicas: 8
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: 65 }`,
          explanation:
            'Valid Deployments require matching `spec.selector.matchLabels` and `spec.template.metadata.labels`. Adding `securityContext` hardens runtime isolation, `limits.memory: 1Gi` blocks Exit 137 without CFS CPU throttling, and `lifecycle.preStop: sleep 5` + `terminationGracePeriodSeconds: 30` eliminates rollout 502s caused by asynchronous EndpointSlice propagation.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Kubernetes HPA Scaling Equation & Why Probes Alone Still Drop 502s',
          summary:
            'HPA evaluates current/target metric ratio against `resources.requests`, while `preStop` bridges async EndpointSlice removal.',
          formula: 'desiredReplicas = ceil(currentReplicas * (currentMetricValue / desiredMetricValue))',
          deepDive: [
            'If 2 pods with `requests.cpu: 500m` average `650m` (130% utilization) against `target: 65%`, `ceil(2 * (130 / 65)) = 4` pods (with a 10% deadband and 300s default scaleDown stabilization window).',
            'Even with `readinessProbe`, pod deletion invokes `kubelet` `SIGTERM` in parallel with EndpointSlice controller updates; `preStop: sleep 5` keeps the socket open until `kube-proxy`/Ingress stops sending new connections.',
          ],
        },
        {
          title: 'GPU Scheduling: Integer Limits, Device Plugin & Node Taints',
          summary:
            'GPUs cannot be shared fractional units cleanly in upstream K8s without MIG/time-slicing.',
          deepDive: [
            'Request `limits: { "nvidia.com/gpu": 1 }` (requests defaults equal to limits for extended resources) and add a `toleration` for `key: nvidia.com/gpu, effect: NoSchedule`.',
            'Without the matching toleration, GPU pods stay stuck `Pending` forever even when idle GPU nodes exist.',
          ],
        },
      ],
      gcpNotes: {
        services: ['GKE Autopilot', 'GKE Standard', 'Artifact Registry'],
        pattern:
          'Validate manifests locally in `kind` / `k3d` (`kubectl apply --dry-run=client` + live probe verification), then deploy onto GKE Autopilot (zero node management) or GKE Standard with autoscaled node pools.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: validate YAML in local `kind`/`k3d` ($0), restrict cloud GKE Autopilot tests to ephemeral `<2h` same-session bursts (`~$0.10-$0.25` via `ClusterIP` + `kubectl port-forward`, NEVER `type: LoadBalancer` which bills `~$18+/mo`), and delete immediately with `teardown_lab.sh`.',
        cloudCrosswalk: {
          aws: 'Amazon EKS (Auto Mode / Fargate / Karpenter GPU node pools + ALB target group deregistration)',
          azure: 'Azure Kubernetes Service (AKS Automatic / Karpenter NAP + Azure Spot node pools)',
          altDataStack: 'kind / k3d local cluster + kubeconform + Kyverno policy admission',
        },
      },
      quiz: [
        {
          id: 'q-5-3-1',
          question:
            'Despite passing `readinessProbe` and `startupProbe`, why do rolling updates of a FastAPI Deployment still leak HTTP 502s to Ingress clients until `preStop` is added?',
          codeSnippet: `spec:
  terminationGracePeriodSeconds: 30
  containers:
    - name: api
      readinessProbe: { httpGet: { path: /ready, port: 8000 } }
      # Missing lifecycle.preStop!`,
          options: [
            {
              id: 'a',
              label: '`readinessProbe` triggers kernel `SIGKILL` immediately whenever two consecutive HTTP `/ready` probes return `503`.',
              explanation:
                'Incorrect: failing readiness removes the Pod IP from endpoints without sending `SIGKILL`.',
            },
            {
              id: 'b',
              label: '`kube-scheduler` assigns terminating Pods to `BestEffort` QoS so Ingress drops active TCP sockets mid-request.',
              explanation:
                'Incorrect: Pod QoS class is fixed at creation and never changes during termination.',
            },
            {
              id: 'c',
              label: '`terminationGracePeriodSeconds: 30` forces `kube-apiserver` to wait 30 seconds before adding new Pods to Services.',
              explanation:
                'Incorrect: `terminationGracePeriodSeconds` bounds shutdown of old Pods, not registration of new Pods.',
            },
            {
              id: 'd',
              label: '`SIGTERM` hits the Pod before async `EndpointSlice` and `kube-proxy` updates stop routing traffic to its IP.',
              explanation:
                'Correct! `preStop: sleep 5` holds the listener open while Ingress/kube-proxy propagate endpoint removal asynchronously.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-3-2',
          question:
            'Which two errors reject or misconfigure this Kubernetes Deployment manifest?',
          codeSnippet: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: fraud-scorer
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: api
          resources:
            requests: { cpu: "500m", memory: "512Mi" }
            limits:   { cpu: "500m", memory: "1Gi" }`,
          options: [
            {
              id: 'a',
              label: 'Setting `limits.memory: 1Gi` higher than `requests.memory: 512Mi` fails apiserver admission unless `Guaranteed` QoS holds.',
              explanation:
                'Incorrect: `Burstable` pods (`limits > requests`) are completely valid and standard.',
            },
            {
              id: 'b',
              label: 'Omitting `HorizontalPodAutoscaler` inside the `Deployment` spec triggers an immediate `OOMKilled` Exit 137.',
              explanation:
                'Incorrect: HPA is a separate `autoscaling/v2` resource and does not cause Exit 137.',
            },
            {
              id: 'c',
              label: 'Missing `spec.selector.matchLabels` + pod labels fails validation, and tight `limits.cpu` risks 100ms CFS throttling.',
              explanation:
                'Correct! `apps/v1` Deployments require matching `selector.matchLabels` and `template.metadata.labels`, and tight `limits.cpu` freezes multi-thread workers on CFS quota exhaustion.',
            },
            {
              id: 'd',
              label: 'Kubernetes rejects `replicas: 2` whenever container `securityContext` specifies `readOnlyRootFilesystem: true`.',
              explanation:
                'Incorrect: read-only root filesystems work cleanly across any replica count when `/tmp` mounts an `emptyDir`.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-3-3',
          question:
            'Which Pod QoS class does Kubernetes assign when a container sets `requests: {cpu: 500m, memory: 512Mi}` and `limits: {memory: 1Gi}` with no CPU limit?',
          options: [
            {
              id: 'a',
              label: 'Burstable',
              explanation:
                'Correct! Because `memory` limit differs from `request` and `cpu` limit is omitted, the Pod receives `Burstable` QoS.',
            },
            {
              id: 'b',
              label: 'Guaranteed (because every container defines positive CPU and memory requests before scheduling starts).',
              explanation:
                'Incorrect: `Guaranteed` requires both CPU and memory `requests == limits > 0` across every container.',
            },
            {
              id: 'c',
              label: 'BestEffort (because omitting `limits.cpu` causes `kubelet` to discard memory reservation guarantees on eviction).',
              explanation:
                'Incorrect: `BestEffort` applies only when zero requests and zero limits exist on every container.',
            },
            {
              id: 'd',
              label: 'Invalid QoS rejected by `kube-scheduler` unless `nvidia.com/gpu` extended resources are explicitly specified.',
              explanation:
                'Incorrect: omitting `limits.cpu` while keeping `requests.cpu` + `limits.memory` is valid and widely recommended.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-3-4',
          question:
            'During a burst, `3` HPA replicas (`target averageUtilization: 60%`) measure `90%` average CPU utilization. What `desiredReplicas` does HPA compute?',
          options: [
            {
              id: 'a',
              label: '4 (`floor(3 * 90 / 60)` while waiting for the 300-second scale-up stabilization window to expire).',
              explanation:
                'Incorrect: HPA uses `ceil()`, not `floor()`, and the 300s stabilization window applies by default to `scaleDown`.',
            },
            {
              id: 'b',
              label: '5 (`ceil(3 * 90 / 60) = ceil(4.5) = 5`)',
              explanation:
                'Correct! HPA computes `ceil(currentReplicas * (currentMetric / targetMetric))` capped by `maxReplicas`.',
            },
            {
              id: 'c',
              label: '3 (because `90%` falls inside HPA 10% deadband tolerance around `60%` target CPU utilization).',
              explanation:
                'Incorrect: `90 / 60 = 1.50`, far outside the `0.90..1.10` tolerance band.',
            },
            {
              id: 'd',
              label: '6 (because HPA doubles active replica counts whenever average utilization crosses `75%` regardless of target).',
              explanation:
                'Incorrect: HPA scales proportionally via `ceil(replicas * ratio)` rather than flat doubling.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-3-5',
          question:
            'Your inference pod terminates with `OOMKilled` Exit Code `137` during peak batch scoring. Which Linux mechanism terminated it?',
          options: [
            {
              id: 'a',
              label: 'Failing `readinessProbe` twice caused `kubelet` to issue `SIGKILL` (`128 + 9`) and evict the Pod IP.',
              explanation:
                'Incorrect: failing readiness removes Pod endpoints without killing the container.',
            },
            {
              id: 'b',
              label: 'Linux CFS CPU bandwidth quota expired mid-100ms period and triggered an unrecoverable process abort.',
              explanation:
                'Incorrect: CFS bandwidth quota throttles CPU scheduling until the next 100ms period; it does not send `SIGKILL`.',
            },
            {
              id: 'c',
              label: 'Kernel cgroup OOM killer sent `SIGKILL` (`128 + 9`) when container memory exceeded `limits.memory`.',
              explanation:
                'Correct! Raise `limits.memory` safely above measured peak RSS (including worker arenas and batch buffers).',
            },
            {
              id: 'd',
              label: 'HPA scale-down sent Exit `137` after the `300s` stabilization window completed.',
              explanation:
                'Incorrect: graceful Pod deletion sends `SIGTERM` (`Exit 143` or `0`), reserving `SIGKILL` only if `terminationGracePeriodSeconds` expires.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: [
        'fc-k8s-01',
        'fc-k8s-02',
        'fc-k8s-03',
        'fc-k8s-04',
        'fc-k8s-05',
        'fc-k8s-06',
        'fc-k8s-09',
        'fc-k8s-10',
        'fc-k8s-11',
      ],
      relatedDrillIds: ['k8s-oomkilled-137', 'k8s-missing-readiness-502', 'k8s-rolling-502-prestop'],
      relatedExercisePath: 'exercises/iac',
      relatedIncidentPaths: ['incidents/inc-01-oom-exit137', 'incidents/inc-06-k8s-rolling-502'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'gcp',
    },
    {
      id: 'ch-5-4',
      actId: 'act-5',
      number: '5.4',
      title: 'CI/CD/CT, Drift Detection & Observability — PSI/KS, Prometheus & Vertex AI Model Monitoring',
      subtitle:
        'Training vs serving feature skew, PSI and KS tests, shadow vs 90/10 canary rollouts, OpenTelemetry/Prometheus, and GCP billing budgets',
      estimatedMinutes: 25,
      professions: ['mlops', 'gcp', 'k8s'],
      intuition: {
        analogy:
          'Checking only HTTP 200 uptime on a fraud model is like verifying a smoke detector has battery power while its sensor is taped over -- you need histogram drift alarms (PSI), bounded telemetry labels, and a fuel-burn gauge (SLO burn rate) that pages only when your monthly reliability tank is emptying fast right now.',
        plainEnglish:
          'Production ML observability pairs Population Stability Index (PSI) and score-bucket monitoring for silent feature skew with bounded-label Prometheus histograms (`sum by (le)` before `histogram_quantile`) to prevent cardinality explosion, OTel tail sampling to keep 100% of slow p99 and error traces, and multi-window SLO burn rate alerts (`14.4x` across `1h` and `5m`) to filter transient blips.',
        keyTermIds: ['psi', 'burn-rate', 'prometheus', 'cardinality', 'p99-latency'],
      },
      step1AnchorVisualId: 'struct-5-4-slo-burn-curve',
      painFirst: {
        headline: 'API Returns 200 OK in <15ms While Model Drift Quietly Halves Fraud Catch Rate',
        scenario:
          'Upstream checkout teams rename `amount_cents` to `amount_myr` and leave default `0.0` filling the feature parser. HTTP error rate stays 0% and latency stays green, yet positive fraud predictions plummet from 2.1% to 0.05% for four days.',
        failureCost:
          'Silent model degradation invisible to HTTP-only uptime monitors, massive unflagged fraud exposure, and stale retraining triggers.',
      },
      sections: [
        {
          heading: '1. Feature Skew, Data Drift (PSI/KS) & Prediction Drift',
          paragraphs: [
            'HTTP `200 OK` alerts catch crashed pods, never degraded predictions. Production ML observability tracks three layers: input distribution drift `P(X)`, prediction score drift `P(y_hat)`, and delayed ground-truth label performance `P(Y|X)` (concept drift).',
            'Population Stability Index (`PSI = sum((actual_pct - expected_pct) * ln(actual_pct / expected_pct))`) gives a fast binned severity signal across frozen training decile edges (`PSI < 0.1` stable, `0.1-0.25` watch, `>= 0.25` significant shift requiring investigation). For continuous unbinned features, the two-sample Kolmogorov-Smirnov (`KS`) test flags max CDF divergence.',
          ],
          bullets: [
            'Sudden jump in `null` rate or exact default value `0.0` usually signals upstream schema skew rather than gradual user drift.',
            'Monitor `prediction_positive_rate` in Prometheus alongside input feature PSI so broken feature pipelines page on-call within minutes.',
          ],
          takeaway:
            'HTTP metrics monitor infrastructure; PSI, KS tests, null-rate spikes, and prediction-rate gauges monitor ML health.',
        },
        {
          heading: '2. Shadow Deployment vs Canary Traffic Splitting (90/10) & CT Gates',
          paragraphs: [
            'Shadow (dark-launch) routing mirrors live requests asynchronously to a `challenger` model while still returning the `champion` response to users -- proving latency, memory footprint, and prediction distribution with zero customer risk (provided shadow paths NEVER perform database writes or downstream webhook side-effects).',
            'Once shadow checks pass, Canary splitting routes `90%` traffic to `champion` and `10%` to `challenger` via Kubernetes Gateway/Ingress weights or Cloud Run revision tags (`--to-tags canary=10`). Continuous Training (CT) triggers retraining pipelines only when sustained drift + fresh ground-truth labels cross defined gates.',
          ],
          takeaway:
            'Validate schemas and latency safely in Shadow mode; measure real outcomes via reversible `90/10` Canary slices.',
        },
        {
          heading: '3. Prometheus Cardinality OOMs & PromQL RED/USE Queries',
          paragraphs: [
            'Every unique `(metric_name, label_value_tuple)` allocates an active series inside Prometheus TSDB head RAM (`~3-5 KB` per series including chunk buffers and inverted index). Adding `route` (`20`) x `status` (`5`) yields `100` series (`< 1 MB`), whereas adding unbounded `user_id` or `request_id` to a 10-bucket `Histogram` across `370,000` requests spawns `370,000 * 13 = 4.81M` series (`~16 GB` RAM -> Prometheus `OOMKilled Exit 137`)! Never place high-cardinality IDs in Prometheus labels; emit them on structured JSON logs, OTel spans, or histogram exemplars.',
            'Instrument **RED** metrics (Rate, Errors, Duration) on services and **USE** metrics (Utilization, Saturation, Errors) on nodes/queues using low-cardinality enums. When aggregating latency in PromQL, ALWAYS compute `rate(..._bucket[5m])`, sum across pods preserving `(le)` first (`sum by (le, route)`), and pass into `histogram_quantile(0.99, ...)` -- averaging pre-computed per-pod p99 gauges across replicas is mathematically invalid.',
          ],
          takeaway:
            'Keep Prometheus labels strictly bounded (`route`, `status`, `alias`) and compute fleet quantiles via `histogram_quantile(0.99, sum by (le, route) (rate(...[5m])))`.',
        },
        {
          heading: '4. OTel Collector Tail-Based Sampling, Span Baggage & Multi-Window Burn Alerts',
          paragraphs: [
            'Extracting incoming W3C **`traceparent`** headers (`propagate.extract(dict(request.headers))`) links API gateways, Redis, and worker threads (`contextvars.copy_context().run`) into one distributed trace. However, naive `1%` head-based sampling drops `99%` of HTTP 500s and p99 latency spikes before anyone knows the request failed! Route spans through a trace-ID-aware **OpenTelemetry Collector** running **`tail_sampling`**: buffer trace segments briefly in memory, keep `100%` of error or slow (`> 250ms`) traces, and downsample healthy fast `200 OK` traffic to `1-5%`.',
            'Use W3C `baggage` sparingly for cross-hop routing/experiment metadata (never raw PII, and NEVER blindly copy baggage keys onto Prometheus labels!). Finally, replace brittle static error thresholds with Google SRE **multi-window SLO burn-rate alerts**: page immediately on `14.4x` burn across BOTH `1h` AND `5m` windows (2% of 30-day error budget consumed in 1 hour), and ticket on slow `6x` burn across `6h` AND `30m`.',
          ],
          takeaway:
            'Use OTel Collector `tail_sampling` to capture 100% of error/slow traces cheaply, keep `baggage` off Prometheus labels, and page via multi-window SLO burn rates.',
        },
      ],
      visuals: [
        {
          kind: 'structural-diagram',
          variant: 'response-curve',
          id: 'struct-5-4-slo-burn-curve',
          title: 'Multi-Window SLO Error-Budget Burn Rate Curve (99.9% / 30d = 720h)',
          subtitle:
            'Compare slow 2x drift (ticket-worthy) against 14.4x fast burn consuming 2% of a 30-day budget per hour across both 1h and 5m windows.',
          presets: [
            {
              id: 'slo-2x-gradual-ticket',
              label: 'Gradual 2x Drift (Ticket Alert)',
              xLabel: 'Burn Rate Multiplier (x of 0.1% SLO)',
              yLabel: '1h Burn %',
              xMin: 0,
              xMax: 20,
              yMin: 0,
              yMax: 3,
              dangerStartX: 14.4,
              dangerLabel: 'Page >= 14.4x',
              focusX: 2,
              focusY: 0.28,
              focusLabel: '2x (0.28%/h)',
              status: 'watch',
              statusLabel: 'Ticket Only (15d Exhaust)',
              caption:
                'At 2x burn on a 99.9% 30-day SLO (0.2% error rate vs 0.1% allowed), the service consumes 0.28% of its monthly error budget per hour (exhausting in 15 days). Route gradual drift to a business-hours ticket rather than waking on-call.',
              points: [
                { x: 0, y: 0 },
                { x: 1, y: 0.14 },
                { x: 2, y: 0.28 },
                { x: 6, y: 0.83 },
                { x: 10, y: 1.39 },
                { x: 14.4, y: 2.0 },
                { x: 18, y: 2.5 },
                { x: 20, y: 2.78 },
              ],
            },
            {
              id: 'slo-14-4x-fast-page',
              label: '14.4x Fast Burn Over 1h & 5m (Page Alert)',
              xLabel: 'Burn Rate Multiplier (x of 0.1% SLO)',
              yLabel: '1h Burn %',
              xMin: 0,
              xMax: 20,
              yMin: 0,
              yMax: 3,
              dangerStartX: 14.4,
              dangerLabel: 'Page >= 14.4x',
              focusX: 14.4,
              focusY: 2.0,
              focusLabel: '14.4x (2%/h)',
              status: 'critical',
              statusLabel: 'Page Now (50h Exhaust)',
              caption:
                'At 14.4x burn (1.44% error rate), 2.0% of the entire 30-day error budget vanishes in 1 hour (50h to full exhaustion). Gating the page on BOTH 1h >= 14.4x AND 5m >= 14.4x confirms the incident is actively burning right now rather than already recovering.',
              points: [
                { x: 0, y: 0 },
                { x: 1, y: 0.14 },
                { x: 2, y: 0.28 },
                { x: 6, y: 0.83 },
                { x: 10, y: 1.39 },
                { x: 14.4, y: 2.0 },
                { x: 18, y: 2.5 },
                { x: 20, y: 2.78 },
              ],
            },
          ],
        },
        {
          kind: 'animated-flow',
          id: 'vis-5-4-canary-drift',
          title: '90/10 Canary Traffic Split, PSI Drift Detection & OTel/Monitoring Loop',
          subtitle:
            'Champion/challenger traffic routing, feature skew alerts, OTel traceparent + Prometheus telemetry, and multi-window burn-rate alerts',
          nodes: [
            {
              id: 'gateway-split',
              label: 'Ingress 90/10 Splitter',
              sublabel: '90% Champion | 10% Canary',
              lane: 0,
              badge: 'Canary',
              accent: 'blue',
              detail:
                'Routes majority traffic to proven v1.0.0 champion while exposing 10% slice (or 0% shadow) to canary.',
            },
            {
              id: 'champion-pod',
              label: 'Champion Model (90%)',
              sublabel: 'Baseline latency & prob rate',
              lane: 0,
              badge: 'Stable',
              accent: 'green',
              detail:
                'Serves stable predictions and publishes reference metrics for A/B canary comparison.',
            },
            {
              id: 'canary-pod',
              label: 'Canary Model (10%)',
              sublabel: 'traceparent + Prometheus',
              lane: 1,
              badge: 'Observed',
              accent: 'orange',
              detail:
                'Propagates W3C traceparent spans and emits feature null counts plus Bayes-aligned score histograms.',
            },
            {
              id: 'drift-engine',
              label: 'PSI & KS Drift Detector',
              sublabel: 'PSI >= 0.25 -> Skew alert',
              lane: 1,
              badge: 'Drift Check',
              gcpService: 'Vertex Mon',
              accent: 'yellow',
              detail:
                'Compares live feature payloads against training baseline histograms using PSI and KS tests.',
            },
            {
              id: 'cloud-mon',
              label: 'Prometheus / Cloud Mon',
              sublabel: 'Burn-rate 14.4x + Budget',
              lane: 2,
              badge: 'Alerting',
              gcpService: 'Cloud Mon',
              accent: 'purple',
              detail:
                'Pages on multi-window 14.4x SLO burn, PSI spikes, or GCP billing crossing budget thresholds.',
            },
            {
              id: 'rollback-ct',
              label: 'Rollback or CT Retrain',
              sublabel: 'Shift -> 100/0 or trigger CT',
              lane: 2,
              badge: 'Action',
              accent: 'red',
              detail:
                'Instantly shifts traffic 100/0 on canary regression or triggers automated CT pipeline on true drift.',
            },
          ],
          edges: [
            { from: 'gateway-split', to: 'champion-pod', label: '90% live', animated: true },
            { from: 'gateway-split', to: 'canary-pod', label: '10% canary', animated: true },
            { from: 'canary-pod', to: 'drift-engine', label: 'Sampled X, y_hat', animated: true },
            { from: 'champion-pod', to: 'drift-engine', label: 'Baseline stats', dashed: true },
            { from: 'drift-engine', to: 'cloud-mon', label: 'PSI / Burn alert', animated: true },
            { from: 'cloud-mon', to: 'rollback-ct', label: 'Gate breach', animated: true },
          ],
          steps: [
            {
              title: '1. Split Traffic 90/10 Across Champion & Canary',
              activeNodeIds: ['gateway-split', 'champion-pod', 'canary-pod'],
              activeEdgeIndices: [0, 1],
              caption:
                'Send 10% live traffic to the challenger pod while 90% stays protected by the proven champion.',
            },
            {
              title: '2. Sample Feature Distributions & Propagate traceparent',
              activeNodeIds: ['canary-pod', 'champion-pod', 'drift-engine'],
              activeEdgeIndices: [2, 3],
              caption:
                'Compute PSI and KS distances on live features and link distributed OTel spans end-to-end.',
            },
            {
              title: '3. Alert on Multi-Window SLO Burn, PSI >= 0.25, or Budget Thresholds',
              activeNodeIds: ['drift-engine', 'cloud-mon'],
              activeEdgeIndices: [4],
              caption:
                'Multi-window burn rates (14.4x 1h/5m) filter short blips while paging fast on genuine outages or drift.',
            },
            {
              title: '4. Auto-Drain Bad Canaries or Trigger Retraining',
              activeNodeIds: ['cloud-mon', 'rollback-ct'],
              activeEdgeIndices: [5],
              caption:
                'Instant 100/0 routing + Git revert fixes broken rollouts; validated real-world drift kicks off CT.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-5-4-drift-slo-sim',
          simId: 'mlops-drift-slo',
          title: 'PSI Drift, Canary Split & Multi-Window SLO Burn Simulator',
          subtitle:
            'Simulate live score distribution shift (PSI), 90/10 canary rollback gates, and 14.4x multi-window SLO error-budget burn inside the MLOps Lab',
          targetTrack: 'mlops',
        },
      ],
      codeComparisons: [
        {
          title: 'HTTP-200-Only Metrics vs Bayes-Aligned Histograms, PSI & OTel traceparent',
          language: 'python',
          badLabel: 'Tracks only HTTP 200 & coarse buckets blind to t*=0.013',
          badCode: `# BUG 1: Silent 0.0 fallback hides renamed upstream features!
# BUG 2: Coarse buckets [0.1, 0.5, 0.9] miss shifts around Bayes threshold t*=0.013!
@app.post("/predict")
def predict(payload: dict):
    x = [payload.get(col, 0.0) for col in COLS]
    return {"score": float(score(x))}`,
          goodLabel: 'Bayes-aligned score buckets, PSI drift check & W3C traceparent propagation',
          goodCode: `import numpy as np
from fastapi import Request
from opentelemetry import propagate, trace
from prometheus_client import Counter, Histogram

TRACER = trace.get_tracer("fraud-scorer")
NULL_FEATURE_COUNTER = Counter("ml_feature_null_total", "Missing input features", ["feature"])
# Lower buckets align directly with Act 4.3 Bayes fraud threshold (~0.013-0.024)
PRED_SCORE_HIST = Histogram(
    "ml_prediction_score",
    "Predicted fraud probability",
    buckets=[0.005, 0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 0.8, 0.95],
)

def compute_psi(expected_pct: np.ndarray, actual_pct: np.ndarray, eps: float = 1e-6) -> float:
    e = np.clip(expected_pct, eps, 1.0)
    a = np.clip(actual_pct, eps, 1.0)
    return float(np.sum((a - e) * np.log(a / e)))

def handle_predict(request: Request, payload: dict[str, float | None]) -> float:
    ctx = propagate.extract(dict(request.headers))  # Preserves caller W3C traceparent!
    with TRACER.start_as_current_span("onnx_score", context=ctx) as span:
        for col, val in payload.items():
            if val is None:
                NULL_FEATURE_COUNTER.labels(feature=col).inc()
        prob = run_model(payload)
        PRED_SCORE_HIST.observe(prob)
        span.set_attribute("ml.pred_score", prob)
        return prob`,
          explanation:
            'Aligning histogram buckets down to `[0.005, 0.01, 0.02, ...]` detects calibration shifts right across the Bayes threshold (`~0.013`), tracking `NULL_FEATURE_COUNTER` catches renamed upstream columns immediately, and `propagate.extract(dict(request.headers))` links `traceparent` spans across API gateways and workers.',
        },
        {
          title: 'High-Cardinality Prometheus OOM vs Bounded Labels + PromQL + OTel Tail Sampling',
          language: 'yaml',
          badLabel: 'Unbounded user_id/request_id labels OOM Prometheus TSDB; head sampling drops errors',
          badCode: `# metrics.py (DANGER): 400k requests * 13 histogram series -> 5.2M TSDB series -> Exit 137 OOM!
LATENCY = Histogram("ml_latency_s", "Latency", ["route", "user_id", "request_id"])

# Broken PromQL: averaging per-pod quantiles is mathematically invalid!
# avg(histogram_quantile(0.99, ml_latency_s_bucket))`,
          goodLabel: 'Bounded low-cardinality labels + sum by (le, route) PromQL + OTel tail_sampling',
          goodCode: `# PromQL RED queries (preserve \`le\` inside sum by before histogram_quantile!):
# Rate:     sum by (route) (rate(http_requests_total[5m]))
# Errors:   sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))
# Duration: histogram_quantile(0.99, sum by (le, route) (rate(ml_latency_s_bucket[5m])))

# otel-collector-config.yaml:
processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - { name: keep-errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: keep-slow-p99, type: latency, latency: { threshold_ms: 250 } }
      - { name: sample-healthy, type: probabilistic, probabilistic: { sampling_percentage: 2 } }`,
          explanation:
            'Keeping labels bounded to `route`/`status`, aggregating `_bucket` counters via `sum by (le, route) (rate(...[5m]))` before `histogram_quantile`, and buffering traces in an OTel Collector with `tail_sampling` eliminates Prometheus TSDB OOMs while retaining 100% of error and slow traces.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Interpreting Population Stability Index (PSI) & Multi-Window SLO Burn Rates',
          summary:
            'PSI measures symmetric KL-style divergence across training quantile buckets, while multi-window burn rates prevent paging fatigue.',
          formula: 'PSI = sum((Actual_i - Expected_i) * ln(Actual_i / Expected_i))  |  Fast Burn: >=14.4x over 1h AND 5m',
          deepDive: [
            'Anchor PSI bin edges strictly on training baseline quantiles (e.g., 10 deciles) and clip empty bins by `eps = 1e-6`. Thresholds: `< 0.10` stable, `0.10 - 0.25` watch, `>= 0.25` major shift.',
            'For a `99.9%` availability SLO (`0.1%` error budget over 30 days = 720h), a `14.4x` burn rate (`1.44%` error rate) exhausts `2%` of the monthly budget in 1 hour; requiring BOTH `1h` and `5m` windows above `14.4x` confirms the outage is active right now rather than recovering.',
          ],
        },
        {
          title: 'Prometheus TSDB Cardinality Explosion Math & PromQL `sum by (le)` Rule',
          summary:
            'Each Histogram label tuple expands into `len(buckets) + 3` active series in RAM, and quantile aggregation requires summing bucket rates first.',
          formula: 'Active Series = Product(card(label_i)) * (num_buckets + 3)  |  ~3-5 KB TSDB head RAM / series',
          deepDive: [
            'A 10-bucket Histogram adds `+Inf`, `_sum`, and `_count` (`13` series per label combination). Putting `user_id` (`50,000` users) x `route` (`8` routes) spawns `50,000 * 8 * 13 = 5.2M` series (~16-25 GB head RAM). Keep IDs on OTel span attributes (`span.set_attribute("enduser.id", ...)`) or structured JSON logs instead.',
            'Because `histogram_quantile` interpolates cumulative bucket boundaries (`le`), dropping `le` inside `sum()` breaks the query and averaging pre-computed quantiles across pods weights low-traffic pods equally with high-traffic pods.',
          ],
        },
        {
          title: 'Shadow Deployment Side-Effect Isolation Rule',
          summary:
            'Mirroring requests to a shadow challenger must never mutate shared state or external webhooks.',
          deepDive: [
            'Disable DB writes, Kafka state updates, and billing side-effects inside shadow mode, logging only inference inputs/outputs asynchronously.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Model Monitoring', 'Cloud Monitoring / Trace', 'Cloud Billing Budgets'],
        pattern:
          'Emit OTel `traceparent` spans and bounded-label Prometheus metrics from Cloud Run or GKE pods into Cloud Monitoring/Trace (or OTel Collector tail sampling), sample payloads for drift detection, and alert on multi-window SLO burn.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: configure Billing Budgets (`EXCLUDE_ALL_CREDITS` on `$10/mo` and 25%/50%/80% on `$300 Trial`) on Day 1, run local Docker Compose Prometheus/Grafana ($0), keep cloud trace sampling under 5% via tail-sampling, and drop high-cardinality labels before Cloud Monitoring ingestion.',
        cloudCrosswalk: {
          aws: 'SageMaker Model Monitor + AWS X-Ray / Distro for OTel + Amazon Managed Prometheus',
          azure: 'Azure ML Model Monitoring + Azure Monitor OpenTelemetry + Application Insights',
          altDataStack: 'OpenTelemetry Collector + Prometheus + Grafana + Evidently AI',
        },
      },
      quiz: [
        {
          id: 'q-5-4-1',
          question:
            'Why are `[0.05, 0.1, 0.25, 0.5, 0.8, 0.95]` poor Prometheus histogram buckets for a fraud scorer operating at a Bayes cutoff of `t* = 0.013`?',
          codeSnippet: `PRED_SCORE_HIST = Histogram(
    "ml_prediction_score",
    "Predicted fraud probability",
    buckets=[0.05, 0.1, 0.25, 0.5, 0.8, 0.95],
)`,
          options: [
            {
              id: 'a',
              label: 'Everything below `0.05` lands in one bucket, hiding calibration drift right across `t* = 0.013`.',
              explanation:
                'Correct! Add fine-grained lower buckets (`0.005, 0.01, 0.02`) so score shifts across the operational `0.013` decision boundary stay visible.',
            },
            {
              id: 'b',
              label: 'Prometheus rejects float bucket bounds below `0.1` unless `compute_psi` scales logits into log-odds first.',
              explanation:
                'Incorrect: Prometheus histograms accept arbitrary positive float thresholds such as `0.005` and `0.01`.',
            },
            {
              id: 'c',
              label: 'Histogram buckets override FastAPI `traceparent` headers and force all spans to report `HTTP 500`.',
              explanation:
                'Incorrect: Prometheus histograms track numeric sample distributions and never alter HTTP headers or status codes.',
            },
            {
              id: 'd',
              label: 'Setting fewer than 8 buckets disables Kubernetes HPA CPU metric scraping on `/metrics`.',
              explanation:
                'Incorrect: Kubernetes CPU HPA reads cgroup metrics via Metrics Server, unrelated to custom Prometheus bucket counts.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-4-2',
          question:
            'Your API returns `HTTP 200 OK` in `10ms`, yet `ml_feature_null_total` surges and `PSI = 0.42` for `tx_velocity_1h`. What happened?',
          options: [
            {
              id: 'a',
              label: 'Kubernetes HPA scaled replicas gracefully, temporarily diluting `tx_velocity_1h` per-pod histograms.',
              explanation:
                'Incorrect: scaling replicas does not raise feature null counts or cause `PSI >= 0.25` distribution shift.',
            },
            {
              id: 'b',
              label: 'Severe feature skew / upstream schema drift is feeding nulls/defaults into a silently degraded model.',
              explanation:
                'Correct! `PSI >= 0.25` plus rising null counts indicates severe input drift invisible to HTTP-200 uptime monitors.',
            },
            {
              id: 'c',
              label: 'OpenTelemetry `traceparent` propagation dropped request payloads during canary routing.',
              explanation:
                'Incorrect: trace headers add metadata context without stripping JSON feature fields.',
            },
            {
              id: 'd',
              label: '`PSI = 0.42` falls below the `0.50` alert floor, proving feature distributions remained stationary.',
              explanation:
                'Incorrect: `PSI < 0.10` is stable, `0.10-0.25` warrants investigation, and `>= 0.25` signals severe shift.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-4-3',
          question:
            'What telemetry bug occurs in the FastAPI endpoint below when tying gateway latency to downstream ONNX scoring in OpenTelemetry?',
          codeSnippet: `@app.post("/predict")
def predict(request: Request, payload: dict):
    with TRACER.start_as_current_span("onnx_score"):
        return {"score": run_model(payload)}`,
          options: [
            {
              id: 'a',
              label: 'Synchronous `def` routes spawn a fresh OpenTelemetry exporter daemon per request, leaking memory.',
              explanation:
                'Incorrect: FastAPI runs `def` routes on a shared threadpool and `TRACER` is a module singleton.',
            },
            {
              id: 'b',
              label: 'Returning a plain dict instead of `Response` strips Prometheus `/metrics` labels on `200 OK` replies.',
              explanation:
                'Incorrect: Prometheus metrics record independently inside handlers and middleware.',
            },
            {
              id: 'c',
              label: 'Calling `start_as_current_span` inside a sync `def` handler skips Prometheus `/metrics` emission on concurrent threads.',
              explanation:
                'Incorrect: OpenTelemetry spans and Prometheus metrics operate independently; the bug is missing `context=propagate.extract(...)`.',
            },
            {
              id: 'd',
              label: 'Omitting `propagate.extract(dict(request.headers))` drops caller `traceparent`, isolating orphan spans.',
              explanation:
                'Correct! Without extracting W3C `traceparent` from headers into `context=ctx`, each service starts an unlinked trace ID.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-4-4',
          question:
            'Why do SRE teams pair BOTH a `1h` window and a `5m` window above `14.4x` error-budget burn rate before paging on-call?',
          options: [
            {
              id: 'a',
              label: 'Because `compute_psi` requires at least 65 minutes of buffered quantiles before computing logarithm ratios.',
              explanation:
                'Incorrect: SLO burn-rate alerts monitor error-budget consumption (`5xx`/latency violations), not PSI quantile bins.',
            },
            {
              id: 'b',
              label: 'Because a `14.4x` burn rate forces Kubernetes HPA to scale down pods unless confirmed across two windows.',
              explanation:
                'Incorrect: HPA operates strictly on pod resource metrics, independent of Prometheus alerting rules.',
            },
            {
              id: 'c',
              label: 'To page quickly on sustained fast burn (`1h`) while suppressing stale pages once the `5m` window recovers.',
              explanation:
                'Correct! Multi-window (`1h` AND `5m`) gating catches real outages fast while clearing immediately after remediation without lingering alert fatigue.',
            },
            {
              id: 'd',
              label: 'To allow canary splits to automatically execute `git revert -m 1` without human sign-off on `main`.',
              explanation:
                'Incorrect: alerting triggers investigation or automated traffic shifts; Git reverts still go through auditable PRs.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-4-5',
          question:
            'Which statement accurately separates Data Drift from Concept Drift in live ML monitoring?',
          options: [
            {
              id: 'a',
              label: 'Concept drift measures Docker memory spikes while data drift tracks HTTP 5xx latency violations.',
              explanation:
                'Incorrect: both refer to statistical shifts in model inputs `P(X)` vs input-to-label relationships `P(Y|X)`.',
            },
            {
              id: 'b',
              label: 'Data drift monitors `P(X)` via PSI/KS right away; concept drift monitors `P(Y|X)` once true labels arrive.',
              explanation:
                'Correct! Input distributions can look stationary while fraudsters change tactics (`P(Y|X)`), which only delayed ground-truth labels expose.',
            },
            {
              id: 'c',
              label: 'Computing PSI on predicted probabilities `P(y_hat)` detects concept drift immediately with zero ground-truth labels.',
              explanation:
                'Incorrect: score PSI flags prediction drift, not whether real `Y` outcomes diverged from `y_hat`.',
            },
            {
              id: 'd',
              label: 'Running Shadow deployments eliminates concept drift permanently by freezing training-serving feature definitions.',
              explanation:
                'Incorrect: freezing feature schemas eliminates training-serving skew, not evolving real-world behavior.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: [
        'fc-mlops-04',
        'fc-mlops-05',
        'fc-mlops-13',
        'fc-mlops-14',
        'fc-mlops-15',
        'fc-mlops-16',
      ],
      relatedDrillIds: [
        'mlops-prometheus-cardinality-oom',
        'mlops-otel-async-context-drop',
        'mlops-manglish-macro-f1',
        'gcp-vertex-idle-l4-burn',
      ],
      relatedExercisePath: 'exercises/python',
      relatedDsaKatas: ['RunningMedian', 'SlidingWindowRateLimiter'],
      roleCoreTracks: ['mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'mlops',
      relatedLabTab: 'drift-slo',
    },
    {
      id: 'ch-5-5',
      actId: 'act-5',
      number: '5.5',
      title: 'Git Part III (Team Release Operations) — Stacked Branches, Safe git revert, Hotfix Tags & Postmortems',
      subtitle:
        'Why force-reset breaks teams, reverting merge commits with -m 1, the revert-the-revert trap, SemVer annotated tags, and blameless postmortems',
      estimatedMinutes: 30,
      professions: ['git', 'k8s', 'mlops'],
      intuition: {
        analogy:
          "Shared `main` is a public accounting ledger: you never rip out yesterday's page with `git reset --hard` because every teammate's copy references those page numbers -- instead you post a forward reversal entry (`git revert -m 1`) and cut a tagged hotfix.",
        plainEnglish:
          'Once commits land on protected `main`, roll back broken `--no-ff` merges forward with `git revert -m 1` (and revert the revert before re-merging the same branch), keep reviews small with stacked branches and `git rebase --onto`, backport urgent patches via `git cherry-pick` and Conventional Commits, and seal releases with annotated SemVer tags plus blameless postmortems.',
        keyTermIds: [
          'git-revert',
          'stacked-branches',
          'cherry-pick',
          'merge-vs-rebase',
          'conventional-commits',
          'git-rebase',
        ],
      },
      painFirst: {
        headline: 'Bad Canary Merge Breaks Staging — Teammate Force-Resets main & Re-Merge Silently Drops Code',
        scenario:
          'After PR #8 (`feat/canary-k8s`) merges `--no-ff` onto `main`, staging pods enter Exit 137 crash loops. Panic ensues: someone tries `git revert <sha>` without `-m 1` (error!), another proposes `git reset --hard && git push --force`, and a later re-merge drops the original files silently.',
        failureCost:
          'Broken teammate clones, missing commit history during incident audit, and recurring regression when re-landing the fixed feature.',
      },
      sections: [
        {
          heading: 'Why git reset --hard + Force Push on Shared main Breaks Teams',
          paragraphs: [
            'Once a commit reaches a shared remote branch (`main` or `dev`), every teammate’s local clone and open feature branch anchors on those commit hashes. Running `git reset --hard HEAD~1 && git push --force` erases shared history, forcing every teammate into broken rebases and risking accidental re-pushes of the deleted commit.',
            'On protected branches, direct force-pushes are blocked outright. Recovery on shared `main` must always move forward via `git revert`, creating a brand-new commit whose diff mathematically inverts the broken change while preserving an unbroken audit log.',
          ],
          takeaway:
            'Rewrite local unpushed commits freely with `reset` or `rebase -i`; on shared `main`, ALWAYS move forward with `git revert`.',
        },
        {
          heading: 'Reverting Merge Commits (-m 1) & The Revert-the-Revert Trap',
          paragraphs: [
            'Because a `--no-ff` PR merge commit has two parents (parent 1 = mainline `main` before the PR; parent 2 = merged feature branch tip), `git revert <merge-sha>` aborts unless you specify `-m 1`. Passing `git revert -m 1 <merge-sha>` restores parent 1’s tree state cleanly.',
            'Critical trap: reverting a merge commit removes the code from `main`’s tree, NOT the feature commits from `main`’s ancestor DAG! If you later fix one line on that same feature branch and merge it again, Git sees the old commits as already reachable from `main` and skips re-applying them ("revert-the-revert" trap). To re-land the feature properly, either `git revert <revert-sha>` on a new branch first or cherry-pick/rebase onto a fresh branch.',
          ],
          bullets: [
            'Prefer Conventional Commit format on revert PRs (`revert(canary): rollback broken probes (#2)`) so CI commit-lint passes cleanly.',
            'Always double-check `git show <merge-sha>` parent order (`Merge: <parent1> <parent2>`) before passing `-m 1`.',
          ],
          takeaway:
            'Use `-m 1` to revert `--no-ff` merges cleanly, and remember to revert the revert commit before re-merging the same branch later.',
        },
        {
          heading: 'Stacked Branches, Hotfix Cherry-Picks, SemVer Tags & Blameless Postmortems',
          paragraphs: [
            'Keep stacked PRs small and reviewable (`feat/api` -> `feat/k8s-manifests` using `git rebase --onto` after the base PR merges). When a live release tag (`v1.0.0`) requires an emergency patch, cut `hotfix/...` from `main`, land the minimal fix via PR (or `git cherry-pick -x <sha>`), and mint an immutable annotated SemVer tag: `git tag -a v1.0.1 -m "fix(canary): ..." && git push origin v1.0.1`.',
            'Close every rollback with a blameless `POSTMORTEM.md`: exact UTC timeline, customer impact, root cause (systemic missing CI check, never individual blame), recovery actions (`git revert -m 1` + `v1.0.1`), and concrete guardrails preventing recurrence.',
          ],
          takeaway:
            'Release discipline pairs forward-only `git revert -m 1`, `hotfix/*` branches, annotated SemVer tags, and systemic blameless postmortems.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-5-5-release-ops',
          title: 'Canary Merge -> Incident -> git revert -m 1 -> Hotfix -> v1.0.1 Tag Flow',
          subtitle:
            'Forward-only production recovery workflow on protected main without force-pushes or lost history',
          nodes: [
            {
              id: 'bad-merge',
              label: 'Bad Canary Merge (--no-ff)',
              sublabel: 'Parent 1=main | Parent 2=PR',
              lane: 0,
              badge: 'Incident',
              accent: 'red',
              detail:
                'Broken K8s memory limit & missing readinessProbe lands on protected main via merge commit.',
            },
            {
              id: 'triage-alert',
              label: 'Staging 502 & Exit 137',
              sublabel: 'Canary rollout halted',
              lane: 0,
              badge: 'Detected',
              accent: 'yellow',
              detail:
                'SRE Reviewer spots OOMKilled Exit 137 + missing readinessProbe and blocks further promotion.',
            },
            {
              id: 'safe-revert',
              label: 'git revert -m 1 <sha>',
              sublabel: 'Forward rollback PR',
              lane: 1,
              badge: 'No Force Push',
              accent: 'purple',
              detail:
                'Selects mainline parent 1 to invert the bad merge cleanly while keeping full commit history.',
            },
            {
              id: 'hotfix-pr',
              label: 'Hotfix Branch & Review',
              sublabel: 'Fix probe + 1Gi limit',
              lane: 1,
              badge: 'PR Approved',
              accent: 'blue',
              detail:
                'Teammates review hardened manifest + tests on hotfix/canary-remediation before --no-ff merge.',
            },
            {
              id: 'semver-tag',
              label: 'Annotated Tag v1.0.1',
              sublabel: 'git tag -a v1.0.1 -m ...',
              lane: 2,
              badge: 'Release Tag',
              accent: 'green',
              detail:
                'Pushes immutable annotated SemVer tag recording tagger, timestamp, and verified commit SHA.',
            },
            {
              id: 'postmortem',
              label: 'Blameless POSTMORTEM.md',
              sublabel: 'Timeline + CI prevention',
              lane: 2,
              badge: 'Audit Pass',
              accent: 'green',
              detail:
                'Documents root cause, exact revert/hotfix commits, and new CI schema checks to block repeats.',
            },
          ],
          edges: [
            { from: 'bad-merge', to: 'triage-alert', label: 'Deploy fails', animated: true },
            { from: 'triage-alert', to: 'safe-revert', label: 'Rollback main', animated: true },
            { from: 'safe-revert', to: 'hotfix-pr', label: 'Branch fix', animated: true },
            { from: 'hotfix-pr', to: 'semver-tag', label: 'Merge + Tag', animated: true },
            { from: 'semver-tag', to: 'postmortem', label: 'Publish RCA', animated: true },
            { from: 'bad-merge', to: 'postmortem', label: 'Commit trace', dashed: true },
          ],
          steps: [
            {
              title: '1. Detect Bad Canary Merge Without Force-Pushing',
              activeNodeIds: ['bad-merge', 'triage-alert'],
              activeEdgeIndices: [0],
              caption:
                'When staging probes fail on main, freeze deploys and inspect the two-parent merge commit.',
            },
            {
              title: '2. Roll Back Safely via git revert -m 1',
              activeNodeIds: ['triage-alert', 'safe-revert'],
              activeEdgeIndices: [1],
              caption:
                'Execute `git revert -m 1 <merge-sha>` so main returns cleanly to parent 1 without rewriting history.',
            },
            {
              title: '3. Fix on Dedicated Hotfix Branch & Merge --no-ff',
              activeNodeIds: ['safe-revert', 'hotfix-pr'],
              activeEdgeIndices: [2],
              caption:
                'Land corrected probes, memory bounds, and tests via PR review on a hotfix branch.',
            },
            {
              title: '4. Mint Annotated Release Tag v1.0.1',
              activeNodeIds: ['hotfix-pr', 'semver-tag'],
              activeEdgeIndices: [3],
              caption:
                'Tag the healthy release commit with `git tag -a v1.0.1 -m "..."` and push the tag explicitly.',
            },
            {
              title: '5. Record Blameless Postmortem & Preventive CI Gate',
              activeNodeIds: ['bad-merge', 'semver-tag', 'postmortem'],
              activeEdgeIndices: [4, 5],
              caption:
                'Document timeline, root cause, and CI manifest checks without blaming individuals.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Destructive Force-Reset vs Safe Merge Revert + Hotfix + Annotated SemVer Tag',
          language: 'bash',
          badLabel: 'Rewrites shared main, breaks teammates, and loses incident audit history',
          badCode: `# NEVER do this on shared main!
git checkout main
git reset --hard HEAD~1
git push --force origin main    # Rejected by branch protection & breaks team clones!`,
          goodLabel: 'Forward rollback with -m 1, hotfix PR, and annotated v1.0.1 tag',
          goodCode: `# 1. Safely revert the bad --no-ff merge commit (parent 1 = mainline main)
git switch -c revert/canary-rollback origin/main
git revert -m 1 --no-commit <bad-merge-sha>
git commit -m "revert(canary): rollback broken canary manifest (#2)"
git push -u origin revert/canary-rollback

# 2. After PR merge onto main, land clean hotfix + annotated SemVer tag
git switch -c hotfix/canary-remediation origin/main
# ... add readinessProbe, startupProbe, 1Gi memory limit, tests ...
git commit -m "fix(k8s): add readinessProbe and 1Gi memory limit for scorer"
git push -u origin hotfix/canary-remediation
# After maintainer --no-ff merge to main:
git tag -a v1.0.1 -m "release(v1.0.1): verified probes and memory limits"
git push origin v1.0.1`,
          explanation:
            'Using `revert(canary): ...` satisfies both Conventional Commit linters and `git_audit.py --require-revert`, while `git tag -a v1.0.1` creates an immutable annotated release tag.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Recovering Safely from the Revert-the-Revert Trap',
          summary:
            'If you must re-apply work from a branch whose merge commit was previously reverted, revert the revert commit itself.',
          formula: 'New Feature State = (Reverted Merge Commit) + git revert <revert-commit-sha> + Fixups',
          deepDive: [
            'Simply merging the old branch a second time skips all commits older than the original merge base.',
            'Run `git switch -c feat/reland-canary origin/main && git revert --no-edit <revert-sha>`, add new fix commits on top, and open a clean PR.',
          ],
        },
        {
          title: 'Annotated Tags vs Lightweight Tags in Release Pipelines',
          summary:
            '`git tag v1.0.1` creates only a mutable ref pointer; `git tag -a` stores an immutable Git tag object.',
          deepDive: [
            'Annotated tags store tagger name, email, date, and release message inside the `.git/objects` database, and are required by `git describe` by default (`--tags` excluded).',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-5-5-1',
          question:
            'A broken `--no-ff` merge commit `8f3a2c1` (`Merge: a110b22 c99e410`) landed on protected `main`. What does `git revert -m 1 8f3a2c1` do?',
          codeSnippet: `git show --no-patch 8f3a2c1
# commit 8f3a2c1
# Merge: a110b22 c99e410
# Author: Maintainer <lead@org.local>`,
          options: [
            {
              id: 'a',
              label: 'Deletes `8f3a2c1` from `origin/main` history via `git reset --hard a110b22` so teammates rebase cleanly.',
              explanation:
                'Incorrect: `git revert` never deletes commits or rewrites shared history.',
            },
            {
              id: 'b',
              label: 'Selects parent 2 (`c99e410`) as the desired mainline state and backs out everything committed on `main`.',
              explanation:
                'Incorrect: `-m 1` preserves parent 1 (`a110b22`, `main` prior to the merge) and inverts parent 2 (`c99e410`).',
            },
            {
              id: 'c',
              label: 'Creates a new forward commit restoring parent 1 (`a110b22`) while keeping full audit history.',
              explanation:
                'Correct! `-m 1` selects mainline parent 1 and writes a new forward compensating commit compatible with branch protection.',
            },
            {
              id: 'd',
              label: 'Cherry-picks every commit between `a110b22` and `c99e410` onto an unpushed lightweight release tag.',
              explanation:
                'Incorrect: `git revert -m 1` inverts the merge diff on the current branch without creating tags.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-5-2',
          question:
            'After reverting PR #12 (`8f3a2c1`) on `main`, a developer fixes one line on the original `feat/canary` branch and merges PR #14 into `main`. Why do half the original files stay missing?',
          codeSnippet: `main: ... -- M1(feat/canary) -- R1(revert M1) -- M2(feat/canary + 1-line fix)
# Result: files added earlier on feat/canary are STILL missing on main!`,
          options: [
            {
              id: 'a',
              label: 'Git 3-way merge sees old commits already in `main` ancestors and skips them (revert-the-revert trap).',
              explanation:
                'Correct! Reverting a merge removes its changes from `main` tree, NOT its commit SHAs from `main` history; revert `R1` or rebase onto a fresh branch first.',
            },
            {
              id: 'b',
              label: 'Branch protection discards multi-author diffs whenever `--no-ff` merges touch previously reverted YAML paths.',
              explanation:
                'Incorrect: branch protection enforces PR/check policies, not 3-way merge base calculations.',
            },
            {
              id: 'c',
              label: 'Annotated tag `v1.0.1` pins earlier feature commits read-only in Git object storage across future merges.',
              explanation:
                'Incorrect: annotated tags mark immutable snapshots and never alter 3-way merge ancestry.',
            },
            {
              id: 'd',
              label: '`git revert -m 1` adds reverted filenames automatically into `.git/info/exclude` to prevent accidental re-entry.',
              explanation:
                'Incorrect: `git revert` does not modify ignore rules; the missing files stem from 3-way merge base DAG reachability.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-5-3',
          question:
            'Why is running `git reset --hard HEAD~1 && git push --force origin main` dangerous on a shared repository during an incident?',
          options: [
            {
              id: 'a',
              label: 'Git discards local uncommitted changes and permanently locks Kubernetes pods in `Terminating` state.',
              explanation:
                'Incorrect: Git history rewrites do not lock Kubernetes pods directly.',
            },
            {
              id: 'b',
              label: 'It destroys shared commit SHAs teammates branched from, erases incident audit trails, and fails on protected branches.',
              explanation:
                'Correct! Rewriting shared history breaks teammate clones and risks accidentally re-pushing the deleted commit; always move forward via `git revert`.',
            },
            {
              id: 'c',
              label: '`git reset --hard` strips Conventional Commit headers from previous `v1.0.0` annotated tags without pushing.',
              explanation:
                'Incorrect: existing annotated tags remain untouched unless deleted explicitly; the danger is rewriting `main` commits.',
            },
            {
              id: 'd',
              label: 'Forced pushes automatically revert every open feature branch in `origin` back to parent 1.',
              explanation:
                'Incorrect: open teammate branches still reference the erased commits, causing divergent conflicts on pull/rebase.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-5-4',
          question:
            'After merging PR #1 (`feat/api`), how do you cleanly update a stacked PR #2 (`feat/k8s` originally branched from `feat/api` tip `old_base`) onto updated `origin/main`?',
          options: [
            {
              id: 'a',
              label: 'Run `git reset --hard origin/main` inside `feat/k8s` to drop `feat/api` commits and overwrite Kubernetes manifests.',
              explanation:
                'Incorrect: `reset --hard` deletes the commits created on `feat/k8s` too.',
            },
            {
              id: 'b',
              label: 'Create an annotated tag on `old_base` and merge `feat/k8s` straight to `main` using `git push --force`.',
              explanation:
                'Incorrect: tagging does not replay commits onto `main` and force-pushing `main` violates protection rules.',
            },
            {
              id: 'c',
              label: 'Run `git revert -m 1 old_base` inside `feat/k8s` before pushing the stacked PR branch.',
              explanation:
                'Incorrect: reverting `old_base` would undo the API code instead of re-anchoring `feat/k8s` on top of `origin/main`.',
            },
            {
              id: 'd',
              label: 'Run `git rebase --onto origin/main <old_base> feat/k8s` to replay only `feat/k8s` commits cleanly.',
              explanation:
                'Correct! `rebase --onto` lifts strictly the child branch commits after `old_base` onto updated `origin/main` without replaying squashed/merged base commits.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-5-5',
          question:
            'Which command creates an immutable annotated SemVer release object storing tagger metadata and publishes it to `origin`?',
          options: [
            {
              id: 'a',
              label: '`git tag v1.0.1 && git push origin main` (creates a release ref and pushes tags along with `main`).',
              explanation:
                'Incorrect: omitting `-a` creates a lightweight ref without metadata, and `git push origin main` does not push tags.',
            },
            {
              id: 'b',
              label: '`git branch -f v1.0.1 HEAD && git push --tags` (locks branch pointer `v1.0.1` as an immutable release).',
              explanation:
                'Incorrect: branches are mutable development pointers, not Git tag objects.',
            },
            {
              id: 'c',
              label: '`git commit --amend -m "release v1.0.1" && git push origin main` (stamps tag metadata into commit header).',
              explanation:
                'Incorrect: `--amend` rewrites the commit SHA and creates no tag object.',
            },
            {
              id: 'd',
              label: '`git tag -a v1.0.1 -m "release v1.0.1" && git push origin v1.0.1`',
              explanation:
                'Correct! `-a` creates a full Git tag object in `.git/objects` with tagger, timestamp, and message, and pushing `v1.0.1` publishes it explicitly.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-git-10', 'fc-git-11', 'fc-git-12', 'fc-git-13'],
      relatedDrillIds: ['git-revert-merge-commit'],
      relatedExercisePath: 'capstones/cap-05',
      roleCoreTracks: ['platform-sre', 'mlops', 'data-engineer', 'applied-genai'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'git',
    },
    {
      id: 'ch-5-6',
      actId: 'act-5',
      number: '5.6',
      title: 'Infrastructure as Code (Terraform/OpenTofu), CI/CD Pipelines & K8s Platform Core',
      subtitle:
        'HCL modules, remote state locking & drift, plan/apply gates, K8s Services/Gateway API/NetworkPolicies/RBAC/Secrets/PDBs, Helm/ArgoCD GitOps, and BuildKit+Trivy+Cosign CI/CD',
      estimatedMinutes: 35,
      professions: ['k8s', 'gcp', 'git', 'mlops'],
      intuition: {
        analogy:
          'Managing cloud infrastructure with laptop state files and `:latest` tags is like two builders editing separate blueprints in pencil while trucks drop uninspected crates onto the site -- locked remote state, GitOps reconciliation, signed `@sha256` digests, and PodDisruptionBudgets turn every change into an auditable contract.',
        plainEnglish:
          'Codify infrastructure in modular HCL backed by locked remote Terraform state and PR-reviewed plans, harden Kubernetes clusters with Gateway API, CoreDNS-aware default-deny NetworkPolicies, least-privilege RBAC, and PodDisruptionBudgets, and deliver Trivy-scanned, WIF/OIDC Cosign-signed `@sha256` image digests through pull-based ArgoCD GitOps.',
        keyTermIds: ['terraform-state', 'pod-disruption-budget', 'iam-least-privilege', 'wif', 'docker-dns'],
      },
      painFirst: {
        headline: 'Unlocked Local `terraform.tfstate` Clobbers Prod VPC While Node Upgrade Drains All Pods',
        scenario:
          'Two engineers apply Terraform from laptops using unencrypted local `terraform.tfstate`; a teammate overwrites production Ingress rules while unpinned `:latest` images skip Trivy scans, pods lack a default-deny `NetworkPolicy`, and a routine node maintenance upgrade drains the entire single-zone deployment at once for lack of a `PodDisruptionBudget`.',
        failureCost:
          'Corrupted cloud infrastructure state, lateral container compromise, unverified vulnerable images in production, and avoidable maintenance outages.',
      },
      sections: [
        {
          heading: '1. Terraform / OpenTofu HCL Modules, Remote State Locking & Drift Detection',
          paragraphs: [
            'ClickOps (manual cloud console edits) creates undocumented configuration drift that breaks disaster recovery. Codify networks, clusters, IAM, and buckets in reusable **HCL modules** backed by a versioned, encrypted **remote state backend** (e.g., GCS bucket with object versioning + locking, or S3 + DynamoDB/lockfile) so concurrent CI runs never corrupt `terraform.tfstate`.',
            'Never apply blindly from laptops: PR pipelines run `terraform fmt -check`, `terraform validate`, and `terraform plan -out=tfplan` (plus `tflint`/`checkov` policy checks), posting exact diff summaries on the PR and executing `terraform apply tfplan` only after merge approval. Run scheduled `terraform plan -detailed-exitcode` jobs (`exit 2` signals drift!) to catch console changes early, and remember `terraform.tfstate` stores plaintext outputs/secrets -- restrict state-bucket IAM strictly.',
          ],
          bullets: [
            'Pin `required_version` and provider constraints (`~> 6.0`) plus `.terraform.lock.hcl` in Git.',
            'Separate blast-radius state files (`network/`, `data/`, `app/`) rather than one giant monolithic root state.',
          ],
          takeaway:
            'Use remote locked backends, `.terraform.lock.hcl`, PR-reviewed `plan -out` artifacts, and scheduled drift checks.',
        },
        {
          heading: '2. K8s Platform Core: Services, Gateway API, NetworkPolicies, RBAC, Secrets & PDBs',
          paragraphs: [
            'Cluster networking maps `ClusterIP` (internal DNS `svc.ns.svc.cluster.local`), `LoadBalancer`, and modern **Gateway API** (`Gateway` + `HTTPRoute` replacing fragmented `Ingress` vendor annotations with typed traffic splitting and cross-namespace route policies). Isolate pod-to-pod blast radius with a **default-deny `NetworkPolicy`**, explicitly allowing ONLY required ingress ports AND egress to CoreDNS (`UDP/TCP 53`) plus authorized DB/API endpoints.',
            'Harden cluster boundaries with least-privilege namespace **RBAC** (`Role` + `RoleBinding`, never cluster-wide `cluster-admin`), remember native Kubernetes `Secret` objects are merely **base64-encoded** in `etcd` unless KMS-encrypted and synced via **External Secrets Operator / Secret Manager CSI**, and add **`PodDisruptionBudget` (PDB)** (`minAvailable` or `maxUnavailable` -- never `minAvailable: 1` on `replicas: 1`, which deadlocks node drains!) so voluntary node upgrades keep capacity alive.',
          ],
          bullets: [
            'Forget `UDP/TCP 53` egress inside a default-deny egress `NetworkPolicy` and every pod loses DNS resolution (`kube-dns`).',
            'Prefer `maxUnavailable: 1` or `minAvailable: 1` paired with `replicas >= 2` so node pools drain smoothly.',
          ],
          takeaway:
            'Combine Gateway API routing, DNS-aware default-deny NetworkPolicies, namespace RBAC, external secret stores, and drain-safe PDBs.',
        },
        {
          heading: '3. Helm Charts & Pull-Based ArgoCD GitOps',
          paragraphs: [
            'Parameterize multi-environment Kubernetes manifests (`dev`, `staging`, `prod`) cleanly via **Helm** (`values-prod.yaml`) or Kustomize overlays without duplicating YAML. Instead of giving CI pipelines wide-open cluster credentials to `kubectl apply` from outside ("push-based CD"), run **ArgoCD** inside the cluster to continuously reconcile Git state ("pull-based GitOps").',
            'ArgoCD detects manual `kubectl edit` drift automatically, supports clean sync waves (DB migrations -> Deployments -> smoke tests), and ties every cluster state straight back to a reviewed Git commit SHA.',
          ],
          takeaway:
            'Pull-based ArgoCD + Helm separates CI artifact building from cluster credentials and turns rollback into a Git revert.',
        },
        {
          heading: '4. Hardened Supply-Chain CI/CD: BuildKit -> Trivy -> Cosign -> Digest Promotion',
          paragraphs: [
            'A production CI/CD pipeline builds reproducible images with BuildKit, fails the build on `trivy image --severity HIGH,CRITICAL --exit-code 1`, generates an SBOM, signs the immutable SHA256 digest keyless via **Cosign** (`cosign sign --yes image@sha256:...` backed by GitHub OIDC + Sigstore Rekor), and updates the GitOps manifest with the exact `@sha256:...` digest rather than mutable `:latest` tags.',
            'Admission controllers (Kyverno / Binary Authorization) then verify the Cosign signature before GKE, EKS, or AKS ever schedules a pod.',
          ],
          takeaway:
            'Never deploy mutable `:latest` tags; verify CVEs (`trivy`), sign digests (`cosign`), and promote `@sha256:...` through GitOps PRs.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-5-6-iac-gitops',
          title: 'Terraform Remote State + BuildKit/Trivy/Cosign CI -> ArgoCD & K8s Platform Flow',
          subtitle:
            'Trace PR-gated IaC, keyless image signing, pull-based ArgoCD sync, Gateway API routing, NetworkPolicies, and PDB drain safety',
          nodes: [
            {
              id: 'tf-plan',
              label: 'Terraform Plan / Lock',
              sublabel: 'GCS remote state + drift',
              lane: 0,
              badge: 'IaC',
              gcpService: 'Cloud Storage',
              accent: 'blue',
              detail:
                'Runs fmt/validate/plan against locked remote GCS state; blocks concurrent applies and detects manual console drift.',
            },
            {
              id: 'supply-ci',
              label: 'BuildKit + Trivy + Cosign',
              sublabel: 'Scan CVEs & sign @sha256',
              lane: 0,
              badge: 'CI GATE',
              gcpService: 'ArtifactReg',
              accent: 'purple',
              detail:
                'Builds multi-arch image, rejects HIGH/CRITICAL CVEs, signs digest keyless via OIDC Cosign, and opens GitOps bump PR.',
            },
            {
              id: 'argocd-sync',
              label: 'ArgoCD GitOps Pull',
              sublabel: 'Helm / Kustomize reconcile',
              lane: 1,
              badge: 'GITOPS',
              accent: 'green',
              detail:
                'In-cluster controller pulls signed @sha256 manifests from protected main without exposing cluster admin creds to external CI.',
            },
            {
              id: 'k8s-sec',
              label: 'RBAC, ESO & NetPolicy',
              sublabel: 'Default-deny + DNS 53',
              lane: 1,
              badge: 'ZERO TRUST',
              accent: 'red',
              detail:
                'Restricts namespace RBAC, fetches KMS-backed secrets via External Secrets Operator, and blocks unauthorized east-west traffic.',
            },
            {
              id: 'gateway-api',
              label: 'Gateway API HTTPRoute',
              sublabel: 'TLS + weighted canary',
              lane: 2,
              badge: 'INGRESS',
              gcpService: 'GKE',
              accent: 'orange',
              detail:
                'Terminates TLS and routes weighted percentages cleanly across ClusterIP Services.',
            },
            {
              id: 'pdb-ha',
              label: 'PDB & Multi-Replica Pods',
              sublabel: 'maxUnavailable: 1 drain',
              lane: 2,
              badge: 'HA DRAIN',
              accent: 'green',
              detail:
                'Preserves minimum serving replicas during voluntary node upgrades without deadlocking cluster autoscaling.',
            },
          ],
          edges: [
            { from: 'tf-plan', to: 'argocd-sync', label: 'Provision GKE/EKS/AKS', animated: true },
            { from: 'supply-ci', to: 'argocd-sync', label: 'PR @sha256 digest', animated: true },
            { from: 'argocd-sync', to: 'k8s-sec', label: 'Sync policies & ESO', animated: true },
            { from: 'argocd-sync', to: 'pdb-ha', label: 'Sync Helm release', animated: true },
            { from: 'k8s-sec', to: 'gateway-api', label: 'Permit ingress -> pod', animated: true },
            { from: 'gateway-api', to: 'pdb-ha', label: 'Serve Ready replicas', animated: true },
          ],
          steps: [
            {
              title: '1. Lock Terraform State & Sign Verified Digests',
              activeNodeIds: ['tf-plan', 'supply-ci', 'argocd-sync'],
              activeEdgeIndices: [0, 1],
              caption:
                'Terraform provisions infrastructure via locked remote state while CI scans images with Trivy and signs digests with Cosign.',
            },
            {
              title: '2. Pull-Based ArgoCD Reconciles Signed Manifests',
              activeNodeIds: ['supply-ci', 'argocd-sync', 'k8s-sec'],
              activeEdgeIndices: [1, 2],
              caption:
                'ArgoCD pulls Helm/Kustomize updates from Git, keeping cluster admin credentials inside the cluster.',
            },
            {
              title: '3. Enforce Zero-Trust Networking & External Secrets',
              activeNodeIds: ['argocd-sync', 'k8s-sec', 'gateway-api'],
              activeEdgeIndices: [2, 4],
              caption:
                'Default-deny NetworkPolicies allow only CoreDNS (53) and declared app flows; ESO replaces plaintext base64 Secrets.',
            },
            {
              title: '4. Route Weighted Traffic Over Drain-Safe Replicas',
              activeNodeIds: ['argocd-sync', 'gateway-api', 'pdb-ha'],
              activeEdgeIndices: [3, 5],
              caption:
                'Gateway API HTTPRoutes balance traffic across pods protected by non-deadlocking PodDisruptionBudgets.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Locked Terraform State + DNS-Safe Default-Deny NetworkPolicy + Non-Deadlocking PDB',
          language: 'yaml',
          badLabel: 'Local tfstate, blocks CoreDNS, and PDB deadlocks single-replica drain',
          badCode: `# 1. Terraform: local terraform.tfstate committed or un-locked!
# 2. NetworkPolicy: default-deny egress WITHOUT UDP/TCP 53 -> all DNS lookups hang!
# 3. PDB BUG: minAvailable: 1 on Deployment with replicas: 1 blocks ALL node upgrades!
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: scorer-pdb }
spec:
  minAvailable: 1
  selector: { matchLabels: { app: fraud-scorer } }`,
          goodLabel: 'Remote GCS backend HCL + DNS-aware NetworkPolicy + Drain-safe PDB',
          goodCode: `# infra/backend.tf (HCL):
# terraform {
#   required_version = "~> 1.9"
#   backend "gcs" { bucket = "org-tf-state-prod"; prefix = "platform/app" }
# }
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: scorer-netpol }
spec:
  podSelector: { matchLabels: { app: fraud-scorer } }
  policyTypes: ["Ingress", "Egress"]
  ingress:
    - from: [{ namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: ingress-gw } } }]
      ports: [{ protocol: TCP, port: 8000 }]
  egress:
    - to: [{ namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } } }]
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]  # Allow CoreDNS!
    - to: [{ podSelector: { matchLabels: { app: pgvector } } }]
      ports: [{ protocol: TCP, port: 5432 }]
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: scorer-pdb }
spec:
  maxUnavailable: 1   # Paired with Deployment replicas >= 2 -> safe rolling node drains!
  selector: { matchLabels: { app: fraud-scorer } }`,
          explanation:
            'Using a locked remote backend (`gcs`/`s3`) protects Terraform state from concurrent corruption, opening `UDP/TCP 53` to `kube-system` prevents default-deny NetworkPolicies from breaking service discovery, and pairing `maxUnavailable: 1` with `replicas >= 2` preserves availability without deadlocking node drains.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why `terraform.tfstate` and K8s `Secret` Are Not Encrypted by Default',
          summary:
            'Base64 encoding is obfuscation, and Terraform state persists resource attributes (including generated passwords/tokens) in plaintext JSON.',
          deepDive: [
            'Never commit `terraform.tfstate` or unsealed K8s `Secret` YAML (`echo c2VjcmV0 | base64 -d` exposes plaintext!).',
            'Use GCP Secret Manager + External Secrets Operator (ESO), enable KMS envelope encryption on Kubernetes `etcd`, and restrict remote Terraform state bucket access via least-privilege IAM.',
          ],
        },
        {
          title: 'Gateway API vs Legacy Ingress & PDB Drain Deadlocks',
          summary:
            'Gateway API standardizes role-oriented traffic splitting cleanly while misconfigured PDBs freeze cluster maintenance.',
          deepDive: [
            'With Gateway API, platform teams own `Gateway` (TLS/listeners) while app teams own `HTTPRoute` weights (`90/10` canary splits) without vendor annotation sprawl.',
            'Setting `PodDisruptionBudget minAvailable: 1` on a 1-replica Deployment leaves `0` allowed disruptions -- `kubectl drain` hangs forever during GKE/EKS/AKS node upgrades.',
          ],
        },
      ],
      gcpNotes: {
        services: ['GKE / Cloud Run', 'Artifact Registry', 'Secret Manager', 'Cloud Storage (Terraform State)', 'Cloud Deploy / ArgoCD'],
        pattern:
          'Manage GCP VPC/IAM/GKE modules with Terraform/OpenTofu backed by a versioned GCS bucket (`backend "gcs"`), build/scan/sign digests in CI (`BuildKit + Trivy + Cosign`), and reconcile Helm charts into GKE via ArgoCD.',
        creditGuardrail:
          'Protect both your $10/mo GDP recurring credits (`us-central1`) and $300 Trial: run `terraform fmt`/`validate`/`plan` offline and in CI ($0), use `INGRESS_TRAFFIC_ALL` + IAM invoker instead of paid `$18+/mo` Load Balancers or `$15-$36/mo` NAT gateways, and always verify zero idle resources with `teardown_lab.sh` + `cloud_audit.py`.',
        cloudCrosswalk: {
          aws: 'Amazon EKS (Gateway API / AWS Load Balancer Controller, IRSA / EKS Pod Identity, AWS Secrets Manager CSI) + Terraform S3+DynamoDB/lockfile backend + ECR + Cosign',
          azure: 'Azure AKS (Application Gateway for Containers / Gateway API, Entra Workload ID, Azure Key Vault CSI) + Terraform AzureRM Blob backend + ACR + Notation/Cosign',
          altDataStack: 'OpenTofu + GCS/S3 backend + BuildKit + Trivy + Cosign + Helm + ArgoCD + External Secrets Operator + Kyverno',
        },
      },
      quiz: [
        {
          id: 'q-5-6-1',
          question:
            'During a Kubernetes node pool upgrade, `kubectl drain` hangs indefinitely on namespace `prod`. Inspect the manifests below -- what causes the deadlock?',
          codeSnippet: `kind: Deployment
spec:
  replicas: 1
  template: { metadata: { labels: { app: billing-api } } }
---
kind: PodDisruptionBudget
spec:
  minAvailable: 1
  selector: { matchLabels: { app: billing-api } }`,
          options: [
            {
              id: 'a',
              label: '`kubectl drain` requires `Gateway API HTTPRoute` weights to be set to `0` before evicting any `ClusterIP` pod.',
              explanation:
                'Incorrect: drains respect `PodDisruptionBudget` eviction budgets rather than `HTTPRoute` weights.',
            },
            {
              id: 'b',
              label: '`replicas: 1` with `minAvailable: 1` leaves zero allowed voluntary disruptions, blocking pod eviction.',
              explanation:
                'Correct! Evicting the sole replica would drop available pods to `0 < 1`; fix by running `replicas >= 2` with `maxUnavailable: 1` (or `minAvailable: 1`).',
            },
            {
              id: 'c',
              label: 'Kubernetes rejects `PodDisruptionBudget` objects whenever `selector.matchLabels` lacks a `release` label.',
              explanation:
                'Incorrect: any matching selector label works; the deadlock comes from zero disruption headroom.',
            },
            {
              id: 'd',
              label: 'ArgoCD continuously recreates evicted Pods on the cordoned node before `kube-scheduler` runs.',
              explanation:
                'Incorrect: cordoned nodes (`SchedulingDisabled`) never receive new pods; the Eviction API itself rejects eviction with HTTP 429.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-6-2',
          question:
            'Right after applying this default-deny `NetworkPolicy`, the ML API pod can no longer connect to `pgvector.data.svc.cluster.local:5432` and logs `Temporary failure in name resolution`. Why?',
          codeSnippet: `kind: NetworkPolicy
spec:
  podSelector: { matchLabels: { app: fraud-scorer } }
  policyTypes: ["Egress"]
  egress:
    - to: [{ podSelector: { matchLabels: { app: pgvector } } }]
      ports: [{ protocol: TCP, port: 5432 }]`,
          options: [
            {
              id: 'a',
              label: 'PostgreSQL requires `UDP 5432` as well as `TCP 5432` when Kubernetes `NetworkPolicy` egress rules are active.',
              explanation:
                'Incorrect: PostgreSQL communicates strictly over `TCP 5432`.',
            },
            {
              id: 'b',
              label: '`NetworkPolicy` blocks `ClusterIP` traffic unless `ClusterRole` RBAC grants network `get` permissions.',
              explanation:
                'Incorrect: Kubernetes API RBAC governs control-plane objects, not dataplane packet filtering.',
            },
            {
              id: 'c',
              label: 'Gateway API strips DNS SRV records from `etcd` whenever `policyTypes: ["Egress"]` is applied without Ingress.',
              explanation:
                'Incorrect: `etcd` and Gateway API do not alter pod DNS resolution paths.',
            },
            {
              id: 'd',
              label: 'Default-deny egress dropped CoreDNS traffic; explicitly permit `UDP/TCP 53` egress to `kube-system`.',
              explanation:
                'Correct! Once any egress `NetworkPolicy` selects a pod, ALL unlisted egress -- including DNS queries to CoreDNS port 53 -- is blocked.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-6-3',
          question:
            'Why must teams avoid committing local `terraform.tfstate` to Git and instead configure a locked remote backend (e.g., GCS or S3 + lock) with `plan -out` CI gates?',
          options: [
            {
              id: 'a',
              label: '`terraform.tfstate` holds plaintext secrets and concurrent local applies race without state locking.',
              explanation:
                'Correct! State files often contain generated tokens/passwords in plain JSON, and remote locking prevents parallel runs from corrupting cloud state.',
            },
            {
              id: 'b',
              label: 'OpenTofu and Terraform refuse to parse `.hcl` modules unless state files live inside the Git repo root.',
              explanation:
                'Incorrect: Terraform explicitly expects remote backends and `.gitignore` exclusions for local state files.',
            },
            {
              id: 'c',
              label: 'Remote backends automatically encrypt all Kubernetes `Secret` manifests inside `etcd` with KMS keys.',
              explanation:
                'Incorrect: Terraform remote state secures IaC state; Kubernetes `etcd` KMS encryption and External Secrets Operator handle cluster secrets.',
            },
            {
              id: 'd',
              label: 'Passing `terraform plan -out=tfplan` disables drift detection during scheduled `detailed-exitcode` runs.',
              explanation:
                'Incorrect: `plan -out` ensures `apply` executes the exact reviewed diff, while `plan -detailed-exitcode` catches manual drift.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-6-4',
          question:
            'How does pull-based ArgoCD GitOps paired with BuildKit + Trivy + Cosign harden production deployments compared to `kubectl apply` from CI with `:latest`?',
          options: [
            {
              id: 'a',
              label: 'Pull-based ArgoCD converts mutable `:latest` tags into static Kubernetes `Secret` keys inside Helm charts.',
              explanation:
                'Incorrect: secure pipelines promote immutable `@sha256:...` digests rather than `:latest` tags.',
            },
            {
              id: 'b',
              label: 'It eliminates the need for `Trivy` CVE scanning because Cosign signatures automatically patch OS packages.',
              explanation:
                'Incorrect: Cosign attests provenance; `Trivy` explicitly scans layers to block HIGH/CRITICAL CVEs before signing.',
            },
            {
              id: 'c',
              label: 'External CI needs no cluster admin creds, CVEs fail upfront, and ArgoCD syncs Cosign-verified `@sha256` digests.',
              explanation:
                'Correct! Separating build/scan/sign CI from in-cluster GitOps keeps cluster credentials internal, enforces CVE gates, and makes rollbacks Git commits.',
            },
            {
              id: 'd',
              label: 'Using Helm `values.yaml` disables Kubernetes namespace RBAC restrictions so ArgoCD deploys across all clouds.',
              explanation:
                'Incorrect: ArgoCD enforces project/namespace RBAC boundaries rather than disabling them.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-6-5',
          question:
            'What architectural misconception catches engineers who treat standard Kubernetes `Secret` manifests in Git as encrypted storage?',
          options: [
            {
              id: 'a',
              label: 'Kubernetes `Secret` YAML uses reversible base64 encoding; sync real secrets via External Secrets Operator + KMS.',
              explanation:
                'Correct! Anyone with `base64 -d` or Git read access reads raw `Secret` values; keep secrets in Cloud Secret Manager / Vault and inject via ESO/CSI.',
            },
            {
              id: 'b',
              label: 'Kubernetes `Secret` resources cannot be mounted inside containers that set `readOnlyRootFilesystem: true`.',
              explanation:
                'Incorrect: Secret volumes mount read-only cleanly regardless of container rootfs settings.',
            },
            {
              id: 'c',
              label: '`RoleBinding` grants cross-cluster access to `Secret` objects across every namespace automatically.',
              explanation:
                'Incorrect: `RoleBinding` is namespace-scoped; `ClusterRoleBinding` grants cluster-wide scope.',
            },
            {
              id: 'd',
              label: 'Gateway API rejects TLS `Secret` certificates unless base64 strings are double-encoded in Terraform HCL.',
              explanation:
                'Incorrect: Gateway API expects standard Kubernetes TLS Secrets (ideally managed by cert-manager or ESO).',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-k8s-07', 'fc-k8s-08', 'fc-k8s-12', 'fc-k8s-14', 'fc-gcp-14'],
      relatedDrillIds: [
        'iac-terraform-state-lock',
        'k8s-networkpolicy-dns-drop',
        'k8s-missing-readiness-502',
        'gcp-iam-overprivileged-sa',
      ],
      relatedExercisePath: 'exercises/iac',
      relatedIncidentPaths: ['incidents/inc-07-iac-wif-drift'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'gcp',
    },
    {
      id: 'ch-5-7',
      actId: 'act-5',
      number: '5.7',
      title: 'Cloud Networking, VPC/CIDR, Private Service Connect, DNS & KMS Secrets',
      subtitle:
        'VPC subnet CIDR design, Private Service Connect vs Cloud NAT egress traps, split-horizon DNS, L4/L7 TLS/mTLS & cert-manager, and KMS/CMEK envelope encryption & secret rotation',
      estimatedMinutes: 35,
      professions: ['gcp', 'k8s', 'systems', 'mlops'],
      intuition: {
        analogy:
          'VPC Peering is a direct bridge between two islands -- crossing a middle island does not connect the outer two -- while KMS envelope encryption puts heavy cargo in a fast local safe (DEK) and locks only the tiny safe key inside the cloud vault (CMEK).',
        plainEnglish:
          'Plan non-overlapping VPC CIDR ranges (`2^(32-prefix) - 4` usable GCP IPs), bridge multi-VPC services via Private Service Connect instead of assuming transitive peering, lower pod `ndots:2` and automate TLS/mTLS with `cert-manager`, wrap local AES DEKs with Cloud KMS CMEK under its 64 KiB cap, and protect FinOps budgets by serving Cloud Run via IAM without idle `$18+/mo` load balancers or NAT gateways.',
        keyTermIds: ['vpc-cidr', 'private-service-connect', 'cmek', 'tls', 'finops', 'cloud-run'],
      },
      painFirst: {
        headline: 'Hub-Spoke VPC Peering Drops DB Packets While Unused NAT & Load Balancer Burn $54/mo',
        scenario:
          'An engineer sets up hub-spoke VPC Peering (`ml-app <-> hub <-> db-vpc`), deploys an internal Load Balancer (`$18+/mo`) plus Cloud NAT (`$35/mo` at 80 VMs -> SNAT port exhaustion!), hardcodes DB passwords inside Terraform variables, and leaves Kubernetes pods running 6 CoreDNS lookups per external hostname due to `ndots:5`.',
        failureCost:
          'Unreachable cross-VPC databases, `NAT_ALLOCATION_FAILED` connection drops, drained `$10/mo` GCP credits in days, and exposed plaintext state secrets.',
      },
      sections: [
        {
          heading: '1. VPC Subnet CIDR Design & Non-Transitive VPC Peering Traps',
          paragraphs: [
            'Cloud VPCs are global logical networks spanning regional subnets. Always size primary and secondary alias CIDR blocks upfront without RFC1918 overlaps (`10.x`, `172.16.x`, `192.168.x`): on GCP VPC subnets, 4 IP addresses per range are reserved (`network`, `default gateway`, `second-to-last reserved`, `broadcast`), leaving `2^(32 - prefix) - 4` usable hosts (`252` hosts on a `/24`, `4,092` on a `/20`). GKE VPC-native clusters require distinct non-overlapping primary node CIDRs plus secondary Pod (`/17` or `/19`) and Service (`/22`) alias ranges.',
            'Critical routing invariant: **VPC Peering is strictly non-transitive**! Peering `ml-app-vpc <-> hub-vpc` and `hub-vpc <-> db-vpc` does NOT allow packets from `ml-app-vpc` to cross `hub-vpc` into `db-vpc`. Connect multi-hop producer/consumer workloads cleanly with **Private Service Connect (PSC)** endpoints (publishing a service across disjoint or even overlapping CIDRs without transitive peering routing tables).',
          ],
          bullets: [
            'Plan `/20` regional subnets (`4,092` usable IPs) per environment tier so later GKE scaling never collides with peer CIDRs.',
            'Use Private Service Connect for managed/internal Postgres, Redis, and cross-VPC APIs instead of daisy-chaining VPC Peering.',
          ],
          takeaway:
            'Budget non-overlapping GKE Pod/Service secondary CIDRs upfront and bridge multi-VPC services with Private Service Connect rather than transitive peering assumptions.',
        },
        {
          heading: '2. Private Service Connect vs Cloud NAT Exhaustion & $10/mo FinOps',
          paragraphs: [
            'When private VMs without public IPs call external APIs through Cloud NAT, each static NAT IP supplies **`64,512` SNAT ports** (ports `1024..65535`). With static `min_ports_per_vm = 1,024`, one IP supports at most `floor(64,512 / 1,024) = 63` VMs! Scaling to `80` VMs demands `81,920` ports, triggering `NAT_ALLOCATION_FAILED` errors unless Dynamic Port Allocation or additional NAT IPs are provisioned; meanwhile Google API traffic (GCS, Artifact Registry, Secret Manager) should bypass NAT via **Private Google Access (PGA)** at `$0`.',
            'On frugal **`$10/mo` GDP** or **`$300 Trial`** accounts, networking add-ons are silent budget killers: an HTTP(S)/Internal Cloud Load Balancer costs `~$18+/mo` minimum forwarding rule + proxy hours, and a Cloud NAT gateway or Serverless VPC Access Connector costs `~$14-$36+/mo` idle! For Cloud Run inference, configure `INGRESS_TRAFFIC_ALL` + strict IAM `roles/run.invoker` (`$0` idle, zero paid LB, zero VPC connector) and verify ephemeral GKE `ClusterIP` services locally via `kubectl port-forward`.',
          ],
          takeaway:
            'Enable Private Google Access (`$0`) for GCP APIs, use Dynamic Port Allocation on NAT at scale, and skip `$18/mo` LBs + `$15-$36/mo` VPC Connectors on `$10/mo` Cloud Run labs.',
        },
        {
          heading: '3. Split-Horizon DNS, CoreDNS `ndots:5` & L4/L7 TLS/mTLS (cert-manager)',
          paragraphs: [
            'Split-horizon DNS resolves the same hostname (such as `db.internal.corp`) to RFC1918 private IPs inside Cloud DNS Private Zones while keeping public zones isolated or unadvertised. Inside Kubernetes, pods inherit `/etc/resolv.conf` with **`options ndots:5`**: looking up `api.stripe.com` (only 2 dots `< 5`) fires queries against `api.stripe.com.ns.svc.cluster.local`, `.svc.cluster.local`, `.cluster.local`, and GCP internal zones BEFORE querying external DNS! Fix excessive CoreDNS QPS by setting `dnsConfig: options: [{ name: ndots, value: "2" }]` or trailing dots (`api.stripe.com.`).',
            'Separate **L4 TCP pass-through TLS** (preserves client IP and end-to-end mTLS directly to backend pods) from **L7 HTTP(S) termination** (required for path/header routing, Canary weights, WAF, and `X-Forwarded-For`). Automate internal zero-trust **mTLS** and public ACME certificates cleanly inside Kubernetes using **`cert-manager`** issuers rather than manually rotating static PEM Secrets.',
          ],
          takeaway:
            'Lower `ndots:2` on egress-heavy pods to cut CoreDNS amplification, choose L7 vs L4 TLS intentionally, and automate TLS/mTLS rotation with `cert-manager`.',
        },
        {
          heading: '4. KMS / CMEK Envelope Encryption & Zero-Downtime Secret Rotation',
          paragraphs: [
            'Cloud KMS enforces a strict **`64 KiB` plaintext payload limit** per `encrypt` call because HSM keys are designed for key wrapping, not bulk data streaming. Production pipelines use **envelope encryption**: generate a fresh local 256-bit Data Encryption Key (DEK) to encrypt multi-GB Parquet/checkpoint files via AES-256-GCM, call KMS **Customer-Managed Encryption Keys (CMEK/KEK)** solely to wrap that 32-byte DEK, and store `(wrapped_dek, ciphertext)` together.',
            'Never hardcode API tokens or DB passwords in Terraform `.tfvars` or `terraform.tfstate` (which stores attributes in plaintext JSON!). Create only the empty Secret Manager resource shell in HCL (`google_secret_manager_secret`), inject values out-of-band via `gcloud secrets versions add`, stay within **`<= 6` active secret versions** (GCP Always Free tier), and rotate with zero downtime using dual-active staging: (1) add version N+1, (2) verify workloads read `latest` or dual-accept both N and N+1, (3) disable/destroy version N only after rollout completes.',
          ],
          takeaway:
            'Wrap local DEKs with KMS/CMEK under its 64 KiB cap, keep Secret Manager payloads out of `terraform.tfstate`, and rotate secrets with overlapping active versions.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-5-7-vpc-psc-kms',
          title: 'Private Service Connect, Split-Horizon DNS, Cloud Run IAM & KMS Envelope Encryption Flow',
          subtitle:
            'Zero-LB Cloud Run ingress, non-transitive VPC avoidance via PSC, CoreDNS ndots:2, and DEK/KEK envelope encryption',
          nodes: [
            {
              id: 'iam-caller',
              label: 'Authenticated Client',
              sublabel: 'OIDC JWT -> run.invoker',
              lane: 0,
              badge: 'Zero LB ($0)',
              gcpService: 'Cloud IAM',
              accent: 'blue',
              detail:
                'Presents signed OIDC identity token directly to Cloud Run *.run.app HTTPS endpoint without needing an $18/mo Cloud LB.',
            },
            {
              id: 'split-dns',
              label: 'Split DNS & ndots:2',
              sublabel: 'Private zone / CoreDNS',
              lane: 0,
              badge: 'DNS Guard',
              gcpService: 'Cloud DNS',
              accent: 'yellow',
              detail:
                'Resolves internal service domains to private PSC IPs and stops ndots:5 external search amplification.',
            },
            {
              id: 'psc-bridge',
              label: 'Private Service Connect',
              sublabel: 'Bypasses non-transitive peer',
              lane: 1,
              badge: 'Private L4',
              gcpService: 'VPC / PSC',
              accent: 'purple',
              detail:
                'Exposes producer Postgres/Redis safely into consumer VPC without NAT egress charges or CIDR overlap collisions.',
            },
            {
              id: 'pga-nat',
              label: 'Private Google Access',
              sublabel: '0 NAT ports for GCP APIs',
              lane: 1,
              badge: '0 SNAT Burn',
              gcpService: 'Cloud NAT',
              accent: 'green',
              detail:
                'Routes Artifact Registry, GCS, and Secret Manager calls over internal Google backbone avoiding 64,512-port NAT exhaustion.',
            },
            {
              id: 'secret-rot',
              label: 'Secret Manager (<=6 ver)',
              sublabel: 'Out-of-band dual rotation',
              lane: 2,
              badge: 'Always Free',
              gcpService: 'Secret Mgr',
              accent: 'orange',
              detail:
                'Terraform provisions only the secret shell + accessor IAM while apps read rotating versions cleanly at runtime.',
            },
            {
              id: 'kms-cmek',
              label: 'KMS / CMEK Envelope',
              sublabel: 'Wrap 256-bit DEK (<64KiB)',
              lane: 2,
              badge: 'CMEK Lock',
              gcpService: 'Cloud KMS',
              accent: 'green',
              detail:
                'Local AES-GCM DEK encrypts bulk model/data objects while Cloud KMS Hardware/Software KEK wraps only the DEK.',
            },
          ],
          edges: [
            { from: 'iam-caller', to: 'split-dns', label: 'Resolve HTTPS', animated: true },
            { from: 'split-dns', to: 'psc-bridge', label: 'Internal VIP', animated: true },
            { from: 'psc-bridge', to: 'pga-nat', label: 'GCP APIs -> PGA', dashed: true },
            { from: 'pga-nat', to: 'secret-rot', label: 'Fetch secret v2', animated: true },
            { from: 'secret-rot', to: 'kms-cmek', label: 'Unwrap DEK', animated: true },
            { from: 'iam-caller', to: 'kms-cmek', label: 'Audit trail', dashed: true },
          ],
          steps: [
            {
              title: '1. Authenticate Direct Cloud Run Ingress Without Paid LBs',
              activeNodeIds: ['iam-caller', 'split-dns'],
              activeEdgeIndices: [0],
              caption:
                'Clients authenticate via IAM `roles/run.invoker` over managed HTTPS while `ndots:2` keeps DNS resolution fast.',
            },
            {
              title: '2. Bridge VPCs Safely With Private Service Connect',
              activeNodeIds: ['split-dns', 'psc-bridge'],
              activeEdgeIndices: [1],
              caption:
                'Private Service Connect connects disjoint consumer and producer VPCs directly without multi-hop VPC peering failures.',
            },
            {
              title: '3. Offload GCP API Egress to Private Google Access',
              activeNodeIds: ['psc-bridge', 'pga-nat', 'secret-rot'],
              activeEdgeIndices: [2, 3],
              caption:
                'PGA keeps Artifact Registry and Secret Manager traffic off Cloud NAT SNAT pools, preventing 64,512-port exhaustion.',
            },
            {
              title: '4. Rotate Secrets Out-of-Band & Wrap DEKs With KMS/CMEK',
              activeNodeIds: ['iam-caller', 'secret-rot', 'kms-cmek'],
              activeEdgeIndices: [4, 5],
              caption:
                'Keep secret payloads out of Terraform state and wrap local 256-bit DEKs inside KMS under its 64 KiB cap.',
            },
          ],
        },
        {
          kind: 'embedded-sim',
          id: 'vis-5-7-gcp-net-iam',
          simId: 'gcp-net-iam',
          title: 'Interactive GCP Networking, PSC, Ingress & IAM Sandbox',
          subtitle:
            'Open Git & Cloud Lab to test VPC/PSC/NAT topologies, Cloud Run ingress FinOps ($10/mo GDP), and IAM least-privilege bindings interactively',
          targetTrack: 'git-cloud',
        },
      ],
      codeComparisons: [
        {
          title: '$54/mo LB + NAT Blowup & Non-Transitive Peering vs Zero-LB IAM Ingress & Private Service Connect',
          language: 'hcl',
          badLabel: 'Multi-hop peering fails, fixed NAT/LB burn $10/mo GDP, internal LB requires paid rule',
          badCode: `# BUG 1: Hub-spoke peering A<->B and B<->C does NOT route A->C!
# BUG 2: Static NAT min_ports_per_vm=1024 exhausts 1 NAT IP (64,512 ports) at >63 VMs + burns ~$35/mo!
# BUG 3: INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER requires an $18+/mo forwarding rule!
resource "google_cloud_run_v2_service" "ml_api" {
  name     = "ml-api"
  location = "us-central1"
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
  template {
    vpc_access {
      connector = google_vpc_access_connector.expensive.id  # +$14-$36/mo idle!
      egress    = "ALL_TRAFFIC"
    }
  }
}`,
          goodLabel: 'Zero-LB IAM Invoker Cloud Run + PSC + Dynamic Cloud NAT / Private Google Access',
          goodCode: `resource "google_compute_subnetwork" "app_subnet" {
  name                     = "app-us-central1"
  ip_cidr_range            = "10.20.0.0/20"   # 4,092 usable host IPs
  region                   = "us-central1"
  network                  = google_compute_network.vpc.id
  private_ip_google_access = true             # Reach GCS/AR/Secret Mgr at $0 without NAT!
}

resource "google_compute_router_nat" "nat" {
  name                               = "app-nat"
  router                             = google_compute_router.router.name
  region                             = "us-central1"
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
  enable_dynamic_port_allocation     = true   # Scales SNAT ports past static 1024 caps safely
}

# Frugal $0-idle Cloud Run v2 API (zero $18/mo LB, zero $15-$36/mo VPC Connector):
resource "google_cloud_run_v2_service" "ml_api" {
  name     = "ml-api"
  location = "us-central1"
  ingress  = "INGRESS_TRAFFIC_ALL"            # Secured by IAM roles/run.invoker below!
  template {
    scaling { min_instance_count = 0; max_instance_count = 3 }
  }
}`,
          explanation:
            'Enabling `private_ip_google_access = true` routes GCP API calls without burning NAT SNAT ports, `enable_dynamic_port_allocation = true` avoids static 64,512-port exhaustion on VMs, and pairing `INGRESS_TRAFFIC_ALL` with strict IAM `roles/run.invoker` eliminates both the `$18+/mo` Cloud Load Balancer and `$14-$36/mo` Serverless VPC Connector on `$10/mo` budgets.',
        },
        {
          title: 'Hardcoded Terraform Secrets vs Secret Manager Shell + KMS/CMEK Envelope Encryption',
          language: 'hcl',
          badLabel: 'Leaks secret value straight into terraform.tfstate plaintext JSON',
          badCode: `# DANGER: Plaintext "super-secret-salt" persists inside terraform.tfstate!
resource "google_secret_manager_secret_version" "bad_secret" {
  secret      = google_secret_manager_secret.api_salt.id
  secret_data = var.raw_api_salt  # Recorded verbatim in remote/local tfstate!
}`,
          goodLabel: 'Provision Secret Shell + CMEK KMS Key + Out-of-Band Dual-Version Rotation',
          goodCode: `resource "google_kms_key_ring" "ml_ring" {
  name     = "beelzebub-ml-ring"
  location = "us-central1"
}

resource "google_kms_crypto_key" "cmek" {
  name            = "ml-artifacts-cmek"
  key_ring        = google_kms_key_ring.ml_ring.id
  rotation_period = "7776000s" # 90-day automatic KEK rotation (wraps local 256-bit DEKs)
}

# Create ONLY the secret container in Terraform; populate <= 6 versions out-of-band via CLI!
resource "google_secret_manager_secret" "api_salt" {
  secret_id = "lab03-model-api-salt"
  replication { auto {} }
}

resource "google_secret_manager_secret_iam_member" "runtime_accessor" {
  secret_id = google_secret_manager_secret.api_salt.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:\${google_service_account.ml_runtime.email}"
}
# Out-of-band rotation:
# 1) printf '%s' "$NEW_SALT" | gcloud secrets versions add lab03-model-api-salt --data-file=-
# 2) Roll pods / verify new version -> 3) gcloud secrets versions disable <OLD_VER> --secret=lab03-model-api-salt`,
          explanation:
            'Creating only `google_secret_manager_secret` + IAM accessor in Terraform keeps secret bytes completely out of `terraform.tfstate`, staying `<= 6` active versions stays inside GCP Always Free Secret Manager quotas, and rotating KMS CMEKs every 90 days automatically wraps new local DEKs without re-encrypting multi-GB buckets inline.',
        },
      ],
      internalsCallouts: [
        {
          title: 'GCP Subnet CIDR Math, GKE Alias Ranges & Cloud NAT 64,512 SNAT Port Ceiling',
          summary:
            'Every GCP subnet reserves 4 IPs, and each NAT external IP caps outbound SNAT connections at 64,512 ports.',
          formula: 'Usable Subnet IPs = 2^(32 - mask) - 4  |  Max Static NAT VMs = floor(64,512 * num_nat_ips / min_ports_per_vm)',
          deepDive: [
            'A `/24` GCP subnet provides `256 - 4 = 252` usable IPs (`x.x.x.0` network, `.1` default gateway, `.254` reserved, `.255` broadcast); GKE Autopilot pods also draw from secondary `/17` or `/19` Pod alias ranges (2 IPs per Pod minimum or `/24` per Standard node).',
            'Each NAT IP exposes ports `1024..65535 = 64,512` SNAT slots per destination `(ip, port, proto)` tuple. With static `min_ports_per_vm = 1,024`, `1` IP saturates at `63` VMs (`63 * 1,024 = 64,512`), failing VM #64 onward (`NAT_ALLOCATION_FAILED`) unless `enable_dynamic_port_allocation` or multiple NAT IPs are enabled.',
          ],
        },
        {
          title: 'KMS Envelope Encryption (64 KiB Cap) & Dual-Active Secret Rotation Lifecycle',
          summary:
            'HSM/KMS encrypts small 32-byte DEKs quickly while local symmetric AES-256-GCM handles gigabyte payloads.',
          formula: 'Encrypt(Data) = AES_GCM(DEK, Data) + KMS_Wrap(KEK_CMEK, DEK)   [KMS API limit <= 64 KiB]',
          deepDive: [
            'Sending >64 KiB directly to `gcloud kms encrypt` or Cloud KMS APIs rejects with `InvalidArgument`; wrapping only a 32-byte DEK keeps KMS calls tiny, fast, and cheap (`$0.03` per 10k ops, `$0.06/key/month` active version).',
            'Never destroy the active secret version before consumers pick up version `N+1`! Keep version `N` enabled during rollout, verify workers reload `N+1`, then `disable` (recoverable) before `destroy`.',
          ],
        },
      ],
      gcpNotes: {
        services: ['VPC / Private Service Connect', 'Cloud DNS', 'Cloud NAT', 'Cloud KMS', 'Secret Manager'],
        pattern:
          'Design non-overlapping regional `/20` VPCs in `us-central1` with Private Google Access (`$0`), expose cross-VPC databases over Private Service Connect, secure Cloud Run via `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker`, and keep secret values out of Terraform state using Secret Manager (`<= 6` versions) + CMEK.',
        creditGuardrail:
          'CRITICAL $10/mo GDP & $300 TRIAL FINOPS RULE: Avoid provisioning idle `$18+/mo` HTTP(S)/Internal Cloud Load Balancers and `$14-$36+/mo` Cloud NAT / Serverless VPC Access Connectors on `$10/mo` budgets! Use Cloud Run `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker` (`$0` idle), Private Google Access (`$0`), and `<= 6` active Secret Manager versions in `us-central1`.',
        cloudCrosswalk: {
          aws: 'AWS VPC + PrivateLink (Endpoint Services) + NAT Gateway + Route 53 Private Hosted Zones + AWS KMS Envelope Encryption + Secrets Manager',
          azure: 'Azure VNet + Azure Private Link + Azure NAT Gateway + Private DNS Zones + Azure Key Vault (HSM/KMS + Secrets)',
          altDataStack: 'Cilium / Calico eBPF CNI + CoreDNS (`ndots:2`) + Envoy L7/mTLS + cert-manager + HashiCorp Vault Transit',
        },
      },
      quiz: [
        {
          id: 'q-5-7-1',
          question:
            'Review the GCP VPC peering setup below. Why do batch workers in `app-vpc` time out reaching PostgreSQL in `db-vpc` even though both peerings report `ACTIVE`?',
          codeSnippet: `# Peering 1 (ACTIVE): app-vpc (10.10.0.0/20) <---> hub-vpc (10.20.0.0/20)
# Peering 2 (ACTIVE): hub-vpc (10.20.0.0/20) <---> db-vpc  (10.30.0.0/20)
# Worker in 10.10.0.14 -> psql 10.30.0.12:5432 -> Connection timed out`,
          options: [
            {
              id: 'a',
              label: 'VPC Peering enforces symmetric stateful firewalls that block TCP 5432 unless a Cloud NAT gateway translates private RFC1918 hops.',
              explanation:
                'Incorrect: Cloud NAT handles outbound public internet SNAT, not internal private RFC1918 peering routing.',
            },
            {
              id: 'b',
              label: 'VPC Peering is non-transitive (`app-vpc` cannot reach `db-vpc` via `hub-vpc`); use direct peering or Private Service Connect.',
              explanation:
                'Correct! VPC Peering never forwards traffic across two hops; publish `db-vpc` via Private Service Connect (PSC) or peer `app-vpc <-> db-vpc` directly.',
            },
            {
              id: 'c',
              label: 'Using `/24` primary CIDRs reserves `251` usable IPs for `app-vpc` and causes BGP route collisions even when subnet ranges are disjoint.',
              explanation:
                'Incorrect: disjoint `/20` or `/24` ranges do not collide, and a GCP `/24` leaves `252` (`256 - 4`) usable IPs.',
            },
            {
              id: 'd',
              label: 'GKE Autopilot clusters reject traffic over peered VPCs unless `INGRESS_TRAFFIC_ALL` and external static NAT IPs are attached to pods.',
              explanation:
                'Incorrect: `INGRESS_TRAFFIC_ALL` is a Cloud Run ingress setting and has nothing to do with VPC Peering transitivity.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-7-2',
          question:
            'When an autoscaling Compute Engine pool grows from 55 to 80 VMs behind the Cloud NAT configuration below, outbound HTTPS requests begin failing with `NAT_ALLOCATION_FAILED`. Why?',
          codeSnippet: `nat_ip_count     = 1      # 64,512 usable SNAT ports total
min_ports_per_vm = 1024   # Static port allocation (no dynamic allocation)
active_vms       = 80     # 80 * 1,024 = 81,920 ports needed`,
          options: [
            {
              id: 'a',
              label: 'Each Cloud NAT gateway reserves `1,024` static public IPs automatically, failing only when regional project quota drops below `100`.',
              explanation:
                'Incorrect: `min_ports_per_vm` reserves TCP/UDP source ports on the configured `nat_ip_count = 1` IP, not extra external IPs.',
            },
            {
              id: 'b',
              label: 'Dynamic SNAT port allocation limits Cloud NAT to `16` concurrent TCP sockets per VPC subnet regardless of `min_ports_per_vm`.',
              explanation:
                'Incorrect: dynamic port allocation adjusts ports up and down per VM to pack more VMs cleanly into 64,512 ports.',
            },
            {
              id: 'c',
              label: 'One NAT IP offers `64,512` SNAT ports (`64,512 / 1,024 = 63` VMs max); `80` VMs exhaust ports and drop connections.',
              explanation:
                'Correct! Enable `enable_dynamic_port_allocation = true` (or add a second NAT IP) and turn on Private Google Access for GCP APIs.',
            },
            {
              id: 'd',
              label: 'Enabling Private Google Access (`pga = true`) routes outbound internet webhooks through `64,512` loopback ports before NAT allocation.',
              explanation:
                'Incorrect: Private Google Access handles Google APIs internally at `$0` without touching Cloud NAT SNAT ports.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-5-7-3',
          question:
            'Why does the Tier-2 Cloud Lab architecture avoid `INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER` and `google_vpc_access_connector` on a `$10/mo` GDP budget?',
          codeSnippet: `# Avoid on $10/mo GDP:
ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER" # Needs paid LB forwarding rule!
vpc_access { connector = google_vpc_access_connector.c.id } # + idle VM billing!`,
          options: [
            {
              id: 'a',
              label: '`$18/mo+` LB plus `~$15-$36/mo` NAT/VPC Connector burn `$10/mo` fast; use `INGRESS_TRAFFIC_ALL` + IAM invoker (`$0`).',
              explanation:
                'Correct! `INGRESS_TRAFFIC_ALL` paired with `roles/run.invoker` authenticates callers securely via OIDC tokens at `$0` idle LB/NAT cost.',
            },
            {
              id: 'b',
              label: 'Cloud Run rejects `INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER` inside `us-central1` unless `min_instance_count >= 1` is billed 24/7.',
              explanation:
                'Incorrect: Cloud Run allows `min_instance_count = 0`, though the Cloud Load Balancer forwarding rule itself bills `~$18+/mo`.',
            },
            {
              id: 'c',
              label: 'Serverless VPC Access Connectors double Cloud Run cold-start memory pricing and disable Always-Free `2M` request quotas.',
              explanation:
                'Incorrect: VPC Connectors bill separately for underlying always-on connector VMs (`~$14-$36+/mo`) rather than changing Cloud Run request quotas.',
            },
            {
              id: 'd',
              label: 'Public Cloud DNS zones charge `$25/month` per A-record whenever an internal HTTP(S) Load Balancer terminates mTLS certificates.',
              explanation:
                'Incorrect: Cloud DNS managed zones cost ~$0.20/month per zone; the major fixed cost comes from Load Balancer forwarding rules and VPC Connectors/NAT.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-7-4',
          question:
            'Why do production ML artifact pipelines use envelope encryption (local AES-256-GCM DEK + Cloud KMS CMEK) instead of passing 500 MB Parquet snapshots straight to `kms.encrypt()`?',
          options: [
            {
              id: 'a',
              label: 'KMS asymmetrically encrypts multi-gigabyte Parquet tables directly inside Cloud Storage using hardware RSA-4096 keys per row.',
              explanation:
                'Incorrect: KMS enforces a strict `64 KiB` plaintext limit per call and is designed to wrap small DEKs, not bulk multi-GB tables.',
            },
            {
              id: 'b',
              label: 'Cloud KMS rotates IAM `roles/secretmanager.secretAccessor` bindings every 24 hours without updating ciphertext inside GCS buckets.',
              explanation:
                'Incorrect: KMS rotation rotates cryptographic KEK versions, not IAM accessor role bindings.',
            },
            {
              id: 'c',
              label: 'Secret Manager automatically limits stored blobs to `64 KiB` so CMEK keys never expire past GCP Always-Free thresholds.',
              explanation:
                'Incorrect: `64 KiB` is the Cloud KMS `encrypt` payload ceiling (which motivates DEK+KEK envelope encryption).',
            },
            {
              id: 'd',
              label: 'Encrypt bulk data locally with a 256-bit DEK and wrap only that DEK via KMS (`64 KiB` limit) for CMEK.',
              explanation:
                'Correct! Wrapping only the 32-byte DEK stays cleanly inside KMS\'s `64 KiB` ceiling while enabling fast local AES-GCM encryption.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-5-7-5',
          question:
            'CoreDNS latency triples because Python pods emit 5+ DNS queries for every external call to `api.partner.com`. What Kubernetes DNS behavior causes this, and how do you fix it?',
          options: [
            {
              id: 'a',
              label: 'CoreDNS disables external recursive forwarding whenever `cert-manager` issues TLS certificates with fewer than five SAN labels.',
              explanation:
                'Incorrect: `cert-manager` manages X.509 certificates and never alters pod `/etc/resolv.conf` search options.',
            },
            {
              id: 'b',
              label: 'Default `ndots:5` tries `cluster.local` search paths before external resolution; append a trailing dot or set `ndots:2`.',
              explanation:
                'Correct! A 2-dot hostname like `api.partner.com` has `< 5` dots, so glibc walks every search domain suffix before querying root DNS.',
            },
            {
              id: 'c',
              label: 'Kubernetes `ExternalName` Services rewrite UDP port 53 replies into base64 `Secret` lookups across split-horizon private DNS zones.',
              explanation:
                'Incorrect: `ExternalName` Services emit CNAME aliases cleanly without touching `Secret` objects.',
            },
            {
              id: 'd',
              label: 'Linux `/etc/resolv.conf` caches failed NXDOMAIN responses for 300 seconds in container cgroups unless `kube-proxy` restarts CoreDNS.',
              explanation:
                'Incorrect: standard glibc `resolv.conf` lacks an in-process negative cache; CoreDNS handles caching while `ndots:5` drives query amplification.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-16', 'fc-gcp-17'],
      relatedDrillIds: [
        'gcp-nat-port-exhaustion-vpc-peering',
        'k8s-networkpolicy-dns-drop',
        'gcp-iam-sa-impersonation-chain',
      ],
      relatedExercisePath: 'exercises/iac',
      relatedIncidentPaths: [
        'incidents/inc-07-iac-wif-drift',
        'incidents/inc-10-docker-dns-split-listener',
      ],
      relatedDsaKatas: ['PrefixRouteTrie', 'SlidingWindowRateLimiter'],
      relatedLabTrack: 'git-cloud',
      relatedLabTab: 'net-iam',
      roleCoreTracks: ['platform-sre', 'mlops', 'data-engineer'],
    },
  ],
};

export const CAPSTONE_5: CapstoneDefinition = {
  id: 'cap-05',
  actId: 'act-5',
  title: 'Capstone 5: Production Model Serving, Kubernetes Canary Incident, Safe Git Revert & Postmortem',
  mode: 'collab-2',
  difficulty: 'staff',
  estimatedHours: '8-10 hours',
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-05 --repo ~/beelzebub-capstones/cap-05/workspace-you --json --out VERIFY_REPORT.json',
  summary:
    'Choreographed 2-AI-teammate sprint: build a multi-stage FastAPI/ONNX serving container with Prometheus metrics + Cloud Run / K8s Deployment + HPA manifests, survive an intentional broken canary push via safe `git revert -m 1` on `main`, ship a reviewed hotfix with annotated tag `v1.0.1`, and publish a blameless postmortem.',
  asmodeusScaffoldCmd: 'python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2 && cd ~/beelzebub-capstones/cap-05/workspace-you && uv init --package --python 3.12 --vcs none',
  gcpOptionalExtension:
    'Optional GCP extension: push the pruned image to Artifact Registry and deploy to Cloud Run (`--min-instances=0`, `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker`) or validate on an ephemeral `<2h` GKE Autopilot cluster (`ClusterIP` + `kubectl port-forward`, zero paid Load Balancer), then run `teardown_lab.sh` + `cloud_audit.py` immediately.',
  cloudLabMode: {
    labId: 'lab-03-ml-serving',
    labPath: 'cloud-labs/lab-03-ml-serving',
    title: 'Tier-2 Cloud Lab: Cloud Run v2 ONNX Serving, 90/10 Canary & Optional <2h GKE Burst',
    estMonthlyUsd: '$0.00-$0.35/mo (Cloud Run min=0 + IAM invoker + optional <2h GKE burst)',
    deployCmd:
      'terraform -chdir=cloud-labs/lab-03-ml-serving init -backend-config="bucket=${PROJECT_ID}-tf-state" -backend-config="prefix=cloud-labs/lab-03-ml-serving" && terraform -chdir=cloud-labs/lab-03-ml-serving apply -var="project_id=${PROJECT_ID}" -var="invoker_members=[\\"user:$(gcloud config get-value account)\\"]"',
    auditCmd:
      'python3 cloud-labs/tools/cloud_audit.py --project "${PROJECT_ID}" --lab-id lab-03-ml-serving --json --strict-exit > CLOUD_AUDIT.json',
    teardownCmd:
      'bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-03-ml-serving "${PROJECT_ID}" lab-03-ml-serving',
    guardrails: [
      'Keep min_instance_count=0 and cpu_idle=true in us-central1 so Cloud Run stays $0 idle on $10/mo GDP and $300 Trial.',
      'Use INGRESS_TRAFFIC_ALL + IAM roles/run.invoker instead of a $18+/mo Cloud Load Balancer or $15-$36/mo NAT/VPC Connector.',
      'Pin OMP_NUM_THREADS=1 and ORT_INTRA_OP_NUM_THREADS=1, keep Secret Manager active versions <= 6 (Always Free), and deploy @sha256 digests.',
      'If running the optional GKE Autopilot burst (lab-05-ephemeral-burst/gke), verify via ClusterIP + kubectl port-forward and destroy in <2h.',
    ],
  },
  gitRequirements: [
    'Provision the 2-teammate local simulation with `python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2` (`origin.git` protected `main`, `workspace-you`, `workspace-teammate` = Ezra Sim, `workspace-reviewer` = Jasmin Reviewer).',
    'Never force-push or bypass branch protection without `PR_BOARD.md` maintainer sign-off (`BEELZEBUB_SIM_ADMIN=1` strictly for reviewed `--no-ff` merges).',
    'Execute a real forward rollback commit (`revert(canary): ...` via `git revert -m 1`) when the intentional broken canary lands on `main`, followed by a reviewed hotfix PR and annotated tag `v1.0.1`.',
    'Pass `python3 capstones/tools/git_audit.py ~/beelzebub-capstones/cap-05/origin.git --json --require-tag --require-revert --max-direct-main 2` with `multi_author == true`, `annotated_tag_count >= 1`, `revert_commits >= 1`, and `audit_passed == true`.',
  ],
  acceptanceCriteria: [
    'FastAPI + ONNX serving API exposes `/predict`, `/live`, `/ready` (false until model warm-up completes), and Prometheus `/metrics` with bounded request queue / async offloading.',
    'Multi-stage Dockerfile uses `uv`/slim builder -> non-root `USER`, strict `.dockerignore` excluding `.env` and `mlruns/`, and exec-form `ENTRYPOINT`.',
    'Kubernetes manifests (`k8s/deployment.yaml`, `k8s/service.yaml`, `k8s/hpa.yaml`) and `cloudrun/service.yaml` enforce `min-instances: 0`, `startupProbe`, `readinessProbe`, `livenessProbe`, realistic `requests`/`limits` avoiding Exit 137, and HPA targeting `requests.cpu`.',
    'Simulated incident choreography completed: `workspace-teammate` pushes a broken canary regression seeded via `TEAMMATE_PROMPT.md`, `workspace-reviewer` flags the outage on `PR_BOARD.md`, you run `git revert -m 1`, coordinate `hotfix/canary-remediation`, tag `v1.0.1`, and author `POSTMORTEM.md`.',
    'Offline pytest suite verifies `/ready` gating, bounded load behavior, manifest assertions (probes, non-zero requests/limits, non-root security context), and drift PSI helper.',
  ],
  rubric: [
    {
      id: 'serving-api-container',
      label: 'Serving API & Multi-Stage Non-Root Dockerfile',
      maxScore: 20,
      description:
        'FastAPI/ONNX service with `/live`, `/ready`, `/predict`, `/metrics`, bounded queue/offloading, and multi-stage non-root Dockerfile with `.dockerignore`.',
    },
    {
      id: 'k8s-manifests-cloudrun',
      label: 'Kubernetes Manifests (Probes, QoS, HPA) & Cloud Run Spec',
      maxScore: 25,
      description:
        'Valid `Deployment`, `Service`, `HPA`, and Cloud Run YAML with `startupProbe`/`readinessProbe`/`livenessProbe`, Exit-137-safe memory limits, HPA requests, and `min-instances: 0`.',
    },
    {
      id: 'incident-revert-hotfix',
      label: 'Canary Incident Triage, Safe git revert -m 1 & v1.0.1 Hotfix',
      maxScore: 20,
      description:
        'Diagnoses teammate’s broken canary, safely reverts merge on `main` without force-push (`revert(canary): ...`), lands reviewed hotfix PR, and publishes annotated tag `v1.0.1`.',
    },
    {
      id: 'observability-postmortem',
      label: 'PSI Drift / Prometheus Observability & Blameless Postmortem',
      maxScore: 20,
      description:
        'Includes Prometheus/PSI drift instrumentation plus a rigorous blameless `POSTMORTEM.md` covering timeline, root cause, Little’s Law/OOM/probe lessons, and CI guardrails.',
    },
    {
      id: 'team-git-audit-collab',
      label: '2-Teammate PR_BOARD Collab & Strict git_audit.py Compliance',
      maxScore: 15,
      description:
        'Authentic multi-author commits (`Jeremie`, `Ezra Sim`, `Jasmin Reviewer`), completed `PR_BOARD.md`, and passing `git_audit.py --require-tag --require-revert --max-direct-main 2`.',
    },
  ],
  localSimCommand:
    'python3 capstones/tools/setup_team_sim.py --capstone cap-05 --out ~/beelzebub-capstones/cap-05 --teammates 2',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-05-k8s-ml-ops`) with branch protection on `main` (require PRs, require status checks, block force-pushes and deletions).',
    'Open initial PRs for the serving API, multi-stage Dockerfile, and K8s/Cloud Run manifests (`feat/serving-api`, `feat/k8s-manifests`).',
    'Simulate the canary outage on a separate PR branch (`feat/canary-v2-broken`), merge it to `main`, verify staging health/manifest check failure, and execute `git revert -m 1 <merge-sha>` via an approved revert PR (`revert(canary): ...`).',
    'Land `hotfix/canary-remediation`, publish `POSTMORTEM.md`, create annotated SemVer tag `git tag -a v1.0.1 -m "..." && git push origin v1.0.1`, run `git_audit.py --json --require-tag --require-revert --max-direct-main 2`, and grade.',
  ],
  graderPrompt: `You are the strict Staff SRE & MLOps Grader evaluating Beelzebub Capstone 5 (cap-05).
Inspect the learner's simulation bare remote (origin.git) or private GitHub clone, PR_BOARD.md, POSTMORTEM.md, Kubernetes/Cloud Run manifests, Dockerfile, serving tests, and GIT_AUDIT.json output.
Verify every rubric criterion below and return ONLY valid JSON matching CapstoneGradeRecord:

Required JSON schema:
{
  "capstoneId": "cap-05",
  "mode": "collab-local",
  "graderAgent": "Staff SRE Grader",
  "totalScore": <0-100 sum of rubricScores>,
  "maxScore": 100,
  "passed": <true if totalScore >= 80 and audit_passed == true>,
  "summary": "<concise 2-sentence assessment of serving readiness, K8s safety, and Git recovery>",
  "rubricScores": [
    {"criterionId": "serving-api-container", "label": "Serving API & Multi-Stage Non-Root Dockerfile", "score": <0-20>, "maxScore": 20, "passed": <bool>, "notes": "..."},
    {"criterionId": "k8s-manifests-cloudrun", "label": "Kubernetes Manifests (Probes, QoS, HPA) & Cloud Run Spec", "score": <0-25>, "maxScore": 25, "passed": <bool>, "notes": "..."},
    {"criterionId": "incident-revert-hotfix", "label": "Canary Incident Triage, Safe git revert -m 1 & v1.0.1 Hotfix", "score": <0-20>, "maxScore": 20, "passed": <bool>, "notes": "..."},
    {"criterionId": "observability-postmortem", "label": "PSI Drift / Prometheus Observability & Blameless Postmortem", "score": <0-20>, "maxScore": 20, "passed": <bool>, "notes": "..."},
    {"criterionId": "team-git-audit-collab", "label": "2-Teammate PR_BOARD Collab & Strict git_audit.py Compliance", "score": <0-15>, "maxScore": 15, "passed": <bool>, "notes": "..."}
  ],
  "gitHygieneNotes": ["<multi_author, annotated tag v1.0.1, revert commit, direct_main_commits findings>"],
  "revisionRequests": ["<specific actionable gaps if any, else []>"],
  "gradedAt": <current epoch ms integer>
}

Deduction triggers:
- Force-push / reset used on main instead of forward git revert -m 1 -> 0/20 on incident-revert-hotfix and passed: false.
- Missing readinessProbe or undersized memory limit still active on main -> cap k8s-manifests-cloudrun at <= 10/25.
- GIT_AUDIT.json missing revert_commits >= 1, missing annotated tag, or audit_passed == false -> cap team-git-audit-collab at <= 4/15 and set passed: false.`,
  teammatePrompt: `Choreograph a realistic 2-AI-teammate sprint inside ~/beelzebub-capstones/cap-05:

1. Teammate Role (workspace-teammate -> Ezra Sim <ezra@sim.local>, Feature Dev):
   - Build initial FastAPI/ONNX serving scaffold on \`feat/serving-api\`, then later intentionally introduce \`feat/canary-v2-broken\` removing \`readinessProbe\` and setting \`limits.memory: 128Mi\` (triggering simulated OOMKilled Exit 137 + 502 outage).
   - Coordinate with Jeremie on \`hotfix/canary-remediation\` after the safe revert lands.

2. Reviewer Role (workspace-reviewer -> Jasmin Reviewer <jasmin@sim.local>, Strict SRE Reviewer):
   - Enforce K8s QoS, Exit 137 headroom, \`startupProbe\`/\`readinessProbe\`/\`livenessProbe\`, non-root Dockerfile, and HPA \`requests.cpu\` rules on \`PR_BOARD.md\`.
   - Flag the canary outage in \`PR_BOARD.md\`, demand safe \`git revert -m 1\` (NEVER \`git reset --hard\`), verify the hotfix PR + \`POSTMORTEM.md\`, and approve annotated SemVer tag \`v1.0.1\`.`,
  specPath: 'capstones/cap-05/SPEC.md',
};
