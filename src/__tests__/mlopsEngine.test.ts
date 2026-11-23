import { describe, it, expect } from 'vitest';
import {
  IMBALANCED_EVAL_SAMPLES,
  analyzeManglishFertility,
  calculateVramBudget,
  computePrAuc,
  detectPointInTimeLeakage,
  evaluateThresholdMetrics,
  evaluateVectorStoreChoice,
  reciprocalRankFusion,
  runHybridRagSearch,
  truncateAndNormalizeMrl,
} from '../engines/mlopsEngine';

describe('mlopsEngine calculators & simulators', () => {
  it('enforces RTX 4070 8 GB VRAM fit vs OOM boundaries across precisions', () => {
    const q4Small = calculateVramBudget({
      paramsBillions: 7,
      precision: 'Q4_K_M',
      contextLength: 4096,
      batchSize: 1,
    });
    expect(q4Small.targets[0].name).toContain('RTX 4070');
    expect(q4Small.targets[0].status).toBe('fits');

    const fp16Medium = calculateVramBudget({
      paramsBillions: 7,
      precision: 'FP16',
      contextLength: 4096,
      batchSize: 1,
    });
    expect(fp16Medium.targets[0].status).toBe('oom');
    expect(fp16Medium.targets[2].name).toContain('L4');
    expect(fp16Medium.targets[2].status).toBe('fits');

    const huge = calculateVramBudget({
      paramsBillions: 70,
      precision: 'FP16',
      contextLength: 8192,
      batchSize: 2,
    });
    expect(huge.targets.every((t) => t.status === 'oom')).toBe(true);
  });

  it('computes Reciprocal Rank Fusion and retrieves Malaysian fintech hybrid matches', () => {
    const fused = reciprocalRankFusion(['doc-a', 'doc-b'], ['doc-b', 'doc-c'], 60);
    expect(fused[0].id).toBe('doc-b');
    expect(fused[0].rrfScore).toBeCloseTo(1 / 62 + 1 / 61, 6);

    const fpxHits = runHybridRagSearch('FPX-504 PayNet timeout reconciliation');
    expect(fpxHits[0].doc.id).toBe('doc-fpx-504');

    const tacHits = runHybridRagSearch('TAC xleh masuk telco Celcom');
    expect(tacHits[0].doc.id).toBe('doc-tac-otp');
  });

  it('re-normalizes MRL slices to unit L2 norm and enforces pgvector dimension caps', () => {
    const raw = [0.3, 0.4, 0.9, 0.9];
    const unnormalized = truncateAndNormalizeMrl(raw, 2, false);
    expect(unnormalized.vector).toHaveLength(2);
    expect(unnormalized.l2Norm).toBeCloseTo(0.5, 5);

    const normalized = truncateAndNormalizeMrl(raw, 2, true);
    expect(normalized.vector).toHaveLength(2);
    expect(normalized.l2Norm).toBeCloseTo(1, 5);
    const manualNorm = Math.sqrt(
      normalized.vector.reduce((sum, x) => sum + x * x, 0),
    );
    expect(manualNorm).toBeCloseTo(1, 5);

    const pgVector3072 = evaluateVectorStoreChoice({
      vectorKind: 'vector',
      dimensions: 3072,
      indexType: 'HNSW',
      rowCount: 100_000,
      metadataFilterSelectivity: 'low',
    });
    expect(pgVector3072.indexSupported).toBe(false);
    expect(pgVector3072.pgvectorMaxDim).toBe(2000);

    const pgHalfvec3072 = evaluateVectorStoreChoice({
      vectorKind: 'halfvec',
      dimensions: 3072,
      indexType: 'HNSW',
      rowCount: 100_000,
      metadataFilterSelectivity: 'low',
    });
    expect(pgHalfvec3072.indexSupported).toBe(true);
    expect(pgHalfvec3072.pgvectorMaxDim).toBe(4000);

    const qdrantScale = evaluateVectorStoreChoice({
      vectorKind: 'halfvec',
      dimensions: 1536,
      indexType: 'HNSW',
      rowCount: 6_000_000,
      metadataFilterSelectivity: 'high',
    });
    expect(qdrantScale.recommendedEngine).toBe('Qdrant (Dedicated Vector DB)');
  });

  it('measures Manglish fertility, imbalanced PR/Macro-F1 metrics, and Feast PIT leakage', () => {
    const fertility = analyzeManglishFertility('Bos akaun sangkut xleh login takde TAC');
    expect(fertility.genericTokens.length).toBeGreaterThan(fertility.regionalTokens.length);
    expect(fertility.genericFertility).toBeGreaterThan(fertility.regionalFertility);

    const highThresh = evaluateThresholdMetrics(IMBALANCED_EVAL_SAMPLES, 0.99);
    expect(highThresh.accuracy).toBe(0.84);
    expect(highThresh.recall).toBe(0);
    expect(highThresh.f1).toBe(0);

    const balancedThresh = evaluateThresholdMetrics(IMBALANCED_EVAL_SAMPLES, 0.5);
    expect(balancedThresh.tp).toBe(3);
    expect(balancedThresh.precision).toBe(0.6);
    expect(balancedThresh.recall).toBe(0.75);
    expect(balancedThresh.macroF1).toBeGreaterThan(highThresh.macroF1);

    const prAuc = computePrAuc(IMBALANCED_EVAL_SAMPLES);
    expect(prAuc).toBeGreaterThan(0.7);
    expect(prAuc).toBeLessThanOrEqual(1);

    const naivePit = detectPointInTimeLeakage('naive_latest_join');
    expect(naivePit.leakedRowsCount).toBe(2);

    const safePit = detectPointInTimeLeakage('feast_asof_pit_join');
    expect(safePit.leakedRowsCount).toBe(0);
  });
});
