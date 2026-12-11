import { useEffect, useState } from 'react';
import type { AnimatedFlowVisualSpec, FlowNode } from '../curriculum/types';
import { flowScene } from '../engines/flowScene';
import { ArchNodeGlyph, inferArchNodeKind } from './ArchNodeGraphics';
import { InlineText } from './InlineText';

function stepTitle(title: string) {
  return title.replace(/^(?:Step\s*)?\d+[.:)]\s*/i, '').replaceAll('->', '→');
}

export function AnimatedFlowDiagram({ spec }: { spec: AnimatedFlowVisualSpec }) {
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [intervalMs, setIntervalMs] = useState(6000);
  const [overview, setOverview] = useState(false);
  const [selected, setSelected] = useState<FlowNode>();
  const last = spec.steps.length - 1;
  const step = spec.steps[cursor];
  const { links, standalone } = flowScene(spec, overview ? 'all' : cursor);

  useEffect(() => {
    if (!playing) return;
    const timeout = window.setTimeout(() => {
      if (cursor + 1 >= last) setPlaying(false);
      setCursor(cursor + 1);
    }, intervalMs);
    return () => window.clearTimeout(timeout);
  }, [cursor, playing, last, intervalMs]);

  function move(index: number) {
    setPlaying(false);
    setSelected(undefined);
    setOverview(false);
    setCursor(index);
  }

  function actor(node: FlowNode) {
    const active = selected === node;
    return <button type="button" className="trace-node" data-tone={node.accent} aria-pressed={active}
      onClick={() => { setPlaying(false); setSelected(active ? undefined : node); }}>
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <ArchNodeGlyph kind={inferArchNodeKind(node.label + ' ' + node.sublabel)} cx={18} cy={18} size={21} color="currentColor" />
      </svg>
      <strong>{node.label}</strong>
      <span>{node.sublabel}</span>
      {active && <span className="trace-detail">
        {(node.badge || node.gcpService) && <b>{[node.badge, node.gcpService].filter(Boolean).join(' · ')}</b>}
        <InlineText text={node.detail} disableGlossary />
      </span>}
    </button>;
  }

  return <section className="panel trace" aria-label={spec.title}>
    <header>
      <h2 className="panel-title">{spec.title}</h2>
      <p className="panel-subtitle"><InlineText text={spec.subtitle} /></p>
    </header>
    <div className="trace-controls row-wrap">
      <button className="btn btn-secondary" disabled={!cursor || overview} onClick={() => move(cursor - 1)}>Prev</button>
      <button className="btn btn-primary" disabled={last === 0} onClick={() => {
        if (!playing) move(cursor === last || overview ? 0 : cursor);
        setPlaying(!playing);
      }}>{playing ? 'Pause' : !overview && cursor === last ? 'Replay' : 'Play'}</button>
      <button className="btn btn-secondary" disabled={cursor === last || overview} onClick={() => move(cursor + 1)}>Next</button>
      <select aria-label="Time per step" value={intervalMs} onChange={e => setIntervalMs(Number(e.target.value))}>
        {[3, 6, 10].map(s => <option key={s} value={s * 1000}>{s}s / step</option>)}
      </select>
      <button className="btn btn-secondary" aria-pressed={overview} onClick={() => {
        setPlaying(false); setOverview(!overview); setSelected(undefined);
      }}>{overview ? 'Back to step' : 'All connections'}</button>
    </div>
    <div className="trace-body">
      <nav aria-label="Walkthrough steps">
        {spec.steps.map((s, i) => <button key={i} aria-current={!overview && cursor === i ? 'step' : undefined}
          aria-label={`Step ${i + 1}. ${stepTitle(s.title)}`} onClick={() => move(i)}>
          <b>{i + 1}</b><span>{stepTitle(s.title)}</span>
        </button>)}
      </nav>
      <div className="trace-stage">
        <div aria-live="polite" aria-atomic="true">
          <h3>{overview ? `All ${links.length} connections` : stepTitle(step.title)}</h3>
          {!overview && <p><InlineText text={step.caption} /></p>}
        </div>
        <small>Select a component to inspect it.</small>
        {links.map(({ source, target, edge, index }) =>
          <div className="trace-link" key={index}>
            {actor(source)}
            <span className="trace-direction">{edge.label}
              <span className={edge.dashed ? 'trace-arrow dashed' : 'trace-arrow'} aria-label="to" role="img">
                {playing && <i key={cursor} />}
              </span>
            </span>
            {actor(target)}
          </div>)}
        {standalone.map(node => <div key={node.id}>{actor(node)}</div>)}
      </div>
    </div>
  </section>;
}
