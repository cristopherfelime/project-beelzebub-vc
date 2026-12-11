import { useEffect, useId, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, XMarkIcon } from '../components/UiIcons';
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
  SparkStageSummary,
} from '../engines/sparkEngine';

export type ScalaSparkTab = 'spark' | 'scala' | 'theory';

const SCALA_SPARK_TABS: readonly ScalaSparkTab[] = ['spark', 'scala', 'theory'];

const TAB_ACTIVITY: Record<ScalaSparkTab, string> = {
  spark: 'spark-dag-lab',
  scala: 'scala-types-lab',
  theory: 'distributed-systems-lab',
};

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

const NARROW_OPS = ALL_SPARK_OPS.filter((op) => !WIDE_SPARK_OPS.has(op));
const WIDE_OPS = ALL_SPARK_OPS.filter((op) => WIDE_SPARK_OPS.has(op));

const DELIVERY_MODES: { id: DeliveryMode; label: string; sub: string }[] = [
  { id: 'at-most-once', label: 'At-most-once', sub: 'commit offset before sink' },
  { id: 'at-least-once', label: 'At-least-once', sub: 'retry without dedup' },
  { id: 'at-least-once-idempotent', label: 'Idempotent sink', sub: 'at-least-once + UPSERT' },
  { id: 'exactly-once-txn', label: 'Kafka EOS', sub: 'transactions' },
];

const MAX_SKEW_BARS = 24;

function formatRows(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

function stageTone(stage: SparkStageSummary): string {
  if (stage.dependency === 'narrow') return 'ok';
  return stage.stragglerMultiplier >= 3 ? 'err' : 'info';
}

function CompleteFooter({
  done,
  label,
  note,
  onComplete,
}: {
  done: boolean;
  label: string;
  note: string;
  onComplete: () => void;
}) {
  return (
    <div className="lx-complete sx-complete">
      <p className="lx-hint">{note}</p>
      {done ? (
        <span className="lx-btn lx-btn-done sx-done" role="status">
          <CheckIcon size={14} /> {label} complete
        </span>
      ) : (
        <button type="button" className="lx-btn lx-btn-go" onClick={onComplete}>
          Mark {label} complete
        </button>
      )}
    </div>
  );
}

export function ScalaSparkLab({
  completedActivities,
  onCompleteActivity,
  initialTab,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: ScalaSparkTab;
}) {
  const uid = useId();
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
  const [activePresetId, setActivePresetId] = useState<string | null>(
    SPARK_PRESET_PIPELINES[0]?.id ?? null,
  );

  // Scala Type Safety Explorer state
  const [selectedPatternId, setSelectedPatternId] = useState<string>(
    SCALA_PATTERNS[0]?.id ?? '',
  );

  // Distributed Systems Theory state
  const [raftNodes, setRaftNodes] = useState<number>(3);
  const [failedNodes, setFailedNodes] = useState<number[]>([]);
  const [capFilter, setCapFilter] = useState<'ALL' | 'CP' | 'AP'>('ALL');
  const [writesPerSec, setWritesPerSec] = useState<number>(15000);
  const [pointReadsPerSec, setPointReadsPerSec] = useState<number>(4000);
  const [rangeScansPerSec, setRangeScansPerSec] = useState<number>(500);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(
    'at-least-once-idempotent',
  );
  const [crashMidBatch, setCrashMidBatch] = useState<boolean>(true);
  const [duplicateRatePct, setDuplicateRatePct] = useState<number>(15);
  const [cdcStep, setCdcStep] = useState<number>(WAL_CDC_STAGES[0]?.step ?? 1);

  const isDone = (id: string) => completedActivities.includes(id);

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
  const activePatternIndex = activePattern ? SCALA_PATTERNS.indexOf(activePattern) : -1;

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
    setActivePresetId(null);
  };

  const removeSparkStep = (stepId: string) => {
    setSteps((prev) => prev.filter((item) => item.id !== stepId));
    setActivePresetId(null);
  };

  const loadSparkPreset = (presetId: string) => {
    const preset = SPARK_PRESET_PIPELINES.find((p) => p.id === presetId);
    if (!preset) {
      return;
    }
    setSkewFactor(preset.skewFactor);
    setSteps(preset.steps.map((s, idx) => ({ ...s, id: `${preset.id}-${idx}-${stepSeq}` })));
    setStepSeq((prev) => prev + 1);
    setActivePresetId(preset.id);
  };

  const activeSparkPreset = SPARK_PRESET_PIPELINES.find((p) => p.id === activePresetId);
  const shuffleCount = sparkPlan.stages.filter((s) => s.dependency === 'wide').length;
  const sparkTone =
    sparkPlan.warnings.length > 0 ? (sparkPlan.skewStragglerMultiplier >= 3 ? 'err' : 'warn') : 'ok';

  // Raft: derived cluster health for the interactive failure drill.
  const liveFailed = failedNodes.filter((n) => n < raftResult.nodes);
  const aliveCount = raftResult.nodes - liveFailed.length;
  const hasQuorum = aliveCount >= raftResult.quorum;
  let leader = -1;
  if (hasQuorum) {
    for (let i = 0; i < raftResult.nodes; i += 1) {
      if (!liveFailed.includes(i)) {
        leader = i;
        break;
      }
    }
  }
  const toggleNode = (n: number) =>
    setFailedNodes((prev) =>
      prev.includes(n) ? prev.filter((x) => x !== n) : [...prev.filter((x) => x < raftResult.nodes), n],
    );

  // LSM vs B-Tree bar scales.
  const ampScale = Math.max(storageResult.lsmWriteAmp, storageResult.btreeWriteAmp, 1);
  const readScale = Math.max(storageResult.lsmReadCost, storageResult.btreeReadCost, 1);
  const mixTotal = writesPerSec + pointReadsPerSec + rangeScansPerSec;

  // Delivery: 100-message ledger.
  const sent = deliveryResult.sentMessages;
  const deliveredCount = sent - deliveryResult.lostMessages;
  const dupIndexes = new Set<number>();
  for (let i = 0; i < deliveryResult.duplicatesInSink && i < deliveredCount; i += 1) {
    dupIndexes.add(Math.floor(((i + 0.5) * deliveredCount) / deliveryResult.duplicatesInSink));
  }
  const deliveryTone =
    deliveryResult.lostMessages > 0 ? 'err' : deliveryResult.duplicatesInSink > 0 ? 'warn' : 'ok';
  const activeCdc = WAL_CDC_STAGES.find((s) => s.step === cdcStep) ?? WAL_CDC_STAGES[0];

  return (
    <div className="stack sx">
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
          <span>Spark DAG &amp; Shuffle</span>
          {isDone(TAB_ACTIVITY.spark) && <CheckIcon size={12} />}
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
          <span>Scala Type Safety</span>
          {isDone(TAB_ACTIVITY.scala) && <CheckIcon size={12} />}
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
          <span>Distributed Systems</span>
          {isDone(TAB_ACTIVITY.theory) && <CheckIcon size={12} />}
        </button>
      </div>

      {activeTab === 'spark' && (
        <div
          id="scala-spark-panel-spark"
          role="tabpanel"
          aria-labelledby="scala-spark-tab-spark"
          className="panel lx sx-panel"
        >
          <div className="sx-head">
            <div>
              <h2 className="lx-title">Spark stages &amp; shuffles</h2>
              <p className="lx-lede">
                Narrow transformations pipeline inside one stage; every wide one forces a shuffle
                and a new stage. Compare <code>groupByKey</code> with <code>reduceByKey</code> as
                the hot key grows.
              </p>
            </div>
          </div>

          <div className="lx-presets" role="group" aria-label="Pipeline presets">
            {SPARK_PRESET_PIPELINES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="lx-chip"
                aria-pressed={activePresetId === preset.id}
                onClick={() => loadSparkPreset(preset.id)}
              >
                {preset.title}
              </button>
            ))}
          </div>
          {activeSparkPreset && <p className="lx-hint">{activeSparkPreset.description}</p>}

          <section className="lx-controls" aria-label="Data shape">
            <div className="lx-control">
              <label className="lx-step-label" htmlFor={`${uid}-rows`}>
                Input rows
                <output className="lx-value" htmlFor={`${uid}-rows`}>
                  {inputRows.toLocaleString()}
                </output>
              </label>
              <input
                id={`${uid}-rows`}
                type="range"
                className="lx-range"
                min={100_000}
                max={10_000_000}
                step={100_000}
                value={inputRows}
                onChange={(e) => setInputRows(Number(e.target.value))}
              />
            </div>
            <div className="lx-control">
              <label className="lx-step-label" htmlFor={`${uid}-parts`}>
                Initial partitions
                <output className="lx-value" htmlFor={`${uid}-parts`}>
                  {partitions}
                </output>
              </label>
              <input
                id={`${uid}-parts`}
                type="range"
                className="lx-range"
                min={4}
                max={128}
                step={4}
                value={partitions}
                onChange={(e) => setPartitions(Number(e.target.value))}
              />
            </div>
            <div className="lx-control">
              <label className="lx-step-label" htmlFor={`${uid}-skew`}>
                Hot-key skew
                <output className="lx-value" htmlFor={`${uid}-skew`}>
                  {skewFactor}x
                </output>
              </label>
              <input
                id={`${uid}-skew`}
                type="range"
                className="lx-range"
                min={1}
                max={10}
                step={1}
                value={skewFactor}
                onChange={(e) => setSkewFactor(Number(e.target.value))}
              />
            </div>
          </section>

          <section className="lx-section" aria-labelledby={`${uid}-pipe`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-pipe`}>
                Pipeline <span className="sx-muted">{steps.length} step{steps.length === 1 ? '' : 's'}</span>
              </h3>
              <button
                type="button"
                className="lx-btn sx-btn-quiet"
                disabled={steps.length === 0}
                onClick={() => {
                  setSteps([]);
                  setActivePresetId(null);
                }}
              >
                Clear pipeline
              </button>
            </div>
            {steps.length === 0 ? (
              <p className="lx-empty">Empty pipeline: the plan is a single source scan.</p>
            ) : (
              <ol className="sx-pipe" aria-label="Active pipeline, select a step to remove it">
                {steps.map((step, index) => {
                  const wide = WIDE_SPARK_OPS.has(step.op);
                  return (
                    <li key={step.id} className={wide ? 'is-wide' : ''}>
                      <button
                        type="button"
                        className="sx-pipe-step"
                        onClick={() => removeSparkStep(step.id)}
                        title="Remove step"
                        aria-label={`Remove step ${index + 1}: ${step.op}${wide ? ', wide' : ', narrow'}`}
                      >
                        <span className="sx-ln" aria-hidden="true">{index + 1}</span>
                        <code>{step.op}</code>
                        <XMarkIcon size={12} />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            <div className="sx-addops">
              <div className="sx-addgroup">
                <span className="sx-mem-label" id={`${uid}-narrow`}>Add narrow (no shuffle)</span>
                <div className="lx-segmented" role="group" aria-labelledby={`${uid}-narrow`}>
                  {NARROW_OPS.map((op) => (
                    <button key={op} type="button" className="lx-chip sx-op tone-ok" onClick={() => appendSparkOp(op)}>
                      + {op}
                    </button>
                  ))}
                </div>
              </div>
              <div className="sx-addgroup">
                <span className="sx-mem-label" id={`${uid}-wide`}>Add wide (shuffle boundary)</span>
                <div className="lx-segmented" role="group" aria-labelledby={`${uid}-wide`}>
                  {WIDE_OPS.map((op) => (
                    <button key={op} type="button" className="lx-chip sx-op tone-info" onClick={() => appendSparkOp(op)}>
                      + {op}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className={`lx-verdict tone-${sparkTone}`} aria-live="polite">
            <div className="lx-verdict-text">
              <p className="lx-verdict-title">
                {sparkPlan.totalStages} stage{sparkPlan.totalStages === 1 ? '' : 's'},{' '}
                {shuffleCount} shuffle{shuffleCount === 1 ? '' : 's'}
              </p>
              <p className="lx-verdict-body">
                {sparkPlan.warnings[0] ?? sparkPlan.optimizations[0] ?? 'Plan looks lean.'}
              </p>
            </div>
            <dl className="lx-stats">
              <div className="lx-stat">
                <dt>Shuffle I/O</dt>
                <dd>{sparkPlan.totalShuffleMB} MB</dd>
              </div>
              <div className="lx-stat">
                <dt>Peak task</dt>
                <dd>{sparkPlan.estimatedMaxTaskMB} MB</dd>
              </div>
              <div className={`lx-stat ${sparkPlan.skewStragglerMultiplier >= 3 ? 'is-bad' : ''}`}>
                <dt>Straggler</dt>
                <dd>{sparkPlan.skewStragglerMultiplier}x</dd>
              </div>
            </dl>
          </section>

          <section className="lx-section" aria-labelledby={`${uid}-dag`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-dag`}>
                Physical plan
              </h3>
              <ul className="kx-legend" aria-label="Legend">
                <li><span className="kx-key tone-ok" aria-hidden="true" /> narrow, pipelined</li>
                <li><span className="kx-key tone-info" aria-hidden="true" /> after shuffle</li>
                <li><span className="kx-key tone-err" aria-hidden="true" /> skewed straggler</li>
              </ul>
            </div>
            <ol className="sx-dag">
              {sparkPlan.stages.map((stage) => {
                const tone = stageTone(stage);
                const bars = Math.min(stage.partitionsAfter, MAX_SKEW_BARS);
                const hot = Math.max(1, stage.stragglerMultiplier);
                return (
                  <li key={stage.stageNumber} className={`sx-stage tone-${tone}`}>
                    {stage.dependency === 'wide' && (
                      <p className="sx-exchange">
                        Shuffle exchange{' '}
                        <strong>{(stage.shuffleBytes / (1024 * 1024)).toFixed(1)} MB</strong>
                      </p>
                    )}
                    <div className="sx-stage-head">
                      <span className="sx-stage-name">Stage {stage.stageNumber}</span>
                      <span className="sx-tag">{stage.dependency}</span>
                    </div>
                    <p className="sx-stage-ops">
                      {stage.ops.length === 0
                        ? <code>scan</code>
                        : stage.ops.map((op, i) => (
                            <span key={`${op}-${i}`}>
                              {i > 0 && <span className="sx-muted" aria-hidden="true"> &rarr; </span>}
                              <code>{op}</code>
                            </span>
                          ))}
                    </p>
                    <dl className="sx-stage-stats">
                      <div>
                        <dt>Rows</dt>
                        <dd>
                          {formatRows(stage.inputRows)} &rarr; {formatRows(stage.outputRows)}
                          <span className="lx-sr">
                            {' '}({stage.inputRows.toLocaleString()} to {stage.outputRows.toLocaleString()})
                          </span>
                        </dd>
                      </div>
                      <div>
                        <dt>Partitions</dt>
                        <dd>{stage.partitionsAfter}</dd>
                      </div>
                    </dl>
                    {stage.dependency === 'wide' && (
                      <div className="sx-skew">
                        <span className="sx-skew-bars" aria-hidden="true">
                          {Array.from({ length: bars }, (_, i) => (
                            <span
                              key={i}
                              className={i === 0 && hot >= 3 ? 'is-hot' : ''}
                              style={{ height: `${i === 0 ? 100 : Math.max(8, 100 / hot)}%` }}
                            />
                          ))}
                        </span>
                        <span className="sx-skew-label">
                          hottest partition {stage.stragglerMultiplier}x the rest
                        </span>
                      </div>
                    )}
                    {stage.notes.length > 0 && (
                      <ul className="sx-stage-notes">
                        {stage.notes.map((n, i) => (
                          <li key={i}>{n}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {(sparkPlan.warnings.length > 0 || sparkPlan.optimizations.length > 0) && (
            <section className="lx-section" aria-labelledby={`${uid}-review`}>
              <h3 className="lx-section-title" id={`${uid}-review`}>
                Plan review
              </h3>
              <ul className="sx-review">
                {sparkPlan.warnings.map((w) => (
                  <li key={w} className="sx-note tone-warn">
                    <strong>Hazard</strong> {w}
                  </li>
                ))}
                {sparkPlan.optimizations.map((o) => (
                  <li key={o} className="sx-note tone-ok">
                    <strong>Optimization</strong> {o}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <CompleteFooter
            done={isDone(TAB_ACTIVITY.spark)}
            label="Spark DAG"
            note="Seen groupByKey straggle and reduceByKey shrink the shuffle? You can read a Spark plan."
            onComplete={() => onCompleteActivity(TAB_ACTIVITY.spark)}
          />
        </div>
      )}

      {activeTab === 'scala' && activePattern && (
        <div
          id="scala-spark-panel-scala"
          role="tabpanel"
          aria-labelledby="scala-spark-tab-scala"
          className="panel lx sx-panel"
        >
          <div className="sx-head">
            <div>
              <h2 className="lx-title">Scala types that carry meaning</h2>
              <p className="lx-lede">
                Algebraic data types, typed errors and the Spark versus Flink APIs, each next to the
                looser alternative it replaces.
              </p>
            </div>
          </div>

          <div className="lx-presets" role="group" aria-label="Scala type patterns">
            {SCALA_PATTERNS.map((pattern) => (
              <button
                key={pattern.id}
                type="button"
                className="lx-chip"
                aria-pressed={pattern.id === activePattern.id}
                onClick={() => setSelectedPatternId(pattern.id)}
              >
                {pattern.title}
              </button>
            ))}
          </div>

          <section className="lx-section" aria-labelledby={`${uid}-pattern`} aria-live="polite">
            <div className="lx-section-head">
              <div>
                <h3 className="lx-section-title" id={`${uid}-pattern`}>
                  {activePattern.title}
                </h3>
                <p className="lx-hint">{activePattern.summary}</p>
              </div>
              <span className="sx-tag tone-info">{activePattern.category}</span>
            </div>
            <div className="sx-langs sx-langs-2">
              <figure className="sx-lang lang-scala">
                <figcaption>Scala</figcaption>
                <pre className="sx-pre">{activePattern.scalaCode}</pre>
              </figure>
              <figure className="sx-lang lang-other">
                <figcaption>{activePattern.comparisonLabel}</figcaption>
                <pre className="sx-pre">{activePattern.comparisonCode}</pre>
              </figure>
            </div>
            <div className="sx-notes-2">
              <p className="sx-note tone-ok">
                <strong>Why it matters</strong> {activePattern.whyItMatters}
              </p>
              <p className="sx-note tone-warn">
                <strong>Common pitfall</strong> {activePattern.pitfall}
              </p>
            </div>
            <div className="sx-pager">
              <button
                type="button"
                className="lx-btn sx-btn-quiet"
                disabled={activePatternIndex <= 0}
                onClick={() => setSelectedPatternId(SCALA_PATTERNS[activePatternIndex - 1]?.id ?? '')}
              >
                <ArrowLeftIcon /> Previous
              </button>
              <span className="sx-step-count">
                {activePatternIndex + 1} / {SCALA_PATTERNS.length}
              </span>
              <button
                type="button"
                className="lx-btn sx-btn-quiet"
                disabled={activePatternIndex >= SCALA_PATTERNS.length - 1}
                onClick={() => setSelectedPatternId(SCALA_PATTERNS[activePatternIndex + 1]?.id ?? '')}
              >
                Next <ArrowRightIcon />
              </button>
            </div>
          </section>

          <CompleteFooter
            done={isDone(TAB_ACTIVITY.scala)}
            label="Scala type safety"
            note="Can you name the failure each type makes impossible? Then this one is yours."
            onComplete={() => onCompleteActivity(TAB_ACTIVITY.scala)}
          />
        </div>
      )}

      {activeTab === 'theory' && (
        <div
          id="scala-spark-panel-theory"
          role="tabpanel"
          aria-labelledby="scala-spark-tab-theory"
          className="panel lx sx-panel"
        >
          <div className="sx-head">
            <div>
              <h2 className="lx-title">Consensus, storage &amp; delivery</h2>
              <p className="lx-lede">
                Fail Raft nodes until writes stall, weigh LSM against B-Tree for a workload, place
                systems on CAP and PACELC, and watch delivery semantics lose or duplicate messages.
              </p>
            </div>
          </div>

          <section className="lx-section" aria-labelledby={`${uid}-raft`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-raft`}>
                Raft / KRaft quorum
              </h3>
              <div className="lx-actions">
                <button
                  type="button"
                  className="lx-btn sx-btn-quiet"
                  disabled={aliveCount === 0}
                  onClick={() => {
                    for (let i = raftResult.nodes - 1; i >= 0; i -= 1) {
                      if (!liveFailed.includes(i)) {
                        toggleNode(i);
                        break;
                      }
                    }
                  }}
                >
                  Fail a node
                </button>
                <button
                  type="button"
                  className="lx-btn sx-btn-quiet"
                  disabled={liveFailed.length === 0}
                  onClick={() => setFailedNodes([])}
                >
                  Heal all
                </button>
              </div>
            </div>
            <div className="sx-raft">
              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-nodes`}>
                  Voters (N)
                  <output className="lx-value" htmlFor={`${uid}-nodes`}>
                    {raftNodes}
                  </output>
                </label>
                <input
                  id={`${uid}-nodes`}
                  type="range"
                  className="lx-range"
                  min={1}
                  max={11}
                  step={1}
                  value={raftNodes}
                  onChange={(e) => setRaftNodes(Number(e.target.value))}
                />
                <p className="lx-hint">Select a node to fail or recover it.</p>
              </div>
              <ul className="sx-nodes" aria-label="Cluster nodes">
                {Array.from({ length: raftResult.nodes }, (_, i) => {
                  const failed = liveFailed.includes(i);
                  const role = failed ? 'down' : i === leader ? 'leader' : hasQuorum ? 'follower' : 'candidate';
                  return (
                    <li key={i}>
                      <button
                        type="button"
                        className={`sx-node n-${role}`}
                        aria-pressed={failed}
                        aria-label={`Node ${i + 1}, ${role}. ${failed ? 'Recover' : 'Fail'} this node`}
                        onClick={() => toggleNode(i)}
                      >
                        <span className="sx-node-id" aria-hidden="true">{i + 1}</span>
                        <span className="sx-node-role" aria-hidden="true">{role}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div
              className="sx-votes"
              role="img"
              aria-label={`${aliveCount} of ${raftResult.nodes} votes available, ${raftResult.quorum} needed`}
            >
              {Array.from({ length: raftResult.nodes }, (_, i) => (
                <span key={i} className={i < aliveCount ? (hasQuorum ? 'is-on' : 'is-short') : ''} />
              ))}
              <span
                className="sx-votes-cap"
                style={{ left: `${(raftResult.quorum / raftResult.nodes) * 100}%` }}
              >
                <span>quorum {raftResult.quorum}</span>
              </span>
            </div>
            <div className={`lx-verdict tone-${hasQuorum ? 'ok' : 'err'}`} aria-live="polite">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">
                  {hasQuorum
                    ? `Commits continue: ${aliveCount} of ${raftResult.nodes} voters reachable`
                    : `Writes stall: ${aliveCount} voters cannot form a majority of ${raftResult.quorum}`}
                </p>
                <p className="lx-verdict-body">{raftResult.recommendation}</p>
              </div>
              <dl className="lx-stats">
                <div className="lx-stat">
                  <dt>Quorum</dt>
                  <dd>{raftResult.quorum}</dd>
                </div>
                <div className="lx-stat">
                  <dt>Tolerates</dt>
                  <dd>{raftResult.maxFaultsTolerated}</dd>
                </div>
                <div className={`lx-stat ${raftResult.isEvenSplitRisk ? 'is-bad' : ''}`}>
                  <dt>Even split risk</dt>
                  <dd>{raftResult.isEvenSplitRisk ? 'Yes' : 'No'}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="lx-section sx-divided" aria-labelledby={`${uid}-lsm`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-lsm`}>
                LSM-Tree vs B-Tree
              </h3>
              <span className="sx-tag tone-ok">Recommended: {storageResult.recommended}</span>
            </div>
            <div className="lx-controls">
              {(
                [
                  { id: 'w', label: 'Writes / s', value: writesPerSec, set: setWritesPerSec, min: 500, max: 50000, step: 500 },
                  { id: 'p', label: 'Point reads / s', value: pointReadsPerSec, set: setPointReadsPerSec, min: 500, max: 50000, step: 500 },
                  { id: 'r', label: 'Range scans / s', value: rangeScansPerSec, set: setRangeScansPerSec, min: 100, max: 20000, step: 100 },
                ] as const
              ).map((s) => (
                <div key={s.id} className="lx-control">
                  <label className="lx-step-label" htmlFor={`${uid}-lsm-${s.id}`}>
                    {s.label}
                    <output className="lx-value" htmlFor={`${uid}-lsm-${s.id}`}>
                      {s.value.toLocaleString()}
                    </output>
                  </label>
                  <input
                    id={`${uid}-lsm-${s.id}`}
                    type="range"
                    className="lx-range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={s.value}
                    onChange={(e) => s.set(Number(e.target.value))}
                  />
                </div>
              ))}
            </div>
            <div className="sx-mix" role="img" aria-label={`Workload mix: ${Math.round((writesPerSec / mixTotal) * 100)}% writes, ${Math.round((pointReadsPerSec / mixTotal) * 100)}% point reads, ${Math.round((rangeScansPerSec / mixTotal) * 100)}% range scans`}>
              <span className="mix-w" style={{ width: `${(writesPerSec / mixTotal) * 100}%` }} />
              <span className="mix-p" style={{ width: `${(pointReadsPerSec / mixTotal) * 100}%` }} />
              <span className="mix-r" style={{ width: `${(rangeScansPerSec / mixTotal) * 100}%` }} />
            </div>
            <ul className="kx-legend" aria-hidden="true">
              <li><span className="kx-key sx-key-w" /> writes</li>
              <li><span className="kx-key sx-key-p" /> point reads</li>
              <li><span className="kx-key sx-key-r" /> range scans</li>
            </ul>
            <div className="sx-engines">
              {(
                [
                  { name: 'LSM-Tree' as const, amp: storageResult.lsmWriteAmp, read: storageResult.lsmReadCost },
                  { name: 'B-Tree' as const, amp: storageResult.btreeWriteAmp, read: storageResult.btreeReadCost },
                ]
              ).map((eng) => (
                <div
                  key={eng.name}
                  className={`sx-engine ${storageResult.recommended === eng.name ? 'is-pick' : ''}`}
                >
                  <p className="sx-engine-name">
                    {eng.name}
                    {storageResult.recommended === eng.name && <span className="sx-tag tone-ok">pick</span>}
                  </p>
                  <div className="sx-meter-row">
                    <span>Write amp</span>
                    <span className="sx-meter"><span style={{ width: `${(eng.amp / ampScale) * 100}%` }} /></span>
                    <strong>{eng.amp}x</strong>
                  </div>
                  <div className="sx-meter-row">
                    <span>Read cost</span>
                    <span className="sx-meter"><span style={{ width: `${(eng.read / readScale) * 100}%` }} /></span>
                    <strong>{eng.read}</strong>
                  </div>
                </div>
              ))}
            </div>
            <p className="lx-hint">{storageResult.explanation}</p>
          </section>

          <section className="lx-section sx-divided" aria-labelledby={`${uid}-cap`}>
            <div className="lx-section-head">
              <div>
                <h3 className="lx-section-title" id={`${uid}-cap`}>
                  CAP / PACELC
                </h3>
                <p className="lx-hint">If Partitioned: Availability or Consistency. Else: Latency or Consistency.</p>
              </div>
              <div className="lx-segmented" role="group" aria-label="CAP classification filter">
                {(['ALL', 'CP', 'AP'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className="lx-chip"
                    aria-pressed={capFilter === mode}
                    onClick={() => setCapFilter(mode)}
                  >
                    {mode === 'ALL' ? 'All' : mode}{' '}
                    <span className="sx-muted">
                      {mode === 'ALL' ? PACELC_SYSTEMS.length : PACELC_SYSTEMS.filter((s) => s.cap === mode).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <ul className="sx-systems">
              {filteredPacelc.map((item) => (
                <li key={item.id} className={`sx-system tone-${item.cap === 'CP' ? 'info' : 'warn'}`}>
                  <div className="sx-system-head">
                    <strong>{item.system}</strong>
                    <span className="sx-tag">{item.cap}</span>
                    <code className="sx-pacelc">{item.pacelc}</code>
                  </div>
                  <dl className="sx-system-dl">
                    <div>
                      <dt>On partition</dt>
                      <dd>{item.onPartition}</dd>
                    </div>
                    <div>
                      <dt>Normal path</dt>
                      <dd>{item.normalTradeoff}</dd>
                    </div>
                    <div>
                      <dt>Best for</dt>
                      <dd>{item.bestFor}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>

          <section className="lx-section sx-divided" aria-labelledby={`${uid}-dlv`}>
            <h3 className="lx-section-title" id={`${uid}-dlv`}>
              Delivery guarantees
            </h3>
            <div className="lx-control">
              <span className="lx-step-label" id={`${uid}-dlv-mode`}>Semantics</span>
              <div className="lx-segmented sx-modes" role="group" aria-labelledby={`${uid}-dlv-mode`}>
                {DELIVERY_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="lx-seg"
                    aria-pressed={deliveryMode === m.id}
                    onClick={() => setDeliveryMode(m.id)}
                  >
                    {m.label}
                    <span className="lx-seg-sub">{m.sub}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="lx-controls sx-controls-2">
              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-dup`}>
                  Network retry duplicates
                  <output className="lx-value" htmlFor={`${uid}-dup`}>
                    {duplicateRatePct}%
                  </output>
                </label>
                <input
                  id={`${uid}-dup`}
                  type="range"
                  className="lx-range"
                  min={0}
                  max={40}
                  step={5}
                  value={duplicateRatePct}
                  onChange={(e) => setDuplicateRatePct(Number(e.target.value))}
                />
              </div>
              <div className="lx-control">
                <span className="lx-step-label">Failure</span>
                <label className="sx-toggle">
                  <input
                    type="checkbox"
                    checked={crashMidBatch}
                    onChange={(e) => setCrashMidBatch(e.target.checked)}
                  />
                  Crash a worker mid-batch
                </label>
              </div>
            </div>
            <div className={`lx-verdict tone-${deliveryTone}`} aria-live="polite">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">{deliveryResult.verdict}</p>
                <p className="lx-verdict-body">{deliveryResult.mechanism}</p>
              </div>
              <dl className="lx-stats">
                <div className="lx-stat">
                  <dt>Unique of {sent}</dt>
                  <dd>{deliveryResult.deliveredUnique}</dd>
                </div>
                <div className="lx-stat">
                  <dt>Duplicates</dt>
                  <dd>{deliveryResult.duplicatesInSink}</dd>
                </div>
                <div className={`lx-stat ${deliveryResult.lostMessages > 0 ? 'is-bad' : ''}`}>
                  <dt>Lost</dt>
                  <dd>{deliveryResult.lostMessages}</dd>
                </div>
              </dl>
            </div>
            <div className="sx-ledger-wrap">
              <ol className="sx-ledger" aria-hidden="true">
                {Array.from({ length: sent }, (_, i) => {
                  const lost = i >= deliveredCount;
                  const dup = !lost && dupIndexes.has(i);
                  return <li key={i} className={lost ? 'm-lost' : dup ? 'm-dup' : 'm-ok'} />;
                })}
              </ol>
              <ul className="kx-legend" aria-hidden="true">
                <li><span className="kx-key tone-ok" /> written once</li>
                <li><span className="kx-key tone-warn" /> written twice</li>
                <li><span className="kx-key tone-err" /> never written</li>
              </ul>
            </div>
          </section>

          <section className="lx-section sx-divided" aria-labelledby={`${uid}-cdc`}>
            <h3 className="lx-section-title" id={`${uid}-cdc`}>
              WAL to Debezium CDC ordering
            </h3>
            <ol className="sx-flow" aria-label="CDC pipeline stages">
              {WAL_CDC_STAGES.map((stage) => (
                <li key={stage.step}>
                  <button
                    type="button"
                    className="sx-flow-step"
                    aria-pressed={stage.step === cdcStep}
                    onClick={() => setCdcStep(stage.step)}
                  >
                    <span className="lx-step-num" aria-hidden="true">{stage.step}</span>
                    <span>{stage.component}</span>
                  </button>
                </li>
              ))}
            </ol>
            {activeCdc && (
              <div className="sx-flow-detail" aria-live="polite">
                <p>
                  <strong>{activeCdc.component}</strong> {activeCdc.action}
                </p>
                <p className="sx-note tone-ok">
                  <strong>Guarantee</strong> {activeCdc.guarantee}
                </p>
              </div>
            )}
          </section>

          <CompleteFooter
            done={isDone(TAB_ACTIVITY.theory)}
            label="Distributed systems"
            note="Stalled a quorum, flipped the storage pick, and lost a message on purpose? Done."
            onComplete={() => onCompleteActivity(TAB_ACTIVITY.theory)}
          />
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
