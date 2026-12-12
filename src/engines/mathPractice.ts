/**
 * Pure Node-safe Mathematics for Engineering Decisions engine (C3).
 * Zero React or DOM dependencies; all randomness uses deterministic seeds.
 */

export interface VectorMetricsResult {
  dim: number;
  dotProduct: number;
  normA: number;
  normB: number;
  cosineSimilarity: number | null;
  classification: 'zero-norm' | 'orthogonal' | 'parallel' | 'anti-parallel' | 'general';
  truncatedDim?: number;
  truncatedRawDot?: number;
  truncatedCosine?: number | null;
}

export function l2Norm(vec: readonly number[]): number {
  let sumSq = 0;
  for (const v of vec) {
    if (!Number.isFinite(v)) {
      return Number.NaN;
    }
    sumSq += v * v;
  }
  return Math.sqrt(sumSq);
}

export function computeVectorRetrievalMetrics(
  a: readonly number[],
  b: readonly number[],
  truncateDim?: number,
): VectorMetricsResult {
  const dim = Math.min(a.length, b.length);
  if (dim === 0) {
    return {
      dim: 0,
      dotProduct: 0,
      normA: 0,
      normB: 0,
      cosineSimilarity: null,
      classification: 'zero-norm',
    };
  }
  let dot = 0;
  let sqA = 0;
  let sqB = 0;
  for (let i = 0; i < dim; i += 1) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    sqA += va * va;
    sqB += vb * vb;
  }
  const normA = Math.sqrt(sqA);
  const normB = Math.sqrt(sqB);

  let cosineSimilarity: number | null = null;
  let classification: VectorMetricsResult['classification'] = 'general';
  if (normA === 0 || normB === 0) {
    classification = 'zero-norm';
  } else {
    cosineSimilarity = Math.max(-1, Math.min(1, dot / (normA * normB)));
    if (Math.abs(cosineSimilarity) < 1e-9) {
      classification = 'orthogonal';
    } else if (Math.abs(cosineSimilarity - 1) < 1e-9) {
      classification = 'parallel';
    } else if (Math.abs(cosineSimilarity + 1) < 1e-9) {
      classification = 'anti-parallel';
    }
  }

  let truncatedDim: number | undefined;
  let truncatedRawDot: number | undefined;
  let truncatedCosine: number | null | undefined;
  if (truncateDim !== undefined && truncateDim > 0 && truncateDim < dim) {
    truncatedDim = Math.floor(truncateDim);
    const subA = a.slice(0, truncatedDim);
    const subB = b.slice(0, truncatedDim);
    let subDot = 0;
    for (let i = 0; i < truncatedDim; i += 1) {
      subDot += subA[i] * subB[i];
    }
    const subNormA = l2Norm(subA);
    const subNormB = l2Norm(subB);
    truncatedRawDot = subDot;
    truncatedCosine =
      subNormA === 0 || subNormB === 0
        ? null
        : Math.max(-1, Math.min(1, subDot / (subNormA * subNormB)));
  }

  return {
    dim,
    dotProduct: dot,
    normA,
    normB,
    cosineSimilarity,
    classification,
    ...(truncatedDim !== undefined
      ? { truncatedDim, truncatedRawDot, truncatedCosine }
      : {}),
  };
}

export function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface HistogramBin {
  count: number;
  frequency: number;
  probability: number;
}

export interface ProbabilityHistogramResult {
  prevalence: number;
  sampleSize: number;
  trials: number;
  seed: number;
  expectedValue: number;
  theoreticalStd: number;
  empiricalMean: number;
  empiricalStd: number;
  probabilitySum: number;
  bins: HistogramBin[];
}

export function simulateSeededBinomialHistogram(
  prevalence: number,
  sampleSize: number,
  trials = 200,
  seed = 42,
): ProbabilityHistogramResult {
  const p = Math.max(0, Math.min(1, Number.isFinite(prevalence) ? prevalence : 0));
  const n = Math.max(1, Math.min(200, Math.floor(Number.isFinite(sampleSize) ? sampleSize : 10)));
  const numTrials = Math.max(10, Math.min(2000, Math.floor(Number.isFinite(trials) ? trials : 200)));
  const rng = createSeededRng(seed);

  const counts = new Map<number, number>();
  let sum = 0;
  let sumSq = 0;

  for (let t = 0; t < numTrials; t += 1) {
    let hits = 0;
    for (let i = 0; i < n; i += 1) {
      if (rng() < p) {
        hits += 1;
      }
    }
    counts.set(hits, (counts.get(hits) ?? 0) + 1);
    sum += hits;
    sumSq += hits * hits;
  }

  const empiricalMean = sum / numTrials;
  const variance = Math.max(0, sumSq / numTrials - empiricalMean * empiricalMean);
  const empiricalStd = Math.sqrt(variance);
  const expectedValue = n * p;
  const theoreticalStd = Math.sqrt(n * p * (1 - p));

  const sortedKeys = Array.from(counts.keys()).sort((x, y) => x - y);
  const bins: HistogramBin[] = sortedKeys.map((k) => {
    const freq = counts.get(k) ?? 0;
    return {
      count: k,
      frequency: freq,
      probability: freq / numTrials,
    };
  });
  const probabilitySum = bins.reduce((acc, b) => acc + b.probability, 0);

  return {
    prevalence: p,
    sampleSize: n,
    trials: numTrials,
    seed,
    expectedValue,
    theoreticalStd,
    empiricalMean,
    empiricalStd,
    probabilitySum,
    bins,
  };
}

export interface BayesFraudMetricsResult {
  populationSize: number;
  baseRate: number;
  sensitivity: number;
  specificity: number;
  tp: number;
  fn: number;
  fp: number;
  tn: number;
  flaggedTotal: number;
  posteriorFraudGivenAlert: number | null;
  falseDiscoveryRate: number | null;
  negativePredictiveValue: number | null;
}

export function computeBayesFraudMetrics(
  baseRate: number,
  sensitivity: number,
  specificity: number,
  populationSize = 10_000,
): BayesFraudMetricsResult {
  const p = Math.max(0, Math.min(1, Number.isFinite(baseRate) ? baseRate : 0));
  const sens = Math.max(0, Math.min(1, Number.isFinite(sensitivity) ? sensitivity : 0));
  const spec = Math.max(0, Math.min(1, Number.isFinite(specificity) ? specificity : 0));
  const pop = Math.max(1, Math.floor(Number.isFinite(populationSize) ? populationSize : 10_000));

  const positives = pop * p;
  const negatives = pop * (1 - p);
  const tp = positives * sens;
  const fn = positives * (1 - sens);
  const tn = negatives * spec;
  const fp = negatives * (1 - spec);

  const flaggedTotal = tp + fp;
  const clearedTotal = tn + fn;

  const posteriorFraudGivenAlert = flaggedTotal > 0 ? tp / flaggedTotal : null;
  const falseDiscoveryRate = flaggedTotal > 0 ? fp / flaggedTotal : null;
  const negativePredictiveValue = clearedTotal > 0 ? tn / clearedTotal : null;

  return {
    populationSize: pop,
    baseRate: p,
    sensitivity: sens,
    specificity: spec,
    tp,
    fn,
    fp,
    tn,
    flaggedTotal,
    posteriorFraudGivenAlert,
    falseDiscoveryRate,
    negativePredictiveValue,
  };
}

export interface GradientStepPoint {
  step: number;
  x: number;
  loss: number;
  analyticGrad: number;
  finiteDiffGrad: number;
}

export interface GradientDescentResult {
  stepSize: number;
  curvature: number;
  criticalStepSize: number;
  regime: 'converged' | 'oscillating-convergent' | 'boundary-oscillation' | 'diverged';
  maxFiniteDiffError: number;
  trajectory: GradientStepPoint[];
}

export function runGradientDescentDemo(
  stepSize: number,
  startX = 4,
  steps = 12,
  curvature = 2,
): GradientDescentResult {
  const lr = Math.max(0.001, Number.isFinite(stepSize) ? stepSize : 0.1);
  const k = Math.max(0.1, Number.isFinite(curvature) ? curvature : 2);
  const numSteps = Math.max(1, Math.min(40, Math.floor(steps)));
  const h = 1e-5;
  const lossFn = (x: number) => 0.5 * k * x * x;

  const trajectory: GradientStepPoint[] = [];
  let x = Number.isFinite(startX) ? startX : 4;
  let maxFiniteDiffError = 0;

  for (let step = 0; step <= numSteps; step += 1) {
    const loss = lossFn(x);
    const analyticGrad = k * x;
    const finiteDiffGrad = (lossFn(x + h) - lossFn(x - h)) / (2 * h);
    const err = Math.abs(analyticGrad - finiteDiffGrad);
    if (Number.isFinite(err)) {
      maxFiniteDiffError = Math.max(maxFiniteDiffError, err);
    }
    trajectory.push({ step, x, loss, analyticGrad, finiteDiffGrad });
    if (step < numSteps) {
      const nextX = x - lr * analyticGrad;
      if (!Number.isFinite(nextX) || Math.abs(nextX) > 1e9) {
        x = Math.sign(nextX || 1) * 1e9;
      } else {
        x = nextX;
      }
    }
  }

  const criticalStepSize = 2 / k;
  let regime: GradientDescentResult['regime'];
  if (lr > criticalStepSize + 1e-9) {
    regime = 'diverged';
  } else if (Math.abs(lr - criticalStepSize) <= 1e-9) {
    regime = 'boundary-oscillation';
  } else if (lr > 1 / k) {
    regime = 'oscillating-convergent';
  } else {
    regime = 'converged';
  }

  return {
    stepSize: lr,
    curvature: k,
    criticalStepSize,
    regime,
    maxFiniteDiffError,
    trajectory,
  };
}

export interface SamplingInferenceResult {
  seed: number;
  sampleSize: number;
  resamples: number;
  sampleMean: number;
  ciLow95: number;
  ciHigh95: number;
  containsZeroNull: boolean;
  bonferroniAlpha: number;
  familyWiseErrorAtUncorrectedAlpha: number;
  numMetricsTested: number;
}

function normalSample(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function runSamplingInferenceDemo(
  trueEffect: number,
  stdDev = 1,
  sampleSize = 60,
  resamples = 250,
  seed = 77,
  numMetricsTested = 5,
): SamplingInferenceResult {
  const n = Math.max(10, Math.min(500, Math.floor(sampleSize)));
  const b = Math.max(50, Math.min(1000, Math.floor(resamples)));
  const sigma = Math.max(0.05, Number.isFinite(stdDev) ? stdDev : 1);
  const m = Math.max(1, Math.min(50, Math.floor(numMetricsTested)));
  const rng = createSeededRng(seed);

  const sample: number[] = [];
  for (let i = 0; i < n; i += 1) {
    sample.push(trueEffect + sigma * normalSample(rng));
  }
  const sampleMean = sample.reduce((acc, v) => acc + v, 0) / n;

  const bootMeans: number[] = [];
  for (let r = 0; r < b; r += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const idx = Math.floor(rng() * n);
      sum += sample[idx];
    }
    bootMeans.push(sum / n);
  }
  bootMeans.sort((x, y) => x - y);

  const ciLow95 = bootMeans[Math.floor(0.025 * (b - 1))];
  const ciHigh95 = bootMeans[Math.floor(0.975 * (b - 1))];
  const containsZeroNull = ciLow95 <= 0 && ciHigh95 >= 0;
  const alpha = 0.05;
  const bonferroniAlpha = alpha / m;
  const familyWiseErrorAtUncorrectedAlpha = 1 - Math.pow(1 - alpha, m);

  return {
    seed,
    sampleSize: n,
    resamples: b,
    sampleMean,
    ciLow95,
    ciHigh95,
    containsZeroNull,
    bonferroniAlpha,
    familyWiseErrorAtUncorrectedAlpha,
    numMetricsTested: m,
  };
}

export interface ExperimentDesignResult {
  effectSize: number;
  stdDev: number;
  alpha: number;
  power: number;
  allocationRatioTreatment: number;
  requiredControlN: number;
  requiredTreatmentN: number;
  requiredTotalN: number;
  imbalancePenaltyPct: number;
  imbalanceWarning: boolean;
  peekingWarning: string;
}

function approxNormalQuantile(prob: number): number {
  // Known standard Z quantiles for common alpha/power values with smooth interpolation
  if (prob >= 0.995) return 2.5758;
  if (prob >= 0.99) return 2.3263;
  if (prob >= 0.975) return 1.96;
  if (prob >= 0.95) return 1.6449;
  if (prob >= 0.9) return 1.2816;
  if (prob >= 0.85) return 1.0364;
  if (prob >= 0.8) return 0.8416;
  if (prob >= 0.7) return 0.5244;
  return 0.2533;
}

export function computeExperimentDesignPlan(params: {
  effectSize: number;
  stdDev: number;
  alpha?: number;
  power?: number;
  allocationRatioTreatment?: number;
  peeksPlanned?: number;
}): ExperimentDesignResult {
  const delta = Math.max(0.001, Math.abs(Number.isFinite(params.effectSize) ? params.effectSize : 0.02));
  const sigma = Math.max(0.001, Math.abs(Number.isFinite(params.stdDev) ? params.stdDev : 0.2));
  const alpha = Math.max(0.001, Math.min(0.2, params.alpha ?? 0.05));
  const power = Math.max(0.5, Math.min(0.99, params.power ?? 0.8));
  const treatShare = Math.max(0.1, Math.min(0.9, params.allocationRatioTreatment ?? 0.5));
  const peeks = Math.max(1, Math.floor(params.peeksPlanned ?? 1));

  const zAlpha = approxNormalQuantile(1 - alpha / 2);
  const zPower = approxNormalQuantile(power);
  const varianceFactor = 1 / treatShare + 1 / (1 - treatShare);
  const balancedTotal = Math.ceil((4 * (zAlpha + zPower) * (zAlpha + zPower) * sigma * sigma) / (delta * delta));
  const requiredTotalN = Math.ceil(
    (varianceFactor * (zAlpha + zPower) * (zAlpha + zPower) * sigma * sigma) / (delta * delta),
  );
  const requiredTreatmentN = Math.ceil(requiredTotalN * treatShare);
  const requiredControlN = Math.max(1, requiredTotalN - requiredTreatmentN);
  const imbalancePenaltyPct = Math.round(((requiredTotalN - balancedTotal) / Math.max(1, balancedTotal)) * 100);
  const imbalanceWarning = Math.abs(treatShare - 0.5) >= 0.15;

  const peekingWarning =
    peeks > 1
      ? `Optional stopping across ${peeks} uncorrected peeks inflates false positives above ${(alpha * 100).toFixed(1)}%. Pre-register fixed horizon or use sequential spending (O'Brien-Fleming / always-valid p-values).`
      : 'Single fixed-horizon readout preserves nominal alpha when randomization has zero SRM or user leakage.';

  return {
    effectSize: delta,
    stdDev: sigma,
    alpha,
    power,
    allocationRatioTreatment: treatShare,
    requiredControlN,
    requiredTreatmentN,
    requiredTotalN,
    imbalancePenaltyPct,
    imbalanceWarning,
    peekingWarning,
  };
}
