import type { FormulaId } from '../curriculum/types';

export const FORMULA_METADATA: Record<
  FormulaId,
  { title: string; expression: string; summary: string }
> = {
  'bigquery-scan-cost': {
    title: 'BigQuery Columnar & Partition Scan Cost',
    expression:
      'Billable TB = max(0, (Table TB * (SelectedCols / TotalCols) * PartitionRatio * Queries) - 1 TB Free)',
    summary:
      'Models how SELECT * and missing partition filters turn a $0 warehouse query into rapid $6.25/TB credit burn.',
  },
  'kv-cache-memory': {
    title: 'Transformer KV-Cache Memory Formula',
    expression:
      'KV Bytes = 2 (K & V) * Layers * KV_Heads * Head_Dim * Context_Len * Batch * Bytes_Per_Elem',
    summary:
      'Shows why GQA (fewer KV heads) and FP8 KV quantization determine max concurrent requests before GPU OOM.',
  },
  'littles-law-queue': {
    title: "Little's Law & Consumer Lag Stability",
    expression: 'L = lambda * W  |  Utilization rho = lambda / (Workers * Throughput_per_Worker)',
    summary:
      'Proves why Kafka consumer lag explodes unboundedly whenever arrival rate lambda meets or exceeds worker service capacity.',
  },
  'pr-threshold-matrix': {
    title: 'Imbalanced Precision-Recall & Cost Matrix',
    expression:
      'F1 = 2 * P * R / (P + R)  |  Cost = FP * FP_Cost + FN * FN_Cost',
    summary:
      'Demonstrates the accuracy paradox on rare events (fraud/churn) and optimizes decision threshold by asymmetric business cost.',
  },
  'spark-shuffle-skew': {
    title: 'Spark Shuffle I/O & Hot-Key Straggler Skew',
    expression:
      'Max Partition = ShuffleBytes * (Skew / (Partitions - 1 + Skew)) / SaltFactor',
    summary:
      'Quantifies how map-side combine (reduceByKey) and key salting eliminate single-executor stragglers and disk spills.',
  },
  'rrf-hybrid-fusion': {
    title: 'Reciprocal Rank Fusion (Dense + Lexical BM25)',
    expression: 'RRF(d) = w_dense / (k + rank_dense(d)) + w_lex / (k + rank_lex(d))',
    summary:
      'Explains why combining vector similarity with exact keyword BM25 rescues exact error codes and product IDs.',
  },
  'storage-io-scan': {
    title: 'CSV vs Parquet Projection & Predicate Pushdown',
    expression:
      'Bytes Read = RawSize * FormatCompression * ColumnRatio * RowGroupSelectivity',
    summary:
      'Compares Pandas, Polars Lazy, DuckDB, and Spark across raw CSV full scans vs Parquet column/row-group pruning.',
  },
  'k8s-pod-sizing': {
    title: 'Kubernetes Pod QoS, Exit 137 & GKE Sizing',
    expression:
      'HPA Replicas = ceil(CurrentReplicas * (CurrentCPU / TargetCPU))  |  Exit 137 if PeakRAM > Limit',
    summary:
      'Calculates Guaranteed vs Burstable vs BestEffort QoS, OOMKilled Exit 137 thresholds, HPA scaling, and GKE Autopilot vs Standard cost.',
  },
  'sharding-replication-sizing': {
    title: 'Sharding, Consistent Hashing, Quorums & Backup RPO/RTO',
    expression:
      'ConsistentHash Move = 1/(S+1) vs Modulo S/(S+1)  |  Strong Consistency iff W + R > N',
    summary:
      'Quantifies per-shard storage, consistent-hashing vs modulo rebalance cost, read-replica fan-out QPS, leaderless quorum safety, and WAL PITR RPO/RTO tiers.',
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

// ============================================================================
// 1. BigQuery Scan Cost
// ============================================================================

export interface BigQueryScanInput {
  tableSizeTb: number;
  totalColumns: number;
  selectedColumns: number;
  selectStar: boolean;
  partitionDaysTotal: number;
  partitionDaysQueried: number;
  partitionFilterApplied: boolean;
  queriesPerMonth: number;
}

export interface BigQueryScanResult {
  unoptimizedTbPerQuery: number;
  optimizedTbPerQuery: number;
  effectiveTbPerQuery: number;
  monthlyScannedTb: number;
  freeTierTb: number;
  billableTb: number;
  monthlyCostUsd: number;
  unoptimizedMonthlyCostUsd: number;
  savingsPct: number;
  creditRunwayMonths: number | null;
}

export function calcBigQueryScanCost(input: BigQueryScanInput): BigQueryScanResult {
  const tableTb = Math.max(0.01, input.tableSizeTb);
  const totalCols = Math.max(1, Math.floor(input.totalColumns));
  const selectedCols = input.selectStar
    ? totalCols
    : Math.max(1, Math.min(totalCols, Math.floor(input.selectedColumns)));
  const totalDays = Math.max(1, Math.floor(input.partitionDaysTotal));
  const queriedDays = input.partitionFilterApplied
    ? Math.max(1, Math.min(totalDays, Math.floor(input.partitionDaysQueried)))
    : totalDays;
  const queries = Math.max(1, Math.floor(input.queriesPerMonth));
  const freeTierTb = 1;
  const pricePerTb = 6.25;

  const colRatio = selectedCols / totalCols;
  const partitionRatio = queriedDays / totalDays;

  const unoptimizedTbPerQuery = round4(tableTb);
  const optimizedColRatio = Math.min(totalCols, Math.max(1, Math.floor(input.selectedColumns))) / totalCols;
  const optimizedPartRatio = Math.min(totalDays, Math.max(1, Math.floor(input.partitionDaysQueried))) / totalDays;
  const optimizedTbPerQuery = round4(tableTb * optimizedColRatio * optimizedPartRatio);
  const effectiveTbPerQuery = round4(tableTb * colRatio * partitionRatio);

  const monthlyScannedTb = round2(effectiveTbPerQuery * queries);
  const billableTb = round2(Math.max(0, monthlyScannedTb - freeTierTb));
  const monthlyCostUsd = round2(billableTb * pricePerTb);

  const unoptimizedMonthlyTb = unoptimizedTbPerQuery * queries;
  const unoptimizedMonthlyCostUsd = round2(Math.max(0, unoptimizedMonthlyTb - freeTierTb) * pricePerTb);

  const savingsPct =
    unoptimizedMonthlyTb > 0
      ? round2(((unoptimizedMonthlyTb - monthlyScannedTb) / unoptimizedMonthlyTb) * 100)
      : 0;

  const creditRunwayMonths = monthlyCostUsd <= 0 ? null : round2(300 / monthlyCostUsd);

  return {
    unoptimizedTbPerQuery,
    optimizedTbPerQuery,
    effectiveTbPerQuery,
    monthlyScannedTb,
    freeTierTb,
    billableTb,
    monthlyCostUsd,
    unoptimizedMonthlyCostUsd,
    savingsPct,
    creditRunwayMonths,
  };
}

// ============================================================================
// 2. Transformer KV-Cache Memory
// ============================================================================

export interface KvCacheInput {
  layers: number;
  kvHeads: number;
  headDim: number;
  contextLength: number;
  batchSize: number;
  kvDtypeBytes: 1 | 2;
  targetGpuVramGb?: number;
  modelWeightsGb?: number;
}

export interface KvCacheResult {
  bytesPerToken: number;
  kvPerSequenceMb: number;
  totalKvGb: number;
  mhaBaselineKvGb: number;
  gqaSavingsPct: number;
  maxSequencesInTargetGpu: number;
}

export function calcKvCacheMemory(input: KvCacheInput): KvCacheResult {
  const layers = Math.max(1, Math.floor(input.layers));
  const kvHeads = Math.max(1, Math.floor(input.kvHeads));
  const headDim = Math.max(16, Math.floor(input.headDim));
  const contextLen = Math.max(1, Math.floor(input.contextLength));
  const batch = Math.max(1, Math.floor(input.batchSize));
  const dtypeBytes = input.kvDtypeBytes;
  const targetGpuVramGb = Math.max(4, input.targetGpuVramGb ?? 24);
  const modelWeightsGb = Math.max(0, input.modelWeightsGb ?? 14);

  const bytesPerToken = 2 * layers * kvHeads * headDim * dtypeBytes;
  const bytesPerSeq = bytesPerToken * contextLen;
  const kvPerSequenceMb = round2(bytesPerSeq / (1024 * 1024));
  const totalKvGb = round2((bytesPerSeq * batch) / 1024 ** 3);

  // Baseline MHA assumes 32 Q/KV heads in FP16 (2 bytes) for intuition comparison
  const mhaHeads = Math.max(kvHeads, 32);
  const mhaBytes = 2 * layers * mhaHeads * headDim * contextLen * batch * 2;
  const mhaBaselineKvGb = round2(mhaBytes / 1024 ** 3);
  const gqaSavingsPct =
    mhaBaselineKvGb > 0
      ? round2(((mhaBaselineKvGb - totalKvGb) / mhaBaselineKvGb) * 100)
      : 0;

  const kvPerSeqGb = bytesPerSeq / 1024 ** 3;
  const availableForKvGb = Math.max(0, targetGpuVramGb - modelWeightsGb - 0.8);
  const maxSequencesInTargetGpu =
    kvPerSeqGb > 0 ? Math.floor(availableForKvGb / kvPerSeqGb) : 0;

  return {
    bytesPerToken,
    kvPerSequenceMb,
    totalKvGb,
    mhaBaselineKvGb,
    gqaSavingsPct,
    maxSequencesInTargetGpu,
  };
}

// ============================================================================
// 3. Little's Law & Queue Stability
// ============================================================================

export interface LittlesLawInput {
  arrivalRatePerSec: number;
  serviceTimeMs: number;
  workerCount: number;
  maxCapacityPerWorkerPerSec?: number;
}

export interface LittlesLawResult {
  arrivalRatePerSec: number;
  avgLatencySec: number;
  singleWorkerCapacityPerSec: number;
  totalCapacityPerSec: number;
  utilizationRho: number;
  isUnstable: boolean;
  wipItemsL: number | null;
  lagGrowthPerSec: number;
  recommendedWorkers: number;
}

export function calcLittlesLawQueue(input: LittlesLawInput): LittlesLawResult {
  const lambda = Math.max(0, input.arrivalRatePerSec);
  const avgLatencySec = Math.max(0.001, input.serviceTimeMs / 1000);
  const workers = Math.max(1, Math.floor(input.workerCount));
  const singleWorkerCap =
    input.maxCapacityPerWorkerPerSec !== undefined && input.maxCapacityPerWorkerPerSec > 0
      ? input.maxCapacityPerWorkerPerSec
      : 1 / avgLatencySec;
  const totalCap = workers * singleWorkerCap;
  const rho = totalCap > 0 ? lambda / totalCap : Infinity;
  const isUnstable = rho >= 1;

  const queueFactor = isUnstable ? null : 1 / Math.max(0.01, 1 - rho);
  const wipItemsL =
    queueFactor === null ? null : round2(lambda * avgLatencySec * queueFactor);
  const lagGrowthPerSec = isUnstable ? round2(lambda - totalCap) : 0;
  const recommendedWorkers = Math.max(
    1,
    Math.ceil((lambda * 1.25) / Math.max(0.0001, singleWorkerCap)),
  );

  return {
    arrivalRatePerSec: round2(lambda),
    avgLatencySec: round4(avgLatencySec),
    singleWorkerCapacityPerSec: round2(singleWorkerCap),
    totalCapacityPerSec: round2(totalCap),
    utilizationRho: round4(rho),
    isUnstable,
    wipItemsL,
    lagGrowthPerSec,
    recommendedWorkers,
  };
}

// ============================================================================
// 4. Precision-Recall Threshold & Cost Matrix
// ============================================================================

export interface PrThresholdInput {
  totalSamples: number;
  positiveRatePct: number;
  threshold: number;
  falsePositiveCostUsd: number;
  falseNegativeCostUsd: number;
}

export interface PrThresholdResult {
  threshold: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  alwaysNegativeAccuracy: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  expectedCostUsd: number;
}

export function calcPrThresholdMatrix(input: PrThresholdInput): PrThresholdResult {
  const total = Math.max(10, Math.floor(input.totalSamples));
  const posRate = Math.max(0.001, Math.min(0.95, input.positiveRatePct / 100));
  const threshold = Math.max(0.05, Math.min(0.95, input.threshold));

  const positives = Math.max(1, Math.round(total * posRate));
  const negatives = Math.max(1, total - positives);

  // Smooth deterministic ROC/score curve: higher threshold lowers recall and sharply lowers FP
  const recallExact = Math.max(0, Math.min(1, 1 - Math.pow(threshold, 1.35) * 0.85));
  const fprExact = Math.max(0, Math.min(1, Math.pow(1 - threshold, 2.2) * 0.45));

  const tp = Math.min(positives, Math.round(positives * recallExact));
  const fn = positives - tp;
  const fp = Math.min(negatives, Math.round(negatives * fprExact));
  const tn = negatives - fp;

  const accuracy = round4((tp + tn) / total);
  const alwaysNegativeAccuracy = round4(negatives / total);
  const precision = tp + fp === 0 ? 0 : round4(tp / (tp + fp));
  const recall = positives === 0 ? 0 : round4(tp / positives);
  const f1 =
    precision + recall === 0
      ? 0
      : round4((2 * precision * recall) / (precision + recall));
  const fpr = negatives === 0 ? 0 : round4(fp / negatives);
  const expectedCostUsd = round2(
    fp * Math.max(0, input.falsePositiveCostUsd) +
      fn * Math.max(0, input.falseNegativeCostUsd),
  );

  return {
    threshold: round2(threshold),
    tp,
    fp,
    tn,
    fn,
    accuracy,
    alwaysNegativeAccuracy,
    precision,
    recall,
    f1,
    fpr,
    expectedCostUsd,
  };
}

// ============================================================================
// 5. Spark Shuffle I/O & Hot-Key Skew
// ============================================================================

export interface SparkShuffleSkewInput {
  datasetGb: number;
  partitions: number;
  skewFactor: number;
  combineMode: 'groupByKey' | 'reduceByKey';
  saltBuckets: number;
  executorRamGb: number;
}

export interface SparkShuffleSkewResult {
  shuffleGb: number;
  medianPartitionMb: number;
  maxPartitionMb: number;
  stragglerSlowdownX: number;
  spillRiskMb: number;
  oomRisk: 'low' | 'spill' | 'oom';
}

export function calcSparkShuffleSkew(
  input: SparkShuffleSkewInput,
): SparkShuffleSkewResult {
  const datasetMb = Math.max(10, input.datasetGb * 1024);
  const partitions = Math.max(2, Math.floor(input.partitions));
  const rawSkew = Math.max(1, input.skewFactor);
  const salt = Math.max(1, Math.floor(input.saltBuckets));
  const executorRamMb = Math.max(256, input.executorRamGb * 1024);

  const combineFactor = input.combineMode === 'reduceByKey' ? 0.2 : 1.0;
  const shuffleMb = datasetMb * combineFactor;
  const effectiveSkew = Math.max(1, rawSkew / salt);

  const hotShare = effectiveSkew / (partitions - 1 + effectiveSkew);
  const coldShare = (1 - hotShare) / (partitions - 1);

  const maxPartitionMb = round2(shuffleMb * hotShare);
  const medianPartitionMb = round2(shuffleMb * coldShare);
  const stragglerSlowdownX = round2(
    medianPartitionMb > 0 ? maxPartitionMb / medianPartitionMb : 1,
  );

  // Spark execution memory is roughly 30% of total executor RAM
  const executionMemPerTaskMb = executorRamMb * 0.3;
  const spillRiskMb = round2(Math.max(0, maxPartitionMb - executionMemPerTaskMb));

  let oomRisk: SparkShuffleSkewResult['oomRisk'] = 'low';
  if (maxPartitionMb > executionMemPerTaskMb * 1.8) {
    oomRisk = 'oom';
  } else if (spillRiskMb > 0) {
    oomRisk = 'spill';
  }

  return {
    shuffleGb: round2(shuffleMb / 1024),
    medianPartitionMb,
    maxPartitionMb,
    stragglerSlowdownX,
    spillRiskMb,
    oomRisk,
  };
}

// ============================================================================
// 6. Reciprocal Rank Fusion (RRF)
// ============================================================================

export interface RrfCandidateInput {
  id: string;
  label: string;
  denseRank: number;
  lexicalRank: number;
}

export interface RrfRankedItem extends RrfCandidateInput {
  denseContribution: number;
  lexicalContribution: number;
  rrfScore: number;
  finalRank: number;
}

export interface RrfFusionResult {
  k: number;
  denseWeight: number;
  lexicalWeight: number;
  rankings: RrfRankedItem[];
  winnerId: string;
  scoreSpreadPct: number;
}

export const DEFAULT_RRF_CANDIDATES: RrfCandidateInput[] = [
  {
    id: 'doc-fpx-504',
    label: 'FPX-504 Gateway Timeout Runbook',
    denseRank: 4,
    lexicalRank: 1,
  },
  {
    id: 'doc-duitnow-pending',
    label: 'DuitNow QR Instant Transfer Pending Ledger',
    denseRank: 1,
    lexicalRank: 6,
  },
  {
    id: 'doc-retry-policy',
    label: 'Payment Gateway Retry & Reconciliation SLA',
    denseRank: 2,
    lexicalRank: 2,
  },
  {
    id: 'doc-fx-quote',
    label: 'MYR-SGD Quote Expiry (HTTP 409)',
    denseRank: 5,
    lexicalRank: 8,
  },
];

export function calcRrfHybridFusion(
  candidates: RrfCandidateInput[] = DEFAULT_RRF_CANDIDATES,
  k = 60,
  denseWeight = 1,
  lexicalWeight = 1,
): RrfFusionResult {
  const safeK = Math.max(1, Math.floor(k));
  const safeDenseW = Math.max(0, denseWeight);
  const safeLexW = Math.max(0, lexicalWeight);

  const scored = candidates.map((item) => {
    const dRank = Math.max(1, Math.floor(item.denseRank));
    const lRank = Math.max(1, Math.floor(item.lexicalRank));
    const denseContribution =
      Math.round((safeDenseW / (safeK + dRank)) * 1_000_000) / 1_000_000;
    const lexicalContribution =
      Math.round((safeLexW / (safeK + lRank)) * 1_000_000) / 1_000_000;
    const rrfScore =
      Math.round((denseContribution + lexicalContribution) * 1_000_000) / 1_000_000;

    return {
      ...item,
      denseRank: dRank,
      lexicalRank: lRank,
      denseContribution,
      lexicalContribution,
      rrfScore,
      finalRank: 0,
    };
  });

  scored.sort((a, b) => b.rrfScore - a.rrfScore);
  const rankings = scored.map((item, idx) => ({ ...item, finalRank: idx + 1 }));

  const topScore = rankings[0]?.rrfScore ?? 0;
  const bottomScore = rankings[rankings.length - 1]?.rrfScore ?? 0;
  const scoreSpreadPct =
    topScore > 0 ? round2(((topScore - bottomScore) / topScore) * 100) : 0;

  return {
    k: safeK,
    denseWeight: safeDenseW,
    lexicalWeight: safeLexW,
    rankings,
    winnerId: rankings[0]?.id ?? '',
    scoreSpreadPct,
  };
}

// ============================================================================
// 7. Storage I/O Scan (Pandas vs Polars Lazy vs DuckDB vs Spark)
// ============================================================================

export type StorageEngineName = 'pandas' | 'polars-lazy' | 'duckdb' | 'spark';

export interface StorageIoScanInput {
  rawDatasetGb: number;
  format: 'csv' | 'parquet';
  totalColumns: number;
  selectedColumns: number;
  predicateSelectivityPct: number;
  availableRamGb: number;
}

export interface StorageEngineBenchmark {
  engine: StorageEngineName;
  label: string;
  bytesScannedGb: number;
  peakRamGb: number;
  willOom: boolean;
  estimatedSeconds: number;
  note: string;
}

export interface StorageIoScanResult {
  format: 'csv' | 'parquet';
  benchmarks: StorageEngineBenchmark[];
  recommendedEngine: StorageEngineName;
  parquetSpeedupVsCsv: number;
}

export function calcStorageIoScan(input: StorageIoScanInput): StorageIoScanResult {
  const rawGb = Math.max(0.1, input.rawDatasetGb);
  const totalCols = Math.max(1, Math.floor(input.totalColumns));
  const selectedCols = Math.max(1, Math.min(totalCols, Math.floor(input.selectedColumns)));
  const colRatio = selectedCols / totalCols;
  const selectivity = Math.max(0.01, Math.min(1, input.predicateSelectivityPct / 100));
  const ramGb = Math.max(1, input.availableRamGb);
  const isParquet = input.format === 'parquet';

  // Parquet is ~0.25x raw CSV size and supports columnar projection + row-group min/max pruning
  const parquetSizeGb = rawGb * 0.25;
  const projectedPrunedParquetGb = Math.max(
    0.01,
    parquetSizeGb * colRatio * Math.max(0.08, selectivity),
  );

  // 1. Pandas (eager in-memory; CSV decompresses to ~3.5x object-column RAM)
  const pandasScanGb = round2(isParquet ? parquetSizeGb * colRatio : rawGb);
  const pandasPeakRamGb = round2(
    isParquet ? pandasScanGb * 2.2 : rawGb * 3.4,
  );
  const pandasWillOom = pandasPeakRamGb > ramGb;
  const pandasSec = round2((isParquet ? pandasScanGb * 2.4 : rawGb * 7.5) + (pandasWillOom ? 60 : 0));

  // 2. Polars Lazy (streaming out-of-core + projection/predicate pushdown)
  const polarsScanGb = round2(isParquet ? projectedPrunedParquetGb : rawGb * 0.85);
  const polarsPeakRamGb = round2(
    Math.min(ramGb * 0.72, (isParquet ? projectedPrunedParquetGb : rawGb * colRatio) * 1.4),
  );
  const polarsWillOom = polarsPeakRamGb > ramGb;
  const polarsSec = round2(isParquet ? polarsScanGb * 0.45 + 0.15 : rawGb * 1.8);

  // 3. DuckDB (vectorized out-of-core spilling + Parquet row-group pushdown)
  const duckdbScanGb = round2(isParquet ? projectedPrunedParquetGb : rawGb * 0.9);
  const duckdbPeakRamGb = round2(
    Math.min(ramGb * 0.65, (isParquet ? projectedPrunedParquetGb : rawGb * colRatio) * 1.15),
  );
  const duckdbWillOom = duckdbPeakRamGb > ramGb;
  const duckdbSec = round2(isParquet ? duckdbScanGb * 0.4 + 0.12 : rawGb * 1.9);

  // 4. Spark (JVM startup/shuffle fixed tax ~6s, scales well on 25+ GB)
  const sparkScanGb = round2(isParquet ? projectedPrunedParquetGb : rawGb);
  const sparkPeakRamGb = round2(Math.max(1.8, sparkScanGb * 0.75 + 1.2));
  const sparkWillOom = sparkPeakRamGb > ramGb * 2;
  const sparkSec = round2(6.5 + (isParquet ? sparkScanGb * 0.32 : rawGb * 1.25));

  const benchmarks: StorageEngineBenchmark[] = [
    {
      engine: 'pandas',
      label: 'Pandas (Eager Single-Core)',
      bytesScannedGb: pandasScanGb,
      peakRamGb: pandasPeakRamGb,
      willOom: pandasWillOom,
      estimatedSeconds: pandasSec,
      note: isParquet
        ? 'Reads projected columns, but still materializes full DataFrame eagerly in RAM.'
        : 'Must parse every CSV byte eagerly; string columns expand ~3.4x in Python RAM.',
    },
    {
      engine: 'polars-lazy',
      label: 'Polars LazyFrame (Rust Streaming)',
      bytesScannedGb: polarsScanGb,
      peakRamGb: polarsPeakRamGb,
      willOom: polarsWillOom,
      estimatedSeconds: polarsSec,
      note: isParquet
        ? 'Applies projection + predicate pushdown directly on Parquet row groups.'
        : 'Streams CSV in multi-threaded Arrow batches, cutting peak RAM.',
    },
    {
      engine: 'duckdb',
      label: 'DuckDB (Vectorized Out-of-Core)',
      bytesScannedGb: duckdbScanGb,
      peakRamGb: duckdbPeakRamGb,
      willOom: duckdbWillOom,
      estimatedSeconds: duckdbSec,
      note: isParquet
        ? 'Skips entire Parquet row groups via min/max zonemaps and spills safely.'
        : 'Parallel CSV sniffer/reader with bounded memory buffer.',
    },
    {
      engine: 'spark',
      label: 'Apache Spark (JVM Distributed)',
      bytesScannedGb: sparkScanGb,
      peakRamGb: sparkPeakRamGb,
      willOom: sparkWillOom,
      estimatedSeconds: sparkSec,
      note: 'Pays ~6.5s JVM/Catalyst/executor overhead; shines only when dataset exceeds single-node disk/RAM.',
    },
  ];

  const viable = benchmarks.filter((b) => !b.willOom);
  const fastest = [...(viable.length > 0 ? viable : benchmarks)].sort(
    (a, b) => a.estimatedSeconds - b.estimatedSeconds,
  )[0];

  const csvFastest = round2(Math.min(rawGb * 1.8, rawGb * 1.9));
  const parquetFastest = round2(Math.max(0.05, projectedPrunedParquetGb * 0.4 + 0.12));
  const parquetSpeedupVsCsv = round2(csvFastest / parquetFastest);

  return {
    format: input.format,
    benchmarks,
    recommendedEngine: fastest.engine,
    parquetSpeedupVsCsv,
  };
}

// ============================================================================
// 8. Kubernetes Pod Sizing, QoS, Exit 137 & GKE Cost
// ============================================================================

export type K8sQosClass = 'Guaranteed' | 'Burstable' | 'BestEffort';

export interface K8sPodSizingInput {
  cpuRequestMillicores: number;
  cpuLimitMillicores: number;
  memoryRequestMiB: number;
  memoryLimitMiB: number;
  peakAppMemoryMiB: number;
  currentReplicas: number;
  minReplicas: number;
  maxReplicas: number;
  currentCpuUtilizationPct: number;
  targetCpuUtilizationPct: number;
  gkeTier: 'autopilot' | 'standard';
  hoursPerDay: number;
  gpuPerPod?: number;
}

export interface K8sPodSizingResult {
  qosClass: K8sQosClass;
  oomKilledRisk: boolean;
  exitCode: 0 | 137;
  cpuThrottlingRisk: boolean;
  desiredReplicas: number;
  totalRequestedVcpu: number;
  totalRequestedMemGb: number;
  totalGpuCount: number;
  monthlyAutopilotUsd: number;
  monthlyStandardUsd: number;
  monthlySelectedUsd: number;
  notes: string[];
}

export function calcK8sPodSizing(input: K8sPodSizingInput): K8sPodSizingResult {
  const cpuReq = Math.max(0, Math.floor(input.cpuRequestMillicores));
  const cpuLim = Math.max(0, Math.floor(input.cpuLimitMillicores));
  const memReq = Math.max(0, Math.floor(input.memoryRequestMiB));
  const memLim = Math.max(0, Math.floor(input.memoryLimitMiB));
  const peakMem = Math.max(1, Math.floor(input.peakAppMemoryMiB));

  let qosClass: K8sQosClass;
  if (
    cpuReq > 0 &&
    memReq > 0 &&
    cpuReq === cpuLim &&
    memReq === memLim
  ) {
    qosClass = 'Guaranteed';
  } else if (cpuReq > 0 || cpuLim > 0 || memReq > 0 || memLim > 0) {
    qosClass = 'Burstable';
  } else {
    qosClass = 'BestEffort';
  }

  const oomKilledRisk = memLim > 0 && peakMem > memLim;
  const exitCode: 0 | 137 = oomKilledRisk ? 137 : 0;
  const cpuThrottlingRisk = cpuLim > 0 && cpuLim <= cpuReq * 1.1;

  const minRep = Math.max(1, Math.floor(input.minReplicas));
  const maxRep = Math.max(minRep, Math.floor(input.maxReplicas));
  const currRep = Math.max(1, Math.floor(input.currentReplicas));
  const currCpu = Math.max(0, input.currentCpuUtilizationPct);
  const targetCpu = Math.max(1, input.targetCpuUtilizationPct);

  const rawDesired = Math.ceil(currRep * (currCpu / targetCpu));
  const desiredReplicas = Math.max(minRep, Math.min(maxRep, rawDesired));

  const effectiveCpuPerPodCores = Math.max(0.25, (cpuReq || 250) / 1000);
  const effectiveMemPerPodGb = Math.max(0.5, (memReq || 512) / 1024);
  const gpuPerPod = Math.max(0, Math.floor(input.gpuPerPod ?? 0));

  const totalRequestedVcpu = round2(effectiveCpuPerPodCores * desiredReplicas);
  const totalRequestedMemGb = round2(effectiveMemPerPodGb * desiredReplicas);
  const totalGpuCount = gpuPerPod * desiredReplicas;

  const monthlyHours = Math.min(24, Math.max(0, input.hoursPerDay)) * 30;
  const gpuHourly = 0.72; // L4-class GPU hourly benchmark

  const monthlyAutopilotUsd = round2(
    monthlyHours *
      (totalRequestedVcpu * 0.0445 +
        totalRequestedMemGb * 0.0049 +
        totalGpuCount * gpuHourly),
  );
  const monthlyStandardUsd = round2(
    monthlyHours *
      (totalRequestedVcpu * 0.033 +
        totalRequestedMemGb * 0.004 +
        totalGpuCount * gpuHourly),
  );
  const monthlySelectedUsd =
    input.gkeTier === 'autopilot' ? monthlyAutopilotUsd : monthlyStandardUsd;

  const notes: string[] = [];
  if (qosClass === 'Guaranteed') {
    notes.push(
      'Guaranteed QoS: cpu/memory requests equal limits, giving highest eviction protection.',
    );
  } else if (qosClass === 'Burstable') {
    notes.push(
      'Burstable QoS: pod may be evicted before Guaranteed pods under node memory pressure.',
    );
  } else {
    notes.push(
      'BestEffort QoS: zero resource requests/limits — evicted FIRST when node RAM runs low.',
    );
  }

  if (oomKilledRisk) {
    notes.push(
      `OOMKilled (Exit 137): peak app RSS (${peakMem} MiB) exceeds memory limit (${memLim} MiB); kernel cgroup killer terminates container.`,
    );
  }
  if (cpuThrottlingRisk) {
    notes.push(
      'Tight CPU limit can trigger CFS quota throttling on multi-threaded runtimes; consider removing CPU limits or leaving headroom.',
    );
  }
  if (totalGpuCount > 0) {
    notes.push(
      `GPU workload (${totalGpuCount} GPU across ${desiredReplicas} replica(s)): verify scale-to-zero or spot nodes to protect credits.`,
    );
  }

  return {
    qosClass,
    oomKilledRisk,
    exitCode,
    cpuThrottlingRisk,
    desiredReplicas,
    totalRequestedVcpu,
    totalRequestedMemGb,
    totalGpuCount,
    monthlyAutopilotUsd,
    monthlyStandardUsd,
    monthlySelectedUsd,
    notes,
  };
}

// ============================================================================
// 9. Database Sharding, Consistent Hashing, Quorums & Backup RPO/RTO Sizing
// ============================================================================

export interface ShardingReplicationInput {
  totalDatasetTb: number;
  shardCount: number;
  readQps: number;
  readReplicas: number;
  replicationFactorN: number;
  writeQuorumW: number;
  readQuorumR: number;
  walArchiveIntervalMin: number;
}

export interface ShardingReplicationResult {
  perShardStorageGb: number;
  consistentHashMovedPct: number;
  naiveModuloMovedPct: number;
  readQpsPerReplica: number;
  stronglyConsistentQuorum: boolean;
  rpoMinutes: number;
  rtoMinutesEstimate: number;
  tierLabel: 'Mission-Critical HA' | 'Standard Warm Standby' | 'Cold Snapshot Only';
  notes: string[];
}

export function calcShardingReplicationSizing(
  input: ShardingReplicationInput,
): ShardingReplicationResult {
  const datasetTb = Math.max(0.1, input.totalDatasetTb);
  const shards = Math.max(1, Math.floor(input.shardCount));
  const readQps = Math.max(0, input.readQps);
  const readReplicas = Math.max(1, Math.floor(input.readReplicas));
  const rfN = Math.max(1, Math.floor(input.replicationFactorN));
  const wQ = Math.max(1, Math.min(rfN, Math.floor(input.writeQuorumW)));
  const rQ = Math.max(1, Math.min(rfN, Math.floor(input.readQuorumR)));
  const walMin = Math.max(0, Math.floor(input.walArchiveIntervalMin));

  const perShardStorageGb = round2((datasetTb * 1024) / shards);
  const consistentHashMovedPct = round2((1 / (shards + 1)) * 100);
  const naiveModuloMovedPct = round2((shards / (shards + 1)) * 100);
  const readQpsPerReplica = round2(readQps / readReplicas);
  const stronglyConsistentQuorum = wQ + rQ > rfN;

  const rpoMinutes = walMin;
  const rtoMinutesEstimate = round2(
    walMin === 0 ? 1 : walMin <= 5 ? 5 : Math.min(180, 15 + datasetTb * 8),
  );
  const tierLabel =
    walMin <= 1 && readReplicas >= 2
      ? 'Mission-Critical HA'
      : walMin <= 15
        ? 'Standard Warm Standby'
        : 'Cold Snapshot Only';

  const notes: string[] = [
    `Adding 1 shard moves ${consistentHashMovedPct}% of keys with consistent hashing vs ${naiveModuloMovedPct}% under hash(key) % N.`,
  ];

  if (stronglyConsistentQuorum) {
    notes.push(
      `Quorum W (${wQ}) + R (${rQ}) = ${wQ + rQ} > N (${rfN}): reads intersect at least one replica with the newest write.`,
    );
  } else {
    notes.push(
      `Eventual consistency warning: W (${wQ}) + R (${rQ}) = ${wQ + rQ} <= N (${rfN}) — stale reads possible during replica lag.`,
    );
  }

  if (walMin > 15) {
    notes.push(
      `RPO=${rpoMinutes} min exceeds 15 min: stream continuous WAL archives to GCS for near-zero data loss.`,
    );
  }

  return {
    perShardStorageGb,
    consistentHashMovedPct,
    naiveModuloMovedPct,
    readQpsPerReplica,
    stronglyConsistentQuorum,
    rpoMinutes,
    rtoMinutesEstimate,
    tierLabel,
    notes,
  };
}
