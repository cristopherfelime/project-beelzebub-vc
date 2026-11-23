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
        label: 'Kafka returns KAFKA_ADVERTISED_LISTENERS ("kafka:9092") inside metadata; host OS cannot resolve container hostname "kafka".',
        explanation:
          'Correct! Bootstrap hits 9092, receives broker metadata pointing to "kafka:9092", and subsequent partition leader connections fail on the host unless separate INTERNAL/EXTERNAL listeners are configured.',
      },
      {
        id: 'b',
        label: 'Kafka 3.8 requires TLS whenever ports are mapped to the host.',
        explanation: 'Incorrect: PLAINTEXT works fine over mapped ports when advertised properly.',
      },
      {
        id: 'c',
        label: 'Controller listener port 9093 must also be published to the host.',
        explanation: 'Incorrect: clients talk to broker client listeners, not the internal KRaft controller.',
      },
      {
        id: 'd',
        label: 'Topic auto-creation is disabled by default for localhost.',
        explanation: 'Incorrect: this is a metadata routing failure, not a topic creation error.',
      },
    ],
    correctOptionId: 'a',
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
        label: 'PostgreSQL lacks native UUID indexing.',
        explanation: 'Incorrect: Postgres natively stores and indexes 128-bit UUID columns.',
      },
      {
        id: 'b',
        label: 'psycopg3 / asyncpg returns native Python uuid.UUID objects for PG UUID columns, whereas SQLite/in-memory mocks returned plain str.',
        explanation:
          'Correct! Mock fidelity drifted from the real Postgres driver type mapping, masking str(uuid) equality and JSON serialization bugs.',
      },
      {
        id: 'c',
        label: 'fetchone()[0] returns bytes instead of string on Postgres.',
        explanation: 'Incorrect: drivers decode UUID columns to uuid.UUID objects, not raw bytes.',
      },
      {
        id: 'd',
        label: 'JSON requires uppercase hex UUIDs.',
        explanation: 'Incorrect: standard json.dumps does not serialize uuid.UUID instances at all.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'json.loads should use utf-16 decoding.',
        explanation: 'Incorrect: encoding changes will not fix malformed payloads or schema mismatches.',
      },
      {
        id: 'b',
        label: 'Deserialization/validation errors are fatal instead of routed to a Dead-Letter Queue (DLQ), stalling partition consumption forever.',
        explanation:
          'Correct! Uncaught per-record parse errors cause infinite rewind/redelivery of the exact same poison pill, blocking every healthy event behind it.',
      },
      {
        id: 'c',
        label: 'enable.auto.commit=True should be turned on to skip errors.',
        explanation: 'Incorrect: auto-commit silently loses healthy in-flight records during crashes.',
      },
      {
        id: 'd',
        label: 'Kafka partitions must be reduced to 1.',
        explanation: 'Incorrect: 1 partition makes head-of-line blocking worse across the whole topic.',
      },
    ],
    correctOptionId: 'b',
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
      'A backfill script fixes an upstream rounding bug and replays yesterday’s Kafka events, but Postgres tables keep stale numbers while reporting 0 SQL errors.',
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
        label: 'uuid5 produces random UUIDs on every Python run.',
        explanation: 'Incorrect: uuid5 is deterministic for identical inputs—which is why conflicts hit!',
      },
      {
        id: 'b',
        label: 'Deterministic event_id collides with existing rows and ON CONFLICT DO NOTHING silently drops corrected payload updates.',
        explanation:
          'Correct! Deterministic IDs make replays collide cleanly, so DO NOTHING preserves stale values instead of updating or versioning them.',
      },
      {
        id: 'c',
        label: 'PostgreSQL commits INSERT statements asynchronously after DO NOTHING.',
        explanation: 'Incorrect: DO NOTHING synchronously ignores conflicting tuples.',
      },
      {
        id: 'd',
        label: 'uuid5 cannot be indexed as a PRIMARY KEY.',
        explanation: 'Incorrect: uuid5 returns a standard valid UUID.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'os.environ ignores uppercase variable names inside Linux containers.',
        explanation: 'Incorrect: POSIX env vars are conventionally uppercase.',
      },
      {
        id: 'b',
        label: 'load_dotenv(override=True) overwrote container-injected process env vars with values from the bundled .env file.',
        explanation:
          'Correct! override=True makes .env win over real runtime environment variables (the exact reverse of standard 12-factor precedence).',
      },
      {
        id: 'c',
        label: 'Docker Compose strips postgresql:// URL schemes.',
        explanation: 'Incorrect: Docker Compose passes strings verbatim.',
      },
      {
        id: 'd',
        label: 'load_dotenv defaults to reading /etc/passwd.',
        explanation: 'Incorrect: it searches for .env in the working tree.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'groupByKey() shuffles every unaggregated record across the network and buffers the entire CompactBuffer for one key in executor RAM.',
        explanation:
          'Correct! Unlike reduceByKey(), groupByKey() performs zero map-side combining, forcing one partition/task to hold every value for a skewed key in memory.',
      },
      {
        id: 'b',
        label: 'mapValues(_.sum) triggers a second full cluster shuffle.',
        explanation: 'Incorrect: mapValues preserves partitioning and is a narrow transformation.',
      },
      {
        id: 'c',
        label: 'Scala Long overflows at 2 billion during .sum.',
        explanation: 'Incorrect: Long max is ~9e18 and numeric overflow does not throw Java heap OOM.',
      },
      {
        id: 'd',
        label: 'Spark RDDs cannot run on >100 partitions.',
        explanation: 'Incorrect: Spark routinely runs thousands of partitions.',
      },
    ],
    correctOptionId: 'a',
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
        label: 'S3KeySensor deletes pool quotas after 60 seconds.',
        explanation: 'Incorrect: it checks object existence repeatedly.',
      },
      {
        id: 'b',
        label: 'mode="poke" holds a dedicated worker slot continuously while sleeping between polls, starving all other runnable tasks.',
        explanation:
          'Correct! Under mode="poke", a sensor occupies a worker process for hours doing almost nothing, creating pool starvation/deadlocks.',
      },
      {
        id: 'c',
        label: 'timeout=21600 turns off the Airflow Scheduler heartbeat.',
        explanation: 'Incorrect: task timeout only governs that task instance.',
      },
      {
        id: 'd',
        label: 'Jinja macro {{ ds }} prevents parallel execution.',
        explanation: 'Incorrect: {{ ds }} is standard logical date templating.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'Dropping the primary key scattered events for the same row across multiple partitions, breaking per-key ordering across parallel consumers.',
        explanation:
          'Correct! Kafka guarantees ordering ONLY within a single partition. Without PK hashing, lagging consumers overwrite newer state.',
      },
      {
        id: 'b',
        label: 'Postgres WAL emits UPDATE events before INSERT events.',
        explanation: 'Incorrect: Postgres WAL writes changes strictly in commit LSN order.',
      },
      {
        id: 'c',
        label: 'Debezium drops timestamps when keys are null.',
        explanation: 'Incorrect: source.lsn and ts_ms remain in the envelope value.',
      },
      {
        id: 'd',
        label: 'Kafka Connect always compresses older events first.',
        explanation: 'Incorrect: compression happens per batch inside a partition.',
      },
    ],
    correctOptionId: 'a',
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
        label: 'Python GIL bytecode duplication across CUDA cores.',
        explanation: 'Incorrect: Python bytecode lives in host RAM, not GPU VRAM.',
      },
      {
        id: 'b',
        label: 'FP16 KV-cache tensors scaling linearly with (batch * seq_len * layers) plus activation buffers exceed the ~2.9 GB headroom.',
        explanation:
          'Correct! Even after 4-bit weight quantization, large context windows x concurrency inflate the KV-cache plus CUDA workspace beyond 8 GB.',
      },
      {
        id: 'c',
        label: 'Tokenizer vocabulary lookup tables require 3 GB VRAM.',
        explanation: 'Incorrect: tokenizer vocab runs on CPU in a few MB.',
      },
      {
        id: 'd',
        label: 'AWQ decompresses all weights back to FP32 permanently at inference.',
        explanation: 'Incorrect: AWQ dequantizes kernels dynamically in SRAM/registers, not full FP32 VRAM copies.',
      },
    ],
    correctOptionId: 'b',
    rootCause:
      'KV-cache memory scales linearly with context length and concurrent sequences, leaving insufficient headroom on an 8 GB GPU after 5.2 GB of static weights.',
    preventionRule:
      'Cap max_model_len (e.g., 2048–4096), limit max_num_seqs=1–2, enable FP8/Q8_0 KV-cache quantization, or budget ~20% VRAM margin for activations + desktop compositor.',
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
        label: 'pgvector HNSW on float32 vector(N) caps at 2,000 dims (halfvec supports up to 4,000), and MRL truncation requires L2 re-normalization before indexing/cosine search.',
        explanation:
          'Correct! Truncating a unit vector breaks its L2 norm (!= 1.0), distorting distance calculations and ranking; pgvector HNSW limits float32 vector to 2,000 dims unless using halfvec.',
      },
      {
        id: 'b',
        label: 'pgvector supports HNSW up to 16,384 dimensions on float32 vector columns.',
        explanation: 'Incorrect: pgvector float32 vector HNSW max is 2,000 dimensions.',
      },
      {
        id: 'c',
        label: 'Matryoshka vectors must take the LAST 1024 dimensions, not the first.',
        explanation: 'Incorrect: MRL concentrates coarse-to-fine information in the leading prefix dims.',
      },
      {
        id: 'd',
        label: 'Cosine distance in pgvector ignores vector magnitude completely so normalization never matters for inner product or quantized indexes.',
        explanation: 'Incorrect: unnormalized prefixes break dot-product equivalence and model-expected unit norm assumptions.',
      },
    ],
    correctOptionId: 'a',
    rootCause:
      'Exceeding pgvector’s 2,000-dim float32 HNSW cap and slicing Matryoshka prefixes without re-applying L2 unit normalization.',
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
        label: 'Parquet compression alters floating point feature precision.',
        explanation: 'Incorrect: Parquet preserves IEEE-754 precision.',
      },
      {
        id: 'b',
        label: 'Plain merge on user_id caused temporal feature leakage (joining future post-event feature rows onto past entity_df timestamps).',
        explanation:
          'Correct! Without an AS-OF point-in-time join (`feature_ts <= event_timestamp`), the model peeks into post-incident state unavailable at inference time.',
      },
      {
        id: 'c',
        label: 'Inner joins drop imbalanced positive samples.',
        explanation: 'Incorrect: inner join drops missing keys, not temporal causality.',
      },
      {
        id: 'd',
        label: 'AUC cannot evaluate binary classification.',
        explanation: 'Incorrect: ROC-AUC is specifically designed for binary classification.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'Accuracy and Weighted F1 are dominated by the 5,700 majority rows, masking the 45-row minority failure.',
        explanation:
          'Correct! Class imbalance (4,200 vs 45) makes aggregate accuracy look stellar even when critical rare classes fail catastrophically.',
      },
      {
        id: 'b',
        label: 'Macro F1 penalizes models with >3 classes mathematically.',
        explanation: 'Incorrect: Macro F1 simply averages per-class F1 equally—which is why it dropped to 0.700!',
      },
      {
        id: 'c',
        label: 'Manglish tokens cannot be tokenized by UTF-8 tokenizers.',
        explanation: 'Incorrect: UTF-8 subword tokenizers handle English/Malay/Chinese code-switching, though domain fine-tuning/calibration is required.',
      },
      {
        id: 'd',
        label: 'Support count 45 makes Recall mathematically capped at 0.22.',
        explanation: 'Incorrect: Recall can reach 1.0 regardless of class size.',
      },
    ],
    correctOptionId: 'a',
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
        label: 'String does not implement Sync.',
        explanation: 'Incorrect: String implements both Send and Sync.',
      },
      {
        id: 'b',
        label: 'The `move` closure consumes `sink_prefix` by value on iteration 0, leaving it uninitialized for iteration 1+.',
        explanation:
          'Correct! A `move` closure captures owned values by move unless you clone (`Arc<str>` or `sink_prefix.clone()`) outside the closure before moving the clone.',
      },
      {
        id: 'c',
        label: 'enumerate() moves tuples out of Copy primitives.',
        explanation: 'Incorrect: idx is usize (Copy); body is distinct per iteration.',
      },
      {
        id: 'd',
        label: 'format! frees its arguments after formatting.',
        explanation: 'Incorrect: format! only borrows its arguments.',
      },
    ],
    correctOptionId: 'b',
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
      'Tokio refuses to spawn an async task ("future cannot be sent between threads safely")—or on single-threaded runtime, all tasks deadlock when hitting the guarded section.',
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
        label: 'MutexGuard is !Send (cannot resume on another worker thread) AND blocks the OS executor thread / risks self-deadlock while awaiting IO.',
        explanation:
          'Correct! If a task yields while holding an OS MutexGuard, another task scheduled on the same worker thread blocking on .lock() deadlocks the executor.',
      },
      {
        id: 'b',
        label: 'Tokio automatically unlocks std::sync::Mutex at every .await.',
        explanation: 'Incorrect: Drop only runs when the guard leaves lexical scope, NOT across await suspension.',
      },
      {
        id: 'c',
        label: 'Arc<Mutex<T>> can never be mutated inside async functions.',
        explanation: 'Incorrect: scoped locking before/after .await works completely fine.',
      },
      {
        id: 'd',
        label: 'fetch_from_redis returns a raw pointer.',
        explanation: 'Incorrect: the guard itself is the culprit.',
      },
    ],
    correctOptionId: 'a',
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
      'CLI helper creates an unbuffered channel, sends a single startup job on the main goroutine, then starts the worker below—crashing immediately at line 3.',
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
        label: 'Strings cannot be sent over unbuffered channels in Go.',
        explanation: 'Incorrect: any type can travel through unbuffered channels.',
      },
      {
        id: 'b',
        label: 'An unbuffered channel send blocks until a concurrent receiver is actively reading from it, so `go worker(jobs)` on the next line never executes.',
        explanation:
          'Correct! Unbuffered channels perform synchronous handoffs; with no other goroutine alive yet, the Go scheduler detects every goroutine is asleep and panics.',
      },
      {
        id: 'c',
        label: 'time.Sleep must precede channel creation.',
        explanation: 'Incorrect: sleep duration does not wake a blocked unbuffered send.',
      },
      {
        id: 'd',
        label: 'worker must call make(chan string) internally.',
        explanation: 'Incorrect: passing the channel into worker is idiomatic; ordering is the bug.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'Slower goroutines block forever on `ch <-` with no `select { case <-ctx.Done(): }` escape and unbuffered capacity 0.',
        explanation:
          'Correct! Once `fetchFirst` returns after receiving 1 value or timing out, nobody reads `ch` again—leaving remaining senders parked in memory forever.',
      },
      {
        id: 'b',
        label: 'Go garbage-collects blocked goroutines after 30 seconds.',
        explanation: 'Incorrect: the Go runtime NEVER GCs a blocked goroutine whose channel might still be reachable or active.',
      },
      {
        id: 'c',
        label: 'Loop variable capture `u` leaks memory automatically.',
        explanation: 'Incorrect: `u` was passed as parameter `target` (and Go 1.22+ gives per-iteration loop vars anyway).',
      },
      {
        id: 'd',
        label: 'select blocks forever when ctx is valid.',
        explanation: 'Incorrect: select wakes as soon as ch or ctx.Done fires.',
      },
    ],
    correctOptionId: 'a',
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
        label: 'Scala Int is not Serializable on the JVM.',
        explanation: 'Incorrect: Int/Integer is trivially serializable.',
      },
      {
        id: 'b',
        label: 'Referencing a class field `this.threshold` inside the lambda captures the entire enclosing `EnrichJob` instance (including `auditClient`).',
        explanation:
          'Correct! JVM closures capture the outer `this` reference whenever any member field or method of the class is referenced inside the distributed lambda.',
      },
      {
        id: 'c',
        label: 'Spark filter() requires classes to extend KryoSerializable.',
        explanation: 'Incorrect: Java Serialization works without Kryo if no unserializable object is captured.',
      },
      {
        id: 'd',
        label: 'Dataset.filter runs exclusively on the driver.',
        explanation: 'Incorrect: Dataset transformations serialize closures out to distributed executors.',
      },
    ],
    correctOptionId: 'b',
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
        label: 'MemoryHigh=200M throttles and reclaims aggressively without hard-capping, while OOMScoreAdjust=-500 makes the worker MORE protected than Postgres (-200).',
        explanation:
          'Correct! Lower OOMScoreAdjust (-1000..+1000) protects a process from the kernel OOM killer. Setting -500 on a worker and lacking MemoryMax causes severe cgroup throttling and protects the worker over the database.',
      },
      {
        id: 'b',
        label: 'MemoryHigh=200M immediately SIGKILLs at 200 MB.',
        explanation: 'Incorrect: MemoryMax enforces a hard cgroup OOM kill limit; MemoryHigh only throttles allocation.',
      },
      {
        id: 'c',
        label: 'Higher positive OOMScoreAdjust makes a process immune to OOM.',
        explanation: 'Incorrect: higher positive scores (+500..+1000) make a process the FIRST target to be killed.',
      },
      {
        id: 'd',
        label: 'systemd units ignore cgroup v2 memory controls.',
        explanation: 'Incorrect: systemd natively enforces MemoryHigh and MemoryMax on cgroup v2.',
      },
    ],
    correctOptionId: 'a',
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
