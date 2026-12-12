import { useEffect, useId, useMemo, useRef, useState } from 'react';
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
  type KafkaBatchOutcome,
  type KafkaMessageRecord,
  type KafkaPolicy,
  type KafkaSimState,
} from '../engines/deSimulator';
import {
  DESIGN_PUSHBACK_SCENARIOS,
  SQL_CRUCIBLE_CHALLENGES,
  detectUnsupportedSqliteDialect,
  evaluateDesignDefense,
  evaluateSqlAttempt,
  type DesignDefenseResult,
  type DesignPushbackScenario,
  type SqlEvaluationResult,
  type SqlExecutionReceipt,
} from '../engines/sqlCrucibleEngine';
import {
  ACTIVE_SQL_FIXTURE_VERSION,
  gradeSqlSubmission,
  type SqlGraderFn,
} from '../utils/gradeSqlSubmission';

export type DeTab = 'kafka' | 'dns' | 'airflow-flink' | 'lakehouse' | 'crucible';
type CrucibleMode = 'sql' | 'design';

const DE_TABS: readonly DeTab[] = ['kafka', 'dns', 'airflow-flink', 'lakehouse', 'crucible'];
const CRUCIBLE_MODES: readonly CrucibleMode[] = ['sql', 'design'];

const DE_TAB_META: readonly { id: DeTab; label: string; tabId: string; panelId: string }[] = [
  { id: 'kafka', label: 'Kafka offsets', tabId: 'de-tab-kafka', panelId: 'de-panel-kafka' },
  { id: 'dns', label: 'Docker DNS', tabId: 'de-tab-dns', panelId: 'de-panel-dns' },
  {
    id: 'airflow-flink',
    label: 'Airflow & Flink',
    tabId: 'de-tab-airflow-flink',
    panelId: 'de-panel-airflow-flink',
  },
  {
    id: 'lakehouse',
    label: 'Iceberg & compute',
    tabId: 'de-tab-lakehouse',
    panelId: 'de-panel-lakehouse',
  },
  { id: 'crucible', label: 'SQL & design', tabId: 'de-tab-crucible', panelId: 'de-panel-crucible' },
];

const DNS_PRESETS: readonly { id: string; label: string; config: BoundaryTraceConfig }[] = [
  {
    id: 'broken-override',
    label: 'Broken override=True',
    config: {
      runtimeLocation: 'container',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: true,
      advertisedListenerMode: 'broken-host-var',
    },
  },
  {
    id: 'metadata-poison',
    label: 'Metadata poison (C1)',
    config: {
      runtimeLocation: 'container',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'broken-host-var',
    },
  },
  {
    id: 'healthy-container',
    label: 'Healthy container',
    config: {
      runtimeLocation: 'container',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'split-internal-external',
    },
  },
  {
    id: 'healthy-host',
    label: 'Healthy host script',
    config: {
      runtimeLocation: 'host',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'split-internal-external',
    },
  },
];

const DNS_HOP_ZONES: Record<number, string> = {
  1: 'Client process',
  2: 'Docker DNS / TCP',
  3: 'Broker metadata',
  4: 'Data socket',
};

const AIRFLOW_TIMELINE_TICKS = [0, 3, 6, 9, 12, 15] as const;

const FLINK_DISPOSITION_LABEL: Record<string, string> = {
  on_time: 'On time',
  late_allowed: 'Late (allowed)',
  side_output: 'Side output',
  dropped: 'Dropped',
};

const FLINK_DISPOSITION_TONE: Record<string, string> = {
  on_time: 'tone-ok',
  late_allowed: 'tone-warn',
  side_output: 'tone-info',
  dropped: 'tone-err',
};

const ICEBERG_OP_TONE: Record<string, string> = {
  append: 'tone-info',
  overwrite: 'tone-err',
  'delete-fix': 'tone-ok',
};

const WHITEBOARD_TIMER_SECONDS = 15 * 60;

// ---------------------------------------------------------------------------
// Kafka offsets experiment (tab 1)
// ---------------------------------------------------------------------------

const KAFKA_POLICIES: readonly { id: KafkaPolicy; label: string; blurb: string }[] = [
  {
    id: 'rewind_batch',
    label: 'Rewind batch',
    blurb:
      'Any error seeks back to the last commit and retries. Heals transient errors, but a poison pill blocks the partition forever.',
  },
  {
    id: 'dlq_route',
    label: 'Route to DLQ',
    blurb:
      'A DataError is parked in a dead-letter topic and the cursor moves on. Transient errors still rewind and retry.',
  },
  {
    id: 'commit_blindly',
    label: 'Commit blindly',
    blurb:
      'Every offset is committed no matter what. Nothing ever stalls, but failed records disappear without a trace.',
  },
];

const KAFKA_OUTCOME_LABEL: Record<KafkaBatchOutcome, string> = {
  committed: 'committed',
  retry_cleared: 'retry succeeded, committed',
  rewound: 'failed, rewound for retry',
  dlq: 'parked in DLQ, committed',
  lost: 'committed without processing (lost)',
  stuck: 'poison pill, partition blocked',
};

type KafkaCellTone = 'done' | 'dlq' | 'lost' | 'poison' | 'transient' | 'pending';

const KAFKA_CELL_TEXT: Record<KafkaCellTone, string> = {
  done: 'OK',
  dlq: 'DLQ',
  lost: 'Lost',
  poison: 'Bad',
  transient: 'Flaky',
  pending: '\u00b7',
};

const KAFKA_CELL_DESCRIPTION: Record<KafkaCellTone, string> = {
  done: 'committed',
  dlq: 'in dead-letter queue',
  lost: 'lost (committed blindly)',
  poison: 'pending poison pill (DataError)',
  transient: 'pending, fails once (OperationalError)',
  pending: 'pending',
};

function kafkaCellTone(rec: KafkaMessageRecord): KafkaCellTone {
  if (rec.status === 'committed') return 'done';
  if (rec.status === 'dlq') return 'dlq';
  if (rec.status === 'lost') return 'lost';
  if (rec.kind === 'poison') return 'poison';
  if (rec.kind === 'transient') return 'transient';
  return 'pending';
}

type VerdictTone = 'neutral' | 'info' | 'ok' | 'warn' | 'err';

function kafkaVerdict(
  sim: KafkaSimState,
  lag: number,
): { tone: VerdictTone; title: string; body: string } {
  const stuck = sim.lastBatch.find((e) => e.outcome === 'stuck');
  const lost = sim.lostOffsets.length;
  const dlq = sim.dlqMessages.length;

  if (sim.stepCount === 0) {
    return {
      tone: 'neutral',
      title: 'Ready when you are',
      body: 'P1@2 contains invalid bytes. P0@3 fails once with a lock timeout. Poll to see how the policy handles each error.',
    };
  }
  if (lag === 0) {
    return lost > 0
      ? {
          tone: 'warn',
          title: 'Drained, but data was lost',
          body: `${lost} failed record(s) were committed without being processed. Those records cannot be replayed from the DLQ.`,
        }
      : {
          tone: 'ok',
          title: 'Drained cleanly',
          body:
            dlq > 0
              ? `Every offset is committed. Inspect the ${dlq} failed record in the DLQ before replaying it.`
              : 'Every offset is committed and no record was lost.',
        };
  }
  if (stuck && sim.poisonLoopDetected) {
    return {
      tone: 'err',
      title: 'Livelock: partition is stuck',
      body: `P${stuck.partition} keeps seeking back to offset ${stuck.offset}. Retrying a deterministic DataError never heals it. Switch to Route to DLQ and poll again.`,
    };
  }
  if (stuck) {
    return {
      tone: 'warn',
      title: 'Poison pill hit',
      body: `P${stuck.partition}@${stuck.offset} failed and the consumer rewound. Poll again: does retrying help?`,
    };
  }
  if (lost > 0) {
    return {
      tone: 'warn',
      title: 'Silent data loss',
      body: `${lost} failed record(s) were committed anyway. Lag still falls, so dashboards look healthy.`,
    };
  }
  const rewound = sim.lastBatch.find((e) => e.outcome === 'rewound');
  if (rewound) {
    return {
      tone: 'info',
      title: 'Transient error, will retry',
      body: `P${rewound.partition}@${rewound.offset} hit a lock timeout. The cursor stays put so the next poll retries it.`,
    };
  }
  return {
    tone: 'info',
    title: 'Consuming',
    body: `${sim.lastBatch.length} record(s) handled in this batch. ${lag} still waiting. Keep polling.`,
  };
}

function parseKafkaLogLine(line: string): { step: string; policy: string; text: string } {
  const match = /^\[Step (\d+) \/ (\w+)\] (.*)$/.exec(line);
  if (!match) return { step: 'Setup', policy: '', text: line };
  return { step: `Step ${match[1]}`, policy: match[2], text: match[3] };
}

function KafkaExperiment({
  sim,
  lag,
  policy,
  batchSize,
  onPolicyChange,
  onBatchSizeChange,
  onPoll,
  onReset,
  isComplete,
  onComplete,
}: {
  sim: KafkaSimState;
  lag: number;
  policy: KafkaPolicy;
  batchSize: number;
  onPolicyChange: (p: KafkaPolicy) => void;
  onBatchSizeChange: (n: number) => void;
  onPoll: () => void;
  onReset: () => void;
  isComplete: boolean;
  onComplete: () => void;
}) {
  const verdict = kafkaVerdict(sim, lag);
  const activePolicy = KAFKA_POLICIES.find((p) => p.id === policy) ?? KAFKA_POLICIES[0];
  const batchKeys = new Set(sim.lastBatch.map((e) => `${e.partition}:${e.offset}`));
  const batchOutcome = new Map<string, KafkaBatchOutcome>(
    sim.lastBatch.map((e) => [`${e.partition}:${e.offset}`, e.outcome]),
  );

  return (
    <div
      id="de-panel-kafka"
      role="tabpanel"
      aria-labelledby="de-tab-kafka"
      className="panel lx"
    >
      <div className="lx-head">
        <h2 className="lx-title">Kafka offsets &amp; poison pills</h2>
        <p className="lx-lede">
          Each poll is one <code>getmany(max_records={batchSize})</code>. Choose how the consumer
          reacts to errors, then watch where every partition&apos;s committed cursor lands.
        </p>
      </div>

      <section className="lx-controls" aria-label="Experiment controls">
        <div className="lx-control">
          <span className="lx-step-label" id="kx-policy-label">
            <span className="lx-step-num" aria-hidden="true">1</span> Error policy
          </span>
          <div className="lx-segmented" role="group" aria-labelledby="kx-policy-label">
            {KAFKA_POLICIES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={policy === p.id}
                className="lx-seg"
                onClick={() => onPolicyChange(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p className="lx-hint">
            <code>{activePolicy.id}</code> {activePolicy.blurb}
          </p>
        </div>

        <div className="lx-control">
          <label className="lx-step-label" htmlFor="kafka-batch-slider">
            <span className="lx-step-num" aria-hidden="true">2</span> Batch size
            <output className="lx-value" htmlFor="kafka-batch-slider">
              {batchSize} record{batchSize === 1 ? '' : 's'}
            </output>
          </label>
          <input
            id="kafka-batch-slider"
            className="lx-range"
            type="range"
            min={1}
            max={6}
            value={batchSize}
            onChange={(e) => onBatchSizeChange(Number(e.target.value))}
          />
        </div>

        <div className="lx-control">
          <span className="lx-step-label">
            <span className="lx-step-num" aria-hidden="true">3</span> Run it
          </span>
          <div className="lx-actions">
            <button type="button" className="lx-btn lx-btn-go" onClick={onPoll}>
              Poll batch {sim.stepCount + 1}
            </button>
            <button type="button" className="lx-btn lx-btn-quiet" onClick={onReset}>
              Reset
            </button>
          </div>
        </div>
      </section>

      <section className={`lx-verdict tone-${verdict.tone}`} aria-live="polite">
        <div className="lx-verdict-text">
          <p className="lx-verdict-title">{verdict.title}</p>
          <p className="lx-verdict-body">{verdict.body}</p>
        </div>
        <dl className="lx-stats">
          <div className="lx-stat">
            <dt>Lag</dt>
            <dd>{lag}</dd>
          </div>
          <div className="lx-stat">
            <dt>Committed</dt>
            <dd>{sim.processedCount}</dd>
          </div>
          <div className="lx-stat">
            <dt>Dead letters</dt>
            <dd>{sim.dlqMessages.length}</dd>
          </div>
          <div className={`lx-stat ${sim.lostOffsets.length > 0 ? 'is-bad' : ''}`}>
            <dt>Lost</dt>
            <dd>{sim.lostOffsets.length}</dd>
          </div>
        </dl>
      </section>

      <section className="lx-section" aria-labelledby="kx-timeline-title">
        <div className="lx-section-head">
          <h3 className="lx-section-title" id="kx-timeline-title">
            Partition timelines
          </h3>
          <ul className="kx-legend" aria-label="Legend">
            <li>
              <span className="kx-key kx-key-cursor" aria-hidden="true" /> committed cursor
            </li>
            <li>
              <span className="kx-key kx-key-batch" aria-hidden="true" /> this batch
            </li>
            <li>
              <span className="kx-key tone-done" aria-hidden="true" /> committed
            </li>
            <li>
              <span className="kx-key tone-dlq" aria-hidden="true" /> dead letter
            </li>
            <li>
              <span className="kx-key tone-lost" aria-hidden="true" /> lost
            </li>
          </ul>
        </div>

        <div className="kx-lanes">
          {sim.partitions.map((records, pIdx) => {
            const cursor = sim.committedOffsets[pIdx] ?? 0;
            const partitionLag = Math.max(0, records.length - cursor);
            return (
              <div key={pIdx} className="kx-lane">
                <div className="kx-lane-head">
                  <span className="kx-lane-name">P{pIdx}</span>
                  <span className="kx-lane-meta">
                    cursor @{cursor}
                    <span aria-hidden="true">{' \u00b7 '}</span>
                    <span className="lx-sr">, </span>
                    {partitionLag === 0 ? 'caught up' : `lag ${partitionLag}`}
                  </span>
                </div>
                <ol className="kx-track" aria-label={`Partition ${pIdx} offsets`}>
                  {records.map((rec, idx) => {
                    const tone = kafkaCellTone(rec);
                    const key = `${pIdx}:${rec.offset}`;
                    const inBatch = batchKeys.has(key);
                    const outcome = batchOutcome.get(key);
                    const isCursor = idx === cursor;
                    const isCursorEnd = cursor >= records.length && idx === records.length - 1;
                    const description = [
                      `Offset ${rec.offset}: ${KAFKA_CELL_DESCRIPTION[tone]}`,
                      outcome ? `this batch: ${KAFKA_OUTCOME_LABEL[outcome]}` : null,
                      isCursor ? 'next to read (committed cursor)' : null,
                    ]
                      .filter(Boolean)
                      .join('; ');
                    return (
                      <li
                        key={rec.offset}
                        className={[
                          'kx-cell',
                          `tone-${tone}`,
                          inBatch ? 'in-batch' : '',
                          outcome === 'stuck' || outcome === 'rewound' ? 'is-failed' : '',
                          isCursor ? 'is-cursor' : '',
                          isCursorEnd ? 'is-cursor-end' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        title={`${description}\n${rec.payloadPreview}`}
                      >
                        <span className="lx-sr">{description}</span>
                        <span className="kx-off" aria-hidden="true">
                          @{rec.offset}
                        </span>
                        <span className="kx-state" aria-hidden="true">
                          {KAFKA_CELL_TEXT[tone]}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      </section>

      <div className="lx-split">
        <section className="lx-section" aria-labelledby="kx-dlq-title">
          <h3 className="lx-section-title" id="kx-dlq-title">
            Dead letters &amp; losses
          </h3>
          {sim.dlqMessages.length === 0 && sim.lostOffsets.length === 0 ? (
            <p className="lx-empty">
              Nothing here yet. Under <em>Route to DLQ</em> the poison pill lands here instead of
              blocking P1.
            </p>
          ) : (
            <ul className="kx-letters">
              {sim.dlqMessages.map((d) => (
                <li key={`dlq-${d.partition}-${d.offset}`} className="kx-letter tone-dlq">
                  <span className="kx-letter-tag">DLQ</span>
                  <span className="kx-letter-body">
                    <strong>
                      P{d.partition}@{d.offset}
                    </strong>{' '}
                    <code>{d.key}</code> {d.errorType}: {d.reason}
                  </span>
                </li>
              ))}
              {sim.lostOffsets.map((l) => (
                <li key={`lost-${l.partition}-${l.offset}`} className="kx-letter tone-lost">
                  <span className="kx-letter-tag">Lost</span>
                  <span className="kx-letter-body">
                    <strong>
                      P{l.partition}@{l.offset}
                    </strong>{' '}
                    {l.errorType} committed blindly. No copy exists to replay.
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lx-section" aria-labelledby="kx-log-title">
          <h3 className="lx-section-title" id="kx-log-title">
            Execution log
          </h3>
          <ol
            className="kx-log"
            tabIndex={0}
            aria-label="Consumer execution log, newest first"
          >
            {sim.eventsLog.map((line, idx) => {
              const entry = parseKafkaLogLine(line);
              return (
                <li key={`${sim.eventsLog.length - idx}-${entry.step}`} className={idx === 0 ? 'is-latest' : ''}>
                  <span className="kx-log-step">{entry.step}</span>
                  {entry.policy && <code className="kx-log-policy">{entry.policy}</code>}
                  <span className="kx-log-text">{entry.text}</span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <div className="lx-complete">
        <p>
          Seen a livelock, a clean DLQ drain and a silent loss? You have the whole story.
        </p>
        <button
          type="button"
          className={`lx-btn ${isComplete ? 'lx-btn-done' : 'lx-btn-go'}`}
          onClick={onComplete}
        >
          {isComplete ? (
            <>
              <CheckIcon size={14} /> Kafka lab complete
            </>
          ) : (
            'Mark Kafka lab complete'
          )}
        </button>
      </div>
    </div>
  );
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
  embedded = false,
  sqlGrader = gradeSqlSubmission,
  onRecordSqlEvidence,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: DeTab;
  embedded?: boolean;
  sqlGrader?: SqlGraderFn;
  onRecordSqlEvidence?: (receipt: SqlExecutionReceipt) => void;
}) {
  const uid = useId();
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
  const [sqlReceiptById, setSqlReceiptById] = useState<Record<string, SqlExecutionReceipt>>({});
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

  const sqliteRunSeqByIdRef = useRef<Record<string, number>>({});
  const sqlDraftByIdRef = useRef<Record<string, string>>(sqlDraftById);
  const isMountedRef = useRef<boolean>(true);
  const copyToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    sqlDraftByIdRef.current = sqlDraftById;
  }, [sqlDraftById]);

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
  const rawActiveSqlReceipt = sqlReceiptById[activeSqlChallenge.id];
  const activeSqlReceipt =
    rawActiveSqlReceipt && rawActiveSqlReceipt.submittedSql === activeSqlDraft
      ? rawActiveSqlReceipt
      : undefined;
  const activeSqliteRun = activeSqlReceipt?.primaryRun;
  const activeDialectCheck = useMemo(
    () => detectUnsupportedSqliteDialect(activeSqlDraft),
    [activeSqlDraft],
  );
  const isSqliteRunning = sqliteRunningId === activeSqlChallenge.id;
  const hasAttemptedSql = Boolean(activeSqlResult || rawActiveSqlReceipt);
  const hasAnyVerifiedSqlPass = useMemo(
    () =>
      SQL_CRUCIBLE_CHALLENGES.some((ch) => {
        const receipt = sqlReceiptById[ch.id];
        const draft = sqlDraftById[ch.id] ?? ch.starterSql;
        return Boolean(
          receipt &&
            receipt.outcome === 'correct' &&
            receipt.passed &&
            receipt.submittedSql === draft,
        );
      }),
    [sqlReceiptById, sqlDraftById],
  );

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

  const handleSqlDraftChange = (challengeId: string, nextDraft: string) => {
    // Invalidate any in-flight or prior execution pass for this challenge on edit
    sqliteRunSeqByIdRef.current[challengeId] =
      (sqliteRunSeqByIdRef.current[challengeId] ?? 0) + 1;
    setSqliteRunningId((prev) => (prev === challengeId ? null : prev));
    setSqlDraftById((prev) => ({
      ...prev,
      [challengeId]: nextDraft,
    }));
    setSqlReceiptById((prev) => {
      if (!prev[challengeId]) {
        return prev;
      }
      const next = { ...prev };
      delete next[challengeId];
      return next;
    });
  };

  const handleRunSqlInSqlite = async () => {
    const challenge = activeSqlChallenge;
    const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
    const structural = evaluateSqlAttempt(challenge.id, draft);
    setSqlResultById((prev) => ({ ...prev, [challenge.id]: structural }));

    const runSeq = (sqliteRunSeqByIdRef.current[challenge.id] ?? 0) + 1;
    sqliteRunSeqByIdRef.current[challenge.id] = runSeq;
    setSqliteRunningId(challenge.id);
    try {
      const receipt = await sqlGrader({
        attemptId: `lab:${challenge.id}:${runSeq}`,
        challengeId: challenge.id,
        sql: draft,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      });
      const latestDraft = sqlDraftByIdRef.current[challenge.id] ?? challenge.starterSql;
      if (
        !isMountedRef.current ||
        sqliteRunSeqByIdRef.current[challenge.id] !== runSeq ||
        latestDraft !== draft
      ) {
        return;
      }
      setSqlReceiptById((prev) => ({ ...prev, [challenge.id]: receipt }));
      if (receipt.outcome === 'correct' && receipt.passed) {
        onCompleteActivity('de-sql-crucible');
        onRecordSqlEvidence?.(receipt);
      }
    } finally {
      if (isMountedRef.current && sqliteRunSeqByIdRef.current[challenge.id] === runSeq) {
        setSqliteRunningId((prev) => (prev === challenge.id ? null : prev));
      }
    }
  };

  const handleEvaluateSql = () => {
    const challenge = activeSqlChallenge;
    const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
    const result = evaluateSqlAttempt(challenge.id, draft);
    setSqlResultById((prev) => ({ ...prev, [challenge.id]: result }));
    // Structural check is coaching only; execution receipt for this exact draft is required to complete.
    const existingReceipt = sqlReceiptById[challenge.id];
    if (
      existingReceipt &&
      existingReceipt.outcome === 'correct' &&
      existingReceipt.passed &&
      existingReceipt.submittedSql === draft
    ) {
      onCompleteActivity('de-sql-crucible');
    }
  };

  const handleResetSqlStarter = () => {
    const challengeId = activeSqlChallenge.id;
    sqliteRunSeqByIdRef.current[challengeId] =
      (sqliteRunSeqByIdRef.current[challengeId] ?? 0) + 1;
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
    setSqlReceiptById((prev) => {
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

  const visibleDeTabs = embedded ? DE_TAB_META.filter((item) => item.id === tab) : DE_TAB_META;

  const isTabCompleted = (tabId: DeTab): boolean => {
    if (tabId === 'kafka') return isDone('de-kafka-dlq');
    if (tabId === 'dns') return isDone('de-boundary-dns');
    if (tabId === 'airflow-flink') return isDone('de-airflow-flink');
    if (tabId === 'lakehouse') return isDone('de-lakehouse-crossover');
    return isDone('de-sql-crucible') || isDone('de-design-pushback');
  };

  const passedDnsHops = boundaryTrace.hops.filter((h) => h.status === 'ok').length;
  const activeDnsPreset = DNS_PRESETS.find(
    (p) =>
      p.config.runtimeLocation === boundaryConfig.runtimeLocation &&
      p.config.dotenvHostVar === boundaryConfig.dotenvHostVar &&
      p.config.composeEnvOverride === boundaryConfig.composeEnvOverride &&
      p.config.dotenvOverrideFlag === boundaryConfig.dotenvOverrideFlag &&
      p.config.advertisedListenerMode === boundaryConfig.advertisedListenerMode,
  );

  const selectedSnapshotIdx = ICEBERG_SNAPSHOTS.findIndex(
    (s) => s.snapshotId === selectedSnapshot.snapshotId,
  );
  const prevSnapshot = selectedSnapshotIdx > 0 ? ICEBERG_SNAPSHOTS[selectedSnapshotIdx - 1] : null;
  const rowDelta = prevSnapshot ? selectedSnapshot.rowCount - prevSnapshot.rowCount : 0;
  const revenueDelta = prevSnapshot ? selectedSnapshot.revenueMyr - prevSnapshot.revenueMyr : 0;
  const revenueDeltaPct =
    prevSnapshot && prevSnapshot.revenueMyr > 0
      ? Math.round((revenueDelta / prevSnapshot.revenueMyr) * 100)
      : 0;

  const flinkMaxAxisSec = Math.max(
    80,
    ...flinkResult.events.map((ev) =>
      Math.max(ev.arrivalTimeSec, ev.windowEndSec + allowedLatenessSec),
    ),
  );
  const maxWindowTotal = Math.max(
    1,
    ...flinkResult.windowTotals.map((wt) => wt.totalAmount),
  );

  const solvedSqlCount = SQL_CRUCIBLE_CHALLENGES.filter((challenge) => {
    const receipt = sqlReceiptById[challenge.id];
    const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
    return Boolean(
      receipt &&
        receipt.outcome === 'correct' &&
        receipt.passed &&
        receipt.submittedSql === draft,
    );
  }).length;

  const solvedDesignCount = DESIGN_PUSHBACK_SCENARIOS.filter(
    (scenario) => designResultById[scenario.id]?.passed,
  ).length;

  const crossoverFactors = [
    {
      label: `Dataset ${dataSizeGb >= 80 ? '>= 80 GB' : '< 80 GB'}`,
      delta: dataSizeGb >= 80 ? '+45' : '+0',
      active: dataSizeGb >= 80,
      tone: 'tone-warn',
    },
    {
      label: `Shuffle joins ${joinsCount >= 4 ? '>= 4' : '< 4'}`,
      delta: joinsCount >= 4 ? '+20' : '+0',
      active: joinsCount >= 4,
      tone: 'tone-warn',
    },
    {
      label: `Users ${concurrentUsers >= 15 ? '>= 15' : '< 15'}`,
      delta: concurrentUsers >= 15 ? '+25' : '+0',
      active: concurrentUsers >= 15,
      tone: 'tone-warn',
    },
    {
      label: `Interactive SLA <= 5s`,
      delta: latencyTargetSec <= 5 && dataSizeGb < 50 && concurrentUsers < 10 ? '-20' : '0',
      active: latencyTargetSec <= 5 && dataSizeGb < 50 && concurrentUsers < 10,
      tone: 'tone-ok',
    },
  ];

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Data Engineering Labs">
        {visibleDeTabs.map((item) => (
          <button
            key={item.id}
            id={item.tabId}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            aria-controls={item.panelId}
            className={`tab-btn ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
            {...getDeTabProps(item.id)}
          >
            <span>{item.label}</span>
            {isTabCompleted(item.id) && <CheckIcon size={12} />}
          </button>
        ))}
      </div>

      {tab === 'kafka' && (
        <KafkaExperiment
          sim={kafkaSim}
          lag={totalLag}
          policy={kafkaPolicy}
          batchSize={batchSize}
          onPolicyChange={setKafkaPolicy}
          onBatchSizeChange={setBatchSize}
          onPoll={() => setKafkaSim((prev) => stepKafkaConsumer(prev, kafkaPolicy, batchSize))}
          onReset={() => setKafkaSim(createKafkaSimulation(3, 6))}
          isComplete={isDone('de-kafka-dlq')}
          onComplete={() => onCompleteActivity('de-kafka-dlq')}
        />
      )}

      {tab === 'dns' && (
        <div id="de-panel-dns" role="tabpanel" aria-labelledby="de-tab-dns" className="panel lx">
          <div className="lx-head">
            <h2 className="lx-title">Where does the Docker DNS connection break?</h2>
            <p className="lx-lede">
              Trace how <code>load_dotenv(override=...)</code> precedence, Docker embedded DNS, and
              split <code>KAFKA_ADVERTISED_LISTENERS</code> resolve across the container boundary.
            </p>
          </div>

          <div className="lx-presets" role="group" aria-label="Boundary trace scenarios">
            {DNS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={activeDnsPreset?.id === preset.id}
                className="lx-chip"
                onClick={() => setBoundaryConfig({ ...preset.config })}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <section className="lx-controls" aria-label="Boundary trace controls">
            <div className="lx-control">
              <span className="lx-step-label" id={`${uid}-dns-loc`}>
                <span className="lx-step-num" aria-hidden="true">1</span> Client runtime &amp; dotenv
              </span>
              <div className="lx-segmented" role="group" aria-labelledby={`${uid}-dns-loc`}>
                {(['container', 'host'] as const).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    aria-pressed={boundaryConfig.runtimeLocation === loc}
                    className="lx-seg"
                    onClick={() =>
                      setBoundaryConfig((prev) => ({ ...prev, runtimeLocation: loc }))
                    }
                  >
                    {loc === 'container' ? 'Container' : 'Host'}
                    <span className="lx-seg-sub">
                      {loc === 'container' ? 'Docker net' : 'Laptop OS'}
                    </span>
                  </button>
                ))}
              </div>
              <div className="lx-segmented" role="group" aria-label="Python load_dotenv override flag">
                <button
                  type="button"
                  aria-pressed={!boundaryConfig.dotenvOverrideFlag}
                  className="lx-seg"
                  onClick={() =>
                    setBoundaryConfig((prev) => ({ ...prev, dotenvOverrideFlag: false }))
                  }
                >
                  override=False
                </button>
                <button
                  type="button"
                  aria-pressed={boundaryConfig.dotenvOverrideFlag}
                  className="lx-seg"
                  onClick={() =>
                    setBoundaryConfig((prev) => ({ ...prev, dotenvOverrideFlag: true }))
                  }
                >
                  override=True
                </button>
              </div>
            </div>

            <div className="lx-control">
              <span className="lx-step-label" id={`${uid}-dns-adv`}>
                <span className="lx-step-num" aria-hidden="true">2</span> Broker advertised listeners
              </span>
              <div className="lx-segmented" role="group" aria-labelledby={`${uid}-dns-adv`}>
                <button
                  type="button"
                  aria-pressed={boundaryConfig.advertisedListenerMode === 'broken-host-var'}
                  className="lx-seg"
                  onClick={() =>
                    setBoundaryConfig((prev) => ({
                      ...prev,
                      advertisedListenerMode: 'broken-host-var',
                    }))
                  }
                >
                  Single host var
                  <span className="lx-seg-sub">broken-host-var</span>
                </button>
                <button
                  type="button"
                  aria-pressed={boundaryConfig.advertisedListenerMode === 'split-internal-external'}
                  className="lx-seg"
                  onClick={() =>
                    setBoundaryConfig((prev) => ({
                      ...prev,
                      advertisedListenerMode: 'split-internal-external',
                    }))
                  }
                >
                  Split listeners
                  <span className="lx-seg-sub">INTERNAL / EXTERNAL</span>
                </button>
              </div>
              <p className="lx-hint">
                Brokers return an advertised address in metadata. Clients reconnect to that exact
                endpoint on Hop 4.
              </p>
            </div>

            <div className="lx-control">
              <span className="lx-step-label">
                <span className="lx-step-num" aria-hidden="true">3</span> Configured endpoints
              </span>
              <div className="dx-inputs">
                <div className="dx-input-row">
                  <label className="dx-input-label" htmlFor={`${uid}-dotenv-host`}>
                    <code>.env</code> KAFKA_BOOTSTRAP
                  </label>
                  <input
                    id={`${uid}-dotenv-host`}
                    className="input mono"
                    value={boundaryConfig.dotenvHostVar}
                    onChange={(e) =>
                      setBoundaryConfig((prev) => ({ ...prev, dotenvHostVar: e.target.value }))
                    }
                  />
                </div>
                <div className="dx-input-row">
                  <label className="dx-input-label" htmlFor={`${uid}-compose-env`}>
                    <code>compose.yml</code> environment
                  </label>
                  <input
                    id={`${uid}-compose-env`}
                    className="input mono"
                    value={boundaryConfig.composeEnvOverride}
                    onChange={(e) =>
                      setBoundaryConfig((prev) => ({
                        ...prev,
                        composeEnvOverride: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </section>

          <section
            className={`lx-verdict ${boundaryTrace.connected ? 'tone-ok' : 'tone-err'}`}
            aria-live="polite"
          >
            <div className="lx-verdict-text">
              <p className="lx-verdict-title">
                {boundaryTrace.connected ? 'Connected end-to-end' : boundaryTrace.failureCode}
              </p>
              <p className="lx-verdict-body">{boundaryTrace.summary}</p>
            </div>
            <dl className="lx-stats">
              <div className="lx-stat">
                <dt>Hops passed</dt>
                <dd>{passedDnsHops}/4</dd>
              </div>
              <div className="lx-stat">
                <dt>Bootstrap</dt>
                <dd className="dx-stat-mono">{boundaryTrace.effectiveBootstrap}</dd>
              </div>
              <div className="lx-stat">
                <dt>Advertised</dt>
                <dd className="dx-stat-mono">{boundaryTrace.advertisedTarget}</dd>
              </div>
            </dl>
          </section>

          <section className="vx-stage dx-stage" aria-labelledby={`${uid}-dns-pipe-title`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-dns-pipe-title`}>
                4-hop packet &amp; env boundary trace
              </h3>
              <div className="dx-precedence" aria-label="Environment variable resolution">
                <span
                  className={`dx-prec-chip ${
                    boundaryConfig.runtimeLocation === 'host' || boundaryConfig.dotenvOverrideFlag
                      ? 'is-winner'
                      : 'is-overridden'
                  }`}
                >
                  .env: <code>{boundaryConfig.dotenvHostVar || 'localhost:19092'}</code>
                </span>
                <span className="dx-prec-vs" aria-hidden="true">
                  vs
                </span>
                <span
                  className={`dx-prec-chip ${
                    boundaryConfig.runtimeLocation === 'container' &&
                    !boundaryConfig.dotenvOverrideFlag
                      ? 'is-winner'
                      : 'is-overridden'
                  }`}
                >
                  compose: <code>{boundaryConfig.composeEnvOverride || 'redpanda:9092'}</code>
                </span>
              </div>
            </div>

            <ol className="dx-pipeline" aria-label="4-hop network boundary path">
              {boundaryTrace.hops.map((hop, idx) => {
                const tone =
                  hop.status === 'ok'
                    ? 'tone-ok'
                    : hop.status === 'fail'
                      ? 'tone-err'
                      : 'tone-warn';
                return (
                  <li key={hop.hop} className={`dx-hop ${tone}`}>
                    <div className="dx-hop-head">
                      <span className="dx-hop-num" aria-hidden="true">
                        {hop.hop}
                      </span>
                      <div className="dx-hop-titles">
                        <span className="dx-hop-zone">{DNS_HOP_ZONES[hop.hop]}</span>
                        <strong className="dx-hop-name">{hop.name}</strong>
                      </div>
                      <span className="dx-hop-badge">{hop.status.toUpperCase()}</span>
                    </div>
                    <code className="dx-hop-observed">{hop.observedValue}</code>
                    <p className="dx-hop-detail">{hop.detail}</p>
                    {idx < boundaryTrace.hops.length - 1 && (
                      <span className="dx-hop-link" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="lx-section" aria-labelledby={`${uid}-dns-fix-title`}>
            <h3 className="lx-section-title" id={`${uid}-dns-fix-title`}>
              Recommended fix snippet
            </h3>
            <pre className="code-block dx-code">{boundaryTrace.fixSnippet}</pre>
          </section>

          <div className="lx-complete">
            <p>
              Reproduced <code>override=True</code> clobbering, metadata poison, and a clean split
              listener? You can debug any Compose Kafka boundary.
            </p>
            <button
              type="button"
              className={`lx-btn ${isDone('de-boundary-dns') ? 'lx-btn-done' : 'lx-btn-go'}`}
              onClick={() => onCompleteActivity('de-boundary-dns')}
            >
              {isDone('de-boundary-dns') ? (
                <>
                  <CheckIcon size={14} /> Completed: Boundary Trace
                </>
              ) : (
                'Mark DNS Lab Complete'
              )}
            </button>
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
          <div className="panel lx">
            <div className="lx-head">
              <h2 className="lx-title">Airflow SqlSensor slot pool vs reschedule</h2>
              <p className="lx-lede">
                Watch how <code>mode=&quot;poke&quot;</code> pins Celery/Local worker slots for the
                entire 12-minute wait while <code>mode=&quot;reschedule&quot;</code> frees slots
                between 3-minute poll ticks.
              </p>
            </div>

            <section className="lx-controls" aria-label="Airflow sensor controls">
              <div className="lx-control">
                <span className="lx-step-label" id={`${uid}-af-mode`}>
                  <span className="lx-step-num" aria-hidden="true">1</span> Sensor mode
                </span>
                <div className="lx-segmented" role="group" aria-labelledby={`${uid}-af-mode`}>
                  <button
                    type="button"
                    aria-pressed={sensorMode === 'poke'}
                    className="lx-seg"
                    onClick={() => setSensorMode('poke')}
                  >
                    poke
                    <span className="lx-seg-sub">holds slot</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={sensorMode === 'reschedule'}
                    className="lx-seg"
                    onClick={() => setSensorMode('reschedule')}
                  >
                    reschedule
                    <span className="lx-seg-sub">frees slot</span>
                  </button>
                </div>
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-worker-slots`}>
                  <span className="lx-step-num" aria-hidden="true">2</span> Worker pool slots
                  <output className="lx-value" htmlFor={`${uid}-worker-slots`}>
                    {workerSlots} slots
                  </output>
                </label>
                <input
                  id={`${uid}-worker-slots`}
                  className="lx-range"
                  type="range"
                  min={2}
                  max={8}
                  value={workerSlots}
                  onChange={(e) => setWorkerSlots(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-sensor-count`}>
                  <span className="lx-step-num" aria-hidden="true">3</span> Active SqlSensors
                  <output className="lx-value" htmlFor={`${uid}-sensor-count`}>
                    {sensorCount} sensor{sensorCount === 1 ? '' : 's'}
                  </output>
                </label>
                <input
                  id={`${uid}-sensor-count`}
                  className="lx-range"
                  type="range"
                  min={1}
                  max={8}
                  value={sensorCount}
                  onChange={(e) => setSensorCount(Number(e.target.value))}
                />
              </div>
            </section>

            <section
              className={`lx-verdict ${
                airflowResult.deadlocked
                  ? 'tone-err'
                  : sensorMode === 'poke' && airflowResult.freeSlotsDuringWait <= 1
                    ? 'tone-warn'
                    : 'tone-ok'
              }`}
              aria-live="polite"
            >
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">
                  {airflowResult.deadlocked
                    ? 'Worker pool deadlocked'
                    : sensorMode === 'poke'
                      ? 'Slots pinned continuously'
                      : 'Slots released between pokes'}
                </p>
                <p className="lx-verdict-body">{airflowResult.verdict}</p>
              </div>
              <dl className="lx-stats">
                <div className={`lx-stat ${airflowResult.deadlocked ? 'is-bad' : ''}`}>
                  <dt>Peak occupied</dt>
                  <dd>
                    {airflowResult.peakOccupiedSlots}/{workerSlots}
                  </dd>
                </div>
                <div className="lx-stat">
                  <dt>Free while waiting</dt>
                  <dd>{airflowResult.freeSlotsDuringWait}</dd>
                </div>
                <div className={`lx-stat ${airflowResult.downstreamStartMinute === null ? 'is-bad' : ''}`}>
                  <dt>Downstream start</dt>
                  <dd>
                    {airflowResult.downstreamStartMinute === null
                      ? 'Blocked'
                      : `t=${airflowResult.downstreamStartMinute}m`}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="vx-stage af-stage" aria-labelledby={`${uid}-af-timeline-title`}>
              <div className="lx-section-head">
                <h3 className="lx-section-title" id={`${uid}-af-timeline-title`}>
                  Worker slot schedule (upstream ready at 12m)
                </h3>
                <ul className="kx-legend" aria-label="Slot legend">
                  <li>
                    <span className="kx-key tone-err" aria-hidden="true" /> pinned (poke)
                  </li>
                  <li>
                    <span className="kx-key tone-info" aria-hidden="true" /> brief poll tick
                  </li>
                  <li>
                    <span className="kx-key tone-ok" aria-hidden="true" /> free for downstream
                  </li>
                </ul>
              </div>

              <div className="af-grid" role="table" aria-label="Worker pool occupancy over time">
                <div className="af-row af-row-head" role="row">
                  <span className="af-slot-label" role="columnheader">
                    Worker
                  </span>
                  {AIRFLOW_TIMELINE_TICKS.map((minute) => (
                    <span key={minute} className="af-tick-head" role="columnheader">
                      {minute}m
                    </span>
                  ))}
                </div>
                {Array.from({ length: workerSlots }, (_, slotIdx) => {
                  const hasSensor = slotIdx < sensorCount;
                  return (
                    <div key={slotIdx} className="af-row" role="row">
                      <span className="af-slot-label" role="rowheader">
                        Slot #{slotIdx + 1}
                      </span>
                      {AIRFLOW_TIMELINE_TICKS.map((minute) => {
                        let cellTone = 'tone-ok';
                        let cellLabel = 'Free';
                        if (hasSensor && sensorMode === 'poke') {
                          if (airflowResult.deadlocked) {
                            cellTone = 'tone-err';
                            cellLabel = minute >= 12 ? 'Starved' : 'Pinned';
                          } else if (minute < 12) {
                            cellTone = 'tone-warn';
                            cellLabel = 'Pinned';
                          } else {
                            cellTone = 'tone-ok';
                            cellLabel = 'Task';
                          }
                        } else if (hasSensor && sensorMode === 'reschedule') {
                          if (minute < 12) {
                            cellTone = 'tone-info';
                            cellLabel = 'Poll';
                          } else {
                            cellTone = 'tone-ok';
                            cellLabel = 'Task';
                          }
                        } else {
                          cellTone = 'tone-ok';
                          cellLabel = minute >= 12 ? 'Task' : 'Free';
                        }
                        return (
                          <span key={minute} className={`af-cell ${cellTone}`} role="cell">
                            {cellLabel}
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              {sensorCount > workerSlots && (
                <p className="lx-hint">
                  {sensorCount - workerSlots} additional sensor(s) are queued waiting for a slot
                  ({sensorCount} active sensors vs {workerSlots} pool slots).
                </p>
              )}
            </section>
          </div>

          <div className="panel lx">
            <div className="lx-head">
              <h2 className="lx-title">Flink event-time watermark &amp; allowed lateness</h2>
              <p className="lx-lede">
                Watermarks advance as <code>max(event_time) - {watermarkLagSec}s</code>. Tune window
                size, watermark lag, and allowed lateness to watch late arrivals refire, route to
                side output, or drop.
              </p>
            </div>

            <section className="lx-controls lx-controls-2" aria-label="Flink watermark controls">
              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-flink-window`}>
                  <span className="lx-step-num" aria-hidden="true">1</span> Tumbling window
                  <output className="lx-value" htmlFor={`${uid}-flink-window`}>
                    {windowSizeSec}s
                  </output>
                </label>
                <input
                  id={`${uid}-flink-window`}
                  className="lx-range"
                  type="range"
                  min={15}
                  max={60}
                  step={5}
                  value={windowSizeSec}
                  onChange={(e) => setWindowSizeSec(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-flink-lag`}>
                  <span className="lx-step-num" aria-hidden="true">2</span> Bounded watermark lag
                  <output className="lx-value" htmlFor={`${uid}-flink-lag`}>
                    {watermarkLagSec}s
                  </output>
                </label>
                <input
                  id={`${uid}-flink-lag`}
                  className="lx-range"
                  type="range"
                  min={0}
                  max={30}
                  step={5}
                  value={watermarkLagSec}
                  onChange={(e) => setWatermarkLagSec(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-flink-lateness`}>
                  <span className="lx-step-num" aria-hidden="true">3</span> Allowed lateness
                  <output className="lx-value" htmlFor={`${uid}-flink-lateness`}>
                    {allowedLatenessSec}s
                  </output>
                </label>
                <input
                  id={`${uid}-flink-lateness`}
                  className="lx-range"
                  type="range"
                  min={0}
                  max={30}
                  step={5}
                  value={allowedLatenessSec}
                  onChange={(e) => setAllowedLatenessSec(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <span className="lx-step-label" id={`${uid}-flink-side`}>
                  <span className="lx-step-num" aria-hidden="true">4</span> Late-data output tag
                </span>
                <div className="lx-segmented" role="group" aria-labelledby={`${uid}-flink-side`}>
                  <button
                    type="button"
                    aria-pressed={useSideOutput}
                    className="lx-seg"
                    onClick={() => setUseSideOutput(true)}
                  >
                    Side output ON
                  </button>
                  <button
                    type="button"
                    aria-pressed={!useSideOutput}
                    className="lx-seg"
                    onClick={() => setUseSideOutput(false)}
                  >
                    Drop (OFF)
                  </button>
                </div>
              </div>
            </section>

            <section
              className={`lx-verdict ${
                flinkResult.counts.dropped > 0
                  ? 'tone-err'
                  : flinkResult.counts.side_output > 0 || flinkResult.counts.late_allowed > 0
                    ? 'tone-warn'
                    : 'tone-ok'
              }`}
              aria-live="polite"
            >
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">
                  {flinkResult.counts.dropped > 0
                    ? `${flinkResult.counts.dropped} late event(s) silently dropped`
                    : flinkResult.counts.side_output > 0
                      ? `${flinkResult.counts.side_output} very late event(s) preserved in side output`
                      : flinkResult.counts.late_allowed > 0
                        ? `${flinkResult.counts.late_allowed} late event(s) rescued by allowed lateness`
                        : 'Every event arrived before its window watermark'}
                </p>
                <p className="lx-verdict-body">
                  An event is on time while watermark &lt; window end, triggers a late update up to{' '}
                  <code>window_end + {allowedLatenessSec}s</code>, and otherwise{' '}
                  {useSideOutput ? 'routes to the late side output' : 'drops silently'}.
                </p>
              </div>
              <dl className="lx-stats">
                <div className="lx-stat">
                  <dt>On-time</dt>
                  <dd>{flinkResult.counts.on_time}</dd>
                </div>
                <div className="lx-stat">
                  <dt>Late allowed</dt>
                  <dd>{flinkResult.counts.late_allowed}</dd>
                </div>
                <div className="lx-stat">
                  <dt>Side output</dt>
                  <dd>{flinkResult.counts.side_output}</dd>
                </div>
                <div className={`lx-stat ${flinkResult.counts.dropped > 0 ? 'is-bad' : ''}`}>
                  <dt>Dropped</dt>
                  <dd>{flinkResult.counts.dropped}</dd>
                </div>
              </dl>
            </section>

            <section className="vx-stage fl-stage" aria-labelledby={`${uid}-fl-lanes-title`}>
              <div className="lx-section-head">
                <h3 className="lx-section-title" id={`${uid}-fl-lanes-title`}>
                  Event-time vs watermark arrival lanes (0s to {flinkMaxAxisSec}s)
                </h3>
                <ul className="kx-legend" aria-label="Watermark legend">
                  <li>
                    <span className="kx-key tone-info" aria-hidden="true" /> window
                  </li>
                  <li>
                    <span className="kx-key tone-warn" aria-hidden="true" /> grace period
                  </li>
                  <li>
                    <span className="kx-key kx-key-cursor" aria-hidden="true" /> watermark at
                    arrival
                  </li>
                </ul>
              </div>

              <ul className="fl-lanes" aria-label="Evaluated stream events">
                {flinkResult.events.map((ev) => {
                  const winStart = Math.max(0, ev.windowEndSec - windowSizeSec);
                  const pct = (sec: number) => Math.min(100, (sec / flinkMaxAxisSec) * 100);
                  const tone = FLINK_DISPOSITION_TONE[ev.disposition] ?? 'tone-info';
                  return (
                    <li key={ev.id} className={`fl-lane ${tone}`}>
                      <div className="fl-lane-meta">
                        <strong>{ev.id}</strong>
                        <span className="fl-lane-sub">
                          {ev.key} {'\u00b7'} MYR {ev.amount}
                        </span>
                        <span className="fl-disp-pill">{FLINK_DISPOSITION_LABEL[ev.disposition]}</span>
                      </div>
                      <div
                        className="fl-track"
                        role="img"
                        aria-label={`${ev.id}: event time ${ev.eventTimeSec}s in window ${ev.windowLabel}, arrived at ${ev.arrivalTimeSec}s when watermark was ${ev.watermarkAtArrival}s, ${FLINK_DISPOSITION_LABEL[ev.disposition]}`}
                      >
                        <span
                          className="fl-window-band"
                          style={{
                            left: `${pct(winStart)}%`,
                            width: `${Math.max(2, pct(ev.windowEndSec) - pct(winStart))}%`,
                          }}
                        />
                        {allowedLatenessSec > 0 && (
                          <span
                            className="fl-grace-band"
                            style={{
                              left: `${pct(ev.windowEndSec)}%`,
                              width: `${Math.max(
                                1,
                                pct(ev.windowEndSec + allowedLatenessSec) - pct(ev.windowEndSec),
                              )}%`,
                            }}
                          />
                        )}
                        <span
                          className="fl-wm-line"
                          style={{ left: `${pct(ev.watermarkAtArrival)}%` }}
                          title={`Watermark at arrival: ${ev.watermarkAtArrival}s`}
                        />
                        <span
                          className="fl-event-dot"
                          style={{ left: `${pct(ev.eventTimeSec)}%` }}
                          title={`Event time: ${ev.eventTimeSec}s`}
                        />
                      </div>
                      <div className="fl-lane-nums">
                        <span>evt {ev.eventTimeSec}s</span>
                        <span>arr {ev.arrivalTimeSec}s</span>
                        <span>wm {ev.watermarkAtArrival}s</span>
                        <span>{ev.windowLabel}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {flinkResult.windowTotals.length > 0 && (
                <div className="fl-totals">
                  <p className="fl-totals-title">Accumulated window totals (on-time + allowed late)</p>
                  <ul className="fl-totals-list">
                    {flinkResult.windowTotals.map((wt) => (
                      <li key={wt.windowLabel} className="fl-total-row">
                        <span className="mono">{wt.windowLabel}</span>
                        <span className="fl-total-bar" aria-hidden="true">
                          <span style={{ width: `${(wt.totalAmount / maxWindowTotal) * 100}%` }} />
                        </span>
                        <span className="fl-total-val mono">
                          MYR {wt.totalAmount} ({wt.eventCount})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <details className="ax-disclosure">
              <summary>
                <span className="ax-disclosure-title">Inspect exact event-time table</span>
                <span className="ax-disclosure-meta">{flinkResult.events.length} events</span>
              </summary>
              <div className="ax-disclosure-body">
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
            </details>

            <div className="lx-complete">
              <p>
                Cleared the Airflow slot deadlock with <code>reschedule</code> and rescued late
                Flink events without silent drops?
              </p>
              <button
                type="button"
                className={`lx-btn ${isDone('de-airflow-flink') ? 'lx-btn-done' : 'lx-btn-go'}`}
                onClick={() => onCompleteActivity('de-airflow-flink')}
              >
                {isDone('de-airflow-flink') ? (
                  <>
                    <CheckIcon size={14} /> Completed: Airflow &amp; Flink
                  </>
                ) : (
                  'Mark Streaming Lab Complete'
                )}
              </button>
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
          <div className="panel lx">
            <div className="lx-head">
              <h2 className="lx-title">Apache Iceberg snapshot time-travel</h2>
              <p className="lx-lede">
                Every commit writes a new immutable metadata pointer. Select any snapshot on the
                lineage rail to inspect <code>VERSION AS OF</code> totals and spot the double-counted
                overwrite.
              </p>
            </div>

            <section className="vx-stage ic-stage" aria-labelledby={`${uid}-ic-rail-title`}>
              <div className="lx-section-head">
                <h3 className="lx-section-title" id={`${uid}-ic-rail-title`}>
                  Immutable snapshot lineage
                </h3>
                <code className="ic-query-pill">
                  VERSION AS OF &apos;{selectedSnapshot.snapshotId}&apos;
                </code>
              </div>

              <div className="ic-rail" role="group" aria-label="Iceberg Snapshot Selector">
                {ICEBERG_SNAPSHOTS.map((snap, idx) => {
                  const tone = ICEBERG_OP_TONE[snap.operation] ?? 'tone-info';
                  const isSelected = snapshotId === snap.snapshotId;
                  const isHead = idx === ICEBERG_SNAPSHOTS.length - 1;
                  return (
                    <button
                      key={snap.snapshotId}
                      type="button"
                      aria-pressed={isSelected}
                      className={`ic-node ${tone}`}
                      onClick={() => setSnapshotId(snap.snapshotId)}
                    >
                      <span className="ic-node-top">
                        <strong className="mono">{snap.snapshotId}</strong>
                        <span className="ic-op-tag">{snap.operation}</span>
                      </span>
                      <span className="ic-node-meta">{snap.timestampLabel}</span>
                      <span className="ic-node-val mono">
                        MYR {snap.revenueMyr.toLocaleString()}
                      </span>
                      {isHead && <span className="ic-head-pill">HEAD</span>}
                    </button>
                  );
                })}
              </div>

              <section
                className={`lx-verdict ${
                  selectedSnapshot.operation === 'overwrite' ? 'tone-err' : 'tone-ok'
                }`}
                aria-live="polite"
              >
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">
                    {selectedSnapshot.snapshotId} {'\u00b7'} {selectedSnapshot.operation}
                  </p>
                  <p className="lx-verdict-body">{selectedSnapshot.note}</p>
                </div>
                <dl className="lx-stats">
                  <div className="lx-stat">
                    <dt>Rows</dt>
                    <dd>{selectedSnapshot.rowCount.toLocaleString()}</dd>
                    {prevSnapshot && (
                      <dd className="ic-delta">
                        {rowDelta >= 0 ? `+${rowDelta.toLocaleString()}` : rowDelta.toLocaleString()}{' '}
                        vs {prevSnapshot.snapshotId}
                      </dd>
                    )}
                  </div>
                  <div
                    className={`lx-stat ${
                      selectedSnapshot.operation === 'overwrite' ? 'is-bad' : ''
                    }`}
                  >
                    <dt>Settlement volume</dt>
                    <dd>MYR {selectedSnapshot.revenueMyr.toLocaleString()}</dd>
                    {prevSnapshot && (
                      <dd className="ic-delta">
                        {revenueDeltaPct >= 0 ? `+${revenueDeltaPct}%` : `${revenueDeltaPct}%`} vs{' '}
                        {prevSnapshot.snapshotId}
                      </dd>
                    )}
                  </div>
                </dl>
              </section>
            </section>
          </div>

          <div className="panel lx">
            <div className="lx-head">
              <h2 className="lx-title">DuckDB / Polars vs Apache Spark crossover</h2>
              <p className="lx-lede">
                Decide when vectorized single-node execution beats distributed JVM cluster startup
                and shuffle coordination overhead.
              </p>
            </div>

            <section className="lx-controls lx-controls-2" aria-label="Compute crossover parameters">
              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-data-size`}>
                  <span className="lx-step-num" aria-hidden="true">1</span> Input Parquet size
                  <output className="lx-value" htmlFor={`${uid}-data-size`}>
                    {dataSizeGb} GB
                  </output>
                </label>
                <input
                  id={`${uid}-data-size`}
                  className="lx-range"
                  type="range"
                  min={1}
                  max={250}
                  value={dataSizeGb}
                  onChange={(e) => setDataSizeGb(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-joins`}>
                  <span className="lx-step-num" aria-hidden="true">2</span> Shuffle / join stages
                  <output className="lx-value" htmlFor={`${uid}-joins`}>
                    {joinsCount} stages
                  </output>
                </label>
                <input
                  id={`${uid}-joins`}
                  className="lx-range"
                  type="range"
                  min={1}
                  max={8}
                  value={joinsCount}
                  onChange={(e) => setJoinsCount(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-users`}>
                  <span className="lx-step-num" aria-hidden="true">3</span> Concurrent BI / notebook
                  users
                  <output className="lx-value" htmlFor={`${uid}-users`}>
                    {concurrentUsers} users
                  </output>
                </label>
                <input
                  id={`${uid}-users`}
                  className="lx-range"
                  type="range"
                  min={1}
                  max={40}
                  value={concurrentUsers}
                  onChange={(e) => setConcurrentUsers(Number(e.target.value))}
                />
              </div>

              <div className="lx-control">
                <label className="lx-step-label" htmlFor={`${uid}-latency`}>
                  <span className="lx-step-num" aria-hidden="true">4</span> Target query SLA
                  <output className="lx-value" htmlFor={`${uid}-latency`}>
                    {latencyTargetSec}s
                  </output>
                </label>
                <input
                  id={`${uid}-latency`}
                  className="lx-range"
                  type="range"
                  min={1}
                  max={60}
                  value={latencyTargetSec}
                  onChange={(e) => setLatencyTargetSec(Number(e.target.value))}
                />
              </div>
            </section>

            <section className="vx-stage crossover-stage" aria-labelledby={`${uid}-crossover-title`}>
              <div className="vx-stage-head">
                <div>
                  <p className="vx-eyebrow" id={`${uid}-crossover-title`}>
                    Recommended compute tier
                  </p>
                  <p className="crossover-rec-title">{crossover.recommendation}</p>
                </div>
                <span
                  className={`vx-chip ${
                    crossover.crossoverScore >= 45 ? 'tone-warn' : 'tone-ok'
                  }`}
                >
                  Cluster score {crossover.crossoverScore} / 100
                </span>
              </div>

              <div className="crossover-gauge-wrap">
                <div
                  className="crossover-gauge"
                  role="img"
                  aria-label={`Cluster pressure score ${crossover.crossoverScore} out of 100. Threshold for Spark is 45. Recommended: ${crossover.recommendation}.`}
                >
                  <span
                    className={`crossover-gauge-fill ${
                      crossover.crossoverScore >= 45 ? 'tone-warn' : 'tone-ok'
                    }`}
                    style={{ width: `${crossover.crossoverScore}%` }}
                  />
                  <span className="crossover-threshold" style={{ left: '45%' }}>
                    <span className="crossover-threshold-tag">Spark crossover (45)</span>
                  </span>
                </div>
                <div className="vx-scale" aria-hidden="true">
                  <span>0 {'\u00b7'} Single-node DuckDB/Polars</span>
                  <span>100 {'\u00b7'} Distributed Spark</span>
                </div>
              </div>

              <ul className="crossover-factors" aria-label="Score drivers">
                {crossoverFactors.map((factor) => (
                  <li
                    key={factor.label}
                    className={`crossover-factor ${factor.active ? `${factor.tone} is-active` : ''}`}
                  >
                    <span>{factor.label}</span>
                    <strong className="mono">{factor.delta}</strong>
                  </li>
                ))}
              </ul>

              <ul className="crossover-reasons">
                {crossover.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </section>

            <details className="ax-disclosure">
              <summary>
                <span className="ax-disclosure-title">Hadoop Era to Poseidon modern stack map</span>
                <span className="ax-disclosure-meta">{HADOOP_TO_POSEIDON_MAP.length} layers</span>
              </summary>
              <div className="ax-disclosure-body">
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
            </details>

            <div className="lx-complete">
              <p>
                Spotted the <code>snap-103</code> overwrite anomaly and tested where single-node
                compute crosses into Spark?
              </p>
              <button
                type="button"
                className={`lx-btn ${isDone('de-lakehouse-crossover') ? 'lx-btn-done' : 'lx-btn-go'}`}
                onClick={() => onCompleteActivity('de-lakehouse-crossover')}
              >
                {isDone('de-lakehouse-crossover') ? (
                  <>
                    <CheckIcon size={14} /> Completed: Lakehouse &amp; Crossover
                  </>
                ) : (
                  'Mark Lakehouse Lab Complete'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'crucible' && (
        <div
          id="de-panel-crucible"
          role="tabpanel"
          aria-labelledby="de-tab-crucible"
          className="panel lx"
        >
          <div className="ax-hero-head">
            <div className="lx-head">
              <h2 className="lx-title">SQL Crucible &amp; system-design pushback</h2>
              <p className="lx-lede">
                Execute interview SQL against offline SQLite WASM with{' '}
                <code>EXPLAIN QUERY PLAN</code> checks, or defend Staff-bar architectures under
                Principal Engineer pushback.
              </p>
            </div>
            <div className="lx-segmented cr-mode-tabs" role="tablist" aria-label="Crucible Modes">
              <button
                id="crucible-tab-sql"
                type="button"
                role="tab"
                aria-selected={crucibleMode === 'sql'}
                aria-controls="crucible-panel-sql"
                className={`lx-seg ${crucibleMode === 'sql' ? 'is-selected' : ''}`}
                onClick={() => setCrucibleMode('sql')}
                {...getCrucibleModeTabProps('sql')}
              >
                SQL Crucible ({solvedSqlCount}/{SQL_CRUCIBLE_CHALLENGES.length})
                {isDone('de-sql-crucible') && <CheckIcon size={12} />}
              </button>
              <button
                id="crucible-tab-design"
                type="button"
                role="tab"
                aria-selected={crucibleMode === 'design'}
                aria-controls="crucible-panel-design"
                className={`lx-seg ${crucibleMode === 'design' ? 'is-selected' : ''}`}
                onClick={() => setCrucibleMode('design')}
                {...getCrucibleModeTabProps('design')}
              >
                Design Pushback ({solvedDesignCount}/{DESIGN_PUSHBACK_SCENARIOS.length})
                {isDone('de-design-pushback') && <CheckIcon size={12} />}
              </button>
            </div>
          </div>

          {crucibleMode === 'sql' ? (
            <div
              id="crucible-panel-sql"
              role="tabpanel"
              aria-labelledby="crucible-tab-sql"
              className="lx-section"
            >
              <div className="lx-presets" role="group" aria-label="SQL Crucible Challenges">
                {SQL_CRUCIBLE_CHALLENGES.map((challenge) => {
                  const receipt = sqlReceiptById[challenge.id];
                  const draft = sqlDraftById[challenge.id] ?? challenge.starterSql;
                  const challengePassed = Boolean(
                    receipt &&
                      receipt.outcome === 'correct' &&
                      receipt.passed &&
                      receipt.submittedSql === draft,
                  );
                  const isActive = challenge.id === activeSqlChallenge.id;
                  return (
                    <button
                      key={challenge.id}
                      type="button"
                      aria-pressed={isActive}
                      className={`lx-chip ${challengePassed ? 'tone-ok' : ''}`}
                      onClick={() => setSelectedSqlId(challenge.id)}
                    >
                      <span>{challenge.title}</span>
                      {challengePassed && <CheckIcon size={12} />}
                    </button>
                  );
                })}
              </div>

              <div className="cr-brief">
                <div className="ax-tags">
                  <span className="ax-tag tone-info">{activeSqlChallenge.dialect}</span>
                  <span
                    className={`ax-tag ${
                      activeSqlChallenge.difficulty === 'senior' ? 'tone-warn' : 'tone-ok'
                    }`}
                  >
                    {activeSqlChallenge.difficulty}
                  </span>
                  {activeSqlChallenge.requireIndexSeek && (
                    <span className="ax-tag tone-info">EXPLAIN QUERY PLAN checked</span>
                  )}
                  {activeSqlChallenge.allowDml && (
                    <span className="ax-tag">Transactional DML sandbox</span>
                  )}
                  <span className="ax-tag">Offline SQLite WASM + held-out cases</span>
                </div>
                <p className="lx-lede">{activeSqlChallenge.prompt}</p>
                <p className="lx-hint">
                  Scored execution runs in offline SQLite (WASM) against the visible example plus
                  held-out edge cases. Use SQLite-compatible syntax (<code>strftime</code>,{' '}
                  <code>unixepoch</code>, <code>julianday</code>, CTE + <code>ROW_NUMBER()</code>)
                  to verify execution; warehouse-only syntax (<code>QUALIFY</code>,{' '}
                  <code>ASOF LEFT</code>, <code>DATE_TRUNC</code>, <code>INTERVAL</code>) stays
                  unverified structural practice.
                </p>
              </div>

              <div className="cr-grid">
                <div className="lx-section">
                  <div className="cr-block">
                    <span className="ax-evidence-title">Schema &amp; table contract (read-only)</span>
                    <pre className="code-block cr-code">{activeSqlChallenge.schemaSql}</pre>
                  </div>

                  <div className="cr-block">
                    <span className="ax-evidence-title">Verification checklist</span>
                    <ul className="cr-checklist">
                      {activeSqlChallenge.requiredChecks.map((req) => {
                        const passed = activeSqlResult?.passedChecks.includes(req.description);
                        const failed = activeSqlResult?.failedChecks.includes(req.description);
                        return (
                          <li
                            key={req.id}
                            className={passed ? 'tone-ok' : failed ? 'tone-err' : ''}
                          >
                            <span className="cr-check-icon" aria-hidden="true">
                              {passed ? (
                                <CheckIcon size={13} />
                              ) : failed ? (
                                <XMarkIcon size={13} />
                              ) : (
                                '\u25cb'
                              )}
                            </span>
                            <span>{req.description}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {showSqliteSeedById[activeSqlChallenge.id] && (
                    <div className="cr-block">
                      <div className="lx-section-head">
                        <span className="ax-evidence-title">SQLite WASM seed &amp; fixtures</span>
                        <span className="lx-hint">
                          Expected: {activeSqlChallenge.expectedRows.length} row(s)
                        </span>
                      </div>
                      <pre className="code-block cr-code" style={{ maxHeight: 240 }}>
                        {activeSqlChallenge.sqliteSchemaSql}
                      </pre>
                    </div>
                  )}
                </div>

                <div className="lx-section">
                  <div className="ax-field">
                    <label className="lx-step-label" htmlFor={`${uid}-sql-editor`}>
                      SQL query editor
                      <span className="lx-hint">Comments stripped before structural grading</span>
                    </label>
                    <textarea
                      id={`${uid}-sql-editor`}
                      className="input mono crucible-editor cr-editor"
                      rows={11}
                      spellCheck={false}
                      value={activeSqlDraft}
                      onChange={(e) => handleSqlDraftChange(activeSqlChallenge.id, e.target.value)}
                    />
                  </div>

                  <div className="lx-actions">
                    <button
                      type="button"
                      className="lx-btn lx-btn-go"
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
                      className="lx-btn"
                      onClick={handleEvaluateSql}
                    >
                      Check SQL Structure
                    </button>
                    <button
                      type="button"
                      className="lx-btn"
                      onClick={handleResetSqlStarter}
                    >
                      Reset Starter
                    </button>
                    <button
                      type="button"
                      className="lx-btn"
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
                      className="lx-btn"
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

              {(activeSqlReceipt || activeSqlResult) && (
                <section className="vx-stage cr-results" aria-live="polite">
                  {activeSqlReceipt && (
                    <div
                      role={activeSqlReceipt.error ? 'alert' : 'status'}
                      className={`lx-verdict ${
                        activeSqlReceipt.outcome === 'correct'
                          ? 'tone-ok'
                          : activeSqlReceipt.outcome === 'unsupported_dialect' ||
                              activeSqlReceipt.outcome === 'runtime_unavailable' ||
                              activeSqlReceipt.outcome === 'timeout'
                            ? 'tone-warn'
                            : 'tone-err'
                      }`}
                    >
                      <div className="lx-verdict-text">
                        <p className="lx-verdict-title">{activeSqlReceipt.feedback}</p>
                        {activeSqlReceipt.diagnosticCategory !== 'none' && (
                          <p className="lx-verdict-body mono">
                            Outcome: {activeSqlReceipt.outcome} · Diagnostic:{' '}
                            {activeSqlReceipt.diagnosticCategory}
                          </p>
                        )}
                        {activeSqlReceipt.error && (
                          <p className="lx-verdict-body mono">
                            SQLite Detail: {activeSqlReceipt.error}
                          </p>
                        )}
                        {activeSqlReceipt.outcome === 'unsupported_dialect' && (
                          <p className="lx-verdict-body">
                            Unverified warehouse syntax cannot award execution credit. Rewrite using
                            SQLite-compatible syntax (or inspect the SQLite reference after trying)
                            and run again.
                          </p>
                        )}
                        {(activeSqlReceipt.outcome === 'runtime_unavailable' ||
                          activeSqlReceipt.outcome === 'timeout') && (
                          <div className="ax-actions" style={{ marginTop: 8 }}>
                            <button
                              type="button"
                              className="lx-btn"
                              disabled={sqliteRunningId !== null}
                              onClick={handleRunSqlInSqlite}
                            >
                              Retry SQLite Execution
                            </button>
                          </div>
                        )}
                      </div>
                      <dl className="lx-stats">
                        <div
                          className={`lx-stat ${
                            activeSqlReceipt.casesPassed === activeSqlReceipt.casesTotal &&
                            activeSqlReceipt.casesTotal > 0
                              ? ''
                              : 'is-bad'
                          }`}
                        >
                          <dt>Cases verified</dt>
                          <dd>
                            {activeSqlReceipt.casesPassed}/{activeSqlReceipt.casesTotal}
                          </dd>
                        </div>
                        <div className={`lx-stat ${activeSqliteRun?.rowMatch ? '' : 'is-bad'}`}>
                          <dt>Example rows</dt>
                          <dd>{activeSqliteRun?.rowMatch ? 'EXACT' : 'MISMATCH'}</dd>
                        </div>
                        <div
                          className={`lx-stat ${
                            activeSqliteRun?.indexSeekUsed === false ? 'is-bad' : ''
                          }`}
                        >
                          <dt>Index seek</dt>
                          <dd>
                            {activeSqliteRun?.indexSeekUsed === null ||
                            activeSqliteRun?.indexSeekUsed === undefined
                              ? 'N/A'
                              : activeSqliteRun.indexSeekUsed
                                ? 'VERIFIED'
                                : 'SCAN'}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}

                  {activeSqlResult && (
                    <div className="cr-struct-box">
                      <div className="lx-section-head">
                        <strong>Structural coaching: {activeSqlResult.summary}</strong>
                        <span
                          className={`vx-chip ${activeSqlResult.passed ? 'tone-ok' : 'tone-err'}`}
                        >
                          Coaching {activeSqlResult.scorePct}%
                        </span>
                      </div>
                      <div className={`ax-meter ${activeSqlResult.passed ? 'tone-ok' : ''}`}>
                        <span style={{ width: `${activeSqlResult.scorePct}%` }} />
                      </div>
                      {!activeSqlReceipt?.passed && (
                        <p className="lx-hint">
                          {activeDialectCheck.unsupported
                            ? `${activeDialectCheck.guidance} Structural coaching alone never marks this challenge complete.`
                            : 'Run your query with Run in Offline SQLite (WASM) to verify exact rows across visible and held-out cases.'}
                        </p>
                      )}
                      {activeSqlResult.antiPatternsTriggered.length > 0 && (
                        <ul className="cr-checklist">
                          {activeSqlResult.antiPatternsTriggered.map((hint) => (
                            <li key={hint} className="tone-warn">
                              <span className="cr-check-icon" aria-hidden="true">
                                <AlertTriangleIcon size={13} />
                              </span>
                              <span>Coaching hint: {hint}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {activeSqliteRun && activeSqliteRun.columns.length > 0 && (
                    <div className="cr-block">
                      <span className="ax-evidence-title">
                        SQLite result table ({activeSqliteRun.rows.length} row(s))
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

                  {activeSqliteRun && activeSqliteRun.explainPlan.length > 0 && (
                    <div className="cr-block">
                      <span className="ax-evidence-title">EXPLAIN QUERY PLAN</span>
                      <pre className="code-block cr-code">
                        {activeSqliteRun.explainPlan.join('\n')}
                      </pre>
                    </div>
                  )}

                  {activeSqlReceipt && activeSqliteRun && !activeSqliteRun.rowMatch && !activeSqlReceipt.error && (
                    <details className="ax-disclosure">
                      <summary>
                        <span className="ax-disclosure-title">Inspect expected output</span>
                        <span className="ax-disclosure-meta">
                          {activeSqlChallenge.expectedRows.length} row(s)
                        </span>
                      </summary>
                      <div className="ax-disclosure-body">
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
                </section>
              )}

              {showSqlRefById[activeSqlChallenge.id] && (
                <section className="vx-stage cr-results">
                  <div className="lx-section-head">
                    <span className="ax-evidence-title">SQLite-executable reference SQL</span>
                    <button
                      type="button"
                      className="lx-btn"
                      onClick={() =>
                        handleSqlDraftChange(
                          activeSqlChallenge.id,
                          activeSqlChallenge.sqliteReferenceSql ??
                            activeSqlChallenge.referenceSql,
                        )
                      }
                    >
                      Load SQLite Reference into Editor
                    </button>
                  </div>
                  <pre className="code-block cr-code">
                    {activeSqlChallenge.sqliteReferenceSql ?? activeSqlChallenge.referenceSql}
                  </pre>
                  {activeSqlChallenge.referenceSql.trim() !==
                    (activeSqlChallenge.sqliteReferenceSql ?? '').trim() && (
                    <div className="cr-block">
                      <span className="ax-evidence-title">
                        Target dialect reference SQL ({activeSqlChallenge.dialect})
                      </span>
                      <pre className="code-block cr-code">{activeSqlChallenge.referenceSql}</pre>
                    </div>
                  )}
                  <p className="lx-lede">
                    <strong>Why this works:</strong> {activeSqlChallenge.explanation}
                  </p>
                </section>
              )}

              <p className="lx-hint">
                Want 25 more offline katas? Run{' '}
                <code>
                  exercises/python/.venv/bin/python exercises/kata.py test sql-de --target practice
                </code>{' '}
                inside <code>exercises/sql-de/</code>.
              </p>

              <div className="lx-complete">
                <p>
                  Pass all visible and held-out offline SQLite WASM cases on any challenge above to
                  verify SQL Crucible completion.
                </p>
                <button
                  type="button"
                  className={`lx-btn ${isDone('de-sql-crucible') ? 'lx-btn-done' : 'lx-btn-go'}`}
                  disabled={!isDone('de-sql-crucible') && !hasAnyVerifiedSqlPass}
                  onClick={() => {
                    if (hasAnyVerifiedSqlPass) {
                      onCompleteActivity('de-sql-crucible');
                    }
                  }}
                >
                  {isDone('de-sql-crucible') ? (
                    <>
                      <CheckIcon size={14} /> Verified: SQL Crucible
                    </>
                  ) : hasAnyVerifiedSqlPass ? (
                    'Record Verified SQL Crucible Completion'
                  ) : (
                    'Run & Verify a SQLite Query First'
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div
              id="crucible-panel-design"
              role="tabpanel"
              aria-labelledby="crucible-tab-design"
              className="lx-section"
            >
              <div className="lx-presets" role="group" aria-label="System-Design Pushback Scenarios">
                {DESIGN_PUSHBACK_SCENARIOS.map((scenario) => {
                  const res = designResultById[scenario.id];
                  const isActive = scenario.id === activeDesignScenario.id;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      aria-pressed={isActive}
                      className={`lx-chip ${res?.passed ? 'tone-ok' : ''}`}
                      onClick={() => setSelectedDesignId(scenario.id)}
                    >
                      <span>{scenario.title}</span>
                      {res?.passed && <CheckIcon size={12} />}
                    </button>
                  );
                })}
              </div>

              <div className="vx-stage cr-timer-bar">
                <div className="lx-section-head">
                  <div className="ax-tags">
                    <span className="ax-tag tone-info">{activeDesignScenario.roleBar}</span>
                    <span className="ax-tag">Pass bar: &gt;= 70% rubric &amp; &gt;= 80 chars</span>
                    <span className="ax-tag mono">Draft: {totalDesignChars} chars</span>
                  </div>
                  <div className="lx-actions">
                    <span
                      className={`vx-chip mono ${
                        timerSecondsLeft <= 60
                          ? 'tone-err'
                          : timerSecondsLeft <= 300
                            ? 'tone-warn'
                            : 'tone-info'
                      }`}
                    >
                      {formatCountdown(timerSecondsLeft)}
                    </span>
                    <button
                      type="button"
                      className="lx-btn"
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
                      className="lx-btn"
                      disabled={!timerRunning}
                      onClick={() => setTimerRunning(false)}
                    >
                      Pause
                    </button>
                    <button
                      type="button"
                      className="lx-btn"
                      onClick={() => {
                        setTimerRunning(false);
                        setTimerSecondsLeft(WHITEBOARD_TIMER_SECONDS);
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>
                <div className="ax-meter">
                  <span
                    style={{
                      width: `${(timerSecondsLeft / WHITEBOARD_TIMER_SECONDS) * 100}%`,
                    }}
                  />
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

              <p className="lx-lede">{activeDesignScenario.prompt}</p>

              <div className="cr-grid">
                <div className="lx-section">
                  <div className="lx-verdict tone-warn">
                    <div className="lx-verdict-text">
                      <p className="lx-verdict-title">Principal Engineer pushback questions</p>
                      <ol className="cr-pushback-list">
                        {activeDesignScenario.pushbackQuestions.map((q, idx) => (
                          <li key={q}>
                            <span className="cr-q-num">{idx + 1}.</span> {q}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="cr-block">
                    <span className="ax-evidence-title">Scored rubric dimensions</span>
                    <div className="ax-tags">
                      {activeDesignScenario.rubricDimensions.map((dim) => (
                        <span key={dim.id} className="ax-tag">
                          {dim.label} ({dim.weight}%)
                        </span>
                      ))}
                    </div>
                  </div>

                  <details className="ax-disclosure">
                    <summary>
                      <span className="ax-disclosure-title">
                        Preview AI-Interviewer grading prompt
                      </span>
                      <span className="ax-disclosure-meta">Copy-ready</span>
                    </summary>
                    <div className="ax-disclosure-body">
                      <pre className="code-block cr-code" style={{ maxHeight: 240 }}>
                        {activeDesignPrompt}
                      </pre>
                    </div>
                  </details>
                </div>

                <div className="lx-section">
                  {activeDesignScenario.pushbackQuestions.map((question, qIdx) => {
                    const qDraft = activeDesignDrafts[qIdx] ?? '';
                    const textareaId = `${uid}-design-${activeDesignScenario.id}-q-${qIdx}`;
                    return (
                      <div key={textareaId} className="ax-field">
                        <label className="lx-step-label" htmlFor={textareaId}>
                          <span className="lx-step-num" aria-hidden="true">
                            {qIdx + 1}
                          </span>
                          <span>{question}</span>
                          <span className="lx-value">{qDraft.trim().length} chars</span>
                        </label>
                        <textarea
                          id={textareaId}
                          className="input ax-textarea"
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

                  <div className="lx-actions">
                    <button
                      type="button"
                      className="lx-btn lx-btn-go"
                      onClick={handleEvaluateDesign}
                    >
                      Grade Trade-Off Defense
                    </button>
                    <button type="button" className="lx-btn" onClick={handleCopyDesignPrompt}>
                      Copy AI-Interviewer Grading Prompt
                    </button>
                    <button
                      type="button"
                      className="lx-btn"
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
                      className="lx-btn"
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

              {activeDesignResult &&
                (() => {
                  const qualityFlags = activeDesignResult.qualityFlags ?? [];
                  const qualityFlagSet = new Set(qualityFlags);
                  const nonFlagMissing = activeDesignResult.missingPrompts.filter(
                    (prompt) => !qualityFlagSet.has(prompt),
                  );
                  return (
                    <section className="vx-stage cr-results" role="status" aria-live="polite">
                      <div
                        className={`lx-verdict ${
                          activeDesignResult.passed ? 'tone-ok' : 'tone-warn'
                        }`}
                      >
                        <div className="lx-verdict-text">
                          <p className="lx-verdict-title">{activeDesignResult.feedback}</p>
                        </div>
                        <dl className="lx-stats">
                          <div className="lx-stat">
                            <dt>Rubric score</dt>
                            <dd>{activeDesignResult.scorePct}%</dd>
                          </div>
                        </dl>
                      </div>

                      <ul className="cr-rubric-bars" aria-label="Weighted rubric coverage">
                        {activeDesignResult.dimensionResults.map((dim) => {
                          const spec = activeDesignScenario.rubricDimensions.find(
                            (r) => r.id === dim.id,
                          );
                          return (
                            <li
                              key={dim.id}
                              className={`cr-rubric-row ${dim.matched ? 'tone-ok' : 'tone-err'}`}
                            >
                              <div className="cr-rubric-head">
                                <strong>{dim.label}</strong>
                                <span className="mono">{spec?.weight ?? 0}%</span>
                              </div>
                              <div className="ax-meter">
                                <span style={{ width: dim.matched ? '100%' : '8%' }} />
                              </div>
                              <p className="lx-hint">
                                {dim.matched
                                  ? `Covered (${dim.matchedTerms.join(', ')})`
                                  : 'Not addressed yet'}
                              </p>
                            </li>
                          );
                        })}
                      </ul>

                      {qualityFlags.length > 0 && (
                        <ul className="cr-checklist">
                          {qualityFlags.map((flag) => (
                            <li key={flag} className="tone-warn">
                              <span className="cr-check-icon" aria-hidden="true">
                                <AlertTriangleIcon size={13} />
                              </span>
                              <span>{flag}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {nonFlagMissing.length > 0 && (
                        <ul className="crossover-reasons">
                          {nonFlagMissing.map((prompt) => (
                            <li key={prompt}>{prompt}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })()}

              {showDesignModelById[activeDesignScenario.id] && (
                <div className="lx-verdict tone-ok">
                  <div className="lx-verdict-text">
                    <p className="lx-verdict-title">Staff-bar model defense</p>
                    <p className="lx-verdict-body">{activeDesignScenario.modelAnswer}</p>
                  </div>
                </div>
              )}

              <div className="lx-complete">
                <p>
                  Defended every failure mode and scored &gt;= 70% on the Staff pushback rubric?
                </p>
                <button
                  type="button"
                  className={`lx-btn ${isDone('de-design-pushback') ? 'lx-btn-done' : 'lx-btn-go'}`}
                  onClick={() => onCompleteActivity('de-design-pushback')}
                >
                  {isDone('de-design-pushback') ? (
                    <>
                      <CheckIcon size={14} /> Completed: Design Pushback
                    </>
                  ) : (
                    'Mark Design Pushback Complete'
                  )}
                </button>
              </div>
            </div>
          )}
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
