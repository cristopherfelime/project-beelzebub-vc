import { describe, it, expect } from 'vitest';
import {
  DEFAULT_RRF_CANDIDATES,
  FORMULA_EQUATION_SPECS,
  FORMULA_METADATA,
  calcBigQueryScanCost,
  calcK8sPodSizing,
  calcKvCacheMemory,
  calcLittlesLawQueue,
  calcPrThresholdMatrix,
  calcRrfHybridFusion,
  calcShardingReplicationSizing,
  calcSparkShuffleSkew,
  calcStorageIoScan,
} from '../engines/formulaEngine';
import type { FormulaId } from '../curriculum/types';

const ALL_FORMULA_IDS: FormulaId[] = [
  'bigquery-scan-cost',
  'kv-cache-memory',
  'littles-law-queue',
  'pr-threshold-matrix',
  'spark-shuffle-skew',
  'rrf-hybrid-fusion',
  'storage-io-scan',
  'k8s-pod-sizing',
  'sharding-replication-sizing',
];

describe('formulaEngine all 9 interactive formula calculators', () => {
  it('provides metadata for every FormulaId', () => {
    for (const id of ALL_FORMULA_IDS) {
      expect(FORMULA_METADATA[id]).toBeDefined();
      expect(FORMULA_METADATA[id].title.length).toBeGreaterThan(3);
      expect(FORMULA_METADATA[id].expression.length).toBeGreaterThan(3);
      expect(FORMULA_METADATA[id].summary.length).toBeGreaterThan(10);
    }
  });

  it('computes BigQuery columnar projection + partition pruning savings accurately', () => {
    const unoptimized = calcBigQueryScanCost({
      tableSizeTb: 1,
      totalColumns: 30,
      selectedColumns: 3,
      selectStar: true,
      partitionDaysTotal: 365,
      partitionDaysQueried: 7,
      partitionFilterApplied: false,
      queriesPerMonth: 5,
    });
    expect(unoptimized.monthlyScannedTb).toBe(5);
    expect(unoptimized.billableTb).toBe(4);
    expect(unoptimized.monthlyCostUsd).toBe(25);
    expect(unoptimized.creditRunwayMonths).toBe(12);

    const pruned = calcBigQueryScanCost({
      tableSizeTb: 1,
      totalColumns: 30,
      selectedColumns: 3,
      selectStar: false,
      partitionDaysTotal: 365,
      partitionDaysQueried: 7,
      partitionFilterApplied: true,
      queriesPerMonth: 5,
    });
    expect(pruned.monthlyScannedTb).toBeLessThan(1);
    expect(pruned.billableTb).toBe(0);
    expect(pruned.monthlyCostUsd).toBe(0);
    expect(pruned.creditRunwayMonths).toBeNull();
    expect(pruned.savingsPct).toBeGreaterThan(95);

    const microUnder = calcBigQueryScanCost({
      tableSizeTb: 2,
      totalColumns: 20,
      selectedColumns: 20,
      selectStar: true,
      partitionDaysTotal: 30,
      partitionDaysQueried: 30,
      partitionFilterApplied: false,
      queriesPerMonth: 1,
      creditBudgetUsd: 10,
    });
    expect(microUnder.billableTb).toBe(1);
    expect(microUnder.monthlyCostUsd).toBe(6.25);
    expect(microUnder.creditBudgetUsd).toBe(10);
    expect(microUnder.budgetBurnPct).toBe(62.5);
    expect(microUnder.burnPctOf300).toBe(2.08);
    expect(microUnder.creditRunwayMonths).toBe(1.6);
    expect(microUnder.creditRunwayDays).toBe(48);

    const microOver = calcBigQueryScanCost({
      tableSizeTb: 1,
      totalColumns: 30,
      selectedColumns: 30,
      selectStar: true,
      partitionDaysTotal: 365,
      partitionDaysQueried: 7,
      partitionFilterApplied: false,
      queriesPerMonth: 5,
      creditBudgetUsd: 10,
    });
    expect(microOver.monthlyCostUsd).toBe(25);
    expect(microOver.creditBudgetUsd).toBe(10);
    expect(microOver.budgetBurnPct).toBe(250);
    expect(microOver.creditRunwayMonths).toBe(0.4);
    expect(microOver.creditRunwayDays).toBe(12);
  });

  it('guards calcBigQueryScanCost against NaN, Infinity, and negative inputs', () => {
    const guarded = calcBigQueryScanCost({
      tableSizeTb: Number.NaN,
      totalColumns: Number.POSITIVE_INFINITY,
      selectedColumns: Number.NEGATIVE_INFINITY,
      selectStar: false,
      partitionDaysTotal: Number.NaN,
      partitionDaysQueried: Number.POSITIVE_INFINITY,
      partitionFilterApplied: true,
      queriesPerMonth: Number.NaN,
      creditBudgetUsd: Number.NaN,
    });
    expect(Number.isFinite(guarded.unoptimizedTbPerQuery)).toBe(true);
    expect(Number.isFinite(guarded.optimizedTbPerQuery)).toBe(true);
    expect(Number.isFinite(guarded.effectiveTbPerQuery)).toBe(true);
    expect(Number.isFinite(guarded.monthlyScannedTb)).toBe(true);
    expect(Number.isFinite(guarded.billableTb)).toBe(true);
    expect(Number.isFinite(guarded.monthlyCostUsd)).toBe(true);
    expect(Number.isFinite(guarded.savingsPct)).toBe(true);
    expect(guarded.creditBudgetUsd).toBe(300);
    expect(guarded.creditRunwayMonths).toBeNull();
    expect(guarded.creditRunwayDays).toBeNull();
  });

  it('aligns kv-cache-memory equation spec denominator with binary GiB (1024^3)', () => {
    expect(FORMULA_EQUATION_SPECS['kv-cache-memory'].expression).toContain('/ 1024^3');
    expect(FORMULA_EQUATION_SPECS['kv-cache-memory'].expression).not.toContain('/ 1e9');
  });

  it('computes Transformer KV-Cache memory with GQA and FP8 quantization scaling', () => {
    const fp16 = calcKvCacheMemory({
      layers: 32,
      kvHeads: 8,
      headDim: 128,
      contextLength: 4096,
      batchSize: 1,
      kvDtypeBytes: 2,
      targetGpuVramGb: 24,
      modelWeightsGb: 14,
    });
    expect(fp16.bytesPerToken).toBe(2 * 32 * 8 * 128 * 2);
    expect(fp16.kvPerSequenceMb).toBe(512);
    expect(fp16.totalKvGb).toBe(0.5);
    expect(fp16.gqaSavingsPct).toBe(75);
    expect(fp16.maxSequencesInTargetGpu).toBeGreaterThanOrEqual(16);

    const fp8DoubleBatch = calcKvCacheMemory({
      layers: 32,
      kvHeads: 8,
      headDim: 128,
      contextLength: 4096,
      batchSize: 2,
      kvDtypeBytes: 1,
    });
    expect(fp8DoubleBatch.totalKvGb).toBe(0.5);

    const qwenGqa = calcKvCacheMemory({
      layers: 28,
      kvHeads: 4,
      queryHeads: 28,
      headDim: 128,
      contextLength: 4096,
      batchSize: 1,
      kvDtypeBytes: 2,
    });
    expect(qwenGqa.gqaSavingsPct).toBeCloseTo(85.7, 1);
  });

  it("computes Little's Law queue WIP (exact M/M/c Erlang-C) and detects saturation instability", () => {
    const stable = calcLittlesLawQueue({
      arrivalRatePerSec: 100,
      serviceTimeMs: 50,
      workerCount: 10,
    });
    expect(stable.singleWorkerCapacityPerSec).toBe(20);
    expect(stable.totalCapacityPerSec).toBe(200);
    expect(stable.utilizationRho).toBe(0.5);
    expect(stable.isUnstable).toBe(false);
    expect(stable.wipItemsL).toBeCloseTo(5.04, 2);
    expect(stable.lagGrowthPerSec).toBe(0);

    const batched = calcLittlesLawQueue({
      arrivalRatePerSec: 100,
      serviceTimeMs: 50,
      workerCount: 10,
      microBatchSize: 20,
    });
    expect(batched.totalWaitMs).not.toBeNull();
    expect(batched.wipItemsL).toBeCloseTo(100 * (batched.totalWaitMs! / 1000), 1);

    const idle = calcLittlesLawQueue({
      arrivalRatePerSec: 0,
      serviceTimeMs: 50,
      workerCount: 4,
      microBatchSize: 16,
    });
    expect(idle.batchWaitMs).toBe(0);

    const overloaded = calcLittlesLawQueue({
      arrivalRatePerSec: 250,
      serviceTimeMs: 50,
      workerCount: 10,
    });
    expect(overloaded.isUnstable).toBe(true);
    expect(overloaded.wipItemsL).toBeNull();
    expect(overloaded.lagGrowthPerSec).toBe(50);
    expect(overloaded.recommendedWorkers).toBe(16);
  });

  it('computes imbalanced Precision-Recall & asymmetric cost matrix', () => {
    const lowThresh = calcPrThresholdMatrix({
      totalSamples: 10_000,
      positiveRatePct: 2,
      threshold: 0.2,
      falsePositiveCostUsd: 5,
      falseNegativeCostUsd: 200,
    });
    const highThresh = calcPrThresholdMatrix({
      totalSamples: 10_000,
      positiveRatePct: 2,
      threshold: 0.85,
      falsePositiveCostUsd: 5,
      falseNegativeCostUsd: 200,
    });

    expect(lowThresh.alwaysNegativeAccuracy).toBe(0.98);
    expect(lowThresh.recall).toBeGreaterThan(highThresh.recall);
    expect(highThresh.precision).toBeGreaterThan(lowThresh.precision);
    expect(lowThresh.expectedCostUsd).toBe(lowThresh.fp * 5 + lowThresh.fn * 200);
  });

  it('computes Spark shuffle reduction and hot-key salt relief', () => {
    const rawGroup = calcSparkShuffleSkew({
      datasetGb: 100,
      partitions: 200,
      skewFactor: 80,
      combineMode: 'groupByKey',
      saltBuckets: 1,
      executorRamGb: 4,
    });
    const saltedReduce = calcSparkShuffleSkew({
      datasetGb: 100,
      partitions: 200,
      skewFactor: 80,
      combineMode: 'reduceByKey',
      saltBuckets: 10,
      executorRamGb: 4,
    });

    expect(rawGroup.shuffleGb).toBe(100);
    expect(saltedReduce.shuffleGb).toBe(20);
    expect(rawGroup.stragglerSlowdownX).toBeGreaterThan(saltedReduce.stragglerSlowdownX);
    expect(rawGroup.maxPartitionMb).toBeGreaterThan(saltedReduce.maxPartitionMb);
    expect(['spill', 'oom']).toContain(rawGroup.oomRisk);

    const fullSalt = calcSparkShuffleSkew({
      datasetGb: 100,
      partitions: 200,
      skewFactor: 80,
      combineMode: 'groupByKey',
      saltBuckets: 200,
      executorRamGb: 4,
    });
    expect(fullSalt.maxPartitionMb).toBeCloseTo(fullSalt.medianPartitionMb, 2);
    expect(fullSalt.maxPartitionMb).toBeCloseTo((100 * 1024) / 200, 1);
    expect(fullSalt.stragglerSlowdownX).toBe(1);
  });

  it('computes Reciprocal Rank Fusion rankings across dense and lexical weights', () => {
    const balanced = calcRrfHybridFusion(DEFAULT_RRF_CANDIDATES, 60, 1, 1);
    expect(balanced.rankings[0].finalRank).toBe(1);
    expect(balanced.winnerId).toBe('doc-retry-policy');

    const lexicalHeavy = calcRrfHybridFusion(DEFAULT_RRF_CANDIDATES, 60, 0.2, 1.5);
    expect(lexicalHeavy.winnerId).toBe('doc-fpx-504');
  });

  it('compares Storage I/O engines across CSV OOM traps and Parquet pushdown', () => {
    const csvRun = calcStorageIoScan({
      rawDatasetGb: 10,
      format: 'csv',
      totalColumns: 30,
      selectedColumns: 3,
      predicateSelectivityPct: 10,
      availableRamGb: 8,
    });
    const pandasCsv = csvRun.benchmarks.find((b) => b.engine === 'pandas')!;
    const polarsCsv = csvRun.benchmarks.find((b) => b.engine === 'polars-lazy')!;
    expect(pandasCsv.willOom).toBe(true);
    expect(polarsCsv.willOom).toBe(false);

    const parquetRun = calcStorageIoScan({
      rawDatasetGb: 10,
      format: 'parquet',
      totalColumns: 30,
      selectedColumns: 3,
      predicateSelectivityPct: 10,
      availableRamGb: 8,
    });
    const duckdbPq = parquetRun.benchmarks.find((b) => b.engine === 'duckdb')!;
    expect(duckdbPq.bytesScannedGb).toBeLessThan(0.5);
    expect(['duckdb', 'polars-lazy']).toContain(parquetRun.recommendedEngine);
    expect(parquetRun.parquetSpeedupVsCsv).toBeGreaterThan(10);

    const eagerCsvRun = calcStorageIoScan({
      rawDatasetGb: 10,
      format: 'csv',
      totalColumns: 30,
      selectedColumns: 3,
      predicateSelectivityPct: 10,
      availableRamGb: 8,
      executionMode: 'eager',
    });
    expect(eagerCsvRun.executionMode).toBe('eager');
    expect(eagerCsvRun.benchmarks.find((b) => b.engine === 'polars-lazy')!.willOom).toBe(true);
    expect(eagerCsvRun.benchmarks.find((b) => b.engine === 'duckdb')!.willOom).toBe(true);

    const extremeStreaming = calcStorageIoScan({
      rawDatasetGb: 120,
      format: 'csv',
      totalColumns: 30,
      selectedColumns: 30,
      predicateSelectivityPct: 100,
      availableRamGb: 2,
      executionMode: 'streaming',
    });
    expect(extremeStreaming.benchmarks.find((b) => b.engine === 'polars-lazy')!.willOom).toBe(true);
    expect(extremeStreaming.benchmarks.find((b) => b.engine === 'duckdb')!.willOom).toBe(true);
  });

  it('computes K8s QoS classes, Exit 137 OOMKilled, HPA scaling & GKE cost', () => {
    const guaranteedOom = calcK8sPodSizing({
      cpuRequestMillicores: 1000,
      cpuLimitMillicores: 1000,
      memoryRequestMiB: 2048,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 2500,
      currentReplicas: 2,
      minReplicas: 1,
      maxReplicas: 10,
      currentCpuUtilizationPct: 140,
      targetCpuUtilizationPct: 70,
      gkeTier: 'autopilot',
      hoursPerDay: 24,
      gpuPerPod: 0,
    });
    expect(guaranteedOom.qosClass).toBe('Guaranteed');
    expect(guaranteedOom.oomKilledRisk).toBe(true);
    expect(guaranteedOom.exitCode).toBe(137);
    expect(guaranteedOom.desiredReplicas).toBe(4);
    expect(guaranteedOom.monthlyAutopilotUsd).toBeGreaterThan(guaranteedOom.monthlyStandardUsd);

    const burstableGpu = calcK8sPodSizing({
      cpuRequestMillicores: 500,
      cpuLimitMillicores: 2000,
      memoryRequestMiB: 1024,
      memoryLimitMiB: 4096,
      peakAppMemoryMiB: 1500,
      currentReplicas: 2,
      minReplicas: 1,
      maxReplicas: 3,
      currentCpuUtilizationPct: 200,
      targetCpuUtilizationPct: 50,
      gkeTier: 'standard',
      hoursPerDay: 12,
      gpuPerPod: 1,
    });
    expect(burstableGpu.qosClass).toBe('Burstable');
    expect(burstableGpu.oomKilledRisk).toBe(false);
    expect(burstableGpu.exitCode).toBe(0);
    expect(burstableGpu.desiredReplicas).toBe(3); // clamped to maxReplicas
    expect(burstableGpu.totalGpuCount).toBe(3);
    expect(burstableGpu.monthlySelectedUsd).toBeGreaterThan(700);

    const bestEffort = calcK8sPodSizing({
      cpuRequestMillicores: 0,
      cpuLimitMillicores: 0,
      memoryRequestMiB: 0,
      memoryLimitMiB: 0,
      peakAppMemoryMiB: 256,
      currentReplicas: 1,
      minReplicas: 1,
      maxReplicas: 2,
      currentCpuUtilizationPct: 10,
      targetCpuUtilizationPct: 70,
      gkeTier: 'autopilot',
      hoursPerDay: 8,
    });
    expect(bestEffort.qosClass).toBe('BestEffort');

    const cpuMismatchBurstable = calcK8sPodSizing({
      cpuRequestMillicores: 500,
      cpuLimitMillicores: 1000,
      memoryRequestMiB: 2048,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 1024,
      currentReplicas: 1,
      minReplicas: 1,
      maxReplicas: 2,
      currentCpuUtilizationPct: 40,
      targetCpuUtilizationPct: 70,
      gkeTier: 'autopilot',
      hoursPerDay: 8,
    });
    expect(cpuMismatchBurstable.qosClass).toBe('Burstable');

    const cpuNoLimitBurstable = calcK8sPodSizing({
      cpuRequestMillicores: 1000,
      cpuLimitMillicores: 0,
      memoryRequestMiB: 2048,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 1024,
      currentReplicas: 1,
      minReplicas: 1,
      maxReplicas: 2,
      currentCpuUtilizationPct: 40,
      targetCpuUtilizationPct: 70,
      gkeTier: 'autopilot',
      hoursPerDay: 8,
    });
    expect(cpuNoLimitBurstable.qosClass).toBe('Burstable');

    const memMismatchBurstable = calcK8sPodSizing({
      cpuRequestMillicores: 1000,
      cpuLimitMillicores: 1000,
      memoryRequestMiB: 1024,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 1024,
      currentReplicas: 1,
      minReplicas: 1,
      maxReplicas: 2,
      currentCpuUtilizationPct: 40,
      targetCpuUtilizationPct: 70,
      gkeTier: 'autopilot',
      hoursPerDay: 8,
    });
    expect(memMismatchBurstable.qosClass).toBe('Burstable');

    const trueGuaranteed = calcK8sPodSizing({
      cpuRequestMillicores: 1000,
      cpuLimitMillicores: 1000,
      memoryRequestMiB: 2048,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 1024,
      currentReplicas: 1,
      minReplicas: 1,
      maxReplicas: 2,
      currentCpuUtilizationPct: 40,
      targetCpuUtilizationPct: 70,
      gkeTier: 'autopilot',
      hoursPerDay: 8,
    });
    expect(trueGuaranteed.qosClass).toBe('Guaranteed');
    expect(trueGuaranteed.hpaBlocked).toBe(false);

    const zeroCpuReqBlocked = calcK8sPodSizing({
      cpuRequestMillicores: 0,
      cpuLimitMillicores: 0,
      memoryRequestMiB: 1024,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 512,
      currentReplicas: 3,
      minReplicas: 1,
      maxReplicas: 10,
      currentCpuUtilizationPct: 95,
      targetCpuUtilizationPct: 50,
      gkeTier: 'standard',
      hoursPerDay: 8,
    });
    expect(zeroCpuReqBlocked.hpaBlocked).toBe(true);
    expect(zeroCpuReqBlocked.desiredReplicas).toBe(3);

    const defaultedFromLimit = calcK8sPodSizing({
      cpuRequestMillicores: 0,
      cpuLimitMillicores: 1000,
      memoryRequestMiB: 1024,
      memoryLimitMiB: 2048,
      peakAppMemoryMiB: 512,
      currentReplicas: 2,
      minReplicas: 1,
      maxReplicas: 10,
      currentCpuUtilizationPct: 100,
      targetCpuUtilizationPct: 50,
      gkeTier: 'standard',
      hoursPerDay: 8,
    });
    expect(defaultedFromLimit.hpaBlocked).toBe(false);
    expect(defaultedFromLimit.desiredReplicas).toBe(4);
    expect(defaultedFromLimit.effectiveCpuRequestMillicores).toBe(1000);
    expect(defaultedFromLimit.effectiveMemoryRequestMiB).toBe(1024);

    const defaultedBothGuaranteed = calcK8sPodSizing({
      cpuRequestMillicores: 0,
      cpuLimitMillicores: 1000,
      memoryRequestMiB: 0,
      memoryLimitMiB: 1024,
      peakAppMemoryMiB: 512,
      currentReplicas: 2,
      minReplicas: 1,
      maxReplicas: 10,
      currentCpuUtilizationPct: 100,
      targetCpuUtilizationPct: 50,
      gkeTier: 'standard',
      hoursPerDay: 8,
    });
    expect(defaultedBothGuaranteed.qosClass).toBe('Guaranteed');
    expect(defaultedBothGuaranteed.effectiveCpuRequestMillicores).toBe(1000);
    expect(defaultedBothGuaranteed.effectiveMemoryRequestMiB).toBe(1024);
    expect(defaultedBothGuaranteed.hpaBlocked).toBe(false);
  });

  it('computes sharding rebalance ratios, leaderless quorum W+R>N, and RPO/RTO tiers', () => {
    const strong = calcShardingReplicationSizing({
      totalDatasetTb: 8,
      shardCount: 8,
      readQps: 12_000,
      readReplicas: 4,
      replicationFactorN: 3,
      writeQuorumW: 2,
      readQuorumR: 2,
      walArchiveIntervalMin: 1,
    });
    expect(strong.perShardStorageGb).toBe(1024);
    expect(strong.consistentHashMovedPct).toBeCloseTo(11.11, 2);
    expect(strong.naiveModuloMovedPct).toBeCloseTo(88.89, 2);
    expect(strong.readQpsPerReplica).toBe(3000);
    expect(strong.stronglyConsistentQuorum).toBe(true);
    expect(strong.tierLabel).toBe('Mission-Critical HA');

    const eventual = calcShardingReplicationSizing({
      totalDatasetTb: 4,
      shardCount: 4,
      readQps: 4000,
      readReplicas: 2,
      replicationFactorN: 3,
      writeQuorumW: 1,
      readQuorumR: 1,
      walArchiveIntervalMin: 60,
    });
    expect(eventual.stronglyConsistentQuorum).toBe(false);
    expect(eventual.tierLabel).toBe('Cold Snapshot Only');
    expect(eventual.notes.some((n) => n.includes('RPO=60'))).toBe(true);
  });
});
