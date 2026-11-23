import { useMemo, useState } from 'react';
import { CheckIcon } from '../components/UiIcons';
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

type DeTab = 'kafka' | 'dns' | 'airflow-flink' | 'lakehouse';

export function DataEngineeringLab({
  completedActivities,
  onCompleteActivity,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
}) {
  const [tab, setTab] = useState<DeTab>('kafka');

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

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Data Engineering Labs">
        <button
          type="button"
          className={`tab-btn ${tab === 'kafka' ? 'active' : ''}`}
          onClick={() => setTab('kafka')}
        >
          <span>1. Kafka Offsets &amp; Poison Pill</span>
          {isDone('de-kafka-dlq') && <CheckIcon size={12} />}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'dns' ? 'active' : ''}`}
          onClick={() => setTab('dns')}
        >
          <span>2. 4-Hop Docker DNS Trace</span>
          {isDone('de-boundary-dns') && <CheckIcon size={12} />}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'airflow-flink' ? 'active' : ''}`}
          onClick={() => setTab('airflow-flink')}
        >
          <span>3. Airflow &amp; Flink Watermarks</span>
          {isDone('de-airflow-flink') && <CheckIcon size={12} />}
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'lakehouse' ? 'active' : ''}`}
          onClick={() => setTab('lakehouse')}
        >
          <span>4. Iceberg &amp; Compute Crossover</span>
          {isDone('de-lakehouse-crossover') && <CheckIcon size={12} />}
        </button>
      </div>

      {tab === 'kafka' && (
        <div className="panel">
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
              <div className="row-wrap">
                {(['rewind_batch', 'dlq_route', 'commit_blindly'] as KafkaPolicy[]).map((p) => (
                  <button
                    key={p}
                    type="button"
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
        <div className="panel">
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
              <div className="row-wrap">
                {(['container', 'host'] as const).map((loc) => (
                  <button
                    key={loc}
                    type="button"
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
              <div className="row-wrap">
                {(['broken-host-var', 'split-internal-external'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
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

          <div className="row-wrap">
            <span className="field-label">Python load_dotenv(...) flag:</span>
            <button
              type="button"
              className={`pill ${!boundaryConfig.dotenvOverrideFlag ? 'active' : ''}`}
              onClick={() => setBoundaryConfig((prev) => ({ ...prev, dotenvOverrideFlag: false }))}
            >
              load_dotenv(override=False)
            </button>
            <button
              type="button"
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
        <div className="stack">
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
                <div className="row-wrap">
                  {(['poke', 'reschedule'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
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

            <div className="row-wrap">
              <span className="field-label">Late-data Output Tag:</span>
              <button
                type="button"
                className={`pill ${useSideOutput ? 'active' : ''}`}
                onClick={() => setUseSideOutput(true)}
              >
                sideOutputLateData = ON
              </button>
              <button
                type="button"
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
      )}

      {tab === 'lakehouse' && (
        <div className="stack">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Apache Iceberg Snapshot Time-Travel</h2>
                <p className="panel-subtitle">
                  Inspect immutable table metadata pointers (`VERSION AS OF`) before and after a
                  faulty overwrite.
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

            <div className="row-wrap">
              {ICEBERG_SNAPSHOTS.map((snap) => (
                <button
                  key={snap.snapshotId}
                  type="button"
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
      )}
    </div>
  );
}
