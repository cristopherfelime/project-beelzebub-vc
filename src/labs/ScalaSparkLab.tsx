import { useEffect, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { XMarkIcon } from '../components/UiIcons';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import {
  PACELC_SYSTEMS,
  SCALA_PATTERNS,
  SPARK_PRESET_PIPELINES,
  WAL_CDC_STAGES,
  WIDE_SPARK_OPS,
  calculateRaftQuorum,
  compareLsmVsBtree,
  planSparkDag,
  simulateDeliverySemantics,
} from '../engines/sparkEngine';
import type {
  DeliveryMode,
  SparkOpType,
  SparkPipelineStep,
} from '../engines/sparkEngine';

export type ScalaSparkTab = 'spark' | 'scala' | 'theory';

const SCALA_SPARK_TABS: readonly ScalaSparkTab[] = ['spark', 'scala', 'theory'];

const ALL_SPARK_OPS: SparkOpType[] = [
  'filter',
  'map',
  'flatMap',
  'groupByKey',
  'reduceByKey',
  'repartition',
  'coalesce',
  'broadcastJoin',
  'sortMergeJoin',
];

export function ScalaSparkLab({
  completedActivities,
  onCompleteActivity,
  initialTab,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: ScalaSparkTab;
}) {
  const [activeTab, setActiveTab] = useState<ScalaSparkTab>(initialTab ?? 'spark');
  const { getTabProps } = useTablistKeyboardNav(SCALA_SPARK_TABS, activeTab, setActiveTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Spark DAG Planner state
  const [inputRows, setInputRows] = useState<number>(2_000_000);
  const [partitions, setPartitions] = useState<number>(32);
  const [skewFactor, setSkewFactor] = useState<number>(4);
  const [steps, setSteps] = useState<SparkPipelineStep[]>(
    SPARK_PRESET_PIPELINES[0]?.steps ?? [],
  );
  const [stepSeq, setStepSeq] = useState<number>(100);

  // Scala Type Safety Explorer state
  const [selectedPatternId, setSelectedPatternId] = useState<string>(
    SCALA_PATTERNS[0]?.id ?? '',
  );

  // Distributed Systems Theory state
  const [raftNodes, setRaftNodes] = useState<number>(3);
  const [capFilter, setCapFilter] = useState<'ALL' | 'CP' | 'AP'>('ALL');
  const [writesPerSec, setWritesPerSec] = useState<number>(15000);
  const [pointReadsPerSec, setPointReadsPerSec] = useState<number>(4000);
  const [rangeScansPerSec, setRangeScansPerSec] = useState<number>(500);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(
    'at-least-once-idempotent',
  );
  const [crashMidBatch, setCrashMidBatch] = useState<boolean>(true);
  const [duplicateRatePct, setDuplicateRatePct] = useState<number>(15);

  const sparkPlan = useMemo(
    () =>
      planSparkDag({
        inputRows,
        avgRowBytes: 256,
        partitions,
        skewFactor,
        steps,
      }),
    [inputRows, partitions, skewFactor, steps],
  );

  const activePattern = useMemo(
    () =>
      SCALA_PATTERNS.find((item) => item.id === selectedPatternId) ??
      SCALA_PATTERNS[0],
    [selectedPatternId],
  );

  const raftResult = useMemo(() => calculateRaftQuorum(raftNodes), [raftNodes]);

  const storageResult = useMemo(
    () =>
      compareLsmVsBtree({
        writesPerSec,
        pointReadsPerSec,
        rangeScansPerSec,
      }),
    [writesPerSec, pointReadsPerSec, rangeScansPerSec],
  );

  const deliveryResult = useMemo(
    () =>
      simulateDeliverySemantics(deliveryMode, crashMidBatch, duplicateRatePct),
    [deliveryMode, crashMidBatch, duplicateRatePct],
  );

  const filteredPacelc = useMemo(
    () =>
      capFilter === 'ALL'
        ? PACELC_SYSTEMS
        : PACELC_SYSTEMS.filter((item) => item.cap === capFilter),
    [capFilter],
  );

  const appendSparkOp = (op: SparkOpType) => {
    setStepSeq((prev) => prev + 1);
    setSteps((prev) => [...prev, { id: `custom-${stepSeq}`, op }]);
  };

  const removeSparkStep = (stepId: string) => {
    setSteps((prev) => prev.filter((item) => item.id !== stepId));
  };

  const loadSparkPreset = (presetId: string) => {
    const preset = SPARK_PRESET_PIPELINES.find((p) => p.id === presetId);
    if (!preset) {
      return;
    }
    setSkewFactor(preset.skewFactor);
    setSteps(preset.steps.map((s, idx) => ({ ...s, id: `${preset.id}-${idx}-${stepSeq}` })));
    setStepSeq((prev) => prev + 1);
  };

  const renderCompletionBar = (activityId: string, label: string) => {
    const done = completedActivities.includes(activityId);
    return (
      <div className="row-wrap">
        {done ? (
          <span className="badge badge-ok">Completed: {label}</span>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onCompleteActivity(activityId)}
          >
            Mark Activity Complete ({label})
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Scala, Spark &amp; Distributed Systems Lab</h2>
            <p className="panel-subtitle">
              Inspect Spark narrow vs wide shuffle stages, master Scala algebraic types, and
              explore CAP/PACELC, Raft quorum, LSM vs B-Tree, and CDC delivery semantics.
            </p>
          </div>
          <div className="tabs" role="tablist" aria-label="Scala, Spark and Distributed Systems Labs">
            <button
              id="scala-spark-tab-spark"
              type="button"
              role="tab"
              aria-selected={activeTab === 'spark'}
              aria-controls="scala-spark-panel-spark"
              className={`tab-btn ${activeTab === 'spark' ? 'active' : ''}`}
              onClick={() => setActiveTab('spark')}
              {...getTabProps('spark')}
            >
              Spark DAG &amp; Shuffle
            </button>
            <button
              id="scala-spark-tab-scala"
              type="button"
              role="tab"
              aria-selected={activeTab === 'scala'}
              aria-controls="scala-spark-panel-scala"
              className={`tab-btn ${activeTab === 'scala' ? 'active' : ''}`}
              onClick={() => setActiveTab('scala')}
              {...getTabProps('scala')}
            >
              Scala Type Safety
            </button>
            <button
              id="scala-spark-tab-theory"
              type="button"
              role="tab"
              aria-selected={activeTab === 'theory'}
              aria-controls="scala-spark-panel-theory"
              className={`tab-btn ${activeTab === 'theory' ? 'active' : ''}`}
              onClick={() => setActiveTab('theory')}
              {...getTabProps('theory')}
            >
              Distributed Systems
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'spark' && (
        <div
          id="scala-spark-panel-spark"
          role="tabpanel"
          aria-labelledby="scala-spark-tab-spark"
          className="stack"
        >
          <div className="panel stack">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">1. Spark Lazy DAG &amp; Shuffle Planner</h3>
                <p className="panel-subtitle">
                  Build a transformation chain and compare <code>groupByKey</code> vs{' '}
                  <code>reduceByKey</code> map-side combines under data skew.
                </p>
              </div>
              {renderCompletionBar('spark-dag-lab', 'Spark DAG Planner')}
            </div>

            <div className="row-wrap">
              {SPARK_PRESET_PIPELINES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="pill"
                  onClick={() => loadSparkPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSteps([])}
              >
                Clear Pipeline
              </button>
            </div>

            <div className="grid-3">
              <label>
                Input Rows: <strong>{inputRows.toLocaleString()}</strong>
                <input
                  type="range"
                  className="slider"
                  min={100_000}
                  max={10_000_000}
                  step={100_000}
                  value={inputRows}
                  onChange={(e) => setInputRows(Number(e.target.value))}
                />
              </label>

              <label>
                Initial Partitions: <strong>{partitions}</strong>
                <input
                  type="range"
                  className="slider"
                  min={4}
                  max={128}
                  step={4}
                  value={partitions}
                  onChange={(e) => setPartitions(Number(e.target.value))}
                />
              </label>

              <label>
                Hot-Key Skew Factor: <strong>{skewFactor}x</strong>
                <input
                  type="range"
                  className="slider"
                  min={1}
                  max={10}
                  step={1}
                  value={skewFactor}
                  onChange={(e) => setSkewFactor(Number(e.target.value))}
                />
              </label>
            </div>

            <div>
              <strong>Append Transformation:</strong>
              <div className="row-wrap" style={{ marginTop: 8 }}>
                {ALL_SPARK_OPS.map((op) => (
                  <button
                    key={op}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => appendSparkOp(op)}
                  >
                    + {op} ({WIDE_SPARK_OPS.has(op) ? 'wide' : 'narrow'})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <strong>Active Pipeline ({steps.length} step(s)):</strong>
              <div className="row-wrap" style={{ marginTop: 8 }}>
                {steps.length === 0 ? (
                  <span className="badge badge-warn">Empty pipeline</span>
                ) : (
                  steps.map((step, index) => (
                    <button
                      key={step.id}
                      type="button"
                      className={`pill ${WIDE_SPARK_OPS.has(step.op) ? 'active' : ''}`}
                      onClick={() => removeSparkStep(step.id)}
                      title="Click to remove step"
                      aria-label={`Remove step ${index + 1}: ${step.op}`}
                    >
                      <span>{index + 1}. {step.op}</span>
                      <XMarkIcon size={12} />
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="metric-grid">
            <div className="metric-card">
              <div className="metric-value">{sparkPlan.totalStages}</div>
              <div className="metric-label">DAG Stages</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{sparkPlan.totalShuffleMB} MB</div>
              <div className="metric-label">Total Shuffle I/O</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{sparkPlan.estimatedMaxTaskMB} MB</div>
              <div className="metric-label">Peak Skewed Task</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{sparkPlan.skewStragglerMultiplier}x</div>
              <div className="metric-label">Straggler Multiplier</div>
            </div>
          </div>

          {sparkPlan.warnings.map((warning) => (
            <div key={warning} className="callout callout-err">
              <strong>Warning:</strong> {warning}
            </div>
          ))}

          {sparkPlan.optimizations.map((opt) => (
            <div key={opt} className="callout callout-ok">
              <strong>Optimization:</strong> {opt}
            </div>
          ))}

          <div className="panel">
            <h4 className="panel-title">Stage Boundary Breakdown</h4>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th>Dependency</th>
                    <th>Ops</th>
                    <th>In -&gt; Out Rows</th>
                    <th>Shuffle</th>
                    <th>Partitions</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {sparkPlan.stages.map((stage) => (
                    <tr key={stage.stageNumber}>
                      <td>Stage {stage.stageNumber}</td>
                      <td>
                        <span
                          className={`badge ${
                            stage.dependency === 'wide' ? 'badge-warn' : 'badge-ok'
                          }`}
                        >
                          {stage.dependency.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <code>{stage.ops.join(' -> ') || 'scan'}</code>
                      </td>
                      <td>
                        {stage.inputRows.toLocaleString()} -&gt; {stage.outputRows.toLocaleString()}
                      </td>
                      <td>{(stage.shuffleBytes / (1024 * 1024)).toFixed(2)} MB</td>
                      <td>{stage.partitionsAfter}</td>
                      <td>{stage.notes.join(' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'scala' && activePattern && (
        <div
          id="scala-spark-panel-scala"
          role="tabpanel"
          aria-labelledby="scala-spark-tab-scala"
          className="stack"
        >
          <div className="panel stack">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">2. Scala Functional &amp; Type Safety Explorer</h3>
                <p className="panel-subtitle">
                  Explore Scala algebraic data types, typed error handling, and Spark vs Flink APIs.
                </p>
              </div>
              {renderCompletionBar('scala-types-lab', 'Scala Type Safety')}
            </div>

            <div className="row-wrap" role="group" aria-label="Scala Type Patterns">
              {SCALA_PATTERNS.map((pattern) => (
                <button
                  key={pattern.id}
                  type="button"
                  aria-pressed={pattern.id === activePattern.id}
                  className={`pill ${pattern.id === activePattern.id ? 'active' : ''}`}
                  onClick={() => setSelectedPatternId(pattern.id)}
                >
                  {pattern.title}
                </button>
              ))}
            </div>
          </div>

          <div className="panel stack">
            <div className="panel-header">
              <div>
                <h4 className="panel-title">{activePattern.title}</h4>
                <p className="panel-subtitle">{activePattern.summary}</p>
              </div>
              <span className="badge badge-accent">{activePattern.category}</span>
            </div>

            <div className="grid-2">
              <div className="stack">
                <strong>Scala Pattern</strong>
                <pre className="code-block">{activePattern.scalaCode}</pre>
              </div>
              <div className="stack">
                <strong>{activePattern.comparisonLabel}</strong>
                <pre className="code-block">{activePattern.comparisonCode}</pre>
              </div>
            </div>

            <div className="callout callout-ok">
              <strong>Why It Matters:</strong> {activePattern.whyItMatters}
            </div>
            <div className="callout callout-warn">
              <strong>Common Pitfall:</strong> {activePattern.pitfall}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'theory' && (
        <div
          id="scala-spark-panel-theory"
          role="tabpanel"
          aria-labelledby="scala-spark-tab-theory"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">3. Distributed Systems Theory Calculators</h3>
                <p className="panel-subtitle">
                  Interactive Raft/KRaft quorum sizing, CAP/PACELC matrix, LSM vs B-Tree tradeoffs,
                  delivery guarantees, and WAL/CDC causal ordering.
                </p>
              </div>
              {renderCompletionBar('distributed-systems-lab', 'Distributed Systems')}
            </div>
          </div>

          <div className="grid-2">
            <div className="panel stack">
              <h4 className="panel-title">Raft / KRaft Quorum Calculator</h4>
              <label>
                Broker / Consensus Nodes (N): <strong>{raftNodes}</strong>
                <input
                  type="range"
                  className="slider"
                  min={1}
                  max={11}
                  step={1}
                  value={raftNodes}
                  onChange={(e) => setRaftNodes(Number(e.target.value))}
                />
              </label>

              <div className="metric-grid">
                <div className="metric-card">
                  <div className="metric-value">{raftResult.quorum}</div>
                  <div className="metric-label">Quorum (N/2 + 1)</div>
                </div>
                <div className="metric-card">
                  <div className="metric-value">{raftResult.maxFaultsTolerated}</div>
                  <div className="metric-label">Max Node Faults</div>
                </div>
              </div>

              <div
                className={`callout ${
                  raftResult.isEvenSplitRisk ? 'callout-warn' : 'callout-ok'
                }`}
              >
                {raftResult.recommendation}
              </div>
            </div>

            <div className="panel stack">
              <h4 className="panel-title">LSM-Tree vs B-Tree Workload Simulator</h4>
              <label>
                Writes / sec: <strong>{writesPerSec.toLocaleString()}</strong>
                <input
                  type="range"
                  className="slider"
                  min={500}
                  max={50000}
                  step={500}
                  value={writesPerSec}
                  onChange={(e) => setWritesPerSec(Number(e.target.value))}
                />
              </label>
              <label>
                Point Reads / sec: <strong>{pointReadsPerSec.toLocaleString()}</strong>
                <input
                  type="range"
                  className="slider"
                  min={500}
                  max={50000}
                  step={500}
                  value={pointReadsPerSec}
                  onChange={(e) => setPointReadsPerSec(Number(e.target.value))}
                />
              </label>
              <label>
                Range Scans / sec: <strong>{rangeScansPerSec.toLocaleString()}</strong>
                <input
                  type="range"
                  className="slider"
                  min={100}
                  max={20000}
                  step={100}
                  value={rangeScansPerSec}
                  onChange={(e) => setRangeScansPerSec(Number(e.target.value))}
                />
              </label>

              <div className="metric-grid">
                <div className="metric-card">
                  <div className="metric-value">{storageResult.recommended}</div>
                  <div className="metric-label">Recommended Engine</div>
                </div>
                <div className="metric-card">
                  <div className="metric-value">
                    {storageResult.lsmWriteAmp}x vs {storageResult.btreeWriteAmp}x
                  </div>
                  <div className="metric-label">Write Amp (LSM vs B-Tree)</div>
                </div>
              </div>

              <div className="callout">{storageResult.explanation}</div>
            </div>
          </div>

          <div className="panel stack">
            <div className="panel-header">
              <div>
                <h4 className="panel-title">CAP / PACELC Systems Matrix</h4>
                <p className="panel-subtitle">
                  Partition trade-off (P -&gt; A/C) AND healthy normal-path trade-off (E -&gt; L/C).
                </p>
              </div>
              <div className="row-wrap" role="group" aria-label="CAP Classification Filter">
                {(['ALL', 'CP', 'AP'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={capFilter === mode}
                    className={`pill ${capFilter === mode ? 'active' : ''}`}
                    onClick={() => setCapFilter(mode)}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>System</th>
                    <th>CAP</th>
                    <th>PACELC</th>
                    <th>On Partition</th>
                    <th>Normal Tradeoff</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPacelc.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.system}</strong>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            item.cap === 'CP' ? 'badge-accent' : 'badge-warn'
                          }`}
                        >
                          {item.cap}
                        </span>
                      </td>
                      <td>
                        <code>{item.pacelc}</code>
                      </td>
                      <td>{item.onPartition}</td>
                      <td>{item.normalTradeoff}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid-2">
            <div className="panel stack">
              <h4 className="panel-title">Delivery Guarantees Simulator</h4>
              <label>
                Delivery Semantics
                <select
                  className="select"
                  value={deliveryMode}
                  onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                >
                  <option value="at-most-once">At-Most-Once (commit offset before sink)</option>
                  <option value="at-least-once">At-Least-Once (retry without dedup)</option>
                  <option value="at-least-once-idempotent">
                    At-Least-Once + Idempotent Sink (UPSERT)
                  </option>
                  <option value="exactly-once-txn">Kafka EOS Transactions</option>
                </select>
              </label>

              <label>
                Network Retry Duplicate Rate (%): <strong>{duplicateRatePct}%</strong>
                <input
                  type="range"
                  className="slider"
                  min={0}
                  max={40}
                  step={5}
                  value={duplicateRatePct}
                  onChange={(e) => setDuplicateRatePct(Number(e.target.value))}
                />
              </label>

              <label className="row">
                <input
                  type="checkbox"
                  checked={crashMidBatch}
                  onChange={(e) => setCrashMidBatch(e.target.checked)}
                />
                Inject Worker Crash Mid-Batch
              </label>

              <div className="metric-grid">
                <div className="metric-card">
                  <div className="metric-value">{deliveryResult.deliveredUnique}</div>
                  <div className="metric-label">Unique Delivered (/100)</div>
                </div>
                <div className="metric-card">
                  <div className="metric-value">{deliveryResult.duplicatesInSink}</div>
                  <div className="metric-label">Duplicates in Sink</div>
                </div>
                <div className="metric-card">
                  <div className="metric-value">{deliveryResult.lostMessages}</div>
                  <div className="metric-label">Lost Messages</div>
                </div>
              </div>

              <div
                className={`callout ${
                  deliveryResult.lostMessages > 0
                    ? 'callout-err'
                    : deliveryResult.duplicatesInSink > 0
                      ? 'callout-warn'
                      : 'callout-ok'
                }`}
              >
                <div>
                  <strong>Outcome:</strong> {deliveryResult.verdict}
                </div>
                <div style={{ marginTop: 4 }}>
                  <strong>Mechanism:</strong> {deliveryResult.mechanism}
                </div>
              </div>
            </div>

            <div className="panel stack">
              <h4 className="panel-title">WAL &amp; Debezium CDC Causal Ordering</h4>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Component</th>
                      <th>Guarantee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {WAL_CDC_STAGES.map((stage) => (
                      <tr key={stage.step}>
                        <td>{stage.step}</td>
                        <td>
                          <strong>{stage.component}</strong>
                          <div style={{ opacity: 0.85 }}>{stage.action}</div>
                        </td>
                        <td>{stage.guarantee}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      <AiStudioTip
        key={activeTab}
        title={`Scala, Spark & Distributed Theory Coach (${activeTab.toUpperCase()} Tab)`}
        why="Offload Catalyst plan analysis, AQE skew salting math, JVM GC tuning, and PACELC / Raft / LSM-vs-B-Tree interview grilling to Google AI Studio so Antigravity quota stays untouched during study sessions."
        guardrail="Ask AI Studio not to reveal exercises/scala/solutions/ unless requested; run sbt test locally via WSL2."
        prompt={`Act as a Principal Data Infrastructure Engineer tutoring me on Beelzebub's "${activeTab}" tab (src/engines/sparkEngine.ts, exercises/scala/).\nInspect my Spark DAG or Scala reasoning below (do NOT leak exercises/scala/solutions/), point out hidden shuffle/memory/quorum hazards, and ask me 2 Staff-level follow-up questions.` }
      />
    </div>
  );
}
