import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_5: ActDefinition = {
  id: 'act-5',
  number: 5,
  title: 'Serving, Kubernetes/GKE, Observability & Git Release Ops',
  subtitle:
    'Multi-stage tight-RAM containers, Little\'s Law serving latency, Kubernetes/GKE probes & QoS, drift monitoring, and Git incident rollbacks',
  accent: '#14b8a6',
  professions: ['mlops', 'k8s', 'gcp', 'git', 'systems'],
  summary:
    'Ship lean non-root containers onto systemd VMs, Cloud Run, and Kubernetes/GKE without OOMKilled Exit 137 crashes or runaway GPU bills, monitor feature drift, and execute safe team Git rollbacks and hotfix releases.',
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
      title: 'Production Containers & Tight-RAM Linux Ops — Multi-Stage Docker, systemd (e2-micro), Artifact Registry & Cloud Run',
      subtitle:
        'Multi-stage uv slim builds, non-root USER, cgroup v2 MemoryHigh/MemoryMax & OOMScoreAdjust, Artifact Registry cleanup, and Cloud Run scale-to-zero',
      estimatedMinutes: 25,
      professions: ['mlops', 'gcp', 'systems'],
      painFirst: {
        headline: '2.8 GB Root Docker Image OOM-Kills Postgres on 1 GB e2-micro & Breaks CI Budget',
        scenario:
          'A single-stage Python Dockerfile ships gcc, build-essential, uv caches, and `.env` as `root`. Deployed on a 1 GB `e2-micro` VM alongside SQLite/Postgres, a memory spike makes the Linux kernel OOM-kill the database first and fills Artifact Registry with stale layers.',
        failureCost:
          'Corrupted database connections, slow cold starts on Cloud Run, security exposure from root UID 0, and silent container storage charges.',
      },
      sections: [
        {
          heading: 'Multi-Stage uv Builds, Non-Root USER & Strict .dockerignore',
          paragraphs: [
            'Training dependencies (`build-essential`, `gcc`, `pytest`, `.git`, `.env`) never belong in a serving image. Use a two-stage Dockerfile: compile wheels or sync a virtualenv with `uv sync --frozen --no-dev` in the builder stage, then copy only `/app/.venv` and inference source into `python:3.12-slim` (or distroless).',
            'Always add a non-root `USER appuser` (`uid 10001`), set `PYTHONDONTWRITEBYTECODE=1` and `PYTHONUNBUFFERED=1`, and keep `.env`, `mlruns/`, and `logs/` inside `.dockerignore` so local secrets never bake into image layers.',
          ],
          bullets: [
            'Multi-stage builds routinely shrink ML API images from 2.5+ GB down to 180-350 MB.',
            'Exec-form `ENTRYPOINT ["uvicorn", ...]` preserves PID 1 `SIGTERM` signal handling for graceful draining.',
          ],
          takeaway:
            'Build wheels in stage 1, copy only `.venv` + app code into stage 2 as non-root `USER`, and block `.env` via `.dockerignore`.',
        },
        {
          heading: 'Tight-RAM Linux Ops on 1 GB e2-micro VMs (systemd cgroup v2)',
          paragraphs: [
            'When hosting services on GCP’s Always Free 1 GB `e2-micro` VM, uncontrolled bursty workers starve the whole host into kswapd thrashing before crashing.',
            'Configure systemd `[Unit]` restart rate guards (`StartLimitIntervalSec=120`, `StartLimitBurst=5`) alongside `[Service]` cgroup v2 controls: `MemoryHigh` applies reclaim throttling early, `MemoryMax` triggers a clean per-unit OOM kill before global thrashing, and positive `OOMScoreAdjust=+500` instructs the kernel to sacrifice expendable workers before negative-scored databases (`-300`).',
          ],
          takeaway:
            'Pair `MemoryHigh` (soft reclaim) + `MemoryMax` (hard cgroup cap) + `OOMScoreAdjust` ordering so runaway workers die cleanly before critical storage processes.',
        },
        {
          heading: 'GCP Artifact Registry Cleanup & Cloud Run Scale-to-Zero',
          paragraphs: [
            'GCP Artifact Registry bills $0.10/GB-month beyond 0.5 GB Always Free. Pushing CI tags daily without retention rules quietly piles up tens of gigabytes of untagged layers. Attach a cleanup policy keeping only the latest 5 tagged releases and purging untagged manifests after 7 days.',
            'For stateless HTTP inference, Cloud Run provides serverless containers with 2M requests/month Always Free when `min-instances=0` (scale-to-zero). Enabling `min-instances >= 1` disables scale-to-zero and bills idle compute 24/7.',
          ],
          takeaway:
            'Combine slim multi-stage images, Artifact Registry retention policies, and Cloud Run `min-instances=0` to keep serverless container hosting near $0.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-5-1-container-ops',
          title: 'Multi-Stage Build -> Artifact Registry -> Cloud Run / e2-micro Flow',
          subtitle:
            'Lean non-root container packaging, retention cleanup, Cloud Run scale-to-zero, and systemd cgroup protection',
          nodes: [
            {
              id: 'docker-build',
              label: 'Multi-Stage uv Build',
              sublabel: 'Builder -> slim non-root',
              lane: 0,
              badge: '~240 MB',
              accent: 'blue',
              detail:
                'Installs frozen runtime deps in stage 1, copies only .venv + app to non-root python:3.12-slim.',
            },
            {
              id: 'artifact-reg',
              label: 'Artifact Registry',
              sublabel: 'Keep last 5 tags policy',
              lane: 0,
              badge: 'Pruned',
              gcpService: 'ArtifactReg',
              accent: 'purple',
              detail:
                'Stores immutable digest-pinned images while retention policy deletes stale untagged layers.',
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
                'Spins container up on HTTPS traffic and scales to 0 after idle period (2M reqs/mo free).',
            },
            {
              id: 'e2-micro',
              label: 'e2-micro systemd Host',
              sublabel: '1 GB RAM Always Free VM',
              lane: 1,
              badge: 'cgroup v2',
              gcpService: 'Compute Eng',
              accent: 'orange',
              detail:
                'Always Free us-central1/us-west1/us-east1 VM guarded by systemd MemoryHigh/MemoryMax limits.',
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
            { from: 'docker-build', to: 'artifact-reg', label: 'Push digest', animated: true },
            { from: 'artifact-reg', to: 'cloud-run', label: 'Deploy min=0', animated: true },
            { from: 'artifact-reg', to: 'e2-micro', label: 'Pull image', dashed: true },
            { from: 'e2-micro', to: 'worker-unit', label: 'cgroup v2 cap', animated: true },
            { from: 'e2-micro', to: 'db-unit', label: 'Protect DB', animated: true },
            { from: 'cloud-run', to: 'db-unit', label: 'Authorized RPC', dashed: true },
          ],
          steps: [
            {
              title: '1. Package Minimal Non-Root Container',
              activeNodeIds: ['docker-build', 'artifact-reg'],
              activeEdgeIndices: [0],
              caption:
                'Multi-stage uv builds strip compilers and secrets, pushing a compact digest-pinned image to Artifact Registry.',
            },
            {
              title: '2. Serve Serverless Requests on Cloud Run',
              activeNodeIds: ['artifact-reg', 'cloud-run'],
              activeEdgeIndices: [1],
              caption:
                'Cloud Run deploys the pruned image with `min-instances=0` so zero traffic incurs zero compute spend.',
            },
            {
              title: '3. Guard 1 GB e2-micro Workers via systemd cgroups',
              activeNodeIds: ['artifact-reg', 'e2-micro', 'worker-unit'],
              activeEdgeIndices: [2, 3],
              caption:
                'On tight-RAM VMs, `MemoryHigh` throttles early and `MemoryMax` bounds worker leaks cleanly.',
            },
            {
              title: '4. Preserve Priority Ordering Under OOM',
              activeNodeIds: ['worker-unit', 'db-unit'],
              activeEdgeIndices: [4, 5],
              caption:
                'Positive `OOMScoreAdjust=+500` ensures expendable workers absorb kills before `-300` state stores.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Single-Stage Root Dockerfile + Uncapped systemd vs Multi-Stage + cgroup v2 Guarded Unit',
          language: 'dockerfile',
          badLabel: 'Single-stage root image (~2.4 GB) + shell-form CMD breaks SIGTERM',
          badCode: `FROM python:3.12
WORKDIR /app
COPY . .                 # Copies .env, .git, and __pycache__!
RUN pip install -r requirements.txt
CMD uvicorn app.main:app --host 0.0.0.0 --port 8000`,
          goodLabel: 'Multi-stage uv slim image, non-root USER 10001, exec ENTRYPOINT',
          goodCode: `FROM python:3.12-slim AS builder
COPY --from=ghcr.io/astral-sh/uv:0.6 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

FROM python:3.12-slim
RUN useradd --uid 10001 --create-home appuser
WORKDIR /app
COPY --from=builder /app/.venv /app/.venv
COPY app/ /app/app/
ENV PATH="/app/.venv/bin:\${PATH}" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001
EXPOSE 8000
ENTRYPOINT ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`,
          explanation:
            'Builder isolation removes compilers and lockfile caches, non-root `USER 10001` restricts container privileges, and JSON-array `ENTRYPOINT` forwards `SIGTERM` cleanly to Uvicorn.',
        },
      ],
      internalsCallouts: [
        {
          title: 'systemd Unit Configuration for 1 GB e2-micro Stability',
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
          'Publish multi-stage digest-pinned images to Artifact Registry, deploy stateless inference APIs to Cloud Run (`min-instances=0`), and reserve Always Free `e2-micro` (`us-central1`/`us-west1`/`us-east1`, 30 GB standard PD) for tiny background daemons.',
        creditGuardrail:
          'Configure Artifact Registry cleanup policies immediately so old 1 GB+ images do not exceed the 0.5 GB free tier, and keep Cloud Run `min-instances=0` on dev/staging services so idle endpoints stay $0.',
      },
      quiz: [
        {
          id: 'q-5-1-1',
          question:
            'On a 1 GB `e2-micro` VM running both a leaky Python ML worker and PostgreSQL, what configuration protects Postgres and avoids infinite kswapd stalls?',
          options: [
            {
              id: 'a',
              label: 'Set `MemoryHigh` + `MemoryMax` on the worker with `OOMScoreAdjust=+500`, while keeping Postgres at `OOMScoreAdjust=-300`.',
              explanation:
                'Correct! `MemoryHigh` throttles early, `MemoryMax` hard-caps the worker cgroup, and `+500` ensures the worker dies before `-300` Postgres.',
            },
            {
              id: 'b',
              label: 'Set `OOMScoreAdjust=-900` on the leaky Python worker and remove `MemoryMax`.',
              explanation: 'Incorrect: `-900` protects the worker and forces the kernel to kill Postgres first.',
            },
            {
              id: 'c',
              label: 'Disable `MemoryMax` and set `MemoryHigh=50M` so every page swaps forever.',
              explanation: 'Incorrect: tiny `MemoryHigh` without `MemoryMax` induces continuous reclaim thrashing.',
            },
            {
              id: 'd',
              label: 'Run the Docker container with `--privileged` and `USER root`.',
              explanation: 'Incorrect: root privileges worsen blast radius and do not bound cgroup RAM.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-1-2',
          question:
            'Why does Cloud Run with `min-instances=0` cost $0 when idle whereas `min-instances=1` consumes credits continuously?',
          options: [
            {
              id: 'a',
              label: '`min-instances=0` scales container instances down to zero between requests, while `min-instances=1` keeps 1 vCPU/RAM container billed 24/7.',
              explanation:
                'Correct! Only use `min-instances >= 1` when strict cold-start latency budgets justify 24/7 idle compute billing.',
            },
            {
              id: 'b',
              label: 'Cloud Run bills $0.50 per MB of Dockerfile size only when `min-instances=1`.',
              explanation: 'Incorrect: container storage lives in Artifact Registry.',
            },
            {
              id: 'c',
              label: '`min-instances=0` switches containers from Linux to WebAssembly.',
              explanation: 'Incorrect: runtime container binary stays identical.',
            },
            {
              id: 'd',
              label: 'Always Free quota applies exclusively to `min-instances=2`.',
              explanation: 'Incorrect: Always Free covers requests and active vCPU/GB-seconds under scale-to-zero.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-1-3',
          question:
            'What security and reliability gap exists if `.env` is present in the build context without `.dockerignore`?',
          options: [
            {
              id: 'a',
              label: '`COPY . .` bakes local `.env` secrets permanently into immutable image layers and may override injected production env vars.',
              explanation:
                'Correct! Even deleting `.env` in a later `RUN` step leaves it inside the earlier layer; block it upfront in `.dockerignore`.',
            },
            {
              id: 'b',
              label: 'Docker refuses to build images whenever a `.env` file exists.',
              explanation: 'Incorrect: Docker happily copies `.env` into the image unless excluded.',
            },
            {
              id: 'c',
              label: 'Uvicorn converts `.env` values into `SIGTERM` handlers.',
              explanation: 'Incorrect: `.env` is just a file read by dotenv libraries.',
            },
            {
              id: 'd',
              label: 'Artifact Registry automatically strips `.env` files on push.',
              explanation: 'Incorrect: registries store opaque image layers verbatim.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-10'],
      relatedDrillIds: ['vm-systemd-memoryhigh-oomscore'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'git-cloud',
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
              activeNodeIds: ['vertex-online', 'teardown-hook', 'cloudrun-onnx'],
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
          goodLabel: 'Offload CPU inference via sync route / bounded semaphore + 503 load shedding',
          goodCode: `import asyncio
from fastapi import FastAPI, HTTPException

app = FastAPI()
INFLIGHT_SEM = asyncio.Semaphore(16)  # Cap max in-flight queue depth L

@app.post("/predict")
async def predict(req: PredictRequest):
    try:
        await asyncio.wait_for(INFLIGHT_SEM.acquire(), timeout=0.05)
    except TimeoutError:
        raise HTTPException(status_code=503, detail="Queue saturated; retry with backoff")
    try:
        # Run CPU-bound ONNX outside the asyncio event loop thread
        prob = await asyncio.to_thread(run_onnx_predict, req)
        return {"prob": prob}
    finally:
        INFLIGHT_SEM.release()`,
          explanation:
            'Moving synchronous CPU inference off the event loop preserves responsiveness for `/health` and `/ready` probes, while the 50ms semaphore timeout enforces predictable Little’s Law bounds.',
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
            'vLLM’s iteration-level (continuous) scheduling injects new requests at every decode token step and manages PagedAttention KV blocks dynamically, keeping GPU utilization high without stalling short replies.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Vertex AI Endpoints', 'Vertex AI Batch Prediction', 'Cloud Run GPU'],
        pattern:
          'Serve lightweight ONNX models on Cloud Run CPU (`min-instances=0`), schedule bulk jobs on Vertex Batch Prediction, and reserve Vertex Online Endpoints or Cloud Run GPU exclusively for genuine real-time deep-learning SLAs.',
        creditGuardrail:
          'CRITICAL $300 CREDIT WARNING: One idle `24/7` `g2-standard-4` + NVIDIA L4 Vertex AI Endpoint (`min_replica_count=1`) costs ~$0.75-$0.95/hr (~$540-$680/mo) and burns your entire $300 credit in ~14 days! Always run `endpoint.undeploy_all()` after tests.',
      },
      quiz: [
        {
          id: 'q-5-2-1',
          question:
            "By Little's Law (`L = lambda * W`), if an inference API receives 120 req/s and mean latency rises from 25ms (`0.025s`) to 250ms (`0.25s`) near saturation, what happens to average in-flight requests `L`?",
          options: [
            {
              id: 'a',
              label: 'Average in-flight requests jump 10x from 3 to 30, consuming worker memory and file descriptors.',
              explanation:
                'Correct! `120 * 0.025 = 3`, whereas `120 * 0.25 = 30`. Slowdown immediately piles up concurrent memory pressure.',
            },
            {
              id: 'b',
              label: 'In-flight requests drop from 30 to 3 because fewer requests finish.',
              explanation: 'Incorrect: slower completion (`W` up) increases concurrency `L` proportionally.',
            },
            {
              id: 'c',
              label: 'Little’s Law only applies to batch jobs, not HTTP APIs.',
              explanation: 'Incorrect: Little’s Law holds for any stable queueing system.',
            },
            {
              id: 'd',
              label: 'Arrival rate `lambda` automatically resets to zero.',
              explanation: 'Incorrect: clients keep sending (and often retry) unless shed cleanly.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-2-2',
          question:
            'Why is running synchronous ONNX or PyTorch inference directly inside an `async def` FastAPI endpoint dangerous?',
          options: [
            {
              id: 'a',
              label: 'It blocks the single Python asyncio event loop thread, stalling all concurrent requests and Kubernetes `/health` probes.',
              explanation:
                'Correct! Blocking CPU work inside `async def` prevents the event loop from multiplexing any other socket or health check.',
            },
            {
              id: 'b',
              label: 'ONNX Runtime refuses to run inside Python processes using `asyncio`.',
              explanation: 'Incorrect: ONNX Runtime runs fine if dispatched via `asyncio.to_thread` or sync workers.',
            },
            {
              id: 'c',
              label: 'FastAPI disables JSON serialization for async functions.',
              explanation: 'Incorrect: FastAPI serializes responses identically.',
            },
            {
              id: 'd',
              label: 'It doubles GPU VRAM usage automatically.',
              explanation: 'Incorrect: this is an event-loop scheduling stall, not VRAM duplication.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-2-3',
          question:
            'You need to score 2 million historical customer records once per night with a GPU model on a $300 GCP trial account. Which serving option avoids idle credit burn?',
          options: [
            {
              id: 'a',
              label: 'Deploy a Vertex AI Online Endpoint (`g2-standard-4` + L4, `min_replica_count=1`) permanently.',
              explanation: 'Incorrect: keeping it deployed 24/7 costs ~$540-$680/mo for 15 minutes of nightly work.',
            },
            {
              id: 'b',
              label: 'Use Vertex AI Batch Prediction, which spins up compute only for the nightly job and terminates automatically.',
              explanation:
                'Correct! Ephemeral batch workers bill only during the active scoring window and $0 for the remaining 23+ hours.',
            },
            {
              id: 'c',
              label: 'Provision 3 always-on Cloud Composer environments.',
              explanation: 'Incorrect: Composer adds ~$265+/mo per environment for Airflow orchestration.',
            },
            {
              id: 'd',
              label: 'Run `min-instances=4` on Cloud Run GPU 24/7.',
              explanation: 'Incorrect: `min-instances=4` bills 4 idle GPUs continuously.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-11'],
      relatedDrillIds: ['gcp-vertex-idle-l4-burn'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'git-cloud',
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
          heading: 'Probes (`startup`/`readiness`/`liveness`), HPA Math & GPU Scheduling',
          paragraphs: [
            'Heavy ML containers need all three probes: `startupProbe` protects slow weight loading; `readinessProbe` gates Service traffic until `/ready` confirms the model is warm; `livenessProbe` restarts only true runtime deadlocks.',
            'HorizontalPodAutoscaler (HPA) calculates `desiredReplicas = ceil(currentReplicas * (currentMetric / targetMetric))` using `resources.requests` as the 100% baseline. For GPU inference pods, the NVIDIA device plugin exposes `nvidia.com/gpu: 1` as a non-compressible integer limit alongside node `tolerations` matching GPU pool `taints`.',
          ],
          takeaway:
            'Always pair `startupProbe` + `readinessProbe` on ML pods, define `resources.requests` so HPA works, and match GPU `tolerations` to tainted node pools.',
        },
        {
          heading: 'GKE Autopilot vs GKE Standard vs Local kind/k3d',
          paragraphs: [
            'Local `kind` or `k3d` clusters validate every Deployment, HPA, probe, and QoS YAML manifest at $0 on your workstation before touching cloud billing.',
            'On GCP, GKE Autopilot manages nodes automatically and bills per Pod `requests` (and GPU requests), removing node patching overhead—while GKE Standard bills underlying VM node pools whether pods fill them or sit idle (unless Cluster Autoscaler scales pools to 0). Delete temporary GKE test clusters promptly to guard $300 credits.',
          ],
          takeaway:
            'Validate manifests on local `kind`/`k3d` first; choose GKE Autopilot for per-pod serverless node management or Standard scaled to zero for custom node pools.',
        },
      ],
      visuals: [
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
              sublabel: 'Zero 502 rolling deploy',
              lane: 2,
              badge: '200 OK',
              accent: 'green',
              detail:
                'Load-balances client requests strictly across Ready pods while draining old replicas.',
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
              title: '3. Open Traffic via readinessProbe Only When Warm',
              activeNodeIds: ['startup-probe', 'readiness-probe', 'svc-traffic'],
              activeEdgeIndices: [1, 2],
              caption:
                'Service endpoints attach the Pod only after `/ready` returns 200, eliminating rollout 502s.',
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
          title: 'Broken Canary Deployment (Exit 137 + 502s) vs Production Hardened Deployment + HPA',
          language: 'yaml',
          badLabel: 'Missing readiness/startup probes, tiny 128Mi limit -> OOMKilled & 502s',
          badCode: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: fraud-scorer
spec:
  replicas: 1
  template:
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
          goodLabel: 'Hardened Deployment: startup/readiness/liveness probes, headroom & HPA',
          goodCode: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: fraud-scorer
spec:
  replicas: 2
  template:
    spec:
      containers:
        - name: api
          image: ghcr.io/org/fraud-api:v1.0.1
          ports: [{ containerPort: 8000 }]
          resources:
            requests: { cpu: "500m", memory: "512Mi" }
            limits:   { memory: "1Gi" }               # Avoids Exit 137 & CFS CPU throttle
          startupProbe:
            httpGet: { path: /live, port: 8000 }
            periodSeconds: 5
            failureThreshold: 12                      # Up to 60s model load grace
          readinessProbe:
            httpGet: { path: /ready, port: 8000 }
            periodSeconds: 5
            failureThreshold: 2
          livenessProbe:
            httpGet: { path: /live, port: 8000 }
            periodSeconds: 15
            failureThreshold: 3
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
            'Setting `limits.memory: 1Gi` prevents Exit 137 OOM kills, dropping tight `limits.cpu` prevents CFS worker stalls while `requests.cpu: 500m` still feeds HPA math cleanly, and the three probes guarantee zero-502 rolling deploys.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Kubernetes HPA Scaling Equation & Stabilization Windows',
          summary:
            'HPA evaluates current/target metric ratio against `resources.requests`, ignoring `limits`.',
          formula: 'desiredReplicas = ceil(currentReplicas * (currentMetricValue / desiredMetricValue))',
          deepDive: [
            'If 2 pods with `requests.cpu: 500m` average `650m` (130% utilization) against `target: 65%`, `ceil(2 * (130 / 65)) = 4` pods.',
            'HPA applies a 10% deadband tolerance (`0.9..1.1` ratio causes no change) and defaults to a 300-second `scaleDown` stabilization window so temporary traffic dips do not thrash replicas.',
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
          'Test manifests locally in `kind` / `k3d` (`kubectl apply --dry-run=client` + live probe verification), then deploy onto GKE Autopilot (zero node management) or GKE Standard with min-nodes=0 autoscaled node pools.',
        creditGuardrail:
          'GKE clusters incur management fees beyond the first zonal cluster plus continuous compute charges on all running nodes/Autopilot pods. Never leave 24/7 GPU node pools active on a $300 trial budget; tear down demo clusters via `gcloud container clusters delete` immediately after testing.',
      },
      quiz: [
        {
          id: 'q-5-3-1',
          question:
            'Which Pod QoS class does Kubernetes assign if a container sets `requests: {cpu: 500m, memory: 512Mi}` and `limits: {memory: 1Gi}` (no CPU limit)?',
          options: [
            { id: 'a', label: 'Guaranteed', explanation: 'Incorrect: Guaranteed requires CPU and memory requests == limits.' },
            {
              id: 'b',
              label: 'Burstable',
              explanation:
                'Correct! Since memory limit differs from request (and CPU limit is omitted), the Pod receives Burstable QoS.',
            },
            { id: 'c', label: 'BestEffort', explanation: 'Incorrect: BestEffort has zero requests and limits.' },
            { id: 'd', label: 'Invalid manifest rejected by apiserver', explanation: 'Incorrect: omitting CPU limits is valid and often recommended.' },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-3-2',
          question:
            'During a spike, 3 HPA replicas (`target averageUtilization: 60%`) measure an average CPU utilization of `90%`. What `desiredReplicas` count does the HPA formula compute?',
          options: [
            { id: 'a', label: '4', explanation: 'Incorrect: `3 * (90/60) = 4.5`, and HPA rounds UP with `ceil()`.' },
            {
              id: 'b',
              label: '5 (`ceil(3 * 90 / 60) = ceil(4.5) = 5`)',
              explanation:
                'Correct! HPA always takes the ceiling (`ceil(4.5) = 5`) capped by `maxReplicas`.',
            },
            { id: 'c', label: '3', explanation: 'Incorrect: 90% exceeds the 10% deadband above 60%.' },
            { id: 'd', label: '6', explanation: 'Incorrect: HPA scales proportionally, not by flat doubling.' },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-5-3-3',
          question:
            'Your inference pod enters `OOMKilled` Exit 137 during peak batch processing. Which Linux mechanism terminated it?',
          options: [
            {
              id: 'a',
              label: 'Linux kernel cgroup OOM killer sent SIGKILL (128+9=137) because container memory exceeded `resources.limits.memory`.',
              explanation:
                'Correct! Raise `limits.memory` safely above measured peak RSS (including worker arenas and batch buffers).',
            },
            {
              id: 'b',
              label: 'readinessProbe failed twice and deleted the Pod object.',
              explanation: 'Incorrect: failing readiness removes the Pod IP from Service endpoints; it does not send Exit 137.',
            },
            {
              id: 'c',
              label: 'HPA scaled replicas down during CPU idle time.',
              explanation: 'Incorrect: graceful Pod termination sends SIGTERM (Exit 143/0), not OOMKilled 137.',
            },
            {
              id: 'd',
              label: 'CFS CPU quota exceeded 100ms.',
              explanation: 'Incorrect: CPU quota causes throttling, not OOMKilled.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: [
        'fc-k8s-01',
        'fc-k8s-02',
        'fc-k8s-03',
        'fc-k8s-04',
        'fc-k8s-05',
        'fc-k8s-06',
      ],
      relatedDrillIds: ['k8s-oomkilled-137', 'k8s-missing-readiness-502'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'git-cloud',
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
      painFirst: {
        headline: 'API Returns 200 OK in <15ms While Model Drift Quietly Halves Fraud Catch Rate',
        scenario:
          'Upstream checkout teams rename `amount_cents` to `amount_myr` and leave default `0.0` filling the feature parser. HTTP error rate stays 0% and latency stays green, yet positive fraud predictions plummet from 2.1% to 0.05% for four days.',
        failureCost:
          'Silent model degradation invisible to HTTP-only uptime monitors, massive unflagged fraud exposure, and stale retraining triggers.',
      },
      sections: [
        {
          heading: 'Feature Skew, Data Drift (PSI/KS) & Prediction Drift',
          paragraphs: [
            'HTTP `200 OK` alerts catch crashed pods, never degraded predictions. Production ML observability tracks three layers: input distribution drift `P(X)`, prediction score drift `P(y_hat)`, and delayed ground-truth label performance `P(Y|X)` (concept drift).',
            'Population Stability Index (`PSI = sum((actual_pct - expected_pct) * ln(actual_pct / expected_pct))`) gives a fast binned severity signal across numeric/categorical buckets (`PSI < 0.1` stable, `0.1-0.25` watch, `>= 0.25` significant shift requiring investigation). For continuous unbinned features, the two-sample Kolmogorov-Smirnov (`KS`) test flags max CDF divergence.',
          ],
          bullets: [
            'Sudden jump in `null` rate or exact default value `0.0` usually signals upstream schema skew rather than gradual user drift.',
            'Monitor `prediction_positive_rate` in Prometheus alongside input feature PSI so broken feature pipelines page on-call within minutes.',
          ],
          takeaway:
            'HTTP metrics monitor infrastructure; PSI, KS tests, null-rate spikes, and prediction-rate gauges monitor ML health.',
        },
        {
          heading: 'Shadow Deployment vs Canary Traffic Splitting (90/10) & CT Gates',
          paragraphs: [
            'Shadow (dark-launch) routing mirrors live requests asynchronously to a `challenger` model while still returning the `champion` response to users—proving latency, memory footprint, and prediction distribution with zero customer risk (provided shadow paths NEVER perform database writes).',
            'Once shadow checks pass, Canary splitting routes `90%` traffic to `champion` and `10%` to `challenger` via Kubernetes Gateway/Ingress weights or Vertex Endpoint traffic splits. Continuous Training (CT) triggers retraining pipelines only when sustained drift + fresh ground-truth labels cross defined gates.',
          ],
          takeaway:
            'Validate schemas and latency safely in Shadow mode; measure real outcomes via reversible `90/10` Canary slices.',
        },
        {
          heading: 'Prometheus, OpenTelemetry & Vertex AI Model Monitoring + Billing Budgets',
          paragraphs: [
            'Instrument FastAPI with Prometheus counters/histograms (`inference_latency_seconds_bucket`, `model_predictions_total`, `feature_null_total`) and OpenTelemetry trace spans across Feature Store lookups + ONNX execution.',
            'On GCP, Vertex AI Model Monitoring evaluates training-serving skew and feature drift on sampled endpoint prediction logs, while Cloud Billing Budgets should always alert at 25%, 50%, and 80% of your $300 credit cap.',
          ],
          takeaway:
            'Combine Prometheus/OTel low-level request metrics with sampled Vertex Model Monitoring and mandatory GCP budget alerts.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-5-4-canary-drift',
          title: '90/10 Canary Traffic Split, PSI Drift Detection & OTel/Monitoring Loop',
          subtitle:
            'Champion/challenger traffic routing, feature skew alerts, Prometheus/OTel telemetry, and billing budget guardrails',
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
              sublabel: 'OTel + Prometheus metrics',
              lane: 1,
              badge: 'Observed',
              accent: 'orange',
              detail:
                'Emits request histograms, feature null counts, and predicted probability quantiles.',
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
              sublabel: 'SLOs + $300 Budget Alerts',
              lane: 2,
              badge: 'Alerting',
              gcpService: 'Cloud Mon',
              accent: 'purple',
              detail:
                'Pages on canary 502s, latency breaches, PSI spikes, or GCP billing crossing 25/50/80% thresholds.',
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
            { from: 'drift-engine', to: 'cloud-mon', label: 'PSI / Skew alert', animated: true },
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
              title: '2. Sample Feature Distributions & Predictions',
              activeNodeIds: ['canary-pod', 'champion-pod', 'drift-engine'],
              activeEdgeIndices: [2, 3],
              caption:
                'Compute PSI and KS distances on live features and predicted scores against the training baseline.',
            },
            {
              title: '3. Alert on PSI >= 0.25, Null Spikes, or Budget Thresholds',
              activeNodeIds: ['drift-engine', 'cloud-mon'],
              activeEdgeIndices: [4],
              caption:
                'Prometheus and Cloud Monitoring trigger fast alerts on feature skew, latency SLO drops, or cloud spend.',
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
      ],
      codeComparisons: [
        {
          title: 'HTTP-200-Only Metrics vs Prometheus ML Metrics + PSI Drift Check',
          language: 'python',
          badLabel: 'Tracks only HTTP status codes—blind to silent null-feature drift',
          badCode: `# Only HTTP 200 latency logged!
@app.post("/predict")
def predict(payload: dict):
    x = [payload.get(col, 0.0) for col in COLS]  # Silent 0.0 if upstream renames column!
    return {"score": float(score(x))}`,
          goodLabel: 'Compute PSI drift checks + Prometheus null/prediction histograms',
          goodCode: `import numpy as np
from prometheus_client import Counter, Histogram

NULL_FEATURE_COUNTER = Counter("ml_feature_null_total", "Missing input features", ["feature"])
PRED_SCORE_HIST = Histogram("ml_prediction_score", "Predicted fraud probability", buckets=[0.05, 0.1, 0.25, 0.5, 0.8, 0.95])

def compute_psi(expected_pct: np.ndarray, actual_pct: np.ndarray, eps: float = 1e-6) -> float:
    e = np.clip(expected_pct, eps, 1.0)
    a = np.clip(actual_pct, eps, 1.0)
    return float(np.sum((a - e) * np.log(a / e)))

# PSI < 0.10: stable | 0.10 <= PSI < 0.25: investigate | PSI >= 0.25: significant drift alert`,
          explanation:
            'Counting missing features explicitly in Prometheus and evaluating binned PSI catches renamed upstream columns and distribution drift long before quarterly accuracy reviews.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Interpreting Population Stability Index (PSI) Buckets & Caveats',
          summary:
            'PSI measures symmetric KL-style divergence across quantile-binned training reference buckets.',
          formula: 'PSI = sum_{i=1..B} (Actual_i - Expected_i) * ln(Actual_i / Expected_i)',
          deepDive: [
            'Anchor bin edges strictly on the training baseline quantiles (e.g., 10 deciles) and clip empty bins by `eps = 1e-6` so `ln(0)` never blows up.',
            'Thresholds: `< 0.10` no significant change; `0.10 - 0.25` moderate shift; `>= 0.25` major feature shift requiring investigation.',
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
        services: ['Vertex AI Model Monitoring', 'Cloud Monitoring', 'Cloud Billing Budgets'],
        pattern:
          'Emit OpenTelemetry/Prometheus telemetry from Cloud Run or GKE pods into Cloud Monitoring, sample inference payloads for Vertex AI Model Monitoring skew detection, and link Cloud Billing Budgets to email/Pub/Sub webhooks.',
        creditGuardrail:
          'Set GCP Cloud Billing Budget alerts at 25% ($75), 50% ($150), and 80% ($240) of your $300 trial credit on Day 1, and use low prediction sampling rates (e.g., 5-10%) in Vertex AI Model Monitoring to avoid paying excessive log ingestion fees.',
      },
      quiz: [
        {
          id: 'q-5-4-1',
          question:
            'Your model API continues returning HTTP 200 OK at 10ms, yet `ml_feature_null_total` surges and `PSI = 0.42` for `tx_velocity_1h`. What happened?',
          options: [
            {
              id: 'a',
              label: 'Severe feature skew / upstream schema drift is feeding default/null values into a silently degraded model.',
              explanation:
                'Correct! PSI >= 0.25 combined with rising null counts signals critical input pipeline drift even with 0% HTTP errors.',
            },
            {
              id: 'b',
              label: 'Kubernetes HPA doubled replica count cleanly.',
              explanation: 'Incorrect: scaling replicas does not raise feature PSI or null counts.',
            },
            {
              id: 'c',
              label: 'HTTP 200 OK guarantees model AUC stayed unchanged.',
              explanation: 'Incorrect: HTTP 200 proves the container ran, not that features are valid.',
            },
            {
              id: 'd',
              label: 'PSI = 0.42 indicates zero distribution shift.',
              explanation: 'Incorrect: PSI < 0.10 is stable; >= 0.25 is severe shift.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-4-2',
          question:
            'What critical bug must you avoid when running a new model in Shadow deployment mode alongside your live Champion?',
          options: [
            {
              id: 'a',
              label: 'Allowing the shadow model path to execute duplicate database writes, refunds, or external alert mutations.',
              explanation:
                'Correct! Shadow inference must be strictly read-only and isolated from live transactional side effects.',
            },
            {
              id: 'b',
              label: 'Logging shadow predictions asynchronously for offline comparison.',
              explanation: 'Incorrect: logging shadow scores asynchronously is the entire goal of shadow testing.',
            },
            {
              id: 'c',
              label: 'Serving the champion response back to the real user.',
              explanation: 'Incorrect: shadow mode always returns the champion response to users.',
            },
            {
              id: 'd',
              label: 'Comparing P99 latency between champion and shadow containers.',
              explanation: 'Incorrect: latency validation is a primary benefit of shadow mirroring.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-4-3',
          question:
            'Which metric distinguishes Data Drift from Concept Drift?',
          options: [
            {
              id: 'a',
              label: 'Data drift monitors input shift P(X) via PSI/KS immediately; concept drift requires delayed ground-truth labels to detect shifts in P(Y|X).',
              explanation:
                'Correct! Input distributions can look completely unchanged while attacker behavior alters P(Y|X), which only delayed label evaluation catches.',
            },
            {
              id: 'b',
              label: 'Concept drift measures Docker memory limits while data drift measures CPU limits.',
              explanation: 'Incorrect: both describe statistical shifts in ML data and label relationships.',
            },
            {
              id: 'c',
              label: 'PSI measures concept drift without requiring any ground-truth labels.',
              explanation: 'Incorrect: input PSI only observes feature distribution P(X).',
            },
            {
              id: 'd',
              label: 'Canary deployments eliminate concept drift forever.',
              explanation: 'Incorrect: distributions keep evolving after canary promotion.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-mlops-04', 'fc-mlops-05'],
      relatedDrillIds: ['mlops-manglish-macro-f1', 'gcp-vertex-idle-l4-burn'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'mlops',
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
                'Teammates review hardened manifest + tests on hotfix/canary-probes-memory before --no-ff merge.',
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
              activeNodeIds: ['semver-tag', 'postmortem'],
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
git switch -c hotfix/canary-probes-memory origin/main
# ... add readinessProbe, startupProbe, 1Gi memory limit, tests ...
git commit -m "fix(k8s): add readinessProbe and 1Gi memory limit for scorer"
git push -u origin hotfix/canary-probes-memory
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
            'After bad PR #12 merged `--no-ff` onto `main`, what does `git revert -m 1 <merge-sha>` accomplish?',
          options: [
            {
              id: 'a',
              label: 'Creates a new forward commit that restores mainline parent 1’s state without rewriting shared commit history.',
              explanation:
                'Correct! `-m 1` selects parent 1 (`main` prior to the merge) and preserves full audit traceability.',
            },
            {
              id: 'b',
              label: 'Deletes the merge commit from Git’s object database permanently.',
              explanation: 'Incorrect: `git revert` appends a new compensating commit; history stays intact.',
            },
            {
              id: 'c',
              label: 'Applies `git reset --hard` across every teammate’s local clone automatically.',
              explanation: 'Incorrect: local clones are never modified remotely.',
            },
            {
              id: 'd',
              label: 'Merges parent 2 a second time.',
              explanation: 'Incorrect: `-m 1` keeps parent 1 and undoes parent 2.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-5-2',
          question:
            'After reverting PR #12 on `main`, a developer adds one bugfix commit to the original feature branch and merges it into `main` again. Why do half the original files stay missing?',
          options: [
            {
              id: 'a',
              label: 'Git’s 3-way merge sees the earlier commits already exist in `main`’s ancestor graph and only applies the newest bugfix commit ("revert-the-revert" trap).',
              explanation:
                'Correct! Unless you revert the revert commit (or cherry-pick/re-create commits on a fresh branch), Git will not replay already-merged commits.',
            },
            {
              id: 'b',
              label: 'Git ignores commits authored by different team members during `--no-ff` merges.',
              explanation: 'Incorrect: author identity never skips commits.',
            },
            {
              id: 'c',
              label: 'Annotated SemVer tags freeze branches permanently read-only.',
              explanation: 'Incorrect: tags are immutable snapshot pointers, not branch locks.',
            },
            {
              id: 'd',
              label: '`.gitignore` removes previously reverted source files automatically.',
              explanation: 'Incorrect: `.gitignore` affects untracked files only.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-5-5-3',
          question:
            'Which command creates a proper immutable release object with tagger metadata and pushes it to `origin`?',
          options: [
            {
              id: 'a',
              label: '`git tag v1.0.1 && git push origin main`',
              explanation:
                'Incorrect: that creates a lightweight tag without metadata AND `git push origin main` does not push tags.',
            },
            {
              id: 'b',
              label: '`git tag -a v1.0.1 -m "release v1.0.1" && git push origin v1.0.1`',
              explanation:
                'Correct! `-a` creates an annotated tag object and explicitly pushing `v1.0.1` publishes it to `origin`.',
            },
            {
              id: 'c',
              label: '`git branch v1.0.1 && git push --force`',
              explanation: 'Incorrect: branches are mutable development pointers, not release tags.',
            },
            {
              id: 'd',
              label: '`git commit --amend -m "v1.0.1"`',
              explanation: 'Incorrect: `--amend` rewrites the commit rather than tagging it.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-git-10', 'fc-git-11', 'fc-git-12', 'fc-git-13'],
      relatedDrillIds: ['git-revert-merge-commit'],
      relatedExercisePath: 'exercises/python/',
      relatedLabTrack: 'git-cloud',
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
  summary:
    'Choreographed 2-AI-teammate sprint: build a multi-stage FastAPI/ONNX serving container with Prometheus metrics + Cloud Run / K8s Deployment + HPA manifests, survive an intentional broken canary push via safe `git revert -m 1` on `main`, ship a reviewed hotfix with annotated tag `v1.0.1`, and publish a blameless postmortem.',
  asmodeusScaffoldCmd: 'asmodeus new cap-05-k8s-ml-ops --flavor python-hex',
  gcpOptionalExtension:
    'Optional GCP extension: push the pruned image to Artifact Registry and deploy to Cloud Run (`--min-instances=0`) or validate on a short-lived GKE Autopilot cluster, then delete the cluster/resources immediately to stay under $2 spend.',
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
    'Simulated incident choreography completed: `workspace-teammate` pushes broken canary (missing `readinessProbe` + undersized `128Mi` memory limit), `workspace-reviewer` flags the outage on `PR_BOARD.md`, you run `git revert -m 1`, coordinate `hotfix/canary-probes-memory`, tag `v1.0.1`, and author `POSTMORTEM.md`.',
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
    'Simulate the canary outage on a separate PR branch (`feat/canary-v2-broken`), merge it to `main`, verify staging probe/OOM check failure, and execute `git revert -m 1 <merge-sha>` via an approved revert PR (`revert(canary): ...`).',
    'Land `hotfix/canary-probes-memory`, publish `POSTMORTEM.md`, create annotated SemVer tag `git tag -a v1.0.1 -m "..." && git push origin v1.0.1`, run `git_audit.py --json --require-tag --require-revert --max-direct-main 2`, and grade.',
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
  "passed": <true if totalScore >= 75 and audit_passed == true>,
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
   - Coordinate with Jeremie on \`hotfix/canary-probes-memory\` after the safe revert lands.

2. Reviewer Role (workspace-reviewer -> Jasmin Reviewer <jasmin@sim.local>, Strict SRE Reviewer):
   - Enforce K8s QoS, Exit 137 headroom, \`startupProbe\`/\`readinessProbe\`/\`livenessProbe\`, non-root Dockerfile, and HPA \`requests.cpu\` rules on \`PR_BOARD.md\`.
   - Flag the canary outage in \`PR_BOARD.md\`, demand safe \`git revert -m 1\` (NEVER \`git reset --hard\`), verify the hotfix PR + \`POSTMORTEM.md\`, and approve annotated SemVer tag \`v1.0.1\`.`,
  specPath: 'capstones/cap-05/SPEC.md',
};
