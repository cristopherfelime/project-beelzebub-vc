import type { ActDefinition, CapstoneDefinition } from '../types';

export const ACT_7: ActDefinition = {
  id: 'act-7',
  number: 7,
  title: 'Staff System Design, Cloud FinOps, Security, Tech Leadership & Interview Playbook',
  subtitle:
    'Back-of-the-envelope capacity math (binary GiB/TiB), FinOps circuit breakers & graceful degradation, Workload Identity & PII hygiene, Staff ADRs, distributed primitives, and engineering interview playbook',
  accent: '#ec4899',
  professions: ['systems', 'gcp', 'k8s', 'de', 'mlops', 'genai', 'git'],
  summary:
    'Tie every earlier layer together into production-ready Staff engineering: derive QPS, storage, Redis read working-set RAM, shards, and vector index sizing in consistent binary units; protect cloud budgets with FinOps circuit breakers and tiered routing; eliminate static JSON keys via Workload Identity Federation and Luhn/MyKad PII scrubbing; defend 10x trade-offs in ADRs; master rate limiters, outbox/sagas, L4 vs L7 load balancing, idempotency, and burn-rate incident command; and execute crisp 45-minute Staff system designs, STAR+M behavioral stories, and live SQL/DSA sprints.',
  prerequisites: ['Act 6: GenAI Internals, Hybrid RAG, Agents & Evals'],
  capstoneId: 'cap-07',
  chapters: [
    {
      id: 'ch-7-1',
      actId: 'act-7',
      number: '7.1',
      title: 'System Analysis, Requirements & Back-of-the-Envelope Capacity Design',
      subtitle:
        'NFR targets (QPS, p99, 99.9% SLO, RPO/RTO), DAU -> QPS -> binary GiB/TiB Storage -> Redis read working set -> Shard -> HNSW sizing, and end-to-end multi-tier dataflow',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops', 'genai', 'gcp'],
      intuition: {
        analogy:
          'Sizing a distributed platform without capacity math is like building a highway bridge from average midnight traffic and acting surprised when rush-hour trucks buckle the deck.',
        plainEnglish:
          'Back-of-the-envelope capacity design turns daily users into peak QPS, binary GiB/TiB storage, Redis read working-set RAM, HNSW graph memory, and shard counts before you pick databases or clusters, preventing payday p99 saturation cliffs.',
        keyTermIds: ['back-of-envelope', 'p99-latency', 'sharding', 'consistent-hashing', 'quorum', 'hnsw'],
      },
      step1AnchorVisualId: 'struct-7-1-capacity-p99-curve',
      painFirst: {
        headline: 'System Designed Without Capacity Math Collapses at 10x Spike While Billing 6x Over-Provisioned VMs',
        scenario:
          'A team ships a fintech RAG + transaction analytics platform straight from a prototype diagram without calculating peak QPS, 3-year WAL/index growth, Redis read hot-set size, or HNSW RAM. At payday traffic (4x diurnal peak), Postgres runs out of connections, unsharded tables miss p99=200ms SLO, and the vector index spills to disk causing 9-second tail latencies.',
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
            'Document read:write ratio early (e.g., 15:2 read-heavy support RAG vs write-heavy telemetry ingestion).',
          ],
          takeaway:
            'Architecture choices only become defensible once tied to explicit NFR numbers for QPS, p99 latency, availability, RPO, and RTO.',
        },
        {
          heading: '2. Back-of-the-Envelope Capacity Derivation (Consistent Binary KiB / GiB / TiB)',
          paragraphs: [
            'Walk through a concrete example using consistent binary units (`1 KiB = 1,024 B`, `1 GiB = 1,024^3 B`, `1 TiB = 1,024^4 B`): 2,000,000 DAU averaging 15 API reads and 2 write events/day -> 30M reads/day (`~347.2 avg read QPS`) and 4M writes/day (`~46.3 avg write QPS`). Multiplying by a 4x payday/lunch peak factor gives `~1,389 peak read QPS` and `~185 peak write QPS`. At `2 KiB` average payload, peak network bandwidth stays modest (`~3.07 MiB/s`), easily served by Cloud Run or 2-3 regional API pods.',
            'Storage and memory sizing uncover the real bottlenecks: 4M writes/day * 2 KiB = `7.63 GiB/day` raw -> `8.16 TiB` over 3 years raw, or `~31.81 TiB` after `1.3x` B-tree index overhead and `3x` replication. Size Redis strictly from the **daily READ working set** -- NOT daily writes! At 30M reads/day * 2 KiB = `57.22 GiB/day` read volume, caching the hot 20% read working set with `1.5x` Redis key/hash overhead needs `57.22 * 0.20 * 1.5 ~= 17.17 GiB` RAM (or `~0.57 GiB` minimum if keys map 1:1 to 20% of unique user profiles). Meanwhile, 5M chunks at 1024-dim `halfvec` (`2 B/dim`) + `M=16` HNSW bidirectional layer-0 links (`2 * M * 8 = 256 B`) require `5M * (2,048 + 256) * 1.4 / 1024^3 ~= 15.02 GiB` index RAM alone -- proving one 16 GiB DB node cannot safely hold both OLTP tables and the HNSW graph.',
          ],
          bullets: [
            '1. DAU -> Avg QPS (`daily_ops / 86,400`) -> Peak QPS (`3x-5x` burst factor).',
            '2. Bandwidth (`peak_qps * avg_payload_kib / 1024` MiB/s), distinguishing ingress vs egress.',
            '3. 3-year Storage (`daily_writes_gib * 365 * 3 * index_factor * repl_factor / 1024` TiB).',
            '4. Redis Hot-Set Cache: derive from **daily READ working set** (`daily_reads_gib * 0.20 * 1.5`) or deduplicated hot entities, never daily writes.',
            '5. Shards & Vector RAM (`total_tib / max_tib_per_shard` and `N * (D * b + 2 * M * 8) * 1.4 / 1024^3` GiB).',
          ],
          takeaway:
            'Using consistent binary units and sizing Redis from read working sets (not writes) exposes memory and shard cliffs in 5 minutes.',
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
            'Explore how Pub/Sub, GCS, BigQuery, Cloud Run, GKE, and Vertex AI connect -- and stress-test monthly credit burn.',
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
              sublabel: '20% read set (~17 GiB)',
              lane: 0,
              badge: 'CACHE',
              accent: 'red',
              detail:
                'Caches frequent user sessions, feature lookups, and exact/semantic RAG responses sized from daily read traffic to shield OLTP shards.',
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
              sublabel: 'halfvec (~15 GiB RAM)',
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
            'Calculate per-shard TiB, consistent-hashing vs modulo key migration cost, quorum strong consistency (W+R > N), and WAL PITR intervals.',
        },
        {
          kind: 'structural-diagram',
          variant: 'response-curve',
          id: 'struct-7-1-capacity-p99-curve',
          title: 'Back-of-the-Envelope QPS Capacity & P99 Tail Latency Saturation Curve',
          subtitle:
            'Compare a sharded + Redis-cached tier sized with 2x burst headroom against an unsharded single Postgres/HNSW node hitting its saturation knee at payday peak QPS.',
          presets: [
            {
              id: 'peak-qps-2x-headroom',
              label: 'Sustained Peak QPS with 2x Burst Headroom',
              xLabel: 'Total Peak QPS',
              yLabel: 'P99 Latency (ms)',
              xMin: 0,
              xMax: 2400,
              yMin: 0,
              yMax: 1200,
              dangerStartX: 1900,
              dangerLabel: '2x Burst Cap',
              focusX: 1574,
              focusY: 74,
              focusLabel: '1574 QPS (74ms)',
              status: 'nominal',
              statusLabel: 'p99 74ms (<200ms SLO)',
              caption:
                'With 17.17 GiB Redis absorbing the 20% hot read working set and sharded replicas carrying writes, 4x diurnal peak load (1,389 read + 185 write = 1,574 QPS) stays flat at 74ms p99 with clean headroom past 1,900 QPS.',
              points: [
                { x: 0, y: 24 },
                { x: 394, y: 31 },
                { x: 750, y: 42 },
                { x: 1150, y: 56 },
                { x: 1574, y: 74 },
                { x: 1750, y: 112 },
                { x: 1900, y: 168 },
                { x: 2150, y: 295 },
                { x: 2400, y: 480 },
              ],
            },
            {
              id: 'single-node-knee-blowup',
              label: 'Saturation Knee Blowup Beyond Single-Node Limit',
              xLabel: 'Total Peak QPS',
              yLabel: 'P99 Latency (ms)',
              xMin: 0,
              xMax: 2400,
              yMin: 0,
              yMax: 1200,
              dangerStartX: 1000,
              dangerLabel: 'Knee >1000 QPS',
              focusX: 1574,
              focusY: 1140,
              focusLabel: '1574 QPS (1140ms+)',
              status: 'critical',
              statusLabel: 'SLO Breach / Timeouts',
              caption:
                'On one under-sized 16 GiB DB + HNSW node without a read-set cache, queueing utilization crosses the saturation knee past 1,000 QPS: connection pools backlog, HNSW spills to disk, and payday peak (1,574 QPS) explodes past 1,140ms p99.',
              points: [
                { x: 0, y: 28 },
                { x: 394, y: 44 },
                { x: 750, y: 82 },
                { x: 1000, y: 190 },
                { x: 1200, y: 520 },
                { x: 1400, y: 980 },
                { x: 1574, y: 1140 },
                { x: 1850, y: 1185 },
                { x: 2400, y: 1200 },
              ],
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Executable Python Capacity Estimator (Read Working-Set Redis & Binary GiB/TiB)',
          language: 'python',
          badLabel: 'Sizes Redis from writes + mixes decimal/binary units',
          badCode: `# BUG 1: Sizes Redis from daily WRITES (4M/day) instead of READ working set (30M/day)!
# BUG 2: Divides KiB by 1000^2 or labels GiB as "GB"!
daily_write_gb = (dau * 2 * 2.0) / (1000 ** 2)
redis_hot_gb = daily_write_gb * 0.20 * 2.0  # Severely under-sizes read cache!`,
          goodLabel: 'Consistent binary GiB/TiB + read working-set Redis + 2*M HNSW links',
          goodCode: `from dataclasses import dataclass

@dataclass
class CapacityEstimate:
    peak_read_qps: float
    peak_write_qps: float
    three_yr_storage_tib: float
    redis_hot_gib: float
    hnsw_ram_gib: float

def estimate_capacity(
    dau: int = 2_000_000, reads_per_user: int = 15, writes_per_user: int = 2,
    peak_mult: float = 4.0, avg_kib: float = 2.0, repl_factor: int = 3,
    vector_count: int = 5_000_000, vector_dims: int = 1024, bytes_per_dim: int = 2,
    hnsw_m: int = 16,
) -> CapacityEstimate:
    avg_r = (dau * reads_per_user) / 86_400
    avg_w = (dau * writes_per_user) / 86_400
    daily_read_gib = (dau * reads_per_user * avg_kib) / (1024 ** 2)
    daily_write_gib = (dau * writes_per_user * avg_kib) / (1024 ** 2)
    three_yr_tib = (daily_write_gib * 365 * 3 * 1.3 * repl_factor) / 1024
    # Size Redis from 20% of daily READ working set + 1.5x key/hash metadata overhead
    redis_hot_gib = daily_read_gib * 0.20 * 1.5
    # Layer 0 stores up to 2*M bidirectional neighbor pointers (8 bytes each)
    hnsw_ram_gib = (vector_count * (vector_dims * bytes_per_dim + 2 * hnsw_m * 8) * 1.4) / (1024 ** 3)
    return CapacityEstimate(
        peak_read_qps=round(avg_r * peak_mult, 1),
        peak_write_qps=round(avg_w * peak_mult, 1),
        three_yr_storage_tib=round(three_yr_tib, 2),
        redis_hot_gib=round(redis_hot_gib, 2),
        hnsw_ram_gib=round(hnsw_ram_gib, 2),
    )`,
          explanation:
            'Sizing Redis from the daily READ working set (`~17.17 GiB` rather than `3 GiB` derived from writes), unifying binary `KiB`/`GiB`/`TiB` divisors (`1024`), and including `2 * M * 8` layer-0 HNSW links prevents cache eviction thrashing and vector index disk spill.',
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
          'Stay inside `$10/mo GDP` recurring credits (`us-central1`, Always Free Cloud Run/GCS/BigQuery at `$0` idle) and `$300 Trial` runway by keeping dev environments on small single-zone tiers or local Docker Compose while sizing 10x math in `CAPACITY_SHEET.md`.',
        cloudCrosswalk: {
          aws: 'API Gateway + SQS + ElastiCache Valkey/Redis + Aurora PostgreSQL + S3/Iceberg + Bedrock',
          azure: 'Azure API Management + Event Hubs + Azure Cache for Redis + Azure Database for PostgreSQL + ADLS/Synapse + Azure AI',
          altDataStack: 'Envoy + Kafka + Valkey + Citus/Postgres + MinIO/DuckDB + Qdrant/vLLM',
        },
      },
      quiz: [
        {
          id: 'q-7-1-1',
          question:
            'What critical capacity sizing bug exists in this estimator for a read-heavy RAG platform (15 reads/user vs 2 writes/user)?',
          codeSnippet: `daily_write_gib = (dau * writes_per_user * avg_kib) / (1024 ** 2)
redis_hot_gib = daily_write_gib * 0.20 * 1.5
three_yr_tib = (daily_write_gib * 365 * 3 * 1.3 * 3) / 1024`,
          options: [
            {
              id: 'a',
              label: 'Multiplying `daily_write_gib` by `1.3` index factor double-counts the `3x` replication factor in `three_yr_tib`.',
              explanation:
                'Incorrect: every replicated shard stores both data and B-tree indexes, so multiplying by both index overhead and replication factor is accurate.',
            },
            {
              id: 'b',
              label: 'Dividing `avg_kib` by `1024 ** 2` outputs mebibytes (`MiB`) rather than gibibytes (`GiB`), inflating storage 1,024x.',
              explanation:
                'Incorrect: `KiB / 1024^2` equals `GiB` (`1 GiB = 1024 MiB = 1024^2 KiB`).',
            },
            {
              id: 'c',
              label: 'Redis cache is sized from daily writes instead of the 7.5x larger daily READ working set.',
              explanation:
                'Correct! Caches absorb read traffic (`30M reads/day`), so sizing from `4M writes/day` under-provisions cache RAM and triggers eviction thrashing.',
            },
            {
              id: 'd',
              label: 'Three-year storage must be calculated from peak read QPS multiplied by 86,400 rather than daily write volume.',
              explanation:
                'Incorrect: persisted disk growth accumulates from durable writes, whereas reads determine bandwidth and cache footprint.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-7-1-2',
          question:
            'An application serves 8.64 million read requests per day with a 4x diurnal peak multiplier. What is the peak read QPS?',
          options: [
            {
              id: 'a',
              label: '400 QPS',
              explanation:
                'Correct! `8,640,000 / 86,400 = 100` avg QPS * `4` peak multiplier = `400` peak read QPS.',
            },
            {
              id: 'b',
              label: '100 QPS (dividing 8.64M requests evenly across 86,400 daily seconds without applying diurnal skew).',
              explanation:
                'Incorrect: 100 QPS is the 24-hour flat average, which leaves zero headroom for lunch/payday peaks.',
            },
            {
              id: 'c',
              label: '1,600 QPS (applying a quadratic `4^2` diurnal burst multiplier on top of average QPS).',
              explanation:
                'Incorrect: a 4x peak multiplier scales average QPS linearly to 400 QPS.',
            },
            {
              id: 'd',
              label: '25 QPS (spreading peak hour requests evenly across four availability zones).',
              explanation:
                'Incorrect: total cluster peak read QPS across all zones remains 400 QPS.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-1-3',
          question:
            'Why does consistent hashing (`1 / (S + 1)`) outperform `hash(key) % S` when scaling a 5-shard cache/database cluster to 6 shards?',
          options: [
            {
              id: 'a',
              label: 'Consistent hashing eliminates the need for read replicas or WAL shipping across shards.',
              explanation:
                'Incorrect: sharding partitions key ownership; replication and WAL archiving remain essential for durability.',
            },
            {
              id: 'b',
              label: 'Modulo hashing cannot accept UUIDv5 strings unless every key is cast to signed 32-bit integers.',
              explanation:
                'Incorrect: modulo works on any hashed integer; its flaw is global key remapping when `S` changes.',
            },
            {
              id: 'c',
              label: 'Consistent hashing guarantees RPO=0 across continents without synchronous quorum writes.',
              explanation:
                'Incorrect: RPO depends on replication durability, not ring partitioning.',
            },
            {
              id: 'd',
              label: 'Consistent hashing moves ~16.7% (`1/6`) of keys, whereas modulo reshuffles ~83.3% (`5/6`).',
              explanation:
                'Correct! Modulo changes almost every bucket mapping simultaneously, triggering massive backfill IO and cache storms.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-7-1-4',
          question:
            'A Dynamo-style replicated store configures `N = 3` replicas, `W = 2` write quorum, and `R = 2` read quorum. Which statement holds?',
          codeSnippet: `replicas = 3
write_quorum = 2
read_quorum = 2`,
          options: [
            {
              id: 'a',
              label: 'Writes remain eventually consistent because `W + R` must exceed `2 * N` (`7`) to guarantee read-your-writes overlap.',
              explanation:
                'Incorrect: strong quorum overlap requires only `W + R > N` (`2 + 2 = 4 > 3`).',
            },
            {
              id: 'b',
              label: 'Reads and writes overlap (`W + R > N`) for strong consistency while tolerating 1 node outage.',
              explanation:
                'Correct! Since `2 + 2 > 3`, at least one node in every read quorum holds the latest write, and `3 - 2 = 1` node can fail safely.',
            },
            {
              id: 'c',
              label: 'The cluster survives up to 2 simultaneous node outages without rejecting writes or reads.',
              explanation:
                'Incorrect: losing 2 nodes leaves only 1 alive, blocking both `W=2` and `R=2` quorums.',
            },
            {
              id: 'd',
              label: 'Setting `W = 3, R = 1` tolerates 1 failed node during write paths while maintaining strict durability.',
              explanation:
                'Incorrect: `W = 3` requires every single replica alive, so 1 node outage blocks all writes.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-1-5',
          question:
            'Roughly how much monthly downtime does a `99.9%` availability SLO permit before exhausting the error budget?',
          options: [
            {
              id: 'a',
              label: '~43.8 minutes per month (`0.001 * 30.4 * 24 * 60`).',
              explanation:
                'Correct! Three nines permits ~43.8 min/mo, whereas four nines (`99.99%`) permits only ~4.38 min/mo.',
            },
            {
              id: 'b',
              label: '~4.38 minutes per month (`0.0001 * 30.4 * 24 * 60`) including planned zero-downtime deploys.',
              explanation:
                'Incorrect: ~4.38 minutes/month corresponds to `99.99%` (four nines).',
            },
            {
              id: 'c',
              label: '~7.3 hours per month (`0.01 * 30.4 * 24`) across regional failover maintenance.',
              explanation:
                'Incorrect: ~7.3 hours/month corresponds to `99%` (two nines).',
            },
            {
              id: 'd',
              label: '~21.9 minutes per month (`0.0005 * 30.4 * 24 * 60`), excluding database WAL failovers.',
              explanation:
                'Incorrect: ~21.9 minutes/month corresponds to `99.95%`, and error budgets include all user-visible downtime.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-12', 'fc-theory-07', 'fc-theory-08', 'fc-theory-17', 'fc-theory-18'],
      relatedDrillIds: ['genai-pgvector-hnsw-2000-mrl'],
      relatedExercisePath: 'exercises/dsa',
      relatedDsaKatas: ['ConsistentHashRing', 'asof_binary_search'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-2',
      actId: 'act-7',
      number: '7.2',
      title: 'Cloud FinOps, Cost Guardrails & Graceful Degradation',
      subtitle:
        'Scale-to-zero vs idle cost traps, unit economics & cost-allocation labels, Redis exact/semantic caching, tiered model routing, and circuit breakers',
      estimatedMinutes: 30,
      professions: ['gcp', 'systems', 'genai', 'mlops'],
      intuition: {
        analogy:
          'Cloud FinOps is like wiring motion-sensor lights and a master breaker panel into a studio: rooms drop to zero draw when empty, and a faulty appliance trips one branch instead of burning the whole monthly utility budget.',
        plainEnglish:
          'Sustainable cloud platforms pair scale-to-zero serverless compute, partitioned BigQuery scans, tenant-scoped caching, confidence-based model routing, and circuit breakers with billing hooks so idle traps and 429 retry storms never blow through monthly credits.',
        keyTermIds: ['finops', 'cloud-run', 'bigquery-partitioning', 'private-service-connect', 'p99-latency'],
      },
      step1AnchorVisualId: 'struct-7-2-gdp-finops-budget',
      painFirst: {
        headline: 'An Unbounded Retry Storm + Idle Staging GPUs Burns Monthly Runway in 11 Days',
        scenario:
          'You deploy a Cloud Run API (`min-instances=2`), a Cloud NAT gateway with static IPs, a 24/7 Vertex AI L4 endpoint for tests, and an unpartitioned BigQuery dashboard. Over the weekend, upstream LLM 429 errors trigger tight retry loops across pods -- multiplying token spend while idle GPUs drain remaining cloud credits.',
        failureCost:
          'Unexpected cloud bills freeze CI/demo environments right before review, while uncached frontier LLM retry loops turn minor latency spikes into costly incidents.',
      },
      sections: [
        {
          heading: '1. Multi-Cloud FinOps Hygiene: Unit Economics, Scale-to-Zero & Silent Cost Traps',
          paragraphs: [
            'Healthy FinOps pairs unit-economics metrics (`cost per 1,000 requests`, `cost per million ingested events`) and mandatory resource labels (`env`, `service`, `owner`) with automated idle reapers. Serverless primitives (`minScale=0`, pay-per-token managed inference, partitioned queries scanning <1 TiB/mo) keep idle baselines near zero.',
            'Watch out for silent hourly drains across every cloud: **24/7 dedicated GPU endpoints** (~$550-$680/mo on GCP L4), **managed orchestrators like Cloud Composer** (~$265/mo), **NAT gateways + unattached static IPs** (~$32+/mo plus egress fees -- prefer Private Google Access / VPC Endpoints), `min-instances >= 1` on non-prod APIs, and unpartitioned BigQuery `SELECT *` scans at $6.25/TiB.',
          ],
          bullets: [
            'Tag every cloud workload with `env`/`owner`/`cost_center` and schedule nightly dev-cluster/endpoint reapers.',
            'Enforce `require_partition_filter = true` and `maximum_bytes_billed` on BigQuery queries.',
            'Replace always-on Airflow/Composer clusters with Cloud Scheduler + scale-to-zero Cloud Run Jobs.',
          ],
          takeaway:
            'Scale-to-zero compute, private VPC service access, and partitioned scans keep baselines near $0 while unit metrics surface cost regressions early.',
        },
        {
          heading: '2. Redis Exact & Semantic Caching + Tiered Model Routing',
          paragraphs: [
            'The cheapest LLM call is the one you never make. Layer Redis exact-match caching (keyed by normalized query + `tenant_id` + `corpus_version` + `prompt_version`) in front of retrieval and generation so repeated queries return in <2 ms at $0 inference cost. Optional semantic caching (`cosine >= 0.96` scoped strictly by `tenant_id` and extracted entity IDs + short TTL) absorbs minor phrasing variants without leaking across accounts or order numbers.',
            'For cache misses, route by confidence and complexity with per-tenant token caps: deterministic rules or fast small/Flash models resolve ~80% of routine extraction and classification, escalating to frontier models (with prompt caching for shared system prefixes) only on low-confidence or multi-hop queries.',
          ],
          bullets: [
            'Cache keys MUST include `tenant_id`, entity IDs (`ORD-101`), `corpus_sha`, and `prompt_version`.',
            'Track per-tenant daily token budgets and emit HTTP 429 with `Retry-After` before runaway callers exhaust org quotas.',
            'Tiered routing + prefix prompt caching cuts blended LLM spend by 60%-85% at equivalent golden-eval quality.',
          ],
          takeaway:
            'Combine tenant/entity-scoped Redis caching with confidence-based tiered routing to cut tail latency and token spend 5x.',
        },
        {
          heading: '3. Circuit Breakers, Jittered Backoff & Graceful Degradation',
          paragraphs: [
            'When an upstream LLM API returns `429`/`5xx` spikes or crosses timeout budgets, immediate synchronous retries amplify traffic into a self-inflicted DoS storm. Wrap external model and vector calls in a **3-state circuit breaker** (`CLOSED` -> `OPEN` once sliding-window failure rate breaches threshold -> `HALF-OPEN` limited canary probe after `cooldown_sec`) paired with capped exponential backoff + full jitter (`random.uniform(0, min(cap, base * 2^attempt))`).',
            'While `OPEN` or over daily spend cap, degrade gracefully instead of failing closed with HTTP 500: serve cached FAQ hits, raw BM25 runbook snippets with a degraded-mode banner, or deterministic rule triage. Wire multi-threshold billing budget alerts (`25% / 50% / 80%`) via Pub/Sub to automatically disable non-prod GPU endpoints or flip routers to cheap/cached mode.',
          ],
          bullets: [
            'Degraded fallback cascade: Redis cache hit -> deterministic BM25 top-3 cited snippets -> safe static escalation message.',
            'Enforce hard per-call deadlines (`connect=1s, read=6s`) so hung LLM sockets never tie up worker pools.',
            'Test circuit-breaker transitions and fallback responses offline in CI just like happy paths.',
          ],
          takeaway:
            'Circuit breakers + full-jitter backoff + deterministic fallbacks keep user workflows alive during upstream outages while budget webhooks enforce hard spend ceilings.',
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
        {
          kind: 'structural-diagram',
          variant: 'memory-budget',
          id: 'struct-7-2-gdp-finops-budget',
          title: '$10/mo GDP Credit FinOps Budget: Scale-to-Zero vs 24/7 Idle Traps',
          subtitle:
            'Inspect how serverless scale-to-zero primitives stay comfortably inside the $10/mo GDP credit while always-on Cloud NAT, idle Cloud SQL, and minScale=2 blow past budget by 4.8x.',
          presets: [
            {
              id: 'serverless-scale-to-zero',
              label: 'Serverless Scale-to-Zero Stack ($1.85 / $10 Credit)',
              totalCapacity: 10,
              unit: 'USD/mo',
              softThreshold: 8,
              hardThreshold: 10,
              softLabel: 'Alert $8',
              hardLabel: '$10 Cap',
              status: 'nominal',
              statusLabel: '$8.15 Credit Cushion',
              caption:
                'Running Cloud Run at minScale=0, partitioned BigQuery under the 1 TiB Always-Free tier, Private Google Access (no NAT), and cached tiered Gemini calls totals $1.85/mo -- leaving $8.15/mo of GDP credit cushion.',
              segments: [
                {
                  id: 'cloud-run-zero',
                  label: 'Cloud Run (minScale=0)',
                  value: 0.25,
                  accent: 'green',
                  detail:
                    'Stateless API and batch jobs scale to zero when idle in us-central1, staying mostly inside the 2M free requests/mo grant with ~$0.25/mo burst overhead.',
                },
                {
                  id: 'gcs-bq-free',
                  label: 'GCS + Partitioned BQ',
                  value: 0.35,
                  accent: 'blue',
                  detail:
                    'Partitioned and clustered BigQuery queries stay under 1 TiB/mo Always Free ($0 query scan), leaving only ~$0.35/mo for GCS Parquet and Artifact Registry images.',
                },
                {
                  id: 'gemini-tiered',
                  label: 'Tiered Gemini + Cache',
                  value: 0.95,
                  accent: 'purple',
                  detail:
                    'Tenant- and entity-scoped Redis cache plus confidence-gated routing keeps ~80% of traffic on fast Flash tokens and reserves frontier models for low-confidence misses.',
                },
                {
                  id: 'pubsub-budget-hook',
                  label: 'Pub/Sub + Budget Hook',
                  value: 0.3,
                  accent: 'yellow',
                  detail:
                    'Pay-per-message Pub/Sub ingestion, Secret Manager versions, and Cloud Billing Budget alerts (EXCLUDE_ALL_CREDITS at 20%/50%/80%/95%) cost ~$0.30/mo.',
                },
              ],
            },
            {
              id: 'idle-nat-cloudsql-overrun',
              label: 'Idle Cloud NAT + Cloud SQL 24/7 ($45+ Overrun)',
              totalCapacity: 10,
              unit: 'USD/mo',
              hardThreshold: 10,
              hardLabel: '$10 Cap',
              status: 'critical',
              statusLabel: '4.8x Over GDP Credit',
              caption:
                'Leaving a managed Cloud NAT gateway + static IPs ($32.5/mo), an always-on Cloud SQL instance ($11.5/mo), and Cloud Run minScale=2 + unpartitioned scans ($4.5/mo) running 24/7 burns $48.5/mo -- overflowing the $10 GDP credit by +$38.5/mo.',
              segments: [
                {
                  id: 'cloud-nat-static-ips',
                  label: 'Cloud NAT + Static IPs',
                  value: 32.5,
                  accent: 'red',
                  detail:
                    'Managed Cloud NAT bills hourly gateway fees plus per-GB egress (~$32+/mo) even on light dev clusters; use Private Google Access / Private Service Connect instead.',
                },
                {
                  id: 'cloud-sql-idle',
                  label: 'Cloud SQL 24/7 Idle',
                  value: 11.5,
                  accent: 'orange',
                  detail:
                    'An unstopped dev Cloud SQL primary + persistent storage bills 730 hours/mo overnight and on weekends despite zero active user traffic.',
                },
                {
                  id: 'min-scale-and-scans',
                  label: 'minScale=2 + Full Scans',
                  value: 4.5,
                  accent: 'yellow',
                  detail:
                    'Pinning Cloud Run minScale=2 on non-prod endpoints and running unpartitioned SELECT * BigQuery queries adds avoidable baseline compute and $6.25/TiB scan burn.',
                },
              ],
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Circuit Breaker + Tiered Router vs Retry Storm Loop',
          language: 'python',
          badLabel: 'Unbounded synchronous retry loop amplifies 429 storms',
          badCode: `def call_llm_unsafe(prompt: str) -> str:
    while True:  # Blocks worker & doubles retry traffic during upstream outage!
        resp = client.chat(model="frontier-large", prompt=prompt)
        if resp.status == 200:
            return resp.text`,
          goodLabel: '3-State Circuit Breaker + Confidence Router + BM25 Fallback',
          goodCode: `import time

class CircuitBreaker:
    def __init__(self, fail_threshold: int = 5, cooldown_s: float = 30.0):
        self.failures = 0
        self.fail_threshold = fail_threshold
        self.cooldown_s = cooldown_s
        self.open_until = 0.0

    def allow_request(self, now: float) -> bool:
        return now >= self.open_until  # CLOSED or HALF-OPEN probe after cooldown

    def record_success(self) -> None:
        self.failures = 0
        self.open_until = 0.0

    def record_failure(self, now: float) -> None:
        self.failures += 1
        if self.failures >= self.fail_threshold:
            self.open_until = now + self.cooldown_s

def route_answer(query: str, tenant_id: str, breaker: CircuitBreaker, bm25_hits: list[str]) -> dict:
    now = time.monotonic()
    if not breaker.allow_request(now):
        return {"mode": "degraded_bm25", "citations": bm25_hits[:3]}
    try:
        fast_ans = small_flash_model(query, timeout_s=3.0)
        if fast_ans.confidence >= 0.85:
            breaker.record_success()
            return {"mode": "flash_tier", "answer": fast_ans.text}
        frontier_ans = frontier_model(query, timeout_s=6.0)
        breaker.record_success()
        return {"mode": "frontier_tier", "answer": frontier_ans.text}
    except UpstreamRateOrTimeoutError:
        breaker.record_failure(time.monotonic())
        return {"mode": "degraded_bm25", "citations": bm25_hits[:3]}`,
          explanation:
            'Tripping the breaker into an `OPEN` cooldown after consecutive failures stops retry storms immediately, protects worker latency, and serves cited BM25 fallback results while small-to-frontier confidence routing saves 60%-85% of token spend.',
        },
        {
          title: 'Cloud Run & BigQuery FinOps Manifest + Query Guardrails',
          language: 'yaml',
          badLabel: 'Always-on minScale=2 + full-table SELECT * scan',
          badCode: `# Cloud Run service:
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "2"   # 24/7 idle billing!
# BigQuery dashboard SQL:
# SELECT * FROM analytics.events WHERE tenant_id = 'my-shop'; -- Full multi-TiB scan!`,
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
            'Setting `minScale: "0"` keeps idle Cloud Run compute at $0, while selecting explicit columns over partitioned date ranges prevents $6.25/TiB BigQuery credit burn.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why Semantic Caching Needs Tenant & Entity-ID Guards',
          summary:
            'Two queries differing only by an ID (`status of ORD-1001` vs `status of ORD-1002`) score ~0.99 cosine similarity.',
          deepDive: [
            'A naive semantic cache returns ORD-1001 answer for ORD-1002 -- a severe data-integrity and privacy bug.',
            'Include extracted entity IDs, `tenant_id`, and `acl_hash` in an exact-match metadata filter BEFORE checking semantic similarity >= 0.96.',
          ],
        },
        {
          title: 'Hidden VPC Cost Traps: Cloud NAT & Static External IPs',
          summary:
            'Managed NAT gateways bill per gateway-hour (~$32/mo) plus per-GB data processed even on light test clusters.',
          deepDive: [
            'Use Private Google Access (or AWS VPC Gateway Endpoints / Azure Private Link) for cloud APIs to avoid NAT egress billing.',
            'Release unused reserved static external IPs (`gcloud compute addresses list`), which bill hourly whenever unattached.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Billing Budgets', 'Cloud Run (minScale=0)', 'BigQuery (partitioned)', 'Vertex AI Batch / GenAI API'],
        pattern:
          'Build on scale-to-zero primitives (Cloud Run `minScale=0`, partitioned BigQuery, GCS, Pub/Sub) with tenant-scoped Redis caching, confidence-gated tiered routing, and circuit-breaker degradation.',
        creditGuardrail:
          'Stay inside `$10/mo GDP` recurring credits (`us-central1`, pay-per-token Gemini/Embeddings `$0` idle, Always Free Cloud Run) and `$300 Trial` runway by configuring Cloud Billing Budgets (`EXCLUDE_ALL_CREDITS`) at 20%/50%/80%/95% wired to Pub/Sub alerts that throttle frontier routing and shut down non-prod GPU resources.',
        cloudCrosswalk: {
          aws: 'AWS Budgets + Anomaly Detection + VPC Gateway Endpoints + Bedrock Prompt Caching',
          azure: 'Azure Cost Management + Private Link + Container Apps scale-to-zero',
          altDataStack: 'OpenCost / Kubecost + LiteLLM per-tenant token caps + Valkey exact/entity-scoped cache',
        },
      },
      quiz: [
        {
          id: 'q-7-2-1',
          question:
            'What failure cascades when an API handles upstream LLM HTTP `429` rate limits using the retry loop below?',
          codeSnippet: `def call_llm(prompt: str) -> str:
    for _ in range(10):
        resp = llm_client.generate(prompt, timeout=30)
        if resp.status_code == 200:
            return resp.text
        time.sleep(0.5)  # Fixed tight sleep, no breaker, no jitter`,
          options: [
            {
              id: 'a',
              label: 'Fixed 0.5s sleeps cause Redis exact-match cache keys to expire prematurely across all tenants.',
              explanation:
                'Incorrect: Redis cache TTLs operate independently of upstream retry timing.',
            },
            {
              id: 'b',
              label: 'Wait durations trigger BigQuery full-table partition scans unless `maximum_bytes_billed` is configured.',
              explanation:
                'Incorrect: LLM retry loops do not dispatch warehouse scans.',
            },
            {
              id: 'c',
              label: 'Pydantic schema validation converts HTTP 429 payloads into `503` responses on the first attempt.',
              explanation:
                'Incorrect: the loop keeps retrying `10` times synchronously without breaking out or returning fallback results.',
            },
            {
              id: 'd',
              label: 'Synchronized fixed retries create a thundering herd that locks workers up to 300s and drains budgets.',
              explanation:
                'Correct! Without full jitter, a sliding-window circuit breaker, and graceful BM25/cached fallback, all workers retry in lockstep and exhaust concurrency.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-7-2-2',
          question:
            'Why is the semantic cache key lookup below unsafe for a multi-tenant fintech support assistant?',
          codeSnippet: `hit = vector_cache.search(
    embedding=embed(user_query),
    min_cosine=0.96,
)`,
          options: [
            {
              id: 'a',
              label: 'Cosine threshold `0.96` rejects every query written in Malaysian Manglish unless `min_cosine` is lowered below `0.60`.',
              explanation:
                'Incorrect: lowering cosine similarity worsens false cache hits; the critical bug is missing tenant and entity scoping.',
            },
            {
              id: 'b',
              label: 'Redis vector keys fail to store floating-point scores when `corpus_version` exceeds 32 characters.',
              explanation:
                'Incorrect: Redis handles arbitrary hash/string keys cleanly.',
            },
            {
              id: 'c',
              label: 'Omitting `tenant_id`, entity IDs (`ORD-101` vs `ORD-102`), and `corpus_sha` risks leaking wrong-user answers.',
              explanation:
                'Correct! Prompts differing only by order number or user ID score ~0.99 cosine similarity and will collide without strict metadata pre-filtering.',
            },
            {
              id: 'd',
              label: 'Semantic caches force Cloud Run `minScale` above 2 to hold embeddings inside local Python memory.',
              explanation:
                'Incorrect: external Redis/Valkey stores cached vectors independently of Cloud Run instance scaling.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-7-2-3',
          question:
            'Which set of cloud resources creates the steepest idle monthly spend on a small staging project even at zero QPS?',
          options: [
            {
              id: 'a',
              label: 'Cloud Run (`minScale=0`) combined with 3 GiB of Standard Cloud Storage and Pub/Sub under 5 GiB/mo.',
              explanation:
                'Incorrect: all three remain inside free or near-zero usage tiers when idle.',
            },
            {
              id: 'b',
              label: 'A 24/7 Vertex L4 GPU endpoint, managed Airflow/Composer cluster, Cloud NAT gateway, and unattached static IPs.',
              explanation:
                'Correct! Hourly-billed GPUs, managed GKE/Airflow clusters, NAT gateways, and idle static IPs drain credits continuously regardless of traffic.',
            },
            {
              id: 'c',
              label: 'Partitioned BigQuery queries with `require_partition_filter=true` scanning 250 GiB total per month.',
              explanation:
                'Incorrect: 250 GiB/month sits comfortably inside the 1 TiB/month free query allowance.',
            },
            {
              id: 'd',
              label: 'Cloud Scheduler triggering a 2-minute Cloud Run Job nightly using Private Google Access.',
              explanation:
                'Incorrect: short ephemeral batch jobs and Private Google Access cost pennies per month.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-2-4',
          question:
            'In tiered LLM routing, why route ~80% of clear, high-confidence queries to a small Flash/local model and escalate only low-confidence complex queries to a frontier model?',
          options: [
            {
              id: 'a',
              label: 'It slashes blended token spend by 60%-85% and lowers P50 latency while reserving frontier cost for hard cases.',
              explanation:
                'Correct! Confidence-gated escalation achieves near-frontier golden accuracy at a fraction of frontier cost and latency.',
            },
            {
              id: 'b',
              label: 'Small models automatically convert unpartitioned BigQuery scans into cached SQL views without code edits.',
              explanation:
                'Incorrect: tiered routing optimizes LLM inference cost/latency, not warehouse partitioning.',
            },
            {
              id: 'c',
              label: 'Frontier models disable prompt caching whenever invoked directly as the primary endpoint.',
              explanation:
                'Incorrect: frontier endpoints also support prefix prompt caching; escalation minimizes how often expensive per-token calls fire.',
            },
            {
              id: 'd',
              label: 'Escalation routers guarantee zero indirect prompt injections without needing MCP capability checks.',
              explanation:
                'Incorrect: prompt-injection defenses still require delimiters, Pydantic checks, and server-side MCP RBAC.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-2-5',
          question:
            'After consecutive upstream `5xx`/timeout errors transition a circuit breaker from `CLOSED` to `OPEN`, how does `HALF-OPEN` safely restore frontier routing?',
          options: [
            {
              id: 'a',
              label: 'It flushes every Redis exact-match entry so fresh cache misses immediately test upstream connectivity.',
              explanation:
                'Incorrect: flushing Redis during an outage worsens load; keep serving cached hits while `OPEN`.',
            },
            {
              id: 'b',
              label: 'It locks all worker pods in `CrashLoopBackOff` until Kubernetes HPA replaces the Deployment.',
              explanation:
                'Incorrect: circuit breakers keep pods healthy and serving degraded fallback responses instead of crashing.',
            },
            {
              id: 'c',
              label: 'It raises per-request upstream socket timeouts from `6s` to `120s` to wait out model congestion.',
              explanation:
                'Incorrect: lengthening timeouts during outages pins threads and triggers cascading upstream failures.',
            },
            {
              id: 'd',
              label: 'After cooldown, it lets limited canary probes through: success closes the breaker; failure re-opens it.',
              explanation:
                'Correct! `HALF-OPEN` prevents flooding a recovering dependency while automatically healing back to `CLOSED` once probes succeed.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-13', 'fc-theory-06', 'fc-genai-20', 'fc-genai-23', 'fc-theory-19'],
      relatedDrillIds: ['gcp-iam-overprivileged-sa', 'genai-rtx4070-kv-cache-oom', 'genai-llm-gateway-retry-storm'],
      relatedExercisePath: 'cloud-labs',
      relatedDsaKatas: ['BoundedTTLCache', 'SlidingWindowRateLimiter', 'WeightedRouter'],
      relatedIncidentPaths: ['incidents/inc-07-iac-wif-drift'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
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
      intuition: {
        analogy:
          'Workload Identity Federation is a 15-minute visitor badge minted only when the guard verifies your exact company ID at the door, whereas a static JSON key is a master brass key taped under the doormat forever.',
        plainEnglish:
          'Zero-trust cloud and AI pipelines replace exported service-account JSON keys with short-lived OIDC tokens checked by strict CEL repository claims, scrub PII deterministically at ingress before logging or embedding, and pin every deploy to immutable SHA256 provenance.',
        keyTermIds: ['wif', 'iam-least-privilege', 'jwt', 'pgvector', 'golden-dataset'],
      },
      step1AnchorVisualId: 'struct-7-3-wif-oidc-lanes',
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
        {
          kind: 'structural-diagram',
          variant: 'timeline-lanes',
          id: 'struct-7-3-wif-oidc-lanes',
          title: 'Keyless GitHub OIDC -> GCP WIF CEL Verification -> Short-Lived Token Exchange',
          subtitle:
            'Trace how exact repository and branch CEL attribute conditions mint short-lived impersonated tokens -- and contrast a leaked static JSON key blast radius against an immediate WIF 403 reject.',
          presets: [
            {
              id: 'strict-oidc-cel-pass',
              label: 'Strict OIDC + Exact Repo CEL Claim',
              xAxisLabel: 'Keyless OIDC -> WIF CEL -> Short-Lived Token Sequence ->',
              status: 'nominal',
              statusLabel: 'Zero Static Keys',
              caption:
                'GitHub Actions mints an ephemeral RS256 OIDC JWT for org/repo on refs/heads/main; GCP WIF validates its signature and CEL attribute condition, exchanges it via STS for a minute-lived ci-deployer token, and deploys an immutable @sha256 digest.',
              lanes: [
                { id: 'lane-gha', label: 'GitHub Actions' },
                { id: 'lane-wif', label: 'GCP WIF / STS' },
                { id: 'lane-iam', label: 'IAM Credentials' },
                { id: 'lane-run', label: 'Cloud Run + Logs' },
              ],
              events: [
                {
                  id: 'gha-oidc-jwt',
                  laneIndex: 0,
                  label: 'Mint OIDC JWT',
                  startPct: 2,
                  endPct: 26,
                  accent: 'blue',
                  detail:
                    'Workflow with permissions: id-token: write obtains a short-lived RS256 OIDC JWT signed by GitHub carrying repository, repository_owner, and ref claims.',
                },
                {
                  id: 'wif-cel-check',
                  laneIndex: 1,
                  label: 'Verify CEL Claim',
                  startPct: 22,
                  endPct: 50,
                  accent: 'green',
                  detail:
                    "WIF provider verifies GitHub's OIDC JWKS and evaluates assertion.repository == 'org/repo' && assertion.ref == 'refs/heads/main' before trusting the caller.",
                },
                {
                  id: 'sts-federated',
                  laneIndex: 1,
                  label: 'STS Token',
                  startPct: 50,
                  endPct: 68,
                  accent: 'purple',
                  detail:
                    'GCP Security Token Service issues a federated token strictly in runner RAM -- no service-account JSON key file ever exists on disk or in GitHub Secrets.',
                },
                {
                  id: 'iam-impersonate',
                  laneIndex: 2,
                  label: 'Mint 15m SA Token',
                  startPct: 56,
                  endPct: 82,
                  accent: 'orange',
                  detail:
                    'IAM Credentials API exchanges the federated token for a short-lived access token scoped to ci-deployer (roles/run.developer + roles/artifactregistry.writer only).',
                },
                {
                  id: 'run-deploy-sha',
                  laneIndex: 3,
                  label: 'Deploy @sha256',
                  startPct: 74,
                  endPct: 98,
                  accent: 'green',
                  detail:
                    'Deploys immutable container image@sha256:... and records commit/eval provenance in Cloud Audit Logs; the impersonated token expires automatically minutes later.',
                },
              ],
              markers: [
                { id: 'm-cel-pass', label: 'CEL Repo + Main OK', atPct: 46, accent: 'green' },
                { id: 'm-token-exp', label: 'Token Auto-Expires', atPct: 85, accent: 'purple' },
              ],
            },
            {
              id: 'static-key-leak-vs-wif-reject',
              label: 'Static JSON Key Leak Blast Radius vs WIF Reject',
              xAxisLabel: 'Static Key Breach (Top) vs WIF CEL Reject (Bottom) ->',
              status: 'critical',
              statusLabel: 'Key Leak vs WIF Block',
              caption:
                'An exported roles/owner JSON key leaked in CI logs grants indefinite project-wide takeover until manual revocation, whereas an untrusted fork or non-main branch OIDC JWT fails closed at the WIF CEL gate with HTTP 403 and zero credentials minted.',
              lanes: [
                { id: 'lane-leak', label: 'Static JSON Key' },
                { id: 'lane-blast', label: 'GCP Project IAM' },
                { id: 'lane-fork', label: 'Untrusted Fork PR' },
                { id: 'lane-wif-deny', label: 'WIF CEL Gate' },
              ],
              events: [
                {
                  id: 'ev-key-log',
                  laneIndex: 0,
                  label: 'Leaked in CI Logs',
                  startPct: 2,
                  endPct: 30,
                  accent: 'red',
                  detail:
                    'Exported roles/owner service-account.json stored in GitHub Secrets leaks via an env debug step or compromised runner and stays valid indefinitely.',
                },
                {
                  id: 'ev-blast-radius',
                  laneIndex: 1,
                  label: 'Full Project Takeover',
                  startPct: 26,
                  endPct: 98,
                  accent: 'red',
                  detail:
                    'External attacker replays the non-expiring private key outside GitHub to read BigQuery/pgvector data, spawn GPUs, and rewrite IAM bindings until manually revoked.',
                },
                {
                  id: 'ev-fork-oidc',
                  laneIndex: 2,
                  label: 'Fork OIDC Token',
                  startPct: 4,
                  endPct: 30,
                  accent: 'yellow',
                  detail:
                    'An untrusted fork repository or non-protected feature branch sends a signed GitHub OIDC JWT attempting to exchange for ci-deployer permissions.',
                },
                {
                  id: 'ev-wif-403',
                  laneIndex: 3,
                  label: '403 CEL Denied',
                  startPct: 30,
                  endPct: 58,
                  accent: 'green',
                  detail:
                    "WIF checks assertion.repository == 'org/repo' && assertion.ref == 'refs/heads/main', fails closed with HTTP 403, and mints zero GCP access tokens.",
                },
              ],
              markers: [
                { id: 'm-wif-stop', label: 'WIF Blocks at 30%', atPct: 30, accent: 'green' },
                { id: 'm-no-expiry', label: 'Static Key Never Expires', atPct: 76, accent: 'red' },
              ],
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Keyless GitHub OIDC WIF + Full Ingress PII Redactor (PAN, MyKad, Phone, Email)',
          language: 'yaml',
          badLabel: 'Static Owner JSON Key & Hyphen-Only MyKad Regex Misses Card PAN / Phone',
          badCode: `# .github/workflows/deploy.yml
- uses: google-github-actions/auth@v2
  with:
    credentials_json: \${{ secrets.GCP_OWNER_SA_KEY_JSON }}  # Long-lived roles/owner key!

# app/pii.py (BUGS: misses hyphenless 940102145521, misses phones & Luhn card PANs!)
MYKAD_RE = re.compile(r"\\b\\d{6}-\\d{2}-\\d{4}\\b")`,
          goodLabel: 'OIDC WIF + Luhn PAN -> Both-Format MyKad -> Phone -> Email Scrubbing',
          goodCode: `# .github/workflows/deploy.yml (requires permissions: id-token: write)
- uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: \${{ vars.GCP_WIF_PROVIDER }}
    service_account: "ci-deployer@my-project.iam.gserviceaccount.com"

# app/pii.py (invoked BEFORE structured logs, embeddings, or LLM prompts)
import re

PAN_RE = re.compile(r"\\b(?:\\d[ -]*?){13,19}\\b")
MYKAD_RE = re.compile(r"\\b\\d{6}-?\\d{2}-?\\d{4}\\b")
PHONE_RE = re.compile(r"(?:\\+?60|0)1\\d-?\\d{3,4}-?\\d{4}\\b")
EMAIL_RE = re.compile(r"\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b")

def is_valid_luhn(digits: str) -> bool:
    nums = [int(c) for c in digits]
    checksum = sum(nums[-1::-2]) + sum(sum(divmod(d * 2, 10)) for d in nums[-2::-2])
    return len(nums) >= 13 and checksum % 10 == 0

def _mask_luhn_pan(match: re.Match[str]) -> str:
    digits = re.sub(r"\\D", "", match.group(0))
    return "[REDACTED_PAN]" if is_valid_luhn(digits) else match.group(0)

def scrub_pii(text: str) -> str:
    text = PAN_RE.sub(_mask_luhn_pan, text)      # 1. Redact Luhn-verified payment PANs first
    text = MYKAD_RE.sub("[REDACTED_MYKAD]", text) # 2. Catch BOTH 940102-14-5521 and 940102145521
    text = PHONE_RE.sub("[REDACTED_PHONE]", text) # 3. Mask mobile numbers (+6012-3456789 / 0123456789)
    return EMAIL_RE.sub("[REDACTED_EMAIL]", text)`,
          explanation:
            'OIDC WIF eliminates exported JSON keys, while `scrub_pii()` applies Luhn validation before masking payment cards (avoiding false positives on invoice IDs and running ahead of 12-digit MyKad rules), matches both hyphenated and hyphenless MyKad (`-?`), and redacts phones and emails before logs or embeddings see them.',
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
          title: 'WIF Attribute Condition Hardening & PII Regex Ordering',
          summary:
            'Open WIF pools accept any GitHub repo unless gated, and Luhn PAN checks prevent mangling 16-digit cards or breaking numeric IDs.',
          deepDive: [
            "Always enforce `--attribute-condition=\"assertion.repository_owner == 'your-org' && assertion.repository == 'your-org/your-repo'\"` and restrict prod deploys to `assertion.ref == 'refs/heads/main'`.",
            'Run Luhn PAN redaction BEFORE 12-digit MyKad/phone patterns so space/dash-grouped 16-digit card numbers are scrubbed intact rather than partially sliced.',
          ],
        },
      ],
      gcpNotes: {
        services: ['IAM Workload Identity Federation', 'Secret Manager', 'Cloud Audit Logs', 'Cloud DLP (optional sampling)'],
        pattern:
          'Authenticate CI via GitHub OIDC -> GCP WIF STS tokens and GKE pods via GKE Workload Identity; redact PII deterministically in-process before logs/embeddings/Vertex AI calls.',
        creditGuardrail:
          'Cloud DLP inspects bytes per GB ($1-$3/GB). Stay inside `$10/mo GDP` recurring credits (`us-central1`, `$0` idle keyless WIF) and `$300 Trial` runway by running free deterministic Luhn + regex scrubbers in Python across 100% of ingestion traffic and reserving Cloud DLP for periodic compliance sample audits.',
        cloudCrosswalk: {
          aws: 'IAM OIDC Identity Provider + EKS Pod Identity + AWS Secrets Manager + Amazon Macie',
          azure: 'Microsoft Entra ID Federated Identity Credentials + Azure Key Vault + Microsoft Purview',
          altDataStack: 'SPIFFE / SPIRE + HashiCorp Vault OIDC + Microsoft Presidio + Cosign / SLSA',
        },
      },
      quiz: [
        {
          id: 'q-7-3-1',
          question:
            'Review the PII scrubber below. Which two sensitive leaks slip past `scrub_pii("IC 940102145521 card 4111-1111-1111-1111 tel 0123456789")`?',
          codeSnippet: `MYKAD_RE = re.compile(r"\\b\\d{6}-\\d{2}-\\d{4}\\b")
EMAIL_RE = re.compile(r"\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\b")

def scrub_pii(text: str) -> str:
    return EMAIL_RE.sub("[REDACTED_EMAIL]", MYKAD_RE.sub("[REDACTED_MYKAD]", text))`,
          options: [
            {
              id: 'a',
              label: 'Hyphenless MyKad, Luhn payment card PANs, and Malaysian phone numbers leak completely unmasked.',
              explanation:
                'Correct! Requiring mandatory hyphens misses `940102145521`, and omitting `PHONE_RE` + Luhn-validated `PAN_RE` lets phones and cards enter logs and vectors.',
            },
            {
              id: 'b',
              label: 'Calling `EMAIL_RE.sub` after `MYKAD_RE.sub` restores `[REDACTED_MYKAD]` strings back into raw digits automatically.',
              explanation:
                'Incorrect: email regex substitution does not touch non-`@` placeholder strings.',
            },
            {
              id: 'c',
              label: 'Using `\\b` word boundaries causes Python `re` to skip all strings containing uppercase ASCII letters.',
              explanation:
                'Incorrect: `\\b` matches word boundaries cleanly regardless of letter case.',
            },
            {
              id: 'd',
              label: 'Embedding models irreversibly hash 12-digit numbers into non-recoverable orthogonal noise inside `pgvector`.',
              explanation:
                'Incorrect: embedding inversion attacks can partially reconstruct rare identifiers, making pre-embedding redaction mandatory.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-3-2',
          question:
            'Why should `PAN_RE` validate digits via the Luhn checksum (`is_valid_luhn`) and execute BEFORE `MYKAD_RE`?',
          options: [
            {
              id: 'a',
              label: 'Because `MYKAD_RE` requires Luhn checksum validation on every 12-digit Malaysian NRIC number before matching.',
              explanation:
                'Incorrect: Malaysian MyKad numbers encode birth date, state code, and serial digits -- they do not use the Luhn credit-card algorithm.',
            },
            {
              id: 'b',
              label: 'Because `pgvector` HNSW indexes reject strings containing `[REDACTED_PAN]` unless masked last.',
              explanation:
                'Incorrect: vector indexes embed whatever text string arrives regardless of mask ordering.',
            },
            {
              id: 'c',
              label: 'Because running `MYKAD_RE` first alters OIDC JWT claims generated by GitHub Actions deployment runners.',
              explanation:
                'Incorrect: application PII scrubbers operate on payload text, completely separate from CI OIDC tokens.',
            },
            {
              id: 'd',
              label: 'Luhn filtering avoids masking ordinary 14-digit timestamps/IDs while catching 16-digit cards intact first.',
              explanation:
                'Correct! Running Luhn-verified `PAN_RE` first catches full 13-19 digit cards without false-redacting arbitrary long numeric IDs.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-7-3-3',
          question:
            'What critical privilege flaw exists in this GCP Workload Identity Pool OIDC provider setup lacking `--attribute-condition`?',
          codeSnippet: `gcloud iam workload-identity-pools providers create-oidc github-provider \\
  --workload-identity-pool="ci-pool" \\
  --issuer-uri="https://token.actions.githubusercontent.com" \\
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository"
# Missing --attribute-condition!`,
          options: [
            {
              id: 'a',
              label: 'GitHub Actions runners fail to exchange `id-token: write` permissions for YAML build logs.',
              explanation:
                'Incorrect: GitHub issues the OIDC JWT normally; the danger is that GCP accepts it from anyone.',
            },
            {
              id: 'b',
              label: 'Cloud Run revisions revert automatically to `:latest` mutable tags instead of immutable SHA256 digests.',
              explanation:
                'Incorrect: image digest pinning is set in deploy manifests/commands, independent of WIF pool attributes.',
            },
            {
              id: 'c',
              label: 'Any public GitHub repository could exchange its OIDC token against your pool and impersonate your SA.',
              explanation:
                'Correct! Always enforce `attribute_condition` restricting `assertion.repository_owner` / `assertion.repository` (and `assertion.ref` for prod).',
            },
            {
              id: 'd',
              label: 'Workload Identity STS tokens remain valid permanently for 10 years just like exported JSON keys.',
              explanation:
                'Incorrect: STS tokens expire quickly (~10-60 min), though an unrestricted pool lets attackers mint fresh ones anytime.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-7-3-4',
          question:
            'Why is Workload Identity Federation (WIF) strictly preferable to storing a GCP Service Account JSON key in CI Secrets?',
          options: [
            {
              id: 'a',
              label: 'WIF automatically encrypts all PostgreSQL PII columns using customer-managed Cloud KMS keys.',
              explanation:
                'Incorrect: WIF handles short-lived federated authentication, not database column encryption.',
            },
            {
              id: 'b',
              label: 'WIF eliminates static long-lived private keys by exchanging signed repo/branch OIDC JWTs for minute-lived tokens.',
              explanation:
                'Correct! Zero static private keys exist to leak in logs, `.env` backups, or compromised developer machines.',
            },
            {
              id: 'c',
              label: 'WIF bypasses GCP IAM role evaluation so `roles/run.developer` gains project-wide `roles/owner` capabilities.',
              explanation:
                'Incorrect: impersonated service accounts remain constrained to their exact least-privilege IAM role bindings.',
            },
            {
              id: 'd',
              label: 'WIF scans every outgoing Git commit automatically using `git_audit.py` before allowing `git push`.',
              explanation:
                'Incorrect: Git secret scanning requires pre-commit hooks or CI steps alongside WIF auth.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-3-5',
          question:
            'At which stage in a RAG + logging architecture MUST `scrub_pii()` execute?',
          options: [
            {
              id: 'a',
              label: 'Inside the React browser UI right before displaying retrieved support tickets to customer agents.',
              explanation:
                'Incorrect: UI-only masking leaves raw MyKad, PAN, and phones inside server logs, embeddings, and LLM traces.',
            },
            {
              id: 'b',
              label: 'In a nightly BigQuery SQL compaction job after raw support payloads have already been indexed in `pgvector`.',
              explanation:
                'Incorrect: delayed batch cleanup leaves PII replicated inside backups, logs, and vector indexes.',
            },
            {
              id: 'c',
              label: 'At the ingress boundary BEFORE writing structured logs, generating embeddings, or sending prompts to LLMs.',
              explanation:
                'Correct! Scrubbing upfront prevents raw PII from ever entering telemetry, vector tables, or third-party LLM providers.',
            },
            {
              id: 'd',
              label: 'Only on HTTP 500 error handlers so normal `200 OK` requests avoid regex latency overhead.',
              explanation:
                'Incorrect: normal `200 OK` payloads flow straight into logs, embeddings, and prompts and must always be scrubbed.',
            },
          ],
          correctOptionId: 'c',
        },
      ],
      unlocksFlashcardIds: ['fc-gcp-14', 'fc-gcp-15', 'fc-theory-20'],
      relatedDrillIds: ['gcp-iam-overprivileged-sa', 'gcp-iam-sa-impersonation-chain', 'genai-prompt-injection-tool-call'],
      relatedExercisePath: 'exercises/iac',
      relatedDsaKatas: ['SlidingWindowRateLimiter'],
      relatedIncidentPaths: ['incidents/inc-07-iac-wif-drift'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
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
      intuition: {
        analogy:
          'A Staff ADR is a signed flight plan with fuel math and diversion airports, separating cheap seat adjustments (two-way doors) from irreversible runway commitments (one-way doors).',
        plainEnglish:
          'Architecture Decision Records tie technology choices to quantified 1x vs 10x cost and latency thresholds, isolate vendor backends behind hexagonal adapters so choices stay reversible, and state exact numeric triggers for graduating from Postgres/DuckDB/Cloud Run to dedicated distributed tiers.',
        keyTermIds: ['adr-rfc', 'pgvector', 'duckdb', 'polars', 'cloud-run', 'hexagonal-architecture'],
      },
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
1x load: 250k chunks (1024-dim MRL halfvec), 45 peak QPS, p99 <= 180ms, strict FinOps cap.
## Decision
Use Cloud SQL Postgres + pgvector halfvec(1024) + Polars/DuckDB on Cloud Run Jobs instead of Vertex AI Vector Search ($140+/mo idle) or Dataproc (~$90+/mo cluster overhead).
## Quantified Consequences & Supersede Triggers
- Saves ~$210/mo idle spend, preserves ACID tenant ACL joins, keeps batch ETL < 12s on 4 GiB Parquet.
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
            'DuckDB / Polars -> Spark / BigQuery: >250-500 GiB working set per job OR complex multi-TiB shuffle joins exceeding single-node NVMe/RAM.',
            'Cloud Run -> GKE: need GPU node pools, stateful daemonsets, gRPC streaming mesh, or sustained >40% steady-state compute where reserved nodes beat per-request pricing.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Run (minScale=0)', 'Cloud SQL Postgres (pgvector)', 'GCS Parquet + BigQuery', 'Vertex AI'],
        pattern:
          'Start every greenfield ADR on simple scale-to-zero primitives (Cloud Run `minScale=0`, Cloud SQL `pgvector` or local DuckDB/Polars, pay-per-token Gemini) wrapped behind clean Python/Go `Protocol` interfaces, with explicit numeric supersede triggers for Vertex Vector Search, Dataproc, or GKE.',
        creditGuardrail:
          'Stay inside `$10/mo GDP` recurring credits (`us-central1`, Always Free Cloud Run/GCS/BQ, pay-per-token Gemini `$0` idle) and `$300 Trial` budgets by rejecting premature Dataproc, GKE GPU pools, and 24/7 Vertex Vector Search endpoints in ADRs until 10x crossover metrics trigger.',
        cloudCrosswalk: {
          aws: 'Aurora PostgreSQL (pgvector) / AWS App Runner -> OpenSearch Serverless / EMR / EKS at 10x crossover',
          azure: 'Azure PostgreSQL / Container Apps -> Azure AI Search / Databricks / AKS at 10x crossover',
          altDataStack: 'Postgres pgvector + DuckDB/Polars + Docker Compose -> Qdrant + Spark + Kubernetes at 10x crossover',
        },
      },
      quiz: [
        {
          id: 'q-7-4-1',
          question:
            'Why is choosing a database shard key classified as a "one-way door" compared to tuning a Cloud Run `maxScale` setting?',
          options: [
            {
              id: 'a',
              label: 'Cloud Run prevents modifying concurrency or `maxScale` YAML annotations after initial container revision deployment.',
              explanation:
                'Incorrect: Cloud Run scaling settings update in seconds via a lightweight revision rollout (two-way door).',
            },
            {
              id: 'b',
              label: 'Changing a live shard key needs dual-writes and TB resharding; `maxScale` flips in one deploy.',
              explanation:
                'Correct! High migration cost and blast radius define one-way doors requiring upfront Staff ADR review and clean adapter boundaries.',
            },
            {
              id: 'c',
              label: 'Database shard keys cannot use deterministic consistent hashing once primary keys exceed 1 million rows.',
              explanation:
                'Incorrect: consistent hashing scales cleanly; changing the chosen partition key itself is the expensive migration.',
            },
            {
              id: 'd',
              label: 'Every one-way door architecture automatically forces workloads off Cloud Run onto GKE Autopilot GPU pools.',
              explanation:
                'Incorrect: door classification evaluates migration reversibility, not Kubernetes hosting.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-4-2',
          question:
            'A team submits this ADR snippet for a 250k-chunk RAG service (`45 peak QPS`, `20 GiB/mo` Parquet ETL, tight budget). What are the two critical flaws?',
          codeSnippet: `## Decision
Adopt Dataproc Spark + Vertex AI Vector Search + GKE Autopilot GPU pools for enterprise scalability.
## Consequences
The platform will handle future big-data AI growth cleanly.`,
          options: [
            {
              id: 'a',
              label: 'Missing 1x/10x capacity math and supersede triggers, plus premature idle spend over Postgres+DuckDB+Cloud Run.',
              explanation:
                'Correct! Staff ADRs quantify 1x vs 10x options and start simple (Postgres `halfvec` + Polars/DuckDB + Cloud Run `minScale=0`) with numeric supersede triggers (`>3M` vectors).',
            },
            {
              id: 'b',
              label: 'Dataproc Spark cannot read GCS Parquet files unless `pgvector halfvec(1024)` indexes run on the same master node.',
              explanation:
                'Incorrect: Dataproc reads Parquet directly from GCS, though it adds unnecessary cluster overhead for 20 GiB data.',
            },
            {
              id: 'c',
              label: 'Vertex AI Vector Search rejects datasets smaller than 10 million embeddings with an HTTP 400 validation error.',
              explanation:
                'Incorrect: Vector Search works on small datasets technically, but its fixed hourly endpoint cost is wasteful below ~3M vectors.',
            },
            {
              id: 'd',
              label: 'GKE Autopilot forces every deployment to write `terraform.tfstate` directly into Git branches without locking.',
              explanation:
                'Incorrect: Terraform state management is independent of GKE vs Cloud Run.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-4-3',
          question:
            'What specific engineering role does the "Supersede / Revisit Trigger" section serve in a Staff ADR?',
          options: [
            {
              id: 'a',
              label: 'It automatically deletes older ADR files from Git history after 90 days to reduce repository bloat.',
              explanation:
                'Incorrect: accepted ADRs remain immutable in Git history; newer ADRs mark old ones `Superseded by ADR-002`.',
            },
            {
              id: 'b',
              label: 'It authorizes developers to bypass peer PR review and branch protection whenever p99 crosses 200ms.',
              explanation:
                'Incorrect: supersede triggers prompt planned architecture reviews, never bypassing Git controls.',
            },
            {
              id: 'c',
              label: 'It transforms irreversible one-way public wire APIs into zero-cost reversible configuration flags automatically.',
              explanation:
                'Incorrect: triggers warn teams before hitting a ceiling; software adapter interfaces are what preserve reversibility.',
            },
            {
              id: 'd',
              label: 'It sets numeric scale/latency/cost thresholds telling future engineers when to upgrade tiers.',
              explanation:
                'Correct! Concrete thresholds prevent premature over-engineering today while eliminating guesswork as scale grows.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-7-4-4',
          question:
            'Which crossover threshold typically justifies graduating batch Parquet transforms from single-node DuckDB/Polars to Spark/Dataproc or BigQuery?',
          options: [
            {
              id: 'a',
              label: 'As soon as Parquet files cross `5 GiB` total size or contain more than 12 numeric columns.',
              explanation:
                'Incorrect: DuckDB and Polars tear through 5-100 GiB Parquet in seconds on a single node.',
            },
            {
              id: 'b',
              label: 'Whenever a Python pipeline uses `ASOF LEFT JOIN` instead of standard equality `INNER JOIN`.',
              explanation:
                'Incorrect: DuckDB natively executes `ASOF LEFT JOIN` in O(N log N) faster than JVM cluster startup overhead.',
            },
            {
              id: 'c',
              label: 'Working sets exceeding ~250-500 GiB/job or multi-TiB wide shuffles beyond single-node RAM/NVMe.',
              explanation:
                'Correct! Above single-node out-of-core spill thresholds or multi-TiB shuffle joins, distributed engines earn back their orchestration overhead.',
            },
            {
              id: 'd',
              label: 'The moment Cloud Run `minScale` changes from `0` to `1` for latency-sensitive inference.',
              explanation:
                'Incorrect: API `minScale` settings do not change batch ETL working-set capacity.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-7-4-5',
          question:
            'How do Staff engineers turn an underlying database or LLM provider choice from a risky one-way door into a reversible two-way door?',
          codeSnippet: `class VectorStore(Protocol):
    def upsert(self, chunks: list[Chunk]) -> None: ...
    def search(self, vec: list[float], tenant_id: str, k: int) -> list[Hit]: ...`,
          options: [
            {
              id: 'a',
              label: 'Hardcode raw SQL `halfvec` operators and Vertex SDK calls directly inside FastAPI route handlers for lower overhead.',
              explanation:
                'Incorrect: scattering vendor-specific calls throughout API handlers maximizes migration coupling.',
            },
            {
              id: 'b',
              label: 'Isolate vendor SDKs behind a narrow internal `Protocol`/adapter interface plus versioned data contracts.',
              explanation:
                'Correct! Hiding `pgvector`, Qdrant, or Vertex Vector Search behind a clean internal interface enables seamless dual-write and cutover later.',
            },
            {
              id: 'c',
              label: 'Store embeddings inside unindexed JSON columns so any database engine can parse vectors without migrations.',
              explanation:
                'Incorrect: unindexed JSON forces sequential scans and ruins retrieval latency.',
            },
            {
              id: 'd',
              label: 'Avoid writing ADRs entirely until corpus size exceeds 5 million vectors in production.',
              explanation:
                'Incorrect: early ADRs clarify boundaries and adapter interfaces while migration cost is still low.',
            },
          ],
          correctOptionId: 'b',
        },
      ],
      unlocksFlashcardIds: ['fc-k8s-07', 'fc-theory-17', 'fc-theory-18', 'fc-theory-19'],
      relatedDrillIds: ['genai-pgvector-hnsw-2000-mrl', 'gcp-iam-overprivileged-sa'],
      relatedDsaKatas: ['ConsistentHashRing', 'WeightedRouter'],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-5',
      actId: 'act-7',
      number: '7.5',
      title: 'Staff System Design Primitives & Production Triage Under Pressure',
      subtitle:
        'Atomic Redis rate limiting, Transactional Outbox + Saga workflows, L4 vs L7 load balancing & Idempotency Keys, OTel burn-rate incident command, and 45-min Staff design',
      estimatedMinutes: 35,
      professions: ['systems', 'git', 'de', 'mlops', 'genai', 'k8s'],
      intuition: {
        analogy:
          'Production reliability primitives act like airlocks and receipts: an atomic valve stops burst floods, a ledger receipt prevents double-charging, and a shared trace ID lets on-call seal the exact leaking compartment in minutes.',
        plainEnglish:
          'Resilient distributed systems combine atomic Redis Lua token buckets, co-committed Transactional Outbox + Idempotency-Key tables, compensating Sagas, L7 per-RPC gRPC load balancing, and multi-window SLO burn-rate alerts with forward git revert containment.',
        keyTermIds: ['outbox-pattern', 'idempotency', 'burn-rate', 'hpa', 'git-revert', 'p99-latency'],
      },
      painFirst: {
        headline: 'Fixed-Window Burst, Dual-Write Loss, L4 gRPC Hotspot & Duplicate Debits Hit During a P1 Spike',
        scenario:
          'At 02:15 UTC, a flash promo triggers 2x boundary bursts past a naive Redis INCR rate limiter; an HTTP 500 causes a DB commit without publishing to Kafka (dual-write split); Kubernetes HPA scales gRPC workers from 2 to 8 pods behind an L4 load balancer with zero traffic shift; and client retries double-charge wallets lacking `Idempotency-Key` uniqueness.',
        failureCost:
          'Duplicate customer debits, stranded outbox orders, pinned HTTP/2 TCP streams overloading two legacy pods, and blind cross-plane incident debugging.',
      },
      sections: [
        {
          heading: '1. Token-Bucket & Sliding-Window Rate Limiting (vs Fixed-Window Boundary Bursts)',
          paragraphs: [
            'Naive `INCR key` + `EXPIRE 60` fixed-window counters fail under boundary timing: an abusive client sends 100 requests at `00:59` and another 100 requests at `01:01` -- delivering `200` requests in 2 seconds against a 100 req/min SLA! Worse, splitting `GET` + `INCR` + `EXPIRE` across separate Redis round-trips races under concurrency and leaks immortal keys if a crash hits between `INCR` and `EXPIRE`.',
            'Production gateways run **Token-Bucket** (allows controlled short bursts up to `capacity` refilled smoothly at `rate`) or **Sliding-Window Log/Counter** algorithms inside a **single atomic Redis Lua script** (or `EVALSHA`), returning `{allowed, remaining, retry_after_ms}` cleanly across distributed API pods.',
          ],
          bullets: [
            'Token-bucket state needs just 2 fields per key (`tokens`, `last_refill_ms`), updated atomically in one Lua call.',
            'Always return `HTTP 429` with `Retry-After` and jitter recommendations to prevent synchronized retry storms.',
          ],
          takeaway:
            'Eliminate 2x boundary bursts and check-then-set race conditions with atomic Redis Lua Token-Bucket / Sliding-Window scripts.',
        },
        {
          heading: '2. Transactional Outbox & Saga Distributed Workflows (Zero Dual-Write Loss)',
          paragraphs: [
            'Writing to Postgres AND publishing directly to Kafka/Pub/Sub inside one request handler is a classic **dual-write bug**: if the pod crashes or the broker times out after `COMMIT`, the event vanishes forever; if you publish before `COMMIT` and SQL rolls back, phantom downstream events trigger ghost shipments.',
            'Enforce the **Transactional Outbox Pattern**: insert business mutations AND an `outbox_events` row inside the **exact same local ACID transaction**, then have a CDC relay (Debezium or polling worker with `FOR UPDATE SKIP LOCKED`) publish idempotently with downstream consumer deduplication. Across multiple independent microservices (Ledger -> Inventory -> Notification), coordinate **Sagas** (choreography via events or orchestration state machine) where every forward step pairs with an explicit **compensating action** (`release_hold`, `credit_refund`) rather than brittle cross-service 2PC.',
          ],
          bullets: [
            'Outbox ensures at-least-once delivery; downstream consumers MUST deduplicate by `event_id` for effective exactly-once state.',
            'Design compensating Saga steps to be idempotent and retryable because compensations can also experience transient network failures.',
          ],
          takeaway:
            'Never dual-write DB + broker directly; co-commit an ACID `outbox_events` row and orchestrate multi-service flows via compensating Sagas.',
        },
        {
          heading: '3. L4 vs L7 Load Balancing & End-to-End Idempotency Keys',
          paragraphs: [
            'An **L4 (TCP/transport) load balancer** forwards packets per TCP connection without inspecting HTTP/gRPC frames. With HTTP/1.1 short connections that balances fairly; with **gRPC / HTTP/2 persistent multiplexed connections**, clients hold long-lived TCP connections open for hours -- so when Kubernetes HPA scales pods from 2 to 8, all existing clients remain pinned to the original 2 pods! Use **L7 (application-aware) load balancing** (Envoy / Gateway API / client-side gRPC round-robin + `maxConnectionAge`) so requests distribute per-RPC across newly scaled replicas.',
            'Protect payment and mutation endpoints against mobile network retries by requiring a client-generated **`Idempotency-Key` header** stored in a unique DB constraint (`UNIQUE (tenant_id, idempotency_key)` + payload hash check + cached JSON reply): repeated identical keys replay the exact stored response instead of debiting twice, while mismatched payloads return `HTTP 422/409`.',
          ],
          takeaway:
            'Terminate and route multiplexed HTTP/2/gRPC at L7 (or bound connection age), and lock every mutating API behind unique `Idempotency-Key` records.',
        },
        {
          heading: '4. OTel Burn-Rate Incident Command & 45-Minute Staff Design Protocol',
          paragraphs: [
            'During an active P1, follow **Observe -> Contain -> Triage -> Prevent**: watch Google SRE multi-window SLO burn rates (`14.4x` over `1h + 5m` fast burn vs `6x` over `6h + 30m` slow burn), stabilize blast radius immediately via feature flags / circuit breakers / canary 0% shift (and when rolling back code on protected `main`, follow Ch 5.5\'s forward `git revert` PR discipline + 5-pillar tech-lead PR checklist rather than mutating shared history), then trace `traceparent` across **DE lag**, **MLOps K8s/VRAM**, and **GenAI Eval/guardrail** planes.',
            'In 45-minute Staff system design reviews, timebox rigorously: (0-5m) NFRs & SLOs, (5-12m) binary capacity math, (12-25m) decoupled architecture, (25-37m) hard primitives (Lua rate limits, Outbox/Saga, L7 gRPC, Idempotency Keys, vector RAM), and (37-45m) DR/FinOps/burn-rate alerts.',
          ],
          takeaway:
            'Combine multi-window burn-rate triage, cross-plane `traceparent` tracing, and structured 45-minute timeboxing to lead calm incident response and Staff reviews.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-7-5-staff-primitives',
          title: 'Staff Distributed Primitives & Cross-Plane Incident Triage Flow',
          subtitle:
            'Follow an incoming API mutation through L7 gRPC balancing, Lua Token-Bucket limiting, Idempotency + ACID Outbox, Saga compensation, and OTel burn-rate triage',
          nodes: [
            {
              id: 'l7-envoy',
              label: 'L7 Envoy / Gateway',
              sublabel: 'Per-RPC HTTP/2 spread',
              lane: 0,
              badge: 'L7 LB',
              gcpService: 'Cloud LB',
              accent: 'blue',
              detail:
                'Terminates HTTP/2/gRPC and routes per-request across new HPA pods instead of pinning long-lived L4 TCP streams.',
            },
            {
              id: 'lua-limiter',
              label: 'Redis Lua Token Bucket',
              sublabel: 'Atomic refill + 429 Retry',
              lane: 0,
              badge: 'RATE LIMIT',
              accent: 'yellow',
              detail:
                'Executes token refill and decrement atomically in one Redis Lua script, eliminating fixed-window 2x boundary spikes.',
            },
            {
              id: 'idemp-outbox',
              label: 'Idempotency + ACID Outbox',
              sublabel: 'UNIQUE key + outbox_events',
              lane: 1,
              badge: 'EXACT TX',
              accent: 'green',
              detail:
                'Commits ledger mutation, unique idempotency reply, and outbox event atomically inside one Postgres transaction.',
            },
            {
              id: 'saga-relay',
              label: 'Outbox Relay & Saga',
              sublabel: 'Forward step / Compensate',
              lane: 1,
              badge: 'WORKFLOW',
              gcpService: 'Pub/Sub',
              accent: 'purple',
              detail:
                'Relays outbox messages reliably and runs idempotent compensating actions when downstream Saga steps fail.',
            },
            {
              id: 'otel-burn',
              label: 'OTel Multi-Window Burn',
              sublabel: '14.4x 1h+5m + traceparent',
              lane: 2,
              badge: 'INCIDENT CMD',
              gcpService: 'Cloud Mon',
              accent: 'red',
              detail:
                'Correlates cross-plane latency spikes via traceparent and pages cleanly on sustained 14.4x SLO error-budget burn.',
            },
            {
              id: 'contain-fix',
              label: 'Contain + Regression Gate',
              sublabel: 'Breaker / Canary 0% / Postmortem',
              lane: 2,
              badge: 'MITIGATE',
              accent: 'orange',
              detail:
                'Restores user SLOs first via flags/breakers, verifies root cause across DE/MLOps/AI planes, and locks CI regression tests.',
            },
          ],
          edges: [
            { from: 'l7-envoy', to: 'lua-limiter', label: 'check tenant tokens', animated: true },
            { from: 'lua-limiter', to: 'idemp-outbox', label: 'allowed -> TX', animated: true },
            { from: 'idemp-outbox', to: 'saga-relay', label: 'SKIP LOCKED relay', animated: true },
            { from: 'l7-envoy', to: 'otel-burn', label: 'inject traceparent', dashed: true },
            { from: 'saga-relay', to: 'otel-burn', label: 'SLO & lag telemetry', animated: true },
            { from: 'otel-burn', to: 'contain-fix', label: '14.4x burn page', animated: true },
          ],
          steps: [
            {
              title: 'Step 1: Distribute HTTP/2 Per-RPC at L7 & Gate With Lua Token Bucket',
              activeNodeIds: ['l7-envoy', 'lua-limiter'],
              activeEdgeIndices: [0],
              caption:
                'L7 balancing spreads gRPC traffic across fresh pods while atomic Redis Lua scripts stop 2x fixed-window boundary bursts.',
            },
            {
              title: 'Step 2: Commit Idempotency Key + Outbox Atomically in Postgres',
              activeNodeIds: ['lua-limiter', 'idemp-outbox'],
              activeEdgeIndices: [1],
              caption:
                'One local ACID transaction deduplicates client retries via `Idempotency-Key` and persists an outbox row with zero dual-write loss.',
            },
            {
              title: 'Step 3: Drive Asynchronous Saga Steps With Idempotent Compensation',
              activeNodeIds: ['idemp-outbox', 'saga-relay'],
              activeEdgeIndices: [2],
              caption:
                'Workers relay outbox events to Pub/Sub/Kafka and trigger compensating refunds/releases if downstream steps reject.',
            },
            {
              title: 'Step 4: Triage P1s via traceparent & Multi-Window Burn Rates',
              activeNodeIds: ['otel-burn', 'contain-fix'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'Multi-window burn-rate alerts + `traceparent` spans pinpoint the broken plane fast while containment protects customer SLOs.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Dual-Write + Unprotected Retry vs Atomic Lua Token Bucket + Idempotent Outbox TX',
          language: 'python',
          badLabel: 'Non-atomic INCR, missing Idempotency-Key, and DB/Kafka dual-write race',
          badCode: `# BUG 1: Fixed-window INCR allows 2x burst at minute boundary & races before EXPIRE!
count = redis.incr(f"rl:{tenant}:{minute}")
if count == 1:
    redis.expire(f"rl:{tenant}:{minute}", 60)

# BUG 2: Retries double-debit without Idempotency-Key; crash after COMMIT loses Kafka event!
db.execute("UPDATE accounts SET bal = bal - %s WHERE id = %s", (amt, acct))
db.commit()
kafka.send("ledger.debited", {"acct": acct, "amt": amt})  # Lost if pod crashes right here!`,
          goodLabel: 'Atomic Redis Lua Token Bucket + Postgres Idempotency & Outbox in 1 ACID TX',
          goodCode: `TOKEN_BUCKET_LUA = """
local key = KEYS[1]
local cap, rate, now_ms = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local data = redis.call("HMGET", key, "tokens", "ts")
local tokens = tonumber(data[1]) or cap
local last_ts = tonumber(data[2]) or now_ms
tokens = math.min(cap, tokens + ((now_ms - last_ts) / 1000.0) * rate)
if tokens < 1.0 then return {0, 0} end
redis.call("HMSET", key, "tokens", tokens - 1.0, "ts", now_ms)
redis.call("PEXPIRE", key, math.ceil((cap / rate) * 1000))
return {1, math.floor(tokens - 1.0)}
"""

def debit_idempotent_with_outbox(conn, idemp_key: str, req_hash: str, acct: str, amt: int) -> dict:
    with conn.transaction():
        inserted = conn.execute(
            "INSERT INTO idempotency_keys (key, payload_hash) VALUES (%s, %s) "
            "ON CONFLICT (key) DO NOTHING RETURNING key",
            (idemp_key, req_hash),
        ).fetchone()
        if not inserted:
            row = conn.execute("SELECT payload_hash, response_json FROM idempotency_keys WHERE key = %s", (idemp_key,)).fetchone()
            if row.payload_hash != req_hash:
                raise ConflictError("Idempotency-Key reused with mismatched payload")
            return row.response_json
        conn.execute("UPDATE accounts SET bal = bal - %s WHERE id = %s", (amt, acct))
        conn.execute("INSERT INTO outbox_events (topic, payload) VALUES ('ledger.debited', %s)", (f'{{"acct":"{acct}","amt":{amt}}}',))
        resp = {"status": "debited", "acct": acct, "amt": amt}
        conn.execute("UPDATE idempotency_keys SET response_json = %s WHERE key = %s", (resp, idemp_key))
        return resp`,
          explanation:
            'Running the Token Bucket inside one atomic Redis Lua script eliminates boundary spikes and race conditions, while co-committing `idempotency_keys`, account balances, and `outbox_events` in one local ACID transaction prevents both duplicate client debits and lost broker events.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Why L4 Load Balancing Breaks HTTP/2 & gRPC Autoscaling',
          summary:
            'Persistent TCP multiplexing pins an entire client stream pool onto whichever pod accepted the initial TCP handshake.',
          deepDive: [
            'When Pod A and Pod B handle 100 persistent gRPC connections at L4 and HPA adds Pods C..H during a burst, existing clients never open new TCP connections -- leaving Pods C..H at 0% CPU while A and B melt.',
            'Terminate and load-balance per-RPC at L7 (Envoy / Gateway API), or enforce periodic `maxConnectionAge` + jitter so clients smoothly rebalance across fresh pods.',
          ],
        },
        {
          title: 'Multi-Window SLO Burn-Rate Alert Math (99.9% Budget)',
          summary:
            'A 14.4x burn rate consumes 2% of a 30-day error budget in 1 hour; requiring both 1h and 5m windows eliminates tail noise.',
          formula: 'Error_Rate_Trigger = Burn_Factor * (1 - SLO)  (e.g. 14.4 * 0.001 = 1.44% over 1h AND 5m)',
          deepDive: [
            'Short 5-minute spikes recover cleanly on their own without waking on-call; gating on `(rate_1h >= 14.4 * budget) AND (rate_5m >= 14.4 * budget)` pages only while active burn threatens the 30-day SLO.',
            '5-Pillar Tech-Lead PR Checklist reminder: verify (1) Data/Idempotency correctness, (2) WIF/PII security, (3) Eval/circuit-breaker gates, (4) FinOps bounds, and (5) Git hygiene.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Load Balancing (L7)', 'Cloud Memorystore Redis', 'Cloud SQL Postgres', 'Pub/Sub', 'Cloud Monitoring SLOs'],
        pattern:
          'Terminate HTTP/2/gRPC at L7 Cloud Load Balancing, run Lua rate limiters in Memorystore Redis, persist Idempotency + Transactional Outbox rows inside Cloud SQL Postgres, relay Sagas over Pub/Sub, and monitor multi-window SLO burn rates in Cloud Monitoring.',
        creditGuardrail:
          'Stay inside `$10/mo GDP` recurring credits (`us-central1`, `$0` idle local Envoy/Compose prototyping) and `$300 Trial` budgets by running Lua token buckets, Outbox tables, and gRPC L7 routing locally before provisioning managed L7 LBs or Memorystore HA.',
        cloudCrosswalk: {
          aws: 'AWS ALB (L7 gRPC) + ElastiCache Valkey Lua + RDS Aurora Outbox + EventBridge/SQS Sagas + CloudWatch SLOs',
          azure: 'Azure Application Gateway / Envoy + Azure Cache for Redis + Azure PostgreSQL Outbox + Service Bus Sagas',
          altDataStack: 'Envoy Proxy (L7) + Valkey/Redis Lua + Postgres Outbox + Debezium/Kafka + Prometheus Multi-Window Burn Alerts',
        },
      },
      quiz: [
        {
          id: 'q-7-5-1',
          question:
            'Review this checkout debit handler. What two production failures happen under concurrent client retries and pod crashes?',
          codeSnippet: `db.execute("UPDATE accounts SET bal = bal - %s WHERE id = %s", (amt, acct))
db.commit()
kafka.send("ledger.debited", {"acct": acct, "amt": amt})`,
          options: [
            {
              id: 'a',
              label: 'PostgreSQL delays `COMMIT` durability until `kafka.send` returns broker partition acknowledgments.',
              explanation:
                'Incorrect: Postgres and Kafka have no shared 2PC transaction coordinator here; each commits independently.',
            },
            {
              id: 'b',
              label: 'Using parameterized `%s` SQL triggers an L4 TCP load-balancer pin across newly scaled HPA worker pods.',
              explanation:
                'Incorrect: SQL parameterization prevents SQLi and is unrelated to client-to-API L4 TCP multiplexing.',
            },
            {
              id: 'c',
              label: '`kafka.send` automatically deduplicates identical `UPDATE` retries via Kafka broker consumer group offsets.',
              explanation:
                'Incorrect: consumer offsets track reader progress, not client HTTP debit retries or SQL updates.',
            },
            {
              id: 'd',
              label: 'Retried HTTP POSTs double-debit without `Idempotency-Key`, and post-commit crashes drop the Kafka event.',
              explanation:
                'Correct! Commit `idempotency_keys`, balance updates, and an `outbox_events` row inside one ACID transaction.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-7-5-2',
          question:
            'Your gRPC service runs behind an L4 TCP load balancer. Traffic jumps, HPA scales pods from 2 to 8, yet the 6 new pods stay near 0% CPU while the original 2 melt. Why?',
          codeSnippet: `# Client opens persistent HTTP/2 channel -> L4 Service (sessionAffinity: None)
# HPA scales Deployment replicas: 2 -> 8, yet CPU stays 95% on Pods 1-2 & 1% on Pods 3-8!`,
          options: [
            {
              id: 'a',
              label: 'L4 ignores `sessionAffinity: None` unless `PodDisruptionBudget` enables `maxUnavailable: 1`.',
              explanation:
                'Incorrect: PDBs govern voluntary pod evictions during node drains, not incoming gRPC stream multiplexing.',
            },
            {
              id: 'b',
              label: 'Persistent HTTP/2 TCP streams stay pinned to old pods at L4; use L7 Envoy/Gateway per-RPC routing.',
              explanation:
                'Correct! L4 balances once per TCP handshake, whereas L7 Envoy/Gateway API distributes individual HTTP/2 RPC frames across all 8 Ready pods.',
            },
            {
              id: 'c',
              label: 'gRPC disables Redis Lua Token-Bucket rate limiters whenever HPA scales above 4 replicas.',
              explanation:
                'Incorrect: rate limiters live in shared Redis and do not pin gRPC streams to old pods.',
            },
            {
              id: 'd',
              label: 'Kubernetes `EndpointSlices` only advertise up to 2 pod IPs to L4 load balancers without `readinessProbe`.',
              explanation:
                'Incorrect: EndpointSlices advertise all Ready IPs; existing long-lived TCP connections never re-handshake at L4.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-5-3',
          question:
            'Why does a naive Redis `INCR` + `EXPIRE 60` fixed-window limiter fail against a `100 req/min` SLA under bursty clients?',
          options: [
            {
              id: 'a',
              label: 'Clients burst 200 reqs across `:59`-`:01` boundaries, and `INCR`/`EXPIRE` races leak immortal keys; use Lua.',
              explanation:
                'Correct! Atomic Redis Lua Token-Bucket / Sliding-Window scripts enforce smooth burst caps and single-round-trip atomicity.',
            },
            {
              id: 'b',
              label: '`redis.expire` stores timestamps in binary `GiB` rather than UTC seconds unless `PEXPIRE` wraps `HMGET`.',
              explanation:
                'Incorrect: `EXPIRE` uses integer seconds cleanly; the flaws are fixed-window boundary doubling and split-command race conditions.',
            },
            {
              id: 'c',
              label: 'Redis `INCR` blocks every concurrent FastAPI event loop thread for `60` seconds while keys expire.',
              explanation:
                'Incorrect: `EXPIRE` sets a background TTL metadata timestamp in O(1) without sleeping.',
            },
            {
              id: 'd',
              label: 'Fixed-window counters automatically double `Outbox` Kafka retries whenever `tokens < 1.0`.',
              explanation:
                'Incorrect: rate limiting happens at ingress before transactional outbox handlers run.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-5-4',
          question:
            'In a distributed Saga workflow (`Reserve Inventory -> Debit Wallet -> Dispatch Shipment`), `Dispatch Shipment` fails permanently. How must the Saga recover safely?',
          options: [
            {
              id: 'a',
              label: 'Issue a cross-database SQL `ROLLBACK` across Inventory and Wallet using a global distributed two-phase lock.',
              explanation:
                'Incorrect: cross-service 2PC locks hold resources across network partitions and stall availability.',
            },
            {
              id: 'b',
              label: 'Mutate the original `idempotency_keys` table row to `NULL` so the customer client retries the entire checkout flow.',
              explanation:
                'Incorrect: wiping idempotency history risks double-charging while leaving Inventory stuck reserved.',
            },
            {
              id: 'c',
              label: 'Execute idempotent compensating actions in reverse order (`Credit Wallet`, then `Release Inventory`).',
              explanation:
                'Correct! Sagas recover from committed local transactions via explicit, idempotent compensating workflows.',
            },
            {
              id: 'd',
              label: 'Wait for a `14.4x` multi-window SLO burn-rate alert to drain pods before manually deleting outbox rows.',
              explanation:
                'Incorrect: automated Saga orchestration should compensate failures deterministically without manual DB edits.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-7-5-5',
          question:
            'For a `99.9%` monthly SLO (`0.1%` error budget), when does a multi-window `14.4x` (`1h AND 5m`) burn-rate alert page vs stay silent?',
          options: [
            {
              id: 'a',
              label: 'Pages only when error rate exceeds `1.44%` across BOTH the `1h` window and active `5m` window.',
              explanation:
                'Correct! Checking `1h` confirms sustained budget threat (`2%` monthly budget burned/hour) while `5m` ensures the outage has not already self-healed.',
            },
            {
              id: 'b',
              label: 'Pages immediately on any single 30-second traffic blip above `0.1%` errors even if the `5m` rate drops to `0%`.',
              explanation:
                'Incorrect: requiring BOTH `1h` and `5m` windows prevents noisy alerts on brief blips or already-recovered incidents.',
            },
            {
              id: 'c',
              label: 'Pages exclusively during scheduled `terraform plan -detailed-exitcode` runs regardless of HTTP error rate.',
              explanation:
                'Incorrect: SLO burn rates track live service SLI errors/latency rather than Terraform drift runs.',
            },
            {
              id: 'd',
              label: 'Automatically flips L4 TCP connections into HTTP/2 multiplexing without altering Envoy Gateway config.',
              explanation:
                'Incorrect: SLO burn alerts notify operators or trigger runbooks; they do not reconfigure load balancers.',
            },
          ],
          correctOptionId: 'a',
        },
      ],
      unlocksFlashcardIds: ['fc-k8s-08', 'fc-theory-09', 'fc-theory-15', 'fc-theory-16', 'fc-theory-21'],
      relatedDrillIds: ['de-redis-cache-stampede', 'de-cdc-unkeyed-out-of-order'],
      relatedExercisePath: 'exercises/python',
      relatedDsaKatas: ['SlidingWindowRateLimiter', 'ConsistentHashRing', 'WeightedRouter', 'BoundedTTLCache'],
      relatedIncidentPaths: [
        'incidents/inc-01-oom-exit137',
        'incidents/inc-09-db-deadlock-migration-lock',
        'incidents/inc-10-docker-dns-split-listener',
      ],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'git-cloud',
    },
    {
      id: 'ch-7-6',
      actId: 'act-7',
      number: '7.6',
      title: 'Engineering Interview & Staff Communication Playbook',
      subtitle:
        'STAR Behavioral Bank, 45-Minute Whiteboard Scoping Rubric, Live SQL/DSA Sprints & Defending Trade-Offs Under Pressure',
      estimatedMinutes: 35,
      professions: ['systems', 'de', 'mlops', 'genai', 'gcp', 'git'],
      intuition: {
        analogy:
          'A Staff interview is less like a trivia quiz and more like running an architecture review on a live stopwatch: set the constraints first, show your math, narrate every invariant aloud, and keep your exit plan ready when challenged.',
        plainEnglish:
          'Strong interview execution pairs a 5m-5m-15m-15m-5m whiteboard pacing budget with metric-backed STAR+M war stories, narrated SQL/DSA complexity invariants, and calm 1x-vs-10x trade-off defense grounded in real capacity, security, and FinOps numbers.',
        keyTermIds: ['back-of-envelope', 'adr-rfc', 'consistent-hashing', 'outbox-pattern', 'wif', 'finops'],
      },
      painFirst: {
        headline: 'Deep Technical Builders Still Fail Staff Loops When They Ramble Without Scoping, Ownership Metrics, or Pacing',
        scenario:
          'An engineer who built solid Kafka, pgvector, and Kubernetes pipelines starts a 45-minute system design round by drawing Kafka boxes at minute 2 with zero QPS or SLO math, runs out of time before failure modes, answers behavioral probes with vague "we fixed it" summaries, and goes silent for 12 minutes during live SQL/DSA coding.',
        failureCost:
          'Strong production craft gets down-leveled or rejected because interviewers only observe uncalibrated scoping, passive team pronouns, and silent coding guesses.',
      },
      sections: [
        {
          heading: '1. 45-Minute System Design Whiteboard Scoping Rubric (5m -> 5m -> 15m -> 15m -> 5m)',
          paragraphs: [
            'Staff interviews grade judgment under ambiguity, not how many cloud logos fit on a whiteboard. Lock your clock into five strict phases: **(0-5m) Scope & NFRs**—pin down 2-3 core user flows, read:write ratio, peak QPS, p99 latency SLO, availability error budget, and RPO/RTO; **(5-10m) Binary Capacity Math**—derive avg/peak QPS, MiB/s ingress, 3-year TiB storage, Redis read hot-set GiB, and vector HNSW RAM to prove which bottlenecks actually matter.',
            'Next, spend **(10-25m) Core End-to-End Architecture** tracing the happy write path and read path across decoupled ingress, OLTP/cache, lakehouse, and AI/serving tiers; **(25-40m) Deep-Dive & Hard Failure Modes** solving the exact bottlenecks your math surfaced (consistent hashing, Lua token-bucket rate limits, Transactional Outbox + Idempotency Keys, circuit-broken LLM gateway, or HNSW pre-filtering); and **(40-45m) Bottlenecks, Observability & FinOps** naming the top SPOF, OTel multi-window burn-rate alerts, and cost caps.',
          ],
          bullets: [
            '0-5m Scope & NFRs: ask clarifying scale/consistency bounds before drawing any storage box.',
            '5-10m Capacity Math: state units explicitly in `KiB`/`GiB`/`TiB` and size Redis from daily READ working set.',
            '10-25m Core Flow -> 25-40m Deep-Dive (Outbox, L7 gRPC, WIF/PII, Eval gate) -> 40-45m Bottlenecks & FinOps.',
          ],
          takeaway:
            'Timeboxing `5m -> 5m -> 15m -> 15m -> 5m` prevents early over-engineering and guarantees you reach deep-dive failure modes and FinOps trade-offs.',
        },
        {
          heading: '2. STAR+M Behavioral Bank Anchored to Real Capstones & Incidents',
          paragraphs: [
            'Replace vague "we fixed a bug" answers with **STAR+M** (Situation, Task, **Action with explicit `I` ownership**, Result with **quantified Metrics**, plus systemic CI/runbook prevention). Anchor every story to concrete Beelzebub war stories: e.g., resolving a `PG lock` + concurrent deadlock migration (`inc-09-db-deadlock-migration-lock`) using ordered account lock acquisition, `lock_timeout = \'2s\'`, and `CREATE INDEX CONCURRENTLY`; or remediating CI credential & budget drift (`inc-07-iac-wif-drift`) by migrating static `roles/owner` JSON keys to attribute-pinned GitHub OIDC WIF and `min_instance_count = 0` Cloud Run guardrails.',
            'Prepare 5 reusable STAR+M pillars ahead of interviews: (1) P1 Incident / Root Cause (`inc-09` or `inc-01` Exit 137 OOM), (2) Security / Compliance Hardening (`inc-07` WIF + `inc-05` RAG injection/MRL), (3) Cross-Team Conflict / ADR Trade-off (`cap-07` 2-teammate PR review & `pgvector` vs Vertex Vector Search), (4) Ambiguous Cost / FinOps Win (`lab-04` bounded evals + semantic cache), and (5) Quality Regression Catch (catching biased judge + `pass^k` collapse).',
          ],
          bullets: [
            'Say "I profiled `pg_locks` and rewrote..." rather than passive "we looked at the database".',
            'Always close Result with two numbers (`p99 dropped 1.8s -> 42ms`, `$612/mo idle cut to $0`) plus the CI gate added so it never recurs.',
          ],
          takeaway:
            'Concrete STAR+M stories grounded in real incident metrics and systemic CI checks demonstrate immediate Senior/Staff ownership.',
        },
        {
          heading: '3. Live SQL & Systems DSA Vocalization Protocol',
          paragraphs: [
            'In live 30-minute SQL (`exercises/sql-de`) and Systems DSA (`exercises/dsa`) rounds, silence kills signal even when your final code compiles. Follow a 4-beat narration loop: **(0-3m) Clarify Inputs & Edge Cases** (empty list, duplicate timestamps, null keys, skew, tie-breaking); **(3-7m) Align Data Structure & Complexity** (`ConsistentHashRing` O(log(N*V)), `asof_binary_search` O(log N) with TTL check, `SlidingWindowRateLimiter` O(1) amortized, SQL `QUALIFY` / `ROW_NUMBER()` dedup) BEFORE typing.',
            'During **(7-25m) Narrated Implementation**, state the invariant each helper preserves as you type small readable blocks (`_mask_luhn_pan`, `bisect_right`), avoiding nested spaghetti. Reserve **(25-30m) Adversarial Dry-Run** to walk a concrete 3-row trace aloud covering boundary inputs (`len == 0`, expired TTL, tie equality, `EXPLAIN QUERY PLAN` index seek) and fix bugs before the interviewer points them out.',
          ],
          bullets: [
            'State expected Big-O time/space and invariant upfront so interviewers course-correct early if needed.',
            'For SQL rounds, verify grain before joins, guard `LEFT JOIN` TTL predicates inside `CASE WHEN` / `ON`, and check composite index order.',
          ],
          takeaway:
            'Clarify edge cases -> state invariant & Big-O -> narrate clean modular code -> dry-run an adversarial test case aloud.',
        },
        {
          heading: '4. Defending Architecture Trade-Offs & Handling Pushback Under Pressure',
          paragraphs: [
            'When an interviewer challenges your choice ("Why Postgres `pgvector` instead of Vertex Vector Search?" or "What if traffic jumps 10x tomorrow?"), never crumble immediately ("okay let me swap everything") and never get defensive ("Postgres always beats everything"). Use the 3-step Staff pushback loop: **(1) Validate the Constraint** ("Good catch—if tenant filter selectivity drops below 0.5%, standard global HNSW post-filters starve"), **(2) Quantify the Crossover Math** ("At 1x = 250k `halfvec` chunks, RAM is ~1.3 GiB and Postgres gives ACID ACL joins at ~$35/mo vs ~$140+/mo idle; at >3M vectors or >120ms p99, our ADR trigger kicks in"), and **(3) Name the Two-Way Door Adapter** ("Because `VectorStore` sits behind a Python `Protocol`, dual-write migration to Qdrant/Vertex Vector Search takes zero handler rewrites").',
          ],
          bullets: [
            'Treat every pushback question as an invitation to expose your supersede trigger and exit plan.',
            'Quantify both sides (`cost/mo`, `HNSW RAM`, `p99 ms`, `operational toil`) rather than reciting tool hype.',
          ],
          takeaway:
            'Respond to pressure by validating the failure mode, citing 1x vs 10x crossover numbers, and pointing to clean adapter boundaries.',
        },
      ],
      visuals: [
        {
          kind: 'animated-flow',
          id: 'vis-7-6-interview-pacing',
          title: '45-Minute Staff System Design Pacing & Trade-Off Defense Loop',
          subtitle:
            'Follow the strict 5m -> 5m -> 15m -> 15m -> 5m interview cadence and quantified pushback defense loop — then rehearse live SQL & pushback drills in Data Engineering Lab -> SQL & Design Crucible.',
          nodes: [
            {
              id: 'scope-nfr',
              label: '0-5m Scope & NFRs',
              sublabel: 'Flows, QPS, p99, RPO/RTO',
              lane: 0,
              badge: 'PHASE 1',
              accent: 'blue',
              detail:
                'Clarify 2-3 core API flows, read:write ratio, peak QPS, p99 latency target, availability SLO, and RPO/RTO bounds before drawing.',
            },
            {
              id: 'capacity-math',
              label: '5-10m Capacity Math',
              sublabel: 'Binary GiB/TiB & RAM cliffs',
              lane: 0,
              badge: 'PHASE 2',
              accent: 'green',
              detail:
                'Compute peak QPS, ingress/egress MiB/s, 3-yr TiB storage, Redis read hot-set GiB, and HNSW index RAM to anchor design choices.',
            },
            {
              id: 'core-arch',
              label: '10-25m Core Tiers',
              sublabel: 'Ingest -> OLTP -> Lake -> AI',
              lane: 1,
              badge: 'PHASE 3',
              accent: 'orange',
              detail:
                'Walk end-to-end read and mutation dataflows across API gateway, Redis, sharded Postgres, Parquet/BigQuery, and serving APIs.',
            },
            {
              id: 'deep-dive',
              label: '25-40m Hard Primitives',
              sublabel: 'Outbox, Lua RL, Eval, WIF',
              lane: 1,
              badge: 'PHASE 4',
              accent: 'purple',
              detail:
                'Zoom into 2-3 failure-critical mechanisms: Lua token bucket, Outbox + Idempotency Key, L7 gRPC routing, or debiased RAG evals.',
            },
            {
              id: 'bottleneck-finops',
              label: '40-45m SPOF & FinOps',
              sublabel: 'Burn alerts + $0 idle caps',
              lane: 2,
              badge: 'PHASE 5',
              accent: 'red',
              detail:
                'Close with top bottlenecks, multi-window OTel SLO burn alerts, failover drills, and FinOps circuit breakers.',
            },
            {
              id: 'pushback-loop',
              label: 'Trade-Off Pushback Loop',
              sublabel: 'Validate -> Math -> Adapter',
              lane: 2,
              badge: 'DEFENSE',
              accent: 'yellow',
              detail:
                'Handle interviewer challenges calmly: acknowledge the edge case, compare 1x vs 10x crossover thresholds, and point to two-way door interfaces.',
            },
          ],
          edges: [
            { from: 'scope-nfr', to: 'capacity-math', label: 'NFR bounds', animated: true },
            { from: 'capacity-math', to: 'core-arch', label: 'size-backed tiers', animated: true },
            { from: 'core-arch', to: 'deep-dive', label: 'zoom bottlenecks', animated: true },
            { from: 'deep-dive', to: 'bottleneck-finops', label: 'close risks & cost', animated: true },
            { from: 'deep-dive', to: 'pushback-loop', label: 'interviewer probe', dashed: true },
            { from: 'pushback-loop', to: 'core-arch', label: 'trigger & adapter', dashed: true },
          ],
          steps: [
            {
              title: 'Step 1 (0-10m): Anchor NFRs & Binary Capacity Math First',
              activeNodeIds: ['scope-nfr', 'capacity-math'],
              activeEdgeIndices: [0],
              caption:
                'Lock QPS, p99, RPO/RTO, and binary storage/RAM sizing before sketching architecture components.',
            },
            {
              title: 'Step 2 (10-25m): Trace Decoupled Core Read & Write Paths',
              activeNodeIds: ['capacity-math', 'core-arch'],
              activeEdgeIndices: [1],
              caption:
                'Connect transactional OLTP/cache, columnar lakehouse, and retrieval/serving along clear asynchronous boundaries.',
            },
            {
              title: 'Step 3 (25-40m): Deep-Dive Critical Reliability & Security Primitives',
              activeNodeIds: ['core-arch', 'deep-dive'],
              activeEdgeIndices: [2],
              caption:
                'Prove correctness on rate limiting, Idempotency + Outbox, HNSW memory/filters, or keyless WIF + PII scrubbing.',
            },
            {
              title: 'Step 4 (40-45m): Close With SPOFs, FinOps & Pushback Defense',
              activeNodeIds: ['deep-dive', 'bottleneck-finops', 'pushback-loop'],
              activeEdgeIndices: [3, 4, 5],
              caption:
                'Summarize single points of failure, OTel burn-rate alerts, $0-idle budgets, and 1x/10x ADR crossover triggers.',
            },
          ],
        },
      ],
      codeComparisons: [
        {
          title: 'Behavioral Storytelling: Vague Summary vs Quantified Staff STAR+M Bank',
          language: 'markdown',
          badLabel: 'Passive, unquantified story with no systemic prevention',
          badCode: `Q: Tell me about a production database or security incident you resolved.
A: "We had a schema migration stall in Postgres and also found an old GCP key in CI. We updated the SQL script to add an index and moved the secret into a better variable. Everything stabilized afterward and the team was happy."`,
          goodLabel: 'Owned STAR+M Narrative Anchored to inc-09 & inc-07 Metrics',
          goodCode: `[Situation] During peak checkout, ledger transfers deadlocked while an ALTER TABLE + blocking CREATE INDEX stalled queries for 90s (p99 > 12s); separately, CI drift exposed an over-broad roles/owner static SA key.
[Task] I owned stabilizing live ledger concurrency and eliminating static CI credentials within 24h without dropping writes.
[Action] I inspected pg_locks, ordered multi-account locks canonically (min(src, dst) -> max(src, dst)) to break AB-BA deadlocks, switched migrations to lock_timeout='2s' + CREATE INDEX CONCURRENTLY, and replaced the static SA key with branch-pinned GitHub OIDC WIF + min_instance_count=0 Cloud Run guardrails.
[Result + M] Zero deadlocks across 50k/day transfers, p99 latency returned from 12.4s to 38ms, static keys dropped to 0, and I wired CI SQL-lint + cloud_audit.py checks so blocking DDL or JSON keys fail PR merges automatically.`,
          explanation:
            'Using active `I` ownership, exact diagnostic artifacts (`pg_locks`, WIF OIDC), before/after metrics, and a permanent CI regression gate cleanly demonstrates Staff-level impact.',
        },
        {
          title: 'System Design Delivery: Ad-Hoc Ramble vs Structured 45-Minute Whiteboard Script',
          language: 'markdown',
          badLabel: 'Buzzword-first ramble exhausting clock before failure modes',
          badCode: `00:01 "Let's put API Gateway, Kafka, Flink, GKE GPU pods, AlloyDB, and Vertex Vector Search on the board."
00:25 Still debating Kubernetes Pod annotations with zero QPS, storage, or cache math.
00:43 Interviewer asks about RPO, 429 retry storms, or monthly cost -> candidate runs out of time.`,
          goodLabel: 'Structured 5m -> 5m -> 15m -> 15m -> 5m Whiteboard Script',
          goodCode: `00-05m [Scope/NFRs]: Confirm 2M DAU, 15:2 read:write, p99 < 180ms, 99.9% SLO (43.8m/mo budget), RPO <= 1m / RTO <= 15m.
05-10m [Capacity]: Derive ~1,389 peak read QPS, ~185 peak write QPS, 31.8 TiB 3-yr replicated disk, ~17.2 GiB Redis read hot-set, ~15 GiB 5M-chunk HNSW RAM.
10-25m [Core]: Draw L7 Envoy -> Cloud Run -> Redis + Sharded Postgres (Outbox) -> Pub/Sub/Parquet Lakehouse -> Hybrid BM25+MRL API.
25-40m [Deep-Dive]: Walk Lua Token-Bucket, Idempotency-Key + ACID Outbox, L7 HTTP/2 gRPC spread, and circuit-broken tiered LLM gateway.
40-45m [Close]: Highlight HNSW shard cliff (>3M trigger -> Qdrant/Vertex), 14.4x OTel burn alerts, and $0-idle FinOps budget alerts.`,
          explanation:
            'Explicit phase checkpoints show interviewers structured engineering leadership and guarantee high-signal coverage of capacity math, hard primitives, and FinOps.',
        },
      ],
      internalsCallouts: [
        {
          title: 'Staff vs Senior vs Mid-Level Interview Rubric Signals',
          summary:
            'Interviewers score how deliberately you scope ambiguity, justify complexity, and close systemic loops.',
          deepDive: [
            'Mid-level: names valid components and writes working code after hints, but skips NFR math, edge cases, and failure recovery.',
            'Senior: derives QPS/storage cleanly, handles single-node bottlenecks and concurrency bugs, and explains trade-offs when asked.',
            'Staff: drives the clock proactively, ties 1x vs 10x capacity math directly to reversible two-way door boundaries, flags cost/security/organizational failure modes unprompted, and grounds stories in permanent CI/runbook guardrails.',
          ],
        },
        {
          title: '60-Second Live SQL & Systems DSA Pre-Flight Checklist',
          summary:
            'Run these four quick verbal checks on every live coding prompt before writing line 1.',
          deepDive: [
            '1. Boundary cases: empty input, single element, duplicate keys/timestamps, tie-breaking order, and integer vs float/Decimal precision.',
            '2. Complexity target: state Big-O time and memory upfront (`O(log N)` binary search, `O(N log K)` k-way merge, `O(1)` ring buffer/LRU).',
            '3. SQL invariants: check `GROUP BY` grain before joins, guard `ASOF LEFT JOIN` TTL filters in `CASE WHEN`, and verify composite index column order.',
            '4. Trace verification: step a 3-item example including one failure/boundary input line-by-line at the end.',
          ],
        },
      ],
      gcpNotes: {
        services: ['Cloud Run (minScale=0)', 'Cloud SQL Postgres', 'Pub/Sub', 'IAM Workload Identity Federation', 'Cloud Monitoring'],
        pattern:
          'Anchor behavioral stories and whiteboard architectures in concrete GCP/OSS patterns you actually deployed and audited (`cap-07`, `lab-03-ml-serving`, `lab-04-genai-eval`, `inc-07`, `inc-09`) with verifiable before/after metrics.',
        creditGuardrail:
          'Stay inside `$10/mo GDP` recurring credits (`us-central1`, pay-per-token Gemini/Embeddings `$0` idle, Always Free Cloud Run/GCS/BQ) and `$300 Trial` budgets so you can cite real live Terraform + `cloud_audit.py` (`zeroBillableIdle: true`) numbers in interviews at near-zero spend.',
        cloudCrosswalk: {
          aws: 'AWS Well-Architected operational pillars (ALB L7, Aurora Outbox, Bedrock Guardrails, IAM OIDC IRSA)',
          azure: 'Azure Well-Architected Framework (Container Apps, PostgreSQL, Entra Federated Identity, Azure AI Eval)',
          altDataStack: 'Vendor-neutral OSS (Envoy + Valkey Lua + Postgres + DuckDB/Polars + FastMCP + OpenTelemetry)',
        },
      },
      quiz: [
        {
          id: 'q-7-6-1',
          question:
            'At minute 2 of a 45-minute Staff system design interview for a RAG + telemetry platform, a candidate jumps straight into drawing the stack below without asking questions. What essential phases were skipped?',
          codeSnippet: `00:02 Candidate draws: [Client] -> [Kafka] -> [GKE + Vertex Vector Search] -> [BigQuery]
# Zero QPS numbers, zero p99 SLO, zero RPO/RTO, zero read/write ratio stated!`,
          options: [
            {
              id: 'a',
              label: 'Listing Terraform HCL resource blocks and GCP IAM Service Account names before drawing the Kafka cluster.',
              explanation:
                'Incorrect: Terraform syntax belongs far later or offline; early minutes must pin NFRs and capacity math.',
            },
            {
              id: 'b',
              label: 'Implementing full Python `ConsistentHashRing` unit tests on the whiteboard ahead of component boxes.',
              explanation:
                'Incorrect: whiteboard system design validates requirements and dataflows before deep-dive algorithm details.',
            },
            {
              id: 'c',
              label: 'Pre-allocating multi-region GKE Autopilot GPU node pools before discussing local DuckDB batch sizing.',
              explanation:
                'Incorrect: picking multi-region GPU pools before sizing workload scale is the exact premature-complexity trap to avoid.',
            },
            {
              id: 'd',
              label: '5m Scope/NFRs (QPS, p99, RPO/RTO) and 5m capacity math that justify which storage tiers fit.',
              explanation:
                'Correct! Without NFR bounds and binary capacity math, jumping straight into Kafka, GKE, and Vector Search looks uncalibrated.',
            },
          ],
          correctOptionId: 'd',
        },
        {
          id: 'q-7-6-2',
          question:
            'Compare this behavioral interview draft against the STAR+M Staff rubric. Why does it score poorly?',
          codeSnippet: `Interviewer: Tell me about a production DB or CI outage you resolved.
Candidate: We had a database lock issue and an IAM key leak, so we fixed the migration script and updated GitHub Secrets. Everything worked fine after.`,
          options: [
            {
              id: 'a',
              label: 'It mentions both database locks and IAM credentials instead of restricting answers strictly to SQL tuning.',
              explanation:
                'Incorrect: cross-plane ownership is fine; the weakness is lacking personal action, metrics, and prevention.',
            },
            {
              id: 'b',
              label: 'It says "we" with zero personal ownership, omits quantified metrics, and skips CI prevention.',
              explanation:
                'Correct! Staff STAR+M stories state what *you* diagnosed (`pg_locks`, WIF OIDC), quantify latency/cost impact, and name the CI gate added.',
            },
            {
              id: 'c',
              label: 'STAR+M forbids discussing incident timelines or lock failures unless the system used Kubernetes HPA pods.',
              explanation:
                'Incorrect: any production DB, data, ML, or CI incident makes a strong STAR+M pillar when properly quantified.',
            },
            {
              id: 'd',
              label: 'A Staff behavioral answer must omit root-cause metrics to keep explanations under 20 seconds total.',
              explanation:
                'Incorrect: crisp 2-3 minute STAR+M answers should foreground exact before/after metrics.',
            },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'q-7-6-3',
          question:
            'During a live 30-minute SQL or Systems DSA round, what should you vocalize in the first 3-7 minutes BEFORE typing code?',
          options: [
            {
              id: 'a',
              label: 'Code the shortest possible one-liner silently first, then mention Big-O complexity only if tests fail.',
              explanation:
                'Incorrect: silent coding hides your reasoning and risks solving the wrong edge-case assumptions.',
            },
            {
              id: 'b',
              label: 'Ask the interviewer which Python standard library imports compile cleanly before clarifying null inputs.',
              explanation:
                'Incorrect: clarifying data constraints, invariants, and complexity matters far more than import trivia.',
            },
            {
              id: 'c',
              label: 'Clarify constraints/edge cases, state the core invariant, and agree on time/space complexity.',
              explanation:
                'Correct! Aligning on edge cases (`len == 0`, duplicates, TTL), invariants, and Big-O complexity upfront prevents false starts.',
            },
            {
              id: 'd',
              label: 'Write three separate brute-force implementations across SQLite, Polars, and Rust before testing the problem.',
              explanation:
                'Incorrect: writing redundant implementations wastes limited live interview time.',
            },
          ],
          correctOptionId: 'c',
        },
        {
          id: 'q-7-6-4',
          question:
            'An interviewer pushes back on your whiteboard design: "Why start on Cloud SQL pgvector instead of Vertex AI Vector Search?" What is the Staff-level response?',
          options: [
            {
              id: 'a',
              label: 'Validate the scale concern, cite 1x vs 10x math (~250k vs >3M vectors), and name the adapter.',
              explanation:
                'Correct! Acknowledge filter/scale limits, quantify 1x ACID/cost wins vs 10x crossover triggers, and point to a clean `VectorStore` interface.',
            },
            {
              id: 'b',
              label: 'Immediately erase Postgres and switch to Vertex AI Vector Search plus Dataproc so no disagreement remains.',
              explanation:
                'Incorrect: folding immediately without discussing 1x vs 10x cost and operational trade-offs signals weak conviction.',
            },
            {
              id: 'c',
              label: 'Argue that dedicated managed vector databases never outperform Postgres HNSW even past 50 million rows.',
              explanation:
                'Incorrect: ignoring real single-node RAM and selective filter limits loses engineering credibility.',
            },
            {
              id: 'd',
              label: 'Defer all scaling trade-offs to SRE post-launch because initial architecture choices are permanent.',
              explanation:
                'Incorrect: Staff engineers design clean adapters so dependencies stay reversible two-way doors with explicit supersede triggers.',
            },
          ],
          correctOptionId: 'a',
        },
        {
          id: 'q-7-6-5',
          question:
            'In the final 5 minutes (`40-45m`) of a Staff System Design interview, which closing topics differentiate a Staff candidate from a Senior candidate?',
          options: [
            {
              id: 'a',
              label: 'Repeating every HTTP JSON endpoint payload field-by-field and listing CSS layout tokens for the UI.',
              explanation:
                'Incorrect: API trivia in the final minutes wastes the opportunity to address operational resilience and cost.',
            },
            {
              id: 'b',
              label: 'Adding extra microservices and unpartitioned analytics tables to fill remaining whiteboard space.',
              explanation:
                'Incorrect: adding unjustified complexity at the end undermines clean architectural judgment.',
            },
            {
              id: 'c',
              label: 'Promising 100.00% zero-downtime guarantees with zero failover testing or error-budget burn alerts.',
              explanation:
                'Incorrect: Staff engineers discuss realistic error budgets, multi-window burn alerts, and tested RPO/RTO drills.',
            },
            {
              id: 'd',
              label: 'Naming top bottlenecks, single points of failure, OTel burn alerts, and FinOps cost caps.',
              explanation:
                'Correct! Proactively surfacing SPOFs, multi-window SLO burn alerts, and FinOps kill switches demonstrates production ownership.',
            },
          ],
          correctOptionId: 'd',
        },
      ],
      unlocksFlashcardIds: ['fc-theory-staff-01', 'fc-theory-21', 'fc-theory-20'],
      relatedDrillIds: ['genai-llm-gateway-retry-storm', 'gcp-iam-sa-impersonation-chain'],
      relatedExercisePath: 'exercises/dsa',
      relatedDsaKatas: [
        'ConsistentHashRing',
        'SlidingWindowRateLimiter',
        'WeightedRouter',
        'asof_binary_search',
      ],
      relatedIncidentPaths: [
        'incidents/inc-07-iac-wif-drift',
        'incidents/inc-09-db-deadlock-migration-lock',
      ],
      roleCoreTracks: ['data-engineer', 'mlops', 'applied-genai', 'platform-sre'],
      relatedLabTrack: 'de',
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
  passingScore: 80,
  verifierCmd: 'python3 capstones/tools/verify_capstone.py --capstone cap-07 --repo ~/beelzebub-capstones/cap-07/workspace-you --json --out VERIFY_REPORT.json',
  summary:
    'Architect, build, stress-test, and defend a full offline-runnable end-to-end platform uniting DE ingestion (Polars/DuckDB Parquet lakehouse) -> PIT features + Hybrid BM25/MRL Vector Store -> Guardrailed GenAI Serving API -> K8s/Cloud Run/WIF manifests -> Eval CI Gate, alongside a formal Back-of-the-Envelope Capacity Sheet (`docs/CAPACITY_SHEET.md`) and Staff ADR (`docs/ADR-001-platform-architecture.md`) reviewed by 2 AI teammates.',
  gcpOptionalExtension:
    'Include deployable GCP Cloud Run (`minScale: 0`), Workload Identity Federation OIDC workflow, and Vertex AI optional adapter manifests designed to stay inside Always-Free / `$10/mo GDP` / `$300` FinOps guardrails (verified offline by schema/manifest tests).',
  cloudLabMode: {
    labId: 'lab-07-staff-platform',
    labPath: 'cloud-labs/bootstrap',
    title: 'Tier-2 Live GCP Platform: Bootstrap WIF/$10 Budget + Labs 1, 3 & 4 ($0 Idle)',
    estMonthlyUsd: '$0.50-$2.00/mo (Bootstrap + Labs 1, 3 & 4, $0 idle)',
    deployCmd:
      '# Prereq: create gs://${PROJECT_ID}-tf-state (cloud-labs/bootstrap/README.md) & cloud-labs/bootstrap/terraform.tfvars (project_id, billing_account_id, state_bucket_name, github_org, github_repo)\nterraform -chdir=cloud-labs/bootstrap init -backend-config="bucket=${PROJECT_ID}-tf-state" -backend-config="prefix=cloud-labs/bootstrap" && terraform -chdir=cloud-labs/bootstrap apply -var-file=terraform.tfvars && terraform -chdir=cloud-labs/lab-03-ml-serving init -backend-config="bucket=${PROJECT_ID}-tf-state" -backend-config="prefix=cloud-labs/lab-03-ml-serving" && terraform -chdir=cloud-labs/lab-03-ml-serving apply -var="project_id=${PROJECT_ID}" -var="invoker_members=[\\"user:$(gcloud config get-value account)\\"]"',
    auditCmd:
      'python3 cloud-labs/tools/cloud_audit.py --project "${PROJECT_ID}" --lab-id lab-07-staff-platform --json --strict-exit > CLOUD_AUDIT.json',
    teardownCmd:
      'bash cloud-labs/tools/teardown_lab.sh cloud-labs/lab-03-ml-serving "${PROJECT_ID}" lab-07-staff-platform',
    guardrails: [
      'Create `gs://${PROJECT_ID}-tf-state` and populate `cloud-labs/bootstrap/terraform.tfvars` (`project_id`, `billing_account_id`, `state_bucket_name`, `github_org`, `github_repo`) before running `terraform apply -var-file=terraform.tfvars`.',
      'Provisions `$10/mo` `EXCLUDE_ALL_CREDITS` gross-spend budget alerts (`20%/50%/80%/95%`), Artifact Registry `keep-2` cleanup, and branch-pinned GitHub OIDC WIF in `cloud-labs/bootstrap`.',
      'Keeps all compute in `us-central1` Always Free tiers (`min_instance_count=0` Cloud Run, US GCS `5 GB`, partitioned BigQuery with `100 GiB/day` quota cap, pay-per-token Gemini) matching both `$10/mo GDP` and `$300 Trial` rules.',
      'Forbids 24/7 Vertex L4 GPUs, Cloud Composer, Cloud NAT, and `$18/mo` load balancers; validates `zeroBillableIdle: true` via `cloud_audit.py --strict-exit`.',
    ],
  },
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
