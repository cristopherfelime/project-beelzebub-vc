import { useEffect, useMemo, useRef, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import {
  AlertTriangleIcon,
  CheckIcon,
  XMarkIcon,
} from '../components/UiIcons';
import {
  HADOOP_TO_POSEIDON_MAP,
  ICEBERG_SNAPSHOTS,
  SAMPLE_WATERMARK_EVENTS,
  createKafkaSimulation,
  evaluateBoundaryTrace,
  evaluateComputeCrossover,
  getTotalLag,
  queryIcebergSnapshot,
  simulateAirflowSensors,
  simulateFlinkWatermark,
  stepKafkaConsumer,
  type BoundaryTraceConfig,
  type KafkaPolicy,
} from '../engines/deSimulator';
import {
  DESIGN_PUSHBACK_SCENARIOS,
  SQL_CRUCIBLE_CHALLENGES,
  evaluateDesignDefense,
  evaluateSqlAttempt,
  type DesignDefenseResult,
  type DesignPushbackScenario,
  type SqlEvaluationResult,
} from '../engines/sqlCrucibleEngine';
import {
  runSqlChallengeInSqlite,
  type BrowserSqlRunResult,
} from '../utils/browserSqlRunner';

export type DeTab = 'kafka' | 'dns' | 'airflow-flink' | 'lakehouse' | 'crucible';
type CrucibleMode = 'sql' | 'design';

const DE_TABS: readonly DeTab[] = ['kafka', 'dns', 'airflow-flink', 'lakehouse', 'crucible'];
const CRUCIBLE_MODES: readonly CrucibleMode[] = ['sql', 'design'];

const WHITEBOARD_TIMER_SECONDS = 15 * 60;

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isDialectSpecificWarehouseSql(sql: string): boolean {
  return /\bASOF\s+LEFT\b|\bQUALIFY\b|\bDISTINCT\s+ON\b|\bDATE_TRUNC\b|\bEXTRACT\s*\(\s*EPOCH\b|\bINTERVAL\s+'|\bTIMESTAMP(?:TZ)?\s+'|\bDATE\s+'\d{4}-\d{2}-\d{2}'|\bIS\s+DISTINCT\s+FROM\b|\bMERGE\s+INTO\b|(?:\w+\.)?activity_date\s*-\s*(?:CAST\s*\(|ROW_NUMBER\b|DENSE_RANK\b|[a-z_]\w*|\()|\bDATE_SUB\s*\(|\bDATEADD\s*\(|::\s*[a-z_]\w*/i.test(
    sql,
  );
}

function buildDesignGradingPrompt(
  scenario: DesignPushbackScenario,
  answers: Record<number, string>,
): string {
  const questionBlocks = scenario.pushbackQuestions
    .map((question, idx) => {
      const answer = (answers[idx] ?? '').trim();
      return [
        `### Pushback Question ${idx + 1}`,
        question,
        '',
        'Candidate Defense:',
        answer.length > 0 ? answer : '[No answer provided]',
      ].join('\n');
    })
    .join('\n\n');

  const rubricLines = scenario.rubricDimensions
    .map(
      (dim) =>
        `- ${dim.label} (${dim.weight}%): expected mechanisms include ${dim.keywords.join(', ')}`,
    )
    .join('\n');

  return [
    `Act as a Principal Engineer / Staff Interviewer grading a system-design pushback defense for "${scenario.title}" (${scenario.roleBar}).`,
    '',
    '## Scenario Prompt',
    scenario.prompt,
    '',
    '## Pushback Q&A Transcript',
    questionBlocks,
    '',
    '## Rubric Dimensions',
    rubricLines,
    '',
    '## Grading Instructions',
    '1. Score each rubric dimension (0-100%) and compute a weighted overall pass/revise verdict (70%+ pass bar).',
    '2. Point out any missing failure-mode mitigations, subtle race conditions, or hand-waved operational trade-offs.',
    '3. Provide 2-3 targeted Staff-bar follow-up probes based strictly on weak spots in the candidate defense above.',
  ].join('\n');
}

export function DataEngineeringLab({
  completedActivities,
  onCompleteActivity,
  initialTab,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: DeTab;
}) {
  const [tab, setTab] = useState<DeTab>(initialTab ?? 'kafka');
  const { getTabProps: getDeTabProps } = useTablistKeyboardNav(DE_TABS, tab, setTab);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  // Tab 1: Kafka / Redpanda DLQ & Offset Simulator
  const [kafkaPolicy, setKafkaPolicy] = useState<KafkaPolicy>('rewind_batch');
  const [batchSize, setBatchSize] = useState<number>(3);
  const [kafkaSim, setKafkaSim] = useState(() => createKafkaSimulation(3, 6));

  // Tab 2: 4-Hop Boundary Trace & Docker DNS
  const [boundaryConfig, setBoundaryConfig] = useState<BoundaryTraceConfig>({
    runtimeLocation: 'container',
    dotenvHostVar: 'localhost:19092',
    composeEnvOverride: 'redpanda:9092',
    dotenvOverrideFlag: true,
    advertisedListenerMode: 'broken-host-var',
  });

  // Tab 3: Airflow SqlSensor & Flink Watermarks
  const [sensorMode, setSensorMode] = useState<'poke' | 'reschedule'>('poke');
  const [workerSlots, setWorkerSlots] = useState<number>(4);
  const [sensorCount, setSensorCount] = useState<number>(4);
  const [windowSizeSec, setWindowSizeSec] = useState<number>(30);
  const [watermarkLagSec, setWatermarkLagSec] = useState<number>(10);
  const [allowedLatenessSec, setAllowedLatenessSec] = useState<number>(10);
  const [useSideOutput, setUseSideOutput] = useState<boolean>(true);

  // Tab 4: Iceberg Time Travel & Crossover
  const [snapshotId, setSnapshotId] = useState<string>(ICEBERG_SNAPSHOTS[2].snapshotId);
  const [dataSizeGb, setDataSizeGb] = useState<number>(25);
  const [joinsCount, setJoinsCount] = useState<number>(2);
  const [concurrentUsers, setConcurrentUsers] = useState<number>(4);
  const [latencyTargetSec, setLatencyTargetSec] = useState<number>(3);

  // Tab 5: SQL Crucible & System-Design Pushback
  const [crucibleMode, setCrucibleMode] = useState<CrucibleMode>('sql');
  const { getTabProps: getCrucibleModeTabProps } = useTablistKeyboardNav(
    CRUCIBLE_MODES,
    crucibleMode,
    setCrucibleMode,
  );
  const [selectedSqlId, setSelectedSqlId] = useState<string>(SQL_CRUCIBLE_CHALLENGES[0].id);
  const [sqlDraftById, setSqlDraftById] = useState<Record<string, string>>(() =>
    Object.fromEntries(SQL_CRUCIBLE_CHALLENGES.map((c) => [c.id, c.starterSql])),
  );
  const [sqlResultById, setSqlResultById] = useState<Record<string, SqlEvaluationResult>>({});
  const [sqliteRunById, setSqliteRunById] = useState<Record<string, BrowserSqlRunResult>>({});
  const [sqliteRunningId, setSqliteRunningId] = useState<string | null>(null);
  const [showSqliteSeedById, setShowSqliteSeedById] = useState<Record<string, boolean>>({});
  const [showSqlRefById, setShowSqlRefById] = useState<Record<string, boolean>>({});

  const [selectedDesignId, setSelectedDesignId] = useState<string>(
    DESIGN_PUSHBACK_SCENARIOS[0].id,
  );
  const [designDraftById, setDesignDraftById] = useState<
    Record<string, Record<number, string>>
  >({});
  const [designResultById, setDesignResultById] = useState<Record<string, DesignDefenseResult>>({});
  const [showDesignModelById, setShowDesignModelById] = useState<Record<string, boolean>>({});
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(WHITEBOARD_TIMER_SECONDS);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [copyToast, setCopyToast] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  const sqliteRunSeqRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const copyToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyToastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!timerRunning || typeof window === 'undefined') {
      return;
    }
    const intervalId = window.setInterval(() => {
      setTimerSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning]);

  useEffect(() => {
    if (timerRunning && timerSecondsLeft === 0) {
      setTimerRunning(false);
    }
  }, [timerRunning, timerSecondsLeft]);

  const activeSqlChallenge = useMemo(
    () =>
      SQL_CRUCIBLE_CHALLENGES.find((c) => c.id === selectedSqlId) ?? SQL_CRUCIBLE_CHALLENGES[0],
    [selectedSqlId],
  );
  const activeDesignScenario = useMemo(
    () =>
      DESIGN_PUSHBACK_SCENARIOS.find((s) => s.id === selectedDesignId) ??
      DESIGN_PUSHBACK_SCENARIOS[0],
    [selectedDesignId],
  );

  const totalLag = useMemo(() => getTotalLag(kafkaSim), [kafkaSim]);
  const boundaryTrace = useMemo(() => evaluateBoundaryTrace(boundaryConfig), [boundaryConfig]);
  const airflowResult = useMemo(
    () =>
      simulateAirflowSensors({
        mode: sensorMode,
        workerSlots,
        sensorCount,
        upstreamReadyMinute: 12,
        pollIntervalMinutes: 3,
      }),
    [sensorMode, workerSlots, sensorCount],
  );
  const flinkResult = useMemo(
    () =>
      simulateFlinkWatermark(SAMPLE_WATERMARK_EVENTS, {
        windowSizeSec,
        watermarkLagSec,
        allowedLatenessSec,
        useSideOutput,
      }),
    [windowSizeSec, watermarkLagSec, allowedLatenessSec, useSideOutput],
  );
  const selectedSnapshot = useMemo(() => queryIcebergSnapshot(snapshotId), [snapshotId]);
  const crossover = useMemo(
    () =>
      evaluateComputeCrossover({
        dataSizeGb,
        joinsCount,
        concurrentUsers,
        latencyTargetSec,
      }),
    [dataSizeGb, joinsCount, concurrentUsers, latencyTargetSec],
  );

  const isDone = (id: string) => completedActivities.includes(id);

  const activeSqlDraft = sqlDraftById[activeSqlChallenge.id] ?? activeSqlChallenge.starterSql;
  const activeSqlResult = sqlResultById[activeSqlChallenge.id];
  const activeSqliteRun = sqliteRunById[activeSqlChallenge.id];
  const isSqliteRunning = sqliteRunningId === activeSqlChallenge.id;
  const hasAttemptedSql = Boolean(activeSqlResult || activeSqliteRun);

  const activeDesignDrafts = designDraftById[activeDesignScenario.id] ?? {};
  const totalDesignChars = activeDesignScenario.pushbackQuestions.reduce(
    (sum, _, idx) => sum + (activeDesignDrafts[idx] ?? '').trim().length,
    0,
  );
  const activeDesignResult = designResultById[activeDesignScenario.id];
  const activeDesignPrompt = useMemo(
    () => buildDesignGradingPrompt(activeDesignScenario, activeDesignDrafts),
    [activeDesignScenario, activeDesignDrafts],
  );

  const handleRunSqlInSqlite = async () => {
    const challenge = activeSqlChallenge;
    const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
    const structural = evaluateSqlAttempt(challenge.id, draft);
    setSqlResultById((prev) => ({ ...prev, [challenge.id]: structural }));

    const runSeq = ++sqliteRunSeqRef.current;
    setSqliteRunningId(challenge.id);
    try {
      const wasmResult = await runSqlChallengeInSqlite(challenge, draft);
      if (!isMountedRef.current || sqliteRunSeqRef.current !== runSeq) {
        return;
      }
      setSqliteRunById((prev) => ({ ...prev, [challenge.id]: wasmResult }));
      if (
        (wasmResult.ok && structural.passed) ||
        (structural.passed && isDialectSpecificWarehouseSql(draft))
      ) {
        onCompleteActivity('de-sql-crucible');
      }
    } finally {
      if (isMountedRef.current && sqliteRunSeqRef.current === runSeq) {
        setSqliteRunningId(null);
      }
    }
  };

  const handleEvaluateSql = () => {
    const challenge = activeSqlChallenge;
    const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
    const result = evaluateSqlAttempt(challenge.id, draft);
    setSqlResultById((prev) => ({ ...prev, [challenge.id]: result }));
    if (
      result.passed &&
      (sqliteRunById[challenge.id]?.ok || isDialectSpecificWarehouseSql(draft))
    ) {
      onCompleteActivity('de-sql-crucible');
    }
  };

  const handleResetSqlStarter = () => {
    const challengeId = activeSqlChallenge.id;
    sqliteRunSeqRef.current += 1;
    setSqliteRunningId((prev) => (prev === challengeId ? null : prev));
    setSqlDraftById((prev) => ({
      ...prev,
      [challengeId]: activeSqlChallenge.starterSql,
    }));
    setSqlResultById((prev) => {
      const next = { ...prev };
      delete next[challengeId];
      return next;
    });
    setSqliteRunById((prev) => {
      const next = { ...prev };
      delete next[challengeId];
      return next;
    });
  };

  const handleEvaluateDesign = () => {
    const result = evaluateDesignDefense(activeDesignScenario.id, activeDesignDrafts);
    setDesignResultById((prev) => ({ ...prev, [activeDesignScenario.id]: result }));
    if (result.passed) {
      onCompleteActivity('de-design-pushback');
    }
  };

  const triggerCopyToast = (kind: 'ok' | 'warn', text: string) => {
    setCopyToast({ kind, text });
    if (typeof window !== 'undefined') {
      if (copyToastTimerRef.current !== null) {
        window.clearTimeout(copyToastTimerRef.current);
      }
      copyToastTimerRef.current = window.setTimeout(() => {
        setCopyToast(null);
      }, 2600);
    }
  };

  const handleCopyDesignPrompt = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeDesignPrompt);
        triggerCopyToast('ok', 'Copied AI-Interviewer Grading Prompt to clipboard.');
      } else {
        triggerCopyToast('warn', 'Clipboard unavailable; inspect grading prompt inline below.');
      }
    } catch {
      triggerCopyToast('warn', 'Clipboard blocked; copy grading prompt from preview below.');
    }
  };

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Data Engineering Labs">
        <button
          id="de-tab-kafka"
          type="button"
          role="tab"
          aria-selected={tab === 'kafka'}
          aria-controls="de-panel-kafka"
          className={`tab-btn ${tab === 'kafka' ? 'active' : ''}`}
          onClick={() => setTab('kafka')}
          {...getDeTabProps('kafka')}
        >
          <span>1. Kafka Offsets &amp; Poison Pill</span>
          {isDone('de-kafka-dlq') && <CheckIcon size={12} />}
        </button>
        <button
          id="de-tab-dns"
          type="button"
          role="tab"
          aria-selected={tab === 'dns'}
          aria-controls="de-panel-dns"
          className={`tab-btn ${tab === 'dns' ? 'active' : ''}`}
          onClick={() => setTab('dns')}
          {...getDeTabProps('dns')}
        >
          <span>2. 4-Hop Docker DNS Trace</span>
          {isDone('de-boundary-dns') && <CheckIcon size={12} />}
        </button>
        <button
          id="de-tab-airflow-flink"
          type="button"
          role="tab"
          aria-selected={tab === 'airflow-flink'}
          aria-controls="de-panel-airflow-flink"
          className={`tab-btn ${tab === 'airflow-flink' ? 'active' : ''}`}
          onClick={() => setTab('airflow-flink')}
          {...getDeTabProps('airflow-flink')}
        >
          <span>3. Airflow &amp; Flink Watermarks</span>
          {isDone('de-airflow-flink') && <CheckIcon size={12} />}
        </button>
        <button
          id="de-tab-lakehouse"
          type="button"
          role="tab"
          aria-selected={tab === 'lakehouse'}
          aria-controls="de-panel-lakehouse"
          className={`tab-btn ${tab === 'lakehouse' ? 'active' : ''}`}
          onClick={() => setTab('lakehouse')}
          {...getDeTabProps('lakehouse')}
        >
          <span>4. Iceberg &amp; Compute Crossover</span>
          {isDone('de-lakehouse-crossover') && <CheckIcon size={12} />}
        </button>
        <button
          id="de-tab-crucible"
          type="button"
          role="tab"
          aria-selected={tab === 'crucible'}
          aria-controls="de-panel-crucible"
          className={`tab-btn ${tab === 'crucible' ? 'active' : ''}`}
          onClick={() => setTab('crucible')}
          {...getDeTabProps('crucible')}
        >
          <span>5. SQL &amp; Design Crucible</span>
          {(isDone('de-sql-crucible') || isDone('de-design-pushback')) && <CheckIcon size={12} />}
        </button>
      </div>

      {tab === 'kafka' && (
        <div id="de-panel-kafka" role="tabpanel" aria-labelledby="de-tab-kafka" className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                Kafka / Redpanda Consumer Offset &amp; Poison-Pill Simulator (C3)
              </h2>
              <p className="panel-subtitle">
                Step through manual <code>getmany()</code> batches to compare blind commit, batch
                rewind livelock, and Dead-Letter Queue routing.
              </p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${isDone('de-kafka-dlq') ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => onCompleteActivity('de-kafka-dlq')}
            >
              {isDone('de-kafka-dlq') ? 'Completed: Kafka DLQ' : 'Mark Kafka Lab Complete'}
            </button>
          </div>

          <div className="grid-2">
            <div className="field">
              <span className="field-label">Error Handling Policy</span>
              <div className="row-wrap" role="group" aria-label="Kafka Error Handling Policy">
                {(['rewind_batch', 'dlq_route', 'commit_blindly'] as KafkaPolicy[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={kafkaPolicy === p}
                    className={`pill ${kafkaPolicy === p ? 'active' : ''}`}
                    onClick={() => setKafkaPolicy(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="kafka-batch-slider">
                Batch Size (<code>getmany(max_records={batchSize})</code>)
              </label>
              <input
                id="kafka-batch-slider"
                className="slider"
                type="range"
                min={1}
                max={6}
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setKafkaSim((prev) => stepKafkaConsumer(prev, kafkaPolicy, batchSize))}
            >
              Poll Next Batch (Step #{kafkaSim.stepCount + 1})
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setKafkaSim(createKafkaSimulation(3, 6))}
            >
              Reset Partitions
            </button>
          </div>

          <div className="metric-grid">
            <div className="metric-card">
              <span className="metric-value">{totalLag}</span>
              <span className="metric-label">Total Consumer Lag</span>
            </div>
            <div className="metric-card">
              <span className="metric-value">{kafkaSim.processedCount}</span>
              <span className="metric-label">Committed Valid</span>
            </div>
            <div className="metric-card">
              <span className="metric-value">{kafkaSim.dlqMessages.length}</span>
              <span className="metric-label">DLQ Routed</span>
            </div>
            <div className="metric-card">
              <span className="metric-value">{kafkaSim.lostOffsets.length}</span>
              <span className="metric-label">Silent Data Loss</span>
            </div>
          </div>

          {kafkaSim.poisonLoopDetected && (
            <div className="callout callout-err">
              <strong>Poison-Pill Livelock Detected:</strong> A deterministic{' '}
              <code>DataError</code> cannot heal on retry. Switch policy to{' '}
              <code>dlq_route</code> so <code>DataError</code> routes to the DLQ while{' '}
              <code>OperationalError</code> continues to rewind and retry.
            </div>
          )}

          {kafkaSim.lostOffsets.length > 0 && (
            <div className="callout callout-warn">
              <strong>Silent Drop Warning:</strong> <code>commit_blindly</code> advanced offsets
              over {kafkaSim.lostOffsets.length} failed message(s) without persistence or DLQ.
            </div>
          )}

          <div className="stack">
            {kafkaSim.partitions.map((records, pIdx) => (
              <div key={pIdx} className="field">
                <div className="row-wrap">
                  <strong>Partition {pIdx}</strong>
                  <span className="badge">committed offset = {kafkaSim.committedOffsets[pIdx]}</span>
                </div>
                <div className="partition-strip">
                  {records.map((rec) => {
                    const cls =
                      rec.status === 'committed'
                        ? 'committed'
                        : rec.status === 'dlq'
                          ? 'dlq'
                          : rec.kind === 'poison'
                            ? 'poison'
                            : rec.kind === 'transient'
                              ? 'transient'
                              : '';
                    return (
                      <div key={rec.offset} className={`offset-cell ${cls}`} title={rec.payloadPreview}>
                        <div>@{rec.offset}</div>
                        <div>
                          {rec.status === 'dlq'
                            ? 'DLQ'
                            : rec.status === 'lost'
                              ? 'LOST'
                              : rec.status === 'committed'
                                ? 'OK'
                                : rec.kind === 'poison'
                                  ? 'DataErr'
                                  : rec.kind === 'transient'
                                    ? 'OpErr'
                                    : 'pend'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="field">
            <span className="field-label">Consumer Execution Trace</span>
            <pre className="code-block">{kafkaSim.eventsLog.join('\n')}</pre>
          </div>
        </div>
      )}

      {tab === 'dns' && (
        <div id="de-panel-dns" role="tabpanel" aria-labelledby="de-tab-dns" className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                4-Hop Boundary Trace &amp; Docker DNS Evaluator (P1 / C1)
              </h2>
              <p className="panel-subtitle">
                Diagnose <code>load_dotenv(override=...)</code> precedence, Docker embedded DNS,
                and split <code>KAFKA_ADVERTISED_LISTENERS</code>.
              </p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${isDone('de-boundary-dns') ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => onCompleteActivity('de-boundary-dns')}
            >
              {isDone('de-boundary-dns') ? 'Completed: Boundary Trace' : 'Mark DNS Lab Complete'}
            </button>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setBoundaryConfig({
                  runtimeLocation: 'container',
                  dotenvHostVar: 'localhost:19092',
                  composeEnvOverride: 'redpanda:9092',
                  dotenvOverrideFlag: true,
                  advertisedListenerMode: 'broken-host-var',
                })
              }
            >
              Preset: Broken Override=True
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setBoundaryConfig({
                  runtimeLocation: 'container',
                  dotenvHostVar: 'localhost:19092',
                  composeEnvOverride: 'redpanda:9092',
                  dotenvOverrideFlag: false,
                  advertisedListenerMode: 'broken-host-var',
                })
              }
            >
              Preset: Metadata Poison (C1)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setBoundaryConfig({
                  runtimeLocation: 'container',
                  dotenvHostVar: 'localhost:19092',
                  composeEnvOverride: 'redpanda:9092',
                  dotenvOverrideFlag: false,
                  advertisedListenerMode: 'split-internal-external',
                })
              }
            >
              Preset: Healthy Container
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setBoundaryConfig({
                  runtimeLocation: 'host',
                  dotenvHostVar: 'localhost:19092',
                  composeEnvOverride: 'redpanda:9092',
                  dotenvOverrideFlag: false,
                  advertisedListenerMode: 'split-internal-external',
                })
              }
            >
              Preset: Healthy Host Script
            </button>
          </div>

          <div className="grid-2">
            <div className="field">
              <span className="field-label">Client Runtime Location</span>
              <div className="row-wrap" role="group" aria-label="Client Runtime Location">
                {(['container', 'host'] as const).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    aria-pressed={boundaryConfig.runtimeLocation === loc}
                    className={`pill ${boundaryConfig.runtimeLocation === loc ? 'active' : ''}`}
                    onClick={() =>
                      setBoundaryConfig((prev) => ({ ...prev, runtimeLocation: loc }))
                    }
                  >
                    {loc}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">KAFKA_ADVERTISED_LISTENERS Mode</span>
              <div className="row-wrap" role="group" aria-label="KAFKA_ADVERTISED_LISTENERS Mode">
                {(['broken-host-var', 'split-internal-external'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={boundaryConfig.advertisedListenerMode === mode}
                    className={`pill ${boundaryConfig.advertisedListenerMode === mode ? 'active' : ''}`}
                    onClick={() =>
                      setBoundaryConfig((prev) => ({ ...prev, advertisedListenerMode: mode }))
                    }
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="dotenv-host-input">
                .env KAFKA_BOOTSTRAP
              </label>
              <input
                id="dotenv-host-input"
                className="input mono"
                value={boundaryConfig.dotenvHostVar}
                onChange={(e) =>
                  setBoundaryConfig((prev) => ({ ...prev, dotenvHostVar: e.target.value }))
                }
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="compose-env-input">
                compose.yml environment.KAFKA_BOOTSTRAP
              </label>
              <input
                id="compose-env-input"
                className="input mono"
                value={boundaryConfig.composeEnvOverride}
                onChange={(e) =>
                  setBoundaryConfig((prev) => ({ ...prev, composeEnvOverride: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="row-wrap" role="group" aria-label="Python load_dotenv Override Flag">
            <span className="field-label">Python load_dotenv(...) flag:</span>
            <button
              type="button"
              aria-pressed={!boundaryConfig.dotenvOverrideFlag}
              className={`pill ${!boundaryConfig.dotenvOverrideFlag ? 'active' : ''}`}
              onClick={() => setBoundaryConfig((prev) => ({ ...prev, dotenvOverrideFlag: false }))}
            >
              load_dotenv(override=False)
            </button>
            <button
              type="button"
              aria-pressed={boundaryConfig.dotenvOverrideFlag}
              className={`pill ${boundaryConfig.dotenvOverrideFlag ? 'active' : ''}`}
              onClick={() => setBoundaryConfig((prev) => ({ ...prev, dotenvOverrideFlag: true }))}
            >
              load_dotenv(override=True)
            </button>
          </div>

          <div className={`callout ${boundaryTrace.connected ? 'callout-ok' : 'callout-err'}`}>
            <div className="row-wrap">
              <strong>{boundaryTrace.connected ? 'CONNECTED' : boundaryTrace.failureCode}</strong>
              <span className="badge">Bootstrap: {boundaryTrace.effectiveBootstrap}</span>
              <span className="badge">Advertised: {boundaryTrace.advertisedTarget}</span>
            </div>
            <p style={{ margin: '6px 0 0' }}>{boundaryTrace.summary}</p>
          </div>

          <div className="hop-grid">
            {boundaryTrace.hops.map((hop) => (
              <div
                key={hop.hop}
                className={`hop-card ${
                  hop.status === 'ok' ? 'hop-ok' : hop.status === 'fail' ? 'hop-err' : ''
                }`}
              >
                <div className="row-wrap">
                  <strong>
                    Hop {hop.hop}: {hop.name}
                  </strong>
                  <span
                    className={`badge ${
                      hop.status === 'ok'
                        ? 'badge-ok'
                        : hop.status === 'fail'
                          ? 'badge-err'
                          : 'badge-warn'
                    }`}
                  >
                    {hop.status.toUpperCase()}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: 12 }}>
                  {hop.observedValue}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{hop.detail}</div>
              </div>
            ))}
          </div>

          <div className="field">
            <span className="field-label">Recommended Fix Snippet</span>
            <pre className="code-block">{boundaryTrace.fixSnippet}</pre>
          </div>
        </div>
      )}

      {tab === 'airflow-flink' && (
        <div
          id="de-panel-airflow-flink"
          role="tabpanel"
          aria-labelledby="de-tab-airflow-flink"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Airflow SqlSensor Slot Deadlock vs Reschedule</h2>
                <p className="panel-subtitle">
                  Observe how <code>mode="poke"</code> pins Celery/Local worker slots vs{' '}
                  <code>mode="reschedule"</code>.
                </p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${isDone('de-airflow-flink') ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => onCompleteActivity('de-airflow-flink')}
              >
                {isDone('de-airflow-flink')
                  ? 'Completed: Airflow & Flink'
                  : 'Mark Streaming Lab Complete'}
              </button>
            </div>

            <div className="grid-3">
              <div className="field">
                <span className="field-label">Sensor Mode</span>
                <div className="row-wrap" role="group" aria-label="Airflow Sensor Mode">
                  {(['poke', 'reschedule'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={sensorMode === m}
                      className={`pill ${sensorMode === m ? 'active' : ''}`}
                      onClick={() => setSensorMode(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="worker-slots-slider">
                  Worker Pool Slots: {workerSlots}
                </label>
                <input
                  id="worker-slots-slider"
                  className="slider"
                  type="range"
                  min={2}
                  max={8}
                  value={workerSlots}
                  onChange={(e) => setWorkerSlots(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sensor-count-slider">
                  Active SqlSensors: {sensorCount}
                </label>
                <input
                  id="sensor-count-slider"
                  className="slider"
                  type="range"
                  min={1}
                  max={8}
                  value={sensorCount}
                  onChange={(e) => setSensorCount(Number(e.target.value))}
                />
              </div>
            </div>

            <div className={`callout ${airflowResult.deadlocked ? 'callout-err' : 'callout-ok'}`}>
              {airflowResult.verdict}
            </div>

            <div className="slot-grid">
              {Array.from({ length: workerSlots }, (_, idx) => {
                const occupied = sensorMode === 'poke' && idx < sensorCount;
                return (
                  <div key={idx} className={`slot-box ${occupied ? 'occupied' : 'free'}`}>
                    <strong>Worker Slot #{idx + 1}</strong>
                    <div>{occupied ? 'Pinned by SqlSensor' : 'Free for Downstream'}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Flink Event-Time Watermark &amp; Allowed Lateness</h2>
                <p className="panel-subtitle">
                  Tune watermark lag and allowed lateness to inspect on-time accumulation, late
                  firings, side outputs, and silent drops.
                </p>
              </div>
            </div>

            <div className="grid-3">
              <div className="field">
                <label className="field-label" htmlFor="flink-window-slider">
                  Tumbling Window: {windowSizeSec}s
                </label>
                <input
                  id="flink-window-slider"
                  className="slider"
                  type="range"
                  min={15}
                  max={60}
                  step={5}
                  value={windowSizeSec}
                  onChange={(e) => setWindowSizeSec(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="flink-lag-slider">
                  Bounded Watermark Lag: {watermarkLagSec}s
                </label>
                <input
                  id="flink-lag-slider"
                  className="slider"
                  type="range"
                  min={0}
                  max={30}
                  step={5}
                  value={watermarkLagSec}
                  onChange={(e) => setWatermarkLagSec(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="flink-lateness-slider">
                  Allowed Lateness: {allowedLatenessSec}s
                </label>
                <input
                  id="flink-lateness-slider"
                  className="slider"
                  type="range"
                  min={0}
                  max={30}
                  step={5}
                  value={allowedLatenessSec}
                  onChange={(e) => setAllowedLatenessSec(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="row-wrap" role="group" aria-label="Flink Late Data Output Tag">
              <span className="field-label">Late-data Output Tag:</span>
              <button
                type="button"
                aria-pressed={useSideOutput}
                className={`pill ${useSideOutput ? 'active' : ''}`}
                onClick={() => setUseSideOutput(true)}
              >
                sideOutputLateData = ON
              </button>
              <button
                type="button"
                aria-pressed={!useSideOutput}
                className={`pill ${!useSideOutput ? 'active' : ''}`}
                onClick={() => setUseSideOutput(false)}
              >
                sideOutputLateData = OFF (Drop)
              </button>
            </div>

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">{flinkResult.counts.on_time}</span>
                <span className="metric-label">On-Time</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{flinkResult.counts.late_allowed}</span>
                <span className="metric-label">Late (Allowed)</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{flinkResult.counts.side_output}</span>
                <span className="metric-label">Side Output</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{flinkResult.counts.dropped}</span>
                <span className="metric-label">Dropped</span>
              </div>
            </div>

            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Event Time</th>
                    <th>Arrival</th>
                    <th>Watermark</th>
                    <th>Window</th>
                    <th>Disposition</th>
                  </tr>
                </thead>
                <tbody>
                  {flinkResult.events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="mono">{ev.id}</td>
                      <td className="mono">{ev.eventTimeSec}s</td>
                      <td className="mono">{ev.arrivalTimeSec}s</td>
                      <td className="mono">{ev.watermarkAtArrival}s</td>
                      <td className="mono">{ev.windowLabel}</td>
                      <td>
                        <span
                          className={`badge ${
                            ev.disposition === 'on_time'
                              ? 'badge-ok'
                              : ev.disposition === 'late_allowed'
                                ? 'badge-warn'
                                : ev.disposition === 'side_output'
                                  ? 'badge-accent'
                                  : 'badge-err'
                          }`}
                        >
                          {ev.disposition}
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

      {tab === 'lakehouse' && (
        <div
          id="de-panel-lakehouse"
          role="tabpanel"
          aria-labelledby="de-tab-lakehouse"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Apache Iceberg Snapshot Time-Travel</h2>
                <p className="panel-subtitle">
                  Inspect immutable table metadata pointers (<code>VERSION AS OF</code>) before and
                  after a faulty overwrite.
                </p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${isDone('de-lakehouse-crossover') ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => onCompleteActivity('de-lakehouse-crossover')}
              >
                {isDone('de-lakehouse-crossover')
                  ? 'Completed: Lakehouse & Crossover'
                  : 'Mark Lakehouse Lab Complete'}
              </button>
            </div>

            <div className="row-wrap" role="group" aria-label="Iceberg Snapshot Selector">
              {ICEBERG_SNAPSHOTS.map((snap) => (
                <button
                  key={snap.snapshotId}
                  type="button"
                  aria-pressed={snapshotId === snap.snapshotId}
                  className={`pill ${snapshotId === snap.snapshotId ? 'active' : ''}`}
                  onClick={() => setSnapshotId(snap.snapshotId)}
                >
                  {snap.snapshotId} ({snap.operation})
                </button>
              ))}
            </div>

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">{selectedSnapshot.snapshotId}</span>
                <span className="metric-label">{selectedSnapshot.timestampLabel}</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{selectedSnapshot.rowCount.toLocaleString()}</span>
                <span className="metric-label">Row Count</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">
                  MYR {selectedSnapshot.revenueMyr.toLocaleString()}
                </span>
                <span className="metric-label">Settlement Volume</span>
              </div>
            </div>

            <div
              className={`callout ${
                selectedSnapshot.operation === 'overwrite' ? 'callout-err' : 'callout-ok'
              }`}
            >
              {selectedSnapshot.note}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">DuckDB / Polars vs Apache Spark Crossover</h2>
                <p className="panel-subtitle">
                  Decide when vectorized single-node execution beats distributed cluster overhead.
                </p>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label" htmlFor="data-size-slider">
                  Input Parquet Size: {dataSizeGb} GB
                </label>
                <input
                  id="data-size-slider"
                  className="slider"
                  type="range"
                  min={1}
                  max={250}
                  value={dataSizeGb}
                  onChange={(e) => setDataSizeGb(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="joins-slider">
                  Shuffle / Join Stages: {joinsCount}
                </label>
                <input
                  id="joins-slider"
                  className="slider"
                  type="range"
                  min={1}
                  max={8}
                  value={joinsCount}
                  onChange={(e) => setJoinsCount(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="users-slider">
                  Concurrent BI / Notebook Users: {concurrentUsers}
                </label>
                <input
                  id="users-slider"
                  className="slider"
                  type="range"
                  min={1}
                  max={40}
                  value={concurrentUsers}
                  onChange={(e) => setConcurrentUsers(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="latency-slider">
                  Target Query SLA: {latencyTargetSec}s
                </label>
                <input
                  id="latency-slider"
                  className="slider"
                  type="range"
                  min={1}
                  max={60}
                  value={latencyTargetSec}
                  onChange={(e) => setLatencyTargetSec(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="callout callout-ok">
              <strong>Recommended Engine:</strong> {crossover.recommendation} (cluster score{' '}
              {crossover.crossoverScore}/100)
              <ul style={{ margin: '8px 0 0 18px', padding: 0 }}>
                {crossover.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Hadoop Era</th>
                    <th>Poseidon / Modern Stack</th>
                    <th>Architectural Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {HADOOP_TO_POSEIDON_MAP.map((row) => (
                    <tr key={row.legacyHadoop}>
                      <td>{row.legacyHadoop}</td>
                      <td>
                        <strong>{row.poseidonModern}</strong>
                      </td>
                      <td>{row.whyItChanged}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'crucible' && (
        <div
          id="de-panel-crucible"
          role="tabpanel"
          aria-labelledby="de-tab-crucible"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">SQL Crucible &amp; System-Design Pushback</h2>
                <p className="panel-subtitle">
                  Drill interview SQL against offline SQLite WASM execution &amp; anti-pattern checks,
                  and defend Staff-bar architecture trade-offs under Principal Engineer pushback.
                </p>
              </div>
              <div className="row-wrap" role="tablist" aria-label="Crucible Modes">
                <button
                  id="crucible-tab-sql"
                  type="button"
                  role="tab"
                  aria-selected={crucibleMode === 'sql'}
                  aria-controls="crucible-panel-sql"
                  className={`pill ${crucibleMode === 'sql' ? 'active' : ''}`}
                  onClick={() => setCrucibleMode('sql')}
                  {...getCrucibleModeTabProps('sql')}
                >
                  <span>SQL Crucible ({SQL_CRUCIBLE_CHALLENGES.length})</span>
                  {isDone('de-sql-crucible') && <CheckIcon size={12} />}
                </button>
                <button
                  id="crucible-tab-design"
                  type="button"
                  role="tab"
                  aria-selected={crucibleMode === 'design'}
                  aria-controls="crucible-panel-design"
                  className={`pill ${crucibleMode === 'design' ? 'active' : ''}`}
                  onClick={() => setCrucibleMode('design')}
                  {...getCrucibleModeTabProps('design')}
                >
                  <span>System-Design Pushback ({DESIGN_PUSHBACK_SCENARIOS.length})</span>
                  {isDone('de-design-pushback') && <CheckIcon size={12} />}
                </button>
              </div>
            </div>

            {crucibleMode === 'sql' ? (
              <div
                id="crucible-panel-sql"
                role="tabpanel"
                aria-labelledby="crucible-tab-sql"
                className="stack"
              >
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div className="callout" style={{ flex: '1 1 360px' }}>
                    <strong>Offline SQLite WASM &amp; Katas:</strong> Run queries in-browser via
                    isolated SQLite WASM or practice all 25 katas inside{' '}
                    <code className="inline-code">exercises/sql-de/</code> via{' '}
                    <code className="inline-code">exercises/python/.venv/bin/python exercises/kata.py test sql-de --target practice</code>. Passing real SQLite
                    execution + structural checks marks{' '}
                    <code className="inline-code">de-sql-crucible</code> complete.
                  </div>
                  <button
                    type="button"
                    className={`btn btn-sm ${isDone('de-sql-crucible') ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => onCompleteActivity('de-sql-crucible')}
                  >
                    {isDone('de-sql-crucible')
                      ? 'Completed: SQL Crucible'
                      : 'Mark SQL Crucible Complete'}
                  </button>
                </div>

                <div className="row-wrap" role="group" aria-label="SQL Crucible Challenges">
                  {SQL_CRUCIBLE_CHALLENGES.map((challenge) => {
                    const evalRes = sqlResultById[challenge.id];
                    const wasmRes = sqliteRunById[challenge.id];
                    const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
                    const challengePassed =
                      Boolean(wasmRes?.ok && evalRes?.passed) ||
                      Boolean(evalRes?.passed && isDialectSpecificWarehouseSql(draft));
                    const isActive = challenge.id === activeSqlChallenge.id;
                    return (
                      <button
                        key={challenge.id}
                        type="button"
                        aria-pressed={isActive}
                        className={`pill ${isActive ? 'active' : ''}`}
                        onClick={() => setSelectedSqlId(challenge.id)}
                      >
                        <span>{challenge.title}</span>
                        {challengePassed && <CheckIcon size={12} />}
                      </button>
                    );
                  })}
                </div>

                <div className="row-wrap">
                  <span className="badge badge-accent">{activeSqlChallenge.dialect}</span>
                  <span
                    className={`badge ${
                      activeSqlChallenge.difficulty === 'senior' ? 'badge-warn' : 'badge-ok'
                    }`}
                  >
                    {activeSqlChallenge.difficulty.toUpperCase()}
                  </span>
                  {activeSqlChallenge.requireIndexSeek && (
                    <span className="badge badge-accent">EXPLAIN QUERY PLAN Checked</span>
                  )}
                  {activeSqlChallenge.allowDml && (
                    <span className="badge">Transactional DML Sandbox</span>
                  )}
                </div>

                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                  {activeSqlChallenge.prompt}
                </p>

                <div className="crucible-grid">
                  <div className="stack">
                    <div className="field">
                      <span className="field-label">Schema &amp; Table Contract (Read-Only)</span>
                      <pre className="code-block">{activeSqlChallenge.schemaSql}</pre>
                    </div>
                    <div className="field">
                      <span className="field-label">Verification Checklist</span>
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: 18,
                          color: 'var(--text-secondary)',
                          fontSize: 12.5,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        {activeSqlChallenge.requiredChecks.map((req) => (
                          <li key={req.id}>{req.description}</li>
                        ))}
                      </ul>
                    </div>
                    {showSqliteSeedById[activeSqlChallenge.id] && (
                      <div className="field">
                        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                          <span className="field-label">
                            SQLite WASM Seed Schema &amp; Fixture Rows
                          </span>
                          <span className="badge">
                            Expected: {activeSqlChallenge.expectedRows.length} row(s)
                          </span>
                        </div>
                        <pre className="code-block" style={{ maxHeight: 240 }}>
                          {activeSqlChallenge.sqliteSchemaSql}
                        </pre>
                      </div>
                    )}
                  </div>

                  <div className="stack">
                    <div className="field">
                      <label className="field-label" htmlFor="sql-crucible-editor">
                        SQL Query Editor (Comments Stripped Before Structural Grading)
                      </label>
                      <textarea
                        id="sql-crucible-editor"
                        className="input mono crucible-editor"
                        rows={11}
                        spellCheck={false}
                        value={activeSqlDraft}
                        onChange={(e) =>
                          setSqlDraftById((prev) => ({
                            ...prev,
                            [activeSqlChallenge.id]: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div className="hypothesis-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={sqliteRunningId !== null}
                        aria-busy={isSqliteRunning}
                        onClick={handleRunSqlInSqlite}
                      >
                        {isSqliteRunning
                          ? 'Running in SQLite (WASM)...'
                          : 'Run in Offline SQLite (WASM)'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleEvaluateSql}
                      >
                        Check SQL Structure
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleResetSqlStarter}
                      >
                        Reset Starter
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setShowSqliteSeedById((prev) => ({
                            ...prev,
                            [activeSqlChallenge.id]: !prev[activeSqlChallenge.id],
                          }))
                        }
                      >
                        {showSqliteSeedById[activeSqlChallenge.id]
                          ? 'Hide Seed Preview'
                          : 'SQLite Seed Preview'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!hasAttemptedSql}
                        onClick={() =>
                          setShowSqlRefById((prev) => ({
                            ...prev,
                            [activeSqlChallenge.id]: !prev[activeSqlChallenge.id],
                          }))
                        }
                      >
                        {!hasAttemptedSql
                          ? 'Reference SQL (Attempt First)'
                          : showSqlRefById[activeSqlChallenge.id]
                            ? 'Hide Reference SQL'
                            : 'Show Reference SQL'}
                      </button>
                    </div>
                  </div>
                </div>

                {activeSqliteRun && (
                  <div
                    role={activeSqliteRun.error ? 'alert' : 'status'}
                    aria-live="polite"
                    className={`callout stack ${activeSqliteRun.ok ? 'callout-ok' : 'callout-err'}`}
                  >
                    <div className="row-wrap">
                      <strong>{activeSqliteRun.feedback}</strong>
                      <span
                        className={`badge ${activeSqliteRun.rowMatch ? 'badge-ok' : 'badge-err'}`}
                      >
                        {activeSqliteRun.rowMatch ? 'Row Match: EXACT' : 'Row Match: MISMATCH'}
                      </span>
                      {activeSqliteRun.indexSeekUsed !== null ? (
                        <span
                          className={`badge ${
                            activeSqliteRun.indexSeekUsed ? 'badge-ok' : 'badge-err'
                          }`}
                        >
                          {activeSqliteRun.indexSeekUsed
                            ? 'Index Seek: VERIFIED'
                            : 'Index Seek: SCAN / FAILED'}
                        </span>
                      ) : (
                        <span className="badge">Index Seek: N/A</span>
                      )}
                    </div>

                    {(activeSqliteRun.error ||
                      (!activeSqliteRun.ok &&
                        activeSqlResult?.passed &&
                        isDialectSpecificWarehouseSql(activeSqlDraft))) && (
                      <div className="mono" style={{ fontSize: 12.5 }}>
                        {activeSqliteRun.error && (
                          <div>SQLite Error: {activeSqliteRun.error}</div>
                        )}
                        {activeSqlResult?.passed &&
                          isDialectSpecificWarehouseSql(activeSqlDraft) && (
                            <div
                              style={{
                                marginTop: activeSqliteRun.error ? 6 : 0,
                                color: 'var(--text-secondary)',
                              }}
                            >
                              Dialect Note: Structural checks passed for PostgreSQL / DuckDB /
                              BigQuery syntax. Toggle Reference SQL to inspect or load the SQLite-compatible
                              variant for WASM execution.
                            </div>
                          )}
                      </div>
                    )}

                    {activeSqliteRun.columns.length > 0 && (
                      <div className="field">
                        <span className="field-label">
                          SQLite Result Table ({activeSqliteRun.rows.length} row(s))
                        </span>
                        <div className="table-scroll">
                          <table className="table">
                            <thead>
                              <tr>
                                {activeSqliteRun.columns.map((col, colIdx) => (
                                  <th key={`${col}-${colIdx}`}>{col}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {activeSqliteRun.rows.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={activeSqliteRun.columns.length}
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    (0 rows returned)
                                  </td>
                                </tr>
                              ) : (
                                activeSqliteRun.rows.map((row, rowIdx) => (
                                  <tr key={rowIdx}>
                                    {row.map((cell, cellIdx) => (
                                      <td key={cellIdx} className="mono">
                                        {cell === null ? (
                                          <span style={{ color: 'var(--text-muted)' }}>NULL</span>
                                        ) : (
                                          String(cell)
                                        )}
                                      </td>
                                    ))}
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {activeSqliteRun.explainPlan.length > 0 && (
                      <div className="field">
                        <span className="field-label">EXPLAIN QUERY PLAN</span>
                        <pre className="code-block">{activeSqliteRun.explainPlan.join('\n')}</pre>
                      </div>
                    )}

                    {!activeSqliteRun.rowMatch && !activeSqliteRun.error && (
                      <details className="internals-drawer">
                        <summary className="internals-summary">
                          <span>Inspect Expected Output ({activeSqlChallenge.expectedRows.length} row(s))</span>
                          <span className="badge">Expected</span>
                        </summary>
                        <div className="internals-body" style={{ paddingTop: 10 }}>
                          <div className="table-scroll">
                            <table className="table">
                              <thead>
                                <tr>
                                  {activeSqlChallenge.expectedColumns.map((col) => (
                                    <th key={col}>{col}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {activeSqlChallenge.expectedRows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {row.map((cell, cIdx) => (
                                      <td key={cIdx} className="mono">
                                        {cell === null ? (
                                          <span style={{ color: 'var(--text-muted)' }}>NULL</span>
                                        ) : (
                                          String(cell)
                                        )}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </details>
                    )}
                  </div>
                )}

                {activeSqlResult && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`callout ${
                      activeSqlResult.passed ? 'callout-ok' : 'callout-err'
                    }`}
                  >
                    <div className="row-wrap" style={{ marginBottom: 8 }}>
                      <strong>{activeSqlResult.summary}</strong>
                      <span
                        className={`badge ${
                          activeSqlResult.passed ? 'badge-ok' : 'badge-err'
                        }`}
                      >
                        Structure Score: {activeSqlResult.scorePct}%
                      </span>
                    </div>

                    {activeSqlResult.passed &&
                      !activeSqliteRun?.ok &&
                      !isDialectSpecificWarehouseSql(activeSqlDraft) && (
                        <div style={{ marginBottom: 8, fontSize: 12.5 }}>
                          Run your query with <strong>Run in Offline SQLite (WASM)</strong> to
                          verify exact rows and complete this challenge automatically.
                        </div>
                      )}

                    <div className="stack" style={{ gap: 6 }}>
                      {activeSqlResult.passedChecks.map((desc) => (
                        <div key={desc} className="row" style={{ gap: 6, fontSize: 12.5 }}>
                          <CheckIcon size={13} />
                          <span>{desc}</span>
                        </div>
                      ))}
                      {activeSqlResult.failedChecks.map((desc) => (
                        <div key={desc} className="row" style={{ gap: 6, fontSize: 12.5 }}>
                          <XMarkIcon size={13} />
                          <span>Missing: {desc}</span>
                        </div>
                      ))}
                      {activeSqlResult.antiPatternsTriggered.map((hint) => (
                        <div key={hint} className="row" style={{ gap: 6, fontSize: 12.5 }}>
                          <AlertTriangleIcon size={13} />
                          <span>Anti-pattern: {hint}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {showSqlRefById[activeSqlChallenge.id] && (
                  <div className="stack">
                    <div className="field">
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <span className="field-label">SQLite-Executable Reference SQL</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setSqlDraftById((prev) => ({
                              ...prev,
                              [activeSqlChallenge.id]:
                                activeSqlChallenge.sqliteReferenceSql ??
                                activeSqlChallenge.referenceSql,
                            }))
                          }
                        >
                          Load SQLite Reference into Editor
                        </button>
                      </div>
                      <pre className="code-block">
                        {activeSqlChallenge.sqliteReferenceSql ?? activeSqlChallenge.referenceSql}
                      </pre>
                    </div>
                    {activeSqlChallenge.referenceSql.trim() !==
                      (activeSqlChallenge.sqliteReferenceSql ?? '').trim() && (
                      <div className="field">
                        <span className="field-label">
                          Target Dialect Reference SQL ({activeSqlChallenge.dialect})
                        </span>
                        <pre className="code-block">{activeSqlChallenge.referenceSql}</pre>
                      </div>
                    )}
                    <div className="callout">
                      <strong>Why This Works:</strong> {activeSqlChallenge.explanation}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                id="crucible-panel-design"
                role="tabpanel"
                aria-labelledby="crucible-tab-design"
                className="stack"
              >
                <div className="row-wrap" role="group" aria-label="System-Design Pushback Scenarios">
                  {DESIGN_PUSHBACK_SCENARIOS.map((scenario) => {
                    const res = designResultById[scenario.id];
                    const isActive = scenario.id === activeDesignScenario.id;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        aria-pressed={isActive}
                        className={`pill ${isActive ? 'active' : ''}`}
                        onClick={() => setSelectedDesignId(scenario.id)}
                      >
                        <span>{scenario.title}</span>
                        {res?.passed && <CheckIcon size={12} />}
                      </button>
                    );
                  })}
                </div>

                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <div className="row-wrap">
                    <span className="badge badge-accent">{activeDesignScenario.roleBar}</span>
                    <span className="badge">Pass Threshold: &ge; 70% Rubric &amp; &ge; 80 chars</span>
                    <span className="badge mono">Total Draft: {totalDesignChars} chars</span>
                  </div>
                  <div className="row-wrap">
                    <span
                      className={`badge mono ${
                        timerSecondsLeft <= 60
                          ? 'badge-err'
                          : timerSecondsLeft <= 300
                            ? 'badge-warn'
                            : timerRunning
                              ? 'badge-accent'
                              : ''
                      }`}
                    >
                      Whiteboard Timer: {formatCountdown(timerSecondsLeft)}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={timerRunning}
                      onClick={() => {
                        if (timerSecondsLeft === 0) {
                          setTimerSecondsLeft(WHITEBOARD_TIMER_SECONDS);
                        }
                        setTimerRunning(true);
                      }}
                    >
                      {timerSecondsLeft > 0 && timerSecondsLeft < WHITEBOARD_TIMER_SECONDS
                        ? 'Resume Timer'
                        : 'Start 15m Timer'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={!timerRunning}
                      onClick={() => setTimerRunning(false)}
                    >
                      Pause
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setTimerRunning(false);
                        setTimerSecondsLeft(WHITEBOARD_TIMER_SECONDS);
                      }}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${isDone('de-design-pushback') ? 'btn-secondary' : 'btn-primary'}`}
                      onClick={() => onCompleteActivity('de-design-pushback')}
                    >
                      {isDone('de-design-pushback')
                        ? 'Completed: Design Pushback'
                        : 'Mark Design Pushback Complete'}
                    </button>
                  </div>
                </div>

                {copyToast && (
                  <span
                    className={`copy-toast ${copyToast.kind === 'warn' ? 'warn' : ''}`}
                    role={copyToast.kind === 'warn' ? 'alert' : 'status'}
                    aria-live="polite"
                  >
                    {copyToast.kind === 'ok' ? (
                      <CheckIcon size={12} />
                    ) : (
                      <AlertTriangleIcon size={12} />
                    )}
                    <span>{copyToast.text}</span>
                  </span>
                )}

                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                  {activeDesignScenario.prompt}
                </p>

                <div className="crucible-grid">
                  <div className="stack">
                    <div className="callout callout-warn">
                      <strong>Principal Engineer Pushback Questions</strong>
                      <ol
                        style={{
                          margin: '8px 0 0 18px',
                          padding: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: 12.5,
                        }}
                      >
                        {activeDesignScenario.pushbackQuestions.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ol>
                    </div>
                    <div className="field">
                      <span className="field-label">Scored Rubric Dimensions</span>
                      <div className="row-wrap">
                        {activeDesignScenario.rubricDimensions.map((dim) => (
                          <span key={dim.id} className="badge">
                            {dim.label} ({dim.weight}%)
                          </span>
                        ))}
                      </div>
                    </div>
                    <details className="internals-drawer">
                      <summary className="internals-summary">
                        <span>Preview AI-Interviewer Grading Prompt</span>
                        <span className="badge">Inspect Prompt</span>
                      </summary>
                      <div className="internals-body" style={{ paddingTop: 10 }}>
                        <pre className="code-block" style={{ maxHeight: 240 }}>
                          {activeDesignPrompt}
                        </pre>
                      </div>
                    </details>
                  </div>

                  <div className="stack">
                    {activeDesignScenario.pushbackQuestions.map((question, qIdx) => {
                      const qDraft = activeDesignDrafts[qIdx] ?? '';
                      const textareaId = `design-pushback-${activeDesignScenario.id}-q-${qIdx}`;
                      return (
                        <div key={textareaId} className="field">
                          <label className="field-label" htmlFor={textareaId}>
                            Pushback Q{qIdx + 1}: {question} ({qDraft.trim().length} chars)
                          </label>
                          <textarea
                            id={textareaId}
                            className="input crucible-editor"
                            style={{ fontFamily: 'var(--font-sans)', minHeight: 96 }}
                            rows={4}
                            placeholder={`Defend Q${qIdx + 1} with concrete mechanisms, edge-case safeguards, and failure modes...`}
                            value={qDraft}
                            onChange={(e) =>
                              setDesignDraftById((prev) => ({
                                ...prev,
                                [activeDesignScenario.id]: {
                                  ...(prev[activeDesignScenario.id] ?? {}),
                                  [qIdx]: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      );
                    })}

                    <div className="hypothesis-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleEvaluateDesign}
                      >
                        Grade Trade-Off Defense
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleCopyDesignPrompt}
                      >
                        Copy AI-Interviewer Grading Prompt
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setShowDesignModelById((prev) => ({
                            ...prev,
                            [activeDesignScenario.id]: !prev[activeDesignScenario.id],
                          }))
                        }
                      >
                        {showDesignModelById[activeDesignScenario.id]
                          ? 'Hide Model Defense'
                          : 'Reveal Model Defense'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setDesignDraftById((prev) => ({
                            ...prev,
                            [activeDesignScenario.id]: {},
                          }));
                          setDesignResultById((prev) => {
                            const next = { ...prev };
                            delete next[activeDesignScenario.id];
                            return next;
                          });
                        }}
                      >
                        Clear Drafts
                      </button>
                    </div>
                  </div>
                </div>

                {activeDesignResult && (() => {
                  const qualityFlags = activeDesignResult.qualityFlags ?? [];
                  const qualityFlagSet = new Set(qualityFlags);
                  const nonFlagMissing = activeDesignResult.missingPrompts.filter(
                    (prompt) => !qualityFlagSet.has(prompt),
                  );
                  return (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`callout ${
                        activeDesignResult.passed ? 'callout-ok' : 'callout-warn'
                      }`}
                    >
                      <div className="row-wrap" style={{ marginBottom: 8 }}>
                        <strong>{activeDesignResult.feedback}</strong>
                        <span
                          className={`badge ${
                            activeDesignResult.passed ? 'badge-ok' : 'badge-warn'
                          }`}
                        >
                          Rubric Score: {activeDesignResult.scorePct}%
                        </span>
                      </div>

                      <div className="stack" style={{ gap: 6 }}>
                        {activeDesignResult.dimensionResults.map((dim) => (
                          <div key={dim.id} className="row" style={{ gap: 6, fontSize: 12.5 }}>
                            {dim.matched ? <CheckIcon size={13} /> : <XMarkIcon size={13} />}
                            <span>
                              <strong>{dim.label}:</strong>{' '}
                              {dim.matched
                                ? `Covered (${dim.matchedTerms.join(', ')})`
                                : 'Not addressed yet'}
                            </span>
                          </div>
                        ))}
                        {qualityFlags.map((flag) => (
                          <div key={flag} className="row" style={{ gap: 6, fontSize: 12.5 }}>
                            <AlertTriangleIcon size={13} />
                            <span>{flag}</span>
                          </div>
                        ))}
                      </div>

                      {nonFlagMissing.length > 0 && (
                        <ul
                          style={{
                            margin: '8px 0 0 18px',
                            padding: 0,
                            fontSize: 12.5,
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {nonFlagMissing.map((prompt) => (
                            <li key={prompt}>{prompt}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })()}

                {showDesignModelById[activeDesignScenario.id] && (
                  <div className="callout callout-ok">
                    <strong>Staff-Bar Model Defense:</strong>{' '}
                    <p style={{ margin: '6px 0 0' }}>{activeDesignScenario.modelAnswer}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <AiStudioTip
        key={`${tab}-${crucibleMode}`}
        title={
          tab === 'crucible'
            ? crucibleMode === 'sql'
              ? `Spoiler-Free SQL Coach (${activeSqlChallenge.title})`
              : `Multi-Turn Staff Design Pushback (${activeDesignScenario.title})`
            : `Data Engineering Deep-Dive Coach (${tab.toUpperCase()} Tab)`
        }
        why={
          tab === 'crucible'
            ? crucibleMode === 'sql'
              ? 'Validate query semantics with local sql.js WASM here, and use Google AI Studio when you want Socratic SQL hints or BigQuery/Postgres/DuckDB dialect comparisons without burning Antigravity quota.'
              : 'AI Studio can read sqlCrucibleEngine.ts directly and run an interactive 4-turn skeptical Staff interviewer session challenging your architecture defense.'
            : 'Use Google AI Studio to walk through tricky Kafka DLQ, Docker split-listener DNS, Airflow/Flink watermark, or Polars/DuckDB vs Spark tradeoffs from Beelzebub at zero Antigravity cost.'
        }
        guardrail={
          tab === 'crucible' && crucibleMode === 'sql'
            ? 'Tell AI Studio never to reveal referenceSql or sqliteReferenceSql from sqlCrucibleEngine.ts until you solve it or explicitly ask for UNLOCK SOLUTION. Run queries locally in Beelzebub SQLite WASM.'
            : tab === 'crucible'
              ? 'Write your own whiteboard architecture first before asking AI Studio to critique it or peek at modelAnswer.'
              : 'Use AI Studio for conceptual deep-dives and design Q&A; run exercises/sql-de and exercises/data-platform locally in WSL2 via kata.py.'
        }
        prompt={
          tab === 'crucible' && crucibleMode === 'sql'
            ? `I am solving Beelzebub SQL Crucible challenge "${activeSqlChallenge.title}" (id: ${activeSqlChallenge.id}, target dialect: ${activeSqlChallenge.dialect}).\nDo NOT reveal referenceSql or sqliteReferenceSql from src/engines/sqlCrucibleEngine.ts unless I say UNLOCK SOLUTION.\nReview my draft SQL below, explain any logical bug or SQLite vs ${activeSqlChallenge.dialect} syntax difference cleanly, and give me only one Socratic hint:\n\n[Paste your draft SQL and EXPLAIN QUERY PLAN output here]`
            : tab === 'crucible'
              ? `Roleplay a skeptical Staff Interviewer for Beelzebub System Design scenario "${activeDesignScenario.title}" (id: ${activeDesignScenario.id} in src/engines/sqlCrucibleEngine.ts).\nDo NOT paste modelAnswer yet. Read my whiteboard defense below, attack its weakest bottleneck/failure mode with 2 sharp follow-up questions, wait for my reply, then score me against rubricDimensions:\n\n[Paste your design defense here]`
              : `Act as a Staff Data Engineer tutoring me on Beelzebub's Data Engineering Lab ("${tab}" tab in src/labs/DataEngineeringLab.tsx & src/engines/deSimulator.ts).\nGive me 2 realistic production edge cases related to this tab, ask how I would diagnose and size them, and critique my answers before giving textbook takeaways.`
        }
      />
    </div>
  );
}
