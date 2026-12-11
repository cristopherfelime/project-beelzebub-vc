import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type {
  MatrixGridVisualSpec,
  MemoryBudgetVisualSpec,
  ResponseCurveVisualSpec,
  RingQuorumVisualSpec,
  StructuralDiagramVisualSpec,
  StructuralStatus,
  TimelineLanesVisualSpec,
} from '../curriculum/types';
import {
  computeMatrixGridLayout,
  computeMemoryBudgetLayout,
  computeResponseCurveLayout,
  computeRingQuorumLayout,
  computeTimelineLanesLayout,
  formatAxisNumber,
  getEventsAtTimelineMarker,
  type ComputedMatrixCell,
} from '../engines/structuralVisualEngine';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import { InlineText } from './InlineText';

type VariantKey = StructuralDiagramVisualSpec['variant'];

const VARIANT_EYEBROW: Record<VariantKey, string> = {
  'memory-budget': 'Capacity & Budget',
  'ring-quorum': 'Ring & Quorum',
  'timeline-lanes': 'Execution Timeline',
  'response-curve': 'Response Curve',
  'matrix-grid': 'Access & State Matrix',
};

const ROLE_LABELS: Record<'primary' | 'replica' | 'added' | 'down' | 'quorum', string> = {
  primary: 'Primary',
  replica: 'Replica',
  added: 'New Shard',
  down: 'Down',
  quorum: 'Quorum Overlap',
};

const CELL_STATE_LABELS: Record<ComputedMatrixCell['state'], string> = {
  active: 'Active',
  pruned: 'Pruned / Skipped',
  skew: 'Hot / Skew',
  idle: 'Idle',
};

function markerEdgeClass(pct: number): string {
  if (pct > 62) return 'is-end';
  if (pct < 24) return 'is-start';
  return 'is-mid';
}

function statusTone(status: StructuralStatus): string {
  if (status === 'critical') return 'is-critical';
  if (status === 'watch') return 'is-watch';
  return 'is-nominal';
}

/* -------------------------------------------------------------------------- */
/* 1. Memory / Quota Budget                                                   */
/* -------------------------------------------------------------------------- */

function MemoryBudgetView({
  spec,
  presetIdx,
}: {
  spec: MemoryBudgetVisualSpec;
  presetIdx: number;
}) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = useMemo(() => computeMemoryBudgetLayout(preset), [preset]);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(layout.defaultSelectedId);

  useEffect(() => {
    setSelectedSegId(layout.defaultSelectedId);
  }, [preset.id, layout.defaultSelectedId]);

  const selectedIndex = Math.max(
    0,
    layout.segments.findIndex((s) => s.id === selectedSegId),
  );
  const selectedSeg = layout.segments[selectedIndex] ?? layout.segments[0] ?? null;

  const stepSegment = (delta: number) => {
    if (layout.segments.length === 0) return;
    const nextIdx = (selectedIndex + delta + layout.segments.length) % layout.segments.length;
    setSelectedSegId(layout.segments[nextIdx].id);
  };

  const softText =
    preset.softThreshold !== undefined
      ? preset.softLabel ?? `Soft ${preset.softThreshold} ${preset.unit}`
      : null;
  const hardText =
    preset.hardThreshold !== undefined
      ? preset.hardLabel ?? `Hard ${preset.hardThreshold} ${preset.unit}`
      : `Capacity ${layout.totalCapacity} ${preset.unit}`;
  const bottomMarkerPct = layout.hardMarkerPct ?? layout.capacityPct;
  const bottomMarkerKind = layout.hardMarkerPct !== null ? 'is-hard' : 'is-cap';

  const headroomTone = layout.isOverflow
    ? 'is-critical'
    : layout.softHeadroomAmount !== null && layout.softHeadroomAmount < 0
      ? 'is-watch'
      : 'is-nominal';

  return (
    <div className="sv-scene">
      <dl className="sv-metrics">
        <div className="sv-metric">
          <dt>Allocated</dt>
          <dd>
            <span>{layout.usedTotal}</span>
            <span className="sv-unit">
              {preset.unit} ({layout.usedPct}%)
            </span>
          </dd>
        </div>
        <div className={`sv-metric ${headroomTone}`}>
          <dt>{layout.isOverflow ? 'Over Capacity' : 'Headroom'}</dt>
          <dd>
            <span>{layout.isOverflow ? `+${layout.overflowAmount}` : layout.headroomAmount}</span>
            <span className="sv-unit">{preset.unit}</span>
          </dd>
        </div>
        <div className="sv-metric">
          <dt>{preset.hardThreshold !== undefined ? 'Hard Ceiling' : 'Total Capacity'}</dt>
          <dd>
            <span>{preset.hardThreshold ?? layout.totalCapacity}</span>
            <span className="sv-unit">{preset.unit}</span>
          </dd>
        </div>
      </dl>

      <div className={`sv-budget-chart ${layout.isOverflow ? 'is-overflow' : ''}`}>
        {layout.softMarkerPct !== null && softText && (
          <div className="sv-budget-lane sv-budget-lane-top" aria-hidden="true">
            <span
              className={`sv-budget-mark is-soft ${markerEdgeClass(layout.softMarkerPct)}`}
              style={{ left: `${layout.softMarkerPct}%` }}
            >
              {softText}
            </span>
          </div>
        )}

        <div className="sv-budget-track-wrap">
          <div
            className="sv-budget-bar"
            role="group"
            aria-label={`${spec.title}: ${layout.usedTotal} of ${layout.totalCapacity} ${preset.unit} allocated`}
          >
            {layout.isOverflow && (
              <span
                className="sv-budget-overflow-zone"
                style={{ left: `${layout.capacityPct}%` }}
                aria-hidden="true"
              />
            )}
            <div className="sv-budget-segments">
              {layout.segments.map((seg) => {
                const isSelected = selectedSeg?.id === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    className={`sv-budget-seg sv-accent-${seg.accent} ${isSelected ? 'is-selected' : ''}`}
                    style={{ width: `${seg.widthPct}%` }}
                    aria-pressed={isSelected}
                    aria-label={`${seg.label}: ${seg.value} ${preset.unit} (${seg.shareOfCapacityPct}% of capacity)`}
                    onClick={() => setSelectedSegId(seg.id)}
                  >
                    {seg.widthPct >= 14 && (
                      <span className="sv-budget-seg-val">
                        {seg.value} {preset.unit}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {layout.isOverflow && (
              <span className="sv-budget-over-pill" aria-hidden="true">
                +{layout.overflowAmount} {preset.unit} OVER
              </span>
            )}
          </div>

          {layout.softMarkerPct !== null && (
            <span
              className="sv-budget-guide is-soft"
              style={{ left: `${layout.softMarkerPct}%` }}
              aria-hidden="true"
            />
          )}
          <span
            className={`sv-budget-guide ${bottomMarkerKind}`}
            style={{ left: `${bottomMarkerPct}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="sv-budget-lane sv-budget-lane-bottom" aria-hidden="true">
          <span
            className={`sv-budget-mark ${bottomMarkerKind} ${markerEdgeClass(bottomMarkerPct)}`}
            style={{ left: `${bottomMarkerPct}%` }}
          >
            {hardText}
          </span>
        </div>
      </div>

      {/* Explicit threshold strip ensures 100% visibility at 320px even when markers sit close */}
      <div className="sv-threshold-strip" aria-label="Capacity thresholds">
        <span className="sv-threshold-chip">
          <span className="sv-swatch is-cap" aria-hidden="true" />
          Cap: <strong>{layout.totalCapacity} {preset.unit}</strong>
        </span>
        {preset.softThreshold !== undefined && (
          <span className="sv-threshold-chip">
            <span className="sv-swatch is-soft" aria-hidden="true" />
            {softText}
          </span>
        )}
        {preset.hardThreshold !== undefined && (
          <span className="sv-threshold-chip">
            <span className="sv-swatch is-hard" aria-hidden="true" />
            {hardText}
          </span>
        )}
      </div>

      <div className="sv-budget-list" role="group" aria-label="Inspect allocation segments">
        {layout.segments.map((seg) => {
          const isSelected = selectedSeg?.id === seg.id;
          return (
            <button
              key={seg.id}
              type="button"
              className={`sv-budget-key sv-accent-${seg.accent} ${isSelected ? 'is-selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => setSelectedSegId(seg.id)}
            >
              <span className="sv-key-head">
                <span className="sv-key-dot" aria-hidden="true" />
                <span className="sv-key-label">{seg.label}</span>
              </span>
              <span className="sv-key-meta">
                <strong className="sv-key-val">
                  {seg.value} {preset.unit}
                </strong>
                <span className="sv-key-pct">{seg.shareOfCapacityPct}%</span>
              </span>
              <span className="sv-key-bar" aria-hidden="true">
                <span style={{ width: `${Math.min(100, seg.shareOfCapacityPct)}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      {selectedSeg && (
        <div className={`sv-inspector sv-accent-${selectedSeg.accent}`} aria-live="polite">
          <div className="sv-inspector-head">
            <div className="sv-inspector-title-row">
              <span className="sv-key-dot" aria-hidden="true" />
              <strong className="sv-inspector-title">{selectedSeg.label}</strong>
              <span className="sv-inspector-tag">
                {selectedSeg.value} {preset.unit} · {selectedSeg.shareOfCapacityPct}% of cap
              </span>
            </div>
            {layout.segments.length > 1 && (
              <div className="sv-stepper" role="group" aria-label="Cycle segments">
                <button
                  type="button"
                  className="sv-step-btn"
                  aria-label="Previous segment"
                  onClick={() => stepSegment(-1)}
                >
                  &#8249; Prev
                </button>
                <span className="sv-step-count">
                  {selectedIndex + 1}/{layout.segments.length}
                </span>
                <button
                  type="button"
                  className="sv-step-btn"
                  aria-label="Next segment"
                  onClick={() => stepSegment(1)}
                >
                  Next &#8250;
                </button>
              </div>
            )}
          </div>
          <p className="sv-inspector-body">
            {selectedSeg.detail ? (
              <InlineText text={selectedSeg.detail} />
            ) : (
              `${selectedSeg.label} accounts for ${selectedSeg.value} ${preset.unit} (${selectedSeg.shareOfCapacityPct}% of total capacity).`
            )}
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Ring & Quorum                                                           */
/* -------------------------------------------------------------------------- */

function RingQuorumView({
  spec,
  presetIdx,
}: {
  spec: RingQuorumVisualSpec;
  presetIdx: number;
}) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = useMemo(() => computeRingQuorumLayout(preset, 200, 160, 84), [preset]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(layout.defaultSelectedId);

  useEffect(() => {
    setSelectedNodeId(layout.defaultSelectedId);
  }, [preset.id, layout.defaultSelectedId]);

  const selectedIndex = Math.max(
    0,
    layout.nodes.findIndex((n) => n.id === selectedNodeId),
  );
  const selectedNode = layout.nodes[selectedIndex] ?? layout.nodes[0] ?? null;

  const stepNode = (delta: number) => {
    if (layout.nodes.length === 0) return;
    const nextIdx = (selectedIndex + delta + layout.nodes.length) % layout.nodes.length;
    setSelectedNodeId(layout.nodes[nextIdx].id);
  };

  const nTotal = preset.replicationFactorN ?? 0;
  const wCount = preset.writeQuorumW ?? 0;
  const rCount = preset.readQuorumR ?? 0;

  return (
    <div className="sv-scene">
      <div className="sv-ring-grid">
        <div className="sv-ring-canvas">
          <svg
            viewBox="0 0 400 320"
            className="sv-ring-svg"
            role="group"
            aria-label={`${spec.title}: ${preset.label}`}
          >
            {/* Compass degree reference ticks */}
            {[0, 90, 180, 270].map((deg) => {
              const rad = ((deg - 90) * Math.PI) / 180;
              const x1 = layout.cx + (layout.radius - 7) * Math.cos(rad);
              const y1 = layout.cy + (layout.radius - 7) * Math.sin(rad);
              const x2 = layout.cx + (layout.radius + 7) * Math.cos(rad);
              const y2 = layout.cy + (layout.radius + 7) * Math.sin(rad);
              return (
                <line
                  key={deg}
                  x1={x1.toFixed(1)}
                  y1={y1.toFixed(1)}
                  x2={x2.toFixed(1)}
                  y2={y2.toFixed(1)}
                  className="sv-ring-tick"
                />
              );
            })}

            {/* Inner reference orbit */}
            <circle
              cx={layout.cx}
              cy={layout.cy}
              r={layout.radius - 24}
              className="sv-ring-orbit-inner"
            />

            {/* Quorum mesh chords connecting nodes */}
            {preset.mode === 'quorum' && layout.nodes.length >= 2 && (
              <polygon
                points={layout.nodes.map((n) => `${n.x},${n.y}`).join(' ')}
                className="sv-ring-mesh"
              />
            )}

            {/* Main ring track */}
            <circle cx={layout.cx} cy={layout.cy} r={layout.radius} className="sv-ring-track" />

            {/* Highlighted active / migration arc */}
            {layout.highlightedArcPath && (
              <path
                d={layout.highlightedArcPath}
                className={`sv-ring-arc ${statusTone(preset.status)}`}
              />
            )}

            {/* Center medallion */}
            <circle cx={layout.cx} cy={layout.cy} r="48" className="sv-ring-center" />
            {preset.mode === 'quorum' && layout.quorumStrong !== null ? (
              <>
                <text x={layout.cx} y={layout.cy - 10} textAnchor="middle" className="sv-ring-center-kicker">
                  W + R {layout.quorumStrong ? '>' : '<='} N
                </text>
                <text x={layout.cx} y={layout.cy + 10} textAnchor="middle" className="sv-ring-center-main">
                  {layout.quorumSum} vs {nTotal}
                </text>
                <text
                  x={layout.cx}
                  y={layout.cy + 27}
                  textAnchor="middle"
                  className={`sv-ring-center-status ${layout.quorumStrong ? 'is-nominal' : 'is-critical'}`}
                >
                  {layout.quorumStrong ? 'OVERLAP' : 'STALE RISK'}
                </text>
              </>
            ) : (
              <>
                <text x={layout.cx} y={layout.cy - 10} textAnchor="middle" className="sv-ring-center-kicker">
                  KEY MOVE
                </text>
                <text x={layout.cx} y={layout.cy + 10} textAnchor="middle" className="sv-ring-center-main">
                  {layout.arcPct !== null ? `${layout.arcPct}%` : 'RING'}
                </text>
                <text
                  x={layout.cx}
                  y={layout.cy + 27}
                  textAnchor="middle"
                  className={`sv-ring-center-status ${statusTone(preset.status)}`}
                >
                  {preset.status === 'nominal' ? 'LOCALIZED' : 'REHASH ALL'}
                </text>
              </>
            )}

            {/* Interactive ring nodes */}
            {layout.nodes.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              const r = node.role === 'added' || node.role === 'quorum' ? 15 : 12.5;
              const labelYOffset =
                node.labelAnchor === 'middle'
                  ? node.angleDeg > 90 && node.angleDeg < 270
                    ? 10
                    : -4
                  : 4;
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.label} (${ROLE_LABELS[node.role]}) at ${node.angleDeg} degrees`}
                  className={`sv-ring-node sv-accent-${node.accent} ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setSelectedNodeId(node.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNodeId(node.id);
                    }
                  }}
                >
                  {isSelected && (
                    <circle cx={node.x} cy={node.y} r={r + 6} className="sv-ring-node-halo" />
                  )}
                  <circle cx={node.x} cy={node.y} r={r} className="sv-ring-node-circle" />
                  {node.role === 'down' && (
                    <text x={node.x} y={node.y + 4.5} textAnchor="middle" className="sv-ring-node-glyph">
                      X
                    </text>
                  )}
                  {node.role === 'added' && (
                    <text x={node.x} y={node.y + 4.5} textAnchor="middle" className="sv-ring-node-glyph">
                      +
                    </text>
                  )}
                  {node.role === 'quorum' && (
                    <circle cx={node.x} cy={node.y} r="4.5" className="sv-ring-node-core" />
                  )}
                  <text
                    x={node.calloutX}
                    y={node.calloutY + labelYOffset}
                    textAnchor={node.labelAnchor}
                    className="sv-ring-node-label"
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="sv-ring-panel">
          <div className="sv-ring-summary-box">
            <div className="sv-ring-summary-head">
              <strong>
                {preset.mode === 'quorum' ? 'Quorum Overlap Check' : 'Hash Ring Rebalance'}
              </strong>
              {preset.ringSummary && <span className="sv-ring-summary-sub">{preset.ringSummary}</span>}
            </div>

            {preset.mode === 'quorum' && layout.quorumStrong !== null && nTotal > 0 && (
              <div className="sv-quorum-block">
                <div className="sv-quorum-eq">
                  <span className="sv-quorum-pill">N = {nTotal}</span>
                  <span className="sv-quorum-pill is-write">W = {wCount}</span>
                  <span className="sv-quorum-pill is-read">R = {rCount}</span>
                  <span className={`sv-quorum-verdict ${layout.quorumStrong ? 'is-nominal' : 'is-critical'}`}>
                    W + R = {layout.quorumSum} {layout.quorumStrong ? '>' : '<='} {nTotal}
                  </span>
                </div>
                <div className="sv-quorum-slots" aria-label="Replica write and read overlap diagram">
                  {Array.from({ length: nTotal }, (_, i) => {
                    const hasW = i < wCount;
                    const hasR = i >= nTotal - rCount;
                    const slotClass =
                      hasW && hasR
                        ? 'is-overlap'
                        : hasW
                          ? 'is-write'
                          : hasR
                            ? 'is-read'
                            : 'is-idle';
                    return (
                      <div key={i} className={`sv-quorum-slot ${slotClass}`}>
                        <span className="sv-quorum-slot-name">Replica {i + 1}</span>
                        <span className="sv-quorum-slot-tags">
                          {hasW && hasR ? 'W + R' : hasW ? 'Write' : hasR ? 'Read' : 'Idle'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {preset.movedFractionLabel && (
              <div className="sv-move-block">
                <div className="sv-move-head">
                  <span>Key Movement</span>
                  <strong>{preset.movedFractionLabel}</strong>
                </div>
                <div className="sv-move-bar" aria-hidden="true">
                  <span
                    className={statusTone(preset.status)}
                    style={{ width: `${Math.max(4, Math.min(100, layout.arcPct ?? 14.3))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="sv-node-chips" role="group" aria-label="Select ring node">
            {layout.nodes.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  className={`sv-node-chip sv-accent-${node.accent} ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedNodeId(node.id)}
                >
                  <span className="sv-key-dot" aria-hidden="true" />
                  <span>{node.label}</span>
                  <span className="sv-node-role">{ROLE_LABELS[node.role]}</span>
                </button>
              );
            })}
          </div>

          {selectedNode && (
            <div className={`sv-inspector sv-accent-${selectedNode.accent}`} aria-live="polite">
              <div className="sv-inspector-head">
                <div className="sv-inspector-title-row">
                  <span className="sv-key-dot" aria-hidden="true" />
                  <strong className="sv-inspector-title">{selectedNode.label}</strong>
                  <span className="sv-inspector-tag">
                    {ROLE_LABELS[selectedNode.role]} · {selectedNode.angleDeg}°
                  </span>
                </div>
                {layout.nodes.length > 1 && (
                  <div className="sv-stepper" role="group" aria-label="Cycle ring nodes">
                    <button
                      type="button"
                      className="sv-step-btn"
                      aria-label="Previous node"
                      onClick={() => stepNode(-1)}
                    >
                      &#8249; Prev
                    </button>
                    <span className="sv-step-count">
                      {selectedIndex + 1}/{layout.nodes.length}
                    </span>
                    <button
                      type="button"
                      className="sv-step-btn"
                      aria-label="Next node"
                      onClick={() => stepNode(1)}
                    >
                      Next &#8250;
                    </button>
                  </div>
                )}
              </div>
              <p className="sv-inspector-body">
                {selectedNode.detail ? (
                  <InlineText text={selectedNode.detail} />
                ) : (
                  `${selectedNode.label} participates as ${ROLE_LABELS[selectedNode.role].toLowerCase()} at ${selectedNode.angleDeg}° on the ring.`
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Timeline Swimlanes                                                      */
/* -------------------------------------------------------------------------- */

function TimelineLanesView({
  spec,
  presetIdx,
}: {
  spec: TimelineLanesVisualSpec;
  presetIdx: number;
}) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = useMemo(() => computeTimelineLanesLayout(preset, 620), [preset]);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(layout.defaultSelectedId);
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEventId(layout.defaultSelectedId);
    setActiveMarkerId(null);
  }, [preset.id, layout.defaultSelectedId]);

  const activeMarker = layout.markers.find((m) => m.id === activeMarkerId) ?? null;
  const markerHitEvents = useMemo(
    () => (activeMarker ? getEventsAtTimelineMarker(layout, activeMarker.atPct) : []),
    [layout, activeMarker],
  );
  const markerHitIds = useMemo(
    () => new Set(markerHitEvents.map((e) => e.id)),
    [markerHitEvents],
  );

  const selectedEvent =
    layout.events.find((e) => e.id === selectedEventId) ??
    layout.events.find((e) => e.id === layout.orderedEventIds[0]) ??
    null;

  const chronoIdx = selectedEvent
    ? Math.max(0, layout.orderedEventIds.indexOf(selectedEvent.id))
    : 0;

  const stepChrono = (delta: number) => {
    const total = layout.orderedEventIds.length;
    if (total === 0) return;
    const nextIdx = (chronoIdx + delta + total) % total;
    setActiveMarkerId(null);
    setSelectedEventId(layout.orderedEventIds[nextIdx]);
  };

  const selectEvent = (id: string) => {
    setActiveMarkerId(null);
    setSelectedEventId(id);
  };

  const toggleMarker = (id: string) => {
    setActiveMarkerId((prev) => (prev === id ? null : id));
  };

  const hasTier1Marker = layout.markers.some((m) => m.tier === 1);

  return (
    <div className="sv-scene">
      <div className="sv-tl-toolbar">
        <span className="sv-tl-axis-label">{preset.xAxisLabel}</span>
        {layout.orderedEventIds.length > 1 && (
          <div className="sv-stepper" role="group" aria-label="Step through timeline events">
            <button
              type="button"
              className="sv-step-btn"
              aria-label="Previous timeline event"
              onClick={() => stepChrono(-1)}
            >
              &#8249; Prev
            </button>
            <span className="sv-step-count">
              {chronoIdx + 1}/{layout.orderedEventIds.length}
            </span>
            <button
              type="button"
              className="sv-step-btn"
              aria-label="Next timeline event"
              onClick={() => stepChrono(1)}
            >
              Next &#8250;
            </button>
          </div>
        )}
      </div>

      {layout.markers.length > 0 && (
        <div className="sv-tl-markers-bar" role="group" aria-label="Timeline milestones">
          <span className="sv-tl-markers-kicker">Checkpoints</span>
          {layout.markers.map((marker) => {
            const isActive = activeMarkerId === marker.id;
            return (
              <button
                key={marker.id}
                type="button"
                className={`sv-marker-pill sv-accent-${marker.accent} ${isActive ? 'is-selected' : ''}`}
                aria-pressed={isActive}
                onClick={() => toggleMarker(marker.id)}
              >
                <span className="sv-key-dot" aria-hidden="true" />
                <span>{marker.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Desktop horizontal swimlane tracks (>= 580px container) */}
      <div className="sv-tl-desktop" aria-label={`${spec.title} timeline swimlanes`}>
        {layout.markers.length > 0 && (
          <div className={`sv-tl-ruler ${hasTier1Marker ? 'has-two-tiers' : ''}`} aria-hidden="true">
            <div className="sv-tl-ruler-spacer" />
            <div className="sv-tl-ruler-track">
              {layout.markers.map((marker) => (
                <span
                  key={marker.id}
                  className={`sv-tl-flag sv-accent-${marker.accent} ${markerEdgeClass(marker.atPct)} ${marker.tier === 1 ? 'is-tier-1' : ''} ${activeMarkerId === marker.id ? 'is-selected' : ''}`}
                  style={{ left: `${marker.atPct}%` }}
                >
                  {marker.label}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="sv-tl-lanes">
          {layout.lanes.map((lane, laneIdx) => {
            const laneEvents = layout.events.filter((ev) => ev.laneIndex === laneIdx);
            const subRows = layout.laneSubRowCounts[laneIdx] ?? 1;
            const trackHeight = subRows * 42 + 8;
            return (
              <div key={lane.id} className="sv-tl-lane">
                <div className="sv-tl-lane-label">{lane.label}</div>
                <div className="sv-tl-lane-track" style={{ minHeight: `${trackHeight}px` }}>
                  <span className="sv-tl-gridline" style={{ left: '25%' }} aria-hidden="true" />
                  <span className="sv-tl-gridline" style={{ left: '50%' }} aria-hidden="true" />
                  <span className="sv-tl-gridline" style={{ left: '75%' }} aria-hidden="true" />
                  {layout.markers.map((marker) => (
                    <span
                      key={marker.id}
                      className={`sv-tl-marker-line sv-accent-${marker.accent} ${activeMarkerId === marker.id ? 'is-selected' : ''}`}
                      style={{ left: `${marker.atPct}%` }}
                      aria-hidden="true"
                    />
                  ))}
                  {laneEvents.map((ev) => {
                    const isSelected = !activeMarker && selectedEvent?.id === ev.id;
                    const isMarkerHit = activeMarker !== null && markerHitIds.has(ev.id);
                    const isDimmed = activeMarker !== null && !isMarkerHit;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        title={`${ev.label}${ev.detail ? ` — ${ev.detail}` : ''}`}
                        className={`sv-tl-event sv-accent-${ev.accent} ${isSelected || isMarkerHit ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                        style={{
                          left: `${ev.startPct}%`,
                          width: `${ev.widthPct}%`,
                          top: `${ev.subRow * 42 + 6}px`,
                        }}
                        aria-pressed={isSelected}
                        aria-label={`${lane.label}: ${ev.label} (${ev.startPct}% to ${ev.endPct}%)`}
                        onClick={() => selectEvent(ev.id)}
                      >
                        <span className="sv-tl-event-text">{ev.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile vertical lane cards (< 580px container, crisp at 320px) */}
      <div className="sv-tl-mobile" aria-label={`${spec.title} lanes (compact vertical view)`}>
        {layout.lanes.map((lane, laneIdx) => {
          const laneEvents = layout.events
            .filter((ev) => ev.laneIndex === laneIdx)
            .sort((a, b) => a.startPct - b.startPct);
          return (
            <div key={lane.id} className="sv-tl-mobile-lane">
              <div className="sv-tl-mobile-head">
                <strong>{lane.label}</strong>
                <span className="sv-tl-mobile-count">
                  {laneEvents.length} {laneEvents.length === 1 ? 'event' : 'events'}
                </span>
              </div>
              <div className="sv-tl-mobile-events">
                {laneEvents.map((ev) => {
                  const isSelected = !activeMarker && selectedEvent?.id === ev.id;
                  const isMarkerHit = activeMarker !== null && markerHitIds.has(ev.id);
                  const isDimmed = activeMarker !== null && !isMarkerHit;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      className={`sv-tl-mobile-ev sv-accent-${ev.accent} ${isSelected || isMarkerHit ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => selectEvent(ev.id)}
                    >
                      <span className="sv-tl-mobile-ev-top">
                        <span className="sv-key-dot" aria-hidden="true" />
                        <span className="sv-tl-mobile-ev-label">{ev.label}</span>
                      </span>
                      <span className="sv-tl-mini-rail" aria-hidden="true">
                        <span
                          className="sv-tl-mini-fill"
                          style={{ left: `${ev.startPct}%`, width: `${ev.widthPct}%` }}
                        />
                        {layout.markers.map((marker) => (
                          <span
                            key={marker.id}
                            className={`sv-tl-mini-tick sv-accent-${marker.accent}`}
                            style={{ left: `${marker.atPct}%` }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline Inspector: either active Marker snapshot or selected Event detail */}
      {activeMarker ? (
        <div className={`sv-inspector sv-accent-${activeMarker.accent}`} aria-live="polite">
          <div className="sv-inspector-head">
            <div className="sv-inspector-title-row">
              <span className="sv-key-dot" aria-hidden="true" />
              <strong className="sv-inspector-title">Checkpoint: {activeMarker.label}</strong>
              <span className="sv-inspector-tag">
                {markerHitEvents.length} active {markerHitEvents.length === 1 ? 'lane' : 'lanes'}
              </span>
            </div>
            <button
              type="button"
              className="sv-step-btn"
              onClick={() => setActiveMarkerId(null)}
            >
              Clear
            </button>
          </div>
          {markerHitEvents.length > 0 ? (
            <ul className="sv-marker-hits">
              {markerHitEvents.map((ev) => (
                <li key={ev.id}>
                  <strong>{layout.lanes[ev.laneIndex]?.label}:</strong> {ev.label}
                </li>
              ))}
            </ul>
          ) : (
            <p className="sv-inspector-body">
              Boundary milestone at {activeMarker.atPct}% along the timeline.
            </p>
          )}
        </div>
      ) : (
        selectedEvent && (
          <div className={`sv-inspector sv-accent-${selectedEvent.accent}`} aria-live="polite">
            <div className="sv-inspector-head">
              <div className="sv-inspector-title-row">
                <span className="sv-key-dot" aria-hidden="true" />
                <strong className="sv-inspector-title">{selectedEvent.label}</strong>
                <span className="sv-inspector-tag">
                  {layout.lanes[selectedEvent.laneIndex]?.label} · Step #{selectedEvent.chronologicalIndex + 1}
                </span>
              </div>
            </div>
            <p className="sv-inspector-body">
              {selectedEvent.detail ? (
                <InlineText text={selectedEvent.detail} />
              ) : (
                `Active in ${layout.lanes[selectedEvent.laneIndex]?.label} from ${selectedEvent.startPct}% to ${selectedEvent.endPct}% of the sequence.`
              )}
            </p>
          </div>
        )
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Response Curve                                                          */
/* -------------------------------------------------------------------------- */

function ResponseCurveView({
  spec,
  presetIdx,
}: {
  spec: ResponseCurveVisualSpec;
  presetIdx: number;
}) {
  const uid = useId().replace(/:/g, '');
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = useMemo(() => computeResponseCurveLayout(preset, 560, 248), [preset]);
  const [inspectedIdx, setInspectedIdx] = useState<number>(layout.nearestFocusPointIndex);

  useEffect(() => {
    setInspectedIdx(layout.nearestFocusPointIndex);
  }, [preset.id, layout.nearestFocusPointIndex]);

  const safePointIdx =
    layout.points.length > 0
      ? Math.max(0, Math.min(layout.points.length - 1, inspectedIdx))
      : -1;
  const inspectedPt = safePointIdx >= 0 ? layout.points[safePointIdx] : null;
  const isAtOperatingPoint =
    inspectedPt?.isFocusMatch === true;

  const stepPoint = (delta: number) => {
    if (layout.points.length === 0) return;
    setInspectedIdx((prev) => {
      const base = prev < 0 ? 0 : prev;
      return (base + delta + layout.points.length) % layout.points.length;
    });
  };

  const deltaY = inspectedPt ? Number((inspectedPt.y - preset.focusY).toFixed(2)) : 0;
  const gradId = `sv-curve-grad-${uid}`;
  const hatchId = `sv-curve-hatch-${uid}`;

  return (
    <div className="sv-scene">
      <div className="sv-curve-bar">
        <span className="sv-curve-axis-tag">Y: {preset.yLabel}</span>
        {preset.dangerStartX !== undefined && (
          <span className="sv-danger-chip">
            <span className="sv-swatch is-hard" aria-hidden="true" />
            {preset.dangerLabel ?? `Danger >= ${formatAxisNumber(preset.dangerStartX)}`}
          </span>
        )}
      </div>

      <div className="sv-curve-stage">
        <svg
          viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
          className="sv-curve-svg"
          role="group"
          aria-label={`${spec.title}: ${preset.label}. Operating point ${preset.focusLabel}.`}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--sky)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--sky)" stopOpacity="0.02" />
            </linearGradient>
            <pattern
              id={hatchId}
              width="10"
              height="10"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="10" stroke="var(--err)" strokeOpacity="0.22" strokeWidth="2" />
            </pattern>
          </defs>

          {/* Horizontal & vertical gridlines + axis ticks */}
          {layout.yTicks.map((tick) => (
            <g key={`y-${tick.value}`}>
              <line
                x1={layout.plotLeft}
                y1={tick.pos}
                x2={layout.plotRight}
                y2={tick.pos}
                className="sv-curve-grid"
              />
              <text
                x={layout.plotLeft - 8}
                y={tick.pos + 4.5}
                textAnchor="end"
                className="sv-curve-tick-label"
              >
                {tick.label}
              </text>
            </g>
          ))}
          {layout.xTicks.map((tick) => (
            <g key={`x-${tick.value}`}>
              <line
                x1={tick.pos}
                y1={layout.plotTop}
                x2={tick.pos}
                y2={layout.plotBottom}
                className="sv-curve-grid"
              />
              <text
                x={tick.pos}
                y={layout.plotBottom + 18}
                textAnchor="middle"
                className="sv-curve-tick-label"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* Danger region shading + boundary */}
          {layout.dangerRectX !== null && layout.dangerRectWidth !== null && (
            <g>
              <rect
                x={layout.dangerRectX}
                y={layout.plotTop}
                width={layout.dangerRectWidth}
                height={layout.plotBottom - layout.plotTop}
                fill={`url(#${hatchId})`}
              />
              <rect
                x={layout.dangerRectX}
                y={layout.plotTop}
                width={layout.dangerRectWidth}
                height={layout.plotBottom - layout.plotTop}
                className="sv-curve-danger-fill"
              />
              <line
                x1={layout.dangerRectX}
                y1={layout.plotTop}
                x2={layout.dangerRectX}
                y2={layout.plotBottom}
                className="sv-curve-danger-line"
              />
            </g>
          )}

          {/* Plot axes */}
          <line
            x1={layout.plotLeft}
            y1={layout.plotBottom}
            x2={layout.plotRight}
            y2={layout.plotBottom}
            className="sv-curve-axis"
          />
          <line
            x1={layout.plotLeft}
            y1={layout.plotTop}
            x2={layout.plotLeft}
            y2={layout.plotBottom}
            className="sv-curve-axis"
          />

          {/* Area fill & response curve */}
          {layout.areaPath && <path d={layout.areaPath} fill={`url(#${gradId})`} />}
          <polyline className="sv-curve-line" points={layout.polylinePoints} />

          {/* Inspected point crosshair when probing away from operating point */}
          {inspectedPt && !isAtOperatingPoint && (
            <g aria-hidden="true">
              <line
                x1={inspectedPt.cx}
                y1={layout.plotTop}
                x2={inspectedPt.cx}
                y2={layout.plotBottom}
                className="sv-curve-probe-line"
              />
              <line
                x1={layout.plotLeft}
                y1={inspectedPt.cy}
                x2={inspectedPt.cx}
                y2={inspectedPt.cy}
                className="sv-curve-probe-line"
              />
            </g>
          )}

          {/* Operating point drop lines */}
          <line
            x1={layout.focusCx}
            y1={layout.focusCy}
            x2={layout.focusCx}
            y2={layout.plotBottom}
            className={`sv-curve-focus-drop ${statusTone(preset.status)}`}
          />
          <line
            x1={layout.plotLeft}
            y1={layout.focusCy}
            x2={layout.focusCx}
            y2={layout.focusCy}
            className={`sv-curve-focus-drop ${statusTone(preset.status)}`}
          />

          {/* Clickable sample points */}
          {layout.points.map((pt) => {
            const isInspected = inspectedPt?.index === pt.index;
            return (
              <g
                key={pt.index}
                role="button"
                tabIndex={0}
                className={`sv-curve-pt ${pt.inDangerZone ? 'is-danger' : ''} ${isInspected ? 'is-inspected' : ''}`}
                aria-label={`Point ${pt.index + 1}: ${preset.xLabel} ${formatAxisNumber(pt.x)}, ${preset.yLabel} ${formatAxisNumber(pt.y)}${pt.inDangerZone ? ' (danger zone)' : ''}`}
                onClick={() => setInspectedIdx(pt.index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setInspectedIdx(pt.index);
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    stepPoint(1);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    stepPoint(-1);
                  }
                }}
              >
                <circle cx={pt.cx} cy={pt.cy} r="14" fill="transparent" />
                {isInspected && <circle cx={pt.cx} cy={pt.cy} r="10" className="sv-curve-pt-halo" />}
                <circle cx={pt.cx} cy={pt.cy} r={isInspected ? 6 : 4} className="sv-curve-pt-dot" />
              </g>
            );
          })}

          {/* Operating point beacon */}
          <g className={`sv-curve-focus ${statusTone(preset.status)}`} aria-hidden="true">
            <circle cx={layout.focusCx} cy={layout.focusCy} r="11" className="sv-curve-focus-halo" />
            <circle cx={layout.focusCx} cy={layout.focusCy} r="6" className="sv-curve-focus-dot" />
          </g>
        </svg>
      </div>

      <div className="sv-curve-bar sv-curve-bar-bottom">
        <span className="sv-curve-axis-tag">
          X: {preset.xLabel} ({formatAxisNumber(preset.xMin)}..{formatAxisNumber(preset.xMax)})
        </span>
        {layout.points.length > 1 && (
          <div className="sv-stepper" role="group" aria-label="Probe curve points">
            <button
              type="button"
              className="sv-step-btn"
              aria-label="Previous curve point"
              onClick={() => stepPoint(-1)}
            >
              &#8249; Prev
            </button>
            <button
              type="button"
              className={`sv-step-btn ${isAtOperatingPoint ? 'is-active' : ''}`}
              onClick={() => setInspectedIdx(layout.nearestFocusPointIndex)}
            >
              Focus
            </button>
            <button
              type="button"
              className="sv-step-btn"
              aria-label="Next curve point"
              onClick={() => stepPoint(1)}
            >
              Next &#8250;
            </button>
            <span className="sv-step-count">
              {safePointIdx + 1}/{layout.points.length}
            </span>
          </div>
        )}
      </div>

      <dl className="sv-metrics">
        <div className={`sv-metric ${statusTone(preset.status)}`}>
          <dt>Operating Point</dt>
          <dd>{preset.focusLabel}</dd>
        </div>
        {inspectedPt && (
          <div className={`sv-metric ${inspectedPt.inDangerZone ? 'is-critical' : 'is-sky'}`}>
            <dt>Probed Point #{inspectedPt.index + 1}</dt>
            <dd>
              <span>x={formatAxisNumber(inspectedPt.x)}</span>
              <span className="sv-unit">y={formatAxisNumber(inspectedPt.y)}</span>
            </dd>
          </div>
        )}
        <div className="sv-metric">
          <dt>{preset.dangerStartX !== undefined ? 'Threshold' : 'Y Span'}</dt>
          <dd>
            {preset.dangerStartX !== undefined
              ? `x >= ${formatAxisNumber(preset.dangerStartX)}`
              : `${formatAxisNumber(preset.yMin)}..${formatAxisNumber(preset.yMax)}`}
          </dd>
        </div>
      </dl>

      {inspectedPt && (
        <div
          className={`sv-inspector ${inspectedPt.inDangerZone ? 'sv-accent-red' : 'sv-accent-blue'}`}
          aria-live="polite"
        >
          <div className="sv-inspector-head">
            <div className="sv-inspector-title-row">
              <span className="sv-key-dot" aria-hidden="true" />
              <strong className="sv-inspector-title">
                {isAtOperatingPoint
                  ? `Preset Operating Point: ${preset.focusLabel}`
                  : `Probe at x = ${formatAxisNumber(inspectedPt.x)} -> y = ${formatAxisNumber(inspectedPt.y)}`}
              </strong>
              {preset.dangerStartX !== undefined && (
                <span className="sv-inspector-tag">
                  {inspectedPt.inDangerZone ? 'Inside Danger Zone' : 'Safe Region'}
                </span>
              )}
            </div>
          </div>
          <p className="sv-inspector-body">
            {inspectedPt.label ? (
              <InlineText text={inspectedPt.label} />
            ) : isAtOperatingPoint ? (
              `This preset operates at x = ${formatAxisNumber(preset.focusX)} with ${preset.yLabel} = ${formatAxisNumber(preset.focusY)}${
                preset.dangerStartX !== undefined
                  ? layout.focusInDangerZone
                    ? `, past the ${preset.dangerLabel ?? `threshold (${formatAxisNumber(preset.dangerStartX)})`}.`
                    : `, safely below the ${preset.dangerLabel ?? `threshold (${formatAxisNumber(preset.dangerStartX)})`}.`
                  : '.'
              }`
            ) : (
              `Compared to the preset operating point (${preset.focusLabel}), ${preset.yLabel} changes by ${
                deltaY > 0 ? `+${formatAxisNumber(deltaY)}` : formatAxisNumber(deltaY)
              }${
                preset.dangerStartX !== undefined
                  ? inspectedPt.inDangerZone
                    ? ` inside ${preset.dangerLabel ?? 'the danger zone'}.`
                    : ' inside the safe region.'
                  : '.'
              }`
            )}
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Access & State Matrix Grid                                              */
/* -------------------------------------------------------------------------- */

type CellStateFilter = 'all' | ComputedMatrixCell['state'];

function MatrixGridView({
  spec,
  presetIdx,
}: {
  spec: MatrixGridVisualSpec;
  presetIdx: number;
}) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = useMemo(() => computeMatrixGridLayout(preset, 620), [preset]);
  const [selectedKey, setSelectedKey] = useState<string | null>(layout.defaultSelectedKey);
  const [stateFilter, setStateFilter] = useState<CellStateFilter>('all');
  const cellButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    setSelectedKey(layout.defaultSelectedKey);
    setStateFilter('all');
  }, [preset.id, layout.defaultSelectedKey]);

  const matches = stateFilter === 'all' ? layout.cells : layout.cells.filter(c => c.state === stateFilter);
  const selectedIndex = Math.max(0, matches.findIndex(c => `${c.row}-${c.col}` === selectedKey));
  const selectedCell = matches[selectedIndex];

  const stepCell = (delta: number) => {
    const next = matches[(selectedIndex + delta + matches.length) % matches.length];
    if (next) setSelectedKey(`${next.row}-${next.col}`);
  };

  const handleCellGridKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    row: number,
    col: number,
  ) => {
    const horizontal = event.key === 'ArrowRight' || event.key === 'ArrowLeft';
    if (!horizontal && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const axis = matches.filter(cell => horizontal ? cell.row === row : cell.col === col);
    const index = axis.findIndex(cell => cell.row === row && cell.col === col);
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = axis[(index + delta + axis.length) % axis.length];
    if (!next) return;
    const target = `${next.row}-${next.col}`;
    setSelectedKey(target);
    cellButtonRefs.current[target]?.focus();
  };

  const colCount = preset.colLabels.length;

  return (
    <div className="sv-scene">
      <div className="sv-matrix-filters" role="group" aria-label="Filter matrix cells by state">
        <button
          type="button"
          className={`sv-filter-chip ${stateFilter === 'all' ? 'is-active' : ''}`}
          aria-pressed={stateFilter === 'all'}
          onClick={() => setStateFilter('all')}
        >
          All <span>{layout.totalCells}</span>
        </button>
        {layout.activeCount > 0 && (
          <button
            type="button"
            className={`sv-filter-chip is-state-active ${stateFilter === 'active' ? 'is-active' : ''}`}
            aria-pressed={stateFilter === 'active'}
            onClick={() => setStateFilter((f) => (f === 'active' ? 'all' : 'active'))}
          >
            <span className="sv-swatch is-sky" aria-hidden="true" />
            Active <span>{layout.activeCount}</span>
          </button>
        )}
        {layout.prunedCount > 0 && (
          <button
            type="button"
            className={`sv-filter-chip is-state-pruned ${stateFilter === 'pruned' ? 'is-active' : ''}`}
            aria-pressed={stateFilter === 'pruned'}
            onClick={() => setStateFilter((f) => (f === 'pruned' ? 'all' : 'pruned'))}
          >
            <span className="sv-swatch is-pruned" aria-hidden="true" />
            Pruned / Skipped <span>{layout.prunedCount}</span>
          </button>
        )}
        {layout.skewCount > 0 && (
          <button
            type="button"
            className={`sv-filter-chip is-state-skew ${stateFilter === 'skew' ? 'is-active' : ''}`}
            aria-pressed={stateFilter === 'skew'}
            onClick={() => setStateFilter((f) => (f === 'skew' ? 'all' : 'skew'))}
          >
            <span className="sv-swatch is-hard" aria-hidden="true" />
            Hot / Skew <span>{layout.skewCount}</span>
          </button>
        )}
        {layout.idleCount > 0 && (
          <button
            type="button"
            className={`sv-filter-chip is-state-idle ${stateFilter === 'idle' ? 'is-active' : ''}`}
            aria-pressed={stateFilter === 'idle'}
            onClick={() => setStateFilter((f) => (f === 'idle' ? 'all' : 'idle'))}
          >
            <span className="sv-swatch is-cap" aria-hidden="true" />
            Idle <span>{layout.idleCount}</span>
          </button>
        )}
      </div>

      {/* Desktop semantic grid table (>= 600px container) */}
      <div className="sv-matrix-desktop">
        <div className="sv-matrix-scroll">
          <table
            className={`sv-matrix-table ${colCount >= 7 ? 'is-dense' : ''}`}
            role="grid"
            aria-label={`${spec.title}: ${preset.label}`}
          >
            <thead>
              <tr>
                <th scope="col" className="sv-matrix-corner">
                  Row / Col
                </th>
                {preset.colLabels.map((col) => (
                  <th key={col} scope="col" className="sv-matrix-col-head">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {layout.rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="sv-matrix-row-head">
                    {row.label}
                  </th>
                  {preset.colLabels.map((col, cIdx) => {
                    const cell = row.cells.find((c) => c.col === cIdx);
                    if (!cell) {
                      return <td key={`${row.index}-${cIdx}`} className="sv-matrix-td is-empty" />;
                    }
                    const key = `${cell.row}-${cell.col}`;
                    const isSelected = selectedCell && `${selectedCell.row}-${selectedCell.col}` === key;
                    const isDimmed = stateFilter !== 'all' && cell.state !== stateFilter;
                    return (
                      <td key={key} className="sv-matrix-td">
                        <button
                          ref={(el) => {
                            cellButtonRefs.current[key] = el;
                          }}
                          type="button"
                          className={`sv-matrix-cell sv-accent-${cell.accent} is-state-${cell.state} ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                          disabled={isDimmed}
                          tabIndex={isSelected ? 0 : -1}
                          aria-pressed={Boolean(isSelected)}
                          aria-label={`${row.label} / ${col}: ${cell.valueLabel ?? cell.label ?? cell.state} (${CELL_STATE_LABELS[cell.state]})`}
                          onClick={() => setSelectedKey(key)}
                          onKeyDown={(e) => handleCellGridKeyDown(e, cell.row, cell.col)}
                        >
                          <span className="sv-matrix-cell-val">
                            {cell.valueLabel ?? cell.label ?? cell.state}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile card-per-row matrix (< 600px container, crisp at 320px) */}
      <div className="sv-matrix-mobile" aria-label={`${spec.title} rows (compact card view)`}>
        {layout.rows.map((row) => (
          <div key={row.label} className="sv-matrix-row-card">
            <div className="sv-matrix-row-card-head">
              <strong>{row.label}</strong>
              <span className="sv-matrix-row-badges">
                {row.skewCount > 0 && <span className="sv-mini-pill is-skew">{row.skewCount} hot</span>}
                {row.activeCount > 0 && <span className="sv-mini-pill is-active">{row.activeCount} active</span>}
                {row.prunedCount > 0 && <span className="sv-mini-pill is-pruned">{row.prunedCount} skip</span>}
              </span>
            </div>
            <div className="sv-matrix-card-cells">
              {row.cells.map((cell) => {
                const key = `${cell.row}-${cell.col}`;
                const colLabel = preset.colLabels[cell.col] ?? `Col ${cell.col + 1}`;
                const isSelected = selectedCell && `${selectedCell.row}-${selectedCell.col}` === key;
                const isDimmed = stateFilter !== 'all' && cell.state !== stateFilter;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`sv-matrix-card-cell sv-accent-${cell.accent} is-state-${cell.state} ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                    disabled={isDimmed}
                    aria-pressed={Boolean(isSelected)}
                    onClick={() => setSelectedKey(key)}
                  >
                    <span className="sv-matrix-card-col">{colLabel}</span>
                    <span className="sv-matrix-card-val">
                      {cell.valueLabel ?? cell.label ?? cell.state}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {selectedCell && (
        <div className={`sv-inspector sv-accent-${selectedCell.accent}`} aria-live="polite">
          <div className="sv-inspector-head">
            <div className="sv-inspector-title-row">
              <span className="sv-key-dot" aria-hidden="true" />
              <strong className="sv-inspector-title">
                {preset.rowLabels[selectedCell.row]} / {preset.colLabels[selectedCell.col]}
              </strong>
              <span className="sv-inspector-tag">
                {CELL_STATE_LABELS[selectedCell.state]}
                {selectedCell.valueLabel ? ` · ${selectedCell.valueLabel}` : ''}
              </span>
            </div>
            {matches.length > 1 && (
              <div className="sv-stepper" role="group" aria-label="Cycle matrix cells">
                <button
                  type="button"
                  className="sv-step-btn"
                  aria-label="Previous cell"
                  onClick={() => stepCell(-1)}
                >
                  &#8249; Prev
                </button>
                <span className="sv-step-count">
                  {selectedIndex + 1}/{matches.length}
                </span>
                <button
                  type="button"
                  className="sv-step-btn"
                  aria-label="Next cell"
                  onClick={() => stepCell(1)}
                >
                  Next &#8250;
                </button>
              </div>
            )}
          </div>
          <p className="sv-inspector-body">
            {selectedCell.detail ? (
              <InlineText text={selectedCell.detail} />
            ) : (
              `${preset.rowLabels[selectedCell.row]} at ${preset.colLabels[selectedCell.col]} is marked ${CELL_STATE_LABELS[selectedCell.state].toLowerCase()}.`
            )}
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Root Renderer                                                              */
/* -------------------------------------------------------------------------- */

export function StructuralDiagramRenderer({
  spec,
  compact = false,
}: {
  spec: StructuralDiagramVisualSpec;
  compact?: boolean;
}) {
  const uid = useId();
  const [presetIdx, setPresetIdx] = useState(0);

  useEffect(() => {
    setPresetIdx(0);
  }, [spec.id]);

  const safeIdx = Math.min(presetIdx, Math.max(0, spec.presets.length - 1));
  const activePreset = spec.presets[safeIdx];
  const presetIds = useMemo(() => spec.presets.map((p) => p.id), [spec.presets]);

  const { getTabProps } = useTablistKeyboardNav(
    presetIds,
    activePreset?.id ?? '',
    (nextId) => {
      const idx = spec.presets.findIndex((p) => p.id === nextId);
      if (idx >= 0) setPresetIdx(idx);
    },
  );

  if (!activePreset) {
    return null;
  }

  const headingId = `${uid}-heading`;
  const panelId = `${uid}-panel`;
  const activeTabId = `${uid}-tab-${activePreset.id}`;

  const renderVariant = () => {
    if (spec.variant === 'memory-budget') {
      return <MemoryBudgetView spec={spec} presetIdx={safeIdx} />;
    }
    if (spec.variant === 'ring-quorum') {
      return <RingQuorumView spec={spec} presetIdx={safeIdx} />;
    }
    if (spec.variant === 'timeline-lanes') {
      return <TimelineLanesView spec={spec} presetIdx={safeIdx} />;
    }
    if (spec.variant === 'response-curve') {
      return <ResponseCurveView spec={spec} presetIdx={safeIdx} />;
    }
    return <MatrixGridView spec={spec} presetIdx={safeIdx} />;
  };

  return (
    <section
      className={`visual-card structural-card sv-card sv-variant-${spec.variant}${compact ? ' compact sv-compact' : ''}`}
      aria-labelledby={headingId}
    >
      <header className="sv-head">
        <div className="sv-head-copy">
          <span className="sv-eyebrow">{VARIANT_EYEBROW[spec.variant]}</span>
          <h2 id={headingId} className="sv-title">
            {spec.title}
          </h2>
          <p className="sv-subtitle">
            <InlineText text={spec.subtitle} />
          </p>
        </div>
        <span className={`sv-status ${statusTone(activePreset.status)}`}>
          <span className="sv-status-dot" aria-hidden="true" />
          <span>{activePreset.statusLabel}</span>
        </span>
      </header>

      {spec.presets.length > 1 && (
        <div
          className="sv-presets"
          role="tablist"
          aria-label={`${spec.title} scenario presets`}
        >
          {spec.presets.map((preset, idx) => {
            const isSelected = idx === safeIdx;
            const tabProps = getTabProps(preset.id);
            return (
              <button
                key={preset.id}
                id={`${uid}-tab-${preset.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={panelId}
                className={`sv-preset-btn ${isSelected ? 'is-active' : ''}`}
                onClick={() => setPresetIdx(idx)}
                {...tabProps}
              >
                <span className={`sv-dot ${statusTone(preset.status)}`} aria-hidden="true" />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {spec.presets.length > 1 ? (
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={activeTabId}
          className="sv-stage-wrap"
        >
          {renderVariant()}
        </div>
      ) : (
        <div className="sv-stage-wrap">{renderVariant()}</div>
      )}

      <div className={`sv-caption ${statusTone(activePreset.status)}`} role="status" aria-live="polite">
        <InlineText text={activePreset.caption} />
      </div>
    </section>
  );
}
