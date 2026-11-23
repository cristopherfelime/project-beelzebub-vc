export type SparkOpType =
  | 'filter'
  | 'map'
  | 'flatMap'
  | 'groupByKey'
  | 'reduceByKey'
  | 'repartition'
  | 'coalesce'
  | 'broadcastJoin'
  | 'sortMergeJoin';

export interface SparkPipelineStep {
  id: string;
  op: SparkOpType;
  label?: string;
}

export interface SparkPlanConfig {
  inputRows: number;
  avgRowBytes: number;
  partitions: number;
  skewFactor: number;
  steps: SparkPipelineStep[];
}

export interface SparkStageSummary {
  stageNumber: number;
  ops: SparkOpType[];
  dependency: 'narrow' | 'wide';
  inputRows: number;
  outputRows: number;
  shuffleBytes: number;
  partitionsAfter: number;
  stragglerMultiplier: number;
  notes: string[];
}

export interface SparkPlanResult {
  stages: SparkStageSummary[];
  totalStages: number;
  totalShuffleBytes: number;
  totalShuffleMB: number;
  estimatedMaxTaskMB: number;
  skewStragglerMultiplier: number;
  warnings: string[];
  optimizations: string[];
}

export const WIDE_SPARK_OPS: ReadonlySet<SparkOpType> = new Set<SparkOpType>([
  'groupByKey',
  'reduceByKey',
  'repartition',
  'sortMergeJoin',
]);

export function planSparkDag(config: SparkPlanConfig): SparkPlanResult {
  const safeInputRows = Math.max(1, Math.floor(config.inputRows));
  const safeAvgBytes = Math.max(1, Math.floor(config.avgRowBytes));
  const safePartitions = Math.max(1, Math.floor(config.partitions));
  const safeSkew = Math.max(1, config.skewFactor);

  if (config.steps.length === 0) {
    return {
      stages: [
        {
          stageNumber: 1,
          ops: [],
          dependency: 'narrow',
          inputRows: safeInputRows,
          outputRows: safeInputRows,
          shuffleBytes: 0,
          partitionsAfter: safePartitions,
          stragglerMultiplier: 1,
          notes: ['No transformations configured yet; source scan only.'],
        },
      ],
      totalStages: 1,
      totalShuffleBytes: 0,
      totalShuffleMB: 0,
      estimatedMaxTaskMB: Number(
        ((safeInputRows * safeAvgBytes) / safePartitions / (1024 * 1024)).toFixed(2),
      ),
      skewStragglerMultiplier: 1,
      warnings: [],
      optimizations: ['Add filter/map ops before wide shuffles to reduce downstream network I/O.'],
    };
  }

  const stages: SparkStageSummary[] = [];
  const warnings: string[] = [];
  const optimizations: string[] = [];

  let currentRows = safeInputRows;
  let currentPartitions = safePartitions;
  let narrowStartRows = currentRows;
  let narrowOps: SparkOpType[] = [];
  let narrowNotes: string[] = [];
  let sawFilterBeforeWide = false;

  const flushNarrowStage = () => {
    if (narrowOps.length === 0) {
      return;
    }
    stages.push({
      stageNumber: stages.length + 1,
      ops: [...narrowOps],
      dependency: 'narrow',
      inputRows: Math.round(narrowStartRows),
      outputRows: Math.round(currentRows),
      shuffleBytes: 0,
      partitionsAfter: currentPartitions,
      stragglerMultiplier: 1,
      notes: [...narrowNotes],
    });
    narrowOps = [];
    narrowNotes = [];
  };

  for (const step of config.steps) {
    const op = step.op;

    if (!WIDE_SPARK_OPS.has(op)) {
      if (narrowOps.length === 0) {
        narrowStartRows = currentRows;
      }
      narrowOps.push(op);

      switch (op) {
        case 'filter':
          currentRows = Math.max(1, Math.round(currentRows * 0.6));
          sawFilterBeforeWide = true;
          narrowNotes.push('filter: narrow predicate pushdown cuts rows by 40% without shuffle.');
          break;
        case 'map':
          narrowNotes.push('map: 1-to-1 narrow partition transform.');
          break;
        case 'flatMap':
          currentRows = Math.round(currentRows * 1.5);
          narrowNotes.push('flatMap: narrow expansion (~1.5x rows within same partition).');
          break;
        case 'coalesce':
          currentPartitions = Math.max(1, Math.ceil(currentPartitions / 2));
          narrowNotes.push(
            `coalesce: narrows partitions to ${currentPartitions} locally without full shuffle.`,
          );
          optimizations.push('coalesce() avoids a full shuffle when shrinking partition count.');
          break;
        case 'broadcastJoin':
          narrowNotes.push(
            'broadcastJoin: replicates small dimension table to executors, avoiding fact-table shuffle.',
          );
          optimizations.push('broadcastJoin eliminated a heavy shuffle on the large left table.');
          break;
      }
      continue;
    }

    flushNarrowStage();

    const stageInputRows = Math.round(currentRows);
    const rawStageBytes = stageInputRows * safeAvgBytes;
    let shuffleBytes = 0;
    let stageOutputRows = stageInputRows;
    let stragglerMultiplier = 1;
    const wideNotes: string[] = [];

    switch (op) {
      case 'groupByKey': {
        shuffleBytes = rawStageBytes;
        stageOutputRows = Math.max(1, Math.round(stageInputRows * 0.25));
        stragglerMultiplier = Number((safeSkew * 1.5).toFixed(2));
        wideNotes.push(
          'groupByKey: shuffles 100% of raw records across network and buffers full value lists in executor RAM.',
        );
        warnings.push(
          'groupByKey() OOM Trap: shuffles all unaggregated rows over the network! Replace with reduceByKey() or aggregateByKey() for map-side combine.',
        );
        break;
      }
      case 'reduceByKey': {
        shuffleBytes = Math.round(rawStageBytes * 0.18);
        stageOutputRows = Math.max(1, Math.round(stageInputRows * 0.25));
        stragglerMultiplier = Number((1 + (safeSkew - 1) * 0.35).toFixed(2));
        wideNotes.push(
          'reduceByKey: performs map-side partial combine first, cutting shuffle I/O by ~82%.',
        );
        optimizations.push(
          'reduceByKey() performed map-side pre-aggregation before network shuffle.',
        );
        break;
      }
      case 'repartition': {
        shuffleBytes = rawStageBytes;
        currentPartitions = Math.max(2, currentPartitions * 2);
        stragglerMultiplier = 1;
        wideNotes.push(
          `repartition: full round-robin/hash shuffle redistributing rows evenly across ${currentPartitions} partitions.`,
        );
        break;
      }
      case 'sortMergeJoin': {
        shuffleBytes = Math.round(rawStageBytes * 1.2);
        stragglerMultiplier = Number((safeSkew * 1.25).toFixed(2));
        wideNotes.push(
          'sortMergeJoin: shuffles and sorts both join relations by join key.',
        );
        if (safeSkew >= 3) {
          warnings.push(
            `Skewed sortMergeJoin (skew ${safeSkew}x): hot join keys can stall one executor. Enable Spark AQE skewJoin, add key salting, or use broadcastJoin if one side fits in memory.`,
          );
        }
        break;
      }
    }

    if (sawFilterBeforeWide && (op === 'groupByKey' || op === 'reduceByKey' || op === 'sortMergeJoin')) {
      optimizations.push('Early filter() shrunk data volume before the wide shuffle stage.');
    }

    currentRows = stageOutputRows;
    stages.push({
      stageNumber: stages.length + 1,
      ops: [op],
      dependency: 'wide',
      inputRows: stageInputRows,
      outputRows: stageOutputRows,
      shuffleBytes,
      partitionsAfter: currentPartitions,
      stragglerMultiplier,
      notes: wideNotes,
    });
  }

  flushNarrowStage();

  const totalShuffleBytes = stages.reduce((acc, s) => acc + s.shuffleBytes, 0);
  const totalShuffleMB = Number((totalShuffleBytes / (1024 * 1024)).toFixed(2));
  const skewStragglerMultiplier = stages.reduce(
    (maxMult, s) => Math.max(maxMult, s.stragglerMultiplier),
    1,
  );

  const maxTaskBytes = stages.reduce((maxBytes, stage) => {
    const baseBytes = stage.shuffleBytes > 0 ? stage.shuffleBytes : stage.inputRows * safeAvgBytes;
    const perPart = (baseBytes / Math.max(1, stage.partitionsAfter)) * stage.stragglerMultiplier;
    return Math.max(maxBytes, perPart);
  }, 0);

  return {
    stages,
    totalStages: stages.length,
    totalShuffleBytes,
    totalShuffleMB,
    estimatedMaxTaskMB: Number((maxTaskBytes / (1024 * 1024)).toFixed(2)),
    skewStragglerMultiplier: Number(skewStragglerMultiplier.toFixed(2)),
    warnings: Array.from(new Set(warnings)),
    optimizations: Array.from(new Set(optimizations)),
  };
}

export interface SparkPresetPipeline {
  id: string;
  title: string;
  description: string;
  skewFactor: number;
  steps: SparkPipelineStep[];
}

export const SPARK_PRESET_PIPELINES: SparkPresetPipeline[] = [
  {
    id: 'groupby-oom',
    title: 'groupByKey OOM Trap',
    description: 'Classic wide shuffle sending raw unaggregated records across executors.',
    skewFactor: 4,
    steps: [
      { id: 'p1-1', op: 'map' },
      { id: 'p1-2', op: 'groupByKey' },
      { id: 'p1-3', op: 'map' },
    ],
  },
  {
    id: 'reduceby-combine',
    title: 'reduceByKey Map-Side Combine',
    description: 'Filter early and combine locally on each partition before network shuffle.',
    skewFactor: 4,
    steps: [
      { id: 'p2-1', op: 'filter' },
      { id: 'p2-2', op: 'reduceByKey' },
      { id: 'p2-3', op: 'coalesce' },
    ],
  },
  {
    id: 'skew-sort-merge',
    title: 'Skewed SortMergeJoin',
    description: 'Hot key causes massive straggler partition during sort-merge shuffle.',
    skewFactor: 5,
    steps: [
      { id: 'p3-1', op: 'filter' },
      { id: 'p3-2', op: 'sortMergeJoin' },
    ],
  },
  {
    id: 'broadcast-coalesce',
    title: 'Broadcast Join + Coalesce',
    description: 'Zero-shuffle narrow join followed by local partition reduction.',
    skewFactor: 2,
    steps: [
      { id: 'p4-1', op: 'filter' },
      { id: 'p4-2', op: 'broadcastJoin' },
      { id: 'p4-3', op: 'coalesce' },
    ],
  },
];

export interface ScalaPattern {
  id: string;
  title: string;
  category: 'Types & Effects' | 'ADT & Pattern Matching' | 'Stream / Batch APIs';
  summary: string;
  scalaCode: string;
  comparisonLabel: string;
  comparisonCode: string;
  whyItMatters: string;
  pitfall: string;
}

export const SCALA_PATTERNS: ScalaPattern[] = [
  {
    id: 'scala-option',
    title: 'Option[T] vs Nullable References',
    category: 'Types & Effects',
    summary: 'Eliminate NullPointerException by forcing explicit absence handling in the type signature.',
    scalaCode: `def findUserTier(id: String): Option[String] =
  cache.get(id)

val tier = findUserTier("u-42")
  .map(_.toUpperCase)
  .getOrElse("FREE")`,
    comparisonLabel: 'Java / Legacy Null Check',
    comparisonCode: `String tier = cache.get("u-42");
if (tier != null) {
  return tier.toUpperCase();
}
return "FREE"; // Easy to forget null check!`,
    whyItMatters:
      'Option composes cleanly with map/flatMap/getOrElse so missing keys never crash downstream stages.',
    pitfall:
      'Never call .get on Option[T] in production code—it throws NoSuchElementException just like null.',
  },
  {
    id: 'scala-either',
    title: 'Either[AppError, T] Typed Domain Errors',
    category: 'Types & Effects',
    summary: 'Right-biased Either models recoverable business/validation failures without unchecked exceptions.',
    scalaCode: `sealed trait AppError
case class BadAmount(raw: String) extends AppError

def parseAmount(s: String): Either[AppError, BigDecimal] =
  Try(BigDecimal(s)).toEither.left.map(_ => BadAmount(s))

val result = for {
  amt <- parseAmount("42.50")
} yield amt * 2`,
    comparisonLabel: 'Python Exception Flow',
    comparisonCode: `def parse_amount(s: str) -> Decimal:
    try:
        return Decimal(s)
    except InvalidOperation as err:
        raise BadAmountError(s) from err`,
    whyItMatters:
      'Callers see every failure mode directly in the return type and compose happy paths with for-comprehensions.',
    pitfall:
      'Mixing exceptions AND Either in the same pipeline forces callers to handle both channels.',
  },
  {
    id: 'scala-try',
    title: 'Try[T] Wrapping JVM Exceptions',
    category: 'Types & Effects',
    summary: 'Convert throwing Java/JVM libraries safely into Success(v) or Failure(ex) values.',
    scalaCode: `import scala.util.{Try, Success, Failure}

val parsed: Try[Int] = Try(rawPort.toInt)
val port = parsed match {
  case Success(p) if p > 0 => p
  case _                   => 9092
}`,
    comparisonLabel: 'Try-Catch Imperative',
    comparisonCode: `int port = 9092;
try {
  int p = Integer.parseInt(rawPort);
  if (p > 0) port = p;
} catch (NumberFormatException ignored) {}`,
    whyItMatters:
      'Try turns side-effecting parse/IO errors into composable values compatible with pattern matching.',
    pitfall:
      'Try catches NonFatal JVM exceptions only; reserve it for JVM boundary interop and map to Either/ADTs quickly.',
  },
  {
    id: 'scala-sealed-adt',
    title: 'case class + sealed trait Exhaustiveness',
    category: 'ADT & Pattern Matching',
    summary: 'Closed algebraic data types let scalac warn whenever a match expression misses a variant.',
    scalaCode: `sealed trait Event
case class Click(url: String) extends Event
case class Checkout(cents: Long) extends Event

def handle(ev: Event): String = ev match {
  case Click(u)    => s"click:$u"
  case Checkout(c) => s"pay:$c"
}`,
    comparisonLabel: 'Unsealed Subclasses',
    comparisonCode: `trait Event // Not sealed!
// Compiler CANNOT verify all subtypes
// are handled in pattern matches across files.`,
    whyItMatters:
      'Adding a new Event subtype immediately flags every incomplete match handler at compile time.',
    pitfall:
      'Adding a wildcard `case _ =>` silences exhaustiveness warnings and hides bugs when adding new variants.',
  },
  {
    id: 'scala-dataset-df',
    title: 'Dataset[T] vs DataFrame vs PySpark',
    category: 'Stream / Batch APIs',
    summary: 'Compare compile-time schema + Catalyst optimization across JVM Spark and PySpark.',
    scalaCode: `// Scala Dataset[Order] (compile-time types + Tungsten)
case class Order(id: String, cents: Long)
val ds: Dataset[Order] = spark.read.parquet(path).as[Order]
ds.filter(_.cents > 1000) // type-checked at compile time!`,
    comparisonLabel: 'DataFrame / PySpark',
    comparisonCode: `# PySpark DataFrame (Catalyst SQL, runtime schema errors)
df = spark.read.parquet(path)
df.filter(F.col("cents") > 1000)
# Typos in column names fail only at runtime!`,
    whyItMatters:
      'DataFrames and SQL expressions stay inside Tungsten off-heap memory without JVM object deserialization; Dataset[T] lambdas add type safety at slight serialization cost.',
    pitfall:
      'Running Python UDFs in PySpark serializes rows across JVM <-> Python worker pipes (Arrow helps, native Catalyst expressions win).',
  },
  {
    id: 'scala-spark-vs-flink',
    title: 'Spark Structured Streaming vs Flink DataStream',
    category: 'Stream / Batch APIs',
    summary: 'Micro-batch Unified Engine vs True Event-at-a-Time Stateful Streaming.',
    scalaCode: `// Flink Scala/Java DataStream (event-time + RocksDB state)
stream
  .keyBy(_.accountId)
  .window(TumblingEventTimeWindows.of(Time.minutes(5)))
  .reduce((a, b) => a.merge(b))`,
    comparisonLabel: 'Spark Structured Streaming',
    comparisonCode: `// Spark Micro-Batch (default trigger)
events
  .withWatermark("ts", "5 minutes")
  .groupBy(window($"ts", "5 minutes"), $"accountId")
  .sum("cents")`,
    whyItMatters:
      'Flink excels at sub-second per-event latency and custom keyed RocksDB state; Spark shines for unified batch+streaming Lakehouse SQL pipelines.',
    pitfall:
      'Forgetting watermarks in either engine causes unbounded state growth until state store OOMs.',
  },
];

export interface PacelcProfile {
  id: string;
  system: string;
  cap: 'CP' | 'AP';
  pacelc: string;
  onPartition: string;
  normalTradeoff: string;
  bestFor: string;
}

export const PACELC_SYSTEMS: PacelcProfile[] = [
  {
    id: 'kafka-cp',
    system: 'Kafka (acks=all, min.insync.replicas=2)',
    cap: 'CP',
    pacelc: 'PC/EC',
    onPartition: 'Refuses writes when ISR < min.insync.replicas to prevent split-brain data loss.',
    normalTradeoff: 'Prioritizes durable follower replication (C) over lowest write latency.',
    bestFor: 'Financial ledgers, CDC streams, audit logs requiring strict durability.',
  },
  {
    id: 'pg-sync',
    system: 'PostgreSQL (Synchronous Replication)',
    cap: 'CP',
    pacelc: 'PC/EC',
    onPartition: 'Commits stall if synchronous standby is unreachable during partition.',
    normalTradeoff: 'Pays standby RTT per commit to preserve strong consistency.',
    bestFor: 'OLTP state, balances, unique constraints, pgvector metadata.',
  },
  {
    id: 'cassandra-ap',
    system: 'Cassandra / Dynamo-style (ONE / LOCAL_ONE)',
    cap: 'AP',
    pacelc: 'PA/EL',
    onPartition: 'Accepts writes on reachable nodes using hinted handoff & read repair.',
    normalTradeoff: 'Favors ultra-low write latency (L) with eventual consistency.',
    bestFor: 'Telemetry, high-volume time-series ingestion, shopping carts.',
  },
  {
    id: 'cockroach-cp',
    system: 'CockroachDB / Google Spanner',
    cap: 'CP',
    pacelc: 'PC/EC',
    onPartition: 'Minority Raft partition stops serving writes; majority quorum continues.',
    normalTradeoff: 'Raft consensus + TrueTime/HLC clock wait trades latency for serializability.',
    bestFor: 'Geo-distributed transactional SQL requiring strict serializability.',
  },
  {
    id: 'kraft-cp',
    system: 'KRaft / ZooKeeper / etcd',
    cap: 'CP',
    pacelc: 'PC/EC',
    onPartition: 'Cannot elect leader or commit metadata without (N/2)+1 quorum.',
    normalTradeoff: 'All metadata writes serialize through Raft/ZAB quorum.',
    bestFor: 'Cluster coordination, leader election, partition ISR metadata.',
  },
  {
    id: 'redis-ap',
    system: 'Redis Sentinel / Async Cluster',
    cap: 'AP',
    pacelc: 'PA/EL',
    onPartition: 'Stale primary or promoted replica may diverge during async failover window.',
    normalTradeoff: 'Sub-millisecond in-memory latency without synchronous replica ack.',
    bestFor: 'Ephemeral caches, rate-limit approximations, session hints.',
  },
];

export interface RaftQuorumResult {
  nodes: number;
  quorum: number;
  maxFaultsTolerated: number;
  isEvenSplitRisk: boolean;
  recommendation: string;
}

export function calculateRaftQuorum(nodes: number): RaftQuorumResult {
  const safeNodes = Math.max(1, Math.floor(nodes));
  const quorum = Math.floor(safeNodes / 2) + 1;
  const maxFaultsTolerated = safeNodes - quorum;
  const isEvenSplitRisk = safeNodes > 1 && safeNodes % 2 === 0;

  let recommendation =
    'Odd cluster size maximizes fault tolerance per node without split-brain tie votes.';
  if (safeNodes === 1) {
    recommendation = 'Single-node cluster tolerates 0 faults (dev/local only).';
  } else if (isEvenSplitRisk) {
    recommendation = `Even cluster (${safeNodes} nodes) tolerates the exact same ${maxFaultsTolerated} fault(s) as ${safeNodes - 1} nodes, while risking 50/50 network splits! Use ${safeNodes + 1} or ${safeNodes - 1} nodes.`;
  }

  return {
    nodes: safeNodes,
    quorum,
    maxFaultsTolerated,
    isEvenSplitRisk,
    recommendation,
  };
}

export interface StorageComparisonInput {
  writesPerSec: number;
  pointReadsPerSec: number;
  rangeScansPerSec: number;
}

export interface StorageComparisonResult {
  recommended: 'LSM-Tree' | 'B-Tree';
  lsmWriteAmp: number;
  btreeWriteAmp: number;
  lsmReadCost: number;
  btreeReadCost: number;
  explanation: string;
}

export function compareLsmVsBtree(input: StorageComparisonInput): StorageComparisonResult {
  const writes = Math.max(1, input.writesPerSec);
  const pointReads = Math.max(1, input.pointReadsPerSec);
  const rangeScans = Math.max(1, input.rangeScansPerSec);

  const lsmWriteAmp = 4; // Sequential WAL + memtable flush + leveled compaction
  const btreeWriteAmp = 14; // Random 8KB-16KB page rewrites + WAL full-page images
  const lsmReadCost = Number((1.4 + rangeScans / (writes + pointReads + 1)).toFixed(2));
  const btreeReadCost = 1.05; // Predictable O(log_B N) page tree descent

  const writePressure = writes * 1.3;
  const readPressure = pointReads + rangeScans * 2.2;
  const recommended: 'LSM-Tree' | 'B-Tree' =
    writePressure >= readPressure ? 'LSM-Tree' : 'B-Tree';

  const explanation =
    recommended === 'LSM-Tree'
      ? `Write-heavy workload (${writes}/s writes): LSM appends sequentially to WAL + MemTable and compacts asynchronously, keeping write amplification much lower than B-Tree random page splits.`
      : `Read/range-scan heavy workload (${pointReads}/s point + ${rangeScans}/s range): B-Tree serves predictable in-place sorted pages without checking multiple SSTable levels.`;

  return {
    recommended,
    lsmWriteAmp,
    btreeWriteAmp,
    lsmReadCost,
    btreeReadCost,
    explanation,
  };
}

export type DeliveryMode =
  | 'at-most-once'
  | 'at-least-once'
  | 'at-least-once-idempotent'
  | 'exactly-once-txn';

export interface DeliverySimResult {
  mode: DeliveryMode;
  sentMessages: number;
  deliveredUnique: number;
  duplicatesInSink: number;
  lostMessages: number;
  verdict: string;
  mechanism: string;
}

export function simulateDeliverySemantics(
  mode: DeliveryMode,
  crashMidBatch: boolean,
  duplicateRatePct: number,
): DeliverySimResult {
  const sentMessages = 100;
  const dupCount = Math.max(0, Math.min(50, Math.round(duplicateRatePct)));

  switch (mode) {
    case 'at-most-once': {
      const lostMessages = crashMidBatch ? 15 : 0;
      return {
        mode,
        sentMessages,
        deliveredUnique: sentMessages - lostMessages,
        duplicatesInSink: 0,
        lostMessages,
        verdict: crashMidBatch
          ? 'Data loss occurred: offset committed before sink write completed!'
          : 'Zero duplicates, but vulnerable to silent drops on crash.',
        mechanism: 'Commit consumer offset BEFORE processing/writing sink; never retries.',
      };
    }
    case 'at-least-once': {
      const duplicatesInSink = crashMidBatch ? Math.max(dupCount, 12) : dupCount;
      return {
        mode,
        sentMessages,
        deliveredUnique: sentMessages,
        duplicatesInSink,
        lostMessages: 0,
        verdict:
          duplicatesInSink > 0
            ? `${duplicatesInSink} duplicate row(s) observed in sink after retries/rebalance.`
            : 'Zero loss; set duplicate rate or simulate crash to observe replay duplicates.',
        mechanism: 'Write sink first, commit offset after; retries replay unacknowledged batches.',
      };
    }
    case 'at-least-once-idempotent': {
      return {
        mode,
        sentMessages,
        deliveredUnique: sentMessages,
        duplicatesInSink: 0,
        lostMessages: 0,
        verdict: 'Effective exactly-once outcome! Retries collapsed by deterministic primary-key UPSERT.',
        mechanism:
          'At-least-once delivery paired with deterministic event key + idempotent sink (UPSERT / ON CONFLICT DO UPDATE).',
      };
    }
    case 'exactly-once-txn': {
      return {
        mode,
        sentMessages,
        deliveredUnique: sentMessages,
        duplicatesInSink: 0,
        lostMessages: 0,
        verdict:
          'Atomic read-process-write inside Kafka EOS transactions (higher coordinator overhead).',
        mechanism:
          'Idempotent producer PID/seq + transactional coordinator commits output records and offsets atomically.',
      };
    }
  }
}

export interface WalCdcStage {
  step: number;
  component: string;
  action: string;
  guarantee: string;
}

export const WAL_CDC_STAGES: WalCdcStage[] = [
  {
    step: 1,
    component: 'Postgres WAL',
    action: 'Transaction appends committed INSERT/UPDATE/DELETE in LSN order.',
    guarantee: 'Total commit order preserved locally on primary.',
  },
  {
    step: 2,
    component: 'Logical Replication Slot',
    action: 'pgoutput streams committed LSN changes without dual-write race.',
    guarantee: 'No phantom writes from rolled-back transactions.',
  },
  {
    step: 3,
    component: 'Debezium Connector',
    action: 'Emits envelope {before, after, source.lsn, ts_ms} keyed by PK.',
    guarantee: 'Stores last flushed LSN offset in Kafka Connect offsets topic.',
  },
  {
    step: 4,
    component: 'Kafka Keyed Partition',
    action: 'Hash(PK) pins every mutation of an entity to ONE partition.',
    guarantee: 'Per-key chronological order preserved across partitions.',
  },
  {
    step: 5,
    component: 'Idempotent Consumer',
    action: 'UPSERT checks source.lsn / version before overwriting warehouse row.',
    guarantee: 'Safe against replay duplicates without losing late state.',
  },
];
