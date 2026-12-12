import { describe, it, expect } from 'vitest';
import {
  computeBayesFraudMetrics,
  computeExperimentDesignPlan,
  computeVectorRetrievalMetrics,
  runGradientDescentDemo,
  runSamplingInferenceDemo,
  simulateSeededBinomialHistogram,
} from '../engines/mathPractice';
import {
  formatMinorUnits,
  reconcileMerchantLedger,
  SYNTHETIC_MERCHANT_LEDGER,
} from '../engines/analyticsReconciliationEngine';

describe('C3 Mathematics for engineering decisions pure engine', () => {
  it('computes exact vector dot product, cosine similarity, orthogonal/parallel/zero-norm & MRL truncation cases', () => {
    const ortho = computeVectorRetrievalMetrics([1, 0, 0], [0, 1, 0]);
    expect(ortho.dotProduct).toBe(0);
    expect(ortho.cosineSimilarity).toBeCloseTo(0, 9);
    expect(ortho.classification).toBe('orthogonal');

    const parallel = computeVectorRetrievalMetrics([2, 4, 6], [1, 2, 3]);
    expect(parallel.cosineSimilarity).toBeCloseTo(1, 9);
    expect(parallel.classification).toBe('parallel');

    const zero = computeVectorRetrievalMetrics([0, 0], [3, 4]);
    expect(zero.cosineSimilarity).toBeNull();
    expect(zero.classification).toBe('zero-norm');

    const mrl = computeVectorRetrievalMetrics([0.6, 0.8, 0.0, 0.0], [0.6, 0.0, 0.8, 0.0], 2);
    expect(mrl.truncatedDim).toBe(2);
    expect(mrl.truncatedRawDot).toBeCloseTo(0.36, 9);
    expect(mrl.truncatedCosine).toBeCloseTo(0.6, 9);
  });

  it('produces normalized seeded binomial histograms with accurate expected value and finite variation', () => {
    const h1 = simulateSeededBinomialHistogram(0.25, 20, 400, 123);
    const h2 = simulateSeededBinomialHistogram(0.25, 20, 400, 123);
    expect(h1).toEqual(h2);
    expect(h1.expectedValue).toBeCloseTo(5.0, 9);
    expect(h1.probabilitySum).toBeCloseTo(1.0, 9);
    expect(Math.abs(h1.empiricalMean - h1.expectedValue)).toBeLessThan(0.5);
    expect(Number.isFinite(h1.empiricalStd)).toBe(true);
  });

  it('computes Bayes fraud posterior, confusion counts, and safe zero-denominator handling', () => {
    // 1% base rate, 90% sensitivity, 95% specificity -> TP=90, FP=495, posterior=90/585 ~= 15.38%
    const res = computeBayesFraudMetrics(0.01, 0.9, 0.95, 10_000);
    expect(res.tp).toBeCloseTo(90, 6);
    expect(res.fp).toBeCloseTo(495, 6);
    expect(res.posteriorFraudGivenAlert).toBeCloseTo(90 / 585, 6);

    // Zero flagged denominator handled cleanly without NaN
    const zeroFlagged = computeBayesFraudMetrics(0, 0, 1, 10_000);
    expect(zeroFlagged.flaggedTotal).toBe(0);
    expect(zeroFlagged.posteriorFraudGivenAlert).toBeNull();
    expect(zeroFlagged.falseDiscoveryRate).toBeNull();
  });

  it('matches analytic vs finite-difference gradient and distinguishes convergence from overshoot divergence', () => {
    const conv = runGradientDescentDemo(0.25, 4, 12, 2);
    expect(conv.regime).toBe('converged');
    expect(conv.maxFiniteDiffError).toBeLessThan(1e-6);
    expect(Math.abs(conv.trajectory[conv.trajectory.length - 1].x)).toBeLessThan(0.05);

    const div = runGradientDescentDemo(1.2, 4, 10, 2);
    expect(div.regime).toBe('diverged');
    expect(Math.abs(div.trajectory[div.trajectory.length - 1].x)).toBeGreaterThan(100);
  });

  it('produces reproducible seeded bootstrap confidence intervals and multiple-testing adjustments', () => {
    const nullRun = runSamplingInferenceDemo(0, 1, 80, 300, 99, 10);
    const repeat = runSamplingInferenceDemo(0, 1, 80, 300, 99, 10);
    expect(nullRun).toEqual(repeat);
    expect(nullRun.containsZeroNull).toBe(true);
    expect(nullRun.bonferroniAlpha).toBeCloseTo(0.005, 9);
    expect(nullRun.familyWiseErrorAtUncorrectedAlpha).toBeCloseTo(1 - Math.pow(0.95, 10), 6);
  });

  it('computes experiment sample sizes, imbalance penalty warning, and peeking warning', () => {
    const balanced = computeExperimentDesignPlan({
      effectSize: 0.02,
      stdDev: 0.2,
      alpha: 0.05,
      power: 0.8,
      allocationRatioTreatment: 0.5,
      peeksPlanned: 1,
    });
    expect(balanced.imbalanceWarning).toBe(false);
    expect(balanced.requiredTotalN).toBeGreaterThan(2500);

    const skewed = computeExperimentDesignPlan({
      effectSize: 0.02,
      stdDev: 0.2,
      alpha: 0.05,
      power: 0.8,
      allocationRatioTreatment: 0.2,
      peeksPlanned: 5,
    });
    expect(skewed.imbalanceWarning).toBe(true);
    expect(skewed.requiredTotalN).toBeGreaterThan(balanced.requiredTotalN);
    expect(skewed.peekingWarning).toMatch(/5 uncorrected peeks/);
  });
});

describe('C2 Multi-currency business analytics & reconciliation engine', () => {
  it('reconciles exact integer minor units (13,000 MYR on 2026-05-01 local), never mixes currencies, and explains local-midnight divergence', () => {
    const day1Local = reconcileMerchantLedger(SYNTHETIC_MERCHANT_LEDGER, {
      date: '2026-05-01',
      cutoffMode: 'local-my',
    });
    // Must produce separate currency summaries — never combined!
    expect(day1Local.byCurrency.map((c) => c.currency)).toEqual(['MYR', 'SGD']);

    const myrLocal = day1Local.byCurrency.find((c) => c.currency === 'MYR')!;
    expect(myrLocal.grossRawOrdersMinor).toBe(23500); // 10000 + 5000 + 5000(dup) + 3500(cancelled)
    expect(myrLocal.duplicateExcludedMinor).toBe(5000);
    expect(myrLocal.cancelledExcludedMinor).toBe(3500);
    expect(myrLocal.settledGrossMinor).toBe(15000);
    expect(myrLocal.refundsMinor).toBe(2000);
    expect(myrLocal.netSettledMinor).toBe(13000);
    expect(formatMinorUnits(myrLocal.netSettledMinor, 'MYR')).toBe('MYR 130.00');

    const sgdLocal = day1Local.byCurrency.find((c) => c.currency === 'SGD')!;
    expect(sgdLocal.netSettledMinor).toBe(6800);

    // Switching to UTC cutoff pulls evt-myr-005 (+4,000) into 2026-05-01, explaining Finance vs Product discrepancy!
    const day1Utc = reconcileMerchantLedger(SYNTHETIC_MERCHANT_LEDGER, {
      date: '2026-05-01',
      cutoffMode: 'utc',
    });
    const myrUtc = day1Utc.byCurrency.find((c) => c.currency === 'MYR')!;
    expect(myrUtc.netSettledMinor).toBe(17000);
    expect(myrUtc.netSettledMinor - myrLocal.netSettledMinor).toBe(4000);

    // Day 2 local includes late correction (-500) on top of 4,000 -> 3,500
    const day2Local = reconcileMerchantLedger(SYNTHETIC_MERCHANT_LEDGER, {
      date: '2026-05-02',
      currency: 'MYR',
      cutoffMode: 'local-my',
    });
    expect(day2Local.byCurrency[0].lateAdjustmentMinor).toBe(-500);
    expect(day2Local.byCurrency[0].netSettledMinor).toBe(3500);
  });
});
