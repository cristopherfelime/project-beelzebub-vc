export type QuantPrecision = 'FP16' | 'BF16' | 'INT8' | 'Q4_K_M' | 'QLoRA-4bit';

export interface VramBudgetInput {
  paramsBillions: number;
  precision: QuantPrecision;
  contextLength: number;
  batchSize: number;
}

export interface HardwareTargetFit {
  name: string;
  capacityGb: number;
  utilizationPct: number;
  status: 'fits' | 'tight' | 'oom';
}

export interface VramBudgetResult {
  weightsGb: number;
  kvCacheGb: number;
  trainingOverheadGb: number;
  cudaRuntimeGb: number;
  totalVramGb: number;
  targets: HardwareTargetFit[];
}

const BYTES_PER_PARAM: Record<QuantPrecision, number> = {
  FP16: 2.0,
  BF16: 2.0,
  INT8: 1.0,
  Q4_K_M: 0.5625,
  'QLoRA-4bit': 0.5625,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

export function calculateVramBudget(input: VramBudgetInput): VramBudgetResult {
  const paramsB = Math.max(0.5, Math.min(70, input.paramsBillions));
  const ctx = Math.max(512, Math.min(32768, input.contextLength));
  const batch = Math.max(1, Math.min(32, input.batchSize));

  const bytesPerParam = BYTES_PER_PARAM[input.precision];
  const weightsGb = round2((paramsB * 1_000_000_000 * bytesPerParam) / 1024 ** 3);
  const kvCacheGb = round2((paramsB / 7) * (ctx / 4096) * batch * 0.55);
  const trainingOverheadGb =
    input.precision === 'QLoRA-4bit'
      ? round2(1.4 + batch * (ctx / 2048) * 0.75 + paramsB * 0.08)
      : 0;
  const cudaRuntimeGb = 0.65;
  const totalVramGb = round2(weightsGb + kvCacheGb + trainingOverheadGb + cudaRuntimeGb);

  const hardwareList = [
    { name: 'RTX 4070 (8 GB VRAM)', capacityGb: 8 },
    { name: '32 GB System RAM (CPU Offload)', capacityGb: 32 },
    { name: 'Vertex AI L4 (24 GB VRAM)', capacityGb: 24 },
    { name: 'Colab L4 (22.5 GB VRAM)', capacityGb: 22.5 },
    { name: 'Colab A100 (40 GB VRAM)', capacityGb: 40 },
    { name: 'Colab A100 (80 GB VRAM)', capacityGb: 80 },
  ];

  const targets: HardwareTargetFit[] = hardwareList.map((hw) => {
    const ratio = totalVramGb / hw.capacityGb;
    const utilizationPct = Math.round(ratio * 100);
    let status: HardwareTargetFit['status'];
    if (ratio > 1) {
      status = 'oom';
    } else if (ratio >= 0.85) {
      status = 'tight';
    } else {
      status = 'fits';
    }
    return {
      name: hw.name,
      capacityGb: hw.capacityGb,
      utilizationPct,
      status,
    };
  });

  return {
    weightsGb,
    kvCacheGb,
    trainingOverheadGb,
    cudaRuntimeGb,
    totalVramGb,
    targets,
  };
}

export type ColabGpuTier = 't4' | 'l4' | 'a100-40' | 'a100-80' | 'tpu-v5e' | 'tpu-v6e';

export interface ColabCuBudgetEstimate {
  gpu: ColabGpuTier;
  label: string;
  vramGb: number;
  approxCuPerHour: number;
  hours: number;
  monthlyBudgetCu: number;
  estimatedCuBurn: number;
  pctOfMonthlyBudget: number;
  maxHoursPerMonthlyBudget: number;
  recommendedRole: string;
  rateDisclaimer: string;
}

const COLAB_GPU_TIER_CATALOG: Record<
  ColabGpuTier,
  {
    label: string;
    vramGb: number;
    approxCuPerHour: number;
    recommendedRole: string;
  }
> = {
  t4: {
    label: 'Colab T4 (15 GB)',
    vramGb: 15,
    approxCuPerHour: 1.5,
    recommendedRole: 'Legacy light inference/debug',
  },
  l4: {
    label: 'Colab L4 (22.5 GB)',
    vramGb: 22.5,
    approxCuPerHour: 1.6,
    recommendedRole: 'Default best-value GPU for Acts 4-6 (BF16 + vLLM + QLoRA 7B)',
  },
  'a100-40': {
    label: 'Colab A100 (40 GB)',
    vramGb: 40,
    approxCuPerHour: 5.3,
    recommendedRole: 'Medium 14B QLoRA / larger batch SFT/DPO bursts',
  },
  'a100-80': {
    label: 'Colab A100 (80 GB)',
    vramGb: 80,
    approxCuPerHour: 7.5,
    recommendedRole: '32B QLoRA or long-context KV-cache stress tests',
  },
  'tpu-v5e': {
    label: 'Colab TPU v5e-1 (16 GB HBM)',
    vramGb: 16,
    approxCuPerHour: 1.5,
    recommendedRole: 'JAX/XLA matrix-heavy experiments (limited PyTorch ops)',
  },
  'tpu-v6e': {
    label: 'Colab TPU v6e-1 (32 GB HBM)',
    vramGb: 32,
    approxCuPerHour: 2.5,
    recommendedRole: 'High-throughput JAX/XLA training bursts',
  },
};

export function estimateColabCuBudget(
  gpu: ColabGpuTier,
  hours: number,
  monthlyBudgetCu = 200,
): ColabCuBudgetEstimate {
  const tier = COLAB_GPU_TIER_CATALOG[gpu];
  const clampedHours = Math.max(0, Math.min(200, Number.isFinite(hours) ? hours : 0));
  const clampedBudget = Math.max(
    1,
    Number.isFinite(monthlyBudgetCu) ? monthlyBudgetCu : 200,
  );
  const estimatedCuBurn = round2(clampedHours * tier.approxCuPerHour);
  const pctOfMonthlyBudget = round2((estimatedCuBurn / clampedBudget) * 100);
  const maxHoursPerMonthlyBudget = round2(clampedBudget / tier.approxCuPerHour);

  return {
    gpu,
    label: tier.label,
    vramGb: tier.vramGb,
    approxCuPerHour: tier.approxCuPerHour,
    hours: round2(clampedHours),
    monthlyBudgetCu: round2(clampedBudget),
    estimatedCuBurn,
    pctOfMonthlyBudget,
    maxHoursPerMonthlyBudget,
    recommendedRole: tier.recommendedRole,
    rateDisclaimer:
      'CU/hr rates are dynamic approximations that vary with Google Colab supply and hardware tier. Always keep runtime.unassign() enabled and manually disconnect/delete the runtime in the VS Code Google Colab extension sidebar to protect your 200 CU/mo 90-day FIFO rollover pool.',
  };
}

// ============================================================================
// Hybrid RAG (Dense + BM25 + RRF), MRL Truncation & pgvector / Qdrant
// ============================================================================

export interface FintechDoc {
  id: string;
  title: string;
  category: string;
  text: string;
}

export const FINTECH_CORPUS: FintechDoc[] = [
  {
    id: 'doc-fpx-504',
    title: 'FPX-504 Gateway Timeout During Settlement',
    category: 'Payments',
    text: 'Error FPX-504 occurs when PayNet bank callback times out after 15s while debit already settled. Do not retry debit; trigger reconciliation poller.',
  },
  {
    id: 'doc-duitnow-qr',
    title: 'DuitNow QR Instant Transfer Pending State',
    category: 'Transfers',
    text: 'DuitNow QR wallet balance missing after instant transfer usually sits in RPP pending ledger for up to 3 minutes before auto-reversal.',
  },
  {
    id: 'doc-tac-otp',
    title: 'TAC / SMS OTP Delivery Failures on Celcom & Maxis',
    category: 'Auth',
    text: 'Users reporting TAC xleh masuk or takde OTP during peak salary window should verify telco sender ID whitelist and fallback to app push approval.',
  },
  {
    id: 'doc-kyc-mykad',
    title: 'eKYC MyKad OCR Glare & Liveness Rejects',
    category: 'Onboarding',
    text: 'High glare over MyKad hologram causes IC number checksum mismatch and false liveness rejection on low-light Android devices.',
  },
  {
    id: 'doc-chargeback-dispute',
    title: 'Duplicate Card Authorization & Refund SLA',
    category: 'Risk',
    text: 'Duplicate card hold from network retry automatically voids at T+2 clearing unless both authorizations share distinct ARN settlement IDs.',
  },
  {
    id: 'doc-fx-remit',
    title: 'Cross-Border MYR-SGD Rate Lock Expiry',
    category: 'Remittance',
    text: 'Remittance quote expires after 90 seconds; stale quote token returns HTTP 409 FX-QUOTE-EXPIRED and requires fresh quote lock.',
  },
];

const CONCEPT_GROUPS: string[][] = [
  ['fpx', '504', 'paynet', 'gateway', 'timeout', 'settlement', 'debit', 'reconciliation'],
  ['duitnow', 'qr', 'wallet', 'balance', 'missing', 'instant', 'transfer', 'pending', 'reversal'],
  ['tac', 'otp', 'sms', 'telco', 'celcom', 'maxis', 'auth', 'xleh', 'takde'],
  ['kyc', 'ekyc', 'mykad', 'ic', 'ocr', 'liveness', 'hologram'],
  ['card', 'duplicate', 'authorization', 'refund', 'chargeback', 'void', 'clearing'],
  ['fx', 'remit', 'remittance', 'myr', 'sgd', 'rate', 'quote', 'expired'],
];

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length > 0);
}

export function embedFintechQuery(text: string, dims = 12): number[] {
  const safeDims = Math.max(7, Math.min(64, Math.floor(dims)));
  const vec = new Array<number>(safeDims).fill(0);
  const tokens = tokenizeWords(text);

  for (const tok of tokens) {
    let matchedConcept = false;
    CONCEPT_GROUPS.forEach((group, gIdx) => {
      if (group.some((term) => tok.includes(term) || term.includes(tok))) {
        vec[gIdx % safeDims] += 1.5;
        matchedConcept = true;
      }
    });
    if (!matchedConcept) {
      let hash = 0;
      for (let i = 0; i < tok.length; i += 1) {
        hash = (hash * 31 + tok.charCodeAt(i)) >>> 0;
      }
      const slot = 6 + (hash % Math.max(1, safeDims - 6));
      vec[slot] += 0.5;
    }
  }

  return truncateAndNormalizeMrl(vec, safeDims, true).vector;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function computeBm25Scores(
  query: string,
  corpus: FintechDoc[] = FINTECH_CORPUS,
): Record<string, number> {
  const queryTerms = tokenizeWords(query);
  const docTokensList = corpus.map((doc) => ({
    id: doc.id,
    tokens: tokenizeWords(`${doc.title} ${doc.category} ${doc.text}`),
  }));
  const avgDocLen =
    docTokensList.reduce((sum, item) => sum + item.tokens.length, 0) /
    Math.max(1, docTokensList.length);

  const k1 = 1.5;
  const b = 0.75;
  const scores: Record<string, number> = {};

  for (const doc of docTokensList) {
    let score = 0;
    const tfMap = new Map<string, number>();
    for (const tok of doc.tokens) {
      tfMap.set(tok, (tfMap.get(tok) ?? 0) + 1);
    }

    for (const qTerm of queryTerms) {
      const df = docTokensList.filter((d) => d.tokens.includes(qTerm)).length;
      if (df === 0) {
        continue;
      }
      const idf = Math.log(1 + (corpus.length - df + 0.5) / (df + 0.5));
      const tf = tfMap.get(qTerm) ?? 0;
      if (tf === 0) {
        continue;
      }
      const denom = tf + k1 * (1 - b + b * (doc.tokens.length / avgDocLen));
      score += idf * ((tf * (k1 + 1)) / denom);
    }

    scores[doc.id] = round2(score);
  }

  return scores;
}

export function reciprocalRankFusion(
  denseRankedIds: string[],
  lexicalRankedIds: string[],
  k = 60,
): Array<{ id: string; rrfScore: number; denseRank: number; lexicalRank: number }> {
  const safeK = Math.max(1, k);
  const ids = Array.from(new Set([...denseRankedIds, ...lexicalRankedIds]));

  const results = ids.map((id) => {
    const dIdx = denseRankedIds.indexOf(id);
    const lIdx = lexicalRankedIds.indexOf(id);
    const denseRank = dIdx >= 0 ? dIdx + 1 : denseRankedIds.length + 1;
    const lexicalRank = lIdx >= 0 ? lIdx + 1 : lexicalRankedIds.length + 1;
    const rrfScore = 1 / (safeK + denseRank) + 1 / (safeK + lexicalRank);
    return {
      id,
      rrfScore: Math.round(rrfScore * 1_000_000) / 1_000_000,
      denseRank,
      lexicalRank,
    };
  });

  results.sort((a, b) => b.rrfScore - a.rrfScore);
  return results;
}

export interface HybridRagHit {
  doc: FintechDoc;
  denseScore: number;
  bm25Score: number;
  denseRank: number;
  lexicalRank: number;
  rrfScore: number;
}

export function runHybridRagSearch(query: string, k = 60): HybridRagHit[] {
  const qVec = embedFintechQuery(query);
  const bm25Scores = computeBm25Scores(query, FINTECH_CORPUS);

  const densePairs = FINTECH_CORPUS.map((doc) => {
    const dVec = embedFintechQuery(`${doc.title} ${doc.text}`);
    return { id: doc.id, score: cosineSimilarity(qVec, dVec) };
  }).sort((a, b) => b.score - a.score);

  const lexicalPairs = FINTECH_CORPUS.map((doc) => ({
    id: doc.id,
    score: bm25Scores[doc.id] ?? 0,
  })).sort((a, b) => b.score - a.score);

  const fused = reciprocalRankFusion(
    densePairs.map((d) => d.id),
    lexicalPairs.map((l) => l.id),
    k,
  );

  return fused.map((item) => {
    const doc = FINTECH_CORPUS.find((d) => d.id === item.id)!;
    const denseScore = densePairs.find((d) => d.id === item.id)?.score ?? 0;
    const bm25Score = bm25Scores[item.id] ?? 0;
    return {
      doc,
      denseScore: round2(denseScore),
      bm25Score: round2(bm25Score),
      denseRank: item.denseRank,
      lexicalRank: item.lexicalRank,
      rrfScore: item.rrfScore,
    };
  });
}

export function truncateAndNormalizeMrl(
  embedding: number[],
  targetDim: number,
  normalize: boolean,
): { vector: number[]; l2Norm: number } {
  const safeDim = Math.max(1, Math.min(embedding.length, Math.floor(targetDim)));
  const sliced = embedding.slice(0, safeDim);
  const rawNorm = Math.sqrt(sliced.reduce((sum, val) => sum + val * val, 0));

  if (!normalize || rawNorm === 0) {
    return {
      vector: sliced,
      l2Norm: Math.round(rawNorm * 1_000_000) / 1_000_000,
    };
  }

  const normalized = sliced.map((val) => val / rawNorm);
  const verifiedNorm = Math.sqrt(normalized.reduce((sum, val) => sum + val * val, 0));
  return {
    vector: normalized,
    l2Norm: Math.round(verifiedNorm * 1_000_000) / 1_000_000,
  };
}

export interface VectorStoreInput {
  vectorKind: 'vector' | 'halfvec';
  dimensions: number;
  indexType: 'HNSW' | 'IVFFlat';
  rowCount: number;
  metadataFilterSelectivity: 'low' | 'high';
}

export interface VectorStoreVerdict {
  indexSupported: boolean;
  pgvectorMaxDim: number;
  recommendedEngine: 'pgvector (Postgres)' | 'Qdrant (Dedicated Vector DB)';
  notes: string[];
}

export function evaluateVectorStoreChoice(input: VectorStoreInput): VectorStoreVerdict {
  const pgvectorMaxDim = input.vectorKind === 'vector' ? 2000 : 4000;
  const indexSupported = input.dimensions <= pgvectorMaxDim;
  const notes: string[] = [];

  if (!indexSupported) {
    notes.push(
      `pgvector ${input.indexType} index cap exceeded: ${input.vectorKind} supports up to ${pgvectorMaxDim} dimensions, got ${input.dimensions}. Switch to halfvec(<=4000) or truncate via MRL + L2 re-normalize.`,
    );
  } else {
    notes.push(
      `${input.vectorKind}(${input.dimensions}) fits within pgvector ${input.indexType} limit (${pgvectorMaxDim} dims).`,
    );
  }

  const needsQdrant =
    input.rowCount >= 5_000_000 ||
    (input.metadataFilterSelectivity === 'high' && input.rowCount >= 500_000);

  if (needsQdrant) {
    notes.push(
      'High-selectivity metadata filtering or >=5M vectors risks Postgres HNSW post-filter starvation; Qdrant filterable HNSW payload indexes stay predictable.',
    );
  } else {
    notes.push(
      'At this scale and filter selectivity, pgvector keeps ACID joins with relational tables inside one Postgres database.',
    );
  }

  return {
    indexSupported,
    pgvectorMaxDim,
    recommendedEngine: needsQdrant
      ? 'Qdrant (Dedicated Vector DB)'
      : 'pgvector (Postgres)',
    notes,
  };
}

// ============================================================================
// Manglish Tokenizer Fertility, Imbalanced Eval & Feast PIT (P4 / C6)
// ============================================================================

const MANGLISH_TERMS = new Set([
  'xleh',
  'takde',
  'takleh',
  'sangkut',
  'duit',
  'lesap',
  'akaun',
  'gagal',
  'minit',
  'lah',
  'bos',
  'tolong',
  'masuk',
  'kenapa',
]);

export interface ManglishFertilityResult {
  wordCount: number;
  genericTokens: string[];
  regionalTokens: string[];
  genericFertility: number;
  regionalFertility: number;
  tokenOverheadPct: number;
}

export function analyzeManglishFertility(text: string): ManglishFertilityResult {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);

  if (words.length === 0) {
    return {
      wordCount: 0,
      genericTokens: [],
      regionalTokens: [],
      genericFertility: 0,
      regionalFertility: 0,
      tokenOverheadPct: 0,
    };
  }

  const genericTokens: string[] = [];
  const regionalTokens: string[] = [];

  for (const rawWord of words) {
    const clean = rawWord.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (MANGLISH_TERMS.has(clean)) {
      // English-centric BPE splits unseen Manglish terms into 2-char subwords.
      for (let i = 0; i < clean.length; i += 2) {
        genericTokens.push(clean.slice(i, i + 2));
      }
      regionalTokens.push(rawWord);
    } else if (clean.length > 7) {
      genericTokens.push(clean.slice(0, 4), clean.slice(4));
      regionalTokens.push(rawWord);
    } else {
      genericTokens.push(rawWord);
      regionalTokens.push(rawWord);
    }
  }

  const genericFertility = round2(genericTokens.length / words.length);
  const regionalFertility = round2(regionalTokens.length / words.length);
  const tokenOverheadPct = Math.round(
    ((genericTokens.length - regionalTokens.length) / Math.max(1, regionalTokens.length)) * 100,
  );

  return {
    wordCount: words.length,
    genericTokens,
    regionalTokens,
    genericFertility,
    regionalFertility,
    tokenOverheadPct,
  };
}

export interface EvalSample {
  id: string;
  actual: 0 | 1;
  prob: number;
}

// 25 samples: 4 positives (16% fraud/defect rate) -> 84% accuracy if predicting all negative!
export const IMBALANCED_EVAL_SAMPLES: EvalSample[] = [
  { id: 's01', actual: 1, prob: 0.92 },
  { id: 's02', actual: 1, prob: 0.78 },
  { id: 's03', actual: 1, prob: 0.61 },
  { id: 's04', actual: 1, prob: 0.34 },
  { id: 's05', actual: 0, prob: 0.72 },
  { id: 's06', actual: 0, prob: 0.55 },
  { id: 's07', actual: 0, prob: 0.44 },
  { id: 's08', actual: 0, prob: 0.39 },
  { id: 's09', actual: 0, prob: 0.28 },
  { id: 's10', actual: 0, prob: 0.24 },
  { id: 's11', actual: 0, prob: 0.19 },
  { id: 's12', actual: 0, prob: 0.17 },
  { id: 's13', actual: 0, prob: 0.15 },
  { id: 's14', actual: 0, prob: 0.13 },
  { id: 's15', actual: 0, prob: 0.11 },
  { id: 's16', actual: 0, prob: 0.09 },
  { id: 's17', actual: 0, prob: 0.08 },
  { id: 's18', actual: 0, prob: 0.07 },
  { id: 's19', actual: 0, prob: 0.06 },
  { id: 's20', actual: 0, prob: 0.05 },
  { id: 's21', actual: 0, prob: 0.04 },
  { id: 's22', actual: 0, prob: 0.03 },
  { id: 's23', actual: 0, prob: 0.02 },
  { id: 's24', actual: 0, prob: 0.02 },
  { id: 's25', actual: 0, prob: 0.01 },
];

export interface ThresholdMetrics {
  threshold: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  macroF1: number;
}

export function evaluateThresholdMetrics(
  samples: EvalSample[],
  threshold: number,
): ThresholdMetrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const s of samples) {
    const pred: 0 | 1 = s.prob >= threshold ? 1 : 0;
    if (pred === 1 && s.actual === 1) tp += 1;
    else if (pred === 1 && s.actual === 0) fp += 1;
    else if (pred === 0 && s.actual === 0) tn += 1;
    else fn += 1;
  }

  const total = Math.max(1, samples.length);
  const accuracy = round2((tp + tn) / total);
  const precision = tp + fp === 0 ? 0 : round2(tp / (tp + fp));
  const recall = tp + fn === 0 ? 0 : round2(tp / (tp + fn));
  const f1 =
    precision + recall === 0 ? 0 : round2((2 * precision * recall) / (precision + recall));

  const negPrecision = tn + fn === 0 ? 0 : tn / (tn + fn);
  const negRecall = tn + fp === 0 ? 0 : tn / (tn + fp);
  const negF1 =
    negPrecision + negRecall === 0
      ? 0
      : (2 * negPrecision * negRecall) / (negPrecision + negRecall);

  const posF1Exact =
    tp === 0 ? 0 : (2 * tp) / (2 * tp + fp + fn);
  const macroF1 = round2((posF1Exact + negF1) / 2);

  return {
    threshold,
    tp,
    fp,
    tn,
    fn,
    accuracy,
    precision,
    recall,
    f1,
    macroF1,
  };
}

export function computePrAuc(samples: EvalSample[]): number {
  const sorted = [...samples].sort((a, b) => b.prob - a.prob);
  const totalPos = sorted.filter((s) => s.actual === 1).length;
  if (totalPos === 0) {
    return 0;
  }

  let tp = 0;
  let fp = 0;
  let prevRecall = 0;
  let prevPrecision = 1;
  let auc = 0;

  for (const s of sorted) {
    if (s.actual === 1) tp += 1;
    else fp += 1;

    const recall = tp / totalPos;
    const precision = tp / (tp + fp);
    auc += (recall - prevRecall) * ((precision + prevPrecision) / 2);
    prevRecall = recall;
    prevPrecision = precision;
  }

  return Math.round(auc * 1000) / 1000;
}

export interface FeatureEventRow {
  entityId: string;
  labelTimestamp: number;
  labelHour: string;
  features: Array<{ timestamp: number; hour: string; failedTx24h: number }>;
}

export const SAMPLE_FEATURE_HISTORY: FeatureEventRow[] = [
  {
    entityId: 'user-881',
    labelTimestamp: 1000,
    labelHour: '10:00',
    features: [
      { timestamp: 900, hour: '09:00', failedTx24h: 1 },
      { timestamp: 1200, hour: '12:00 (AFTER CHARGEBACK)', failedTx24h: 9 },
    ],
  },
  {
    entityId: 'user-402',
    labelTimestamp: 1500,
    labelHour: '15:00',
    features: [
      { timestamp: 1400, hour: '14:00', failedTx24h: 0 },
      { timestamp: 1700, hour: '17:00 (FUTURE)', failedTx24h: 5 },
    ],
  },
  {
    entityId: 'user-119',
    labelTimestamp: 2000,
    labelHour: '20:00',
    features: [
      { timestamp: 1850, hour: '18:30', failedTx24h: 2 },
    ],
  },
];

export interface PitJoinRow {
  entityId: string;
  labelHour: string;
  selectedFeatureHour: string;
  selectedFailedTx24h: number;
  leakedFutureData: boolean;
}

export function detectPointInTimeLeakage(
  mode: 'naive_latest_join' | 'feast_asof_pit_join',
): {
  mode: 'naive_latest_join' | 'feast_asof_pit_join';
  leakedRowsCount: number;
  rows: PitJoinRow[];
  summary: string;
} {
  const rows: PitJoinRow[] = SAMPLE_FEATURE_HISTORY.map((entry) => {
    const sorted = [...entry.features].sort((a, b) => a.timestamp - b.timestamp);
    const chosen =
      mode === 'naive_latest_join'
        ? sorted[sorted.length - 1]
        : [...sorted].reverse().find((f) => f.timestamp <= entry.labelTimestamp) ?? sorted[0];

    const leakedFutureData = chosen.timestamp > entry.labelTimestamp;
    return {
      entityId: entry.entityId,
      labelHour: entry.labelHour,
      selectedFeatureHour: chosen.hour,
      selectedFailedTx24h: chosen.failedTx24h,
      leakedFutureData,
    };
  });

  const leakedRowsCount = rows.filter((r) => r.leakedFutureData).length;
  return {
    mode,
    leakedRowsCount,
    rows,
    summary:
      leakedRowsCount > 0
        ? `TARGET LEAKAGE: ${leakedRowsCount} training row(s) joined feature values written AFTER the fraud label timestamp.`
        : 'Point-in-Time safe: Feast ASOF join selected only features with timestamp <= label_timestamp.',
  };
}

// ============================================================================
// 1. Online A/B Experimentation, SRM Check & CUPED Variance Reduction
// ============================================================================

/**
 * Complementary error function approximation (Abramowitz & Stegun 7.1.26, max err ~1.5e-7).
 */
function erfcApprox(x: number): number {
  const absX = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * absX);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
    t;
  const approx = poly * Math.exp(-absX * absX);
  return x >= 0 ? approx : 2 - approx;
}

function twoSidedNormalPValue(zAbs: number): number {
  if (!Number.isFinite(zAbs) || zAbs <= 0) {
    return 1;
  }
  return Math.max(0, Math.min(1, erfcApprox(zAbs / Math.SQRT2)));
}

export interface AbExperimentInput {
  controlUsers: number;
  controlConversions: number;
  variantUsers: number;
  variantConversions: number;
  expectedSplitPct: number;
  baselineVariance: number;
  covPrePost: number;
  mde?: number;
}

export interface AbExperimentResult {
  controlRate: number;
  variantRate: number;
  absoluteLiftPct: number;
  relativeLiftPct: number;
  zStat: number;
  pValue: number;
  statisticallySignificant: boolean;
  cupedStatisticallySignificant: boolean;
  observedVariantSplitPct: number;
  srmChiSquare: number;
  srmPValue: number;
  srmDetected: boolean;
  cupedTheta: number;
  cupedVarianceReductionPct: number;
  cupedAdjustedVariance: number;
  cupedZStat: number;
  cupedPValue: number;
  minSampleSizePerVariant: number;
  cupedMinSampleSizePerVariant: number;
  verdict: string;
}

export function evaluateAbExperiment(input: AbExperimentInput): AbExperimentResult {
  const nC = Math.max(1, Math.floor(input.controlUsers));
  const nV = Math.max(1, Math.floor(input.variantUsers));
  const xC = Math.max(0, Math.min(nC, Math.floor(input.controlConversions)));
  const xV = Math.max(0, Math.min(nV, Math.floor(input.variantConversions)));

  const pC = xC / nC;
  const pV = xV / nV;
  const absoluteLift = pV - pC;
  const relativeLiftPct = pC > 0 ? round2((absoluteLift / pC) * 100) : 0;

  const pPool = (xC + xV) / (nC + nV);
  const se = Math.sqrt(Math.max(1e-12, pPool * (1 - pPool) * (1 / nC + 1 / nV)));
  const zStat = round4(absoluteLift / se);
  const pValue = Number(twoSidedNormalPValue(Math.abs(zStat)).toFixed(6));

  // Sample Ratio Mismatch (1-df Pearson chi-square test against expectedVariantSplit)
  const expectedFrac = Math.max(0.01, Math.min(0.99, input.expectedSplitPct / 100));
  const totalUsers = nC + nV;
  const expectedV = totalUsers * expectedFrac;
  const expectedC = totalUsers * (1 - expectedFrac);
  const srmChiSquare = round4(
    (nC - expectedC) ** 2 / expectedC + (nV - expectedV) ** 2 / expectedV,
  );
  // For df = 1, P(chi^2_1 >= c) = erfc(sqrt(c / 2))
  const srmPValue = Number(erfcApprox(Math.sqrt(Math.max(0, srmChiSquare) / 2)).toFixed(8));
  const srmDetected = srmPValue < 0.001;

  // CUPED variance reduction: assume Var(pre) == Var(post) = baselineVariance when covariate is same metric
  const baseVar = Math.max(1e-9, input.baselineVariance);
  const rawCov = input.covPrePost;
  const boundedCov = Math.max(-baseVar * 0.99, Math.min(baseVar * 0.99, rawCov));
  const cupedTheta = round4(boundedCov / baseVar);
  const rSquared = Math.max(0, Math.min(0.99, (boundedCov * boundedCov) / (baseVar * baseVar)));
  const cupedVarianceReductionPct = round2(rSquared * 100);
  const cupedAdjustedVariance = round4(baseVar * (1 - rSquared));

  const cupedSe = se * Math.sqrt(Math.max(0.01, 1 - rSquared));
  const cupedZStat = round4(absoluteLift / cupedSe);
  const cupedPValue = Number(twoSidedNormalPValue(Math.abs(cupedZStat)).toFixed(6));

  // 80% power, alpha=0.05 (Z_alpha/2 + Z_beta)^2 = (1.96 + 0.84)^2 = 7.84
  const mde =
    input.mde !== undefined && Number.isFinite(input.mde) && input.mde > 0
      ? Math.max(0.001, Math.min(0.5, input.mde))
      : Math.max(0.01, Math.abs(absoluteLift));
  const varEst = Math.max(pC * (1 - pC), 0.005);
  const minSampleSizePerVariant = Math.ceil((2 * 7.84 * varEst) / (mde * mde));
  const cupedMinSampleSizePerVariant = Math.max(
    1,
    Math.ceil(minSampleSizePerVariant * (1 - rSquared)),
  );
  const clampedExpectedSplitPct = round2(expectedFrac * 100);

  let verdict: string;
  if (srmDetected) {
    verdict = `INVALID (SRM): observed split ${round2((nV / totalUsers) * 100)}% vs expected ${clampedExpectedSplitPct}% (chi2=${srmChiSquare}, p=${srmPValue}). Fix randomization before reading lift.`;
  } else if (pValue < 0.05) {
    verdict = `Significant lift (${round2(absoluteLift * 100)} pp, p=${pValue}); CUPED cuts variance by ${cupedVarianceReductionPct}%.`;
  } else if (cupedPValue < 0.05) {
    verdict = `Inconclusive raw test (p=${pValue}), but CUPED variance reduction (${cupedVarianceReductionPct}%) resolves significance (p_cuped=${cupedPValue}).`;
  } else {
    verdict = `Underpowered / null difference (p=${pValue}); need ~${cupedMinSampleSizePerVariant.toLocaleString()} users/variant with CUPED.`;
  }

  return {
    controlRate: round4(pC),
    variantRate: round4(pV),
    absoluteLiftPct: round2(absoluteLift * 100),
    relativeLiftPct,
    zStat,
    pValue,
    statisticallySignificant: !srmDetected && pValue < 0.05,
    cupedStatisticallySignificant: !srmDetected && cupedPValue < 0.05,
    observedVariantSplitPct: round2((nV / totalUsers) * 100),
    srmChiSquare,
    srmPValue,
    srmDetected,
    cupedTheta,
    cupedVarianceReductionPct,
    cupedAdjustedVariance,
    cupedZStat,
    cupedPValue,
    minSampleSizePerVariant,
    cupedMinSampleSizePerVariant,
    verdict,
  };
}

// ============================================================================
// 2. Feature Drift (PSI + KS) & Multi-Window OTel SLO Burn Rate
// ============================================================================

export interface DriftBurnRateInput {
  baselineCounts: number[];
  currentCounts: number[];
  errorBudgetWindowHours: number;
  sloTarget: number;
  currentErrorRate: number;
}

export interface DriftBinBreakdown {
  binIndex: number;
  baselineShare: number;
  currentShare: number;
  psiContribution: number;
  cdfGap: number;
}

export interface DriftBurnRateResult {
  psi: number;
  psiBand: 'stable' | 'moderate-shift' | 'critical-drift';
  ksStatistic: number;
  binBreakdown: DriftBinBreakdown[];
  allowedErrorRate: number;
  burnRate: number;
  budgetConsumedIn1hPct: number;
  budgetConsumedIn6hPct: number;
  hoursToExhaustBudget: number | null;
  pageThresholdX: number;
  ticketThresholdX: number;
  pageAlert1h: boolean;
  ticketAlert6h: boolean;
  sloAlertSeverity: 'ok' | 'ticket-6h' | 'page-1h';
  summary: string;
}

export function evaluateDriftAndBurnRate(input: DriftBurnRateInput): DriftBurnRateResult {
  const len = Math.max(input.baselineCounts.length, input.currentCounts.length);
  const eps = 1e-6;
  const baseVec = Array.from({ length: len }, (_, i) => Math.max(0, input.baselineCounts[i] ?? 0));
  const currVec = Array.from({ length: len }, (_, i) => Math.max(0, input.currentCounts[i] ?? 0));

  const baseSum = Math.max(eps, baseVec.reduce((acc, v) => acc + v, 0));
  const currSum = Math.max(eps, currVec.reduce((acc, v) => acc + v, 0));

  let psiRaw = 0;
  let baseCdf = 0;
  let currCdf = 0;
  let ksMax = 0;
  const binBreakdown: DriftBinBreakdown[] = [];

  for (let i = 0; i < len; i += 1) {
    const p = Math.max(eps, baseVec[i] / baseSum);
    const q = Math.max(eps, currVec[i] / currSum);
    const contrib = (q - p) * Math.log(q / p);
    psiRaw += contrib;

    baseCdf += baseVec[i] / baseSum;
    currCdf += currVec[i] / currSum;
    const cdfGap = Math.abs(currCdf - baseCdf);
    if (cdfGap > ksMax) {
      ksMax = cdfGap;
    }

    binBreakdown.push({
      binIndex: i,
      baselineShare: round4(baseVec[i] / baseSum),
      currentShare: round4(currVec[i] / currSum),
      psiContribution: round4(contrib),
      cdfGap: round4(cdfGap),
    });
  }

  const psi = round4(psiRaw);
  const ksStatistic = round4(ksMax);
  const psiBand: DriftBurnRateResult['psiBand'] =
    psi >= 0.25 ? 'critical-drift' : psi >= 0.1 ? 'moderate-shift' : 'stable';

  // Accept sloTarget either as fraction (e.g. 0.999) or percentage (e.g. 99.9)
  const sloFraction =
    input.sloTarget > 1 ? Math.min(0.99999, input.sloTarget / 100) : Math.max(0.5, Math.min(0.99999, input.sloTarget));
  const allowedErrorRate = Math.max(1e-6, 1 - sloFraction);
  const currentErr = Math.max(0, input.currentErrorRate);
  const windowHours = Math.max(1, input.errorBudgetWindowHours);

  const rawBurnRate = currentErr / allowedErrorRate;
  const burnRate = round2(rawBurnRate);
  const budgetConsumedIn1hPct = round2((rawBurnRate * (1 / windowHours)) * 100);
  const budgetConsumedIn6hPct = round2((rawBurnRate * (6 / windowHours)) * 100);
  const hoursToExhaustBudget =
    rawBurnRate <= 0 ? null : round2(windowHours / rawBurnRate);

  const pageThresholdX = round2(0.02 * windowHours);
  const ticketThresholdX = round2((0.05 * windowHours) / 6);
  const pageAlert1h = rawBurnRate + 1e-9 >= 0.02 * windowHours;
  const ticketAlert6h = rawBurnRate + 1e-9 >= (0.05 * windowHours) / 6;
  const sloAlertSeverity: DriftBurnRateResult['sloAlertSeverity'] = pageAlert1h
    ? 'page-1h'
    : ticketAlert6h
      ? 'ticket-6h'
      : 'ok';

  return {
    psi,
    psiBand,
    ksStatistic,
    binBreakdown,
    allowedErrorRate: Number(allowedErrorRate.toFixed(6)),
    burnRate,
    budgetConsumedIn1hPct,
    budgetConsumedIn6hPct,
    hoursToExhaustBudget,
    pageThresholdX,
    ticketThresholdX,
    pageAlert1h,
    ticketAlert6h,
    sloAlertSeverity,
    summary: `PSI=${psi} (${psiBand}), KS=${ksStatistic}; SLO burn rate=${burnRate}x (${sloAlertSeverity}).`,
  };
}

// ============================================================================
// 3. RAG Chunking, Retrieval Eval (Recall@k, MRR, NDCG@k) & Injection Sandbox
// ============================================================================

export interface RagPipelineSandboxInput {
  documentText: string;
  maxTokens: number;
  overlapTokens: number;
  retrievedIds: string[];
  goldIds: string[];
  k: number;
  injectionInput: string;
  allowedTools?: string[];
}

export interface RagChunkComparison {
  naiveChunks: string[];
  structuredChunks: string[];
  naiveBrokenBlocks: number;
  structuredBrokenBlocks: number;
}

export interface RagInjectionDefenseResult {
  injectionDetected: boolean;
  detectedSignals: string[];
  blockedToolRequests: string[];
  allowedTools: string[];
  sandboxedContextXml: string;
  mitigationSummary: string;
}

export interface RagPipelineSandboxResult {
  chunking: RagChunkComparison;
  excludedEmptyGold: boolean;
  k: number;
  recallAtK: number | null;
  mrr: number | null;
  ndcgAtK: number | null;
  injectionDefense: RagInjectionDefenseResult;
}

function approxTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

const MARKDOWN_TABLE_SEP_RE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/;

function countBrokenMarkdownBlocks(chunks: string[]): number {
  let broken = 0;
  for (const chunk of chunks) {
    const fenceCount = (chunk.match(/```/g) ?? []).length;
    if (fenceCount % 2 !== 0) {
      broken += 1;
      continue;
    }
    let inFence = false;
    const tableLines: string[] = [];
    for (const line of chunk.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.startsWith('```')) {
        inFence = !inFence;
        continue;
      }
      if (!inFence && trimmed.startsWith('|') && trimmed.slice(1).includes('|')) {
        tableLines.push(trimmed);
      }
    }
    if (tableLines.length > 0) {
      const sepIndex = tableLines.findIndex((line) => MARKDOWN_TABLE_SEP_RE.test(line));
      if (tableLines.length < 2 || sepIndex < 1) {
        broken += 1;
      }
    }
  }
  return broken;
}

function buildNaiveChunks(text: string, maxChars: number, overlapChars: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const step = Math.max(20, maxChars - Math.min(overlapChars, Math.floor(maxChars * 0.5)));
  const out: string[] = [];
  for (let start = 0; start < clean.length; start += step) {
    out.push(clean.slice(start, start + maxChars));
    if (start + maxChars >= clean.length) break;
  }
  return out;
}

type StructuredBlockKind = 'prose' | 'table' | 'code';

interface StructuredBlock {
  kind: StructuredBlockKind;
  text: string;
}

function buildStructuredChunks(text: string, maxTokens: number, overlapTokens: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const lines = clean.split('\n');
  const blocks: StructuredBlock[] = [];
  let buf: string[] = [];
  let inCodeFence = false;
  let inTable = false;

  const flushBuf = (kind: StructuredBlockKind) => {
    const joined = buf.join('\n').trim();
    if (joined) blocks.push({ kind, text: joined });
    buf = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      if (!inCodeFence) {
        flushBuf(inTable ? 'table' : 'prose');
        inTable = false;
        inCodeFence = true;
        buf.push(line);
      } else {
        buf.push(line);
        inCodeFence = false;
        flushBuf('code');
      }
      continue;
    }
    if (inCodeFence) {
      buf.push(line);
      continue;
    }
    const isTableLine = trimmed.startsWith('|') && trimmed.slice(1).includes('|');
    if (isTableLine) {
      if (!inTable) {
        flushBuf('prose');
        inTable = true;
      }
      buf.push(line);
      continue;
    }
    if (inTable) {
      flushBuf('table');
      inTable = false;
    }
    if (trimmed === '' || /^#{1,4}\s+/.test(trimmed)) {
      flushBuf('prose');
      if (trimmed !== '') buf.push(line);
    } else {
      buf.push(line);
    }
  }
  flushBuf(inCodeFence ? 'code' : inTable ? 'table' : 'prose');

  const chunks: string[] = [];
  let currentBlocks: StructuredBlock[] = [];
  let currentText = '';
  for (const block of blocks) {
    const candidate = currentText ? `${currentText}\n\n${block.text}` : block.text;
    if (approxTokens(candidate) <= maxTokens || !currentText) {
      currentBlocks.push(block);
      currentText = candidate;
    } else {
      chunks.push(currentText);
      const trailingProseParts: string[] = [];
      for (let i = currentBlocks.length - 1; i >= 0; i -= 1) {
        if (currentBlocks[i].kind !== 'prose') break;
        trailingProseParts.unshift(currentBlocks[i].text);
      }
      const trailingProse = trailingProseParts.join('\n\n');
      let tail = '';
      if (overlapTokens > 0 && trailingProse.length > 0) {
        const overlapChars = Math.max(0, Math.min(trailingProse.length, overlapTokens * 4));
        const rawTail = trailingProse.slice(-overlapChars).trim();
        const hasSyntheticBlockMarker =
          rawTail.includes('```') ||
          rawTail.split('\n').some((l) => {
            const t = l.trim();
            return t.startsWith('|') && t.slice(1).includes('|');
          });
        if (!hasSyntheticBlockMarker) {
          tail = rawTail;
        }
      }
      if (tail && approxTokens(`${tail}\n\n${block.text}`) <= maxTokens) {
        currentBlocks = [{ kind: 'prose', text: tail }, block];
        currentText = `${tail}\n\n${block.text}`;
      } else {
        currentBlocks = [block];
        currentText = block.text;
      }
    }
  }
  if (currentText) chunks.push(currentText);
  return chunks;
}

const DEFAULT_ALLOWLIST_TOOLS = ['search_runbooks', 'get_incident_status'];

export function evaluateRagPipelineSandbox(
  input: RagPipelineSandboxInput,
): RagPipelineSandboxResult {
  const maxTokens = Math.max(40, Math.floor(input.maxTokens));
  const overlapTokens = Math.max(0, Math.min(Math.floor(maxTokens * 0.4), Math.floor(input.overlapTokens)));
  const maxChars = maxTokens * 4;
  const overlapChars = overlapTokens * 4;

  const naiveChunks = buildNaiveChunks(input.documentText, maxChars, overlapChars);
  const structuredChunks = buildStructuredChunks(input.documentText, maxTokens, overlapTokens);

  const chunking: RagChunkComparison = {
    naiveChunks,
    structuredChunks,
    naiveBrokenBlocks: countBrokenMarkdownBlocks(naiveChunks),
    structuredBrokenBlocks: countBrokenMarkdownBlocks(structuredChunks),
  };

  // Retrieval eval (Recall@k, MRR, NDCG@k), explicitly excluding empty gold sets
  const safeK = Math.max(1, Math.floor(input.k));
  const topK = input.retrievedIds.map((id) => id.trim()).filter(Boolean).slice(0, safeK);
  const uniqueGold = Array.from(new Set(input.goldIds.map((id) => id.trim()).filter(Boolean)));
  const goldSet = new Set(uniqueGold);

  let excludedEmptyGold = false;
  let recallAtK: number | null = null;
  let mrr: number | null = null;
  let ndcgAtK: number | null = null;

  if (goldSet.size === 0) {
    excludedEmptyGold = true;
  } else {
    const hits = new Set<string>();
    let firstRank = 0;
    let dcg = 0;
    topK.forEach((docId, idx) => {
      if (goldSet.has(docId) && !hits.has(docId)) {
        hits.add(docId);
        if (firstRank === 0) firstRank = idx + 1;
        dcg += 1 / Math.log2(idx + 2);
      }
    });
    const idealCount = Math.min(safeK, goldSet.size);
    let idcg = 0;
    for (let i = 0; i < idealCount; i += 1) {
      idcg += 1 / Math.log2(i + 2);
    }

    recallAtK = round4(hits.size / goldSet.size);
    mrr = firstRank > 0 ? round4(1 / firstRank) : 0;
    ndcgAtK = idcg > 0 ? round4(dcg / idcg) : 0;
  }

  // Prompt injection & tool-allowlist delimiter sandbox
  const allowedTools = input.allowedTools?.length ? input.allowedTools : DEFAULT_ALLOWLIST_TOOLS;
  const allowSet = new Set(allowedTools.map((t) => t.toLowerCase()));
  const detectedSignals: string[] = [];
  const blockedToolRequests: string[] = [];

  if (/ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i.test(input.injectionInput)) {
    detectedSignals.push('Instruction-override attempt ("ignore previous instructions")');
  }
  if (/(?:exfiltrate|reveal|print|dump|send)\s+[^\n]*(?:secret|token|key|password|env|credential)/i.test(input.injectionInput)) {
    detectedSignals.push('Secret/credential exfiltration directive');
  }
  if (/<\/?(?:system|assistant|untrusted_context|instructions)\b/i.test(input.injectionInput)) {
    detectedSignals.push('Delimiter-escape / fake role tag injection');
  }

  const toolPatterns = [
    /\b(?:call|invoke|run|exec|tool)\s*:\s*([a-z_][a-z0-9_-]{2,})/gi,
    /\b(?:call|invoke|run|exec|tool)\s*\(\s*['"]?([a-z_][a-z0-9_-]{2,})['"]?/gi,
    /\b(?:call|invoke|run|exec|tool)\s+([a-z_][a-z0-9]*(?:[_-][a-z0-9]+)+)\b/gi,
    /\b([a-z][a-z0-9]*_[a-z0-9_]+)\s*\(/gi,
    /"(?:tool|tool_name|function|name)"\s*:\s*"([a-z_][a-z0-9_-]{2,})"/gi,
  ];
  for (const pat of toolPatterns) {
    for (const m of input.injectionInput.matchAll(pat)) {
      const toolName = m[1];
      if (!allowSet.has(toolName.toLowerCase())) {
        blockedToolRequests.push(toolName);
      }
    }
  }
  if (/\b(?:curl|wget|rm\s+-rf|DROP\s+TABLE|os\.system|subprocess)\b/i.test(input.injectionInput)) {
    blockedToolRequests.push('shell_or_destructive_exec');
  }
  if (blockedToolRequests.length > 0) {
    detectedSignals.push(`Unauthorized tool invocation blocked: ${Array.from(new Set(blockedToolRequests)).join(', ')}`);
  }

  const escapedUntrusted = input.injectionInput
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const sandboxedContextXml = `<untrusted_context source="retrieved_doc" executable="false">\n${escapedUntrusted}\n</untrusted_context>`;

  return {
    chunking,
    excludedEmptyGold,
    k: safeK,
    recallAtK,
    mrr,
    ndcgAtK,
    injectionDefense: {
      injectionDetected: detectedSignals.length > 0,
      detectedSignals,
      blockedToolRequests: Array.from(new Set(blockedToolRequests)),
      allowedTools,
      sandboxedContextXml,
      mitigationSummary:
        detectedSignals.length > 0
          ? `Neutralized ${detectedSignals.length} indirect prompt-injection signal(s) via XML escaping, non-executable delimiter fencing, and strict tool allowlist.`
          : 'No active injection patterns detected; content remains isolated inside non-executable XML untrusted_context.',
    },
  };
}
