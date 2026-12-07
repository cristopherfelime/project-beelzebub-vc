import { useEffect, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import {
  POLYGLOT_IDIOMS,
  RUST_PRESETS,
  simulateGoConcurrency,
  simulateRustOwnership,
} from '../engines/systemsEngine';
import type { GoSimConfig, IdiomCategory } from '../engines/systemsEngine';

export type SystemsTab = 'rust' | 'go' | 'memory';

const SYSTEMS_TABS: readonly SystemsTab[] = ['rust', 'go', 'memory'];

const DEFAULT_GO_CONFIG: GoSimConfig = {
  goroutines: 4,
  channelBuffer: 4,
  taskCount: 12,
  workerMs: 30,
  deadlineMs: 250,
  hasReceiverGoroutine: true,
  usesContextSelect: true,
};

const IDIOM_CATEGORIES: ('All' | IdiomCategory)[] = [
  'All',
  'Error Handling',
  'Async & Concurrency',
  'Interfaces / Traits / Protocols',
  'Memory & Zero-Copy',
];

export function RustGoLab({
  completedActivities,
  onCompleteActivity,
  initialTab,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: SystemsTab;
}) {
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

  const activePreset = useMemo(
    () => RUST_PRESETS.find((preset) => preset.id === selectedPresetId) ?? RUST_PRESETS[0],
    [selectedPresetId],
  );

  const rustSimulation = useMemo(
    () => simulateRustOwnership(activePreset ? activePreset.operations : []),
    [activePreset],
  );

  const clampedStepIndex = useMemo(() => {
    if (rustSimulation.steps.length === 0) {
      return 0;
    }
    return Math.max(0, Math.min(stepIndex, rustSimulation.steps.length - 1));
  }, [stepIndex, rustSimulation.steps.length]);

  const currentSnapshot = rustSimulation.steps[clampedStepIndex];

  const challengeScore = useMemo(() => {
    let correct = 0;
    for (const preset of RUST_PRESETS) {
      if (challengeGuesses[preset.id] === preset.willCompile) {
        correct += 1;
      }
    }
    return correct;
  }, [challengeGuesses]);

  const goResult = useMemo(() => simulateGoConcurrency(goConfig), [goConfig]);

  const filteredIdioms = useMemo(
    () =>
      idiomCategory === 'All'
        ? POLYGLOT_IDIOMS
        : POLYGLOT_IDIOMS.filter((row) => row.category === idiomCategory),
    [idiomCategory],
  );

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    setStepIndex(0);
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
            <h2 className="panel-title">Rust &amp; Go Systems Lab</h2>
            <p className="panel-subtitle">
              Step through rustc borrow-checker lifetimes, debug Go channel deadlocks &amp; context
              leaks, and translate idioms across Python, Rust, and Go.
            </p>
          </div>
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
              Rust Ownership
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
              Go Concurrency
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
              Python &lt;-&gt; Rust &lt;-&gt; Go
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'rust' && activePreset && (
        <div
          id="rust-go-panel-rust"
          role="tabpanel"
          aria-labelledby="rust-go-tab-rust"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">1. Ownership &amp; Borrow Checker Stepper</h3>
                <p className="panel-subtitle">
                  Score: {challengeScore} / {RUST_PRESETS.length} mini-challenges guessed right
                </p>
              </div>
              {renderCompletionBar('rust-ownership-lab', 'Rust Ownership')}
            </div>

            <div className="row-wrap" role="group" aria-label="Rust Ownership Presets">
              {RUST_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={preset.id === activePreset.id}
                  className={`pill ${preset.id === activePreset.id ? 'active' : ''}`}
                  onClick={() => handleSelectPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
            </div>

            <div className="spacer" />

            <div className="callout">
              <strong>Will rustc compile this?</strong> {activePreset.challengeQuestion}
              <div className="row-wrap" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  aria-pressed={challengeGuesses[activePreset.id] === true}
                  className={`btn btn-sm ${
                    challengeGuesses[activePreset.id] === true ? 'btn-primary' : 'btn-secondary'
                  }`}
                  onClick={() =>
                    setChallengeGuesses((prev) => ({ ...prev, [activePreset.id]: true }))
                  }
                >
                  Yes, compiles
                </button>
                <button
                  type="button"
                  aria-pressed={challengeGuesses[activePreset.id] === false}
                  className={`btn btn-sm ${
                    challengeGuesses[activePreset.id] === false ? 'btn-danger' : 'btn-secondary'
                  }`}
                  onClick={() =>
                    setChallengeGuesses((prev) => ({ ...prev, [activePreset.id]: false }))
                  }
                >
                  No, borrow error
                </button>
                {challengeGuesses[activePreset.id] !== undefined && (
                  <span
                    className={`badge ${
                      challengeGuesses[activePreset.id] === activePreset.willCompile
                        ? 'badge-ok'
                        : 'badge-err'
                    }`}
                  >
                    {challengeGuesses[activePreset.id] === activePreset.willCompile
                      ? 'Correct!'
                      : `Actual: ${activePreset.willCompile ? 'Compiles' : 'Rejected by rustc'}`}
                  </span>
                )}
              </div>
              {challengeGuesses[activePreset.id] !== undefined && (
                <p style={{ marginTop: 8, marginBottom: 0 }}>{activePreset.explanation}</p>
              )}
            </div>
          </div>

          <div className="grid-2">
            <div className="panel stack">
              <div className="panel-header">
                <div>
                  <h4 className="panel-title">Annotated Source &amp; Step Scrubber</h4>
                  <p className="panel-subtitle">{activePreset.summary}</p>
                </div>
                <span
                  className={`badge ${rustSimulation.compiles ? 'badge-ok' : 'badge-err'}`}
                >
                  {rustSimulation.compiles ? 'rustc: PASS' : 'rustc: ERROR'}
                </span>
              </div>

              <div className="code-block">
                {activePreset.codeLines.map((lineText, idx) => {
                  const lineNo = idx + 1;
                  const isActive = currentSnapshot?.operation.line === lineNo;
                  return (
                    <div
                      key={lineNo}
                      style={{
                        fontWeight: isActive ? 700 : 400,
                        opacity: isActive ? 1 : 0.78,
                      }}
                    >
                      {isActive ? '-> ' : '   '}
                      {lineNo}. {lineText}
                    </div>
                  );
                })}
              </div>

              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={clampedStepIndex <= 0}
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                >
                  Prev Step
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={clampedStepIndex >= rustSimulation.steps.length - 1}
                  onClick={() =>
                    setStepIndex((prev) => Math.min(rustSimulation.steps.length - 1, prev + 1))
                  }
                >
                  Next Step
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setStepIndex(0)}
                >
                  Reset
                </button>
                <span className="badge badge-accent">
                  Step {clampedStepIndex + 1} / {Math.max(1, rustSimulation.steps.length)}
                </span>
              </div>

              <input
                type="range"
                className="slider"
                aria-label="Rust ownership simulation step"
                min={0}
                max={Math.max(0, rustSimulation.steps.length - 1)}
                value={clampedStepIndex}
                onChange={(e) => setStepIndex(Number(e.target.value))}
              />

              {currentSnapshot && (
                <div
                  className={`callout ${
                    currentSnapshot.diagnostic
                      ? 'callout-err'
                      : currentSnapshot.compiledSoFar
                        ? 'callout-ok'
                        : 'callout-warn'
                  }`}
                >
                  <div>
                    <strong>
                      [{currentSnapshot.operation.kind}] Line {currentSnapshot.operation.line}:
                    </strong>{' '}
                    {currentSnapshot.operation.note}
                  </div>
                  {currentSnapshot.diagnostic && (
                    <div style={{ marginTop: 6 }}>
                      <strong>{currentSnapshot.diagnostic.code}:</strong>{' '}
                      {currentSnapshot.diagnostic.message}
                      <div style={{ marginTop: 4 }}>
                        <strong>Fix hint:</strong> {currentSnapshot.diagnostic.fixHint}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="panel stack">
              <div className="panel-header">
                <div>
                  <h4 className="panel-title">Live Stack &amp; Heap Ownership Table</h4>
                  <p className="panel-subtitle">
                    Active heap allocations: {rustSimulation.activeHeapIds.length}
                  </p>
                </div>
              </div>

              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Binding</th>
                      <th>Kind</th>
                      <th>Status</th>
                      <th>Heap</th>
                      <th>Borrows</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(currentSnapshot?.bindings ?? []).map((b) => (
                      <tr key={b.name}>
                        <td>
                          <code>{b.name}</code>
                        </td>
                        <td>{b.kind}</td>
                        <td>
                          <span
                            className={`badge ${
                              b.status === 'alive'
                                ? 'badge-ok'
                                : b.status === 'moved'
                                  ? 'badge-warn'
                                  : 'badge-err'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td>
                          <code>{b.heapId}</code>
                        </td>
                        <td>
                          {b.mutBorrow
                            ? `&mut (${b.mutBorrow})`
                            : b.sharedBorrows.length > 0
                              ? `& (${b.sharedBorrows.join(', ')})`
                              : b.targetOwner
                                ? `-> ${b.targetOwner}`
                                : 'none'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'go' && (
        <div
          id="rust-go-panel-go"
          role="tabpanel"
          aria-labelledby="rust-go-tab-go"
          className="stack"
        >
          <div className="panel stack">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">2. Go Channel &amp; Context Concurrency Simulator</h3>
                <p className="panel-subtitle">
                  Experiment with goroutine pool sizing, unbuffered vs buffered channels, and{' '}
                  <code>select &#123; case &lt;-ctx.Done(): &#125;</code> leak prevention.
                </p>
              </div>
              {renderCompletionBar('go-concurrency-lab', 'Go Concurrency')}
            </div>

            <div className="row-wrap">
              <button
                type="button"
                className="pill"
                onClick={() => setGoConfig(DEFAULT_GO_CONFIG)}
              >
                Healthy Buffered Pool
              </button>
              <button
                type="button"
                className="pill"
                onClick={() =>
                  setGoConfig({
                    goroutines: 2,
                    channelBuffer: 0,
                    taskCount: 6,
                    workerMs: 25,
                    deadlineMs: 300,
                    hasReceiverGoroutine: false,
                    usesContextSelect: true,
                  })
                }
              >
                Unbuffered Deadlock Trap
              </button>
              <button
                type="button"
                className="pill"
                onClick={() =>
                  setGoConfig({
                    goroutines: 2,
                    channelBuffer: 2,
                    taskCount: 16,
                    workerMs: 60,
                    deadlineMs: 140,
                    hasReceiverGoroutine: true,
                    usesContextSelect: false,
                  })
                }
              >
                Context Timeout Leak
              </button>
              <button
                type="button"
                className="pill"
                onClick={() =>
                  setGoConfig({
                    goroutines: 2,
                    channelBuffer: 2,
                    taskCount: 16,
                    workerMs: 60,
                    deadlineMs: 140,
                    hasReceiverGoroutine: true,
                    usesContextSelect: true,
                  })
                }
              >
                Safe &lt;-ctx.Done() Cancel
              </button>
            </div>

            <div className="grid-2">
              <div className="stack">
                <label>
                  Worker Goroutines: <strong>{goConfig.goroutines}</strong>
                  <input
                    type="range"
                    className="slider"
                    min={0}
                    max={16}
                    value={goConfig.goroutines}
                    onChange={(e) =>
                      setGoConfig((prev) => ({ ...prev, goroutines: Number(e.target.value) }))
                    }
                  />
                </label>

                <label>
                  Channel Buffer Capacity (0 = Unbuffered): <strong>{goConfig.channelBuffer}</strong>
                  <input
                    type="range"
                    className="slider"
                    min={0}
                    max={20}
                    value={goConfig.channelBuffer}
                    onChange={(e) =>
                      setGoConfig((prev) => ({ ...prev, channelBuffer: Number(e.target.value) }))
                    }
                  />
                </label>

                <label>
                  Task Count: <strong>{goConfig.taskCount}</strong>
                  <input
                    type="range"
                    className="slider"
                    min={0}
                    max={40}
                    value={goConfig.taskCount}
                    onChange={(e) =>
                      setGoConfig((prev) => ({ ...prev, taskCount: Number(e.target.value) }))
                    }
                  />
                </label>
              </div>

              <div className="stack">
                <label>
                  Work Latency per Task (ms): <strong>{goConfig.workerMs}ms</strong>
                  <input
                    type="range"
                    className="slider"
                    min={10}
                    max={150}
                    step={5}
                    value={goConfig.workerMs}
                    onChange={(e) =>
                      setGoConfig((prev) => ({ ...prev, workerMs: Number(e.target.value) }))
                    }
                  />
                </label>

                <label>
                  context.WithTimeout Deadline (ms): <strong>{goConfig.deadlineMs}ms</strong>
                  <input
                    type="range"
                    className="slider"
                    min={40}
                    max={600}
                    step={10}
                    value={goConfig.deadlineMs}
                    onChange={(e) =>
                      setGoConfig((prev) => ({ ...prev, deadlineMs: Number(e.target.value) }))
                    }
                  />
                </label>

                <div className="row-wrap">
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={goConfig.hasReceiverGoroutine}
                      onChange={(e) =>
                        setGoConfig((prev) => ({
                          ...prev,
                          hasReceiverGoroutine: e.target.checked,
                        }))
                      }
                    />
                    Receiver Goroutine Running
                  </label>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={goConfig.usesContextSelect}
                      onChange={(e) =>
                        setGoConfig((prev) => ({
                          ...prev,
                          usesContextSelect: e.target.checked,
                        }))
                      }
                    />
                    Workers select on &lt;-ctx.Done()
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="metric-grid">
            <div className="metric-card">
              <div className="metric-value">
                {goResult.completedTasks} / {goResult.totalTasks}
              </div>
              <div className="metric-label">Completed Tasks</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{goResult.totalLatencyMs} ms</div>
              <div className="metric-label">Elapsed Time</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{goResult.throughputTasksPerSec} /s</div>
              <div className="metric-label">Throughput</div>
            </div>
            <div className="metric-card">
              <div className="metric-value">{goResult.leakedGoroutines}</div>
              <div className="metric-label">Leaked Goroutines</div>
            </div>
          </div>

          <div
            className={`callout ${
              goResult.status === 'healthy'
                ? 'callout-ok'
                : goResult.status === 'deadline-exceeded'
                  ? 'callout-warn'
                  : 'callout-err'
            }`}
          >
            <div>
              <strong>Status ({goResult.status}):</strong> {goResult.diagnosis}
            </div>
            <div style={{ marginTop: 6 }}>
              <strong>Guidance:</strong> {goResult.recommendation}
            </div>
          </div>

          <div className="panel">
            <h4 className="panel-title">Execution Timeline</h4>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tick (ms)</th>
                    <th>Actor</th>
                    <th>Event</th>
                  </tr>
                </thead>
                <tbody>
                  {goResult.timeline.map((item, idx) => (
                    <tr key={`${item.tickMs}-${item.actor}-${idx}`}>
                      <td>{item.tickMs} ms</td>
                      <td>
                        <span
                          className={`badge ${
                            item.level === 'ok'
                              ? 'badge-ok'
                              : item.level === 'warn'
                                ? 'badge-warn'
                                : 'badge-err'
                          }`}
                        >
                          {item.actor}
                        </span>
                      </td>
                      <td>{item.event}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'memory' && (
        <div
          id="rust-go-panel-memory"
          role="tabpanel"
          aria-labelledby="rust-go-tab-memory"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">3. Python &lt;-&gt; Rust &lt;-&gt; Go Idiom Translator</h3>
                <p className="panel-subtitle">
                  Side-by-side patterns across Python, Rust, and Go for daily engineering work.
                </p>
              </div>
              {renderCompletionBar('polyglot-idioms-lab', 'Polyglot Idioms')}
            </div>

            <div className="row-wrap" role="group" aria-label="Idiom Categories">
              {IDIOM_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  aria-pressed={idiomCategory === category}
                  className={`pill ${idiomCategory === category ? 'active' : ''}`}
                  onClick={() => setIdiomCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          {filteredIdioms.map((row) => (
            <div key={row.id} className="panel stack">
              <div className="panel-header">
                <div>
                  <h4 className="panel-title">{row.concept}</h4>
                  <p className="panel-subtitle">{row.category}</p>
                </div>
                <span className="badge badge-accent">{row.category}</span>
              </div>

              <div className="grid-3">
                <div className="stack">
                  <strong>Python</strong>
                  <pre className="code-block">{row.python}</pre>
                </div>
                <div className="stack">
                  <strong>Rust</strong>
                  <pre className="code-block">{row.rust}</pre>
                </div>
                <div className="stack">
                  <strong>Go</strong>
                  <pre className="code-block">{row.go}</pre>
                </div>
              </div>

              <div className="callout">
                <strong>Key Takeaway:</strong> {row.keyTakeaway}
              </div>
            </div>
          ))}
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
