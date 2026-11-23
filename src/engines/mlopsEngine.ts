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
