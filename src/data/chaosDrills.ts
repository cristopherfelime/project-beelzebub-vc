import { ACT_01_EXTRAS } from '../curriculum/extras/act01Extras';
import { ACT_23_EXTRAS } from '../curriculum/extras/act23Extras';
import { ACT_45_EXTRAS } from '../curriculum/extras/act45Extras';
import { ACT_67_EXTRAS } from '../curriculum/extras/act67Extras';
import type { ChaosDrill } from '../types/sandbox';

export const CHAOS_DRILLS: ChaosDrill[] = [
  {
    id: 'de-kafka-advertised-listeners',
    track: 'de',
    severity: 'critical',
    title: 'C1: Host Producer Fails After Kafka Metadata Handshake',
    symptom:
      'Docker Compose Kafka accepts initial TCP bootstrap on localhost:9092, then host Python producer immediately fails with UnknownTopicOrPartitionError / connection refused to "kafka:9092".',
    artifactTitle: 'docker-compose.yml (broker snippet)',
    artifactCode: `services:
  kafka:
    image: apache/kafka:3.8.0
    ports:
      - "9092:9092"
    environment:
      KAFKA_LISTENERS: PLAINTEXT://0.0.0.0:9092,CONTROLLER://0.0.0.0:9093
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://kafka:9092`,
    question: 'Why does a host client reach localhost:9092 for bootstrap yet fail on the actual produce request?',
    options: [
      {
        id: 'a',
        label: 'Kafka 3.8 requires SASL_SSL encryption whenever broker ports are published to the Docker host.',
        explanation:
          'PLAINTEXT listeners work across published Docker ports once advertised addresses resolve on the host; TLS is not forced by port mapping.',
      },
      {
        id: 'b',
        label: 'Controller port 9093 must also be published so producers can fetch partition leader elections.',
        explanation:
          'KRaft controller port 9093 handles internal broker quorum metadata only; external producers communicate solely through client listeners.',
      },
      {
        id: 'c',
        label: 'Kafka advertises "kafka:9092" in Metadata responses, which host processes cannot resolve via DNS.',
        explanation:
          'Bootstrap hits 9092 and receives broker metadata pointing to "kafka:9092", so partition leader writes fail unless INTERNAL and EXTERNAL listeners are split.',
      },
      {
        id: 'd',
        label: 'Docker Compose disables topic auto-creation whenever 0.0.0.0 is bound inside KAFKA_LISTENERS.',
        explanation:
          'Binding 0.0.0.0 only controls socket interfaces inside the container; topic creation settings are independent of listener bind addresses.',
      },
    ],
    correctOptionId: 'c',
    diagnosticKeywords: ['advertised', 'listener', 'dns', 'kafka', 'metadata'],
    rootCause:
      'Single listener configuration advertises the internal Docker DNS hostname "kafka:9092" to both containers and external host processes.',
    preventionRule:
      'Split listeners into INTERNAL://0.0.0.0:29092 (advertised as kafka:29092) and EXTERNAL://0.0.0.0:9092 (advertised as localhost:9092) mapped via KAFKA_LISTENER_SECURITY_PROTOCOL_MAP.',
  },
  {
    id: 'de-postgres-uuid-mock-drift',
    track: 'de',
    severity: 'important',
    title: 'P2: Unit Tests Pass on String IDs, Prod Crashes on Postgres UUID',
    symptom:
      'SQLite / dict mocks accept raw order ID strings, while real PostgreSQL rejects INSERT or returns uuid.UUID objects that break JSON serialization and str equality.',
    artifactTitle: 'loader.py + mock test drift',
    artifactCode: `# Model & Query
# orders.order_id is PostgreSQL UUID NOT NULL
cur.execute("SELECT order_id FROM orders WHERE ext_ref = %s", (ref,))
row_id = cur.fetchone()[0]
if row_id == "550e8400-e29b-41d4-a716-446655440000":  # False!
    emit_json({"order_id": row_id})  # TypeError: UUID is not JSON serializable`,
    question: 'What caused tests to pass while production failed on type mismatch?',
    options: [
      {
        id: 'a',
        label: 'PostgreSQL returns raw 16-byte memoryviews for UUID columns unless cast with ::text in SQL.',
        explanation:
          'psycopg3 and asyncpg automatically adapt PostgreSQL UUID columns into Python uuid.UUID objects rather than leaving them as raw memoryview bytes.',
      },
      {
        id: 'b',
        label: 'Real Postgres drivers decode UUID columns to uuid.UUID objects, while unit mocks returned str.',
        explanation:
          'Mock fidelity drifted from the real Postgres driver type contract, masking both str-to-UUID equality returning False and json.dumps TypeError.',
      },
      {
        id: 'c',
        label: 'PostgreSQL stores UUIDs in uppercase hex, causing lowercase string comparisons in Python to fail.',
        explanation:
          'UUIDs are stored as 128-bit binary values in Postgres and formatted lowercase; the failure comes from comparing a uuid.UUID instance to a str.',
      },
      {
        id: 'd',
        label: 'Standard json.dumps serializes UUID instances only when Pydantic encoders are globally registered.',
        explanation:
          'While Pydantic encoders help serialize UUIDs, they do not explain why SQLite mocks passed the == str check while Postgres returned uuid.UUID.',
      },
    ],
    correctOptionId: 'b',
    diagnosticKeywords: ['uuid', 'driver', 'mock', 'serialization', 'type'],
    rootCause:
      'Testing exclusively against permissive in-memory fakes hides driver-level type contracts (uuid.UUID, Decimal, timezone-aware datetime).',
    preventionRule:
      'Normalize UUID/Decimal explicitly at boundary adapters (Pydantic/repository layer) AND run integration tests against real containerized Postgres.',
  },
  {
    id: 'de-consumer-rewind-poison-pill',
    track: 'de',
    severity: 'critical',
    title: 'C3: Poison-Pill Loop & ConsumerRewind Storm on Malformed Event',
    symptom:
      'One corrupt JSON message at offset 48,192 triggers an unhandled exception in consumer batch processing, forcing rebalance/rewind every 5 seconds with zero forward progress.',
    artifactTitle: 'consumer.py (crash loop)',
    artifactCode: `for msg in consumer:
    event = json.loads(msg.value)        # raises JSONDecodeError on offset 48192
    order = OrderSchema(**event)         # raises ValidationError
    write_postgres(order)
    consumer.commit(msg)                 # never reached!`,
    question: 'What is the immediate reliability bug in this Kafka consumer loop?',
    options: [
      {
        id: 'a',
        label: 'Enabling auto-commit with a 1s interval skips corrupt offsets automatically after crash recovery.',
        explanation:
          'Background enable.auto.commit=True risks committing offsets for records that never finished writing to Postgres, silently losing valid data.',
      },
      {
        id: 'b',
        label: 'Calling json.loads without strict UTF-16 fallback decoding corrupts multi-byte payloads in Python.',
        explanation:
          'Kafka payloads are UTF-8 by convention; switching to UTF-16 cannot repair truncated JSON or Pydantic schema mismatches.',
      },
      {
        id: 'c',
        label: 'Multiple partitions cause concurrent consumers to race on offset 48,192 during group rebalance.',
        explanation:
          'A single partition is owned by at most one consumer per group at any time; the crash loop happens deterministically on one partition.',
      },
      {
        id: 'd',
        label: 'Uncaught parse and validation errors halt the loop without DLQ routing, trapping offset 48,192.',
        explanation:
          'Non-retryable parse or schema errors before consumer.commit() trigger infinite rewind/redelivery unless caught and routed to a Dead-Letter Queue.',
      },
    ],
    correctOptionId: 'd',
    diagnosticKeywords: ['poison', 'dlq', 'dead-letter', 'offset', 'validation'],
    rootCause:
      'Non-retryable poison-pill payloads raise unhandled exceptions before offset advancement, trapping the consumer group in endless redelivery.',
    preventionRule:
      'Catch parse/schema ValidationError per record, publish the raw bytes + headers + error metadata to a DLQ topic (with backoff retries only for transient infra failures), then advance offset.',
  },
  {
    id: 'de-uuid5-do-nothing-starvation',
    track: 'de',
    severity: 'important',
    title: 'C4: Deterministic uuid5 + ON CONFLICT DO NOTHING Starves Correction Reruns',
    symptom:
      'A backfill script fixes an upstream rounding bug and replays yesterday\'s Kafka events, but Postgres tables keep stale numbers while reporting 0 SQL errors.',
    artifactTitle: 'sink_upsert.sql + id_gen.py',
    artifactCode: `event_id = uuid.uuid5(NAMESPACE_EVENT, f"{source}:{order_id}:{seq}")

# Postgres sink write:
INSERT INTO ledger_entries (event_id, order_id, amount_myr)
VALUES (%(event_id)s, %(order_id)s, %(amount_myr)s)
ON CONFLICT (event_id) DO NOTHING;`,
    question: 'Why did the corrected backfill leave stale amounts in ledger_entries?',
    options: [
      {
        id: 'a',
        label: 'Deterministic uuid5 keys collide on replay so ON CONFLICT DO NOTHING ignores corrected updates.',
        explanation:
          'Because uuid5 produces identical IDs for the same source/order/seq tuple, DO NOTHING silently discards the fixed amounts instead of updating.',
      },
      {
        id: 'b',
        label: 'PostgreSQL buffers ON CONFLICT DO NOTHING writes asynchronously until the next VACUUM cycle.',
        explanation:
          'PostgreSQL evaluates conflict arbitration synchronously inside the INSERT transaction; ignored tuples are discarded immediately.',
      },
      {
        id: 'c',
        label: 'uuid.uuid5 embeds the current process timestamp, preventing primary key collisions during replays.',
        explanation:
          'uuid5 hashes a namespace and name with SHA-1 deterministically; uuid1/uuid7 embed timestamps, not uuid5.',
      },
      {
        id: 'd',
        label: 'ON CONFLICT requires a UNIQUE constraint on amount_myr rather than event_id to refresh numeric rows.',
        explanation:
          'Conflict targets must identify the unique record key (event_id); refreshing values requires DO UPDATE SET ... rather than DO NOTHING.',
      },
    ],
    correctOptionId: 'a',
    diagnosticKeywords: ['uuid5', 'deterministic', 'conflict', 'do nothing', 'backfill'],
    rootCause:
      'Combining deterministic natural-key UUIDs with ON CONFLICT DO NOTHING makes schema/logic backfills indistinguishable from duplicate delivery.',
    preventionRule:
      'Include payload_version / source LSN monotonicity with ON CONFLICT (event_id) DO UPDATE SET ... WHERE EXCLUDED.version > target.version, or route corrections via append-only compensating events.',
  },
  {
    id: 'de-load-dotenv-override',
    track: 'de',
    severity: 'subtle',
    title: 'load_dotenv(override=True) Clobbers Production Docker Env Vars',
    symptom:
      'Container deployed to staging connects to localhost:5432 instead of RDS/Docker Postgres even though docker-compose environment variables are explicitly set.',
    artifactTitle: 'config.py + .env',
    artifactCode: `# .env committed locally by mistake inside Docker build context:
DATABASE_URL=postgresql://postgres:dev@localhost:5432/app

# app/config.py
from dotenv import load_dotenv
load_dotenv(override=True)
DB_URL = os.environ["DATABASE_URL"]`,
    question: 'Why did the container ignore the orchestrated DATABASE_URL environment variable?',
    options: [
      {
        id: 'a',
        label: 'Docker Compose strips credentials from postgresql:// connection strings unless quoted in YAML.',
        explanation:
          'Docker Compose passes environment string values verbatim to container PID 1 regardless of URL scheme.',
      },
      {
        id: 'b',
        label: 'os.environ caches startup variables at import time before Docker injects runtime overrides.',
        explanation:
          'Container environment variables exist in the process environment before Python starts; load_dotenv explicitly mutated os.environ afterward.',
      },
      {
        id: 'c',
        label: 'load_dotenv(override=True) replaced runtime env vars with values from the bundled .env file.',
        explanation:
          'Passing override=True reverses standard 12-factor precedence so a stray .env inside the image overwrites orchestrated production settings.',
      },
      {
        id: 'd',
        label: 'Python-dotenv reads /etc/environment by default inside Linux containers and ignores Compose keys.',
        explanation:
          'load_dotenv walks from the working directory upward looking for .env files, not /etc/environment.',
      },
    ],
    correctOptionId: 'c',
    diagnosticKeywords: ['dotenv', 'override', 'precedence', '.env', 'environment'],
    rootCause:
      'Calling load_dotenv(override=True) coupled with a .env leaked into the image overwrites runtime orchestrator configuration.',
    preventionRule:
      'Never set override=True for app startup (use load_dotenv(override=False) for local dev only) AND add .env to both .gitignore and .dockerignore.',
  },
  {
    id: 'de-spark-groupbykey-oom',
    track: 'de',
    severity: 'critical',
    title: 'Spark Executor OOM on Skewed groupByKey()',
    symptom:
      'Stage 2 hangs at 199/200 tasks for 40 minutes, spills 38 GB to disk, then dies with java.lang.OutOfMemoryError: Java heap space.',
    artifactTitle: 'daily_agg.scala',
    artifactCode: `val totals = eventsRdd
  .map(e => (e.merchantId, e.amountCents))
  .groupByKey()
  .mapValues(_.sum)`,
    question: 'Why does groupByKey().mapValues(_.sum) cause executor OOM when a hot merchant exists?',
    options: [
      {
        id: 'a',
        label: 'mapValues(_.sum) breaks hash partitioning and triggers a second full-cluster shuffle stage.',
        explanation:
          'mapValues preserves the Partitioner of the parent RDD and runs narrowly inside the existing stage without reshuffling.',
      },
      {
        id: 'b',
        label: 'groupByKey() skips map-side combining, shuffling raw values and buffering one key in heap RAM.',
        explanation:
          'Unlike reduceByKey(), groupByKey() sends every unaggregated value across the network into a single partition CompactBuffer for a hot key.',
      },
      {
        id: 'c',
        label: 'Scala Long summation overflows JVM stack frames when a partition exceeds 100 million records.',
        explanation:
          'Iterating a collection for .sum uses constant stack space and Long handles up to 9e18; heap OOM occurs while materializing all values.',
      },
      {
        id: 'd',
        label: 'Spark AQE disables spill-to-disk for RDD pipelines whenever mapValues runs after a shuffle.',
        explanation:
          'Spark always attempts external shuffle/sorter spill, and AQE operates on DataFrame/Dataset SQL plans rather than low-level RDD transformations.',
      },
    ],
    correctOptionId: 'b',
    diagnosticKeywords: ['groupbykey', 'shuffle', 'skew', 'combiner', 'oom'],
    rootCause:
      'groupByKey() transfers 100% of raw values over the network before aggregation, turning skewed keys into single-executor memory bombs.',
    preventionRule:
      'Use reduceByKey(_ + _) or aggregateByKey() (or DataFrame groupBy().sum()) for associative/commutative map-side combining; salt extreme skew keys if needed.',
  },
  {
    id: 'de-airflow-poke-starvation',
    track: 'de',
    severity: 'important',
    title: 'Airflow Worker Slots Starved Deadlocked by mode="poke" Sensors',
    symptom:
      'Sixteen sensors wait on upstream files that arrive in 3 hours; meanwhile every worker pool slot stays 100% occupied and downstream tasks cannot start even to satisfy the sensors.',
    artifactTitle: 'etl_dag.py',
    artifactCode: `wait_raw = S3KeySensor(
    task_id="wait_for_upstream",
    bucket_key="raw/{{ ds }}/_SUCCESS",
    poke_interval=60,
    timeout=60 * 60 * 6,
    mode="poke",
)`,
    question: 'How do 16 waiting sensors freeze the entire Airflow cluster?',
    options: [
      {
        id: 'a',
        label: 'S3KeySensor deletes default pool concurrency quotas once poke_interval=60 lapses without data.',
        explanation:
          'Sensors do not modify pool configuration; they simply remain in the running state holding an existing pool and worker slot.',
      },
      {
        id: 'b',
        label: 'Setting timeout=21600 blocks the Airflow Scheduler heartbeat loop from queueing other DAG runs.',
        explanation:
          'Task timeout applies only to the task instance duration and does not pause the Airflow Scheduler loop.',
      },
      {
        id: 'c',
        label: 'Using the Jinja macro {{ ds }} serializes sensor tasks across workers to enforce date ordering.',
        explanation:
          '{{ ds }} renders the logical execution date string at runtime and imposes no cross-worker serialization lock.',
      },
      {
        id: 'd',
        label: 'mode="poke" holds worker slots while sleeping for hours, starving other tasks from running.',
        explanation:
          'Under mode="poke", each waiting sensor occupies a full worker process and pool slot between polls until timeout, creating cluster deadlock.',
      },
    ],
    correctOptionId: 'd',
    diagnosticKeywords: ['poke', 'sensor', 'worker', 'slot', 'starvation'],
    rootCause:
      'Long-lived sensors configured with mode="poke" monopolize finite worker slots and pool concurrency.',
    preventionRule:
      'Use deferrable=True (async Triggerer) or mode="reschedule" for sensors waiting more than a couple of minutes.',
  },
  {
    id: 'de-cdc-unkeyed-out-of-order',
    track: 'de',
    severity: 'subtle',
    title: 'Unkeyed Debezium CDC Events Overwrite Newer Row State in Warehouse',
    symptom:
      'An order transitions CREATED -> PAID -> SHIPPED in 200ms inside Postgres, yet the analytics warehouse ends up showing status = CREATED.',
    artifactTitle: 'cdc_producer_override.json',
    artifactCode: `// Kafka Connect / custom relay accidentally overrides record key to null:
"transforms.dropKey.type": "org.apache.kafka.connect.transforms.ReplaceField$Key",
// Result: Kafka round-robins partition 0, 1, 2 across 3 consumers!
// Consumer on partition 2 writes SHIPPED at t=50ms
// Consumer on partition 0 (lagging) overwrites CREATED at t=180ms`,
    question: 'Why did the older CREATED event win over the newer SHIPPED event?',
    options: [
      {
        id: 'a',
        label: 'Null keys scattered same-row events across partitions, breaking ordering across parallel consumers.',
        explanation:
          'Kafka guarantees FIFO ordering only within a single partition; dropping the primary key lets lagging consumers overwrite newer state.',
      },
      {
        id: 'b',
        label: 'Postgres logical WAL flushes UPDATE records asynchronously ahead of earlier INSERT commits.',
        explanation:
          'PostgreSQL writes and decodes logical WAL changes strictly in commit LSN sequence; ordering broke inside Kafka partitioning.',
      },
      {
        id: 'c',
        label: 'Kafka Connect strips source.lsn and ts_ms envelope metadata whenever record keys are null.',
        explanation:
          'Key transforms modify only the message key, leaving payload metadata such as source.lsn and ts_ms intact inside the value envelope.',
      },
      {
        id: 'd',
        label: 'Kafka broker compression batches reorder older messages behind newer ones within partition 0.',
        explanation:
          'Producer batch compression preserves sequence order within a partition; cross-partition skew caused out-of-order warehouse writes.',
      },
    ],
    correctOptionId: 'a',
    diagnosticKeywords: ['null key', 'partition', 'ordering', 'round-robin', 'lsn'],
    rootCause:
      'Null keys route mutations for one primary key to different Kafka partitions, destroying causal order once multiple consumers read in parallel.',
    preventionRule:
      'Key CDC topics by entity primary key AND enforce monotonic source.lsn / version guards in sink UPSERT SQL.',
  },
  {
    id: 'genai-rtx4070-kv-cache-oom',
    track: 'genai',
    severity: 'critical',
    title: 'RTX 4070 (8 GB VRAM) OOM During 8B Model Long-Context Inference',
    symptom:
      'A 4-bit quantized 8B model loads fine (~5.2 GB weights), then crashes with CUDA out of memory as soon as batch=4 prompts hit 8,192 tokens.',
    artifactTitle: 'vllm / llama.cpp startup trace',
    artifactCode: `GPU: NVIDIA GeForce RTX 4070 Laptop GPU (8188 MiB total)
Model weights (Q4_K_M / AWQ 4-bit): 5,240 MiB allocated
Requested: max_model_len=8192, max_num_seqs=4, kv_cache_dtype=fp16
torch.OutOfMemoryError: CUDA out of memory. Tried to allocate 2.45 GiB`,
    question: 'What consumes the remaining VRAM and pushes an 8 GB card over the edge?',
    options: [
      {
        id: 'a',
        label: 'AWQ permanently dequantizes 4-bit weights into full FP32 tensors in VRAM on the first forward pass.',
        explanation:
          'AWQ kernels dequantize weights on the fly inside GPU registers/shared memory without storing persistent FP32 weight copies.',
      },
      {
        id: 'b',
        label: 'BPE tokenizer vocabularies and regex merge tables allocate ~2.5 GiB of pinned CUDA buffers.',
        explanation:
          'Tokenization executes on host CPU in tens of megabytes of RAM and never occupies gigabytes of GPU VRAM.',
      },
      {
        id: 'c',
        label: 'FP16 KV-cache scaling with (batch * seq_len) plus activations exceeds the ~2.9 GB VRAM headroom.',
        explanation:
          'Four concurrent 8,192-token FP16 KV caches plus CUDA workspace activations surpass the remaining 2.9 GB VRAM left after 5.2 GB weights.',
      },
      {
        id: 'd',
        label: 'PyTorch duplicates Python GIL state across CUDA streams proportional to max_num_seqs.',
        explanation:
          'Python interpreter state and the GIL reside in host process memory rather than GPU device VRAM.',
      },
    ],
    correctOptionId: 'c',
    diagnosticKeywords: ['kv-cache', 'kv cache', 'context', 'concurrency', 'vram'],
    rootCause:
      'KV-cache memory scales linearly with context length and concurrent sequences, leaving insufficient headroom on an 8 GB GPU after 5.2 GB of static weights.',
    preventionRule:
      'Cap max_model_len (e.g., 2048-4096), limit max_num_seqs=1-2, enable FP8/Q8_0 KV-cache quantization, or budget ~20% VRAM margin for activations + desktop compositor.',
  },
  {
    id: 'genai-pgvector-hnsw-2000-mrl',
    track: 'genai',
    severity: 'critical',
    title: 'pgvector Fails HNSW Index Creation (>2000 dims) & Retrieval Quality Drops After MRL Slice',
    symptom:
      'Migration crashes on CREATE INDEX USING hnsw for 3072-dim embeddings; developer slices [:1024] to fix the index error, and cosine retrieval precision plummets.',
    artifactTitle: 'migrations/004_embeddings.sql + embed.py',
    artifactCode: `-- Fails: ERROR: column cannot have more than 2000 dimensions for hnsw index
CREATE INDEX idx_doc_emb ON docs USING hnsw (embedding vector_cosine_ops);

# Quick "fix" in Python:
emb = model.encode(text)          # 3072-dim Matryoshka vector
emb_1024 = emb[:1024]             # Forgot L2 re-normalization!`,
    question: 'Identify BOTH issues in this Matryoshka (MRL) + pgvector setup.',
    options: [
      {
        id: 'a',
        label: 'pgvector HNSW supports up to 16,384 dims on float32 vector columns, but requires IVFFlat lists=100.',
        explanation:
          'pgvector caps float32 vector HNSW indexes at 2,000 dimensions (and IVFFlat is a separate index type, not a prerequisite for HNSW).',
      },
      {
        id: 'b',
        label: 'Matryoshka models pack primary semantic variance in trailing dimensions, so slice [-1024:] instead.',
        explanation:
          'MRL training front-loads coarse semantic information into leading prefix dimensions [:k], never the trailing tail.',
      },
      {
        id: 'c',
        label: 'Cosine distance ignores magnitude completely, so unnormalized vectors never alter inner-product HNSW.',
        explanation:
          'Slicing changes relative norm scale across quantized HNSW graphs and breaks dot-product equivalence expected by unit-norm embeddings.',
      },
      {
        id: 'd',
        label: 'float32 HNSW caps at 2,000 dims (use halfvec <= 4,000), and MRL slices need L2 re-normalization.',
        explanation:
          'Truncating an MRL prefix leaves vector norms != 1.0 which skews similarity ranking; staying <= 2,000 dims (or using halfvec) fixes index creation.',
      },
    ],
    correctOptionId: 'd',
    diagnosticKeywords: ['2000', 'hnsw', 'halfvec', 'matryoshka', 'normalize'],
    rootCause:
      'Exceeding pgvector\'s 2,000-dim float32 HNSW cap and slicing Matryoshka prefixes without re-applying L2 unit normalization.',
    preventionRule:
      'Slice leading MRL prefix (only on MRL-trained models), immediately L2-normalize (`v / np.linalg.norm(v)`), and stay <= 2,000 dims for `vector` (or use `halfvec` up to 4,000 dims).',
  },
  {
    id: 'mlops-feast-pit-leakage',
    track: 'mlops',
    severity: 'critical',
    title: 'Feast Offline Training Dataset Leaks Future User Churn Signals',
    symptom:
      'Fraud/churn model achieves 0.99 AUC in offline validation, then collapses to near-random 0.54 AUC in live production scoring.',
    artifactTitle: 'build_training_set.py',
    artifactCode: `features_df = pd.read_parquet("user_daily_features.parquet")
labels_df = pd.read_parquet("labels.parquet")

# Buggy join used instead of Feast get_historical_features:
train_df = labels_df.merge(features_df, on="user_id", how="inner")
# Latest daily feature row (including post-incident account freeze!) joined to earlier labels`,
    question: 'Why did offline AUC hit 0.99 while production dropped to 0.54?',
    options: [
      {
        id: 'a',
        label: 'Parquet Snappy compression truncates float64 feature mantissas during offline batch training reads.',
        explanation:
          'Parquet compression is lossless and preserves exact IEEE-754 floating-point values across reads.',
      },
      {
        id: 'b',
        label: 'Joining solely on user_id leaked future post-event feature rows onto historical training labels.',
        explanation:
          'Without a point-in-time ASOF join (feature_ts <= event_ts), the model learns from post-incident state unavailable at live scoring time.',
      },
      {
        id: 'c',
        label: 'Inner joins distort class priors by dropping negative user_id rows during imbalanced training.',
        explanation:
          'Missing keys change sample counts, whereas this 0.99-to-0.54 collapse stems from joining future feature timestamps.',
      },
      {
        id: 'd',
        label: 'ROC-AUC becomes ill-conditioned on churn datasets unless calibrated with Platt scaling beforehand.',
        explanation:
          'ROC-AUC is rank-invariant to monotonic probability calibration; temporal target leakage caused the false 0.99 validation score.',
      },
    ],
    correctOptionId: 'b',
    diagnosticKeywords: ['leakage', 'point-in-time', 'asof', 'timestamp', 'future'],
    rootCause:
      'Training dataset construction skipped AS-OF point-in-time joins, leaking future feature snapshots into historical decision timestamps.',
    preventionRule:
      'Always use Feast `get_historical_features(entity_df=..., features=...)` (or SQL ASOF / `feature_ts <= event_ts` lateral join) and assert max `feature_ts <= event_ts` in CI.',
  },
  {
    id: 'mlops-manglish-macro-f1',
    track: 'mlops',
    severity: 'subtle',
    title: '94% Overall Accuracy Hides Near-Zero Recall on Rare Manglish Fraud Class',
    symptom:
      'Support ticket router ships after passing "Accuracy >= 92%" CI gate, yet Malaysian Manglish scam escalations (`fraud_scam_security`) get misrouted to billing.',
    artifactTitle: 'eval_report.txt',
    artifactCode: `Class                     Support   Precision  Recall   F1
general_inquiry           4,200     0.97       0.98     0.97
billing_refund            1,500     0.92       0.91     0.91
fraud_scam_security          45     0.60       0.13     0.22
-----------------------------------------------------------
Overall Accuracy: 0.942   Weighted F1: 0.938   Macro F1: 0.700`,
    question: 'Why did the CI gate approve a model that catches only 13% of fraud cases?',
    options: [
      {
        id: 'a',
        label: 'Overall Accuracy and Weighted F1 are dominated by 5,700 majority rows, hiding the 45-row failure.',
        explanation:
          'Severe class imbalance (5,700 vs 45) lets aggregate accuracy stay at 0.942 even while recall on the safety-critical minority class collapses to 0.13.',
      },
      {
        id: 'b',
        label: 'Macro F1 mathematically penalizes multiclass problems whenever class counts exceed two categories.',
        explanation:
          'Macro F1 simply averages each class F1 unweighted; it dropped to 0.700 specifically because it exposed the 0.22 minority class F1.',
      },
      {
        id: 'c',
        label: 'UTF-8 subword tokenizers strip Malay-English code-switched strings into unknown [UNK] tokens.',
        explanation:
          'Byte-level BPE/UTF-8 tokenizers encode arbitrary code-switched text without dropping tokens, though imbalanced training data starves rare intents.',
      },
      {
        id: 'd',
        label: 'Having only 45 positive support rows mathematically caps maximum possible Recall near 0.22.',
        explanation:
          'Recall is TP / (TP + FN) and can reach 1.0 for any non-zero support count regardless of how rare the class is.',
      },
    ],
    correctOptionId: 'a',
    diagnosticKeywords: ['imbalance', 'macro', 'recall', 'minority', 'accuracy'],
    rootCause:
      'Evaluating imbalanced safety/routing models solely via aggregate accuracy or weighted F1 hides silent collapse on high-severity rare intents and code-switched Manglish phrasing.',
    preventionRule:
      'Gate releases on per-slice Recall/F1 (especially safety-critical classes like `fraud_scam_security`) + Macro F1, and include stratified Manglish adversarial eval slices.',
  },
  {
    id: 'rust-use-after-move-loop',
    track: 'rust',
    severity: 'important',
    title: 'Rust E0382: Use of Moved Value Across Loop Iterations',
    symptom:
      'Trying to enrich and ship each batch with a shared `sink_prefix: String` fails to compile on the second iteration of a loop or closure capture.',
    artifactTitle: 'dispatcher.rs',
    artifactCode: `fn dispatch_all(batches: Vec<Vec<u8>>, sink_prefix: String) {
    for (idx, body) in batches.into_iter().enumerate() {
        spawn_worker(move || {
            let path = format!("{}/part-{}.bin", sink_prefix, idx);
            upload(path, body);
        });
    }
}
// error[E0382]: use of moved value: \`sink_prefix\``,
    question: 'Why does rustc reject moving `sink_prefix` inside the `for` loop?',
    options: [
      {
        id: 'a',
        label: 'String implements Send for ownership transfer but is !Sync for cross-thread closure borrows.',
        explanation:
          'String implements both Send and Sync; the compiler error is due to moving the same owned String value repeatedly across loop iterations.',
      },
      {
        id: 'b',
        label: 'enumerate() moves Copy index values out of the iterator on iteration 0, invalidating outer bindings.',
        explanation:
          'idx is usize (Copy) and body is a distinct Vec<u8> per iteration; only sink_prefix is shared across iterations.',
      },
      {
        id: 'c',
        label: 'The move closure takes ownership of sink_prefix on iteration 0, leaving later iterations moved.',
        explanation:
          'Because a move closure consumes captured owned bindings on the first pass, you must clone sink_prefix (or Arc<str>) outside before moving the clone.',
      },
      {
        id: 'd',
        label: 'format! macro consumes and drops non-Copy String arguments immediately after interpolation.',
        explanation:
          'format! only takes shared references (&Display) to its arguments; the `move ||` closure itself caused the ownership move.',
      },
    ],
    correctOptionId: 'c',
    diagnosticKeywords: ['move', 'closure', 'ownership', 'loop', 'clone'],
    rootCause:
      'Moving a single owned String into a closure constructed inside a loop attempts to move the same heap owner multiple times.',
    preventionRule:
      'Wrap shared read-only config in `Arc<str>` (or clone `let prefix = sink_prefix.clone();` right before each `move ||`) so each spawned task owns its own cheap handle.',
  },
  {
    id: 'rust-mutexguard-across-await',
    track: 'rust',
    severity: 'critical',
    title: 'Holding std::sync::MutexGuard Across `.await` Causes !Send Error / Deadlock',
    symptom:
      'Tokio refuses to spawn an async task ("future cannot be sent between threads safely")--or on single-threaded runtime, all tasks deadlock when hitting the guarded section.',
    artifactTitle: 'cache_service.rs',
    artifactCode: `async fn refresh(state: Arc<std::sync::Mutex<State>>, key: &str) {
    let mut guard = state.lock().unwrap();
    let fresh = fetch_from_redis(key).await; // <-- .await while holding MutexGuard!
    guard.insert(key.to_string(), fresh);
}`,
    question: 'Why is holding `std::sync::MutexGuard` across `.await` dangerous in async Rust?',
    options: [
      {
        id: 'a',
        label: 'Tokio automatically drops std::sync::MutexGuard at .await suspension points, risking data races.',
        explanation:
          'Drop runs only when a variable exits lexical scope, not at .await suspension points; keeping the guard alive across .await is the root bug.',
      },
      {
        id: 'b',
        label: 'Arc<std::sync::Mutex<T>> can never be locked inside async functions even in short local scopes.',
        explanation:
          'Short synchronous locks wrapped inside a `{ ... }` block that drops the guard BEFORE `.await` are idiomatic and completely valid.',
      },
      {
        id: 'c',
        label: 'fetch_from_redis borrows &str across an async yield point, making the future non-static.',
        explanation:
          'While lifetime bounds matter for tokio::spawn, the !Send error and thread deadlock come from keeping MutexGuard live across .await.',
      },
      {
        id: 'd',
        label: 'MutexGuard is !Send across threads and blocks OS worker threads, risking executor deadlock.',
        explanation:
          'A yielded task holds the OS mutex while another task scheduled on that same OS thread blocks waiting on .lock(), deadlocking the worker.',
      },
    ],
    correctOptionId: 'd',
    diagnosticKeywords: ['mutexguard', 'await', 'send', 'deadlock', 'lock'],
    rootCause:
      'A `std::sync::MutexGuard` remains live inside the generated async state machine across `.await`, violating `Send` and starving/deadlocking OS worker threads.',
    preventionRule:
      'Scope synchronous locks tightly inside `{ let ... = state.lock().unwrap(); }` BEFORE `.await`, or use `tokio::sync::Mutex` only when a lock genuinely must span an `.await`.',
  },
  {
    id: 'go-unbuffered-deadlock',
    track: 'go',
    severity: 'critical',
    title: 'Go Runtime Panic: All Goroutines Are Asleep - Deadlock!',
    symptom:
      'CLI helper creates an unbuffered channel, sends a single startup job on the main goroutine, then starts the worker below--crashing immediately at line 3.',
    artifactTitle: 'main.go',
    artifactCode: `func main() {
    jobs := make(chan string) // unbuffered!
    jobs <- "ingest-partition-0" // blocks waiting for a receiver!
    go worker(jobs)
    time.Sleep(time.Second)
}`,
    question: 'Why does `jobs <- "ingest-partition-0"` deadlock before `go worker(jobs)` ever runs?',
    options: [
      {
        id: 'a',
        label: 'Heap-allocated string headers cannot traverse unbuffered Go channels without explicit struct wrapping.',
        explanation:
          'Any Go value type, including string, sends cleanly over unbuffered channels when a concurrent receiver is running.',
      },
      {
        id: 'b',
        label: 'Unbuffered channel sends block until a concurrent receiver reads, before go worker(jobs) launches.',
        explanation:
          'Unbuffered channels require synchronous handoff; with main blocked on line 3 and no other goroutine alive yet, the runtime panics with deadlock.',
      },
      {
        id: 'c',
        label: 'time.Sleep(time.Second) freezes the Go scheduler before main spawns the background worker goroutine.',
        explanation:
          'Execution never reaches time.Sleep; main blocks permanently on the unbuffered channel send on the line above go worker(jobs).',
      },
      {
        id: 'd',
        label: 'Channels created inside main() are thread-local unless passed as pointers into worker goroutines.',
        explanation:
          'Go channels are reference types and safely shared across goroutines by value; launching the worker before sending fixes the deadlock.',
      },
    ],
    correctOptionId: 'b',
    diagnosticKeywords: ['unbuffered', 'channel', 'deadlock', 'receiver', 'goroutine'],
    rootCause:
      'Sending onto an unbuffered channel synchronously blocks the sole active goroutine before the receiver goroutine has been spawned.',
    preventionRule:
      'Start consumer goroutines (or wrap producer sends in `go func() { ...; close(jobs) }()`) BEFORE blocking on unbuffered sends.',
  },
  {
    id: 'go-missing-ctx-done-leak',
    track: 'go',
    severity: 'important',
    title: 'Goroutine Memory Leak Under Cancelled HTTP / gRPC Contexts',
    symptom:
      'Service RSS climbs steadily after client timeouts; `runtime.NumGoroutine()` shows 14,000 idle worker goroutines stuck forever.',
    artifactTitle: 'fanout.go',
    artifactCode: `func fetchFirst(ctx context.Context, urls []string) string {
    ch := make(chan string) // unbuffered!
    for _, u := range urls {
        go func(target string) {
            ch <- slowRequest(target) // nobody reads after first winner or ctx cancel!
        }(u)
    }
    select {
    case res := <-ch:
        return res
    case <-ctx.Done():
        return ""
    }
}`,
    question: 'Why do goroutines leak whenever `ctx.Done()` fires or multiple backends respond?',
    options: [
      {
        id: 'a',
        label: 'Losing goroutines block forever on unbuffered ch <- with no select <-ctx.Done() escape branch.',
        explanation:
          'Once fetchFirst returns after the first response or timeout, nothing drains ch again, leaving all remaining senders parked in memory forever.',
      },
      {
        id: 'b',
        label: 'Go garbage collection reclaims blocked goroutines only after a 30-second scheduler sweep interval.',
        explanation:
          'The Go runtime never garbage-collects a goroutine blocked on a channel send; its stack remains live until the send completes or exits.',
      },
      {
        id: 'c',
        label: 'Passing loop variable u as parameter target retains the entire urls slice in heap memory forever.',
        explanation:
          'Passing u as a value parameter prevents loop-capture bugs and lets the urls slice be reclaimed once the function exits.',
      },
      {
        id: 'd',
        label: 'The select statement disables ctx.Done() wakeup until at least one value arrives on unbuffered ch.',
        explanation:
          'select monitors all cases simultaneously and wakes immediately on whichever of ch or ctx.Done() becomes ready first.',
      },
    ],
    correctOptionId: 'a',
    diagnosticKeywords: ['goroutine', 'leak', 'unbuffered', 'context', 'select'],
    rootCause:
      'Workers attempt an unguarded send into an unbuffered channel after the caller stopped reading due to early return or context cancellation.',
    preventionRule:
      'Buffer `ch` to `len(urls)` AND/OR guard sends with `select { case ch <- res: case <-ctx.Done(): }`.',
  },
  {
    id: 'scala-spark-not-serializable',
    track: 'scala',
    severity: 'important',
    title: 'Spark Task NotSerializableException When Closure Captures Outer Service',
    symptom:
      'Spark driver fails before running Stage 1 with `org.apache.spark.SparkException: Task not serializable`, pointing to `JdbcAuditService`.',
    artifactTitle: 'EnrichJob.scala',
    artifactCode: `class EnrichJob(auditClient: JdbcAuditService, threshold: Int) {
  def run(events: Dataset[Event]): Dataset[Event] = {
    events.filter(ev => ev.score >= threshold) // Captures \`this\`!
  }
}
// Caused by: java.io.NotSerializableException: JdbcAuditService`,
    question: 'Why does referencing `threshold: Int` force Spark to serialize `JdbcAuditService`?',
    options: [
      {
        id: 'a',
        label: 'Scala Int primitives require Kryo registration when referenced inside Dataset filter lambdas.',
        explanation:
          'Primitive Int values are trivially Java-serializable without Kryo; the non-serializable JdbcAuditService sibling field caused the failure.',
      },
      {
        id: 'b',
        label: 'Dataset.filter executes on the driver node unless EnrichJob extends java.io.Serializable.',
        explanation:
          'Dataset.filter transforms execute across distributed worker executors, which is why Spark attempts to serialize the task closure.',
      },
      {
        id: 'c',
        label: 'Reading class field this.threshold inside the lambda captures the whole EnrichJob instance.',
        explanation:
          'JVM closures capture the enclosing outer `this` reference whenever any member field is referenced, dragging non-serializable auditClient along.',
      },
      {
        id: 'd',
        label: 'Scala case-class Encoders automatically inspect and serialize every constructor parameter on run().',
        explanation:
          'Spark Encoders apply only to the Dataset row type Event, whereas Java closure serialization packages the lambda and its captured `this`.',
      },
    ],
    correctOptionId: 'c',
    diagnosticKeywords: ['closure', 'this', 'serializable', 'capture', 'field'],
    rootCause:
      'Distributed Spark closure referenced an instance field (`threshold`), implicitly pulling the whole non-serializable parent object `this` into the serialized task graph.',
    preventionRule:
      'Bind primitive/serializable values to local `val limit = threshold` before the transformation, or move pure functions into a `object` companion / SQL expression.',
  },
  {
    id: 'vm-systemd-memoryhigh-oomscore',
    track: 'vm',
    severity: 'critical',
    title: 'systemd MemoryHigh=200M Silently Strangles OpenD Daemon While Kernel Kills Critical DB First',
    symptom:
      'VM feels sluggish for minutes (100% kswapd/PSI memory stalls) instead of fast-failing; when memory finally runs out, the kernel OOM-kills PostgreSQL instead of the runaway worker.',
    artifactTitle: '/etc/systemd/system/opend-worker.service',
    artifactCode: `[Service]
ExecStart=/usr/local/bin/opend-worker
MemoryHigh=200M
# Missing MemoryMax= and wrong OOMScoreAdjust ordering:
OOMScoreAdjust=-500   # Lower than postgres (-200)!`,
    question: 'Why did the VM thrash severely AND kill PostgreSQL before the worker?',
    options: [
      {
        id: 'a',
        label: 'MemoryHigh=200M triggers SIGKILL immediately while negative OOMScoreAdjust prioritizes victim processes.',
        explanation:
          'MemoryMax= enforces a hard OOM kill limit rather than MemoryHigh=, and negative OOMScoreAdjust scores shield processes from the OOM killer.',
      },
      {
        id: 'b',
        label: 'MemoryHigh throttles without hard-capping, while OOMScoreAdjust=-500 shields worker over Postgres.',
        explanation:
          'MemoryHigh triggers aggressive reclaim stalls without capping RSS, and lower OOMScoreAdjust (-500 vs -200) makes the kernel kill Postgres first.',
      },
      {
        id: 'c',
        label: 'systemd disables cgroup v2 memory accounting unless MemoryAccounting=yes and MemoryMin= are both set.',
        explanation:
          'systemd enables MemoryAccounting implicitly whenever MemoryHigh or MemoryMax is configured in modern cgroup v2 unit files.',
      },
      {
        id: 'd',
        label: 'Higher positive OOMScoreAdjust protects database daemons by raising their kernel page-cache priority.',
        explanation:
          'Higher positive OOMScoreAdjust values (+500..+1000) instruct the Linux OOM killer to terminate those expendable processes first.',
      },
    ],
    correctOptionId: 'b',
    diagnosticKeywords: ['memoryhigh', 'memorymax', 'oomscoreadjust', 'cgroup', 'throttle'],
    rootCause:
      'Setting an overly tight `MemoryHigh` without `MemoryMax` triggers continuous reclaim throttling, and assigning a negative `OOMScoreAdjust` (-500) shields the worker relative to Postgres (-200).',
    preventionRule:
      'Size `MemoryHigh` below `MemoryMax` with realistic headroom, give workers positive `OOMScoreAdjust=+300..+500`, and keep databases protected (`OOMScoreAdjust=-500` or `-900`).',
  },
  ...ACT_01_EXTRAS.drills,
  ...ACT_23_EXTRAS.drills,
  ...ACT_45_EXTRAS.drills,
  ...ACT_67_EXTRAS.drills,
];
