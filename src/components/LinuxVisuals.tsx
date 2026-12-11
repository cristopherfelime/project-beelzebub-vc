import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { MemoryBudgetPreset, VisualSpec } from '../curriculum/types';
import {
  LINUX_COPY,
  LINUX_MEMORY_VISUAL_ID,
  LINUX_NET_VISUAL_ID,
  MEM_STEP,
  NET_PHASES,
  NET_SCENARIOS,
  actorLabel,
  applyMemAction,
  arrowGeometry,
  clampStep,
  classifyMem,
  describeMemEvent,
  getNetActors,
  getNetScenario,
  initMemState,
  limitsFromPreset,
  memPct,
  memScaleMax,
  memSegmentDetail,
  memTotal,
  phaseProgress,
  type MemAction,
  type MemState,
  type MemStatus,
  type PhaseState,
} from '../engines/linuxLesson';
import { InlineText } from './InlineText';

const PLAY_MS = 1700;

const PHASE_STATE_TEXT: Record<PhaseState, string> = {
  pending: 'not reached',
  active: 'in progress',
  done: 'complete',
  failed: 'failed',
  skipped: 'never reached',
};

export function LinuxVisuals({ visual }: { visual: VisualSpec }) {
  if (visual.id === LINUX_NET_VISUAL_ID) {
    return <LinuxNetSequence />;
  }
  if (
    visual.id === LINUX_MEMORY_VISUAL_ID &&
    visual.kind === 'structural-diagram' &&
    visual.variant === 'memory-budget' &&
    visual.presets.length > 0
  ) {
    return <LinuxMemoryChart presets={visual.presets} />;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* DNS / TCP / TLS sequence diagram                                    */
/* ------------------------------------------------------------------ */

function LinuxNetSequence() {
  const headingId = useId();
  const [scenarioId, setScenarioId] = useState(NET_SCENARIOS[0].id);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const scenario = getNetScenario(scenarioId);
  const actors = getNetActors(scenario);
  const total = scenario.messages.length;
  const current = clampStep(step, total);
  const atEnd = current === total - 1;
  const message = scenario.messages[current];
  const phases = phaseProgress(scenario, current);
  const phaseLabel = NET_PHASES.find((p) => p.id === message.phase)?.label ?? message.phase;

  useEffect(() => {
    if (!playing) return undefined;
    if (current >= total - 1) {
      setPlaying(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setStep((s) => clampStep(s + 1, total)), PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [playing, current, total]);

  const goTo = (idx: number, focus = false) => {
    const next = clampStep(idx, total);
    setPlaying(false);
    setStep(next);
    if (focus) {
      window.requestAnimationFrame(() => rowRefs.current[next]?.focus());
    }
  };

  const selectScenario = (id: string) => {
    setScenarioId(id);
    setStep(0);
    setPlaying(false);
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (atEnd) setStep(0);
    setPlaying(true);
  };

  const onRowsKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const keyMap: Record<string, number> = {
      ArrowDown: current + 1,
      ArrowRight: current + 1,
      ArrowUp: current - 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: total - 1,
    };
    const target = keyMap[event.key];
    if (target === undefined) return;
    event.preventDefault();
    goTo(target, true);
  };

  return (
    <section className="panel linux-visual linux-net" aria-labelledby={headingId}>
      <header className="linux-head">
        <h2 id={headingId} className="linux-title">
          {LINUX_COPY.net.title}
        </h2>
        <p className="linux-subtitle">{LINUX_COPY.net.subtitle}</p>
      </header>

      <div className="linux-chips" role="group" aria-label="Scenario">
        {NET_SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            className="linux-chip"
            aria-pressed={s.id === scenario.id}
            onClick={() => selectScenario(s.id)}
          >
            <span className={`linux-dot is-${s.result}`} aria-hidden="true" />
            {s.label}
          </button>
        ))}
      </div>

      <ol className="linux-phases" aria-label="Connection phases">
        {phases.map((p) => (
          <li key={p.id} className={`linux-phase is-${p.state}`}>
            <span className="linux-phase-mark" aria-hidden="true" />
            <span>{p.label}</span>
            <span className="linux-sr">, {PHASE_STATE_TEXT[p.state]}</span>
          </li>
        ))}
      </ol>

      <div className="linux-net-body">
        <div className="linux-seq">
          <div className="linux-seq-actors" aria-hidden="true">
            {actors.map((a) => (
              <div key={a.id} className="linux-seq-actor">
                <span className="linux-seq-actor-name">{a.label}</span>
                <span className="linux-seq-actor-sub">{a.sublabel}</span>
              </div>
            ))}
          </div>

          <div className="linux-seq-stage">
            <div className="linux-seq-lifelines" aria-hidden="true">
              {actors.map((a) => (
                <span key={a.id} />
              ))}
            </div>
            <ol className="linux-seq-rows" aria-label="Messages, use arrow keys to step" onKeyDown={onRowsKeyDown}>
              {scenario.messages.map((m, i) => {
                const geo = arrowGeometry(m.from, m.to);
                const rowState = i < current ? 'done' : i === current ? 'current' : 'future';
                const route = `${actorLabel(scenario, m.from)} to ${actorLabel(scenario, m.to)}`;
                return (
                  <li key={m.id} className={`linux-seq-row is-${rowState} is-${m.outcome}`}>
                    <button
                      ref={(el) => {
                        rowRefs.current[i] = el;
                      }}
                      type="button"
                      className="linux-seq-msg"
                      disabled={rowState === 'future'}
                      tabIndex={rowState === 'current' ? 0 : -1}
                      aria-current={rowState === 'current' ? 'step' : undefined}
                      aria-label={
                        rowState === 'future'
                          ? `Step ${i + 1}, not reached yet`
                          : `Step ${i + 1}: ${route}, ${m.label}${m.outcome === 'fail' ? ', failed' : ''}`
                      }
                      onClick={() => goTo(i)}
                    >
                      <span className="linux-seq-label" style={{ paddingInlineStart: `${geo.leftPct}%` }}>
                        <span className="linux-seq-num">{i + 1}</span>
                        <span className="linux-seq-text">{rowState === 'future' ? '' : m.label}</span>
                      </span>
                      <span className="linux-seq-track" aria-hidden="true">
                        <span
                          className={`linux-seq-arrow dir-${geo.direction}`}
                          style={{ left: `${geo.leftPct}%`, width: `${geo.widthPct}%` }}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <div className="linux-net-side">
          <div className="linux-controls" role="group" aria-label="Step controls">
            <button type="button" className="linux-btn" onClick={() => goTo(current - 1)} disabled={current === 0}>
              <span aria-hidden="true">&#8249;</span> Prev
            </button>
            <button type="button" className="linux-btn linux-btn-primary" aria-pressed={playing} onClick={togglePlay}>
              {playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}
            </button>
            <button type="button" className="linux-btn" onClick={() => goTo(current + 1)} disabled={atEnd}>
              Next <span aria-hidden="true">&#8250;</span>
            </button>
            <span className="linux-step-count">
              {current + 1} / {total}
            </span>
          </div>

          <div className={`linux-detail is-${message.outcome}`} aria-live="polite">
            <div className="linux-detail-meta">
              <span className="linux-tag">{phaseLabel}</span>
              <span className="linux-detail-route">
                {actorLabel(scenario, message.from)} <span aria-hidden="true">&#8594;</span>
                <span className="linux-sr"> to </span> {actorLabel(scenario, message.to)}
              </span>
            </div>
            <h3 className="linux-detail-title">{message.title}</h3>
            <p className="linux-detail-text">
              <InlineText text={message.detail} />
            </p>
            {message.evidence && <code className="linux-code">{message.evidence}</code>}
          </div>

          {atEnd && (
            <div className={`linux-outcome is-${scenario.result}`} role="status">
              <strong className="linux-outcome-title">{scenario.resultLabel}</strong>
              <p className="linux-outcome-text">
                <InlineText text={scenario.resultDetail} />
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* cgroup memory chart                                                 */
/* ------------------------------------------------------------------ */

type SegKey = 'anon' | 'cache' | 'kernel';

const SEGMENTS: { key: SegKey; label: string; reclaimable: boolean; fallback: string }[] = [
  {
    key: 'anon',
    label: 'Heap (anon)',
    reclaimable: false,
    fallback: 'Private process pages. Only freeing memory, swap, or exit gives them back.',
  },
  {
    key: 'cache',
    label: 'Page cache',
    reclaimable: true,
    fallback: 'Clean file-backed pages. The kernel drops these first under pressure.',
  },
  {
    key: 'kernel',
    label: 'Kernel',
    reclaimable: false,
    fallback: 'Slab, dentries, and socket buffers charged to the same cgroup.',
  },
];

const PRESET_NAMES: Record<string, string> = {
  'healthy-bounded': 'Healthy',
  'leaking-oom-137': 'Leaking worker',
  'memory-high-stall': 'Uncapped worker',
};

const STATUS_TEXT: Record<MemStatus, string> = {
  ok: 'Under High',
  pressure: 'Throttling',
  oom: 'OOM killed',
};

function LinuxMemoryChart({ presets }: { presets: MemoryBudgetPreset[] }) {
  const headingId = useId();
  const [presetIdx, setPresetIdx] = useState(0);
  const preset = presets[Math.min(presetIdx, presets.length - 1)];
  const limits = useMemo(() => limitsFromPreset(preset), [preset]);
  const initial = useMemo(() => initMemState(preset, limits), [preset, limits]);
  const [state, setState] = useState<MemState>(initial);
  const [selected, setSelected] = useState<SegKey>('anon');
  const [touched, setTouched] = useState(false);
  const restartRef = useRef<HTMLButtonElement | null>(null);

  const total = memTotal(state);
  const status = classifyMem(state, limits);
  const scale = memScaleMax(limits, initial);
  const highPct = memPct(limits.high, scale);
  const ceilPct = memPct(limits.ceiling, scale);
  const unit = limits.unit;
  const ceilingName = limits.ceilingKind === 'cgroup-max' ? 'Max' : 'host RAM';

  const selectPreset = (idx: number) => {
    const next = presets[idx];
    if (!next) return;
    setPresetIdx(idx);
    setState(initMemState(next));
    setTouched(false);
  };

  const act = (action: MemAction) => {
    const next = applyMemAction(state, action, limits, initial);
    setState(next);
    setTouched(true);
    if (next.killed && !state.killed) {
      window.requestAnimationFrame(() => restartRef.current?.focus());
    }
  };

  const values: Record<SegKey, number> = { anon: state.anon, cache: state.cache, kernel: state.kernel };
  const selectedSeg = SEGMENTS.find((s) => s.key === selected) ?? SEGMENTS[0];
  const headroomHigh = limits.high - total;
  const headroomMax = limits.ceiling - total;

  return (
    <section className="panel linux-visual linux-mem" aria-labelledby={headingId}>
      <header className="linux-head linux-head-row">
        <div>
          <h2 id={headingId} className="linux-title">
            {LINUX_COPY.memory.title}
          </h2>
          <p className="linux-subtitle">{LINUX_COPY.memory.subtitle}</p>
        </div>
        <span className={`linux-status is-${status}`}>{STATUS_TEXT[status]}</span>
      </header>

      {presets.length > 1 && (
        <div className="linux-chips" role="group" aria-label="Scenario">
          {presets.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              className="linux-chip"
              aria-pressed={idx === presetIdx}
              onClick={() => selectPreset(idx)}
            >
              <span className={`linux-dot is-${p.status}`} aria-hidden="true" />
              {PRESET_NAMES[p.id] ?? p.label}
            </button>
          ))}
        </div>
      )}

      <dl className="linux-mem-readout">
        <div>
          <dt>memory.current</dt>
          <dd>
            {total} <span className="linux-unit">{unit}</span>
          </dd>
        </div>
        <div>
          <dt>{headroomHigh >= 0 ? 'Room to High' : 'Over High by'}</dt>
          <dd>
            {Math.abs(headroomHigh)} <span className="linux-unit">{unit}</span>
          </dd>
        </div>
        <div>
          <dt>{headroomMax >= 0 ? `Room to ${ceilingName}` : `Over ${ceilingName} by`}</dt>
          <dd>
            {Math.abs(headroomMax)} <span className="linux-unit">{unit}</span>
          </dd>
        </div>
      </dl>

      <div className={`linux-mem-chart is-${status}`}>
        <div className="linux-mem-lane" aria-hidden="true">
          <span className={`linux-mem-mark is-high ${highPct > 55 ? 'is-end' : ''}`} style={{ left: `${highPct}%` }}>
            {limits.highLabel}
          </span>
        </div>
        <div
          className="linux-mem-bar"
          role="img"
          aria-label={`memory.current ${total} ${unit}: heap ${state.anon}, page cache ${state.cache}, kernel ${state.kernel}. ${limits.highLabel} ${unit}, ${limits.ceilingLabel} ${unit}.`}
        >
          <span className="linux-mem-over" style={{ left: `${ceilPct}%` }} aria-hidden="true" />
          <span className="linux-mem-fill" aria-hidden="true">
            {SEGMENTS.map((s) => (
              <span
                key={s.key}
                className={`linux-mem-seg is-${s.key} ${selected === s.key ? 'is-selected' : ''}`}
                style={{ width: `${memPct(values[s.key], scale)}%` }}
              />
            ))}
          </span>
          {state.killed && (
            <span className="linux-mem-killed">
              {limits.ceilingKind === 'cgroup-max' ? 'SIGKILL \u00b7 Exit 137' : 'Global OOM kill'}
            </span>
          )}
        </div>
        <div className="linux-mem-lane" aria-hidden="true">
          <span className={`linux-mem-mark is-max ${ceilPct > 55 ? 'is-end' : ''}`} style={{ left: `${ceilPct}%` }}>
            {limits.ceilingLabel}
          </span>
        </div>
        <span className="linux-mem-line is-high" style={{ left: `${highPct}%` }} aria-hidden="true" />
        <span className="linux-mem-line is-max" style={{ left: `${ceilPct}%` }} aria-hidden="true" />
      </div>

      <div className="linux-mem-actions" role="group" aria-label="Memory actions">
        <button type="button" className="linux-btn" onClick={() => act('grow-heap')} disabled={state.killed}>
          Grow heap +{MEM_STEP}
        </button>
        <button type="button" className="linux-btn" onClick={() => act('read-files')} disabled={state.killed}>
          Read files +{MEM_STEP}
        </button>
        <button type="button" className="linux-btn" onClick={() => act('reclaim')} disabled={state.killed}>
          Reclaim cache
        </button>
        <button type="button" className="linux-btn" onClick={() => act('free-heap')} disabled={state.killed}>
          Free heap &minus;{MEM_STEP}
        </button>
        <button
          ref={restartRef}
          type="button"
          className={`linux-btn ${state.killed ? 'linux-btn-primary' : 'linux-btn-quiet'}`}
          onClick={() => act('restart')}
        >
          {state.killed ? 'Restart worker' : 'Reset'}
        </button>
      </div>

      <p className={`linux-mem-event is-${status}`} role="status" aria-live="polite">
        {describeMemEvent(state, limits)}
      </p>

      <div className="linux-mem-inspect">
        <ul className="linux-mem-legend" aria-label="Memory components">
          {SEGMENTS.map((s) => (
            <li key={s.key}>
              <button
                type="button"
                className="linux-mem-key"
                aria-pressed={selected === s.key}
                onClick={() => setSelected(s.key)}
              >
                <span className={`linux-swatch is-${s.key}`} aria-hidden="true" />
                <span className="linux-mem-key-label">{s.label}</span>
                <span className="linux-mem-key-value">
                  {values[s.key]} {unit}
                </span>
                <span className={`linux-mem-key-tag ${s.reclaimable ? 'is-free' : ''}`}>
                  {s.reclaimable ? 'reclaimable' : 'pinned'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="linux-mem-detail">
          <InlineText
            text={(!touched && memSegmentDetail(preset, selectedSeg.key)) || selectedSeg.fallback}
          />
        </p>
      </div>
    </section>
  );
}
