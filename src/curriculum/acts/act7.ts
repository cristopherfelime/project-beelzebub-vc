import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_7: ActDefinition = {
  id: 'act-7',
  number: 7,
  title: 'Staff System Design, Cloud FinOps, Security & Tech Leadership',
  subtitle:
    'Back-of-the-envelope capacity math, $300 GCP FinOps survival, Workload Identity & PII hygiene, Staff ADRs, and P1 Git tech leadership',
  accent: '#ec4899',
  professions: ['systems', 'gcp', 'k8s', 'de', 'mlops', 'genai', 'git'],
  summary:
    'Tie every earlier layer together into production-ready Staff engineering: derive QPS, storage, Redis hot-set RAM, shards, and vector index sizing from first principles; protect $300 GCP trial budgets with FinOps circuit breakers; eliminate exported JSON keys via Workload Identity Federation and PII scrubbing; defend 10x trade-offs in ADRs; and lead safe P1 incident remediation.',
  prerequisites: ['Act 6: GenAI Internals, Hybrid RAG, Agents & Evals'],
  capstoneId: 'cap-07',
  chapters: [
    {
      id: 'ch-7-1',
      actId: 'act-7',
      number: '7.1',
      title: 'System Analysis, Requirements & Back-of-the-Envelope Capacity Design',
      subtitle:
        'NFR targets (QPS, p99, 99.9% SLO, RPO/RTO), step-by-step DAU -> QPS -> Storage -> Redis -> Shard -> Vector sizing, and end-to-end multi-tier dataflow',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops', 'genai', 'gcp'],
      painFirst: {
        headline: 'System Designed Without Capacity Math Collapses at 10x Spike While Billing 6x Over-Provisioned VMs',
        scenario:
          'A team ships a fintech RAG + transaction analytics platform straight from a prototype diagram without calculating peak QPS, 3-year WAL/index growth, Redis hot-set size, or HNSW RAM. At payday traffic (4x diurnal peak), Postgres runs out of connections, unsharded tables miss p99=200ms SLO, and the vector index spills to disk causing 9-second tail latencies.',
        failureCost:
          'Payday outages violate availability SLAs, unindexed vector scans time out Cloud Run requests, and emergency vertical scaling triggers runaway monthly cloud spend.',
      },
      sections: [
        {
          heading: '1. Functional vs Non-Functional Requirements (NFRs: QPS, p99, Durability, Availability, RPO/RTO)',
          paragraphs: [
            'Functional requirements define what the platform does (ingest payment events, join PIT features, answer hybrid RAG tickets, run analytical rollups). Non-Functional Requirements (NFRs) dictate the physical architecture: read/write QPS split, p50/p95/p99 latency budgets, durability guarantees (e.g., 11-nines object storage vs WAL-synced ACID commits), availability (`99.9%` allows 43.8 min downtime/month; `99.99%` allows only 4.38 min/month), and disaster recovery bounds.',
            'Always pin **RPO** (Recovery Point Objective: maximum acceptable data loss, e.g., <= 1 min via continuous WAL archiving or cross-region replication) and **RTO** (Recovery Time Objective: maximum restore time, e.g., <= 15 min via automated replica promotion or stateless IaC redeploy) before picking storage engines.',
          ],
          bullets: [
            'Availability math: 99.9% = ~43.8 min/mo error budget; 99.95% = ~21.9 min/mo; 99.99% = ~4.38 min/mo.',
            'Separate hot-path OLTP/API SLO (p99 < 150ms) from analytical Lakehouse SLO (p95 < 3s) and async LLM batch jobs.',
            'Document read:write ratio early (e.g., 20:1 read-heavy support RAG vs 2:1 write-heavy payment ledger).',
          ],
          takeaway:
            'Architecture choices only become defensible once tied to explicit NFR numbers for QPS, p99 latency, availability, RPO, and RTO.',
        },
        {
          heading: '2. Step-by-Step Back-of-the-Envelope Capacity Derivation (DAU -> Vector & Shard Sizing)',
          paragraphs: [
            'Walk through a concrete example: 2,000,000 DAU averaging 15 API reads and 2 write events/day -> 30M reads/day (~347 avg read QPS) and 4M writes/day (~46 avg write QPS). Multiplying by a 4x payday/lunch peak factor gives ~1,400 peak read QPS and ~185 peak write QPS. At 2 KB average payload, peak network bandwidth stays modest (~3.2 MB/s), easily served by Cloud Run or 2-3 regional API pods.',
            'Storage and memory sizing uncover the real bottlenecks: 4M writes/day * 2 KB = 8 GB/day raw -> ~8.8 TB over 3 years raw, or ~35 TB after 1.3x B-tree index overhead and 3x replication. Sizing Redis for the 20% daily hot-working set (`0.20 * 8 GB = 1.6 GB`, x 2x metadata headroom = ~4 GB Memorystore/Redis) absorbs >80% of repeat reads. Meanwhile, 5M document chunks at 1024-dim `halfvec` (2 bytes/dim) + HNSW links require `5M * (2,048 + 128) * 1.4 ~= 15.2 GB` pure index RAM—proving a single 16 GB DB node cannot safely hold both OLTP tables and the full HNSW graph.',
          ],
          bullets: [
            '1. DAU -> Avg QPS (`daily_ops / 86,400`) -> Peak QPS (`3x-5x` burst factor).',
            '2. Bandwidth (`peak_qps * avg_payload_bytes`), distinguishing ingress vs fan-out egress.',
            '3. 3-year Storage (`daily_gb * 1095 * index_factor * replication_factor`).',
            '4. Hot-set Cache (`20% daily active keys * value_bytes * 1.5x Redis overhead`).',
            '5. Shards & Vector RAM (`total_tb / max_tb_per_shard` and `N * (D * bytes + M*8) * 1.4`).',
          ],
          takeaway:
            'Back-of-the-envelope arithmetic exposes RAM and shard cliffs in 5 minutes—before a single line of Terraform is written.',
        },
        {
          heading: '3. Connecting the Full Multi-Tier Architecture: Ingest -> OLTP/Cache -> Lakehouse -> AI Serving',
          paragraphs: [
            'Production platforms separate hot transactional state, cold columnar analytics, and AI retrieval cleanly instead of running analytical joins and ANN vector scans on the primary OLTP ledger. Events enter via API Gateway / Pub/Sub or Kafka, write atomically with Outbox rows into sharded Postgres/Cloud SQL (with Redis serving hot reads and rate limits), and stream asynchronously to GCS Parquet/Iceberg.',
            'An analytical lakehouse layer (DuckDB/Polars on Cloud Run Jobs for sub-TB workloads, BigQuery partitioned/clustered tables beyond) feeds offline Feast/Vertex feature tables and chunk pipelines. Online APIs run on stateless Cloud Run / GKE pods querying Redis, read replicas / sharded vector indices (`pgvector` or Vertex Vector Search), and Vertex AI / local quantized models.',
          ],
          bullets: [
            'Never let heavy analytical `GROUP BY` scans run against your live OLTP primary.',
            'Use consistent hashing for horizontal OLTP/cache shard scaling so adding a shard moves only `1 / (S + 1)` keys.',
            'Keep continuous WAL archiving + daily snapshot restore drills verified to hit RPO/RTO targets.',
          ],
          takeaway:
            'Decouple transactional OLTP/cache, columnar analytics, and vector/LLM serving along clear asynchronous boundaries.',
        },
      ],
      visuals: [
        {
          kind: 'embedded-sim',
          id: 'vis-7-1-gcp-blueprint',
          simId: 'gcp-blueprint',
          targetTrack: 'git-cloud',
          title: 'Interactive GCP Multi-Tier Topology & $300 Runway Lab',
          subtitle:
            'Explore how Pub/Sub, GCS, BigQuery, Cloud Run, GKE, and Vertex AI connect—and stress-test monthly credit burn.',
        },
        {
          kind: 'animated-flow',
          id: 'vis-7-1-multitier-system',
          title: 'End-to-End Multi-Tier System Architecture & DR Dataflow',
          subtitle:
            'Trace requests and data across API Gateway, Pub/Sub, Sharded OLTP + Redis, Parquet/BigQuery Lakehouse, Vector/AI Serving, and WAL Backups.',
          nodes: [
            {
              id: 'edge-pubsub',
              label: 'API Gateway & Pub/Sub',
              sublabel: 'Peak 1.4k r/s | 185 w/s',
              lane: 0,
              badge: 'INGRESS',
              gcpService: 'Pub/Sub',
              accent: 'blue',
              detail:
                'Terminates TLS, scrubs PII, enforces rate limits, routes synchronous queries to Cloud Run and durable mutation events to Pub/Sub/Kafka.',
            },
            {
              id: 'redis-hot',
              label: 'Redis Hot-Set Cache',
              sublabel: '20% working set (~4 GB)',
              lane: 0,
              badge: 'CACHE',
              accent: 'red',
              detail:
                'Caches frequent user sessions, feature lookups, and exact/semantic RAG responses to shield OLTP shards and LLM endpoints.',
            },
            {
              id: 'oltp-shards',
              label: 'Sharded OLTP + Replicas',
              sublabel: 'Consistent hash + Outbox',
              lane: 1,
              badge: 'OLTP ACID',
              accent: 'orange',
              detail:
                'Stores transactional state across consistent-hashed Postgres shards with read replicas and atomic Outbox rows for zero dual-write loss.',
            },
            {
              id: 'wal-dr',
              label: 'Cross-Region WAL & DR',
              sublabel: 'RPO <=1m | RTO <=15m',
              lane: 2,
              badge: 'BACKUP DR',
              gcpService: 'GCS',
              accent: 'yellow',
              detail:
                'Ships continuous WAL segments and daily snapshots to cross-region GCS buckets with automated point-in-time recovery drills.',
            },
            {
              id: 'lakehouse',
              label: 'Parquet + DuckDB / BQ',
              sublabel: 'Partitioned + Clustered',
              lane: 2,
              badge: 'LAKEHOUSE',
              gcpService: 'BigQuery',
              accent: 'green',
              detail:
                'Compacts CDC streams into GCS Parquet for Polars/DuckDB batch transforms and date-partitioned BigQuery feature/analytics tables.',
            },
            {
              id: 'vec-index-tier',
              label: 'Vector & Feature Tier',
              sublabel: 'halfvec / Vertex Search',
              lane: 1,
              badge: 'RETRIEVAL',
              gcpService: 'VectorSearch',
              accent: 'purple',
              detail:
                'Maintains PIT-safe online features and HNSW/ScaNN hybrid embeddings sized to keep the full graph hot in RAM.',
            },
            {
              id: 'serving-api',
              label: 'Cloud Run / Vertex API',
              sublabel: 'Scale-to-zero + GenAI',
              lane: 0,
              badge: 'SERVING',
              gcpService: 'Cloud Run',
              accent: 'green',
              detail:
                'Stateless serving tier fusing Redis cache, hybrid retrieval, and cost-routed local/Vertex Gemini inference under p99 SLOs.',
            },
          ],
          edges: [
            { from: 'edge-pubsub', to: 'redis-hot', label: 'cache lookup', animated: true },
            { from: 'edge-pubsub', to: 'oltp-shards', label: 'ACID write + outbox', animated: true },
            { from: 'oltp-shards', to: 'wal-dr', label: 'continuous WAL', animated: true },
            { from: 'oltp-shards', to: 'lakehouse', label: 'CDC -> Parquet', animated: true },
            { from: 'lakehouse', to: 'vec-index-tier', label: 'batch embed + PIT', animated: true },
            { from: 'redis-hot', to: 'serving-api', label: 'hot hit (<2ms)', animated: true },
            { from: 'vec-index-tier', to: 'serving-api', label: 'top-k + features', animated: true },
            { from: 'serving-api', to: 'oltp-shards', label: 'read replica query', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Edge Ingestion, Cache Shield & Transactional Shards',
              activeNodeIds: ['edge-pubsub', 'redis-hot', 'oltp-shards'],
              activeEdgeIndices: [0, 1],
              caption:
                'Ingress checks Redis first on reads (~80% offload) and writes mutations atomically to consistent-hashed OLTP shards with Outbox events.',
            },
            {
              title: 'Step 2: Continuous WAL Archiving & RPO/RTO Protection',
              activeNodeIds: ['oltp-shards', 'wal-dr'],
              activeEdgeIndices: [2],
              caption:
                'Continuous WAL shipping to cross-region GCS bounds RPO to <=1 min while pre-staged replicas keep failover RTO <=15 min.',
            },
            {
              title: 'Step 3: Asynchronous CDC Into Columnar Lakehouse & Vector Store',
              activeNodeIds: ['oltp-shards', 'lakehouse', 'vec-index-tier'],
              activeEdgeIndices: [3, 4],
              caption:
                'CDC feeds GCS Parquet, DuckDB/BigQuery analytics, PIT features, and L2-normalized hybrid vector indexes without touching OLTP primaries.',
            },
            {
              title: 'Step 4: Stateless API Tier Fuses Cache, Retrieval & GenAI Serving',
              activeNodeIds: ['redis-hot', 'vec-index-tier', 'serving-api', 'oltp-shards'],
              activeEdgeIndices: [5, 6, 7],
              caption:
                'Cloud Run / GKE workers serve p99 responses by combining Redis hits, hybrid RAG chunks, and read replicas.',
            },
          ],
        },
        {
          kind: 'formula-explorer',
          id: 'vis-7-1-sharding-sizing',
          formulaId: 'sharding-replication-sizing',
          title: 'Sharding, Consistent Hashing, Quorum & RPO/RTO Sizing Explorer',
          subtitle:
            'Calculate per-shard TB, consistent-hashing vs modulo key migration cost, quorum strong consistency (W+R > N), and WAL PITR intervals.',
        },
      ],
      codeComparisons: [
        {
          title: 'Executable Python Back-of-the-Envelope Capacity Estimator',
          language: 'python',
          badLabel: 'Guesswork Sizing ("Just Use 1 Big DB")',
          badCode: `# Prototype assumption without math:
# "1 million users isn't much, put OLTP + 5M 1024-dim vectors + analytics on 1 db.t3.medium (4 GB RAM)"
# Result: HNSW index alone wants ~15 GB -> constant disk thrashing & p99 = 9,400ms!`,
          goodLabel: 'Parameterized Capacity Model With Explicit Cliffs',
          goodCode: `from dataclasses import dataclass

@dataclass
class CapacityEstimate:
    peak_read_qps: float
    peak_write_qps: float
    three_yr_storage_tb: float
    redis_hot_gb: float
    hnsw_ram_gb: float

def estimate_capacity(
    dau: int = 2_000_000, reads_per_user: int = 15, writes_per_user: int = 2,
    peak_mult: float = 4.0, avg_kb: float = 2.0, repl_factor: int = 3,
    vector_count: int = 5_000_000, vector_dims: int = 1024, bytes_per_dim: int = 2,
) -> CapacityEstimate:
    avg_r = (dau * reads_per_user) / 86_400
    avg_w = (dau * writes_per_user) / 86_400
    daily_gb = (dau * writes_per_user * avg_kb) / (1024 ** 2)
    three_yr_tb = (daily_gb * 365 * 3 * 1.3 * repl_factor) / 1024
    redis_hot_gb = daily_gb * 0.20 * 2.0
    hnsw_ram_gb = (vector_count * (vector_dims * bytes_per_dim + 128) * 1.4) / (1024 ** 3)
    return CapacityEstimate(
        peak_read_qps=round(avg_r * peak_mult, 1),
        peak_write_qps=round(avg_w * peak_mult, 1),
        three_yr_storage_tb=round(three_yr_tb, 2),
        redis_hot_gb=round(redis_hot_gb, 2),
        hnsw_ram_gb=round(hnsw_ram_gb, 2),
    )`,
          explanation:
            'Encoding capacity math as checked Python dataclasses makes 1x vs 10x architecture thresholds auditable in PR reviews and ADRs.',
        },
      ],
      internalsCallouts: [
        {
          title: '86,400 Seconds/Day Shortcuts & 4x Diurnal Peak Rule',
          summary:
            '1 million requests/day is ~11.6 avg QPS (~10^6 / 10^5 = ~10 QPS mental anchor) and ~40-60 QPS at peak.',
          formula: 'Peak_QPS = (DAU * Actions_per_Day / 86,400) * Peak_Multiplier (3x-5x)',
          deepDive: [
            'Traffic is never flat across 24 hours; lunch/evening spikes and regional paydays routinely hit 3x-5x daily averages.',
            'Provision read replicas and autoscaling ceilings against Peak QPS plus 30% headroom so a single AZ loss does not saturate surviving nodes.',
          ],
        },
        {
          title: 'Dynamo-Style Quorum & RPO/RTO Rules',
          summary:
            'Strong consistency requires overlapping read and write quorums.',
          formula: 'Strong_Consistency iff W + R > N   |   Tolerance = N - max(W, R) node failures',
          deepDive: [
            'For N=3, W=2, R=2 guarantees strong read-your-writes consistency while tolerating 1 node failure.',
            'For RPO=0 synchronous replication across regions adds cross-AZ/region RTT to every commit; asynchronous WAL shipping achieves RPO <=1 min with low local latency.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Run', 'Cloud SQL / AlloyDB', 'Memorystore Redis', 'Pub/Sub', 'GCS + BigQuery', 'Vertex AI'],
        pattern:
          'Map each tier explicitly: Pub/Sub for durable ingress, Cloud SQL/Postgres (or partitioned sharded DB) + Memorystore Redis for hot OLTP, GCS Parquet + partitioned BigQuery for analytics, and Cloud Run + Vertex AI APIs for serving.',
        creditGuardrail:
          'Do not over-provision Memorystore HA or multi-node Cloud SQL primaries prematurely for <100 QPS hobby traffic; size dev environments to small single-zone tiers or local Docker Compose while keeping 10x math ready in `CAPACITY_SHEET.md`.',
      },
      quiz: [
        {
          id: 'q-7-1-1',
          question:
            'An application serves 8.64 million read requests per day with a 4x diurnal peak multiplier. What is the peak read QPS?',
          options: [
            {
              id: 'a',
              label: '100 QPS',
              explanation: '100 QPS is the 24-hour average (8,640,000 / 86,400 = 100), not the 4x peak.',
            },
            {
              id: 'b',
              label: '400 QPS',
              explanation:
                'Correct! 8,640,000 / 86,400 = 100 avg QPS * 4x peak multiplier = 400 peak read QPS.',
            },
            {
              id: 'c',
              label: '1,600 QPS',
              explanation: 'That would represent a 16x spike multiplier.',
            },
            {
              id: 'd',
              label: '25 QPS',
              explanation: 'You must multiply by the peak factor, not divide.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-1-2',
          question:
            'Roughly how much monthly downtime does a `99.9%` availability SLO permit before breaching SLA error budget?',
          options: [
            {
              id: 'a',
              label: '4.38 minutes',
              explanation: '4.38 minutes/month corresponds to 99.99% (four nines).',
            },
            {
              id: 'b',
              label: '43.8 minutes',
              explanation:
                'Correct! 0.001 * 30.4 days * 24 hr * 60 min ~= 43.8 minutes/month.',
            },
            {
              id: 'c',
              label: '7.3 hours',
              explanation: '7.3 hours corresponds to 99% (two nines).',
            },
            {
              id: 'd',
              label: '24 hours',
              explanation: '24 hours/month is roughly 96.7% availability.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-1-3',
          question:
            'Why does consistent hashing (`1/(S+1)`) outperform `hash(key) % S` when scaling a 5-shard database to 6 shards?',
          options: [
            {
              id: 'a',
              label: 'Consistent hashing moves only ~16.7% (`1/6`) of keys, whereas modulo hashing reshuffles ~83.3% (`5/6`) across the cluster.',
              explanation:
                'Correct! Modulo changes every bucket boundary simultaneously, causing massive cache misses and backfill IO.',
            },
            {
              id: 'b',
              label: 'Consistent hashing removes the need for replication.',
              explanation: 'Sharding partitions keys; replication still provides durability and read scale.',
            },
            {
              id: 'c',
              label: 'Modulo hashing cannot store UUID strings.',
              explanation: 'UUIDs hash easily to integers; the issue is rebalancing churn when S changes.',
            },
            {
              id: 'd',
              label: 'Consistent hashing guarantees RPO=0 across continents automatically.',
              explanation: 'RPO depends on synchronous replication/WAL durability, not ring partitioning.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-12', 'fc-theory-07', 'fc-theory-08'],
      relatedDrillIds: ['genai-pgvector-hnsw-2000-mrl'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-2',
      actId: 'act-7',
      number: '7.2',
      title: 'Cloud FinOps, GCP $300 Free-Credit Survival & Graceful Degradation',
      subtitle:
        'Always-Free tiers vs silent credit drains, Redis exact/semantic caching, tiered model routing, circuit breakers, and cost kill switches',
      estimatedMinutes: 30,
      professions: ['gcp', 'systems', 'genai', 'mlops'],
      painFirst: {
        headline: 'A Quiet Staging Stack Drains $300 in 11 Days Before a Single Real User Logs In',
        scenario:
          'You deploy a Cloud Run API (`min-instances=2`), a Cloud NAT gateway with static IPs, a 24/7 Vertex AI L4 endpoint for tests, and an unpartitioned BigQuery dashboard refreshing every 15 minutes. Nobody uses the staging app over the weekend—yet by day 11 your $300 GCP trial credit hits $0 and services suspend.',
        failureCost:
          'Unexpected cloud bills freeze CI/demo environments right before review, while uncached frontier LLM loops turn modest traffic spikes into $500+ weekend surprises.',
      },
      sections: [
        {
          heading: '1. GCP Always-Free Allowances vs Silent Credit Traps',
          paragraphs: [
            'GCP Always-Free covers generous baseline primitives when configured intentionally: Cloud Run (2M requests + 180k vCPU-sec/mo with `min-instances=0`), BigQuery (1 TB queries + 10 GB storage/mo), Pub/Sub (10 GB/mo), and GCS (5 GB-mo in US regions).',
            'Conversely, a handful of "convenient" checkboxes act as silent 24/7 credit drains: **24/7 Vertex AI L4 endpoints** (~$550-$680/mo), **Cloud Composer** (~$265/mo managed GKE Airflow), **Cloud NAT gateways** (hourly gateway fee + per-GB egress processing), idle **static external IPs**, Cloud Run `min-instances >= 1` (~$18+/mo per idle vCPU), always-on Feature Store nodes, and unpartitioned BigQuery `SELECT *` queries at $6.25/TB.',
          ],
          bullets: [
            'Audit every Terraform/CLI resource for `per-hour` idle charges before applying.',
            'Enforce `require_partition_filter = true` and `maximum_bytes_billed` on BigQuery queries.',
            'Replace Cloud Composer cron schedules with Cloud Scheduler + scale-to-zero Cloud Run Jobs.',
          ],
          takeaway:
            'Scale-to-zero serverless + partitioned scans keep idle cloud spend near $0; always-on GPUs, NAT gateways, and Composer kill $300 trials in weeks.',
        },
        {
          heading: '2. Redis Exact & Semantic Caching + Tiered Model Routing',
          paragraphs: [
            'The cheapest LLM call is the one you never make. Layer Redis exact-match caching (keyed by normalized query + tenant + corpus version SHA) in front of retrieval and generation so repeated FAQ/healthcheck queries return in <2 ms at $0 inference cost. Optional semantic caching (embedding cosine >= 0.96 + exact tenant & intent match + short TTL) catches minor phrasing variants—never raise semantic tolerance loosely on financial/auth queries where one word flips polarity.',
            'When cache misses occur, route traffic by complexity: deterministic rules or small/quantized local/Flash models handle 80% of straightforward routing and extraction, escalating to frontier Vertex AI Gemini only when confidence falls below threshold or complex multi-hop reasoning is required.',
          ],
          bullets: [
            'Cache key MUST include `tenant_id`, `corpus_version`, and `prompt_version` so stale or cross-tenant hits are impossible.',
            'Semantic cache threshold must be strict (`cosine >= 0.96` + entity ID equality check) to avoid mixing up order IDs (`ORD-101` vs `ORD-102`).',
            'Tiered routing slashes blended token spend by 60%-85% while keeping frontier fallback quality.',
          ],
          takeaway:
            'Combine tenant-safe Redis caching with confidence-based tiered model routing to keep p99 low and token bills 5x smaller.',
        },
        {
          heading: '3. Circuit Breakers, Graceful Degradation & Hard Budget Kill Switches',
          paragraphs: [
            'When an upstream LLM API rate-limits (`429`), slows past timeout budget, or approaches daily spend caps, synchronous retries without bounds trigger cascading thread exhaustion. Wrap external model and vector calls in a **circuit breaker** (`CLOSED` -> `OPEN` after consecutive failure/latency threshold -> `HALF-OPEN` probe) paired with exponential backoff + full jitter.',
            'During `OPEN` state or budget throttling, degrade gracefully instead of throwing HTTP 500: return cached FAQ matches, raw BM25 search citations with a "AI summary temporarily unavailable" banner, or a deterministic rule-based triage state. Configure GCP Billing Budgets at 25%, 50%, and 80% sending Pub/Sub alerts to trigger automated quota throttling or non-prod endpoint teardown.',
          ],
          bullets: [
            'Degraded fallback path: Redis cached answer -> BM25 top-3 runbook links -> static safe guidance.',
            'Attach hard per-request timeouts (`connect=1s, read=6s`) so slow LLM calls never stall Cloud Run concurrency slots.',
            'Never disable billing alerts on sandbox projects—wire 50%/80% Pub/Sub hooks to disable expensive Vertex endpoints automatically.',
          ],
          takeaway:
            'Circuit breakers + deterministic fallbacks keep user workflows alive during LLM outages while automated budget alerts protect your wallet.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-7-2-finops-routing',
          title: 'FinOps Model Router, Cache Shield & Circuit Breaker Flow',
          subtitle:
            'Watch how requests check Redis caches, route across cheap vs frontier tiers, trip circuit breakers on failure, and guard the $300 budget.',
          nodes: [
            {
              id: 'api-ingress',
              label: 'Cloud Run API',
              sublabel: 'min-instances=0 | 2M free',
              lane: 1,
              badge: 'SCALE-TO-0',
              gcpService: 'Cloud Run',
              accent: 'blue',
              detail:
                'Stateless API scaling down to zero idle instances; enforces per-tenant rate limits and strict upstream timeouts.',
            },
            {
              id: 'redis-cache',
              label: 'Redis Exact / Semantic Cache',
              sublabel: 'Tenant + corpus SHA keyed',
              lane: 0,
              badge: '$0 CACHE HIT',
              accent: 'green',
              detail:
                'Serves repeated queries in <2 ms. Keys include tenant_id, corpus_version, and exact entity tokens to prevent cross-entity semantic collisions.',
            },
            {
              id: 'tier-router',
              label: 'Cost-Aware Tier Router',
              sublabel: 'Rule / Flash vs Frontier',
              lane: 1,
              badge: 'ROUTER',
              accent: 'yellow',
              detail:
                'Dispatches deterministic/simple lookups to cheap 8B/Flash tiers and escalates only low-confidence complex queries to frontier models.',
            },
            {
              id: 'vertex-frontier',
              label: 'Vertex Gemini Pay-Per-Tok',
              sublabel: 'Zero idle GPU VM cost',
              lane: 2,
              badge: 'METERED API',
              gcpService: 'Vertex GenAI',
              accent: 'purple',
              detail:
                'Token-metered managed endpoint avoiding 24/7 L4 VM charges (~$612/mo), gated by circuit breaker and daily token caps.',
            },
            {
              id: 'circuit-fallback',
              label: 'Circuit Breaker Fallback',
              sublabel: 'BM25 cited links + safe UI',
              lane: 0,
              badge: 'DEGRADED OK',
              accent: 'orange',
              detail:
                'When upstream 429/5xx trips the breaker or daily spend threshold fires, returns deterministic BM25 runbook snippets without crashing.',
            },
            {
              id: 'budget-guard',
              label: 'Billing Budget + Kill Switch',
              sublabel: '25% / 50% / 80% Pub/Sub',
              lane: 2,
              badge: '$300 GUARD',
              gcpService: 'Billing',
              accent: 'red',
              detail:
                'Tracks burn rate daily and automatically tears down non-prod GPU endpoints or flips router mode to cheap/cached-only at threshold.',
            },
          ],
          edges: [
            { from: 'api-ingress', to: 'redis-cache', label: 'check exact/safe cache', animated: true },
            { from: 'redis-cache', to: 'tier-router', label: 'cache miss', animated: true },
            { from: 'tier-router', to: 'vertex-frontier', label: 'escalate complex', animated: true },
            { from: 'tier-router', to: 'circuit-fallback', label: 'breaker OPEN / fast rule', dashed: true },
            { from: 'vertex-frontier', to: 'circuit-fallback', label: '429/timeout trip', dashed: true },
            { from: 'vertex-frontier', to: 'budget-guard', label: 'token meter', animated: true },
            { from: 'budget-guard', to: 'tier-router', label: 'cap frontier spend', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1: Scale-to-Zero Ingress Shielded by Redis Cache',
              activeNodeIds: ['api-ingress', 'redis-cache'],
              activeEdgeIndices: [0],
              caption:
                'Cloud Run handles burst traffic without idle min-instance burn while Redis absorbs exact and safe entity-scoped hits at $0 token cost.',
            },
            {
              title: 'Step 2: Tiered Routing Escalates Only Cache Misses That Need Frontier Reasoning',
              activeNodeIds: ['redis-cache', 'tier-router', 'vertex-frontier'],
              activeEdgeIndices: [1, 2],
              caption:
                'Cheap deterministic or small Flash models resolve routine queries; only complex low-confidence cases hit token-metered Vertex AI Gemini.',
            },
            {
              title: 'Step 3: Circuit Breaker Delivers Graceful Degradation Under Spikes',
              activeNodeIds: ['tier-router', 'vertex-frontier', 'circuit-fallback'],
              activeEdgeIndices: [3, 4],
              caption:
                'Repeated timeouts or 429s open the circuit breaker and fall back cleanly to cited BM25 runbook excerpts.',
            },
            {
              title: 'Step 4: Billing Pub/Sub Hook Enforces Hard $300 Runway Guard',
              activeNodeIds: ['vertex-frontier', 'budget-guard', 'tier-router'],
              activeEdgeIndices: [5, 6],
              caption:
                'Budget alerts at 25%/50%/80% automatically restrict frontier routing and prevent unexpected weekend overruns.',
            },
          ],
        },
        {
          kind: 'formula-explorer',
          id: 'vis-7-2-bq-cost',
          formulaId: 'bigquery-scan-cost',
          title: 'BigQuery Partition & Clustering $300 Credit Burn Explorer',
          subtitle:
            'Compare `SELECT *` full-table scans ($6.25/TiB) against partitioned + clustered analytical queries under the 1 TiB Always-Free tier.',
        },
      ],
      codeComparisons: [
        {
          title: 'Cloud Run & BigQuery FinOps Manifest + Query Guardrails',
          language: 'yaml',
          badLabel: 'Credit-Burning Defaults',
          badCode: `# Cloud Run service:
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "2"   # 24/7 idle billing!
# BigQuery dashboard SQL:
# SELECT * FROM analytics.events WHERE tenant_id = 'my-shop'; -- Full multi-TB scan!`,
          goodLabel: 'Scale-to-Zero + Partitioned Bounded Query',
          goodCode: `# Cloud Run service (scale-to-zero):
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        autoscaling.knative.dev/maxScale: "5"
# BigQuery SQL with partition filter + column pruning + dry-run byte cap:
# SELECT event_id, status, amount_myr
# FROM analytics.events
# WHERE event_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY) AND tenant_id = @tenant;`,
          explanation:
            'Setting `minScale: "0"` keeps idle Cloud Run compute at $0 within the 2M-request free tier, while selecting explicit columns over partitioned date ranges prevents $6.25/TB BigQuery credit burn.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why Semantic Caching Needs Entity-ID Guards',
          summary:
            'Two queries differing only by an ID (`status of ORD-1001` vs `status of ORD-1002`) score ~0.99 cosine similarity.',
          deepDive: [
            'A naive semantic cache returns ORD-1001’s answer for ORD-1002—a severe data-integrity and privacy bug.',
            'Include extracted entity IDs, `tenant_id`, and `acl_hash` in an exact-match metadata filter BEFORE checking semantic similarity >= 0.96.',
          ],
        },
        {
          title: 'Hidden VPC Cost Traps: Cloud NAT & Static External IPs',
          summary:
            'Managed NAT gateways bill per gateway-hour (~$32/mo) plus per-GB data processed even on light test clusters.',
          deepDive: [
            'Use Private Google Access for GCP APIs (GCS, BigQuery, Artifact Registry) to avoid NAT egress billing.',
            'Release unused reserved static external IPs (`gcloud compute addresses list`), which bill hourly whenever unattached.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Billing Budgets', 'Cloud Run (minScale=0)', 'BigQuery (partitioned)', 'Vertex AI Batch / GenAI API'],
        pattern:
          'Build on Always-Free primitives (Cloud Run scale-to-zero, 1 TB/mo partitioned BigQuery, 5 GB GCS, 10 GB Pub/Sub) with Redis caching and circuit-breaker degradation.',
        creditGuardrail:
          'Create automated Cloud Billing Budgets at 25% ($75), 50% ($150), and 80% ($240) wired to Pub/Sub notifications that halt non-essential training jobs and keep production endpoints below $1/day.',
      },
      quiz: [
        {
          id: 'q-7-2-1',
          question:
            'Which set of GCP resources burns a $300 trial budget fastest while sitting completely idle?',
          options: [
            {
              id: 'a',
              label: 'Cloud Run (`min-instances=0`) and 3 GB GCS Standard storage.',
              explanation: 'Both stay completely inside Always-Free tiers when idle.',
            },
            {
              id: 'b',
              label: 'A 24/7 Vertex AI L4 GPU endpoint (~$612/mo), Cloud Composer (~$265/mo), and Cloud NAT + idle static IPs.',
              explanation:
                'Correct! Hourly billed GPUs, always-on Airflow GKE clusters, and NAT gateways consume credits continuously regardless of traffic.',
            },
            {
              id: 'c',
              label: 'Partitioned BigQuery queries scanning 200 GB/month total.',
              explanation: '200 GB/month fits well under the 1 TB/month Always-Free scan allowance.',
            },
            {
              id: 'd',
              label: 'Pub/Sub topic transferring 2 GB/month.',
              explanation: '10 GB/month of Pub/Sub traffic is Always-Free.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-2-2',
          question:
            'Why is a naive vector-only Redis semantic cache dangerous for customer support or order lookup queries?',
          options: [
            {
              id: 'a',
              label: 'Redis cannot store floating-point timestamps.',
              explanation: 'Redis hashes/strings store numbers and JSON easily.',
            },
            {
              id: 'b',
              label: 'Queries differing only by order ID or user (`ORD-101` vs `ORD-102`) have ~0.99 cosine similarity and risk returning another entity’s data.',
              explanation:
                'Correct! Always scope cache keys by `tenant_id`, entity IDs, and corpus SHA before checking semantic similarity.',
            },
            {
              id: 'c',
              label: 'Semantic caching disables Cloud Run scale-to-zero.',
              explanation: 'Redis caching reduces Cloud Run CPU load.',
            },
            {
              id: 'd',
              label: 'Semantic caching forces BigQuery full-table scans.',
              explanation: 'Cache hits bypass warehouse queries entirely.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-2-3',
          question:
            'When a circuit breaker trips OPEN because an upstream Vertex Gemini endpoint returns HTTP 429 spikes, what should the API return?',
          options: [
            {
              id: 'a',
              label: 'Loop synchronously without sleep until the request eventually succeeds.',
              explanation: 'Tight retries amplify outage storms and exhaust API worker slots.',
            },
            {
              id: 'b',
              label: 'Serve cached FAQ answers or deterministic BM25 runbook citations immediately with a degraded-mode status notice.',
              explanation:
                'Correct! Graceful degradation preserves user utility while letting upstream rate limits recover.',
            },
            {
              id: 'c',
              label: 'Disable TLS verification to bypass rate limits.',
              explanation: 'TLS verification is unrelated to 429 quotas and breaks security.',
            },
            {
              id: 'd',
              label: 'Spawn 50 Cloud Composer environments automatically.',
              explanation: 'Spawning Composer destroys budget and does not fix API rate limits.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-13', 'fc-theory-06'],
      relatedDrillIds: ['gcp-iam-overprivileged-sa', 'genai-rtx4070-kv-cache-oom'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-3',
      actId: 'act-7',
      number: '7.3',
      title: 'Security, GCP IAM / Workload Identity, PII Hygiene & Data/AI Provenance',
      subtitle:
        'Least-privilege IAM vs Editor/Owner keys, keyless Workload Identity Federation, pre-embedding PII redaction, and immutable commit/model provenance',
      estimatedMinutes: 30,
      professions: ['gcp', 'systems', 'genai', 'de', 'git'],
      painFirst: {
        headline: 'An Exported `roles/owner` JSON Key Leaks in CI Logs While Raw MyKad Numbers Land Inside Vector Embeddings',
        scenario:
          'A team copies a static `service-account.json` file with `roles/owner` into GitHub Secrets to deploy Cloud Run. An `env` debug step exposes credentials in workflow logs, and meanwhile support pipelines embed raw customer MyKad/IC numbers, emails, and phone numbers straight into pgvector and Vertex AI evaluation logs.',
        failureCost:
          'Full GCP project compromise, irreversible exposure of sensitive PII across vector stores and LLM telemetry, and zero audit trail showing which model version or dataset produced a disputed output.',
      },
      sections: [
        {
          heading: '1. Least-Privilege IAM & Keyless Workload Identity Federation (WIF)',
          paragraphs: [
            'Never assign `roles/editor` or `roles/owner` to applications or CI deployers. Split identities cleanly: the **CI Deployer Service Account** gets only `roles/artifactregistry.writer`, `roles/run.developer`, and `roles/iam.serviceAccountUser` scoped strictly to the runtime service account; the **Cloud Run Runtime Service Account** gets only `roles/cloudsql.client`, `roles/aiplatform.user`, and specific bucket/secret accessor roles on named resources.',
            'Eliminate exported JSON Service Account private keys completely. On GitHub Actions, configure **Workload Identity Federation (WIF)** so GitHub issues a short-lived OIDC JWT signed for your specific repository/branch (`attribute.repository == "org/repo"`), which GCP Security Token Service exchanges in memory for a minute-lived impersonated token. Inside GKE, bind Kubernetes ServiceAccounts directly via GKE Workload Identity.',
          ],
          bullets: [
            'Zero static JSON keys in GitHub Secrets, `.env`, or laptop Downloads folders.',
            'Restrict WIF attribute conditions to your trusted repo AND protected branch (`refs/heads/main`) for prod deploys.',
            'Separate CI build/deploy SA permissions from runtime app SA permissions.',
          ],
          takeaway:
            'Replace static JSON keys with short-lived OIDC Workload Identity Federation tokens bound to narrow resource-level IAM roles.',
        },
        {
          heading: '2. Pre-Ingestion PII Hygiene Across Logs, Embeddings & LLM Prompts',
          paragraphs: [
            'Treating PII cleanup as a UI-only display mask is fatal: once raw MyKad/NRIC (`YYMMDD-PB-####`), phone numbers, emails, or payment PANs reach structured logs, BigQuery tables, vector embeddings, or external LLM APIs, they replicate across backups and telemetry stores. Worse, embedding inversion research shows dense vectors retain recoverable lexical fragments.',
            'Scrub and tokenize PII deterministically at the **ingestion/API gateway boundary** BEFORE writing logs, generating embeddings, or calling LLMs. Apply regex/checksum validators locally at $0 cost (e.g., Luhn card check, MyKad pattern, email/phone masking -> `[REDACTED_MYKAD]`), optionally sampling high-risk buckets with GCP Sensitive Data Protection (Cloud DLP) for audit verification.',
          ],
          bullets: [
            'Scrub sensitive fields BEFORE `logger.info(...)`, BEFORE `embed(chunk)`, and BEFORE `llm.chat(...)`.',
            'Never serialize raw HTTP headers (`Authorization`, `Cookie`) or full DB DSNs in exception stack traces.',
            'Add automated unit tests proving raw MyKad, phone, and email strings never appear in emitted logs or stored vector text.',
          ],
          takeaway:
            'Redact PII once at the ingress boundary so raw secrets never touch logs, vector databases, or LLM context windows.',
        },
        {
          heading: '3. Cryptographic Data, Model & Git Commit Provenance',
          paragraphs: [
            'When a regulated fintech or healthcare user disputes an automated AI decision six months later, you must reconstruct the exact chain of custody. Record an immutable provenance envelope per artifact and release: `git_commit_sha`, `dataset_sha256`, `embedding_model_id`, `prompt_template_hash`, `eval_report_sha`, and `deploy_digest` (container image `sha256:...`, never mutable `:latest` tags).',
            'Store provenance manifests in append-only GCS object-locked buckets or signed BigQuery/Postgres audit tables alongside release tags in Git. Combined with `git_audit.py` secret scanning, provenance ensures every shipped behavior maps back to an audited PR and passing eval report.',
          ],
          bullets: [
            'Pin container deploys by immutable SHA256 digest (`image@sha256:...`), never mutable `:latest` tags.',
            'Link every model/RAG release tag (`v1.0.0`) to its golden dataset SHA256 and CI eval pass record.',
            'Run secret scanners (`git_audit.py` / gitleaks) in pre-commit and CI before pushing branches.',
          ],
          takeaway:
            'Pair keyless IAM and ingress PII scrubbing with SHA-pinned artifact and Git provenance so every AI output is auditable end-to-end.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-7-3-wif-pii-provenance',
          title: 'Keyless Workload Identity Federation, PII Redaction & Provenance Chain',
          subtitle:
            'Follow how OIDC replaces static JSON keys, ingress scrubbers protect embeddings/logs, and SHA digests anchor audit trails.',
          nodes: [
            {
              id: 'gh-oidc',
              label: 'GitHub Actions / GKE Pod',
              sublabel: 'Ephemeral OIDC JWT',
              lane: 0,
              badge: 'ZERO KEYS',
              accent: 'blue',
              detail:
                'Requests a short-lived signed OIDC token scoped to `repository` and `ref: refs/heads/main`, storing zero static JSON secrets.',
            },
            {
              id: 'gcp-sts',
              label: 'GCP WIF Pool & STS',
              sublabel: 'Verify claims -> 10m token',
              lane: 0,
              badge: 'OIDC TRUST',
              gcpService: 'IAM WIF',
              accent: 'green',
              detail:
                'Validates GitHub/GKE OIDC signature and attribute conditions, returning a short-lived token impersonating a narrow deployer SA.',
            },
            {
              id: 'least-sa',
              label: 'Scoped Deploy / App SA',
              sublabel: 'run.developer / aiplatform',
              lane: 1,
              badge: 'LEAST PRIV',
              gcpService: 'IAM Roles',
              accent: 'yellow',
              detail:
                'Strictly forbids `roles/owner` or `roles/editor`; limits CI to Artifact Registry push + Cloud Run deploy using immutable SHA256 image digests.',
            },
            {
              id: 'pii-scrubber',
              label: 'Ingress PII Redactor',
              sublabel: 'Mask NRIC/PAN/Email/Tel',
              lane: 1,
              badge: 'PII GATE',
              accent: 'red',
              detail:
                'Deterministically scrubs MyKad, card PANs, emails, and phones BEFORE logs, embeddings, or LLM prompts are generated.',
            },
            {
              id: 'ai-data-tier',
              label: 'Scoped Vector & Vertex AI',
              sublabel: 'Clean chunks + TLS + ACL',
              lane: 2,
              badge: 'PROTECTED',
              gcpService: 'Vertex AI',
              accent: 'purple',
              detail:
                'Stores and retrieves only PII-scrubbed chunks tagged with tenant ACL metadata.',
            },
            {
              id: 'provenance-log',
              label: 'Immutable Provenance Log',
              sublabel: 'Git SHA + Data + Digest',
              lane: 2,
              badge: 'AUDIT TRAIL',
              gcpService: 'Cloud Audit',
              accent: 'orange',
              detail:
                'Captures git_sha, dataset_sha256, container digest, and eval score per release for forensic reproducibility.',
            },
          ],
          edges: [
            { from: 'gh-oidc', to: 'gcp-sts', label: 'present OIDC JWT', animated: true },
            { from: 'gcp-sts', to: 'least-sa', label: 'short-lived STS token', animated: true },
            { from: 'least-sa', to: 'ai-data-tier', label: 'deploy sha256 digest', animated: true },
            { from: 'pii-scrubber', to: 'ai-data-tier', label: 'scrubbed text only', animated: true },
            { from: 'least-sa', to: 'provenance-log', label: 'record deploy SHA', animated: true },
            { from: 'ai-data-tier', to: 'provenance-log', label: 'dataset + prompt hash', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Exchange OIDC JWT via GCP Workload Identity Federation',
              activeNodeIds: ['gh-oidc', 'gcp-sts', 'least-sa'],
              activeEdgeIndices: [0, 1],
              caption:
                'GitHub Actions or GKE exchanges a signed OIDC token for a minute-lived, attribute-gated STS token—zero JSON keys exist to leak.',
            },
            {
              title: 'Step 2: Enforce Least-Privilege Deployment With Immutable Digests',
              activeNodeIds: ['least-sa', 'ai-data-tier'],
              activeEdgeIndices: [2],
              caption:
                'Narrow deployer roles deploy exact `sha256` container images without ever granting `roles/owner` or project-wide access.',
            },
            {
              title: 'Step 3: Scrub PII at Ingress Before Embeddings or LLM Prompts',
              activeNodeIds: ['pii-scrubber', 'ai-data-tier'],
              activeEdgeIndices: [3],
              caption:
                'Deterministic redactors remove MyKad, phone, email, and card numbers before logs, pgvector chunks, or Vertex AI prompts see them.',
            },
            {
              title: 'Step 4: Seal End-to-End Provenance Ledger',
              activeNodeIds: ['least-sa', 'ai-data-tier', 'provenance-log'],
              activeEdgeIndices: [4, 5],
              caption:
                'Every production decision traces cleanly back to its Git commit, golden eval SHA, dataset hash, and container digest.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Keyless GitHub OIDC WIF + Ingress PII Scrubbing vs Static Owner Key',
          language: 'yaml',
          badLabel: 'Static Owner JSON Key & Raw PII Logging',
          badCode: `# .github/workflows/deploy.yml
- uses: google-github-actions/auth@v2
  with:
    credentials_json: \${{ secrets.GCP_OWNER_SA_KEY_JSON }}  # Long-lived roles/owner key!

# app/ingest.py
# logger.info(f"Ticket received: {raw_body}")  # Logs raw MyKad 940102-14-5521 & phone!`,
          goodLabel: 'OIDC WIF + Least-Privilege + Pre-Embed Scrubber',
          goodCode: `# .github/workflows/deploy.yml (requires permissions: id-token: write)
- uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: \${{ vars.GCP_WIF_PROVIDER }}
    service_account: "ci-deployer@my-project.iam.gserviceaccount.com"

# app/pii.py (called BEFORE logging, embedding, or LLM calls)
import re
MYKAD_RE = re.compile(r"\\b\\d{6}-\\d{2}-\\d{4}\\b")
EMAIL_RE = re.compile(r"\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b")

def scrub_pii(text: str) -> str:
    text = MYKAD_RE.sub("[REDACTED_MYKAD]", text)
    return EMAIL_RE.sub("[REDACTED_EMAIL]", text)`,
          explanation:
            'OIDC WIF deletes static JSON key management completely, while invoking `scrub_pii()` before logging or embedding guarantees sensitive tokens never enter vector stores or telemetry.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why Embeddings Are Not One-Way Encryption',
          summary:
            'Dense embedding vectors preserve semantic and lexical proximity that inversion decoders can partially reconstruct.',
          deepDive: [
            'Never assume embedding a sensitive customer document makes its PII safe inside a shared vector table.',
            'Combine pre-embedding PII scrubbing with strict SQL/Qdrant tenant ACL filters on every retrieval call.',
          ],
        },
        {
          title: 'WIF Attribute Condition Hardening',
          summary:
            'Creating a GitHub WIF provider without an `attribute_condition` lets ANY public GitHub repo impersonate your GCP project.',
          deepDive: [
            "Always enforce `--attribute-condition=\"assertion.repository_owner == 'your-org' && assertion.repository == 'your-org/your-repo'\"`.",
            'Scope production deploy service accounts further to `assertion.ref == "refs/heads/main"`.',
          ],
        },
      ],
      gcpNotes: {
        services: ['IAM Workload Identity Federation', 'Secret Manager', 'Cloud Audit Logs', 'Cloud DLP (optional sampling)'],
        pattern:
          'Authenticate CI via GitHub OIDC -> GCP WIF STS tokens and GKE pods via GKE Workload Identity; redact PII deterministically in-process before logs/embeddings/Vertex AI calls.',
        creditGuardrail:
          'Cloud DLP inspects bytes per GB ($1-$3/GB). On a $300 budget, run free deterministic regex/checksum scrubbers in Python across 100% of ingestion traffic and reserve Cloud DLP only for periodic compliance audits on small samples.',
      },
      quiz: [
        {
          id: 'q-7-3-1',
          question:
            'Why is Workload Identity Federation (WIF) strictly safer than storing a GCP Service Account JSON key in GitHub Secrets?',
          options: [
            {
              id: 'a',
              label: 'WIF replaces long-lived static private keys with short-lived STS tokens exchanged from repository-scoped OIDC JWTs.',
              explanation:
                'Correct! Zero static private keys are exported or persisted, and tokens expire in minutes.',
            },
            {
              id: 'b',
              label: 'WIF automatically encrypts BigQuery columns with customer keys.',
              explanation: 'WIF handles federated authentication, not column encryption.',
            },
            {
              id: 'c',
              label: 'WIF skips IAM role evaluation completely.',
              explanation: 'Impersonated service accounts remain subject to every IAM role binding.',
            },
            {
              id: 'd',
              label: 'WIF prevents Python regexes from needing updates.',
              explanation: 'WIF governs cloud identity federation, not PII regex rules.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-3-2',
          question:
            'At which stage in a RAG + logging pipeline MUST PII scrubbing occur?',
          options: [
            {
              id: 'a',
              label: 'Only in the React frontend right before rendering to the browser.',
              explanation: 'Frontend masking leaves raw PII inside logs, vector embeddings, and LLM traces.',
            },
            {
              id: 'b',
              label: 'At the ingress boundary BEFORE writing structured logs, generating vector embeddings, or sending prompts to LLMs.',
              explanation:
                'Correct! Scrubbing before storage and inference prevents downstream persistence and vector inversion exposure.',
            },
            {
              id: 'c',
              label: 'After BigQuery compaction completes next week.',
              explanation: 'Delayed scrubbing already exposed raw PII in upstream buckets and logs.',
            },
            {
              id: 'd',
              label: 'Only when HTTP status code is 500.',
              explanation: '200 OK payloads carry PII just as often as 500 error traces.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-3-3',
          question:
            'What critical security gap exists if you create a GCP Workload Identity Pool for GitHub OIDC WITHOUT an `attribute_condition`?',
          options: [
            {
              id: 'a',
              label: 'GitHub Actions workflows cannot read YAML files.',
              explanation: 'YAML parsing is local to the runner.',
            },
            {
              id: 'b',
              label: 'Any GitHub repository on the internet could present an OIDC token to your pool unless filtered to your org/repo.',
              explanation:
                'Correct! Always restrict `attribute_condition` to `assertion.repository` (and `assertion.ref` for production).',
            },
            {
              id: 'c',
              label: 'Cloud Run switches to `min-instances=5` automatically.',
              explanation: 'IAM pool settings do not change Cloud Run scaling.',
            },
            {
              id: 'd',
              label: 'Docker images lose SHA256 digests.',
              explanation: 'OCI digests remain immutable.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-14', 'fc-gcp-15'],
      relatedDrillIds: ['gcp-iam-overprivileged-sa', 'genai-prompt-injection-tool-call'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-4',
      actId: 'act-7',
      number: '7.4',
      title: 'Writing Staff-Level ADRs & RFCs — Defending 10x Trade-offs',
      subtitle:
        'Context / Decision / Considered Options / Quantified Consequences, Postgres+pgvector vs Vertex Vector Search, DuckDB+Polars vs Dataproc, Cloud Run vs GKE Autopilot, and one-way vs two-way doors',
      estimatedMinutes: 30,
      professions: ['systems', 'gcp', 'k8s', 'de', 'mlops', 'genai'],
      painFirst: {
        headline: '"We Chose Microservices + Managed Spark + Dedicated Vector DB Because Industry Best Practice" — And Blew $1,800/mo for 5 QPS',
        scenario:
          'An engineering lead adopts GKE Autopilot GPU pools, Dataproc Spark clusters, and Vertex AI Vector Search for a 150k-doc, 8-QPS workload because no one wrote down quantified 1x vs 10x decision numbers. Six months later, maintenance swamps feature velocity and nobody remembers why a simpler Postgres + DuckDB + Cloud Run stack was rejected.',
        failureCost:
          'Premature distributed complexity triples engineering toil and cloud spend without solving actual scale bottlenecks.',
      },
      sections: [
        {
          heading: '1. Anatomy of an Executable Staff ADR / RFC',
          paragraphs: [
            'Strong Architecture Decision Records (ADRs) live in Git (`docs/ADR-001-*.md`) beside the code they govern—typically 1-2 crisp, high-signal pages rather than bloated 20-page slide decks. Every Staff ADR answers five non-negotiable sections: **Status & Date**, **Context & Quantified Constraints** (QPS, corpus size, latency SLO, budget cap, team headcount), **Decision**, **Considered Options** (with concrete 1x vs 10x cost/latency numbers), and **Quantified Consequences & Supersede Triggers**.',
            'Never write qualitative fluff like "Option B is more scalable." Quantify the crossover points: e.g., at 250k vectors (1x), Cloud SQL `pgvector halfvec` runs at ~$35/mo with ACID joins; at 10M vectors (40x) or <10ms high-selectivity filters, HNSW RAM (~30 GB) and post-filter starvation trigger migration to Vertex AI Vector Search or Qdrant.',
          ],
          bullets: [
            'Context: state exact current load (1x) AND 12-month target load (10x), budget, and SLA.',
            'Considered Options: include at least 2 realistic alternatives (including "do nothing / keep simpler monolith") with cost and latency math.',
            'Supersede Triggers: write objective numeric thresholds ("Migrate from Cloud Run to GKE when steady CPU > X or GPU pods need custom daemonsets").',
          ],
          takeaway:
            'An ADR without 1x vs 10x numbers and explicit revisit triggers is an opinion memo, not an engineering artifact.',
        },
        {
          heading: '2. Canonical 10x Trade-off Battles: Storage, Compute & Serving',
          paragraphs: [
            '**Postgres + pgvector vs Vertex AI Vector Search / Qdrant**: Choose `pgvector` (`halfvec` or MRL `vector`) below ~2-3M vectors when you need transactional ACID consistency with user/tenant tables and hybrid `tsvector` search in one operational unit. Graduate to Qdrant or Vertex Vector Search when vector RAM exceeds single-node budgets (>=5M vectors) or selective metadata predicates starve HNSW.',
            '**DuckDB + Polars vs Dataproc / Managed Spark**: For datasets under ~100-500 GB Parquet on a single VM/Cloud Run Job, Polars Lazy and DuckDB execute vectorized queries out-of-core in seconds with zero JVM startup tax and ~$0.05/run. Graduate to Spark/Dataproc only when single-node disk/RAM or multi-TB wide shuffles exceed vertical node capacity. **Cloud Run vs GKE Autopilot**: Prefer Cloud Run (`minScale=0`) for stateless HTTP/gRPC APIs and bursty jobs; adopt GKE Autopilot/Standard when you need multi-container sidecars, long-lived stateful consumers, custom GPU scheduling, or VPC service meshes.',
          ],
          bullets: [
            'Postgres+pgvector vs Vertex Vector Search -> crossover at ~3M-5M vectors or selective filter latency degradation.',
            'DuckDB+Polars vs Dataproc/Spark -> crossover at ~500 GB-1 TB single-node spill boundary or multi-TB shuffle joins.',
            'Cloud Run vs GKE Autopilot -> crossover at steady multi-service baseline utilization, stateful pods, or custom GPU node pools.',
          ],
          takeaway:
            'Start on the simplest primitive that comfortably clears 1x-5x scale and document the exact metric that triggers the 10x upgrade.',
        },
        {
          heading: '3. Reversible ("Two-Way Door") vs Irreversible ("One-Way Door") Decisions',
          paragraphs: [
            'Staff engineers calibrate review rigor to reversibility. **Two-way door** decisions—like choosing a reranker checkpoint, Redis TTL, or Cloud Run memory tier behind an interface—cost hours to reverse, so optimize for speed and experimentation. **One-way door** decisions—like choosing a database shard key, canonical event schema, embedding model/dimension without re-index tooling, or public API pagination contract—cost months to migrate under live load.',
            'Identify every one-way door explicitly inside your ADR, require cross-team sign-off and failure-mode proofs for those commitments, and wrap underlying vendors (Vertex AI, pgvector, Redis) behind clean Python/Go adapter protocols so today’s database stays a two-way door tomorrow.',
          ],
          bullets: [
            'One-way door signals: data migration across TBs, public API wire breaks, or cryptographic key-scheme changes.',
            'Hide vendor clients behind internal interfaces (`VectorStore`, `EvalJudge`, `FeatureRepo`) to turn vendor lock-in into a two-way door.',
            'Always include an explicit "Rollback / Exit Plan" paragraph in every ADR.',
          ],
          takeaway:
            'Spend deep RFC rigor on irreversible one-way doors, keep abstractions clean so dependencies remain two-way doors, and ship.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-7-4-adr-lifecycle',
          title: 'Staff ADR Decision & 10x Trade-off Review Lifecycle',
          subtitle:
            'Trace how constraints, 1x vs 10x option math, door-type risk gating, and peer RFC dissent produce auditable architecture commits.',
          nodes: [
            {
              id: 'nfr-context',
              label: 'Context & NFR Bounds',
              sublabel: '1x vs 10x QPS, SLO, $300 cap',
              lane: 0,
              badge: 'CONSTRAINTS',
              accent: 'blue',
              detail:
                'Anchors the decision in hard quantities: current QPS, 10x forecast, p99 target, RPO/RTO, and monthly FinOps ceiling.',
            },
            {
              id: 'option-matrix',
              label: 'Option Trade-off Matrix',
              sublabel: 'pgvector vs Vertex | DuckDB vs Spark',
              lane: 1,
              badge: 'QUANTIFIED',
              accent: 'green',
              detail:
                'Scores at least 2-3 realistic architectures across cost/month, tail latency, operational toil, and failure blast radius.',
            },
            {
              id: 'door-gate',
              label: 'One-Way vs Two-Way Door',
              sublabel: 'Reversibility & adapter wall',
              lane: 1,
              badge: 'RISK GATE',
              accent: 'yellow',
              detail:
                'Distinguishes cheap reversible config choices from expensive migrations (shard keys, embedding schemas, public APIs).',
            },
            {
              id: 'rfc-dissent',
              label: 'Peer RFC & Stress Q&A',
              sublabel: 'Challenge SPOF & 10x spikes',
              lane: 2,
              badge: 'TEAM REVIEW',
              accent: 'purple',
              detail:
                'Reviewers stress-test capacity math, failure modes, and vendor lock-in inside Git PR comments before merge.',
            },
            {
              id: 'git-adr',
              label: 'Git ADR + Revisit Triggers',
              sublabel: 'docs/ADR-001 + revisit metric',
              lane: 2,
              badge: 'ACCEPTED',
              accent: 'orange',
              detail:
                'Commits the accepted ADR beside implementation code with explicit numeric thresholds that trigger future superseding ADRs.',
            },
          ],
          edges: [
            { from: 'nfr-context', to: 'option-matrix', label: 'size options', animated: true },
            { from: 'option-matrix', to: 'door-gate', label: 'classify risk', animated: true },
            { from: 'door-gate', to: 'rfc-dissent', label: 'open RFC PR', animated: true },
            { from: 'rfc-dissent', to: 'option-matrix', label: 'revise 10x math', dashed: true },
            { from: 'rfc-dissent', to: 'git-adr', label: 'sign-off & merge', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Ground Constraints & Build Quantified Option Matrix',
              activeNodeIds: ['nfr-context', 'option-matrix'],
              activeEdgeIndices: [0],
              caption:
                'Every option is evaluated quantitatively against 1x and 10x QPS, storage, latency SLO, and FinOps limits.',
            },
            {
              title: 'Step 2: Gate Reversibility (Two-Way vs One-Way Door)',
              activeNodeIds: ['option-matrix', 'door-gate'],
              activeEdgeIndices: [1],
              caption:
                'Irreversible shard keys or public wire schemas get wrapped behind clean adapters or elevated for deep review.',
            },
            {
              title: 'Step 3: Adversarial Peer RFC Stress-Testing in PR Comments',
              activeNodeIds: ['door-gate', 'rfc-dissent'],
              activeEdgeIndices: [2, 3],
              caption:
                'Teammates challenge single points of failure, $300 credit assumptions, and 10x sharding cliffs before approval.',
            },
            {
              title: 'Step 4: Commit Accepted ADR With Objective Supersede Triggers',
              activeNodeIds: ['rfc-dissent', 'git-adr'],
              activeEdgeIndices: [4],
              caption:
                'The merged ADR records exact numeric crossover conditions so future engineers know when to graduate to the next tier.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Vague Architecture Note vs Executable Staff ADR Snippet',
          language: 'markdown',
          badLabel: 'Hand-Wavy Buzzword Justification',
          badCode: `## Decision
We will use Vertex AI Vector Search and Dataproc Spark because they are cloud-native, highly scalable, and enterprise-ready.
## Consequences
The system will be fast and handle big data easily.`,
          goodLabel: 'Quantified Staff ADR With Door Analysis & Supersede Triggers',
          goodCode: `## Status: Accepted (Two-Way Door behind VectorStore Protocol)
## Context
1x load: 250k chunks (1024-dim MRL halfvec), 45 peak QPS, p99 <= 180ms, $300 GCP trial cap.
## Decision
Use Cloud SQL Postgres + pgvector halfvec(1024) + Polars/DuckDB on Cloud Run Jobs instead of Vertex AI Vector Search ($140+/mo idle) or Dataproc (~$90+/mo cluster overhead).
## Quantified Consequences & Supersede Triggers
- Saves ~$210/mo idle spend, preserves ACID tenant ACL joins, keeps batch ETL < 12s on 4 GB Parquet.
- Revisit / Supersede (One-Way prep): Migrate to Vertex AI Vector Search or Qdrant once corpus exceeds 3M vectors OR p99 filtered ANN query exceeds 120ms for 3 consecutive days.`,
          explanation:
            'Quantified consequences and explicit supersede triggers replace hype with verifiable engineering trade-offs tied to live production metrics.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Comparison Table: 1x vs 10x Crossover Checkpoints',
          summary:
            'Standard rule-of-thumb crossovers used in Staff architecture reviews.',
          deepDive: [
            'Postgres pgvector -> Dedicated Vector DB (Qdrant / Vertex Vector Search): ~3M-5M vectors OR <0.5% tenant filter selectivity causing HNSW recall/latency collapse.',
            'DuckDB / Polars -> Spark / BigQuery: >250-500 GB working set per job OR complex multi-TB shuffle joins exceeding single-node NVMe/RAM.',
            'Cloud Run -> GKE: need GPU node pools, stateful daemonsets, gRPC streaming mesh, or sustained >40% steady-state compute where reserved nodes beat per-request pricing.',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-7-4-1',
          question:
            'Why is choosing a database shard key classified as a "one-way door" compared to choosing a Cloud Run concurrency setting?',
          options: [
            {
              id: 'a',
              label: 'Cloud Run forbids YAML edits after deployment.',
              explanation: 'Cloud Run concurrency is trivially updated in seconds (two-way door).',
            },
            {
              id: 'b',
              label: 'Changing a shard key under multi-TB live traffic requires dual-writing, resharding backfills, and cutover verification; concurrency flags revert in one deploy.',
              explanation:
                'Correct! High migration cost and blast radius define a one-way door demanding upfront ADR review.',
            },
            {
              id: 'c',
              label: 'Shard keys cannot be hashed with SHA256.',
              explanation: 'Consistent hashing works with any deterministic key.',
            },
            {
              id: 'd',
              label: 'One-way doors must always run on GKE Autopilot.',
              explanation: 'Door classification describes reversibility, not Kubernetes hosting.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-4-2',
          question:
            'For 300k document chunks (1024-dim MRL), strict relational tenant ACLs, 20 GB/month Parquet ETL, and a $300 GCP budget, which stack wins a Staff ADR?',
          options: [
            {
              id: 'a',
              label: 'Cloud Composer + Dataproc Spark + Vertex AI Vector Search Always-On Endpoint.',
              explanation: 'Idle baseline alone exceeds $300/month for sub-million, 20 GB workloads.',
            },
            {
              id: 'b',
              label: 'Postgres (`pgvector halfvec` / `vector(1024)`) + Polars/DuckDB on Cloud Run (`minScale=0`) with explicit 3M-vector supersede triggers.',
              explanation:
                'Correct! Delivers ACID ACL joins, $0 idle compute, fast single-node Parquet processing, and clear 10x migration thresholds.',
            },
            {
              id: 'c',
              label: 'Unindexed CSV files read by Pandas inside a single synchronous FastAPI route.',
              explanation: 'Pandas full CSV scans in request handlers cause OOM and severe tail latency.',
            },
            {
              id: 'd',
              label: 'A 24/7 L4 GPU VM running unquantized FP16 embeddings.',
              explanation: 'Exhausts trial budget rapidly for low-QPS workloads.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-4-3',
          question:
            'What is the purpose of a "Supersede / Revisit Trigger" section in an ADR?',
          options: [
            {
              id: 'a',
              label: 'It deletes the ADR automatically after 30 days.',
              explanation: 'ADRs remain permanently in Git history; new ADRs supersede old ones.',
            },
            {
              id: 'b',
              label: 'It defines objective scale/latency/cost metrics that tell future engineers exactly when the chosen architecture has hit its planned ceiling.',
              explanation:
                'Correct! Concrete thresholds prevent premature over-engineering today while eliminating guesswork later.',
            },
            {
              id: 'c',
              label: 'It bypasses Git branch protection during merges.',
              explanation: 'ADRs never bypass Git controls.',
            },
            {
              id: 'd',
              label: 'It converts two-way doors into one-way doors.',
              explanation: 'Explicit triggers reduce lock-in surprise.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-k8s-07'],
      relatedDrillIds: ['genai-pgvector-hnsw-2000-mrl', 'gcp-iam-overprivileged-sa'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-5',
      actId: 'act-7',
      number: '7.5',
      title: 'System Design Reviews, Debugging Under Pressure & Git Tech-Lead Habits',
      subtitle:
        '45-minute Staff system design protocol, P1 triage without mutating shared main under panic, mentoring code reviews, and owning reliability across DE, MLOps & AI',
      estimatedMinutes: 30,
      professions: ['systems', 'git', 'de', 'mlops', 'genai', 'k8s'],
      painFirst: {
        headline: 'Panic Force-Push to `main` Erases Production Audit History During a Cross-Stack Outage',
        scenario:
          'At 2:15 AM, p99 latency spikes 20x across your serving API, Kafka consumer lag climbs, and LLM eval scores plummet. A panicked engineer runs `git reset --hard HEAD~2 && git push --force origin main` (breaking teammate worktrees and wiping trace evidence) and starts restarting pods blindly without separating DE ingestion lag from KV-cache VRAM exhaustion.',
        failureCost:
          'Extended P1 downtime, corrupted shared Git history, lost forensic root-cause context, and recurring regressions after hasty hotfixes.',
      },
      sections: [
        {
          heading: '1. The 45-Minute Staff System Design Review Framework',
          paragraphs: [
            'Whether leading an internal architecture review or a Staff interview, structure 45 minutes into five disciplined timeboxes so you never burn 25 minutes drawing boxes before knowing the constraints:',
            '1. **0-5 min — Clarify Scope & NFRs**: Pin functional flows, DAU/QPS, read/write ratio, p99 SLO, availability, RPO/RTO, and cost ceiling. 2. **5-12 min — Back-of-the-Envelope Math**: Derive peak QPS, bandwidth, 3-yr disk, Redis hot-set RAM, shards, and vector/GPU VRAM. 3. **12-25 min — High-Level Architecture**: Draw edge -> OLTP/cache -> async lakehouse -> AI serving flow cleanly. 4. **25-37 min — Deep Dive Bottlenecks**: Attack the 2-3 hardest bottlenecks (hot-key skew, KV-cache OOM, selective HNSW starvation, indirect prompt injection). 5. **37-45 min — Failure Modes, DR & FinOps**: Walk AZ failure, poison-pill DLQs, WAL PITR drills, circuit breakers, and cost alerts.',
          ],
          bullets: [
            'Never skip Step 2 capacity math—your numbers dictate whether 1 Postgres node or 6 consistent-hashed shards belong in Step 3.',
            'Drive deep dives proactively toward real bottlenecks instead of listing generic microservices.',
            'End with operational runbooks: monitoring SLIs, backup RPO verification, and graceful rollback path.',
          ],
          takeaway:
            'Timeboxed Staff reviews link NFR math directly to architectural bottlenecks, failure containment, and DR recovery.',
        },
        {
          heading: '2. Incident Triage Under Pressure: Contain First, Never Mutate Shared `main`',
          paragraphs: [
            'During an active P1 incident, **stabilize user traffic first and debug second**. Flip a feature flag, open a circuit breaker, shift canary traffic back to 0%, or merge a forward `git revert` PR to restore known-good behavior in minutes. **Never** run `git reset --hard`, rewrite commits, or `git push --force` against shared `main`—branch protection should reject it outright, and forward `git revert <bad-sha>` (or `git revert -m 1 <merge-sha>` for merge commits) preserves complete forensic history.',
            'Triage systematically across the three platform planes: **DE plane** (Kafka/Pub/Sub consumer lag, Postgres locks/dead tuples, Parquet schema drift), **MLOps/Infra plane** (K8s Exit 137 OOMKilled, cgroup MemoryHigh throttling, GPU KV-cache saturation, IAM STS expiration), and **GenAI/Eval plane** (retrieval Recall drop, PII filter block, upstream 429s, prompt regression). Check logs, metrics, and last deployed Git SHA before changing configuration.',
          ],
          bullets: [
            'Order of operations: Observe SLO burn -> Contain blast radius (revert/flag/traffic-shift) -> Capture logs/metrics -> Root-cause across DE/MLOps/AI -> Add regression test + blameless postmortem.',
            'For reverting a merge commit onto `main`: `git revert -m 1 <merge_sha>` keeps parent #1 (`main`) and cleanly backs out parent #2 (the faulty feature branch).',
            'Never push an untested "fix forward" straight to `main` under stress; open a tested `fix/...` or `revert/...` PR.',
          ],
          takeaway:
            'Restore service safely via flags or forward `git revert` PRs; never rewrite shared `main` history under panic.',
        },
        {
          heading: '3. High-Leverage Code Reviews & Owning End-to-End Reliability',
          paragraphs: [
            'Tech-lead code reviews prioritize high-leverage risks before formatting nits (which automated linters handle). Check five pillars in order: (1) **Correctness & Data Integrity** (idempotent keys, PIT joins, MRL L2 norms, float/Decimal safety); (2) **Security & IAM** (WIF vs static JSON keys, PII scrubbing before logs/vectors, MCP tool scoping); (3) **Eval & Reliability Gates** (Recall@k, negative tests, circuit breakers, timeouts); (4) **FinOps & Capacity** (BigQuery partition filters, `minScale=0`, pod requests/limits); (5) **Operability** (structured metrics, actionable error messages, Git hygiene).',
            'Phrase review feedback constructively with concrete failure scenarios and minimal actionable fixes, mentoring teammates to spot invariants themselves. Finally, close every P1 with a blameless postmortem converting root causes into automated tests, chaos drills, or CI gates so the same bug class can never ship twice.',
          ],
          bullets: [
            'Block PR merges on unverified security/IAM gaps, missing eval gates, or unbounded resource/cost configs—never nitpick variable spacing by hand.',
            'Distinguish blocking `[BLOCKER]` findings from non-blocking `[NIT]` suggestions explicitly in PR comments.',
            'Own cross-stack reliability: a data ingestion timestamp bug becomes an MLOps leakage bug and an AI hallucination bug if nobody traces the whole DAG.',
          ],
          takeaway:
            'Tech leadership turns hard-won production lessons across DE, MLOps, and AI into automated tests, clear reviews, and calm incident habits.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-7-5-incident-triage-git',
          title: 'P1 Incident Triage & Safe Git Tech-Lead Remediation Flow',
          subtitle:
            'Follow a calm production incident loop from SLO alert and blast-radius containment to cross-stack triage, forward `git revert`, and CI hardening.',
          nodes: [
            {
              id: 'p1-alert',
              label: 'P1 SLO Burn Alert',
              sublabel: 'p99 spike / lag / 5xx',
              lane: 0,
              badge: 'DETECT',
              accent: 'red',
              detail:
                'Triggers on sustained error-budget burn across serving latency, consumer lag, or eval guardrail metrics.',
            },
            {
              id: 'contain-blast',
              label: 'Contain Blast Radius',
              sublabel: 'Canary 0% / Flag / Breaker',
              lane: 0,
              badge: 'STABILIZE',
              accent: 'yellow',
              detail:
                'Shifts traffic off broken revisions or engages degraded fallback immediately before deep debugging begins.',
            },
            {
              id: 'git-revert-pr',
              label: 'Forward `git revert` PR',
              sublabel: 'Protected main stays intact',
              lane: 1,
              badge: 'SAFE ROLLBACK',
              accent: 'green',
              detail:
                'Applies `git revert -m 1 <merge_sha>` on a fast-tracked PR branch; strictly forbids `reset --hard` or `push --force` on main.',
            },
            {
              id: 'cross-triage',
              label: 'DE / MLOps / AI Triage',
              sublabel: 'Logs + Metrics + Diff SHA',
              lane: 1,
              badge: 'ROOT CAUSE',
              accent: 'blue',
              detail:
                'Isolates whether fault lies in Kafka/Postgres DE state, K8s/VRAM MLOps limits, or hybrid retrieval/prompt regressions.',
            },
            {
              id: 'ci-regression',
              label: 'Add Regression Test & Gate',
              sublabel: 'Pytest + Golden Eval Gate',
              lane: 2,
              badge: 'PREVENT',
              accent: 'purple',
              detail:
                'Reproduces the exact failure in an offline deterministic test and enforces it in CI so the defect cannot recur.',
            },
            {
              id: 'postmortem-adr',
              label: 'Blameless Postmortem',
              sublabel: 'Update Runbook / ADR',
              lane: 2,
              badge: 'FOLLOW-UP',
              accent: 'orange',
              detail:
                'Documents timeline, detection gap, and systemic guardrails in Git alongside follow-up action owners.',
            },
          ],
          edges: [
            { from: 'p1-alert', to: 'contain-blast', label: '0-5m contain', animated: true },
            { from: 'contain-blast', to: 'git-revert-pr', label: 'bad SHA identified', animated: true },
            { from: 'contain-blast', to: 'cross-triage', label: 'inspect 3 planes', animated: true },
            { from: 'git-revert-pr', to: 'cross-triage', label: 'restore SLO & diff', dashed: true },
            { from: 'cross-triage', to: 'ci-regression', label: 'prove root cause', animated: true },
            { from: 'ci-regression', to: 'postmortem-adr', label: 'merge fix + lock CI', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Observe SLO Burn & Contain Blast Radius Immediately',
              activeNodeIds: ['p1-alert', 'contain-blast'],
              activeEdgeIndices: [0],
              caption:
                'Stop user pain first via feature flags, canary rollback, or circuit breakers rather than debugging blindly live.',
            },
            {
              title: 'Step 2: Safe Forward `git revert` PR Preserving Protected `main`',
              activeNodeIds: ['contain-blast', 'git-revert-pr'],
              activeEdgeIndices: [1],
              caption:
                'If a recent deploy caused the break, open a clean `git revert` PR—never force-push or rewrite shared `main` history.',
            },
            {
              title: 'Step 3: Triage Across DE, MLOps & GenAI Planes',
              activeNodeIds: ['git-revert-pr', 'cross-triage'],
              activeEdgeIndices: [2, 3],
              caption:
                'Inspect consumer lag, K8s Exit 137 / KV-cache memory, and Recall@k metrics systematically from the deployed commit diff.',
            },
            {
              title: 'Step 4: Lock In Regression Tests & Blameless Postmortem',
              activeNodeIds: ['cross-triage', 'ci-regression', 'postmortem-adr'],
              activeEdgeIndices: [4, 5],
              caption:
                'Convert the root cause into an automated offline test + CI gate and record actionable runbook/ADR updates.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Panicked Force-Reset vs Safe Protected-Main Forward Revert',
          language: 'bash',
          badLabel: 'Destructive History Rewrite Under Panic',
          badCode: `# NEVER run this on shared main during an outage!
git checkout main
git reset --hard HEAD~1
git push --force origin main
# Breaks teammate branches, blocked by branch protection, erases faulty commit SHA audit!`,
          goodLabel: 'Forward Revert PR + Audited Tag',
          goodCode: `# Safe P1 rollback preserving full audit provenance:
git switch main
git pull --ff-only origin main
git switch -c revert/bad-deploy-timeout
git revert -m 1 <bad-merge-sha> --no-edit
# Run offline unit + eval CI suite before pushing PR:
pytest -q && git push -u origin revert/bad-deploy-timeout`,
          explanation:
            'Forward `git revert` creates a clean compensating commit that restores production immediately while preserving full commit provenance for post-incident debugging.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why `git revert -m 1` Needs Mainline Parent Awareness',
          summary:
            'Merge commits have two parents: parent 1 (target branch `main`) and parent 2 (merged feature branch).',
          deepDive: [
            'Running `git revert <merge-sha>` without `-m` fails because Git cannot guess which parent represents the baseline mainline.',
            '`-m 1` tells Git to preserve parent 1 (`main`) and invert every diff introduced by parent 2.',
          ],
        },
        {
          title: '5-Pillar Tech-Lead PR Review Checklist',
          summary:
            'Catch catastrophic classes of defects in <10 minutes per PR.',
          deepDive: [
            '1. Correctness & Determinism (PIT joins, Decimal money, MRL L2 norm, idempotent upserts).',
            '2. Security & Privacy (no JSON SA keys, WIF claims, ingress PII redaction, bounded MCP permissions).',
            '3. Eval & Reliability Gates (Recall@k, negative tests, timeouts, jittered backoff, circuit breakers).',
            '4. FinOps & Sizing (partition filters, scale-to-zero, pod memory limits vs requests).',
            '5. Git & Provenance (scoped PR, Conventional Commits, zero artifacts/secrets).',
          ],
        },
      ],
      quiz: [
        {
          id: 'q-7-5-1',
          question:
            'A recent `--no-ff` PR merge onto `main` introduces a production regression. What is the safest way to roll back `main`?',
          options: [
            {
              id: 'a',
              label: '`git reset --hard HEAD~1 && git push --force origin main`',
              explanation: 'Force-pushing rewrites shared history, breaks checkouts, and should be blocked on `main`.',
            },
            {
              id: 'b',
              label: 'Open a new branch (`revert/...`), run `git revert -m 1 <merge-sha>`, run tests, and merge the forward revert PR onto `main`.',
              explanation:
                'Correct! Forward reverting preserves audit trail, respects branch protection, and unblocks teammates safely.',
            },
            {
              id: 'c',
              label: 'Delete the `origin` remote repository and re-create it from local.',
              explanation: 'Deleting remotes destroys PR history, tags, and team workflows.',
            },
            {
              id: 'd',
              label: 'SSH into Cloud Run and edit Python bytecode live.',
              explanation: 'Cloud Run containers are ephemeral and stateless; manual hot-patching causes drift.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-5-2',
          question:
            'During a 45-minute Staff system design review, why must back-of-the-envelope capacity math happen BEFORE drawing storage and caching boxes?',
          options: [
            {
              id: 'a',
              label: 'To fill the first 10 minutes with multiplication tricks.',
              explanation: 'Capacity math drives engineering decisions, not busywork.',
            },
            {
              id: 'b',
              label: 'Because QPS, 3-yr storage, hot-set RAM, and vector memory dictate whether you need 1 Postgres node or horizontal shards + Redis + separate vector tier.',
              explanation:
                'Correct! Numbers reveal real scaling cliffs so your architecture matches actual requirements instead of guesswork.',
            },
            {
              id: 'c',
              label: 'Because Terraform requires DAU numbers in YAML.',
              explanation: 'Terraform provisions resources; engineers size them from math.',
            },
            {
              id: 'd',
              label: 'To prove that RPO=0 has zero latency cost.',
              explanation: 'Synchronous cross-region RPO=0 explicitly adds network RTT.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-5-3',
          question:
            'In a tech-lead code review, which issue should ALWAYS be flagged as a hard `[BLOCKER]` before formatting suggestions?',
          options: [
            {
              id: 'a',
              label: 'Whether a helper variable is named `idx` vs `index`.',
              explanation: 'Naming preference is a minor nit at most.',
            },
            {
              id: 'b',
              label: 'Exported `roles/editor` JSON key, unmasked PII in logs, missing MRL L2 norm, or Cloud Run `minScale=2` with no eval gate.',
              explanation:
                'Correct! Security, data correctness, eval coverage, and runaway cost bugs carry the highest production blast radius.',
            },
            {
              id: 'c',
              label: 'Putting two blank lines between helper functions.',
              explanation: 'Automated linters handle formatting.',
            },
            {
              id: 'd',
              label: 'Using `pytest` instead of `unittest`.',
              explanation: 'Both are standard when tests run reliably.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-k8s-08', 'fc-theory-09'],
      relatedDrillIds: ['gcp-iam-overprivileged-sa', 'genai-eval-judge-bias'],
      relatedLabTrack: 'git-cloud',
    },
  ],
};

export const CAPSTONE_7: CapstoneDefinition = {
  id: 'cap-07',
  actId: 'act-7',
  title: 'Grand Staff Platform: DE -> MLOps -> GenAI + Capacity Sheet, ADR & 2-Teammate Remediation',
  mode: 'collab-2',
  difficulty: 'staff',
  estimatedHours: '10-16 hours',
  summary:
    'Architect, build, stress-test, and defend a full offline-runnable end-to-end platform uniting DE ingestion (Polars/DuckDB Parquet lakehouse) -> PIT features + Hybrid BM25/MRL Vector Store -> Guardrailed GenAI Serving API -> K8s/Cloud Run/WIF manifests -> Eval CI Gate, alongside a formal Back-of-the-Envelope Capacity Sheet (`docs/CAPACITY_SHEET.md`) and Staff ADR (`docs/ADR-001-platform-architecture.md`) reviewed by 2 AI teammates.',
  gcpOptionalExtension:
    'Include deployable GCP Cloud Run (`minScale: 0`), Workload Identity Federation OIDC workflow, and Vertex AI optional adapter manifests designed to stay inside Always-Free / $300 FinOps guardrails (verified offline by schema/manifest tests).',
  gitRequirements: [
    'Provision the 2-teammate bare-remote simulation (`Ezra Sim` in `workspace-teammate`, `Jasmin Reviewer` in `workspace-reviewer`) via `setup_team_sim.py` (or private GitHub PR workflow in Mode B).',
    'Protect `main` strictly (`0` direct commits); collaborate via multi-PR feature branches, resolve a realistic merge conflict, catch & fix all 3 planted defects from Ezra Sim, and answer Jasmin Reviewer’s 5 Staff ADR stress-test questions in `PR_BOARD.md`.',
    'Practice at least 1 real safe forward `git revert` on `main` (e.g., reverting a broken hotfix PR without rewriting history) and tag release `v1.0.0`.',
    'Pass `python3 capstones/tools/git_audit.py <origin.git_or_repo> --json --require-tag --require-revert --max-direct-main 0` with `multi_author: true` and `hygiene.clean: true`.',
  ],
  acceptanceCriteria: [
    'End-to-End Platform Pipeline: deterministic Polars/DuckDB Parquet ingestion -> PIT-safe feature lookup + Hybrid BM25/MRL L2-normalized vector search -> FastAPI/HTTP serving endpoint with PII scrubbing, Redis-compatible cache & circuit breaker -> automated offline tests.',
    'System Analysis Capacity Sheet (`docs/CAPACITY_SHEET.md`): derives DAU -> avg/peak QPS -> ingress/egress bandwidth -> 3-yr storage -> Redis hot-set RAM -> shard & replica counts -> vector HNSW RAM -> RPO/RTO backup table at 1x and 10x.',
    'Staff ADR (`docs/ADR-001-platform-architecture.md`): Context, Decision, Considered Options comparing Postgres+pgvector vs Vertex Vector Search, DuckDB+Polars vs Dataproc, Cloud Run vs GKE Autopilot, Quantified Consequences, Door Reversibility, and Supersede Triggers.',
    'Deployment, FinOps, Security & Eval CI Gate: K8s Deployment+HPA manifests (valid QoS requests/limits), Cloud Run `minScale: 0` YAML, keyless GitHub OIDC WIF CI workflow (zero static JSON keys), PII scrubber tests, and offline Eval CI Gate.',
    'Multi-Agent Collaboration & Tech-Lead Hygiene: catches and remediates Ezra Sim’s 3 planted security/FinOps/eval defects, answers Jasmin Reviewer’s 5 Staff stress-test challenges, executes safe forward `git revert`, and tags `v1.0.0`.',
  ],
  rubric: [
    {
      id: 'end-to-end-platform-pipeline',
      label: 'End-to-End DE -> MLOps -> GenAI Offline Platform Pipeline',
      maxScore: 20,
      description:
        'Working, offline-tested pipeline uniting Parquet/DuckDB/Polars lakehouse, PIT features, Hybrid BM25+MRL L2-norm retrieval, PII-scrubbed API with caching & fallback.',
    },
    {
      id: 'capacity-sheet-and-staff-adr',
      label: 'Back-of-the-Envelope Capacity Sheet & Staff ADR-001',
      maxScore: 20,
      description:
        'Accurate 1x/10x math in `docs/CAPACITY_SHEET.md` (QPS, storage, Redis RAM, shards, HNSW RAM, RPO/RTO) plus rigorous trade-offs & supersede triggers in `docs/ADR-001-platform-architecture.md`.',
    },
    {
      id: 'deploy-manifests-and-finops',
      label: 'K8s / Cloud Run Manifests & $300 GCP FinOps Guardrails',
      maxScore: 15,
      description:
        'Valid K8s requests/limits/HPA + Cloud Run `minScale=0` + budget/circuit-breaker guardrails with zero 24/7 idle GPU/Composer/NAT traps.',
    },
    {
      id: 'security-iam-pii-eval-gate',
      label: 'Keyless WIF IAM, PII Hygiene & Automated Eval CI Gate',
      maxScore: 15,
      description:
        'OIDC Workload Identity Federation workflow (zero static JSON SA keys), verified ingress PII redaction, and automated Recall@k + debiased eval CI regression gate.',
    },
    {
      id: 'multi-agent-collab-and-remediation',
      label: '2-Teammate Defect Catch, ADR Defense & Conflict Resolution',
      maxScore: 15,
      description:
        'Documents catching & fixing all 3 planted teammate defects, defending all 5 Staff ADR stress-test questions in `PR_BOARD.md`/PRs, and clean conflict resolution.',
    },
    {
      id: 'git-tech-lead-hygiene',
      label: 'Git Tech-Lead Hygiene (`multi_author`, `revert`, `tag`, Clean Audit)',
      maxScore: 15,
      description:
        'Passes `git_audit.py --require-tag --require-revert --max-direct-main 0` with `multi_author: true`, clean Conventional Commits, annotated `v1.0.0`, and zero leaked secrets.',
    },
  ],
  localSimCommand:
    'python3 capstones/tools/setup_team_sim.py --capstone cap-07 --out ~/beelzebub-capstones/cap-07 --teammates 2',
  githubModeSteps: [
    'Create a private GitHub repository (`cap-07-staff-platform`) with strict Branch Protection on `main` (require PR + review + CI status check, block force push).',
    'Follow `capstones/cap-07/GITHUB_MODE.md`: push `feat/platform-core` + `docs/ADR-001` & `CAPACITY_SHEET`, merge teammate/review PRs catching planted security/FinOps/eval defects, and defend 10x stress questions on PR threads.',
    'Execute a real safe forward `git revert` PR on `main` for a faulty hotfix, tag `v1.0.0`, pull `main`, and run `git_audit.py --require-tag --require-revert --max-direct-main 0 --json`.',
    'Submit `GIT_AUDIT.json`, CI logs, PR thread export, and codebase to the AI Grader with `capstones/cap-07/GRADER_PROMPT.md` using `"mode": "collab-github"`.',
  ],
  graderPrompt: `You are an adversarial Staff Architecture Grader evaluating Beelzebub Capstone 7 (cap-07: Grand Staff DE -> MLOps -> GenAI Platform).

INSTRUCTIONS:
1. Inspect the finished repository (and \`origin.git\` if Mode A), \`GIT_AUDIT.json\` (must run \`python3 capstones/tools/git_audit.py <repo> --json --require-tag --require-revert --max-direct-main 0\`), offline pytest suite, \`docs/CAPACITY_SHEET.md\`, \`docs/ADR-001-platform-architecture.md\`, deploy/CI manifests, and \`PR_BOARD.md\` (or GitHub PR review exports).
2. Verify all 6 rubric criteria in \`capstones/cap-07/GRADING_RUBRIC.json\` (total 100 pts, pass >= 80):
   - \`end-to-end-platform-pipeline\` (20): Polars/DuckDB Parquet -> PIT feature safety -> BM25+MRL L2-norm RRF -> API w/ caching, PII scrub, fallback, and offline tests.
   - \`capacity-sheet-and-staff-adr\` (20): Complete 1x/10x math (DAU->QPS->BW->3yr disk->Redis hot-set->shards->HNSW RAM->RPO/RTO) + quantified ADR trade-offs & supersede triggers.
   - \`deploy-manifests-and-finops\` (15): K8s requests/limits/HPA, Cloud Run \`minScale=0\`, zero idle 24/7 GPU/Composer/NAT traps.
   - \`security-iam-pii-eval-gate\` (15): OIDC WIF CI (zero exported JSON keys / \`roles/owner\`), ingress PII scrub tests, decoupled Recall@k + debiased eval CI gate.
   - \`multi-agent-collab-and-remediation\` (15): Explicit proof in Git commits & \`PR_BOARD.md\`/PR threads of catching Ezra Sim's 3 planted defects, resolving merge conflict, and defending Jasmin Reviewer's 5 Staff stress questions.
   - \`git-tech-lead-hygiene\` (15): \`GIT_AUDIT.json\` shows \`audit_passed: true\`, \`hygiene.clean: true\`, \`multi_author: true\`, \`revert_commits >= 1\`, \`tag_count >= 1\`, \`direct_main_commits: 0\`.
3. Hard Fail (\`passed: false\`) if any secret/.env/SA key is committed, \`direct_main_commits > 0\`, \`multi_author\` is false, \`revert_commits == 0\`, or tests fail/require network APIs.
4. Set \`mode\` to \`"collab-local"\` (Mode A bare-remote sim) or \`"collab-github"\` (Mode B GitHub PRs). Emit STRICT valid JSON matching \`CapstoneGradeRecord\` ONLY:
{
  "capstoneId": "cap-07",
  "mode": "collab-local",
  "graderAgent": "<your agent name>",
  "totalScore": 0,
  "maxScore": 100,
  "passed": false,
  "summary": "...",
  "rubricScores": [
    {"criterionId": "end-to-end-platform-pipeline", "label": "End-to-End DE -> MLOps -> GenAI Offline Platform Pipeline", "score": 0, "maxScore": 20, "passed": false, "notes": "..."},
    {"criterionId": "capacity-sheet-and-staff-adr", "label": "Back-of-the-Envelope Capacity Sheet & Staff ADR-001", "score": 0, "maxScore": 20, "passed": false, "notes": "..."},
    {"criterionId": "deploy-manifests-and-finops", "label": "K8s / Cloud Run Manifests & $300 GCP FinOps Guardrails", "score": 0, "maxScore": 15, "passed": false, "notes": "..."},
    {"criterionId": "security-iam-pii-eval-gate", "label": "Keyless WIF IAM, PII Hygiene & Automated Eval CI Gate", "score": 0, "maxScore": 15, "passed": false, "notes": "..."},
    {"criterionId": "multi-agent-collab-and-remediation", "label": "2-Teammate Defect Catch, ADR Defense & Conflict Resolution", "score": 0, "maxScore": 15, "passed": false, "notes": "..."},
    {"criterionId": "git-tech-lead-hygiene", "label": "Git Tech-Lead Hygiene (\`multi_author\`, \`revert\`, \`tag\`, Clean Audit)", "score": 0, "maxScore": 15, "passed": false, "notes": "..."}
  ],
  "gitHygieneNotes": ["..."],
  "revisionRequests": [],
  "gradedAt": 1763900000000
}`,
  teammatePrompt: `Use TWO separate AI agent sessions against your \`setup_team_sim.py --teammates 2\` simulation (full prompts & checklists live in \`capstones/cap-07/TEAMMATE_PROMPT.md\`):

[AGENT 1 — FEATURE DEV: Ezra Sim <ezra@sim.local> in \`workspace-teammate/\`]
1. Run \`git fetch origin\`, switch off the learner's base branch onto \`feat/eval-and-deploy-adapter\`, and open PR #2 in \`PR_BOARD.md\`.
2. Intentionally plant 3 realistic production defects in your PR for the Tech Lead (learner) to catch:
   (a) Security/PII Defect: GitHub Actions workflow using a placeholder \`GCP_OWNER_SA_KEY_JSON\` (\`roles/editor\`) instead of OIDC WIF + unmasked PII logging before embedding.
   (b) Eval Bias Defect: Single-order LLM-as-Judge without A/B position swapping and omitting decoupled Recall@5 in the CI gate.
   (c) FinOps/K8s Defect: Cloud Run \`minScale: "2"\` + 24/7 Vertex L4 endpoint config + K8s Deployment missing memory limits.
3. Also modify \`config/platform.yaml\` to trigger a real merge conflict against the learner's branch, and later open a faulty hotfix PR (\`fix/cache-bypass\`) that breaks an invariant so the learner practices a clean forward \`git revert\` on \`main\`.

[AGENT 2 — STAFF REVIEWER: Jasmin Reviewer <jasmin@sim.local> in \`workspace-reviewer/\`]
1. Inspect the learner's \`docs/CAPACITY_SHEET.md\`, \`docs/ADR-001-platform-architecture.md\`, manifests, and Ezra's PR #2 in \`PR_BOARD.md\`.
2. BLOCK approval until the learner catches and remediates ALL 3 planted defects with offline tests.
3. Challenge the learner with 5 quantitative Staff ADR stress-test questions (must be answered in \`PR_BOARD.md\` + ADR updates before sign-off):
   Q1: Recompute shards, Redis RAM, and HNSW memory at 10x peak QPS & 10x corpus.
   Q2: Defend exact crossover metrics from Postgres+pgvector to Vertex AI Vector Search and DuckDB to Dataproc.
   Q3: Prove WAL backup + replica failover meets stated RPO/RTO during a zonal/regional DB outage.
   Q4: Show exact FinOps circuit breakers keeping a $300 GCP trial alive under a 48h retry storm.
   Q5: Prove WIF claim conditions + ingress PII scrubbing prevent credential leaks and vector inversion.`,
  specPath: 'capstones/cap-07/SPEC.md',
};
