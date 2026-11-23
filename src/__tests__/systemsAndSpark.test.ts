import { describe, expect, it } from 'vitest';
import { CHAOS_DRILLS } from '../data/chaosDrills';
import { FLASHCARDS } from '../data/flashcards';
import {
  SCALA_PATTERNS,
  WAL_CDC_STAGES,
  calculateRaftQuorum,
  compareLsmVsBtree,
  planSparkDag,
  simulateDeliverySemantics,
} from '../engines/sparkEngine';
import {
  POLYGLOT_IDIOMS,
  RUST_PRESETS,
  simulateGoConcurrency,
  simulateRustOwnership,
} from '../engines/systemsEngine';
import type { ChaosDrill, FlashcardTag } from '../types/sandbox';

describe('systemsEngine: Rust Ownership & Borrow Checker', () => {
  it('rejects double mutable borrow (TwoMutBorrows)', () => {
    const result = simulateRustOwnership([
      {
        line: 1,
        code: 'let mut buf = vec![1];',
        kind: 'Alloc',
        binding: 'buf',
        valuePreview: 'Vec[1]',
        note: 'alloc',
      },
      {
        line: 2,
        code: 'let r1 = &mut buf;',
        kind: 'BorrowMut',
        binding: 'r1',
        target: 'buf',
        note: 'first mut',
      },
      {
        line: 3,
        code: 'let r2 = &mut buf;',
        kind: 'BorrowMut',
        binding: 'r2',
        target: 'buf',
        note: 'second mut',
      },
    ]);

    expect(result.compiles).toBe(false);
    expect(result.firstError?.code).toBe('TwoMutBorrows');
  });

  it('catches use-after-move (UseAfterMove)', () => {
    const result = simulateRustOwnership([
      {
        line: 1,
        code: 'let a = String::from("x");',
        kind: 'Alloc',
        binding: 'a',
        valuePreview: 'String("x")',
        note: 'alloc',
      },
      {
        line: 2,
        code: 'let b = a;',
        kind: 'Move',
        binding: 'b',
        target: 'a',
        note: 'move',
      },
      {
        line: 3,
        code: 'println!("{}", a);',
        kind: 'Read',
        binding: 'a',
        note: 'read moved',
      },
    ]);

    expect(result.compiles).toBe(false);
    expect(result.firstError?.code).toBe('UseAfterMove');
  });

  it('allows sequential borrows under Non-Lexical Lifetimes', () => {
    const nllPreset = RUST_PRESETS.find((p) => p.id === 'nll-sequential-borrow');
    expect(nllPreset).toBeDefined();
    if (nllPreset) {
      const result = simulateRustOwnership(nllPreset.operations);
      expect(result.compiles).toBe(true);
      expect(result.firstError).toBeNull();
    }
  });

  it('matches every RUST_PRESETS.willCompile prediction', () => {
    expect(RUST_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of RUST_PRESETS) {
      const sim = simulateRustOwnership(preset.operations);
      expect(sim.compiles).toBe(preset.willCompile);
      expect(sim.steps.length).toBe(preset.operations.length);
    }
  });
});

describe('systemsEngine: Go Concurrency & Idioms', () => {
  it('detects unbuffered channel deadlock when no receiver goroutine runs', () => {
    const res = simulateGoConcurrency({
      goroutines: 2,
      channelBuffer: 0,
      taskCount: 5,
      workerMs: 20,
      deadlineMs: 300,
      hasReceiverGoroutine: false,
      usesContextSelect: true,
    });

    expect(res.status).toBe('deadlock');
    expect(res.completedTasks).toBe(0);
  });

  it('flags goroutine leaks when deadline expires without <-ctx.Done() select', () => {
    const leakRes = simulateGoConcurrency({
      goroutines: 2,
      channelBuffer: 2,
      taskCount: 10,
      workerMs: 50,
      deadlineMs: 120,
      hasReceiverGoroutine: true,
      usesContextSelect: false,
    });
    expect(leakRes.status).toBe('goroutine-leak');
    expect(leakRes.leakedGoroutines).toBeGreaterThan(0);

    const safeRes = simulateGoConcurrency({
      goroutines: 2,
      channelBuffer: 2,
      taskCount: 10,
      workerMs: 50,
      deadlineMs: 120,
      hasReceiverGoroutine: true,
      usesContextSelect: true,
    });
    expect(safeRes.status).toBe('deadline-exceeded');
    expect(safeRes.leakedGoroutines).toBe(0);
  });

  it('completes healthy buffered worker pool within deadline', () => {
    const res = simulateGoConcurrency({
      goroutines: 4,
      channelBuffer: 4,
      taskCount: 12,
      workerMs: 25,
      deadlineMs: 300,
      hasReceiverGoroutine: true,
      usesContextSelect: true,
    });

    expect(res.status).toBe('healthy');
    expect(res.completedTasks).toBe(12);
    expect(res.leakedGoroutines).toBe(0);
    expect(res.throughputTasksPerSec).toBeGreaterThan(0);
  });

  it('covers all four polyglot idiom categories', () => {
    const categories = new Set(POLYGLOT_IDIOMS.map((row) => row.category));
    expect(categories.size).toBe(4);
  });
});

describe('sparkEngine: Spark DAG, Scala Types & Distributed Systems', () => {
  it('keeps narrow-only Spark transformations in a single zero-shuffle stage', () => {
    const plan = planSparkDag({
      inputRows: 1_000_000,
      avgRowBytes: 256,
      partitions: 16,
      skewFactor: 2,
      steps: [
        { id: '1', op: 'filter' },
        { id: '2', op: 'map' },
        { id: '3', op: 'coalesce' },
      ],
    });

    expect(plan.totalStages).toBe(1);
    expect(plan.totalShuffleBytes).toBe(0);
    expect(plan.stages[0]?.dependency).toBe('narrow');
  });

  it('splits wide dependencies into multiple stages and proves reduceByKey beats groupByKey', () => {
    const groupPlan = planSparkDag({
      inputRows: 1_000_000,
      avgRowBytes: 256,
      partitions: 16,
      skewFactor: 5,
      steps: [
        { id: '1', op: 'filter' },
        { id: '2', op: 'groupByKey' },
      ],
    });

    const reducePlan = planSparkDag({
      inputRows: 1_000_000,
      avgRowBytes: 256,
      partitions: 16,
      skewFactor: 5,
      steps: [
        { id: '1', op: 'filter' },
        { id: '2', op: 'reduceByKey' },
      ],
    });

    expect(groupPlan.totalStages).toBe(2);
    expect(reducePlan.totalStages).toBe(2);
    expect(reducePlan.totalShuffleBytes).toBeLessThan(groupPlan.totalShuffleBytes * 0.25);
    expect(groupPlan.warnings.length).toBeGreaterThan(0);
    expect(reducePlan.optimizations.length).toBeGreaterThan(0);
    expect(groupPlan.skewStragglerMultiplier).toBeGreaterThan(
      reducePlan.skewStragglerMultiplier,
    );
  });

  it('computes Raft quorum (N/2)+1 accurately and warns on even clusters', () => {
    expect(calculateRaftQuorum(3)).toMatchObject({
      quorum: 2,
      maxFaultsTolerated: 1,
      isEvenSplitRisk: false,
    });
    expect(calculateRaftQuorum(4)).toMatchObject({
      quorum: 3,
      maxFaultsTolerated: 1,
      isEvenSplitRisk: true,
    });
    expect(calculateRaftQuorum(5)).toMatchObject({
      quorum: 3,
      maxFaultsTolerated: 2,
      isEvenSplitRisk: false,
    });
    expect(calculateRaftQuorum(7)).toMatchObject({
      quorum: 4,
      maxFaultsTolerated: 3,
      isEvenSplitRisk: false,
    });
  });

  it('evaluates LSM vs B-Tree and delivery guarantees accurately', () => {
    const writeHeavy = compareLsmVsBtree({
      writesPerSec: 30_000,
      pointReadsPerSec: 2_000,
      rangeScansPerSec: 100,
    });
    expect(writeHeavy.recommended).toBe('LSM-Tree');

    const readHeavy = compareLsmVsBtree({
      writesPerSec: 500,
      pointReadsPerSec: 15_000,
      rangeScansPerSec: 5_000,
    });
    expect(readHeavy.recommended).toBe('B-Tree');

    const idempotent = simulateDeliverySemantics('at-least-once-idempotent', true, 20);
    expect(idempotent.lostMessages).toBe(0);
    expect(idempotent.duplicatesInSink).toBe(0);

    const atMostOnce = simulateDeliverySemantics('at-most-once', true, 0);
    expect(atMostOnce.lostMessages).toBeGreaterThan(0);

    expect(SCALA_PATTERNS.length).toBeGreaterThanOrEqual(5);
    expect(WAL_CDC_STAGES.length).toBe(5);
  });
});

describe('CHAOS_DRILLS & FLASHCARDS data integrity', () => {
  it('contains >= 16 unique chaos drills covering all 7 tracks with valid options', () => {
    expect(CHAOS_DRILLS.length).toBeGreaterThanOrEqual(16);

    const ids = new Set<string>();
    const tracks = new Set<ChaosDrill['track']>();

    for (const drill of CHAOS_DRILLS) {
      expect(ids.has(drill.id)).toBe(false);
      ids.add(drill.id);
      tracks.add(drill.track);

      expect(drill.options.length).toBeGreaterThanOrEqual(3);
      const optionIds = drill.options.map((o) => o.id);
      expect(optionIds).toContain(drill.correctOptionId);
      expect(drill.rootCause.trim().length).toBeGreaterThan(10);
      expect(drill.preventionRule.trim().length).toBeGreaterThan(10);
    }

    const expectedTracks: ChaosDrill['track'][] = [
      'de',
      'mlops',
      'genai',
      'rust',
      'go',
      'scala',
      'vm',
    ];
    for (const track of expectedTracks) {
      expect(tracks.has(track)).toBe(true);
    }
  });

  it('contains >= 60 unique flashcards covering all 7 FlashcardTag categories', () => {
    expect(FLASHCARDS.length).toBeGreaterThanOrEqual(60);

    const ids = new Set<string>();
    const countsByTag: Record<FlashcardTag, number> = {
      de: 0,
      mlops: 0,
      genai: 0,
      rust: 0,
      go: 0,
      scala: 0,
      theory: 0,
      git: 0,
      gcp: 0,
      k8s: 0,
    };

    for (const card of FLASHCARDS) {
      expect(ids.has(card.id)).toBe(false);
      ids.add(card.id);
      countsByTag[card.tag] += 1;
      expect(card.prompt.trim().length).toBeGreaterThan(8);
      expect(card.answer.trim().length).toBeGreaterThan(10);
      expect(card.pitfall.trim().length).toBeGreaterThan(8);
    }

    const coreTags: FlashcardTag[] = ['de', 'mlops', 'genai', 'rust', 'go', 'scala', 'theory'];
    for (const tag of coreTags) {
      expect(countsByTag[tag]).toBeGreaterThanOrEqual(9);
    }
  });
});
