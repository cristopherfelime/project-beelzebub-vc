import { useMemo, useState } from 'react';
import { CheckIcon } from '../components/UiIcons';
import {
  IMBALANCED_EVAL_SAMPLES,
  analyzeManglishFertility,
  calculateVramBudget,
  computePrAuc,
  detectPointInTimeLeakage,
  embedFintechQuery,
  evaluateThresholdMetrics,
  evaluateVectorStoreChoice,
  runHybridRagSearch,
  truncateAndNormalizeMrl,
  type QuantPrecision,
} from '../engines/mlopsEngine';

type MlOpsTab = 'vram' | 'rag' | 'eval-pit';

const PRECISIONS: QuantPrecision[] = ['FP16', 'BF16', 'INT8', 'Q4_K_M', 'QLoRA-4bit'];

export function MlOpsGenAiLab({
  completedActivities,
  onCompleteActivity,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
}) {
  const [tab, setTab] = useState<MlOpsTab>('vram');

  // Tab 1: VRAM & Quantization Budgeter
  const [paramsBillions, setParamsBillions] = useState<number>(7);
  const [precision, setPrecision] = useState<QuantPrecision>('Q4_K_M');
  const [contextLength, setContextLength] = useState<number>(4096);
  const [batchSize, setBatchSize] = useState<number>(1);

  // Tab 2: Hybrid RAG + MRL + pgvector
  const [ragQuery, setRagQuery] = useState<string>(
    'FPX-504 DuitNow wallet balance missing TAC xleh masuk',
  );
  const [rrfK, setRrfK] = useState<number>(60);
  const [mrlTargetDim, setMrlTargetDim] = useState<number>(8);
  const [mrlNormalize, setMrlNormalize] = useState<boolean>(true);
  const [vectorKind, setVectorKind] = useState<'vector' | 'halfvec'>('vector');
  const [indexDims, setIndexDims] = useState<number>(3072);
  const [indexType, setIndexType] = useState<'HNSW' | 'IVFFlat'>('HNSW');
  const [rowCount, setRowCount] = useState<number>(250_000);
  const [filterSelectivity, setFilterSelectivity] = useState<'low' | 'high'>('low');

  // Tab 3: Manglish Tokenizer, Threshold / Macro-F1 & Feast PIT
  const [manglishText, setManglishText] = useState<string>(
    'Bos akaun sangkut xleh login takde TAC duit lesap 10 minit gagal lah',
  );
  const [threshold, setThreshold] = useState<number>(0.5);
  const [pitMode, setPitMode] = useState<'naive_latest_join' | 'feast_asof_pit_join'>(
    'naive_latest_join',
  );

  const vram = useMemo(
    () => calculateVramBudget({ paramsBillions, precision, contextLength, batchSize }),
    [paramsBillions, precision, contextLength, batchSize],
  );
  const ragHits = useMemo(() => runHybridRagSearch(ragQuery, rrfK), [ragQuery, rrfK]);
  const mrlResult = useMemo(() => {
    const baseVec = embedFintechQuery(ragQuery, 12);
    return truncateAndNormalizeMrl(baseVec, mrlTargetDim, mrlNormalize);
  }, [ragQuery, mrlTargetDim, mrlNormalize]);
  const vectorStore = useMemo(
    () =>
      evaluateVectorStoreChoice({
        vectorKind,
        dimensions: indexDims,
        indexType,
        rowCount,
        metadataFilterSelectivity: filterSelectivity,
      }),
    [vectorKind, indexDims, indexType, rowCount, filterSelectivity],
  );
  const fertility = useMemo(() => analyzeManglishFertility(manglishText), [manglishText]);
  const thresholdMetrics = useMemo(
    () => evaluateThresholdMetrics(IMBALANCED_EVAL_SAMPLES, threshold),
    [threshold],
  );
  const prAuc = useMemo(() => computePrAuc(IMBALANCED_EVAL_SAMPLES), []);
  const pitResult = useMemo(() => detectPointInTimeLeakage(pitMode), [pitMode]);

  const isDone = (id: string) => completedActivities.includes(id);

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="MLOps and GenAI Labs">
        <button
          type="button"
          className={`tab-btn ${tab === 'vram' ? 'active' : ''}`}
          onClick={() => setTab('vram')}
        >
          <span>1. VRAM &amp; Quantization Budgeter</span>
          {isDone('mlops-vram-budget') && <CheckIcon size={12} />}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'rag' ? 'active' : ''}`}
          onClick={() => setTab('rag')}
        >
          <span>2. Hybrid RAG, MRL &amp; pgvector</span>
          {isDone('mlops-hybrid-rag') && <CheckIcon size={12} />}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'eval-pit' ? 'active' : ''}`}
          onClick={() => setTab('eval-pit')}
        >
          <span>3. Manglish, Imbalanced Eval &amp; Feast PIT</span>
          {isDone('mlops-manglish-eval') && <CheckIcon size={12} />}
        </button>
      </div>

      {tab === 'vram' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">LLM VRAM &amp; Quantization Budgeter (1B–70B)</h2>
              <p className="panel-subtitle">
                Size weights, KV cache, and QLoRA training states against RTX 4070 (8 GB), 32 GB
                RAM, and Vertex AI L4 (24 GB).
              </p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${isDone('mlops-vram-budget') ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => onCompleteActivity('mlops-vram-budget')}
            >
              {isDone('mlops-vram-budget') ? 'Completed: VRAM Budgeter' : 'Mark VRAM Lab Complete'}
            </button>
          </div>

          <div className="row-wrap">
            <span className="field-label">Precision:</span>
            {PRECISIONS.map((p) => (
              <button
                key={p}
                type="button"
                className={`pill ${precision === p ? 'active' : ''}`}
                onClick={() => setPrecision(p)}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="grid-3">
            <div className="field">
              <label className="field-label" htmlFor="params-slider">
                Model Size: {paramsBillions}B params
              </label>
              <input
                id="params-slider"
                className="slider"
                type="range"
                min={1}
                max={70}
                value={paramsBillions}
                onChange={(e) => setParamsBillions(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="ctx-slider">
                Context Length: {contextLength} tokens
              </label>
              <input
                id="ctx-slider"
                className="slider"
                type="range"
                min={512}
                max={32768}
                step={512}
                value={contextLength}
                onChange={(e) => setContextLength(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="batch-slider">
                Batch Size: {batchSize}
              </label>
              <input
                id="batch-slider"
                className="slider"
                type="range"
                min={1}
                max={16}
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="metric-grid">
            <div className="metric-card">
              <span className="metric-value">{vram.totalVramGb} GB</span>
              <span className="metric-label">Total Memory Footprint</span>
            </div>
            <div className="metric-card">
              <span className="metric-value">{vram.weightsGb} GB</span>
              <span className="metric-label">Base Weights ({precision})</span>
            </div>
            <div className="metric-card">
              <span className="metric-value">{vram.kvCacheGb} GB</span>
              <span className="metric-label">KV Cache</span>
            </div>
            <div className="metric-card">
              <span className="metric-value">
                {(vram.trainingOverheadGb + vram.cudaRuntimeGb).toFixed(2)} GB
              </span>
              <span className="metric-label">CUDA + LoRA/Optimizer</span>
            </div>
          </div>

          <div className="grid-3">
            {vram.targets.map((target) => (
              <div
                key={target.name}
                className={`callout ${
                  target.status === 'fits'
                    ? 'callout-ok'
                    : target.status === 'tight'
                      ? 'callout-warn'
                      : 'callout-err'
                }`}
              >
                <div className="row-wrap">
                  <strong>{target.name}</strong>
                  <span
                    className={`badge ${
                      target.status === 'fits'
                        ? 'badge-ok'
                        : target.status === 'tight'
                          ? 'badge-warn'
                          : 'badge-err'
                    }`}
                  >
                    {target.status.toUpperCase()} ({target.utilizationPct}%)
                  </span>
                </div>
                <div className="progress-bar" style={{ marginTop: 10 }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.min(100, target.utilizationPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'rag' && (
        <div className="stack">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  Hybrid RAG (Dense + BM25 + RRF) over Malaysian Fintech Runbooks
                </h2>
                <p className="panel-subtitle">
                  Combine exact error codes (<code>FPX-504</code>, <code>TAC xleh</code>) with
                  semantic meaning via <code>1 / (k + rank)</code>.
                </p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${isDone('mlops-hybrid-rag') ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => onCompleteActivity('mlops-hybrid-rag')}
              >
                {isDone('mlops-hybrid-rag') ? 'Completed: Hybrid RAG' : 'Mark RAG Lab Complete'}
              </button>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label" htmlFor="rag-query-input">
                  Search Query
                </label>
                <input
                  id="rag-query-input"
                  className="input"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="rrf-k-slider">
                  RRF Smoothing Constant k = {rrfK}
                </label>
                <input
                  id="rrf-k-slider"
                  className="slider"
                  type="range"
                  min={1}
                  max={100}
                  value={rrfK}
                  onChange={(e) => setRrfK(Number(e.target.value))}
                />
              </div>
            </div>

            <table className="table">
              <thead>
                <tr>
                  <th>Doc</th>
                  <th>Dense Sim (Rank)</th>
                  <th>BM25 (Rank)</th>
                  <th>RRF Score</th>
                </tr>
              </thead>
              <tbody>
                {ragHits.map((hit) => (
                  <tr key={hit.doc.id}>
                    <td>
                      <strong>{hit.doc.title}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{hit.doc.text}</div>
                    </td>
                    <td className="mono">
                      {hit.denseScore} (#{hit.denseRank})
                    </td>
                    <td className="mono">
                      {hit.bm25Score} (#{hit.lexicalRank})
                    </td>
                    <td className="mono">
                      <span className="badge badge-accent">{hit.rrfScore.toFixed(5)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  Matryoshka (MRL) Truncation + L2 Norm &amp; pgvector vs Qdrant
                </h2>
                <p className="panel-subtitle">
                  Verify unit norm restoration after MRL slicing and check Postgres{' '}
                  <code>vector</code> (2,000-dim) vs <code>halfvec</code> (4,000-dim) index limits.
                </p>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label" htmlFor="mrl-dim-slider">
                  MRL Slice Dimension: {mrlTargetDim} / 12
                </label>
                <input
                  id="mrl-dim-slider"
                  className="slider"
                  type="range"
                  min={2}
                  max={12}
                  value={mrlTargetDim}
                  onChange={(e) => setMrlTargetDim(Number(e.target.value))}
                />
              </div>

              <div className="field">
                <span className="field-label">Post-Slice L2 Normalization</span>
                <div className="row-wrap">
                  <button
                    type="button"
                    className={`pill ${mrlNormalize ? 'active' : ''}`}
                    onClick={() => setMrlNormalize(true)}
                  >
                    L2 Re-normalize (ON)
                  </button>
                  <button
                    type="button"
                    className={`pill ${!mrlNormalize ? 'active' : ''}`}
                    onClick={() => setMrlNormalize(false)}
                  >
                    Raw Slice (OFF)
                  </button>
                  <span className="badge badge-accent mono">||v||2 = {mrlResult.l2Norm}</span>
                </div>
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <span className="field-label">pgvector Column Type</span>
                <div className="row-wrap">
                  {(['vector', 'halfvec'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      className={`pill ${vectorKind === kind ? 'active' : ''}`}
                      onClick={() => setVectorKind(kind)}
                    >
                      {kind}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="pgvec-dim-select">
                  Embedding Dimensions
                </label>
                <select
                  id="pgvec-dim-select"
                  className="select"
                  value={indexDims}
                  onChange={(e) => setIndexDims(Number(e.target.value))}
                >
                  <option value={768}>768 (MRL / BGE-base)</option>
                  <option value={1536}>1536 (text-embedding-3-small)</option>
                  <option value={3072}>3072 (text-embedding-3-large)</option>
                  <option value={4096}>4096 (4k dense)</option>
                </select>
              </div>

              <div className="field">
                <span className="field-label">Index &amp; Filter Selectivity</span>
                <div className="row-wrap">
                  {(['HNSW', 'IVFFlat'] as const).map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`pill ${indexType === idx ? 'active' : ''}`}
                      onClick={() => setIndexType(idx)}
                    >
                      {idx}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`pill ${filterSelectivity === 'high' ? 'active' : ''}`}
                    onClick={() =>
                      setFilterSelectivity((prev) => (prev === 'high' ? 'low' : 'high'))
                    }
                  >
                    Filter: {filterSelectivity}
                  </button>
                </div>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="row-count-slider">
                Corpus Vectors: {rowCount.toLocaleString()}
              </label>
              <input
                id="row-count-slider"
                className="slider"
                type="range"
                min={50_000}
                max={8_000_000}
                step={250_000}
                value={rowCount}
                onChange={(e) => setRowCount(Number(e.target.value))}
              />
            </div>

            <div className={`callout ${vectorStore.indexSupported ? 'callout-ok' : 'callout-err'}`}>
              <strong>Engine Verdict:</strong> {vectorStore.recommendedEngine} (pgvector{' '}
              <code>{vectorKind}</code> max={vectorStore.pgvectorMaxDim})
              <ul style={{ margin: '8px 0 0 18px', padding: 0 }}>
                {vectorStore.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'eval-pit' && (
        <div className="stack">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  Manglish Tokenizer Fertility Comparator (P4 / C6)
                </h2>
                <p className="panel-subtitle">
                  Compare subword fragmentation on Malaysian Manglish complaints between generic
                  English BPE and regional SEA tokenization.
                </p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${isDone('mlops-manglish-eval') ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => onCompleteActivity('mlops-manglish-eval')}
              >
                {isDone('mlops-manglish-eval')
                  ? 'Completed: Manglish & Eval'
                  : 'Mark Eval & PIT Complete'}
              </button>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="manglish-input">
                Manglish Customer Ticket
              </label>
              <input
                id="manglish-input"
                className="input"
                value={manglishText}
                onChange={(e) => setManglishText(e.target.value)}
              />
            </div>

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">{fertility.genericFertility}</span>
                <span className="metric-label">Generic Tokens / Word</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{fertility.regionalFertility}</span>
                <span className="metric-label">Regional Tokens / Word</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">+{fertility.tokenOverheadPct}%</span>
                <span className="metric-label">Extra Token Tax (Generic)</span>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <span className="field-label">
                  Generic English BPE ({fertility.genericTokens.length} tokens)
                </span>
                <div className="token-strip">
                  {fertility.genericTokens.map((tok, i) => (
                    <span key={i} className="token-chip slang">
                      {tok}
                    </span>
                  ))}
                </div>
              </div>
              <div className="field">
                <span className="field-label">
                  Regional SEA Tokenizer ({fertility.regionalTokens.length} tokens)
                </span>
                <div className="token-strip">
                  {fertility.regionalTokens.map((tok, i) => (
                    <span key={i} className="token-chip">
                      {tok}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Imbalanced Threshold &amp; PR-AUC Lab</h2>
                  <p className="panel-subtitle">
                    16% positive fraud class — watch why Accuracy misleads while Macro-F1 &amp;
                    PR-AUC expose errors.
                  </p>
                </div>
                <span className="badge badge-accent">PR-AUC = {prAuc}</span>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="threshold-slider">
                  Decision Threshold: {threshold.toFixed(2)}
                </label>
                <input
                  id="threshold-slider"
                  className="slider"
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.05}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                />
              </div>

              <div className="confusion-grid">
                <div className="metric-card">
                  <span className="metric-value">{thresholdMetrics.tp}</span>
                  <span className="metric-label">TP (Fraud Caught)</span>
                </div>
                <div className="metric-card">
                  <span className="metric-value">{thresholdMetrics.fp}</span>
                  <span className="metric-label">FP (False Alarm)</span>
                </div>
                <div className="metric-card">
                  <span className="metric-value">{thresholdMetrics.fn}</span>
                  <span className="metric-label">FN (Missed Fraud)</span>
                </div>
                <div className="metric-card">
                  <span className="metric-value">{thresholdMetrics.tn}</span>
                  <span className="metric-label">TN (Legit Passed)</span>
                </div>
              </div>

              <div className="row-wrap">
                <span className="badge">Accuracy: {thresholdMetrics.accuracy}</span>
                <span className="badge badge-accent">Precision: {thresholdMetrics.precision}</span>
                <span className="badge badge-ok">Recall: {thresholdMetrics.recall}</span>
                <span className="badge badge-warn">Macro-F1: {thresholdMetrics.macroF1}</span>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Feast Point-in-Time (ASOF) Leakage Detector</h2>
                  <p className="panel-subtitle">
                    Prevent offline training from reading future feature updates written after the
                    label timestamp.
                  </p>
                </div>
              </div>

              <div className="row-wrap">
                <button
                  type="button"
                  className={`pill ${pitMode === 'naive_latest_join' ? 'active' : ''}`}
                  onClick={() => setPitMode('naive_latest_join')}
                >
                  Naive Latest Join
                </button>
                <button
                  type="button"
                  className={`pill ${pitMode === 'feast_asof_pit_join' ? 'active' : ''}`}
                  onClick={() => setPitMode('feast_asof_pit_join')}
                >
                  Feast ASOF PIT Join
                </button>
              </div>

              <div
                className={`callout ${
                  pitResult.leakedRowsCount > 0 ? 'callout-err' : 'callout-ok'
                }`}
              >
                {pitResult.summary}
              </div>

              <table className="table">
                <thead>
                  <tr>
                    <th>Entity</th>
                    <th>Label Time</th>
                    <th>Joined Feature Time</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pitResult.rows.map((row) => (
                    <tr key={row.entityId}>
                      <td className="mono">{row.entityId}</td>
                      <td className="mono">{row.labelHour}</td>
                      <td className="mono">
                        {row.selectedFeatureHour} (fails={row.selectedFailedTx24h})
                      </td>
                      <td>
                        <span
                          className={`badge ${row.leakedFutureData ? 'badge-err' : 'badge-ok'}`}
                        >
                          {row.leakedFutureData ? 'LEAKED' : 'SAFE'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
