export type KafkaPolicy = 'commit_blindly' | 'rewind_batch' | 'dlq_route';

export type KafkaMessageKind = 'valid' | 'poison' | 'transient';

export interface KafkaMessageRecord {
  partition: number;
  offset: number;
  key: string;
  kind: KafkaMessageKind;
  errorType: 'none' | 'DataError' | 'OperationalError';
  payloadPreview: string;
  transientAttempts: number;
  status: 'pending' | 'committed' | 'dlq' | 'lost';
}

export interface DlqEntry {
  partition: number;
  offset: number;
  key: string;
  errorType: 'DataError';
  reason: string;
}

export type KafkaBatchOutcome =
  | 'committed'
  | 'retry_cleared'
  | 'rewound'
  | 'dlq'
  | 'lost'
  | 'stuck';

/** One record touched by the most recent poll, in poll order. */
export interface KafkaBatchEvent {
  partition: number;
  offset: number;
  kind: KafkaMessageKind;
  outcome: KafkaBatchOutcome;
  detail: string;
}

export interface KafkaSimState {
  partitionCount: number;
  partitions: KafkaMessageRecord[][];
  committedOffsets: Record<number, number>;
  dlqMessages: DlqEntry[];
  lostOffsets: Array<{ partition: number; offset: number; errorType: string }>;
  processedCount: number;
  consecutiveStalls: number;
  poisonLoopDetected: boolean;
  stepCount: number;
  eventsLog: string[];
  /** Records touched by the most recent poll (empty before the first step). */
  lastBatch: KafkaBatchEvent[];
}

export function createKafkaSimulation(
  partitionCount = 3,
  messagesPerPartition = 6,
): KafkaSimState {
  const safePartitions = Math.max(1, Math.min(6, Math.floor(partitionCount)));
  const safeMessages = Math.max(4, Math.min(12, Math.floor(messagesPerPartition)));
  const poisonPartition = safePartitions > 1 ? 1 : 0;
  const transientPartition = 0;

  const partitions: KafkaMessageRecord[][] = [];
  const committedOffsets: Record<number, number> = {};

  for (let p = 0; p < safePartitions; p += 1) {
    committedOffsets[p] = 0;
    const records: KafkaMessageRecord[] = [];
    for (let o = 0; o < safeMessages; o += 1) {
      let kind: KafkaMessageKind = 'valid';
      let errorType: KafkaMessageRecord['errorType'] = 'none';
      let payloadPreview = `{"tx_id":"tx-${p}-${o}","amount_myr":${(p + 1) * 25 + o * 7}}`;

      if (p === poisonPartition && o === 2) {
        kind = 'poison';
        errorType = 'DataError';
        payloadPreview = '{"tx_id":"bad-utf8","amount_myr":"NaN\\xFF"}';
      } else if (p === transientPartition && o === 3) {
        kind = 'transient';
        errorType = 'OperationalError';
        payloadPreview = `{"tx_id":"tx-${p}-${o}","db_lock_retry":true}`;
      }

      records.push({
        partition: p,
        offset: o,
        key: `acct-${p}-${o % 3}`,
        kind,
        errorType,
        payloadPreview,
        transientAttempts: 0,
        status: 'pending',
      });
    }
    partitions.push(records);
  }

  return {
    partitionCount: safePartitions,
    partitions,
    committedOffsets,
    dlqMessages: [],
    lostOffsets: [],
    processedCount: 0,
    consecutiveStalls: 0,
    poisonLoopDetected: false,
    stepCount: 0,
    lastBatch: [],
    eventsLog: [
      `Initialized ${safePartitions} partitions (${safePartitions * safeMessages} messages). Poison pill DataError at P${poisonPartition}@offset=2; transient OperationalError at P${transientPartition}@offset=3.`,
    ],
  };
}

function computeLag(
  partitions: KafkaMessageRecord[][],
  committedOffsets: Record<number, number>,
  partitionCount: number,
): number {
  let lag = 0;
  for (let p = 0; p < partitionCount; p += 1) {
    const records = partitions[p] ?? [];
    const committed = committedOffsets[p] ?? 0;
    lag += Math.max(0, records.length - committed);
  }
  return lag;
}

export function getTotalLag(state: KafkaSimState): number {
  return computeLag(state.partitions, state.committedOffsets, state.partitionCount);
}

/**
 * Collapse a poll's per-record events into readable log fragments. Consecutive
 * plain commits on one partition become a single range ("P0@0..2: 3 committed").
 */
function summarizeBatchEvents(events: KafkaBatchEvent[]): string[] {
  const parts: string[] = [];
  let i = 0;
  while (i < events.length) {
    const ev = events[i];
    if (ev.outcome !== 'committed') {
      parts.push(ev.detail);
      i += 1;
      continue;
    }
    let j = i;
    while (
      j + 1 < events.length &&
      events[j + 1].outcome === 'committed' &&
      events[j + 1].partition === ev.partition &&
      events[j + 1].offset === events[j].offset + 1
    ) {
      j += 1;
    }
    const count = j - i + 1;
    parts.push(
      count === 1
        ? `P${ev.partition}@${ev.offset}: committed.`
        : `P${ev.partition}@${ev.offset}..${events[j].offset}: ${count} records committed.`,
    );
    i = j + 1;
  }
  return parts;
}

export function stepKafkaConsumer(
  state: KafkaSimState,
  policy: KafkaPolicy,
  batchSize = 3,
): KafkaSimState {
  const safeBatch = Math.max(1, Math.min(8, Math.floor(batchSize)));
  const partitions = state.partitions.map((records) => records.map((rec) => ({ ...rec })));
  const committedOffsets: Record<number, number> = { ...state.committedOffsets };
  const dlqMessages = [...state.dlqMessages];
  const lostOffsets = [...state.lostOffsets];
  const batch: KafkaBatchEvent[] = [];
  const record = (
    rec: KafkaMessageRecord,
    outcome: KafkaBatchOutcome,
    detail: string,
  ): void => {
    batch.push({ partition: rec.partition, offset: rec.offset, kind: rec.kind, outcome, detail });
  };

  let processedCount = state.processedCount;
  let consecutiveStalls = state.consecutiveStalls;
  let poisonLoopDetected = state.poisonLoopDetected;
  let hitPoisonRewind = false;
  let advancedAnyOffset = false;

  // Poll partitions in index order (drain P0 first, then P1, ...) up to safeBatch
  // total records, mirroring a single getmany(max_records=N) call.
  let remaining = safeBatch;
  for (let p = 0; p < state.partitionCount && remaining > 0; p += 1) {
    const records = partitions[p];
    let cursor = committedOffsets[p] ?? 0;

    while (cursor < records.length && remaining > 0) {
      const rec = records[cursor];
      remaining -= 1;

      if (rec.kind === 'valid') {
        rec.status = 'committed';
        cursor += 1;
        committedOffsets[p] = cursor;
        processedCount += 1;
        advancedAnyOffset = true;
        record(rec, 'committed', `P${p}@${rec.offset}: committed.`);
        continue;
      }

      if (rec.kind === 'transient' && rec.transientAttempts >= 1) {
        rec.status = 'committed';
        cursor += 1;
        committedOffsets[p] = cursor;
        processedCount += 1;
        advancedAnyOffset = true;
        record(rec, 'retry_cleared', `P${p}@${rec.offset}: OperationalError cleared on retry -> committed.`);
        continue;
      }

      if (rec.kind === 'transient') {
        rec.transientAttempts += 1;
        if (policy === 'commit_blindly') {
          rec.status = 'lost';
          lostOffsets.push({
            partition: p,
            offset: rec.offset,
            errorType: rec.errorType,
          });
          cursor += 1;
          committedOffsets[p] = cursor;
          advancedAnyOffset = true;
          record(
            rec,
            'lost',
            `P${p}@${rec.offset}: OperationalError committed blindly -> SILENT DATA LOSS.`,
          );
        } else {
          record(
            rec,
            'rewound',
            `P${p}@${rec.offset}: OperationalError raised (attempt ${rec.transientAttempts}) -> rewound P${p} without committing.`,
          );
          break;
        }
        continue;
      }

      // rec.kind === 'poison' (deterministic DataError)
      if (policy === 'commit_blindly') {
        rec.status = 'lost';
        lostOffsets.push({
          partition: p,
          offset: rec.offset,
          errorType: rec.errorType,
        });
        cursor += 1;
        committedOffsets[p] = cursor;
        advancedAnyOffset = true;
        record(
          rec,
          'lost',
          `P${p}@${rec.offset}: Poison DataError committed blindly -> unrecorded drop.`,
        );
      } else if (policy === 'dlq_route') {
        rec.status = 'dlq';
        dlqMessages.push({
          partition: p,
          offset: rec.offset,
          key: rec.key,
          errorType: 'DataError',
          reason: 'Malformed JSON / invalid UTF-8 byte sequence routed to DLQ.',
        });
        cursor += 1;
        committedOffsets[p] = cursor;
        advancedAnyOffset = true;
        record(
          rec,
          'dlq',
          `P${p}@${rec.offset}: DataError isolated to DLQ -> offset committed past poison pill.`,
        );
      } else {
        hitPoisonRewind = true;
        record(
          rec,
          'stuck',
          `P${p}@${rec.offset}: DataError in rewind_batch -> seek(${committedOffsets[p] ?? 0}) keeps partition stuck!`,
        );
        break;
      }
    }
  }

  if (hitPoisonRewind && !advancedAnyOffset) {
    consecutiveStalls += 1;
    if (consecutiveStalls >= 2) {
      poisonLoopDetected = true;
    }
  } else if (advancedAnyOffset) {
    consecutiveStalls = 0;
  }

  const nextStep = state.stepCount + 1;
  const lagAfter = computeLag(partitions, committedOffsets, state.partitionCount);
  // Only claim "lag is 0" when the poll genuinely found nothing to read. A batch
  // of clean commits must still be logged (regression: Step 1 used to report
  // "Lag is 0" after committing three valid records with lag 15 remaining).
  const summaryLog =
    batch.length > 0
      ? `[Step ${nextStep} / ${policy}] ${summarizeBatchEvents(batch).join(' | ')} Lag now ${lagAfter}.`
      : lagAfter === 0
        ? `[Step ${nextStep} / ${policy}] Lag is 0 — no new messages to consume.`
        : `[Step ${nextStep} / ${policy}] No records polled; lag ${lagAfter} remains.`;

  return {
    partitionCount: state.partitionCount,
    partitions,
    committedOffsets,
    dlqMessages,
    lostOffsets,
    processedCount,
    consecutiveStalls,
    poisonLoopDetected,
    stepCount: nextStep,
    lastBatch: batch,
    eventsLog: [summaryLog, ...state.eventsLog].slice(0, 14),
  };
}

// ============================================================================
// 4-Hop Boundary Trace & Docker DNS Evaluator (P1 / C1)
// ============================================================================

export type BoundaryFailureCode =
  | 'NONE'
  | 'DOTENV_CLOBBERED_COMPOSE'
  | 'LOCALHOST_IN_CONTAINER'
  | 'HOST_CANNOT_RESOLVE_DOCKER_DNS'
  | 'ADVERTISED_LISTENER_MISMATCH';

export interface BoundaryTraceConfig {
  runtimeLocation: 'container' | 'host';
  dotenvHostVar: string;
  composeEnvOverride: string;
  dotenvOverrideFlag: boolean;
  advertisedListenerMode: 'broken-host-var' | 'split-internal-external';
}

export interface BoundaryHopResult {
  hop: 1 | 2 | 3 | 4;
  name: string;
  status: 'ok' | 'fail' | 'blocked';
  observedValue: string;
  detail: string;
}

export interface BoundaryTraceResult {
  effectiveBootstrap: string;
  advertisedTarget: string;
  connected: boolean;
  failureCode: BoundaryFailureCode;
  hops: BoundaryHopResult[];
  summary: string;
  fixSnippet: string;
}

function isLoopbackHost(endpoint: string): boolean {
  const normalized = endpoint.trim().toLowerCase();
  return normalized.startsWith('localhost:') || normalized.startsWith('127.0.0.1:');
}

function isDockerServiceHost(endpoint: string): boolean {
  const normalized = endpoint.trim().toLowerCase();
  return (
    normalized.startsWith('redpanda:') ||
    normalized.startsWith('kafka:') ||
    normalized.startsWith('broker:')
  );
}

export function evaluateBoundaryTrace(config: BoundaryTraceConfig): BoundaryTraceResult {
  const dotenvVal = config.dotenvHostVar.trim() || 'localhost:19092';
  const composeVal = config.composeEnvOverride.trim() || 'redpanda:9092';

  const hops: BoundaryHopResult[] = [];

  if (config.runtimeLocation === 'container') {
    const clobberedByDotenv =
      config.dotenvOverrideFlag && isDockerServiceHost(composeVal) && isLoopbackHost(dotenvVal);
    const effectiveBootstrap = config.dotenvOverrideFlag ? dotenvVal : composeVal;

    hops.push({
      hop: 1,
      name: 'Env Resolution',
      status: clobberedByDotenv ? 'fail' : 'ok',
      observedValue: effectiveBootstrap,
      detail: clobberedByDotenv
        ? `load_dotenv(override=True) overwrote Compose KAFKA_BOOTSTRAP=${composeVal} with .env ${dotenvVal}.`
        : config.dotenvOverrideFlag
          ? `load_dotenv(override=True) set KAFKA_BOOTSTRAP=${effectiveBootstrap}.`
          : `load_dotenv(override=False) preserved Compose override KAFKA_BOOTSTRAP=${effectiveBootstrap}.`,
    });

    if (isLoopbackHost(effectiveBootstrap)) {
      hops.push({
        hop: 2,
        name: 'Bootstrap TCP / DNS',
        status: 'fail',
        observedValue: `${effectiveBootstrap} -> ConnectionRefusedError`,
        detail:
          'Inside the worker container, localhost resolves to the worker container itself, not the Redpanda container.',
      });
      hops.push({
        hop: 3,
        name: 'Advertised Listeners',
        status: 'blocked',
        observedValue: 'Unreached',
        detail: 'Broker metadata request never completed because bootstrap TCP failed.',
      });
      hops.push({
        hop: 4,
        name: 'Leader Reconnect',
        status: 'blocked',
        observedValue: 'Unreached',
        detail: 'Client cannot produce/consume without partition leader metadata.',
      });

      const failureCode: BoundaryFailureCode = clobberedByDotenv
        ? 'DOTENV_CLOBBERED_COMPOSE'
        : 'LOCALHOST_IN_CONTAINER';

      return {
        effectiveBootstrap,
        advertisedTarget: 'unreached',
        connected: false,
        failureCode,
        hops,
        summary: clobberedByDotenv
          ? 'load_dotenv(override=True) wiped out Docker Compose environment overrides with host localhost:19092.'
          : 'Container attempted to bootstrap against localhost instead of Docker service DNS (redpanda:9092).',
        fixSnippet: `load_dotenv(override=False)  # let Compose environment: win\n# compose.yml worker environment:\nKAFKA_BOOTSTRAP: redpanda:9092`,
      };
    }

    hops.push({
      hop: 2,
      name: 'Bootstrap TCP / DNS',
      status: 'ok',
      observedValue: `${effectiveBootstrap} -> 172.18.0.4:9092`,
      detail:
        'Docker embedded DNS (127.0.0.11) resolved container hostname and opened initial TCP connection.',
    });

    if (config.advertisedListenerMode === 'broken-host-var') {
      const advertisedTarget = 'localhost:19092';
      hops.push({
        hop: 3,
        name: 'Advertised Listeners',
        status: 'fail',
        observedValue: `MetadataResponse -> ${advertisedTarget}`,
        detail:
          'Broker has only one listener advertising localhost:19092, poisoning in-network metadata.',
      });
      hops.push({
        hop: 4,
        name: 'Leader Reconnect',
        status: 'fail',
        observedValue: `${advertisedTarget} -> ECONNREFUSED`,
        detail:
          'After bootstrap succeeded, consumer reconnected to advertised leader localhost:19092 inside its own container.',
      });

      return {
        effectiveBootstrap,
        advertisedTarget,
        connected: false,
        failureCode: 'ADVERTISED_LISTENER_MISMATCH',
        hops,
        summary:
          'Bootstrap connected to redpanda:9092, then MetadataResponse redirected the client to localhost:19092!',
        fixSnippet:
          'KAFKA_LISTENERS: INTERNAL://0.0.0.0:9092,EXTERNAL://0.0.0.0:19092\nKAFKA_ADVERTISED_LISTENERS: INTERNAL://redpanda:9092,EXTERNAL://localhost:19092\nKAFKA_LISTENER_SECURITY_PROTOCOL_MAP: INTERNAL:PLAINTEXT,EXTERNAL:PLAINTEXT\nKAFKA_INTER_BROKER_LISTENER_NAME: INTERNAL',
      };
    }

    const advertisedTarget = 'redpanda:9092';
    hops.push({
      hop: 3,
      name: 'Advertised Listeners',
      status: 'ok',
      observedValue: `INTERNAL -> ${advertisedTarget}`,
      detail:
        'Broker matched the port-9092 INTERNAL listener and advertised redpanda:9092 back to the container.',
    });
    hops.push({
      hop: 4,
      name: 'Leader Reconnect',
      status: 'ok',
      observedValue: `Leader P0..P2 @ ${advertisedTarget}`,
      detail: 'Container reconnected cleanly to partition leaders over Docker bridge network.',
    });

    return {
      effectiveBootstrap,
      advertisedTarget,
      connected: true,
      failureCode: 'NONE',
      hops,
      summary:
        '4-hop container trace healthy: load_dotenv(override=False) + Docker DNS + INTERNAL listener all align.',
      fixSnippet:
        'load_dotenv(override=False)\n# compose.yml: KAFKA_BOOTSTRAP=redpanda:9092 + split INTERNAL/EXTERNAL listeners',
    };
  }

  // Host OS runtime path (WSL/Windows/macOS running scripts directly)
  const effectiveBootstrap = dotenvVal;
  hops.push({
    hop: 1,
    name: 'Env Resolution',
    status: 'ok',
    observedValue: effectiveBootstrap,
    detail: `Host process read .env KAFKA_BOOTSTRAP=${effectiveBootstrap}.`,
  });

  if (isDockerServiceHost(effectiveBootstrap)) {
    hops.push({
      hop: 2,
      name: 'Bootstrap TCP / DNS',
      status: 'fail',
      observedValue: `${effectiveBootstrap} -> gaierror (NXDOMAIN)`,
      detail:
        'Host OS DNS cannot resolve Docker Compose internal service names such as redpanda or kafka.',
    });
    hops.push({
      hop: 3,
      name: 'Advertised Listeners',
      status: 'blocked',
      observedValue: 'Unreached',
      detail: 'DNS resolution failed on host before broker metadata arrived.',
    });
    hops.push({
      hop: 4,
      name: 'Leader Reconnect',
      status: 'blocked',
      observedValue: 'Unreached',
      detail: 'No partition metadata available.',
    });

    return {
      effectiveBootstrap,
      advertisedTarget: 'unreached',
      connected: false,
      failureCode: 'HOST_CANNOT_RESOLVE_DOCKER_DNS',
      hops,
      summary:
        'Host script tried to resolve internal Docker service DNS instead of localhost:<external_port>.',
      fixSnippet: '# .env (host scripts)\nKAFKA_BOOTSTRAP=localhost:19092',
    };
  }

  hops.push({
    hop: 2,
    name: 'Bootstrap TCP / DNS',
    status: 'ok',
    observedValue: `${effectiveBootstrap} -> Docker published port`,
    detail: 'Host connected through published container port mapping to Redpanda.',
  });

  if (config.advertisedListenerMode === 'broken-host-var') {
    const advertisedTarget = 'redpanda:9092';
    hops.push({
      hop: 3,
      name: 'Advertised Listeners',
      status: 'fail',
      observedValue: `MetadataResponse -> ${advertisedTarget}`,
      detail:
        'Broker advertised internal Docker hostname redpanda:9092 to a host client outside the Docker network.',
    });
    hops.push({
      hop: 4,
      name: 'Leader Reconnect',
      status: 'fail',
      observedValue: `${advertisedTarget} -> NXDOMAIN`,
      detail: 'Host client failed when following advertised leader redpanda:9092.',
    });

    return {
      effectiveBootstrap,
      advertisedTarget,
      connected: false,
      failureCode: 'ADVERTISED_LISTENER_MISMATCH',
      hops,
      summary:
        'Host bootstrap reached the mapped port, but broker advertised internal hostname redpanda:9092.',
      fixSnippet:
        'KAFKA_ADVERTISED_LISTENERS: INTERNAL://redpanda:9092,EXTERNAL://localhost:19092',
    };
  }

  const advertisedTarget = 'localhost:19092';
  hops.push({
    hop: 3,
    name: 'Advertised Listeners',
    status: 'ok',
    observedValue: `EXTERNAL -> ${advertisedTarget}`,
    detail: 'Broker matched the EXTERNAL listener on 19092 and advertised localhost:19092.',
  });
  hops.push({
    hop: 4,
    name: 'Leader Reconnect',
    status: 'ok',
    observedValue: `Leader P0..P2 @ ${advertisedTarget}`,
    detail: 'Host client reconnected to partition leaders through localhost:19092.',
  });

  return {
    effectiveBootstrap,
    advertisedTarget,
    connected: true,
    failureCode: 'NONE',
    hops,
    summary: '4-hop host trace healthy: .env localhost:19092 matches EXTERNAL listener.',
    fixSnippet: '# .env\nKAFKA_BOOTSTRAP=localhost:19092',
  };
}

// ============================================================================
// Airflow SqlSensor (poke vs reschedule) & Flink Event-Time Watermarks
// ============================================================================

export interface AirflowSensorInput {
  mode: 'poke' | 'reschedule';
  workerSlots: number;
  sensorCount: number;
  upstreamReadyMinute: number;
  pollIntervalMinutes: number;
  horizonMinutes?: number;
}

export interface AirflowSensorResult {
  deadlocked: boolean;
  peakOccupiedSlots: number;
  freeSlotsDuringWait: number;
  downstreamStartMinute: number | null;
  verdict: string;
}

export function simulateAirflowSensors(input: AirflowSensorInput): AirflowSensorResult {
  const workerSlots = Math.max(1, Math.floor(input.workerSlots));
  const sensorCount = Math.max(1, Math.floor(input.sensorCount));
  const upstreamReadyMinute = Math.max(1, Math.floor(input.upstreamReadyMinute));
  const pollInterval = Math.max(1, Math.floor(input.pollIntervalMinutes));
  const horizon = Math.max(upstreamReadyMinute + 5, Math.floor(input.horizonMinutes ?? 30));

  if (input.mode === 'poke') {
    const occupiedWhileWaiting = Math.min(workerSlots, sensorCount);
    const freeSlotsDuringWait = Math.max(0, workerSlots - occupiedWhileWaiting);
    const deadlocked = sensorCount >= workerSlots;
    const downstreamStartMinute = deadlocked ? null : 1;

    return {
      deadlocked,
      peakOccupiedSlots: occupiedWhileWaiting,
      freeSlotsDuringWait,
      downstreamStartMinute,
      verdict: deadlocked
        ? `DEADLOCK: ${sensorCount} poke sensors pin all ${workerSlots} worker slots until minute ${upstreamReadyMinute} (or forever if the upstream DAG needs one of those slots!).`
        : `${occupiedWhileWaiting}/${workerSlots} slots pinned continuously in poke mode; ${freeSlotsDuringWait} slot(s) remain for other tasks.`,
    };
  }

  // Reschedule mode: sensor occupies 1 slot only during brief poke ticks and frees it while sleeping.
  let peakOccupied = 0;
  let downstreamStartMinute: number | null = null;

  for (let minute = 0; minute <= horizon; minute += 1) {
    const isPollingTick = minute < upstreamReadyMinute && minute % pollInterval === 0;
    const occupied = isPollingTick ? Math.min(workerSlots, sensorCount) : 0;
    if (occupied > peakOccupied) {
      peakOccupied = occupied;
    }
    if (downstreamStartMinute === null && minute >= 1 && occupied < workerSlots) {
      downstreamStartMinute = minute;
    }
  }

  return {
    deadlocked: false,
    peakOccupiedSlots: peakOccupied,
    freeSlotsDuringWait: workerSlots,
    downstreamStartMinute,
    verdict: `Healthy: reschedule mode releases sensor slots to up_for_reschedule between ${pollInterval}-minute pokes, letting other DAG tasks execute at minute ${downstreamStartMinute ?? 1}.`,
  };
}

export interface StreamEvent {
  id: string;
  key: string;
  eventTimeSec: number;
  arrivalTimeSec: number;
  amount: number;
}

export const SAMPLE_WATERMARK_EVENTS: StreamEvent[] = [
  { id: 'ev-1', key: 'merchant-kl', eventTimeSec: 12, arrivalTimeSec: 13, amount: 120 },
  { id: 'ev-2', key: 'merchant-kl', eventTimeSec: 25, arrivalTimeSec: 27, amount: 80 },
  { id: 'ev-3', key: 'merchant-kl', eventTimeSec: 48, arrivalTimeSec: 50, amount: 210 },
  { id: 'ev-4', key: 'merchant-pg', eventTimeSec: 36, arrivalTimeSec: 52, amount: 65 },
  { id: 'ev-5', key: 'merchant-kl', eventTimeSec: 65, arrivalTimeSec: 66, amount: 150 },
  { id: 'ev-6', key: 'merchant-jb', eventTimeSec: 18, arrivalTimeSec: 70, amount: 95 },
];

export type WatermarkDisposition = 'on_time' | 'late_allowed' | 'side_output' | 'dropped';

export interface EvaluatedStreamEvent extends StreamEvent {
  windowLabel: string;
  windowEndSec: number;
  watermarkAtArrival: number;
  disposition: WatermarkDisposition;
}

export interface WatermarkSimulationResult {
  events: EvaluatedStreamEvent[];
  counts: Record<WatermarkDisposition, number>;
  windowTotals: Array<{ windowLabel: string; totalAmount: number; eventCount: number }>;
}

export function simulateFlinkWatermark(
  events: StreamEvent[],
  config: {
    windowSizeSec: number;
    watermarkLagSec: number;
    allowedLatenessSec: number;
    useSideOutput: boolean;
  },
): WatermarkSimulationResult {
  const windowSize = Math.max(5, Math.floor(config.windowSizeSec));
  const watermarkLag = Math.max(0, Math.floor(config.watermarkLagSec));
  const allowedLateness = Math.max(0, Math.floor(config.allowedLatenessSec));

  const sortedByArrival = [...events].sort((a, b) => a.arrivalTimeSec - b.arrivalTimeSec);
  let maxEventTime = 0;

  const counts: Record<WatermarkDisposition, number> = {
    on_time: 0,
    late_allowed: 0,
    side_output: 0,
    dropped: 0,
  };

  const windowMap = new Map<string, { totalAmount: number; eventCount: number }>();
  const evaluated: EvaluatedStreamEvent[] = [];

  for (const ev of sortedByArrival) {
    if (ev.eventTimeSec > maxEventTime) {
      maxEventTime = ev.eventTimeSec;
    }
    const watermark = Math.max(0, maxEventTime - watermarkLag);
    const windowStart = Math.floor(ev.eventTimeSec / windowSize) * windowSize;
    const windowEnd = windowStart + windowSize;
    const windowLabel = `[${windowStart}s, ${windowEnd}s)`;

    let disposition: WatermarkDisposition;
    if (watermark < windowEnd) {
      disposition = 'on_time';
    } else if (watermark <= windowEnd + allowedLateness) {
      disposition = 'late_allowed';
    } else if (config.useSideOutput) {
      disposition = 'side_output';
    } else {
      disposition = 'dropped';
    }

    counts[disposition] += 1;

    if (disposition === 'on_time' || disposition === 'late_allowed') {
      const existing = windowMap.get(windowLabel) ?? { totalAmount: 0, eventCount: 0 };
      windowMap.set(windowLabel, {
        totalAmount: existing.totalAmount + ev.amount,
        eventCount: existing.eventCount + 1,
      });
    }

    evaluated.push({
      ...ev,
      windowLabel,
      windowEndSec: windowEnd,
      watermarkAtArrival: watermark,
      disposition,
    });
  }

  const windowTotals = Array.from(windowMap.entries()).map(([windowLabel, stats]) => ({
    windowLabel,
    totalAmount: stats.totalAmount,
    eventCount: stats.eventCount,
  }));

  return {
    events: evaluated,
    counts,
    windowTotals,
  };
}

// ============================================================================
// Iceberg Time-Travel, Compute Crossover & Hadoop -> Poseidon Map
// ============================================================================

export interface IcebergSnapshot {
  snapshotId: string;
  operation: 'append' | 'overwrite' | 'delete-fix';
  timestampLabel: string;
  rowCount: number;
  revenueMyr: number;
  note: string;
}

export const ICEBERG_SNAPSHOTS: IcebergSnapshot[] = [
  {
    snapshotId: 'snap-101',
    operation: 'append',
    timestampLabel: '2026-11-22 09:00 UTC',
    rowCount: 12_400,
    revenueMyr: 482_100,
    note: 'Initial daily FPX & DuitNow settlement ingestion.',
  },
  {
    snapshotId: 'snap-102',
    operation: 'append',
    timestampLabel: '2026-11-22 12:00 UTC',
    rowCount: 18_950,
    revenueMyr: 749_800,
    note: 'Midday batch partition append across MYR merchants.',
  },
  {
    snapshotId: 'snap-103',
    operation: 'overwrite',
    timestampLabel: '2026-11-22 15:00 UTC',
    rowCount: 18_950,
    revenueMyr: 1_499_600,
    note: 'BUGGY job doubled settlement amount_myr column without idempotent MERGE.',
  },
  {
    snapshotId: 'snap-104',
    operation: 'delete-fix',
    timestampLabel: '2026-11-22 16:15 UTC',
    rowCount: 19_120,
    revenueMyr: 761_200,
    note: 'Rollback/rewrite from snap-102 + clean incremental append.',
  },
];

export function queryIcebergSnapshot(snapshotId: string): IcebergSnapshot {
  return (
    ICEBERG_SNAPSHOTS.find((snap) => snap.snapshotId === snapshotId) ?? ICEBERG_SNAPSHOTS[0]
  );
}

export interface ComputeCrossoverInput {
  dataSizeGb: number;
  joinsCount: number;
  concurrentUsers: number;
  latencyTargetSec: number;
}

export interface ComputeCrossoverVerdict {
  recommendation: 'DuckDB / Polars (Single Node)' | 'Apache Spark / Distributed Cluster';
  crossoverScore: number;
  reasons: string[];
}

export function evaluateComputeCrossover(
  input: ComputeCrossoverInput,
): ComputeCrossoverVerdict {
  const reasons: string[] = [];
  let score = 0;

  if (input.dataSizeGb >= 80) {
    score += 45;
    reasons.push(
      `Dataset (${input.dataSizeGb} GB) exceeds safe single-node RAM/spill envelope for wide shuffles.`,
    );
  } else {
    reasons.push(
      `Dataset (${input.dataSizeGb} GB) fits comfortably in vectorized single-node DuckDB/Polars execution with Parquet pushdown.`,
    );
  }

  if (input.joinsCount >= 4) {
    score += 20;
    reasons.push(`${input.joinsCount} multi-table joins benefit from AQE broadcast/skew mitigation.`);
  }

  if (input.concurrentUsers >= 15) {
    score += 25;
    reasons.push(
      `${input.concurrentUsers} concurrent users require multi-tenant cluster isolation rather than one local process.`,
    );
  }

  if (input.latencyTargetSec <= 5 && input.dataSizeGb < 50 && input.concurrentUsers < 10) {
    score -= 20;
    reasons.push(
      `Sub-${input.latencyTargetSec}s interactive SLA avoids Spark JVM startup & cluster scheduling overhead.`,
    );
  }

  const recommendation =
    score >= 45
      ? 'Apache Spark / Distributed Cluster'
      : 'DuckDB / Polars (Single Node)';

  return {
    recommendation,
    crossoverScore: Math.max(0, Math.min(100, score)),
    reasons,
  };
}

export interface StackMappingRow {
  legacyHadoop: string;
  poseidonModern: string;
  whyItChanged: string;
}

export const HADOOP_TO_POSEIDON_MAP: StackMappingRow[] = [
  {
    legacyHadoop: 'HDFS (coupled compute + NameNode)',
    poseidonModern: 'S3 / GCS + Apache Iceberg',
    whyItChanged:
      'Decouples storage from compute with ACID snapshots, schema evolution, and zero NameNode bottleneck.',
  },
  {
    legacyHadoop: 'MapReduce (disk-spilling batch)',
    poseidonModern: 'Spark 3.5+ AQE / DuckDB / Polars',
    whyItChanged:
      'Vectorized columnar execution in memory & Arrow avoids writing intermediate stages to disk.',
  },
  {
    legacyHadoop: 'Hive Metastore (HMS Thrift)',
    poseidonModern: 'Iceberg REST Catalog / Polaris / Unity',
    whyItChanged:
      'Multi-engine atomic pointer swaps and fine-grained governance without fragile Thrift locks.',
  },
  {
    legacyHadoop: 'Oozie XML workflows',
    poseidonModern: 'Airflow (reschedule/deferrable) / Dagster',
    whyItChanged:
      'Python asset graphs, dynamic task mapping, and non-blocking sensors replace brittle XML.',
  },
  {
    legacyHadoop: 'Flume / Storm',
    poseidonModern: 'Kafka / Redpanda + Apache Flink',
    whyItChanged:
      'Log-compacted durable replay + event-time watermarks with exact-once checkpointing.',
  },
];
