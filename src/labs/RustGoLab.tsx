import { useEffect, useId, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from '../components/UiIcons';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import {
  POLYGLOT_IDIOMS,
  RUST_PRESETS,
  simulateGoConcurrency,
  simulateRustOwnership,
} from '../engines/systemsEngine';
import type {
  BindingState,
  GoSimConfig,
  GoSimStatus,
  IdiomCategory,
  RustOpKind,
} from '../engines/systemsEngine';

export type SystemsTab = 'rust' | 'go' | 'memory';

const SYSTEMS_TABS: readonly SystemsTab[] = ['rust', 'go', 'memory'];

const TAB_ACTIVITY: Record<SystemsTab, string> = {
  rust: 'rust-ownership-lab',
  go: 'go-concurrency-lab',
  memory: 'polyglot-idioms-lab',
};

const DEFAULT_GO_CONFIG: GoSimConfig = {
  goroutines: 4,
  channelBuffer: 4,
  taskCount: 12,
  workerMs: 30,
  deadlineMs: 250,
  hasReceiverGoroutine: true,
  usesContextSelect: true,
};

const GO_PRESETS: { id: string; title: string; config: GoSimConfig }[] = [
  { id: 'healthy', title: 'Healthy buffered pool', config: DEFAULT_GO_CONFIG },
  {
    id: 'deadlock',
    title: 'Unbuffered deadlock trap',
    config: {
      goroutines: 2,
      channelBuffer: 0,
      taskCount: 6,
      workerMs: 25,
      deadlineMs: 300,
      hasReceiverGoroutine: false,
      usesContextSelect: true,
    },
  },
  {
    id: 'leak',
    title: 'Context timeout leak',
    config: {
      goroutines: 2,
      channelBuffer: 2,
      taskCount: 16,
      workerMs: 60,
      deadlineMs: 140,
      hasReceiverGoroutine: true,
      usesContextSelect: false,
    },
  },
  {
    id: 'cancel',
    title: 'Safe <-ctx.Done() cancel',
    config: {
      goroutines: 2,
      channelBuffer: 2,
      taskCount: 16,
      workerMs: 60,
      deadlineMs: 140,
      hasReceiverGoroutine: true,
      usesContextSelect: true,
    },
  },
];

const GO_SLIDERS: {
  key: 'goroutines' | 'channelBuffer' | 'taskCount' | 'workerMs' | 'deadlineMs';
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint: string;
}[] = [
  { key: 'goroutines', label: 'Worker goroutines', min: 0, max: 16, step: 1, unit: '', hint: 'Pool size draining the jobs channel.' },
  { key: 'channelBuffer', label: 'Channel buffer', min: 0, max: 20, step: 1, unit: '', hint: '0 means unbuffered: every send waits for a receiver.' },
  { key: 'taskCount', label: 'Tasks', min: 0, max: 40, step: 1, unit: '', hint: 'Jobs main sends into the channel.' },
  { key: 'workerMs', label: 'Work per task', min: 10, max: 150, step: 5, unit: ' ms', hint: 'Latency of one unit of work.' },
  { key: 'deadlineMs', label: 'context.WithTimeout', min: 40, max: 600, step: 10, unit: ' ms', hint: 'Deadline shared by every worker.' },
];

const GO_STATUS_COPY: Record<GoSimStatus, { title: string; tone: string }> = {
  healthy: { title: 'Healthy: every task finished in time', tone: 'ok' },
  'deadline-exceeded': { title: 'Deadline hit, workers exited cleanly', tone: 'warn' },
  'goroutine-leak': { title: 'Goroutines leaked after the deadline', tone: 'err' },
  deadlock: { title: 'fatal error: all goroutines are asleep', tone: 'err' },
};

const OP_LABEL: Record<RustOpKind, string> = {
  Alloc: 'Allocate',
  Move: 'Move',
  BorrowShared: 'Shared borrow',
  BorrowMut: 'Mutable borrow',
  Read: 'Read',
  Write: 'Write',
  EndBorrow: 'Borrow ends',
  Drop: 'Drop',
};

type LifeState = 'none' | 'own' | 'lent' | 'ref' | 'mut' | 'moved' | 'dropped';

const LIFE_LABEL: Record<LifeState, string> = {
  none: 'not in scope',
  own: 'owns value',
  lent: 'owner, currently lent out',
  ref: 'shared borrow',
  mut: 'mutable borrow',
  moved: 'moved out',
  dropped: 'dropped',
};

function lifeState(b: BindingState | undefined): LifeState {
  if (!b) return 'none';
  if (b.status === 'moved') return 'moved';
  if (b.status === 'dropped') return 'dropped';
  if (b.kind === 'shared-ref') return 'ref';
  if (b.kind === 'mut-ref') return 'mut';
  return b.sharedBorrows.length > 0 || b.mutBorrow ? 'lent' : 'own';
}

function kindLabel(b: BindingState): string {
  if (b.kind === 'shared-ref') return '&T';
  if (b.kind === 'mut-ref') return '&mut T';
  return 'owner';
}

const IDIOM_CATEGORIES: ('All' | IdiomCategory)[] = [
  'All',
  'Error Handling',
  'Async & Concurrency',
  'Interfaces / Traits / Protocols',
  'Memory & Zero-Copy',
];

type LangFocus = 'all' | 'python' | 'rust' | 'go';

const LANGS: { id: Exclude<LangFocus, 'all'>; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'rust', label: 'Rust' },
  { id: 'go', label: 'Go' },
];

function sameGoConfig(a: GoSimConfig, b: GoSimConfig): boolean {
  return (
    a.goroutines === b.goroutines &&
    a.channelBuffer === b.channelBuffer &&
    a.taskCount === b.taskCount &&
    a.workerMs === b.workerMs &&
    a.deadlineMs === b.deadlineMs &&
    a.hasReceiverGoroutine === b.hasReceiverGoroutine &&
    a.usesContextSelect === b.usesContextSelect
  );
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

export function RustGoLab({
  completedActivities,
  onCompleteActivity,
  initialTab,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: SystemsTab;
}) {
  const uid = useId();
  const [activeTab, setActiveTab] = useState<SystemsTab>(initialTab ?? 'rust');
  const { getTabProps } = useTablistKeyboardNav(SYSTEMS_TABS, activeTab, setActiveTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Rust Ownership Stepper & Mini-Challenge state
  const [selectedPresetId, setSelectedPresetId] = useState<string>(RUST_PRESETS[0]?.id ?? '');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [challengeGuesses, setChallengeGuesses] = useState<Record<string, boolean>>({});

  // Go Concurrency Simulator state
  const [goConfig, setGoConfig] = useState<GoSimConfig>(DEFAULT_GO_CONFIG);

  // Idioms filter state
  const [idiomCategory, setIdiomCategory] = useState<'All' | IdiomCategory>('All');
  const [selectedIdiomId, setSelectedIdiomId] = useState<string>(POLYGLOT_IDIOMS[0]?.id ?? '');
  const [langFocus, setLangFocus] = useState<LangFocus>('all');

  const isDone = (id: string) => completedActivities.includes(id);

  const activePreset = useMemo(
    () => RUST_PRESETS.find((preset) => preset.id === selectedPresetId) ?? RUST_PRESETS[0],
    [selectedPresetId],
  );

  const rustSimulation = useMemo(
    () => simulateRustOwnership(activePreset ? activePreset.operations : []),
    [activePreset],
  );

  const stepCount = rustSimulation.steps.length;

  const clampedStepIndex = useMemo(() => {
    if (stepCount === 0) {
      return 0;
    }
    return Math.max(0, Math.min(stepIndex, stepCount - 1));
  }, [stepIndex, stepCount]);

  const currentSnapshot = rustSimulation.steps[clampedStepIndex];
  const errorStepIndex = rustSimulation.steps.findIndex((s) => s.diagnostic !== null);

  const challengeScore = useMemo(() => {
    let correct = 0;
    for (const preset of RUST_PRESETS) {
      if (challengeGuesses[preset.id] === preset.willCompile) {
        correct += 1;
      }
    }
    return correct;
  }, [challengeGuesses]);

  // Lifetime grid: every binding that ever appears, in order of first appearance.
  const lifetimeRows = useMemo(() => {
    const names: string[] = [];
    for (const step of rustSimulation.steps) {
      for (const b of step.bindings) {
        if (!names.includes(b.name)) names.push(b.name);
      }
    }
    return names.map((name) => ({
      name,
      cells: rustSimulation.steps.map((step) =>
        lifeState(step.bindings.find((b) => b.name === name)),
      ),
    }));
  }, [rustSimulation]);

  // Heap view derived from the current snapshot.
  const heapBlocks = useMemo(() => {
    const bindings = currentSnapshot?.bindings ?? [];
    const ids: string[] = [];
    for (const b of bindings) {
      if (!ids.includes(b.heapId)) ids.push(b.heapId);
    }
    return ids.map((heapId) => {
      const owners = bindings.filter((b) => b.kind === 'owner' && b.heapId === heapId);
      const liveOwner = owners.find((b) => b.status === 'alive');
      const borrowers = bindings.filter(
        (b) => b.kind !== 'owner' && b.heapId === heapId && b.status === 'alive',
      );
      return {
        heapId,
        value: owners[0]?.valuePreview ?? '()',
        owner: liveOwner?.name ?? null,
        borrowers,
      };
    });
  }, [currentSnapshot]);

  const goResult = useMemo(() => simulateGoConcurrency(goConfig), [goConfig]);
  const activeGoPreset = GO_PRESETS.find((p) => sameGoConfig(p.config, goConfig));

  const filteredIdioms = useMemo(
    () =>
      idiomCategory === 'All'
        ? POLYGLOT_IDIOMS
        : POLYGLOT_IDIOMS.filter((row) => row.category === idiomCategory),
    [idiomCategory],
  );

  const activeIdiom =
    filteredIdioms.find((row) => row.id === selectedIdiomId) ?? filteredIdioms[0];
  const activeIdiomIndex = activeIdiom ? filteredIdioms.indexOf(activeIdiom) : -1;

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    setStepIndex(0);
  };

  const guess = activePreset ? challengeGuesses[activePreset.id] : undefined;
  const verdictRevealed =
    guess !== undefined ||
    clampedStepIndex === stepCount - 1 ||
    (errorStepIndex >= 0 && clampedStepIndex >= errorStepIndex);

  // --- Go runtime picture (presentation only, derived from engine output) ---
  const goStatus = GO_STATUS_COPY[goResult.status];
  const busyWorkers =
    goResult.status === 'deadlock'
      ? 0
      : Math.min(goConfig.goroutines, Math.max(1, goConfig.taskCount));
  const workerStates = Array.from({ length: goConfig.goroutines }, (_, i) => {
    if (goResult.status === 'deadlock') return 'parked';
    if (i >= busyWorkers) return 'idle';
    if (goResult.status === 'goroutine-leak') return i < goResult.leakedGoroutines ? 'leaked' : 'done';
    if (goResult.status === 'deadline-exceeded') return 'cancelled';
    return 'done';
  });
  const WORKER_LABEL: Record<string, string> = {
    parked: 'not receiving',
    idle: 'idle, no task',
    leaked: 'blocked forever',
    cancelled: 'exited on ctx.Done()',
    done: 'finished and returned',
  };
  const filledSlots =
    goResult.status === 'deadlock' ? goConfig.channelBuffer : goResult.maxQueueDepth;
  const taskStates = Array.from({ length: goResult.totalTasks }, (_, i) => {
    if (goResult.status === 'deadlock') {
      if (i < goConfig.channelBuffer) return 'queued';
      return i === goConfig.channelBuffer ? 'blocked' : 'unsent';
    }
    if (i < goResult.completedTasks) return 'done';
    return goResult.status === 'goroutine-leak' ? 'stranded' : 'cancelled';
  });
  const timeScale = Math.max(
    goConfig.deadlineMs,
    goResult.totalLatencyMs,
    ...goResult.timeline.map((t) => t.tickMs),
    1,
  );
  const workPct = (Math.min(goResult.totalLatencyMs, timeScale) / timeScale) * 100;
  const deadlinePct = (goConfig.deadlineMs / timeScale) * 100;
  const headroom = goConfig.deadlineMs - goResult.totalLatencyMs;

  return (
    <div className="stack sx">
      <div className="tabs" role="tablist" aria-label="Rust and Go Systems Labs">
        <button
          id="rust-go-tab-rust"
          type="button"
          role="tab"
          aria-selected={activeTab === 'rust'}
          aria-controls="rust-go-panel-rust"
          className={`tab-btn ${activeTab === 'rust' ? 'active' : ''}`}
          onClick={() => setActiveTab('rust')}
          {...getTabProps('rust')}
        >
          <span>Rust Ownership</span>
          {isDone(TAB_ACTIVITY.rust) && <CheckIcon size={12} />}
        </button>
        <button
          id="rust-go-tab-go"
          type="button"
          role="tab"
          aria-selected={activeTab === 'go'}
          aria-controls="rust-go-panel-go"
          className={`tab-btn ${activeTab === 'go' ? 'active' : ''}`}
          onClick={() => setActiveTab('go')}
          {...getTabProps('go')}
        >
          <span>Go Concurrency</span>
          {isDone(TAB_ACTIVITY.go) && <CheckIcon size={12} />}
        </button>
        <button
          id="rust-go-tab-memory"
          type="button"
          role="tab"
          aria-selected={activeTab === 'memory'}
          aria-controls="rust-go-panel-memory"
          className={`tab-btn ${activeTab === 'memory' ? 'active' : ''}`}
          onClick={() => setActiveTab('memory')}
          {...getTabProps('memory')}
        >
          <span>Python &lt;-&gt; Rust &lt;-&gt; Go</span>
          {isDone(TAB_ACTIVITY.memory) && <CheckIcon size={12} />}
        </button>
      </div>

      {activeTab === 'rust' && activePreset && (
        <div
          id="rust-go-panel-rust"
          role="tabpanel"
          aria-labelledby="rust-go-tab-rust"
          className="panel lx sx-panel"
        >
          <div className="sx-head">
            <div>
              <h2 className="lx-title">Ownership &amp; borrowing</h2>
              <p className="lx-lede">
                Predict whether rustc accepts the snippet, then step through it and watch each
                binding own, lend, move or drop its heap value.
              </p>
            </div>
            <dl className="sx-score">
              <dt>Predictions right</dt>
              <dd>
                {challengeScore}
                <span className="sx-score-of"> / {RUST_PRESETS.length}</span>
              </dd>
            </dl>
          </div>

          <section className="lx-controls sx-controls-2" aria-label="Experiment controls">
            <div className="lx-control">
              <span className="lx-step-label" id={`${uid}-preset`}>
                <span className="lx-step-num" aria-hidden="true">1</span> Choose a snippet
              </span>
              <div className="lx-segmented" role="group" aria-labelledby={`${uid}-preset`}>
                {RUST_PRESETS.map((preset) => {
                  const g = challengeGuesses[preset.id];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className="lx-chip sx-chip"
                      aria-pressed={preset.id === activePreset.id}
                      onClick={() => handleSelectPreset(preset.id)}
                    >
                      {preset.title}
                      {g !== undefined && (
                        <>
                          <span
                            className={`sx-dot ${g === preset.willCompile ? 'tone-ok' : 'tone-err'}`}
                            aria-hidden="true"
                          />
                          <span className="lx-sr">
                            {g === preset.willCompile ? ', predicted right' : ', predicted wrong'}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="lx-hint">{activePreset.summary}</p>
            </div>
            <div className="lx-control">
              <span className="lx-step-label" id={`${uid}-predict`}>
                <span className="lx-step-num" aria-hidden="true">2</span> Will rustc compile it?
              </span>
              <p className="sx-question">{activePreset.challengeQuestion}</p>
              <div className="lx-segmented" role="group" aria-labelledby={`${uid}-predict`}>
                <button
                  type="button"
                  className="lx-seg"
                  aria-pressed={guess === true}
                  onClick={() =>
                    setChallengeGuesses((prev) => ({ ...prev, [activePreset.id]: true }))
                  }
                >
                  Yes, it compiles
                </button>
                <button
                  type="button"
                  className="lx-seg"
                  aria-pressed={guess === false}
                  onClick={() =>
                    setChallengeGuesses((prev) => ({ ...prev, [activePreset.id]: false }))
                  }
                >
                  No, borrow error
                </button>
              </div>
              <div aria-live="polite">
                {guess !== undefined && (
                  <p className={`sx-answer ${guess === activePreset.willCompile ? 'tone-ok' : 'tone-err'}`}>
                    <strong>
                      {guess === activePreset.willCompile
                        ? 'Correct.'
                        : `Not quite: ${activePreset.willCompile ? 'it compiles.' : 'rustc rejects it.'}`}
                    </strong>{' '}
                    {activePreset.explanation}
                  </p>
                )}
              </div>
            </div>
          </section>

          <div className="sx-bench">
            <section className="lx-section" aria-labelledby={`${uid}-src`}>
              <div className="lx-section-head">
                <h3 className="lx-section-title" id={`${uid}-src`}>
                  Source
                </h3>
                <span
                  className={`sx-tag ${
                    verdictRevealed ? (rustSimulation.compiles ? 'tone-ok' : 'tone-err') : ''
                  }`}
                >
                  {verdictRevealed
                    ? rustSimulation.compiles
                      ? 'rustc: pass'
                      : `rustc: ${rustSimulation.firstError?.code ?? 'error'}`
                    : 'rustc: predict first'}
                </span>
              </div>
              <ol className="sx-code" aria-label="Annotated source, select a line to jump to it">
                {activePreset.codeLines.map((source, idx) => {
                  const lineText = verdictRevealed ? source : source.split(' // ')[0];
                  const lineNo = idx + 1;
                  const firstStep = rustSimulation.steps.findIndex(
                    (s) => s.operation.line === lineNo,
                  );
                  const isCurrent = currentSnapshot?.operation.line === lineNo;
                  const isError =
                    verdictRevealed && rustSimulation.firstError?.line === lineNo;
                  const isRun = firstStep >= 0 && firstStep < clampedStepIndex;
                  const cls = [
                    'sx-line',
                    isCurrent ? 'is-current' : '',
                    isError ? 'is-error' : '',
                    isRun ? 'is-run' : '',
                  ].join(' ');
                  return (
                    <li key={lineNo} className={cls} aria-current={isCurrent ? 'step' : undefined}>
                      {firstStep >= 0 ? (
                        <button
                          type="button"
                          className="sx-line-btn"
                          onClick={() => setStepIndex(firstStep)}
                          aria-label={`Line ${lineNo}: ${lineText}. Jump to step ${firstStep + 1}`}
                        >
                          <span className="sx-ln" aria-hidden="true">{lineNo}</span>
                          <code aria-hidden="true">{lineText}</code>
                        </button>
                      ) : (
                        <span className="sx-line-btn">
                          <span className="sx-ln" aria-hidden="true">{lineNo}</span>
                          <code>{lineText}</code>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>

              <div className="sx-stepper">
                <button
                  type="button"
                  className="lx-btn"
                  disabled={clampedStepIndex <= 0}
                  onClick={() => setStepIndex(Math.max(0, clampedStepIndex - 1))}
                  aria-label="Previous step"
                >
                  <ArrowLeftIcon /> <span className="sx-hide-xs">Prev</span>
                </button>
                <input
                  type="range"
                  className="lx-range"
                  aria-label="Rust ownership simulation step"
                  aria-valuetext={
                    currentSnapshot
                      ? `Step ${clampedStepIndex + 1} of ${stepCount}: ${OP_LABEL[currentSnapshot.operation.kind]} on line ${currentSnapshot.operation.line}`
                      : 'No steps'
                  }
                  min={0}
                  max={Math.max(0, stepCount - 1)}
                  value={clampedStepIndex}
                  onChange={(e) => setStepIndex(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="lx-btn"
                  disabled={clampedStepIndex >= stepCount - 1}
                  onClick={() => setStepIndex(Math.min(stepCount - 1, clampedStepIndex + 1))}
                  aria-label="Next step"
                >
                  <span className="sx-hide-xs">Next</span> <ArrowRightIcon />
                </button>
                <span className="sx-step-count">
                  {clampedStepIndex + 1} / {Math.max(1, stepCount)}
                </span>
                <button
                  type="button"
                  className="lx-btn sx-btn-quiet"
                  disabled={clampedStepIndex === 0}
                  onClick={() => setStepIndex(0)}
                >
                  Reset
                </button>
              </div>

              {currentSnapshot && (
                <div
                  className={`lx-verdict sx-event tone-${
                    currentSnapshot.diagnostic
                      ? 'err'
                      : currentSnapshot.compiledSoFar
                        ? 'ok'
                        : 'muted'
                  }`}
                  aria-live="polite"
                >
                  <div className="lx-verdict-text">
                    <p className="lx-verdict-title">
                      {OP_LABEL[currentSnapshot.operation.kind]}
                      <span className="sx-event-line"> line {currentSnapshot.operation.line}</span>
                    </p>
                    <p className="lx-verdict-body">{currentSnapshot.operation.note}</p>
                    {currentSnapshot.diagnostic && (
                      <div className="sx-diag">
                        <p>
                          <code>{currentSnapshot.diagnostic.code}</code>{' '}
                          {currentSnapshot.diagnostic.message}
                        </p>
                        <p>
                          <strong>Fix:</strong> {currentSnapshot.diagnostic.fixHint}
                        </p>
                      </div>
                    )}
                    {!currentSnapshot.diagnostic && !currentSnapshot.compiledSoFar && (
                      <p className="lx-hint">
                        rustc already stopped at line {rustSimulation.firstError?.line}; this step
                        is never checked.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>

            <section className="lx-section" aria-labelledby={`${uid}-mem`}>
              <div className="lx-section-head">
                <h3 className="lx-section-title" id={`${uid}-mem`}>
                  Memory after this step
                </h3>
                <span className="sx-tag">
                  {rustSimulation.activeHeapIds.length} heap allocation
                  {rustSimulation.activeHeapIds.length === 1 ? '' : 's'} live at end
                </span>
              </div>
              <div className="sx-mem">
                <div className="sx-mem-col">
                  <p className="sx-mem-label">Stack bindings</p>
                  {(currentSnapshot?.bindings ?? []).length === 0 ? (
                    <p className="lx-empty">Nothing in scope yet.</p>
                  ) : (
                    <ul className="sx-bindings">
                      {(currentSnapshot?.bindings ?? []).map((b) => {
                        const state = lifeState(b);
                        const op = currentSnapshot?.operation;
                        const focus = op && (op.binding === b.name || op.target === b.name);
                        const movedTo =
                          b.status === 'moved'
                            ? currentSnapshot?.bindings.find(
                                (o) => o.kind === 'owner' && o.status === 'alive' && o.heapId === b.heapId,
                              )?.name
                            : undefined;
                        return (
                          <li
                            key={b.name}
                            className={`sx-binding life-${state} ${focus ? 'is-focus' : ''}`}
                          >
                            <div className="sx-binding-head">
                              <code className="sx-binding-name">{b.name}</code>
                              <span className="sx-binding-kind">{kindLabel(b)}</span>
                              <span className="sx-binding-status">{b.status}</span>
                            </div>
                            <p className="sx-binding-meta">
                              {b.status === 'moved'
                                ? `moved out${movedTo ? ` to ${movedTo}` : ''}`
                                : b.status === 'dropped'
                                  ? 'dropped, memory released'
                                  : b.targetOwner
                                    ? `borrows ${b.targetOwner} at ${b.heapId}`
                                    : `owns ${b.heapId}`}
                            </p>
                            {(b.mutBorrow || b.sharedBorrows.length > 0) && (
                              <p className="sx-binding-meta">
                                lent as{' '}
                                {b.mutBorrow
                                  ? <code>&amp;mut {b.mutBorrow}</code>
                                  : <code>&amp; {b.sharedBorrows.join(', ')}</code>}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                <div className="sx-mem-col">
                  <p className="sx-mem-label">Heap</p>
                  {heapBlocks.length === 0 ? (
                    <p className="lx-empty">No allocations.</p>
                  ) : (
                    <ul className="sx-heap">
                      {heapBlocks.map((blk) => (
                        <li key={blk.heapId} className={`sx-block ${blk.owner ? '' : 'is-freed'}`}>
                          <span className="sx-block-addr">{blk.heapId}</span>
                          <code className="sx-block-value">{blk.value}</code>
                          <span className="sx-block-owner">
                            {blk.owner ? `owner: ${blk.owner}` : 'no live owner'}
                          </span>
                          {blk.borrowers.length > 0 && (
                            <span className="sx-block-borrows">
                              {blk.borrowers.map((r) => (
                                <span
                                  key={r.name}
                                  className={`sx-pill ${r.kind === 'mut-ref' ? 'life-mut' : 'life-ref'}`}
                                >
                                  {r.kind === 'mut-ref' ? '&mut ' : '&'}
                                  {r.name}
                                </span>
                              ))}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </div>

          <section className="lx-section" aria-labelledby={`${uid}-life`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-life`}>
                Lifetimes across steps
              </h3>
              <ul className="kx-legend sx-legend" aria-label="Legend">
                {(['own', 'lent', 'ref', 'mut', 'moved', 'dropped'] as LifeState[]).map((s) => (
                  <li key={s}>
                    <span className={`sx-life-key life-${s}`} aria-hidden="true" /> {LIFE_LABEL[s]}
                  </li>
                ))}
              </ul>
            </div>
            <div className="sx-life-scroll">
              <table className="sx-life">
                <caption className="lx-sr">
                  Binding state per step. Select a step number to jump there.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Binding</th>
                    {rustSimulation.steps.map((s, i) => (
                      <th
                        key={i}
                        scope="col"
                        className={[
                          i === clampedStepIndex ? 'is-current' : '',
                          verdictRevealed && i === errorStepIndex ? 'is-error' : '',
                        ].join(' ')}
                      >
                        <button
                          type="button"
                          onClick={() => setStepIndex(i)}
                          aria-label={`Step ${i + 1}: ${OP_LABEL[s.operation.kind]}, line ${s.operation.line}`}
                          aria-current={i === clampedStepIndex ? 'step' : undefined}
                        >
                          {i + 1}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lifetimeRows.map((row) => (
                    <tr key={row.name}>
                      <th scope="row">
                        <code>{row.name}</code>
                      </th>
                      {row.cells.map((cell, i) => (
                        <td key={i} className={i === clampedStepIndex ? 'is-current' : ''}>
                          <span className={`sx-life-cell life-${cell}`}>
                            <span className="lx-sr">{LIFE_LABEL[cell]}</span>
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <CompleteFooter
            done={isDone(TAB_ACTIVITY.rust)}
            label="Rust ownership"
            note="Predicted every snippet and found the line where each borrow error starts? You have it."
            onComplete={() => onCompleteActivity(TAB_ACTIVITY.rust)}
          />
        </div>
      )}

      {activeTab === 'go' && (
        <div
          id="rust-go-panel-go"
          role="tabpanel"
          aria-labelledby="rust-go-tab-go"
          className="panel lx sx-panel"
        >
          <div className="sx-head">
            <div>
              <h2 className="lx-title">Channels, workers &amp; context</h2>
              <p className="lx-lede">
                Size a worker pool, pick a buffer, and see whether main deadlocks, the deadline
                fires, or workers leak without a{' '}
                <code>select &#123; case &lt;-ctx.Done(): &#125;</code> branch.
              </p>
            </div>
          </div>

          <div className="lx-presets" role="group" aria-label="Scenario presets">
            {GO_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="lx-chip"
                aria-pressed={activeGoPreset?.id === p.id}
                onClick={() => setGoConfig(p.config)}
              >
                {p.title}
              </button>
            ))}
          </div>

          <section className="lx-controls" aria-label="Experiment controls">
            {GO_SLIDERS.map((s) => {
              const id = `${uid}-go-${s.key}`;
              return (
                <div key={s.key} className="lx-control">
                  <label className="lx-step-label" htmlFor={id}>
                    {s.label}
                    <output className="lx-value" htmlFor={id}>
                      {s.key === 'channelBuffer' && goConfig.channelBuffer === 0
                        ? 'unbuffered'
                        : `${goConfig[s.key]}${s.unit}`}
                    </output>
                  </label>
                  <input
                    id={id}
                    type="range"
                    className="lx-range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={goConfig[s.key]}
                    onChange={(e) =>
                      setGoConfig((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))
                    }
                  />
                  <p className="lx-hint">{s.hint}</p>
                </div>
              );
            })}
            <div className="lx-control">
              <span className="lx-step-label">Runtime wiring</span>
              <label className="sx-toggle">
                <input
                  type="checkbox"
                  checked={goConfig.hasReceiverGoroutine}
                  onChange={(e) =>
                    setGoConfig((prev) => ({ ...prev, hasReceiverGoroutine: e.target.checked }))
                  }
                />
                Receiver goroutine running
              </label>
              <label className="sx-toggle">
                <input
                  type="checkbox"
                  checked={goConfig.usesContextSelect}
                  onChange={(e) =>
                    setGoConfig((prev) => ({ ...prev, usesContextSelect: e.target.checked }))
                  }
                />
                Workers select on &lt;-ctx.Done()
              </label>
            </div>
          </section>

          <section className={`lx-verdict tone-${goStatus.tone}`} aria-live="polite">
            <div className="lx-verdict-text">
              <p className="lx-verdict-title">{goStatus.title}</p>
              <p className="lx-verdict-body">{goResult.diagnosis}</p>
              <p className="lx-hint sx-guidance">{goResult.recommendation}</p>
            </div>
            <dl className="lx-stats">
              <div className="lx-stat">
                <dt>Completed</dt>
                <dd>
                  {goResult.completedTasks}/{goResult.totalTasks}
                </dd>
              </div>
              <div className="lx-stat">
                <dt>Elapsed</dt>
                <dd>{goResult.totalLatencyMs} ms</dd>
              </div>
              <div className="lx-stat">
                <dt>Throughput</dt>
                <dd>{goResult.throughputTasksPerSec}/s</dd>
              </div>
              <div className={`lx-stat ${goResult.leakedGoroutines > 0 ? 'is-bad' : ''}`}>
                <dt>Leaked</dt>
                <dd>{goResult.leakedGoroutines}</dd>
              </div>
            </dl>
          </section>

          <section className="lx-section" aria-labelledby={`${uid}-rt`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`${uid}-rt`}>
                Runtime picture
              </h3>
              <ul className="kx-legend" aria-label="Legend">
                <li><span className="kx-key tone-ok" aria-hidden="true" /> done</li>
                <li><span className="kx-key tone-info" aria-hidden="true" /> cancelled cleanly</li>
                <li><span className="kx-key tone-warn" aria-hidden="true" /> waiting in buffer</li>
                <li><span className="kx-key tone-err" aria-hidden="true" /> blocked or leaked</li>
              </ul>
            </div>

            <div className="sx-go-flow">
              <div className={`sx-go-node ${goResult.status === 'deadlock' ? 'tone-err' : 'tone-ok'}`}>
                <span className="sx-go-node-name">main</span>
                <span className="sx-go-node-meta">
                  {goResult.status === 'deadlock'
                    ? `blocked on send #${goConfig.channelBuffer + 1}`
                    : 'sends, then close(ch)'}
                </span>
              </div>
              <span className="sx-go-arrow" aria-hidden="true" />
              <div className="sx-go-chan">
                <span className="sx-go-node-name">
                  ch <span className="sx-muted">cap {goConfig.channelBuffer}</span>
                </span>
                {goConfig.channelBuffer === 0 ? (
                  <span className="sx-go-node-meta">rendezvous: sender waits for a receiver</span>
                ) : (
                  <>
                    <span className="sx-slots" aria-hidden="true">
                      {Array.from({ length: goConfig.channelBuffer }, (_, i) => (
                        <span key={i} className={`sx-slot ${i < filledSlots ? 'is-full' : ''}`} />
                      ))}
                    </span>
                    <span className="sx-go-node-meta">
                      peak depth {filledSlots} of {goConfig.channelBuffer}
                    </span>
                  </>
                )}
              </div>
              <span className="sx-go-arrow" aria-hidden="true" />
              <div className="sx-go-workers">
                <span className="sx-go-node-name">
                  workers <span className="sx-muted">{goConfig.goroutines}</span>
                </span>
                {goConfig.goroutines === 0 ? (
                  <span className="sx-go-node-meta">no goroutines to drain ch</span>
                ) : (
                  <ul className="sx-gophers" aria-label="Worker goroutines">
                    {workerStates.map((st, i) => (
                      <li key={i} className={`sx-gopher w-${st}`} title={`g${i + 1}: ${WORKER_LABEL[st]}`}>
                        <span className="lx-sr">
                          g{i + 1}: {WORKER_LABEL[st]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {goResult.status === 'deadlock' && !goConfig.hasReceiverGoroutine && (
                  <span className="sx-go-node-meta">receiver not started</span>
                )}
              </div>
            </div>

            {goResult.totalTasks > 0 && (
              <div className="sx-tasks-wrap">
                <p className="sx-mem-label">
                  Tasks
                  <span className="lx-sr">
                    : {goResult.completedTasks} of {goResult.totalTasks} completed
                  </span>
                </p>
                <ol className="sx-tasks" aria-hidden="true">
                  {taskStates.map((st, i) => (
                    <li key={i} className={`sx-task t-${st}`} />
                  ))}
                </ol>
              </div>
            )}

            <div className="sx-time">
              <p className="sx-mem-label">Time against the deadline</p>
              <div className="sx-time-bar" role="img" aria-label={
                goResult.status === 'healthy'
                  ? `Finished at ${goResult.totalLatencyMs} ms, ${headroom} ms before the ${goConfig.deadlineMs} ms deadline`
                  : goResult.status === 'deadlock'
                    ? 'Program halted at start with a deadlock'
                    : `Stopped by the deadline at ${goConfig.deadlineMs} ms`
              }>
                <span
                  className={`sx-time-fill tone-${goStatus.tone}`}
                  style={{ width: `${goResult.status === 'deadlock' ? 2 : workPct}%` }}
                />
                <span className={`sx-time-cap ${deadlinePct < 50 ? 'is-early' : ''}`} style={{ left: `${deadlinePct}%` }}>
                  <span className="sx-time-cap-tag">deadline {goConfig.deadlineMs} ms</span>
                </span>
              </div>
              <div className="vx-scale">
                <span>0 ms</span>
                <span>
                  {goResult.status === 'healthy'
                    ? `${headroom} ms headroom`
                    : goResult.status === 'deadlock'
                      ? 'never started'
                      : 'cut off'}
                </span>
                <span>{timeScale} ms</span>
              </div>
            </div>
          </section>

          <section className="lx-section" aria-labelledby={`${uid}-log`}>
            <h3 className="lx-section-title" id={`${uid}-log`}>
              Execution timeline
            </h3>
            <ol className="sx-log">
              {goResult.timeline.map((item, idx) => (
                <li
                  key={`${item.tickMs}-${item.actor}-${idx}`}
                  className={`tone-${item.level === 'ok' ? 'ok' : item.level === 'warn' ? 'warn' : 'err'}`}
                >
                  <span className="sx-log-tick">{item.tickMs} ms</span>
                  <span className="sx-log-actor">{item.actor}</span>
                  <span className="sx-log-text">{item.event}</span>
                </li>
              ))}
            </ol>
          </section>

          <CompleteFooter
            done={isDone(TAB_ACTIVITY.go)}
            label="Go concurrency"
            note="Triggered a deadlock, a leak, and a clean ctx.Done() exit? That is the whole lesson."
            onComplete={() => onCompleteActivity(TAB_ACTIVITY.go)}
          />
        </div>
      )}

      {activeTab === 'memory' && (
        <div
          id="rust-go-panel-memory"
          role="tabpanel"
          aria-labelledby="rust-go-tab-memory"
          className="panel lx sx-panel"
        >
          <div className="sx-head">
            <div>
              <h2 className="lx-title">Python, Rust &amp; Go idioms</h2>
              <p className="lx-lede">
                The same engineering idea in three languages. Pick a concept and compare how each
                one expresses it.
              </p>
            </div>
          </div>

          <div className="lx-presets" role="group" aria-label="Idiom categories">
            {IDIOM_CATEGORIES.map((category) => {
              const count =
                category === 'All'
                  ? POLYGLOT_IDIOMS.length
                  : POLYGLOT_IDIOMS.filter((r) => r.category === category).length;
              return (
                <button
                  key={category}
                  type="button"
                  className="lx-chip"
                  aria-pressed={idiomCategory === category}
                  onClick={() => setIdiomCategory(category)}
                >
                  {category} <span className="sx-muted">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="sx-idioms">
            <ul className="sx-idiom-list" aria-label="Concepts">
              {filteredIdioms.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="sx-idiom-item"
                    aria-pressed={activeIdiom?.id === row.id}
                    onClick={() => setSelectedIdiomId(row.id)}
                  >
                    <span className="sx-idiom-name">{row.concept}</span>
                    <span className="sx-idiom-cat">{row.category}</span>
                  </button>
                </li>
              ))}
            </ul>

            {activeIdiom && (
              <section className="lx-section sx-idiom-detail" aria-labelledby={`${uid}-idiom`} aria-live="polite">
                <div className="lx-section-head">
                  <div>
                    <h3 className="lx-section-title" id={`${uid}-idiom`}>
                      {activeIdiom.concept}
                    </h3>
                    <p className="lx-hint">{activeIdiom.category}</p>
                  </div>
                  <div className="lx-segmented" role="group" aria-label="Language focus">
                    {(['all', 'python', 'rust', 'go'] as LangFocus[]).map((l) => (
                      <button
                        key={l}
                        type="button"
                        className="lx-chip"
                        aria-pressed={langFocus === l}
                        onClick={() => setLangFocus(l)}
                      >
                        {l === 'all' ? 'All' : LANGS.find((x) => x.id === l)?.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={`sx-langs ${langFocus === 'all' ? '' : 'is-single'}`}>
                  {LANGS.filter((l) => langFocus === 'all' || langFocus === l.id).map((l) => (
                    <figure key={l.id} className={`sx-lang lang-${l.id}`}>
                      <figcaption>{l.label}</figcaption>
                      <pre className="sx-pre">{activeIdiom[l.id]}</pre>
                    </figure>
                  ))}
                </div>
                <p className="sx-note tone-info">
                  <strong>Key takeaway</strong> {activeIdiom.keyTakeaway}
                </p>
                <div className="sx-pager">
                  <button
                    type="button"
                    className="lx-btn sx-btn-quiet"
                    disabled={activeIdiomIndex <= 0}
                    onClick={() => setSelectedIdiomId(filteredIdioms[activeIdiomIndex - 1]?.id ?? '')}
                  >
                    <ArrowLeftIcon /> Previous
                  </button>
                  <span className="sx-step-count">
                    {activeIdiomIndex + 1} / {filteredIdioms.length}
                  </span>
                  <button
                    type="button"
                    className="lx-btn sx-btn-quiet"
                    disabled={activeIdiomIndex >= filteredIdioms.length - 1}
                    onClick={() => setSelectedIdiomId(filteredIdioms[activeIdiomIndex + 1]?.id ?? '')}
                  >
                    Next <ArrowRightIcon />
                  </button>
                </div>
              </section>
            )}
          </div>

          <CompleteFooter
            done={isDone(TAB_ACTIVITY.memory)}
            label="Polyglot idioms"
            note="Can you explain each concept in all three languages without looking? Then you are done."
            onComplete={() => onCompleteActivity(TAB_ACTIVITY.memory)}
          />
        </div>
      )}

      <AiStudioTip
        key={activeTab}
        title={`Rust & Go Systems Tutor (${activeTab.toUpperCase()} Tab)`}
        why="Google AI Studio sees exercises/rust/, exercises/go/, and systemsEngine.ts — let it explain borrow-checker lifetimes, Send/Sync bounds, bounded channel backpressure, or zero-copy slicing interactively while saving Antigravity quota."
        guardrail="Explicitly instruct AI Studio never to show code from exercises/rust/solutions/ or exercises/go/solutions/. Compile and run cargo test / go test -race locally in WSL2."
        prompt={`Coach me on Beelzebub's Rust & Go Systems "${activeTab}" tab (src/engines/systemsEngine.ts, exercises/rust/, exercises/go/).\nDo NOT reveal files under solutions/ unless I type UNLOCK SOLUTION. Review my code or compiler error below, explain the ownership/concurrency root cause clearly, and guide me with one Socratic hint:\n\n[Paste your code or compiler/race-detector error here]`}
      />
    </div>
  );
}
