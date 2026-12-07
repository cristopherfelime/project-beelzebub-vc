import type { FormulaId } from '../curriculum/types';
import type { MathEquationSpec } from './mathAstEngine';

export const FORMULA_EQUATION_SPECS: Record<FormulaId, MathEquationSpec> = {
  'bigquery-scan-cost': {
    expression:
      'Billable_TB = max(0, (Table_TB * (Sel_Cols / Total_Cols) * (Part_Days / 365) * Queries) - 1)',
    variables: {
      Table_TB: { symbol: 'Table', label: 'Table size', unit: 'TB' },
      Sel_Cols: { symbol: 'C_sel', label: 'Selected columns', unit: 'cols' },
      Total_Cols: { symbol: 'C_tot', label: 'Total columns', unit: 'cols' },
      Part_Days: { symbol: 'D_part', label: 'Partition days queried', unit: 'd' },
      Queries: { symbol: 'Q', label: 'Monthly queries', unit: 'queries' },
    },
  },
  'kv-cache-memory': {
    expression:
      'KV_GB = (2 * Layers * KV_Heads * Head_Dim * Context_Len * Batch * Bytes_Per_Elem) / 1024^3',
    variables: {
      Layers: { symbol: 'L', label: 'Transformer layers', unit: 'layers' },
      KV_Heads: { symbol: 'n_kv', label: 'KV attention heads', unit: 'heads' },
      Head_Dim: { symbol: 'd_head', label: 'Head dimension', unit: 'dim' },
      Context_Len: { symbol: 'T', label: 'Context sequence length', unit: 'tok' },
      Batch: { symbol: 'B', label: 'Concurrent batch size', unit: 'reqs' },
      Bytes_Per_Elem: { symbol: 'b_elem', label: 'KV element precision', unit: 'B' },
    },
  },
  'littles-law-queue': {
    expression:
      'rho = lambda / (Workers * Worker_Rate)  |  L = lambda * W',
    variables: {
      lambda: { symbol: 'λ', label: 'Arrival rate', unit: 'req/s' },
      Workers: { symbol: 'N_w', label: 'Consumer workers', unit: 'workers' },
      Worker_Rate: { symbol: 'μ', label: 'Per-worker service rate', unit: 'req/s' },
      W: { symbol: 'W_tot', label: 'End-to-end wait time', unit: 's' },
    },
  },
  'pr-threshold-matrix': {
    expression:
      'F1 = (2 * P * R) / (P + R)  |  Cost = FP * Cost_FP + FN * Cost_FN',
    variables: {
      P: { symbol: 'P', label: 'Precision at threshold', unit: '' },
      R: { symbol: 'R', label: 'Recall at threshold', unit: '' },
      FP: { symbol: 'FP', label: 'False positives', unit: 'alerts' },
      Cost_FP: { symbol: 'C_FP', label: 'False positive unit cost', unit: 'USD' },
      FN: { symbol: 'FN', label: 'False negatives', unit: 'misses' },
      Cost_FN: { symbol: 'C_FN', label: 'False negative unit cost', unit: 'USD' },
    },
  },
  'spark-shuffle-skew': {
    expression:
      'D_hot = Shuffle_GB * (Skew / (Partitions - 1 + Skew))  |  Salted_Max = D_hot / Salt',
    variables: {
      Shuffle_GB: { symbol: 'D_shuf', label: 'Shuffle volume', unit: 'GB' },
      Skew: { symbol: 'κ', label: 'Hot-key skew multiplier', unit: 'x' },
      Partitions: { symbol: 'P', label: 'Shuffle partitions', unit: 'parts' },
      Salt: { symbol: 's', label: 'Salt fan-out factor', unit: 'buckets' },
    },
  },
  'rrf-hybrid-fusion': {
    expression:
      'RRF = w_dense / (k + Rank_dense) + w_lex / (k + Rank_lex)',
    variables: {
      w_dense: { symbol: 'w_dense', label: 'Dense vector weight', unit: '' },
      w_lex: { symbol: 'w_lex', label: 'Lexical BM25 weight', unit: '' },
      k: { symbol: 'k', label: 'RRF smoothing constant', unit: '' },
      Rank_dense: { symbol: 'r_dense', label: 'Top-hit dense rank', unit: '' },
      Rank_lex: { symbol: 'r_lex', label: 'Top-hit lexical rank', unit: '' },
    },
  },
  'storage-io-scan': {
    expression:
      'Bytes_Read = Raw_GB * Compression * (Cols_Sel / 40) * Row_Selectivity',
    variables: {
      Raw_GB: { symbol: 'D_raw', label: 'Raw dataset size', unit: 'GB' },
      Compression: { symbol: 'c_fmt', label: 'Format compression ratio', unit: 'x' },
      Cols_Sel: { symbol: 'C_sel', label: 'Projected columns', unit: 'cols' },
      Row_Selectivity: { symbol: 'σ_row', label: 'Row-group predicate ratio', unit: '' },
    },
  },
  'k8s-pod-sizing': {
    expression:
      'HPA_Replicas = ceil(2 * (CPU_Pct / 70))  |  Headroom = Mem_Limit - Peak_RAM',
    variables: {
      CPU_Pct: { symbol: 'u_cpu', label: 'Current CPU utilization', unit: '%' },
      Mem_Limit: { symbol: 'M_lim', label: 'Container memory limit', unit: 'MiB' },
      Peak_RAM: { symbol: 'M_peak', label: 'Peak app RSS memory', unit: 'MiB' },
    },
  },
  'sharding-replication-sizing': {
    expression:
      'Consistent_Move = 1 / (S + 1)  |  Quorum_Sum = W + R > N',
    variables: {
      S: { symbol: 'S', label: 'Shard count', unit: 'shards' },
      W: { symbol: 'W', label: 'Write quorum acks', unit: 'acks' },
      R: { symbol: 'R', label: 'Read quorum replies', unit: 'acks' },
      N: { symbol: 'N', label: 'Replication factor', unit: 'nodes' },
    },
  },
};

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
      'D_hot = Shuffle * (Skew / (P - 1 + Skew))  |  Salted Max = D_hot / s + (s > 1 ? D_cold / P : 0)',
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
  creditBudgetUsd?: number;
}

export interface BigQueryScanResult {
  unoptimizedTbPerQuery: number;
  optimizedTbPerQuery: number;
  effectiveTbPerQuery: number;
  unoptimizedMonthlyTb: number;
  monthlyScannedTb: number;
  freeTierTb: number;
  billableTb: number;
  monthlyCostUsd: number;
  unoptimizedMonthlyCostUsd: number;
  savingsPct: number;
  creditBudgetUsd: number;
  burnPctOf300: number;
  budgetBurnPct: number;
  creditRunwayMonths: number | null;
  creditRunwayDays: number | null;
}

export function calcBigQueryScanCost(input: BigQueryScanInput): BigQueryScanResult {
  const safeFinite = (val: number | undefined, fallback: number): number =>
    val !== undefined && Number.isFinite(val) ? val : fallback;

  const tableTb = Math.max(0.01, safeFinite(input.tableSizeTb, 0.01));
  const totalCols = Math.max(1, Math.floor(safeFinite(input.totalColumns, 1)));
  const safeSelectedCols = Math.max(
    1,
    Math.min(totalCols, Math.floor(safeFinite(input.selectedColumns, 1))),
  );
  const selectedCols = input.selectStar ? totalCols : safeSelectedCols;
  const totalDays = Math.max(1, Math.floor(safeFinite(input.partitionDaysTotal, 1)));
  const safeQueriedDays = Math.max(
    1,
    Math.min(totalDays, Math.floor(safeFinite(input.partitionDaysQueried, 1))),
  );
  const queriedDays = input.partitionFilterApplied ? safeQueriedDays : totalDays;
  const queries = Math.max(1, Math.floor(safeFinite(input.queriesPerMonth, 1)));
  const creditBudgetUsd = Math.max(1, safeFinite(input.creditBudgetUsd, 300));
  const freeTierTb = 1;
  const pricePerTb = 6.25;

  const colRatio = selectedCols / totalCols;
  const partitionRatio = queriedDays / totalDays;

  const effectiveTbPerQueryRaw = tableTb * colRatio * partitionRatio;
  const unoptimizedTbPerQuery = round4(tableTb);
  const optimizedColRatio = safeSelectedCols / totalCols;
  const optimizedPartRatio = safeQueriedDays / totalDays;
  const optimizedTbPerQuery = round4(tableTb * optimizedColRatio * optimizedPartRatio);
  const effectiveTbPerQuery = round4(effectiveTbPerQueryRaw);

  const monthlyScannedTbRaw = effectiveTbPerQueryRaw * queries;
  const monthlyScannedTb = round2(monthlyScannedTbRaw);
  const billableTbRaw = Math.max(0, monthlyScannedTbRaw - freeTierTb);
  const billableTb = round2(billableTbRaw);
  const monthlyCostUsd = round2(billableTbRaw * pricePerTb);

  const unoptimizedMonthlyTbRaw = tableTb * queries;
  const unoptimizedMonthlyTb = round2(unoptimizedMonthlyTbRaw);
  const unoptimizedMonthlyCostUsd = round2(Math.max(0, unoptimizedMonthlyTbRaw - freeTierTb) * pricePerTb);

  const savingsPct =
    unoptimizedMonthlyTbRaw > 0
      ? round2(((unoptimizedMonthlyTbRaw - monthlyScannedTbRaw) / unoptimizedMonthlyTbRaw) * 100)
      : 0;

  const burnPctOf300 = round2((monthlyCostUsd / 300) * 100);
  const budgetBurnPct = round2((monthlyCostUsd / creditBudgetUsd) * 100);
  const creditRunwayMonths = monthlyCostUsd <= 0 ? null : round2(creditBudgetUsd / monthlyCostUsd);
  const creditRunwayDays =
    monthlyCostUsd <= 0 ? null : Math.round((creditBudgetUsd / monthlyCostUsd) * 30);

  return {
    unoptimizedTbPerQuery,
    optimizedTbPerQuery,
    effectiveTbPerQuery,
    unoptimizedMonthlyTb,
    monthlyScannedTb,
    freeTierTb,
    billableTb,
    monthlyCostUsd,
    unoptimizedMonthlyCostUsd,
    savingsPct,
    creditBudgetUsd,
    burnPctOf300,
    budgetBurnPct,
    creditRunwayMonths,
    creditRunwayDays,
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
  queryHeads?: number;
  targetGpuVramGb?: number;
  modelWeightsGb?: number;
}

export interface KvCacheResult {
  bytesPerToken: number;
  kvPerSequenceMb: number;
  totalKvGb: number;
  modelWeightsGb: number;
  cudaOverheadGb: number;
  totalVramGb: number;
  mhaBaselineKvGb: number;
  gqaSavingsPct: number;
  maxSequencesInTargetGpu: number;
  fitsRtx4070_8Gb: boolean;
  fitsVertexL4_24Gb: boolean;
}

export function calcKvCacheMemory(input: KvCacheInput): KvCacheResult {
  const layers = Math.max(1, Math.floor(input.layers));
  const kvHeads = Math.max(1, Math.floor(input.kvHeads));
  const headDim = Math.max(16, Math.floor(input.headDim));
  const contextLen = Math.max(1, Math.floor(input.contextLength));
  const batch = Math.max(1, Math.floor(input.batchSize));
  const dtypeBytes = input.kvDtypeBytes;
  const targetGpuVramGb = Math.max(4, input.targetGpuVramGb ?? 24);
  const modelWeightsGb = round2(Math.max(0, input.modelWeightsGb ?? 14));
  const cudaOverheadGb = 0.8;

  const bytesPerToken = 2 * layers * kvHeads * headDim * dtypeBytes;
  const bytesPerSeq = bytesPerToken * contextLen;
  const kvPerSequenceMb = round2(bytesPerSeq / (1024 * 1024));
  const actualKvBytes = bytesPerSeq * batch;
  const totalKvGb = round2(actualKvBytes / 1024 ** 3);
  const totalVramGb = round2(modelWeightsGb + totalKvGb + cudaOverheadGb);

  // Baseline MHA uses explicit queryHeads when provided (default 32) in FP16 (2 bytes)
  const rawQueryHeads =
    input.queryHeads !== undefined && Number.isFinite(input.queryHeads) && input.queryHeads > 0
      ? Math.floor(input.queryHeads)
      : 32;
  const mhaHeads = Math.max(kvHeads, rawQueryHeads);
  const mhaBytes = 2 * layers * mhaHeads * headDim * contextLen * batch * 2;
  const mhaBaselineKvGb = round2(mhaBytes / 1024 ** 3);
  const gqaSavingsPct =
    mhaBytes > 0
      ? round2(((mhaBytes - actualKvBytes) / mhaBytes) * 100)
      : 0;

  const kvPerSeqGb = bytesPerSeq / 1024 ** 3;
  const availableForKvGb = Math.max(0, targetGpuVramGb - modelWeightsGb - cudaOverheadGb);
  const maxSequencesInTargetGpu =
    kvPerSeqGb > 0 ? Math.floor(availableForKvGb / kvPerSeqGb) : 0;

  return {
    bytesPerToken,
    kvPerSequenceMb,
    totalKvGb,
    modelWeightsGb,
    cudaOverheadGb,
    totalVramGb,
    mhaBaselineKvGb,
    gqaSavingsPct,
    maxSequencesInTargetGpu,
    fitsRtx4070_8Gb: totalVramGb <= 8,
    fitsVertexL4_24Gb: totalVramGb <= 24,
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
  microBatchSize?: number;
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
  queueDelayMs: number | null;
  batchWaitMs: number;
  totalWaitMs: number | null;
}

export function calcLittlesLawQueue(input: LittlesLawInput): LittlesLawResult {
  const lambda = Math.max(0, input.arrivalRatePerSec);
  const avgLatencySec = Math.max(0.001, input.serviceTimeMs / 1000);
  const workers = Math.max(1, Math.floor(input.workerCount));
  const microBatch = Math.max(1, Math.floor(input.microBatchSize ?? 1));
  const singleWorkerCap =
    input.maxCapacityPerWorkerPerSec !== undefined && input.maxCapacityPerWorkerPerSec > 0
      ? input.maxCapacityPerWorkerPerSec
      : 1 / avgLatencySec;
  const totalCap = workers * singleWorkerCap;
  const rho = totalCap > 0 ? lambda / totalCap : Infinity;
  const isUnstable = rho >= 1;

  const lagGrowthPerSec = isUnstable ? round2(lambda - totalCap) : 0;
  const recommendedWorkers = Math.max(
    1,
    Math.ceil((lambda * 1.25) / Math.max(0.0001, singleWorkerCap)),
  );

  const serviceMs = avgLatencySec * 1000;
  let queueDelayMs: number | null = null;
  if (!isUnstable) {
    if (lambda <= 0 || rho <= 0) {
      queueDelayMs = 0;
    } else {
      // Overflow-proof Erlang-B recursion -> Erlang-C waiting probability across c = workers
      const offeredLoadA = workers * rho;
      let erlangB = 1;
      for (let k = 1; k <= workers; k += 1) {
        erlangB = (offeredLoadA * erlangB) / (k + offeredLoadA * erlangB);
      }
      const erlangC = erlangB / Math.max(1e-9, 1 - rho * (1 - erlangB));
      queueDelayMs = round2((erlangC / (totalCap * Math.max(1e-9, 1 - rho))) * 1000);
    }
  }

  const batchWaitMs =
    lambda <= 0 || microBatch <= 1 ? 0 : round2(((microBatch - 1) / (2 * lambda)) * 1000);
  const totalWaitMs =
    queueDelayMs === null ? null : round2(serviceMs + queueDelayMs + batchWaitMs);
  const wipItemsL =
    totalWaitMs === null ? null : round2(lambda * (totalWaitMs / 1000));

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
    queueDelayMs,
    batchWaitMs,
    totalWaitMs,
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
  positives: number;
  negatives: number;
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
  accuracyTrapTriggered: boolean;
}

export function calcPrThresholdMatrix(input: PrThresholdInput): PrThresholdResult {
  const total = Math.max(10, Math.floor(input.totalSamples));
  const posRate = Math.max(0.001, Math.min(0.95, input.positiveRatePct / 100));
  const threshold = Math.max(0.05, Math.min(0.95, input.threshold));

  const positives = Math.max(1, Math.min(total, Math.round(total * posRate)));
  const negatives = Math.max(0, total - positives);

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
  const accuracyTrapTriggered = input.positiveRatePct <= 5 && recall < 0.4 && accuracy >= 0.93;

  return {
    threshold: round2(threshold),
    positives,
    negatives,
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
    accuracyTrapTriggered,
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
  avgPartitionMb: number;
  maxPartitionMb: number;
  stragglerSlowdownX: number;
  spillRiskMb: number;
  idleExecutorWastePct: number;
  partitionSizesMb: number[];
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
  const s = Math.min(salt, partitions);

  let hotPartRaw: number;
  let coldPartRaw: number;
  if (rawSkew <= 1) {
    hotPartRaw = shuffleMb / partitions;
    coldPartRaw = hotPartRaw;
  } else {
    const dHot = shuffleMb * (rawSkew / (partitions - 1 + rawSkew));
    const dCold = shuffleMb - dHot;
    if (s === 1) {
      hotPartRaw = dHot;
      coldPartRaw = dCold / Math.max(1, partitions - 1);
    } else {
      coldPartRaw = dCold / partitions;
      hotPartRaw = coldPartRaw + dHot / s;
    }
  }

  const fullPartitions = Array.from({ length: partitions }, (_, idx) =>
    idx < s ? hotPartRaw : coldPartRaw,
  ).sort((a, b) => a - b);
  const mid = Math.floor(fullPartitions.length / 2);
  const rawMedianMb =
    fullPartitions.length % 2 === 1
      ? fullPartitions[mid]
      : (fullPartitions[mid - 1] + fullPartitions[mid]) / 2;

  const maxPartitionMb = round2(hotPartRaw);
  const medianPartitionMb = round2(rawMedianMb);
  const avgPartitionMb = round2(shuffleMb / partitions);
  const stragglerSlowdownX = round2(
    medianPartitionMb > 0 ? maxPartitionMb / medianPartitionMb : 1,
  );

  // Spark execution memory is roughly 30% of total executor RAM
  const executionMemPerTaskMb = executorRamMb * 0.3;
  const spillRiskMb = round2(Math.max(0, maxPartitionMb - executionMemPerTaskMb));
  const idleExecutorWastePct =
    maxPartitionMb > 0
      ? Math.max(0, Math.round((1 - avgPartitionMb / maxPartitionMb) * 100))
      : 0;

  const sampleBars = Math.min(partitions, 24);
  const saltedBars = Math.min(sampleBars, s);
  const partitionSizesMb = Array.from({ length: sampleBars }, (_, idx) =>
    round2(idx < saltedBars ? hotPartRaw : coldPartRaw),
  );

  let oomRisk: SparkShuffleSkewResult['oomRisk'] = 'low';
  if (maxPartitionMb > executionMemPerTaskMb * 1.8) {
    oomRisk = 'oom';
  } else if (spillRiskMb > 0) {
    oomRisk = 'spill';
  }

  return {
    shuffleGb: round2(shuffleMb / 1024),
    medianPartitionMb,
    avgPartitionMb,
    maxPartitionMb,
    stragglerSlowdownX,
    spillRiskMb,
    idleExecutorWastePct,
    partitionSizesMb,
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
  maxRrfScore: number;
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
    maxRrfScore: topScore,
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
  executionMode?: 'streaming' | 'eager';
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
  executionMode: 'streaming' | 'eager';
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
  const executionMode = input.executionMode ?? 'streaming';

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

  // 2. Polars Lazy (streaming out-of-core vs eager .collect() materialization)
  const polarsScanGb = round2(
    executionMode === 'eager'
      ? isParquet
        ? parquetSizeGb
        : rawGb
      : isParquet
        ? projectedPrunedParquetGb
        : rawGb * 0.85,
  );
  const polarsStreamingWorkingSet = isParquet ? projectedPrunedParquetGb : rawGb * colRatio * 0.9;
  const polarsPeakRamGb = round2(
    executionMode === 'eager'
      ? (isParquet ? parquetSizeGb : rawGb) * 1.9
      : polarsStreamingWorkingSet * 0.45 + 0.35,
  );
  const polarsWillOom = polarsPeakRamGb > ramGb;
  const polarsSec = round2(
    (isParquet ? polarsScanGb * 0.45 + 0.15 : rawGb * 1.8) + (polarsWillOom ? 45 : 0),
  );

  // 3. DuckDB (vectorized out-of-core spilling vs eager .fetchall() Python RAM materialization)
  const duckdbScanGb = round2(isParquet ? projectedPrunedParquetGb : rawGb * 0.9);
  const duckdbStreamingWorkingSet = isParquet ? projectedPrunedParquetGb : rawGb * colRatio * 0.9;
  const duckdbPeakRamGb = round2(
    executionMode === 'eager'
      ? isParquet
        ? projectedPrunedParquetGb * 12 + 0.4
        : rawGb * 1.6
      : duckdbStreamingWorkingSet * 0.38 + 0.3,
  );
  const duckdbWillOom = duckdbPeakRamGb > ramGb;
  const duckdbSec = round2(
    (executionMode === 'eager'
      ? isParquet
        ? duckdbScanGb * 0.9 + 0.25
        : rawGb * 1.9
      : isParquet
        ? duckdbScanGb * 0.4 + 0.12
        : rawGb * 1.9) + (duckdbWillOom ? 40 : 0),
  );

  // 4. Spark (per-executor working set vs availableRamGb; JVM startup/shuffle tax ~6.5s)
  const sparkScanGb = round2(isParquet ? projectedPrunedParquetGb : rawGb);
  const sparkPeakRamGb = round2(Math.max(1.8, sparkScanGb * 0.75 + 1.2));
  const sparkWillOom = sparkPeakRamGb > ramGb;
  const sparkSec = round2(
    6.5 + (isParquet ? sparkScanGb * 0.32 : rawGb * 1.25) + (sparkWillOom ? 35 : 0),
  );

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
      label:
        executionMode === 'eager'
          ? 'Polars (Eager .collect() Materialization)'
          : 'Polars LazyFrame (Rust Streaming)',
      bytesScannedGb: polarsScanGb,
      peakRamGb: polarsPeakRamGb,
      willOom: polarsWillOom,
      estimatedSeconds: polarsSec,
      note:
        executionMode === 'eager'
          ? 'Naive eager .collect() without streaming engine materializes full buffers in RAM and risks Exit 137 OOM.'
          : isParquet
            ? 'Applies projection + predicate pushdown directly on Parquet row groups.'
            : 'Streams CSV in multi-threaded Arrow batches, cutting peak RAM.',
    },
    {
      engine: 'duckdb',
      label:
        executionMode === 'eager'
          ? 'DuckDB (Eager .fetchall() Materialization)'
          : 'DuckDB (Vectorized Out-of-Core)',
      bytesScannedGb: duckdbScanGb,
      peakRamGb: duckdbPeakRamGb,
      willOom: duckdbWillOom,
      estimatedSeconds: duckdbSec,
      note:
        executionMode === 'eager'
          ? 'Parquet zonemaps still prune I/O, but pulling results via .fetchall() inflates Python objects in RAM and risks OOM.'
          : isParquet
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
      note: 'Pays ~6.5s JVM/Catalyst/executor overhead; spills or OOMs if per-executor RAM exceeds available node budget.',
    },
  ];

  const viable = benchmarks.filter((b) => !b.willOom);
  const fastest = [...(viable.length > 0 ? viable : benchmarks)].sort(
    (a, b) => a.estimatedSeconds - b.estimatedSeconds,
  )[0];

  const csvRefSec = executionMode === 'eager' ? rawGb * 1.9 : rawGb * 1.8;
  const parquetRefSec =
    executionMode === 'eager'
      ? Math.max(
          0.05,
          Math.min(parquetSizeGb * 0.45 + 0.15, projectedPrunedParquetGb * 0.9 + 0.25),
        )
      : Math.max(0.05, projectedPrunedParquetGb * 0.4 + 0.12);
  const parquetSpeedupVsCsv = round2(csvRefSec / parquetRefSec);

  return {
    format: input.format,
    executionMode,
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
  hpaBlocked: boolean;
  effectiveCpuRequestMillicores: number;
  effectiveMemoryRequestMiB: number;
  effectiveMemoryLimitMiB: number;
  memoryHeadroomMiB: number;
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
  const rawCpuReq = Math.max(0, Math.floor(input.cpuRequestMillicores));
  const cpuLim = Math.max(0, Math.floor(input.cpuLimitMillicores));
  const rawMemReq = Math.max(0, Math.floor(input.memoryRequestMiB));
  const memLim = Math.max(0, Math.floor(input.memoryLimitMiB));
  const peakMem = Math.max(1, Math.floor(input.peakAppMemoryMiB));

  // K8s defaults requests to limits when limits are set and requests are omitted (0)
  const cpuReq = rawCpuReq === 0 && cpuLim > 0 ? cpuLim : rawCpuReq;
  const memReq = rawMemReq === 0 && memLim > 0 ? memLim : rawMemReq;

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

  const effectiveMemoryLimitMiB = memLim > 0 ? Math.max(memReq, memLim) : 0;
  const oomKilledRisk = effectiveMemoryLimitMiB > 0 && peakMem > effectiveMemoryLimitMiB;
  const exitCode: 0 | 137 = oomKilledRisk ? 137 : 0;
  const memoryHeadroomMiB =
    effectiveMemoryLimitMiB > 0 ? effectiveMemoryLimitMiB - peakMem : 0;
  const cpuThrottlingRisk = cpuLim > 0 && cpuLim <= cpuReq * 1.1;

  const minRep = Math.max(1, Math.floor(input.minReplicas));
  const maxRep = Math.max(minRep, Math.floor(input.maxReplicas));
  const currRep = Math.max(1, Math.floor(input.currentReplicas));
  const currCpu = Math.max(0, input.currentCpuUtilizationPct);
  const targetCpu = Math.max(1, input.targetCpuUtilizationPct);

  const hpaBlocked = cpuReq === 0;
  const rawDesired = Math.ceil(currRep * (currCpu / targetCpu));
  const desiredReplicas = hpaBlocked
    ? currRep
    : Math.max(minRep, Math.min(maxRep, rawDesired));

  const actualCpuPerPodCores = cpuReq / 1000;
  const actualMemPerPodGb = memReq / 1024;
  const gpuPerPod = Math.max(0, Math.floor(input.gpuPerPod ?? 0));

  const totalRequestedVcpu = round2(actualCpuPerPodCores * desiredReplicas);
  const totalRequestedMemGb = round2(actualMemPerPodGb * desiredReplicas);
  const totalGpuCount = gpuPerPod * desiredReplicas;

  const autopilotCpuPerPod = Math.max(0.25, actualCpuPerPodCores);
  const autopilotMemPerPod = Math.max(0.5, actualMemPerPodGb);

  const monthlyHours = Math.min(24, Math.max(0, input.hoursPerDay)) * 30;
  const gpuHourly = 0.72; // L4-class GPU hourly benchmark

  const monthlyAutopilotUsd = round2(
    monthlyHours *
      (autopilotCpuPerPod * desiredReplicas * 0.0445 +
        autopilotMemPerPod * desiredReplicas * 0.0049 +
        totalGpuCount * gpuHourly),
  );
  const monthlyStandardUsd = round2(
    monthlyHours *
      (actualCpuPerPodCores * desiredReplicas * 0.033 +
        actualMemPerPodGb * desiredReplicas * 0.004 +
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

  if (hpaBlocked) {
    notes.push(
      'HPA disabled: CPU-based HorizontalPodAutoscaler cannot compute utilization when effective requests.cpu == 0; replicas frozen at currentReplicas.',
    );
  }

  if (oomKilledRisk) {
    notes.push(
      `OOMKilled (Exit 137): peak app RSS (${peakMem} MiB) exceeds memory limit (${effectiveMemoryLimitMiB} MiB); kernel cgroup killer terminates container.`,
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
    hpaBlocked,
    effectiveCpuRequestMillicores: cpuReq,
    effectiveMemoryRequestMiB: memReq,
    effectiveMemoryLimitMiB,
    memoryHeadroomMiB,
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
  const walReplayMin = walMin * (0.4 + Math.min(2.0, datasetTb * 0.08));
  const snapshotRestoreMin =
    walMin > 15 ? Math.min(120, ((walMin - 15) / 45) * (datasetTb * 4)) : 0;
  const rtoMinutesEstimate = round2(
    Math.min(180, 1 + walReplayMin + snapshotRestoreMin),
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

// Convenient short aliases matching architectural naming across UI visualizers
export const calcLittlesLaw = calcLittlesLawQueue;
export const calcPrThresholdMetrics = calcPrThresholdMatrix;
export const calcSparkSkew = calcSparkShuffleSkew;
export const calcRrfFusion = calcRrfHybridFusion;
export const calcShardingReplication = calcShardingReplicationSizing;
