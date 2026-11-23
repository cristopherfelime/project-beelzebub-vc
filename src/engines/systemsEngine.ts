export type RustOpKind =
  | 'Alloc'
  | 'Move'
  | 'BorrowShared'
  | 'BorrowMut'
  | 'Read'
  | 'Write'
  | 'EndBorrow'
  | 'Drop';

export type RustErrorCode =
  | 'UseAfterMove'
  | 'TwoMutBorrows'
  | 'SharedWhileMut'
  | 'MutWhileShared'
  | 'UseAfterDrop'
  | 'WriteThroughSharedRef';

export interface RustOperation {
  line: number;
  code: string;
  kind: RustOpKind;
  binding: string;
  target?: string;
  valuePreview?: string;
  note: string;
}

export interface RustDiagnostic {
  code: RustErrorCode;
  line: number;
  binding: string;
  message: string;
  fixHint: string;
}

export interface BindingState {
  name: string;
  kind: 'owner' | 'shared-ref' | 'mut-ref';
  status: 'alive' | 'moved' | 'dropped';
  heapId: string;
  valuePreview: string;
  targetOwner?: string;
  sharedBorrows: string[];
  mutBorrow: string | null;
}

export interface RustStepSnapshot {
  stepIndex: number;
  operation: RustOperation;
  bindings: BindingState[];
  diagnostic: RustDiagnostic | null;
  compiledSoFar: boolean;
}

export interface RustSimulationResult {
  compiles: boolean;
  firstError: RustDiagnostic | null;
  steps: RustStepSnapshot[];
  activeHeapIds: string[];
}

export interface RustSnippetPreset {
  id: string;
  title: string;
  summary: string;
  willCompile: boolean;
  challengeQuestion: string;
  explanation: string;
  codeLines: string[];
  operations: RustOperation[];
}

function cloneBindings(map: Map<string, BindingState>): BindingState[] {
  return Array.from(map.values()).map((entry) => ({
    ...entry,
    sharedBorrows: [...entry.sharedBorrows],
  }));
}

function makeDiagnostic(
  code: RustErrorCode,
  op: RustOperation,
  message: string,
  fixHint: string,
): RustDiagnostic {
  return {
    code,
    line: op.line,
    binding: op.binding,
    message,
    fixHint,
  };
}

function checkTargetUsable(
  op: RustOperation,
  targetName: string | undefined,
  bindings: Map<string, BindingState>,
): { target: BindingState | null; error: RustDiagnostic | null } {
  if (!targetName) {
    return {
      target: null,
      error: makeDiagnostic(
        'UseAfterDrop',
        op,
        `Operation ${op.kind} requires a target binding.`,
        'Provide a live owner binding as the operation target.',
      ),
    };
  }
  const target = bindings.get(targetName);
  if (!target) {
    return {
      target: null,
      error: makeDiagnostic(
        'UseAfterDrop',
        op,
        `Binding "${targetName}" does not exist in scope at line ${op.line}.`,
        `Declare "${targetName}" before borrowing or moving it.`,
      ),
    };
  }
  if (target.status === 'moved') {
    return {
      target: null,
      error: makeDiagnostic(
        'UseAfterMove',
        op,
        `Borrow/use of moved value "${targetName}" (E0382). Ownership already transferred to another binding.`,
        `Borrow "&${targetName}" instead of moving, or clone explicitly before the move.`,
      ),
    };
  }
  if (target.status === 'dropped') {
    return {
      target: null,
      error: makeDiagnostic(
        'UseAfterDrop',
        op,
        `Value "${targetName}" was already dropped before line ${op.line}.`,
        'Keep the owner alive for the full lifetime of any reference.',
      ),
    };
  }
  return { target, error: null };
}

export function simulateRustOwnership(operations: RustOperation[]): RustSimulationResult {
  const bindings = new Map<string, BindingState>();
  const steps: RustStepSnapshot[] = [];
  let allocCounter = 0;
  let firstError: RustDiagnostic | null = null;

  operations.forEach((op, stepIndex) => {
    if (firstError !== null) {
      steps.push({
        stepIndex,
        operation: op,
        bindings: cloneBindings(bindings),
        diagnostic: null,
        compiledSoFar: false,
      });
      return;
    }

    let stepError: RustDiagnostic | null = null;

    switch (op.kind) {
      case 'Alloc': {
        allocCounter += 1;
        const heapId = `0x${(0x1000 + allocCounter * 16).toString(16)}`;
        bindings.set(op.binding, {
          name: op.binding,
          kind: 'owner',
          status: 'alive',
          heapId,
          valuePreview: op.valuePreview ?? '()',
          sharedBorrows: [],
          mutBorrow: null,
        });
        break;
      }

      case 'Move': {
        const checked = checkTargetUsable(op, op.target, bindings);
        if (checked.error || !checked.target) {
          stepError = checked.error;
          break;
        }
        const source = checked.target;
        if (source.sharedBorrows.length > 0 || source.mutBorrow !== null) {
          stepError = makeDiagnostic(
            'SharedWhileMut',
            op,
            `Cannot move out of "${source.name}" because it is currently borrowed (${source.mutBorrow ?? source.sharedBorrows.join(', ')}).`,
            'Ensure all references stop being used (NLL ends borrow) before moving the owner.',
          );
          break;
        }
        source.status = 'moved';
        bindings.set(op.binding, {
          name: op.binding,
          kind: 'owner',
          status: 'alive',
          heapId: source.heapId,
          valuePreview: op.valuePreview ?? source.valuePreview,
          sharedBorrows: [],
          mutBorrow: null,
        });
        break;
      }

      case 'BorrowShared': {
        const checked = checkTargetUsable(op, op.target, bindings);
        if (checked.error || !checked.target) {
          stepError = checked.error;
          break;
        }
        const owner = checked.target;
        if (owner.mutBorrow !== null) {
          stepError = makeDiagnostic(
            'SharedWhileMut',
            op,
            `Cannot borrow "${owner.name}" as immutable because it is also borrowed as mutable by "${owner.mutBorrow}" (E0502).`,
            `Finish mutating through "${owner.mutBorrow}" before creating shared "&${owner.name}" borrows.`,
          );
          break;
        }
        owner.sharedBorrows.push(op.binding);
        bindings.set(op.binding, {
          name: op.binding,
          kind: 'shared-ref',
          status: 'alive',
          heapId: owner.heapId,
          valuePreview: `&${owner.valuePreview}`,
          targetOwner: owner.name,
          sharedBorrows: [],
          mutBorrow: null,
        });
        break;
      }

      case 'BorrowMut': {
        const checked = checkTargetUsable(op, op.target, bindings);
        if (checked.error || !checked.target) {
          stepError = checked.error;
          break;
        }
        const owner = checked.target;
        if (owner.mutBorrow !== null) {
          stepError = makeDiagnostic(
            'TwoMutBorrows',
            op,
            `Cannot borrow "${owner.name}" as mutable more than once at a time; "${owner.mutBorrow}" already holds &mut (E0499).`,
            `Let "${owner.mutBorrow}" finish its last use before taking "&mut ${owner.name}".`,
          );
          break;
        }
        if (owner.sharedBorrows.length > 0) {
          stepError = makeDiagnostic(
            'MutWhileShared',
            op,
            `Cannot borrow "${owner.name}" as mutable because immutable borrow(s) [${owner.sharedBorrows.join(', ')}] are still active (E0502).`,
            'Stop using all "&T" readers before requesting "&mut T" (Non-Lexical Lifetimes).',
          );
          break;
        }
        owner.mutBorrow = op.binding;
        bindings.set(op.binding, {
          name: op.binding,
          kind: 'mut-ref',
          status: 'alive',
          heapId: owner.heapId,
          valuePreview: `&mut ${owner.valuePreview}`,
          targetOwner: owner.name,
          sharedBorrows: [],
          mutBorrow: null,
        });
        break;
      }

      case 'Read': {
        const checked = checkTargetUsable(op, op.binding, bindings);
        if (checked.error || !checked.target) {
          stepError = checked.error;
          break;
        }
        const subject = checked.target;
        if (subject.kind === 'owner' && subject.mutBorrow !== null) {
          stepError = makeDiagnostic(
            'SharedWhileMut',
            op,
            `Cannot read owner "${subject.name}" while active mutable borrow "${subject.mutBorrow}" exists (E0502).`,
            `Read through "${subject.mutBorrow}" or end the mutable borrow first.`,
          );
          break;
        }
        if (subject.targetOwner) {
          const ownerCheck = checkTargetUsable(op, subject.targetOwner, bindings);
          if (ownerCheck.error) {
            stepError = ownerCheck.error;
          }
        }
        break;
      }

      case 'Write': {
        const checked = checkTargetUsable(op, op.binding, bindings);
        if (checked.error || !checked.target) {
          stepError = checked.error;
          break;
        }
        const writer = checked.target;
        if (writer.kind === 'shared-ref') {
          stepError = makeDiagnostic(
            'WriteThroughSharedRef',
            op,
            `Cannot assign through shared reference "${writer.name}" (&T is immutable; use &mut T or interior mutability).`,
            'Take an exclusive &mut T borrow instead of &T when mutating.',
          );
          break;
        }
        if (
          writer.kind === 'owner' &&
          (writer.sharedBorrows.length > 0 || writer.mutBorrow !== null)
        ) {
          stepError = makeDiagnostic(
            'MutWhileShared',
            op,
            `Cannot mutate "${writer.name}" while borrows remain active.`,
            'Wait until active borrows expire before mutating the owner directly.',
          );
          break;
        }
        if (op.valuePreview !== undefined) {
          if (writer.kind === 'owner') {
            writer.valuePreview = op.valuePreview;
          } else if (writer.kind === 'mut-ref' && writer.targetOwner) {
            const owner = bindings.get(writer.targetOwner);
            if (owner && owner.status === 'alive') {
              owner.valuePreview = op.valuePreview;
              writer.valuePreview = `&mut ${op.valuePreview}`;
            }
          }
        }
        break;
      }

      case 'EndBorrow': {
        const ref = bindings.get(op.binding);
        if (ref && ref.status === 'alive') {
          ref.status = 'dropped';
          if (ref.targetOwner) {
            const owner = bindings.get(ref.targetOwner);
            if (owner) {
              if (ref.kind === 'shared-ref') {
                owner.sharedBorrows = owner.sharedBorrows.filter((name) => name !== ref.name);
              } else if (ref.kind === 'mut-ref' && owner.mutBorrow === ref.name) {
                owner.mutBorrow = null;
              }
            }
          }
        }
        break;
      }

      case 'Drop': {
        const target = bindings.get(op.binding);
        if (target && target.status === 'alive') {
          if (target.sharedBorrows.length > 0 || target.mutBorrow !== null) {
            stepError = makeDiagnostic(
              'SharedWhileMut',
              op,
              `Cannot drop "${target.name}" while borrowed by ${target.mutBorrow ?? target.sharedBorrows.join(', ')}.`,
              'End all borrows before the owner leaves scope.',
            );
            break;
          }
          target.status = 'dropped';
        }
        break;
      }
    }

    if (stepError !== null) {
      firstError = stepError;
    }

    steps.push({
      stepIndex,
      operation: op,
      bindings: cloneBindings(bindings),
      diagnostic: stepError,
      compiledSoFar: firstError === null,
    });
  });

  const activeHeapIds = Array.from(
    new Set(
      Array.from(bindings.values())
        .filter((entry) => entry.kind === 'owner' && entry.status === 'alive')
        .map((entry) => entry.heapId),
    ),
  );

  return {
    compiles: firstError === null,
    firstError,
    steps,
    activeHeapIds,
  };
}

export const RUST_PRESETS: RustSnippetPreset[] = [
  {
    id: 'use-after-move',
    title: 'Use After Move (E0382)',
    summary: 'Moving a String invalidates the original binding unless cloned or borrowed.',
    willCompile: false,
    challengeQuestion: 'Will rustc compile this sequence when s1 is printed after moving to s2?',
    explanation:
      'String owns heap memory without implementing Copy. Moving s1 into s2 transfers ownership so s1 is uninitialized afterwards.',
    codeLines: [
      'let s1 = String::from("kafka-batch");',
      'let s2 = s1;',
      'println!("{}", s1); // <- Use of moved value!',
    ],
    operations: [
      {
        line: 1,
        code: 'let s1 = String::from("kafka-batch");',
        kind: 'Alloc',
        binding: 's1',
        valuePreview: 'String("kafka-batch")',
        note: 'Allocates heap buffer and assigns ownership to s1.',
      },
      {
        line: 2,
        code: 'let s2 = s1;',
        kind: 'Move',
        binding: 's2',
        target: 's1',
        note: 'Moves ownership from s1 -> s2; s1 becomes moved.',
      },
      {
        line: 3,
        code: 'println!("{}", s1);',
        kind: 'Read',
        binding: 's1',
        note: 'Attempts to read s1 after ownership already moved.',
      },
    ],
  },
  {
    id: 'double-mut-borrow',
    title: 'Double Mutable Borrow (E0499)',
    summary: 'Two simultaneous &mut references to the same buffer risk aliasing races.',
    willCompile: false,
    challengeQuestion: 'Can two active &mut references to buf coexist across line 3?',
    explanation:
      'Rust enforces XOR mutability: only one &mut T may be active for a value at any point so data races are impossible at compile time.',
    codeLines: [
      'let mut buf = vec![10, 20];',
      'let r1 = &mut buf;',
      'let r2 = &mut buf;',
      'r1.push(30);',
    ],
    operations: [
      {
        line: 1,
        code: 'let mut buf = vec![10, 20];',
        kind: 'Alloc',
        binding: 'buf',
        valuePreview: 'Vec[10, 20]',
        note: 'Allocates mutable Vec owned by buf.',
      },
      {
        line: 2,
        code: 'let r1 = &mut buf;',
        kind: 'BorrowMut',
        binding: 'r1',
        target: 'buf',
        note: 'r1 takes exclusive mutable access to buf.',
      },
      {
        line: 3,
        code: 'let r2 = &mut buf;',
        kind: 'BorrowMut',
        binding: 'r2',
        target: 'buf',
        note: 'Requests a second &mut buf while r1 is still live!',
      },
    ],
  },
  {
    id: 'mut-while-shared',
    title: 'Mutable While Shared Borrow Active (E0502)',
    summary: 'Mutating while readers hold &T could invalidate pointers or iterators.',
    willCompile: false,
    challengeQuestion: 'Will rustc allow taking &mut cfg while r1 and r2 are still used later?',
    explanation:
      'Because r1 is read again after w is created, the shared borrow lifetime overlaps the mutable borrow request.',
    codeLines: [
      'let mut cfg = String::from("v1");',
      'let r1 = &cfg;',
      'let r2 = &cfg;',
      'let w = &mut cfg;',
      'println!("{} {}", r1, r2);',
    ],
    operations: [
      {
        line: 1,
        code: 'let mut cfg = String::from("v1");',
        kind: 'Alloc',
        binding: 'cfg',
        valuePreview: 'String("v1")',
        note: 'Allocates cfg on heap.',
      },
      {
        line: 2,
        code: 'let r1 = &cfg;',
        kind: 'BorrowShared',
        binding: 'r1',
        target: 'cfg',
        note: 'First shared reader r1 borrows &cfg.',
      },
      {
        line: 3,
        code: 'let r2 = &cfg;',
        kind: 'BorrowShared',
        binding: 'r2',
        target: 'cfg',
        note: 'Second shared reader r2 borrows &cfg (allowed!).',
      },
      {
        line: 4,
        code: 'let w = &mut cfg;',
        kind: 'BorrowMut',
        binding: 'w',
        target: 'cfg',
        note: 'Requests &mut cfg before r1/r2 have finished!',
      },
    ],
  },
  {
    id: 'nll-sequential-borrow',
    title: 'NLL Sequential Borrow (Compiles)',
    summary: 'Non-Lexical Lifetimes end a shared borrow right after its final use.',
    willCompile: true,
    challengeQuestion: 'Does Non-Lexical Lifetimes (NLL) allow &mut payload after r1 finishes?',
    explanation:
      'Modern Rust ends r1 at its last use (line 3), so &mut payload on line 4 sees zero active borrows and compiles cleanly.',
    codeLines: [
      'let mut payload = String::from("order-1");',
      'let r1 = &payload;',
      'println!("preview: {}", r1); // last use of r1',
      'let w1 = &mut payload;',
      'w1.push_str("-verified");',
      'println!("final: {}", payload);',
    ],
    operations: [
      {
        line: 1,
        code: 'let mut payload = String::from("order-1");',
        kind: 'Alloc',
        binding: 'payload',
        valuePreview: 'String("order-1")',
        note: 'Allocates mutable payload.',
      },
      {
        line: 2,
        code: 'let r1 = &payload;',
        kind: 'BorrowShared',
        binding: 'r1',
        target: 'payload',
        note: 'Shared reader r1 starts.',
      },
      {
        line: 3,
        code: 'println!("preview: {}", r1);',
        kind: 'Read',
        binding: 'r1',
        note: 'Final read through r1.',
      },
      {
        line: 3,
        code: '// NLL ends r1 lifetime',
        kind: 'EndBorrow',
        binding: 'r1',
        note: 'NLL releases r1 because it is never used again.',
      },
      {
        line: 4,
        code: 'let w1 = &mut payload;',
        kind: 'BorrowMut',
        binding: 'w1',
        target: 'payload',
        note: 'Exclusive &mut borrow succeeds with 0 readers active.',
      },
      {
        line: 5,
        code: 'w1.push_str("-verified");',
        kind: 'Write',
        binding: 'w1',
        valuePreview: 'String("order-1-verified")',
        note: 'Mutates heap string in-place through w1.',
      },
      {
        line: 5,
        code: '// NLL ends w1 lifetime',
        kind: 'EndBorrow',
        binding: 'w1',
        note: 'w1 expires after its final mutation.',
      },
      {
        line: 6,
        code: 'println!("final: {}", payload);',
        kind: 'Read',
        binding: 'payload',
        note: 'Owner payload can now be read safely again.',
      },
      {
        line: 6,
        code: '// scope ends: drop(payload)',
        kind: 'Drop',
        binding: 'payload',
        note: 'Heap buffer freed deterministically without GC.',
      },
    ],
  },
  {
    id: 'multi-shared-zero-copy',
    title: 'Multi-Reader Zero-Copy Frame (Compiles)',
    summary: 'Multiple immutable &T borrows read the same buffer concurrently without copying.',
    willCompile: true,
    challengeQuestion: 'Can parser and metrics both hold &frame at the exact same time?',
    explanation:
      'Any number of immutable &T references may coexist safely because nobody can mutate the underlying bytes.',
    codeLines: [
      'let frame = String::from("batch-42");',
      'let parser = &frame;',
      'let metrics = &frame;',
      'inspect(parser);',
      'count_bytes(metrics);',
    ],
    operations: [
      {
        line: 1,
        code: 'let frame = String::from("batch-42");',
        kind: 'Alloc',
        binding: 'frame',
        valuePreview: 'String("batch-42")',
        note: 'Allocates zero-copy source frame.',
      },
      {
        line: 2,
        code: 'let parser = &frame;',
        kind: 'BorrowShared',
        binding: 'parser',
        target: 'frame',
        note: 'First immutable reference created.',
      },
      {
        line: 3,
        code: 'let metrics = &frame;',
        kind: 'BorrowShared',
        binding: 'metrics',
        target: 'frame',
        note: 'Second concurrent immutable reference created.',
      },
      {
        line: 4,
        code: 'inspect(parser);',
        kind: 'Read',
        binding: 'parser',
        note: 'Reads via parser.',
      },
      {
        line: 5,
        code: 'count_bytes(metrics);',
        kind: 'Read',
        binding: 'metrics',
        note: 'Reads via metrics.',
      },
      {
        line: 5,
        code: '// NLL ends parser & metrics',
        kind: 'EndBorrow',
        binding: 'parser',
        note: 'Releases parser borrow.',
      },
      {
        line: 5,
        code: '// NLL ends metrics',
        kind: 'EndBorrow',
        binding: 'metrics',
        note: 'Releases metrics borrow.',
      },
      {
        line: 5,
        code: '// scope ends: drop(frame)',
        kind: 'Drop',
        binding: 'frame',
        note: 'Drops frame cleanly at scope end.',
      },
    ],
  },
];

export interface GoSimConfig {
  goroutines: number;
  channelBuffer: number;
  taskCount: number;
  workerMs: number;
  deadlineMs: number;
  hasReceiverGoroutine: boolean;
  usesContextSelect: boolean;
}

export type GoSimStatus = 'healthy' | 'deadlock' | 'deadline-exceeded' | 'goroutine-leak';

export interface GoTimelineEvent {
  tickMs: number;
  actor: string;
  event: string;
  level: 'ok' | 'warn' | 'err';
}

export interface GoSimResult {
  status: GoSimStatus;
  completedTasks: number;
  totalTasks: number;
  totalLatencyMs: number;
  throughputTasksPerSec: number;
  maxQueueDepth: number;
  leakedGoroutines: number;
  diagnosis: string;
  recommendation: string;
  timeline: GoTimelineEvent[];
}

export function simulateGoConcurrency(config: GoSimConfig): GoSimResult {
  const goroutines = Math.max(0, Math.floor(config.goroutines));
  const channelBuffer = Math.max(0, Math.floor(config.channelBuffer));
  const taskCount = Math.max(0, Math.floor(config.taskCount));
  const workerMs = Math.max(1, Math.floor(config.workerMs));
  const deadlineMs = Math.max(1, Math.floor(config.deadlineMs));

  const timeline: GoTimelineEvent[] = [];

  if (taskCount === 0) {
    timeline.push({
      tickMs: 0,
      actor: 'main',
      event: '0 tasks queued; channel closed cleanly.',
      level: 'ok',
    });
    return {
      status: 'healthy',
      completedTasks: 0,
      totalTasks: 0,
      totalLatencyMs: 0,
      throughputTasksPerSec: 0,
      maxQueueDepth: 0,
      leakedGoroutines: 0,
      diagnosis: 'Idle pool completed cleanly with zero work queued.',
      recommendation: 'Adjust task count above 0 to test worker scheduling.',
      timeline,
    };
  }

  // Unbuffered or undersized channel without an active concurrent receiver blocks main forever
  if ((!config.hasReceiverGoroutine || goroutines === 0) && taskCount > channelBuffer) {
    const sentBeforeBlock = channelBuffer;
    timeline.push({
      tickMs: 0,
      actor: 'producer',
      event: `Buffer size=${channelBuffer}. Sent ${sentBeforeBlock} item(s) before blocking on ch <- job.`,
      level: 'warn',
    });
    timeline.push({
      tickMs: 1,
      actor: 'runtime',
      event: 'fatal error: all goroutines are asleep - deadlock!',
      level: 'err',
    });
    return {
      status: 'deadlock',
      completedTasks: 0,
      totalTasks: taskCount,
      totalLatencyMs: 0,
      throughputTasksPerSec: 0,
      maxQueueDepth: channelBuffer,
      leakedGoroutines: 0,
      diagnosis:
        !config.hasReceiverGoroutine
          ? `No receiver goroutine is draining ch (buffer=${channelBuffer}). Producer blocked on send #${sentBeforeBlock + 1}.`
          : `Worker pool size is 0 with channel buffer=${channelBuffer}; nobody can drain task #${sentBeforeBlock + 1}.`,
      recommendation:
        'Spawn worker goroutines before sending into the channel (or send from a separate producer goroutine and close(ch)).',
      timeline,
    };
  }

  const effWorkers = Math.max(1, Math.min(goroutines, taskCount));
  const waves = Math.ceil(taskCount / effWorkers);
  const handshakePenaltyMs = channelBuffer === 0 ? 4 : 0;
  const waveMs = workerMs + handshakePenaltyMs;
  const neededMs = waves * waveMs;
  const maxQueueDepth = Math.min(channelBuffer, Math.max(0, taskCount - effWorkers));

  timeline.push({
    tickMs: 0,
    actor: 'main',
    event: `Launched ${effWorkers} worker goroutine(s), buffer=${channelBuffer}, deadline=${deadlineMs}ms.`,
    level: 'ok',
  });

  if (neededMs > deadlineMs) {
    const completedWaves = Math.floor(deadlineMs / waveMs);
    const completedTasks = Math.min(taskCount, completedWaves * effWorkers);
    const pendingTasks = taskCount - completedTasks;

    timeline.push({
      tickMs: deadlineMs,
      actor: 'context',
      event: `Deadline exceeded at ${deadlineMs}ms (${completedTasks}/${taskCount} completed; ${neededMs}ms needed).`,
      level: 'warn',
    });

    if (!config.usesContextSelect) {
      const leakedGoroutines = Math.min(effWorkers, Math.max(1, pendingTasks));
      timeline.push({
        tickMs: deadlineMs + 1,
        actor: 'workers',
        event: `${leakedGoroutines} worker(s) blocked indefinitely on channel without <-ctx.Done() branch!`,
        level: 'err',
      });
      return {
        status: 'goroutine-leak',
        completedTasks,
        totalTasks: taskCount,
        totalLatencyMs: deadlineMs,
        throughputTasksPerSec: Number(((completedTasks / deadlineMs) * 1000).toFixed(1)),
        maxQueueDepth,
        leakedGoroutines,
        diagnosis: `Context timed out at ${deadlineMs}ms, but workers lacked select { case <-ctx.Done(): } and leaked ${leakedGoroutines} goroutine(s).`,
        recommendation:
          'Wrap every channel send/receive inside select { case <-ctx.Done(): return ctx.Err() ... } and await sync.WaitGroup.',
        timeline,
      };
    }

    timeline.push({
      tickMs: deadlineMs + 1,
      actor: 'workers',
      event: 'All workers observed <-ctx.Done() and exited cleanly with 0 leaks.',
      level: 'ok',
    });

    return {
      status: 'deadline-exceeded',
      completedTasks,
      totalTasks: taskCount,
      totalLatencyMs: deadlineMs,
      throughputTasksPerSec: Number(((completedTasks / deadlineMs) * 1000).toFixed(1)),
      maxQueueDepth,
      leakedGoroutines: 0,
      diagnosis: `Context timed out after ${completedTasks}/${taskCount} tasks, and <-ctx.Done() prevented goroutine leaks.`,
      recommendation:
        'Increase goroutines, shorten worker latency, or raise context.WithTimeout above ' +
        `${neededMs}ms.`,
      timeline,
    };
  }

  timeline.push({
    tickMs: neededMs,
    actor: 'workers',
    event: `Finished all ${taskCount} task(s) across ${waves} wave(s); WaitGroup released.`,
    level: 'ok',
  });

  return {
    status: 'healthy',
    completedTasks: taskCount,
    totalTasks: taskCount,
    totalLatencyMs: neededMs,
    throughputTasksPerSec: Number(((taskCount / Math.max(1, neededMs)) * 1000).toFixed(1)),
    maxQueueDepth,
    leakedGoroutines: 0,
    diagnosis: `Healthy pool: ${effWorkers} worker(s) processed ${taskCount} tasks in ${neededMs}ms (buffer=${channelBuffer}).`,
    recommendation:
      channelBuffer === 0
        ? 'Unbuffered synchronization works, though adding a modest buffer reduces producer/consumer lockstep jitter.'
        : 'Bounded worker pool + context cancellation is production-safe.',
    timeline,
  };
}

export type IdiomCategory =
  | 'Error Handling'
  | 'Async & Concurrency'
  | 'Interfaces / Traits / Protocols'
  | 'Memory & Zero-Copy';

export interface PolyglotIdiomRow {
  id: string;
  category: IdiomCategory;
  concept: string;
  python: string;
  rust: string;
  go: string;
  keyTakeaway: string;
}

export const POLYGLOT_IDIOMS: PolyglotIdiomRow[] = [
  {
    id: 'err-propagation',
    category: 'Error Handling',
    concept: 'Expected Failure Propagation',
    python:
      'try:\n    rec = parse(raw)\nexcept ValueError as err:\n    raise DomainError(err) from err',
    rust:
      'let rec = parse(raw)\n    .map_err(DomainError::Parse)?;',
    go:
      'rec, err := parse(raw)\nif err != nil {\n    return fmt.Errorf("parse: %w", err)\n}',
    keyTakeaway:
      'Python uses exceptions out-of-band; Rust encodes errors in Result<T, E> with ?; Go returns explicit (T, error) values.',
  },
  {
    id: 'err-optional',
    category: 'Error Handling',
    concept: 'Missing / Nullable Values',
    python:
      'user: User | None = cache.get(uid)\nif user is None:\n    return default_user',
    rust:
      'let user = cache.get(&uid)\n    .unwrap_or(&DEFAULT_USER);',
    go:
      'user, ok := cache[uid]\nif !ok {\n    return defaultUser\n}',
    keyTakeaway:
      'Rust forces Option<T> unwrapping at compile time; Go uses comma-ok idioms or nil pointers; Python relies on static type checkers.',
  },
  {
    id: 'async-fanout',
    category: 'Async & Concurrency',
    concept: 'Bounded Concurrent Worker Pool',
    python:
      'sem = asyncio.Semaphore(8)\nasync def run(x):\n    async with sem: return await work(x)',
    rust:
      'let sem = Arc::new(Semaphore::new(8));\nlet _permit = sem.acquire().await?;',
    go:
      'sem := make(chan struct{}, 8)\nsem <- struct{}{}\ndefer func() { <-sem }()',
    keyTakeaway:
      'Python/Rust tasks run cooperatively on an async runtime; Go schedules M:N goroutines preemptively over channels.',
  },
  {
    id: 'async-cancel',
    category: 'Async & Concurrency',
    concept: 'Cancellation & Deadlines',
    python:
      'async with asyncio.timeout(2.0):\n    await fetch_batch()',
    rust:
      'tokio::time::timeout(Duration::from_secs(2), fetch_batch()).await?',
    go:
      'ctx, cancel := context.WithTimeout(parent, 2*time.Second)\ndefer cancel()',
    keyTakeaway:
      'Rust drops the Future when cancelled; Go passes context.Context and expects workers to select on <-ctx.Done().',
  },
  {
    id: 'iface-polymorphism',
    category: 'Interfaces / Traits / Protocols',
    concept: 'Structural vs Explicit Polymorphism',
    python:
      'class Sink(Protocol):\n    def write(self, b: bytes) -> None: ...',
    rust:
      'trait Sink {\n    fn write(&mut self, b: &[u8]) -> Result<()>;\n}',
    go:
      'type Sink interface {\n    Write(b []byte) error\n}',
    keyTakeaway:
      'Python Protocol and Go interface are structural (duck-typed statically); Rust trait requires explicit impl blocks.',
  },
  {
    id: 'iface-dispatch',
    category: 'Interfaces / Traits / Protocols',
    concept: 'Static vs Dynamic Dispatch',
    python:
      '# Always dynamic attribute lookup at runtime\nsink.write(payload)',
    rust:
      '// Monomorphized static vs dyn\nfn flush<S: Sink>(s: &mut S)\nfn flush_dyn(s: &mut dyn Sink)',
    go:
      '// Interface fat pointer (itab + data)\nfunc flush(s Sink) { _ = s.Write(b) }',
    keyTakeaway:
      'Rust generics monomorphize to zero-cost direct calls; Go interfaces use an itab vtable.',
  },
  {
    id: 'mem-slice',
    category: 'Memory & Zero-Copy',
    concept: 'Zero-Copy Borrowed Sub-Slices',
    python:
      'view = memoryview(buf)[offset:end]\n# Warning: str/bytes slicing copies!',
    rust:
      'let view: &[u8] = &buf[offset..end];\n// Lifetime ties view to buf at compile time',
    go:
      'view := buf[offset:end]\n// Shares backing array; append may alias!',
    keyTakeaway:
      'Rust &[u8] forbids aliasing mutations while borrowed; Go slices share backing arrays silently.',
  },
  {
    id: 'mem-ownership',
    category: 'Memory & Zero-Copy',
    concept: 'Lifetime & Reclamation',
    python:
      'Refcounting + cyclic GC\n# Deterministic release via `with` context managers',
    rust:
      'Compile-time RAII / Drop\n# Zero GC pauses; freed exactly when owner leaves scope',
    go:
      'Concurrent tri-color mark-sweep GC\n# Escape analysis keeps non-escaping values on stack',
    keyTakeaway:
      'Rust eliminates GC tail-latency via ownership; Go trades minimal GC pause for developer simplicity.',
  },
];
