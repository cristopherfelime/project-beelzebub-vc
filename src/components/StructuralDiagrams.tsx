import { useEffect, useState } from 'react';
import type {
  MatrixGridVisualSpec,
  MemoryBudgetVisualSpec,
  ResponseCurveVisualSpec,
  RingQuorumVisualSpec,
  StructuralAccent,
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
} from '../engines/structuralVisualEngine';
import { InlineText } from './InlineText';

const ACCENT_HEX: Record<StructuralAccent, { fill: string; stroke: string; text: string }> = {
  blue: { fill: 'rgba(56, 189, 248, 0.24)', stroke: '#38bdf8', text: '#bae6fd' },
  orange: { fill: 'rgba(249, 115, 22, 0.24)', stroke: '#f97316', text: '#fed7aa' },
  green: { fill: 'rgba(34, 197, 94, 0.22)', stroke: '#22c55e', text: '#bbf7d0' },
  purple: { fill: 'rgba(168, 85, 247, 0.24)', stroke: '#a855f7', text: '#e9d5ff' },
  red: { fill: 'rgba(239, 68, 68, 0.24)', stroke: '#ef4444', text: '#fecaca' },
  yellow: { fill: 'rgba(234, 179, 8, 0.22)', stroke: '#eab308', text: '#fef08a' },
};

function statusBadgeClass(status: StructuralStatus): string {
  if (status === 'critical') return 'badge-err';
  if (status === 'watch') return 'badge-warn';
  return 'badge-ok';
}

function MemoryBudgetSvg({ spec, presetIdx }: { spec: MemoryBudgetVisualSpec; presetIdx: number }) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = computeMemoryBudgetLayout(preset);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSegId(null);
  }, [preset.id]);

  const barLeft = 24;
  const barWidth = 552;
  const barY = 56;
  const barH = 44;
  const selectedSeg = layout.segments.find((s) => s.id === selectedSegId);

  return (
    <div className="structural-scene-wrap">
      <div className="structural-svg-wrap">
        <svg viewBox="0 0 600 146" role="img" aria-label={`${spec.title}: ${preset.label}`}>
          <rect x="0" y="0" width="600" height="146" rx="8" fill="#080b10" />
          {/* Total capacity frame */}
          <rect
            x={barLeft}
            y={barY}
            width={((layout.totalCapacity / layout.scaleMax) * barWidth).toFixed(1)}
            height={barH}
            rx="6"
            fill="#121722"
            stroke="#394863"
            strokeWidth="1.5"
          />
          {layout.segments.map((seg) => {
            const palette = ACCENT_HEX[seg.accent];
            const x = barLeft + (seg.startPct / 100) * barWidth;
            const w = Math.max(4, (seg.widthPct / 100) * barWidth);
            const active = selectedSegId === seg.id;
            return (
              <g
                key={seg.id}
                role="button"
                tabIndex={0}
                aria-label={`${seg.label}: ${seg.value} ${preset.unit}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedSegId((prev) => (prev === seg.id ? null : seg.id))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedSegId((prev) => (prev === seg.id ? null : seg.id));
                  }
                }}
              >
                <rect
                  x={x.toFixed(1)}
                  y={barY + 3}
                  width={Math.max(2, w - 2).toFixed(1)}
                  height={barH - 6}
                  rx="4"
                  fill={palette.fill}
                  stroke={active ? '#eef2f8' : palette.stroke}
                  strokeWidth={active ? 2 : 1.3}
                />
                {w >= 48 && (
                  <text
                    x={(x + w / 2).toFixed(1)}
                    y={barY + 28}
                    textAnchor="middle"
                    fill={palette.text}
                    fontSize="10.5"
                    fontWeight="700"
                  >
                    {seg.value} {preset.unit}
                  </text>
                )}
              </g>
            );
          })}

          {/* Soft threshold marker */}
          {layout.softMarkerPct !== null && (
            <g>
              <line
                x1={(barLeft + (layout.softMarkerPct / 100) * barWidth).toFixed(1)}
                y1={barY - 18}
                x2={(barLeft + (layout.softMarkerPct / 100) * barWidth).toFixed(1)}
                y2={barY + barH + 8}
                stroke="#eab308"
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />
              <text
                x={(barLeft + (layout.softMarkerPct / 100) * barWidth).toFixed(1)}
                y={barY - 24}
                textAnchor="middle"
                fill="#fef08a"
                fontSize="10"
                fontWeight="700"
              >
                {preset.softLabel ?? `Soft ${preset.softThreshold}${preset.unit}`}
              </text>
            </g>
          )}

          {/* Hard threshold marker */}
          {layout.hardMarkerPct !== null && (
            <g>
              <line
                x1={(barLeft + (layout.hardMarkerPct / 100) * barWidth).toFixed(1)}
                y1={barY - 18}
                x2={(barLeft + (layout.hardMarkerPct / 100) * barWidth).toFixed(1)}
                y2={barY + barH + 14}
                stroke="#ef4444"
                strokeWidth="2"
              />
              <text
                x={(barLeft + (layout.hardMarkerPct / 100) * barWidth).toFixed(1)}
                y={barY - 24}
                textAnchor="middle"
                fill="#fecaca"
                fontSize="10"
                fontWeight="700"
              >
                {preset.hardLabel ?? `Hard ${preset.hardThreshold}${preset.unit}`}
              </text>
            </g>
          )}

          {/* Summary baseline */}
          <text x={barLeft} y="128" fill="#cbd5e1" fontSize="11" fontWeight="600">
            Total Allocated: {layout.usedTotal} / {layout.totalCapacity} {preset.unit} (
            {layout.usedPct}%)
          </text>
          <text
            x={barLeft + barWidth}
            y="128"
            textAnchor="end"
            fill={layout.isOverflow ? '#fecaca' : '#bbf7d0'}
            fontSize="11"
            fontWeight="700"
          >
            {layout.isOverflow
              ? `OVERFLOW +${layout.overflowAmount} ${preset.unit}`
              : preset.statusLabel}
          </text>
        </svg>
      </div>
      <div className="structural-legend-row">
        {layout.segments.map((seg) => {
          const palette = ACCENT_HEX[seg.accent];
          return (
            <button
              key={seg.id}
              type="button"
              className={`badge ${selectedSegId === seg.id ? 'badge-accent' : ''}`}
              style={{ borderColor: palette.stroke }}
              onClick={() => setSelectedSegId((prev) => (prev === seg.id ? null : seg.id))}
            >
              {seg.label}: {seg.value} {preset.unit}
            </button>
          );
        })}
      </div>
      {selectedSeg?.detail && (
        <div className="callout" style={{ fontSize: 12.5 }}>
          <strong>{selectedSeg.label}:</strong> {selectedSeg.detail}
        </div>
      )}
    </div>
  );
}

function RingQuorumSvg({ spec, presetIdx }: { spec: RingQuorumVisualSpec; presetIdx: number }) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = computeRingQuorumLayout(preset, 175, 134, 82);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedNodeId(null);
  }, [preset.id]);

  const selectedNode = layout.nodes.find((n) => n.id === selectedNodeId);

  return (
    <div className="structural-scene-wrap">
      <div className="structural-svg-wrap">
        <svg viewBox="0 0 600 268" role="img" aria-label={`${spec.title}: ${preset.label}`}>
          <rect x="0" y="0" width="600" height="268" rx="8" fill="#080b10" />
          <circle
            cx={layout.cx}
            cy={layout.cy}
            r={layout.radius}
            fill="none"
            stroke="#283246"
            strokeWidth="3"
          />
          {layout.highlightedArcPath && (
            <path
              d={layout.highlightedArcPath}
              fill="none"
              stroke="#f97316"
              strokeWidth="6"
              strokeLinecap="round"
            />
          )}
          {layout.nodes.map((node) => {
            const palette = ACCENT_HEX[node.accent];
            const isSelected = selectedNodeId === node.id;
            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.label} (${node.role})`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedNodeId((prev) => (prev === node.id ? null : node.id))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
                  }
                }}
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.role === 'added' || node.role === 'quorum' ? 14 : 11}
                  fill="#121722"
                  stroke={isSelected ? '#eef2f8' : palette.stroke}
                  strokeWidth={isSelected ? 2.6 : 2}
                />
                {node.role === 'down' && (
                  <text
                    x={node.x}
                    y={node.y + 4}
                    textAnchor="middle"
                    fill="#fecaca"
                    fontSize="11"
                    fontWeight="800"
                  >
                    X
                  </text>
                )}
                <text
                  x={node.labelX}
                  y={node.labelY + 4}
                  textAnchor="middle"
                  fill={palette.text}
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {node.label}
                </text>
              </g>
            );
          })}

          {/* Right-hand quorum / migration summary card */}
          <rect
            x="332"
            y="26"
            width="244"
            height="214"
            rx="8"
            fill="#121722"
            stroke="#283246"
            strokeWidth="1.2"
          />
          <text x="350" y="52" fill="#eef2f8" fontSize="13" fontWeight="700">
            {preset.mode === 'quorum' ? 'Quorum Overlap Check' : 'Hash Ring Rebalance'}
          </text>
          {preset.ringSummary && (
            <text x="350" y="76" fill="#b6c2d6" fontSize="11.5">
              {preset.ringSummary}
            </text>
          )}
          {preset.movedFractionLabel && (
            <text x="350" y="108" fill="#fed7aa" fontSize="12" fontWeight="700">
              Key Movement: {preset.movedFractionLabel}
            </text>
          )}
          {layout.quorumStrong !== null && (
            <>
              <text x="350" y="108" fill="#bae6fd" fontSize="12" fontWeight="700">
                N = {preset.replicationFactorN} | W = {preset.writeQuorumW} | R = {preset.readQuorumR}
              </text>
              <text
                x="350"
                y="134"
                fill={layout.quorumStrong ? '#bbf7d0' : '#fecaca'}
                fontSize="12"
                fontWeight="700"
              >
                W + R = {(preset.writeQuorumW ?? 0) + (preset.readQuorumR ?? 0)}{' '}
                {layout.quorumStrong ? '>' : '<='} {preset.replicationFactorN} (
                {layout.quorumStrong ? 'Strong Read Overlap' : 'Stale Read Risk'})
              </text>
            </>
          )}
          <text x="350" y="180" fill="#cbd5e1" fontSize="11">
            {selectedNode ? `Selected: ${selectedNode.label}` : 'Click any ring node to inspect'}
          </text>
          {selectedNode?.detail && (
            <foreignObject x="350" y="188" width="212" height="44">
              <div style={{ fontSize: 11, color: '#b6c2d6', lineHeight: 1.35 }}>
                {selectedNode.detail}
              </div>
            </foreignObject>
          )}
        </svg>
      </div>
    </div>
  );
}

function TimelineLanesSvg({ spec, presetIdx }: { spec: TimelineLanesVisualSpec; presetIdx: number }) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = computeTimelineLanesLayout(preset, 620);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEventId(null);
  }, [preset.id]);

  const selectedEvent = layout.events.find((e) => e.id === selectedEventId);

  return (
    <div className="structural-scene-wrap">
      <div className="structural-svg-wrap">
        <svg
          viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
          role="img"
          aria-label={`${spec.title}: ${preset.label}`}
        >
          <rect x="0" y="0" width={layout.svgWidth} height={layout.svgHeight} rx="8" fill="#080b10" />
          <text x={layout.plotLeft} y="20" fill="#7b89a2" fontSize="10.5" fontWeight="600">
            {preset.xAxisLabel}
          </text>
          {layout.lanes.map((lane, idx) => (
            <g key={lane.id}>
              <rect
                x="12"
                y={lane.y}
                width={layout.svgWidth - 24}
                height={layout.laneHeight - 4}
                rx="6"
                fill={idx % 2 === 0 ? '#121722' : '#0f141e'}
                stroke="#283246"
                strokeWidth="0.9"
              />
              <text
                x="22"
                y={lane.centerY + 3}
                fill="#eef2f8"
                fontSize="11"
                fontWeight="700"
              >
                {lane.label}
              </text>
            </g>
          ))}

          {layout.events.map((ev) => {
            const palette = ACCENT_HEX[ev.accent];
            const active = selectedEventId === ev.id;
            return (
              <g
                key={ev.id}
                role="button"
                tabIndex={0}
                aria-label={`${ev.label}${ev.detail ? `: ${ev.detail}` : ''}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedEventId((prev) => (prev === ev.id ? null : ev.id))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedEventId((prev) => (prev === ev.id ? null : ev.id));
                  }
                }}
              >
                <rect
                  x={ev.x}
                  y={ev.y}
                  width={ev.width}
                  height={ev.height}
                  rx="5"
                  fill={palette.fill}
                  stroke={active ? '#eef2f8' : palette.stroke}
                  strokeWidth={active ? 2 : 1.4}
                />
                <text
                  x={ev.x + ev.width / 2}
                  y={ev.y + ev.height / 2 + 3.5}
                  textAnchor="middle"
                  fill={palette.text}
                  fontSize="10"
                  fontWeight="700"
                >
                  {ev.label}
                </text>
              </g>
            );
          })}

          {layout.markers.map((marker) => {
            const palette = ACCENT_HEX[marker.accent];
            return (
              <g key={marker.id}>
                <line
                  x1={marker.x}
                  y1={layout.plotTop - 4}
                  x2={marker.x}
                  y2={layout.svgHeight - 16}
                  stroke={palette.stroke}
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />
                <text
                  x={marker.x}
                  y={layout.svgHeight - 4}
                  textAnchor="middle"
                  fill={palette.text}
                  fontSize="10"
                  fontWeight="700"
                >
                  {marker.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {selectedEvent?.detail && (
        <div className="callout" style={{ fontSize: 12.5 }}>
          <strong>{selectedEvent.label}:</strong> {selectedEvent.detail}
        </div>
      )}
    </div>
  );
}

function ResponseCurveSvg({ spec, presetIdx }: { spec: ResponseCurveVisualSpec; presetIdx: number }) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = computeResponseCurveLayout(preset, 600, 224);

  return (
    <div className="structural-svg-wrap">
      <svg viewBox="0 0 600 224" role="img" aria-label={`${spec.title}: ${preset.label}`}>
        <rect x="0" y="0" width="600" height="224" rx="8" fill="#080b10" />
        {layout.dangerRectX !== null && layout.dangerRectWidth !== null && (
          <g>
            <rect
              x={layout.dangerRectX}
              y={layout.plotTop}
              width={layout.dangerRectWidth}
              height={layout.plotBottom - layout.plotTop}
              fill="rgba(239, 68, 68, 0.14)"
            />
            <line
              x1={layout.dangerRectX}
              y1={layout.plotTop}
              x2={layout.dangerRectX}
              y2={layout.plotBottom}
              stroke="#ef4444"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            {preset.dangerLabel && (
              <text
                x={layout.dangerRectX + 6}
                y={layout.plotTop + 14}
                fill="#fecaca"
                fontSize="10"
                fontWeight="700"
              >
                {preset.dangerLabel}
              </text>
            )}
          </g>
        )}

        <line
          x1={layout.plotLeft}
          y1={layout.plotBottom}
          x2={layout.plotRight}
          y2={layout.plotBottom}
          stroke="#394863"
          strokeWidth="1.5"
        />
        <line
          x1={layout.plotLeft}
          y1={layout.plotTop}
          x2={layout.plotLeft}
          y2={layout.plotBottom}
          stroke="#394863"
          strokeWidth="1.5"
        />

        <polyline
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={layout.polylinePoints}
        />

        <circle
          cx={layout.focusCx}
          cy={layout.focusCy}
          r="6.5"
          fill={preset.status === 'critical' ? '#ef4444' : preset.status === 'watch' ? '#eab308' : '#22c55e'}
          stroke="#eef2f8"
          strokeWidth="2"
        />
        <text
          x={Math.min(layout.plotRight - 70, Math.max(layout.plotLeft + 8, layout.focusCx + 10))}
          y={Math.max(layout.plotTop + 14, layout.focusCy - 10)}
          fill="#eef2f8"
          fontSize="11"
          fontWeight="700"
        >
          {preset.focusLabel}
        </text>

        <text
          x={(layout.plotLeft + layout.plotRight) / 2}
          y="212"
          textAnchor="middle"
          fill="#b6c2d6"
          fontSize="11"
          fontWeight="600"
        >
          {preset.xLabel} ({preset.xMin}..{preset.xMax})
        </text>
        <text x="12" y={layout.plotTop + 12} fill="#b6c2d6" fontSize="10.5" fontWeight="600">
          {preset.yLabel}
        </text>
      </svg>
    </div>
  );
}

function MatrixGridSvg({ spec, presetIdx }: { spec: MatrixGridVisualSpec; presetIdx: number }) {
  const preset = spec.presets[presetIdx] ?? spec.presets[0];
  const layout = computeMatrixGridLayout(preset, 620);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedKey(null);
  }, [preset.id]);

  const selectedCell = layout.cells.find((c) => `${c.row}-${c.col}` === selectedKey);

  return (
    <div className="structural-scene-wrap">
      <div className="structural-svg-wrap">
        <svg
          viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
          role="img"
          aria-label={`${spec.title}: ${preset.label}`}
        >
          <rect x="0" y="0" width={layout.svgWidth} height={layout.svgHeight} rx="8" fill="#080b10" />
          {preset.colLabels.map((col, cIdx) => (
            <text
              key={col}
              x={(layout.gridLeft + cIdx * (layout.cellWidth + 6) + layout.cellWidth / 2).toFixed(1)}
              y="22"
              textAnchor="middle"
              fill="#b6c2d6"
              fontSize="10.5"
              fontWeight="700"
            >
              {col}
            </text>
          ))}
          {preset.rowLabels.map((row, rIdx) => (
            <text
              key={row}
              x="14"
              y={layout.gridTop + rIdx * (layout.cellHeight + 6) + layout.cellHeight / 2 + 4}
              fill="#eef2f8"
              fontSize="10.5"
              fontWeight="700"
            >
              {row}
            </text>
          ))}

          {layout.cells.map((cell) => {
            const palette = ACCENT_HEX[cell.accent];
            const key = `${cell.row}-${cell.col}`;
            const isSelected = selectedKey === key;
            const dashed = cell.state === 'pruned';
            return (
              <g
                key={key}
                role="button"
                tabIndex={0}
                aria-label={`${preset.rowLabels[cell.row] ?? ''} / ${preset.colLabels[cell.col] ?? ''}: ${cell.valueLabel ?? cell.state}`}
                style={{ cursor: 'pointer' }}
                opacity={dashed ? 0.52 : 1}
                onClick={() => setSelectedKey((prev) => (prev === key ? null : key))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedKey((prev) => (prev === key ? null : key));
                  }
                }}
              >
                <rect
                  x={cell.x}
                  y={cell.y}
                  width={cell.width}
                  height={cell.height}
                  rx="5"
                  fill={dashed ? '#121722' : palette.fill}
                  stroke={isSelected ? '#eef2f8' : palette.stroke}
                  strokeWidth={isSelected ? 2 : 1.3}
                  strokeDasharray={dashed ? '4 3' : undefined}
                />
                {(cell.valueLabel || cell.label) && (
                  <text
                    x={cell.x + cell.width / 2}
                    y={cell.y + cell.height / 2 + 3.5}
                    textAnchor="middle"
                    fill={dashed ? '#94a3b8' : palette.text}
                    fontSize="10"
                    fontWeight="700"
                  >
                    {cell.valueLabel ?? cell.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="row-wrap" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
        <span className="badge badge-accent">Active: {layout.activeCount}</span>
        <span className="badge badge-ok">Pruned/Skipped: {layout.prunedCount}</span>
        {layout.skewCount > 0 && <span className="badge badge-err">Hot/Skewed: {layout.skewCount}</span>}
      </div>
      {selectedCell?.detail && (
        <div className="callout" style={{ fontSize: 12.5 }}>
          <strong>
            {preset.rowLabels[selectedCell.row]} / {preset.colLabels[selectedCell.col]}:
          </strong>{' '}
          {selectedCell.detail}
        </div>
      )}
    </div>
  );
}

export function StructuralDiagramRenderer({
  spec,
  compact = false,
}: {
  spec: StructuralDiagramVisualSpec;
  compact?: boolean;
}) {
  const [presetIdx, setPresetIdx] = useState(0);
  const safeIdx = Math.min(presetIdx, Math.max(0, spec.presets.length - 1));
  const activePreset = spec.presets[safeIdx];

  if (!activePreset) {
    return null;
  }

  return (
    <div className={`visual-card structural-card ${compact ? 'compact' : ''}`}>
      <div className="visual-card-head">
        <div>
          <h2 className="panel-title">{spec.title}</h2>
          <p className="panel-subtitle">
            <InlineText text={spec.subtitle} />
          </p>
        </div>
        <span className={`badge ${statusBadgeClass(activePreset.status)}`}>
          {activePreset.status.toUpperCase()} · {activePreset.statusLabel}
        </span>
      </div>

      {spec.presets.length > 1 && (
        <div className="row-wrap" role="group" aria-label={`${spec.title} Scenario Presets`}>
          {spec.presets.map((preset, idx) => (
            <button
              key={preset.id}
              type="button"
              className={`pill ${idx === safeIdx ? 'active' : ''}`}
              aria-pressed={idx === safeIdx}
              onClick={() => setPresetIdx(idx)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      {spec.variant === 'memory-budget' && <MemoryBudgetSvg spec={spec} presetIdx={safeIdx} />}
      {spec.variant === 'ring-quorum' && <RingQuorumSvg spec={spec} presetIdx={safeIdx} />}
      {spec.variant === 'timeline-lanes' && <TimelineLanesSvg spec={spec} presetIdx={safeIdx} />}
      {spec.variant === 'response-curve' && <ResponseCurveSvg spec={spec} presetIdx={safeIdx} />}
      {spec.variant === 'matrix-grid' && <MatrixGridSvg spec={spec} presetIdx={safeIdx} />}

      <div className="flow-caption" role="status" aria-live="polite">
        <InlineText text={activePreset.caption} />
      </div>
    </div>
  );
}
