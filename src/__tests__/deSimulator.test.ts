import { describe, it, expect } from 'vitest';
import {
  SAMPLE_WATERMARK_EVENTS,
  createKafkaSimulation,
  evaluateBoundaryTrace,
  evaluateComputeCrossover,
  getTotalLag,
  queryIcebergSnapshot,
  simulateAirflowSensors,
  simulateFlinkWatermark,
  stepKafkaConsumer,
} from '../engines/deSimulator';

describe('deSimulator engines', () => {
  it('traces 4-hop Docker DNS, load_dotenv override, and advertised listeners (P1/C1)', () => {
    const clobbered = evaluateBoundaryTrace({
      runtimeLocation: 'container',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: true,
      advertisedListenerMode: 'split-internal-external',
    });
    expect(clobbered.connected).toBe(false);
    expect(clobbered.failureCode).toBe('DOTENV_CLOBBERED_COMPOSE');
    expect(clobbered.effectiveBootstrap).toBe('localhost:19092');

    const metadataPoison = evaluateBoundaryTrace({
      runtimeLocation: 'container',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'broken-host-var',
    });
    expect(metadataPoison.connected).toBe(false);
    expect(metadataPoison.failureCode).toBe('ADVERTISED_LISTENER_MISMATCH');
    expect(metadataPoison.hops[1].status).toBe('ok');
    expect(metadataPoison.hops[3].status).toBe('fail');

    const healthyContainer = evaluateBoundaryTrace({
      runtimeLocation: 'container',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'split-internal-external',
    });
    expect(healthyContainer.connected).toBe(true);
    expect(healthyContainer.failureCode).toBe('NONE');
    expect(healthyContainer.advertisedTarget).toBe('redpanda:9092');

    const brokenHostDns = evaluateBoundaryTrace({
      runtimeLocation: 'host',
      dotenvHostVar: 'redpanda:9092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'split-internal-external',
    });
    expect(brokenHostDns.connected).toBe(false);
    expect(brokenHostDns.failureCode).toBe('HOST_CANNOT_RESOLVE_DOCKER_DNS');

    const healthyHost = evaluateBoundaryTrace({
      runtimeLocation: 'host',
      dotenvHostVar: 'localhost:19092',
      composeEnvOverride: 'redpanda:9092',
      dotenvOverrideFlag: false,
      advertisedListenerMode: 'split-internal-external',
    });
    expect(healthyHost.connected).toBe(true);
    expect(healthyHost.advertisedTarget).toBe('localhost:19092');
  });

  it('models Kafka rewind poison-pill livelock vs DLQ routing vs blind commit loss (C3)', () => {
    let rewindSim = createKafkaSimulation(3, 6);
    expect(getTotalLag(rewindSim)).toBe(18);

    for (let i = 0; i < 8; i += 1) {
      rewindSim = stepKafkaConsumer(rewindSim, 'rewind_batch', 3);
    }
    expect(rewindSim.poisonLoopDetected).toBe(true);
    expect(rewindSim.committedOffsets[1]).toBe(2);
    expect(getTotalLag(rewindSim)).toBeGreaterThan(0);

    let dlqSim = rewindSim;
    for (let i = 0; i < 10; i += 1) {
      dlqSim = stepKafkaConsumer(dlqSim, 'dlq_route', 3);
    }
    expect(getTotalLag(dlqSim)).toBe(0);
    expect(dlqSim.dlqMessages).toHaveLength(1);
    expect(dlqSim.dlqMessages[0]).toMatchObject({
      partition: 1,
      offset: 2,
      errorType: 'DataError',
    });
    expect(dlqSim.lostOffsets).toHaveLength(0);

    let blindSim = createKafkaSimulation(3, 6);
    for (let i = 0; i < 4; i += 1) {
      blindSim = stepKafkaConsumer(blindSim, 'commit_blindly', 6);
    }
    expect(getTotalLag(blindSim)).toBe(0);
    expect(blindSim.lostOffsets).toHaveLength(2);
  });

  it('logs clean Step 1 commits instead of a false "Lag is 0" (regression)', () => {
    const fresh = createKafkaSimulation(3, 6);
    expect(fresh.lastBatch).toEqual([]);

    const step1 = stepKafkaConsumer(fresh, 'rewind_batch', 3);
    expect(getTotalLag(step1)).toBe(15);
    expect(step1.committedOffsets[0]).toBe(3);
    expect(step1.lastBatch.map((e) => [e.partition, e.offset, e.outcome])).toEqual([
      [0, 0, 'committed'],
      [0, 1, 'committed'],
      [0, 2, 'committed'],
    ]);
    expect(step1.eventsLog[0]).not.toMatch(/Lag is 0/);
    expect(step1.eventsLog[0]).toContain('[Step 1 / rewind_batch]');
    expect(step1.eventsLog[0]).toContain('P0@0..2: 3 records committed.');
    expect(step1.eventsLog[0]).toContain('Lag now 15.');

    // Step 2 hits the transient error at P0@3: rewound, then P1 is polled.
    const step2 = stepKafkaConsumer(step1, 'rewind_batch', 3);
    expect(step2.lastBatch[0]).toMatchObject({ partition: 0, offset: 3, outcome: 'rewound' });
    expect(step2.lastBatch.slice(1).every((e) => e.partition === 1)).toBe(true);

    // A genuinely drained topic is the only case allowed to say "Lag is 0".
    let drained = createKafkaSimulation(3, 6);
    for (let i = 0; i < 6; i += 1) {
      drained = stepKafkaConsumer(drained, 'dlq_route', 6);
    }
    expect(getTotalLag(drained)).toBe(0);
    const idle = stepKafkaConsumer(drained, 'dlq_route', 6);
    expect(idle.lastBatch).toEqual([]);
    expect(idle.eventsLog[0]).toMatch(/Lag is 0/);
  });

  it('models Flink event-time watermark late-data drop, side-output, and allowed lateness', () => {
    const droppedRun = simulateFlinkWatermark(SAMPLE_WATERMARK_EVENTS, {
      windowSizeSec: 30,
      watermarkLagSec: 10,
      allowedLatenessSec: 10,
      useSideOutput: false,
    });
    expect(droppedRun.counts.dropped).toBe(1);
    expect(droppedRun.counts.side_output).toBe(0);

    const sideOutputRun = simulateFlinkWatermark(SAMPLE_WATERMARK_EVENTS, {
      windowSizeSec: 30,
      watermarkLagSec: 10,
      allowedLatenessSec: 10,
      useSideOutput: true,
    });
    expect(sideOutputRun.counts.side_output).toBe(1);
    expect(sideOutputRun.counts.dropped).toBe(0);

    const lateAllowedRun = simulateFlinkWatermark(SAMPLE_WATERMARK_EVENTS, {
      windowSizeSec: 15,
      watermarkLagSec: 0,
      allowedLatenessSec: 10,
      useSideOutput: true,
    });
    expect(lateAllowedRun.counts.late_allowed).toBeGreaterThanOrEqual(1);
  });

  it('detects Airflow SqlSensor poke deadlock vs reschedule and Iceberg/Compute crossover', () => {
    const poke = simulateAirflowSensors({
      mode: 'poke',
      workerSlots: 4,
      sensorCount: 4,
      upstreamReadyMinute: 12,
      pollIntervalMinutes: 3,
    });
    expect(poke.deadlocked).toBe(true);
    expect(poke.freeSlotsDuringWait).toBe(0);

    const reschedule = simulateAirflowSensors({
      mode: 'reschedule',
      workerSlots: 4,
      sensorCount: 4,
      upstreamReadyMinute: 12,
      pollIntervalMinutes: 3,
    });
    expect(reschedule.deadlocked).toBe(false);
    expect(reschedule.freeSlotsDuringWait).toBe(4);

    expect(queryIcebergSnapshot('snap-102').revenueMyr).toBe(749_800);
    expect(
      evaluateComputeCrossover({
        dataSizeGb: 15,
        joinsCount: 2,
        concurrentUsers: 2,
        latencyTargetSec: 2,
      }).recommendation,
    ).toBe('DuckDB / Polars (Single Node)');
    expect(
      evaluateComputeCrossover({
        dataSizeGb: 150,
        joinsCount: 5,
        concurrentUsers: 20,
        latencyTargetSec: 30,
      }).recommendation,
    ).toBe('Apache Spark / Distributed Cluster');
  });
});
