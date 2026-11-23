import { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangleIcon, ArrowRightIcon, CheckIcon } from './UiIcons';
import type { FlowEdge, FlowNode, FlowStep, FormulaId, VisualSpec } from '../curriculum/types';
import { calcShardingReplicationSizing } from '../engines/formulaEngine';
import { GitCloudLab } from '../labs/GitCloudLab';
import type { TrackId } from '../types/sandbox';
import {
  ARCH_NODE_META,
  ArchNodeGlyph,
  ArchNodeSilhouette,
  inferArchNodeKind,
  type ArchNodeKind,
} from './ArchNodeGraphics';

export type AnimatedFlowVisualSpec = Extract<VisualSpec, { kind: 'animated-flow' }>;
export type FormulaVisualSpec = Extract<VisualSpec, { kind: 'formula-explorer' }>;
export type EmbeddedSimVisualSpec = Extract<VisualSpec, { kind: 'embedded-sim' }>;

interface NodeBox {
  node: FlowNode;
  shapeKind: ArchNodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  col: number;
  laneIndex: number;
}

const NODE_W = 228;
const NODE_H = 122;
const COL_GAP = 156;
const ROW_GAP = 96;
const PAD_X = 118;
const PAD_Y = 54;

const LEGEND_KINDS: Array<{ kind: ArchNodeKind; label: string }> = [
  { kind: 'client', label: 'Client / App' },
  { kind: 'database', label: 'Database / Store' },
  { kind: 'cache', label: 'Cache / Memory' },
  { kind: 'cloud-storage', label: 'Object Bucket' },
  { kind: 'cdn-region', label: 'Regional / Edge' },
  { kind: 'stream', label: 'Stream / Broker' },
  { kind: 'container', label: 'K8s / Compute' },
  { kind: 'shield', label: 'Shield / Guardrail' },
  { kind: 'git-pipeline', label: 'Git / CI-CD' },
  { kind: 'ai-chip', label: 'AI Engine' },
];

const ACCENT_STYLES: Record<
  NonNullable<FlowNode['accent']>,
  { stroke: string; fill: string; chipBg: string; chipText: string }
> = {
  orange: {
    stroke: '#f97316',
    fill: '#1b1411',
    chipBg: '#3a2011',
    chipText: '#fed7aa',
  },
  blue: {
    stroke: '#38bdf8',
    fill: '#0f1b26',
    chipBg: '#122c3f',
    chipText: '#bae6fd',
  },
  green: {
    stroke: '#22c55e',
    fill: '#0f1f16',
    chipBg: '#143321',
    chipText: '#bbf7d0',
  },
  purple: {
    stroke: '#a855f7',
    fill: '#1b1328',
    chipBg: '#2c1a47',
    chipText: '#e9d5ff',
  },
  red: {
    stroke: '#ef4444',
    fill: '#231114',
    chipBg: '#3d171c',
    chipText: '#fecaca',
  },
  yellow: {
    stroke: '#eab308',
    fill: '#221c0e',
    chipBg: '#3a2e10',
    chipText: '#fef08a',
  },
};

function wrapSvgLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [''];
  }
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) {
        break;
      }
    } else {
      lines.push(`${word.slice(0, Math.max(1, maxChars - 3))}...`);
      current = '';
      if (lines.length === maxLines) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (last.length > maxChars) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(1, maxChars - 3))}...`;
    }
  }

  return lines;
}

function buildEdgePath(
  from: NodeBox,
  to: NodeBox,
  pairOffsetIndex: number,
): { d: string; labelX: number; labelY: number } {
  if (from.node.id === to.node.id) {
    const x1 = from.cx - 24;
    const x2 = from.cx + 24;
    const yTop = from.y;
    const loopY = yTop - 44;
    return {
      d: `M ${x1} ${yTop} C ${x1 - 12} ${loopY}, ${x2 + 12} ${loopY}, ${x2} ${yTop}`,
      labelX: from.cx,
      labelY: loopY + 8,
    };
  }

  const offsetShift = (pairOffsetIndex % 2 === 0 ? 1 : -1) * Math.floor((pairOffsetIndex + 1) / 2) * 14;

  if (from.laneIndex === to.laneIndex) {
    if (to.col > from.col) {
      if (to.col - from.col === 1) {
        const x1 = from.x + from.w;
        const y1 = from.cy + offsetShift;
        const x2 = to.x;
        const y2 = to.cy + offsetShift;
        const dx = Math.max(24, (x2 - x1) * 0.48);
        return {
          d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
          labelX: (x1 + x2) / 2,
          labelY: (y1 + y2) / 2 - 12,
        };
      }
      const x1 = from.cx + 16;
      const y1 = from.y;
      const x2 = to.cx - 16;
      const y2 = to.y;
      const archY = Math.min(y1, y2) - 42 - Math.abs(offsetShift);
      return {
        d: `M ${x1} ${y1} C ${x1} ${archY}, ${x2} ${archY}, ${x2} ${y2}`,
        labelX: (x1 + x2) / 2,
        labelY: archY + 12,
      };
    }

    const x1 = from.cx - 16;
    const y1 = from.y + from.h;
    const x2 = to.cx + 16;
    const y2 = to.y + to.h;
    const loopY = Math.max(y1, y2) + 46 + Math.abs(offsetShift);
    return {
      d: `M ${x1} ${y1} C ${x1} ${loopY}, ${x2} ${loopY}, ${x2} ${y2}`,
      labelX: (x1 + x2) / 2,
      labelY: loopY - 8,
    };
  }

  const goingDown = to.cy > from.cy;

  if (from.col === to.col && Math.abs(to.laneIndex - from.laneIndex) >= 2) {
    const swingRight = from.col > 0;
    const x1 = swingRight ? from.x + from.w : from.x;
    const y1 = from.cy + offsetShift;
    const x2 = swingRight ? to.x + to.w : to.x;
    const y2 = to.cy + offsetShift;
    const gutter = swingRight ? 74 + Math.abs(offsetShift) : -(74 + Math.abs(offsetShift));
    const ctrlX = x1 + gutter;
    const midX = 0.25 * x1 + 0.75 * ctrlX;
    return {
      d: `M ${x1} ${y1} C ${ctrlX} ${y1}, ${ctrlX} ${y2}, ${x2} ${y2}`,
      labelX: midX + (swingRight ? 6 : -6),
      labelY: (y1 + y2) / 2,
    };
  }

  const x1 = from.cx + offsetShift;
  const y1 = goingDown ? from.y + from.h : from.y;
  const x2 = to.cx + offsetShift;
  const y2 = goingDown ? to.y : to.y + to.h;
  const midY = (y1 + y2) / 2;

  return {
    d: `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`,
    labelX: (x1 + x2) / 2,
    labelY: midY - 6,
  };
}

export function AnimatedFlowDiagram({ spec }: { spec: AnimatedFlowVisualSpec }) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(false);
    setSelectedNodeId(null);
  }, [spec.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mql.matches);
    update();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  const animateActiveFlow = isPlaying && !prefersReducedMotion;

  const totalSteps = spec.steps.length;

  useEffect(() => {
    if (!isPlaying || totalSteps <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % totalSteps);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalSteps]);

  const currentStep: FlowStep = useMemo(() => {
    if (totalSteps === 0) {
      return {
        title: spec.title,
        activeNodeIds: spec.nodes.map((n) => n.id),
        caption: spec.subtitle,
      };
    }
    const clamped = Math.min(stepIndex, totalSteps - 1);
    return spec.steps[clamped];
  }, [spec, stepIndex, totalSteps]);

  const layout = useMemo(() => {
    const laneOrder: Array<0 | 1 | 2> = [0, 1, 2];
    const byLane: Record<0 | 1 | 2, FlowNode[]> = { 0: [], 1: [], 2: [] };
    for (const node of spec.nodes) {
      byLane[node.lane].push(node);
    }

    const usedLanes = laneOrder.filter((lane) => byLane[lane].length > 0);
    const maxCols = Math.max(1, ...usedLanes.map((lane) => byLane[lane].length));
    const innerWidth = maxCols * NODE_W + (maxCols - 1) * COL_GAP;
    const svgWidth = Math.max(720, PAD_X * 2 + innerWidth);
    const laneCount = Math.max(1, usedLanes.length);
    const svgHeight = Math.max(190, PAD_Y * 2 + laneCount * NODE_H + (laneCount - 1) * ROW_GAP);

    const boxes = new Map<string, NodeBox>();
    usedLanes.forEach((lane, laneIndex) => {
      const nodesInLane = byLane[lane];
      const rowWidth = nodesInLane.length * NODE_W + (nodesInLane.length - 1) * COL_GAP;
      const startX = (svgWidth - rowWidth) / 2;
      const y = PAD_Y + laneIndex * (NODE_H + ROW_GAP);

      nodesInLane.forEach((node, col) => {
        const x = startX + col * (NODE_W + COL_GAP);
        const shapeKind = inferArchNodeKind(
          `${node.label} ${node.sublabel} ${node.badge ?? ''} ${node.gcpService ?? ''}`,
        );
        boxes.set(node.id, {
          node,
          shapeKind,
          x,
          y,
          w: NODE_W,
          h: NODE_H,
          cx: x + NODE_W / 2,
          cy: y + NODE_H / 2,
          col,
          laneIndex,
        });
      });
    });

    return { svgWidth, svgHeight, boxes };
  }, [spec.nodes]);

  const visibleLegendKinds = useMemo(() => {
    const present = new Set(Array.from(layout.boxes.values(), (box) => box.shapeKind));
    return LEGEND_KINDS.filter((item) => present.has(item.kind));
  }, [layout.boxes]);

  const activeNodeSet = useMemo(() => new Set(currentStep.activeNodeIds), [currentStep.activeNodeIds]);

  const activeEdgeSet = useMemo(() => {
    if (currentStep.activeEdgeIndices && currentStep.activeEdgeIndices.length > 0) {
      return new Set(currentStep.activeEdgeIndices);
    }
    const indices = new Set<number>();
    spec.edges.forEach((edge, idx) => {
      const bothActive = activeNodeSet.has(edge.from) && activeNodeSet.has(edge.to);
      const animatedEndpoint =
        Boolean(edge.animated) && (activeNodeSet.has(edge.from) || activeNodeSet.has(edge.to));
      if (bothActive || animatedEndpoint) {
        indices.add(idx);
      }
    });
    return indices;
  }, [currentStep.activeEdgeIndices, spec.edges, activeNodeSet]);

  const renderedEdges = useMemo(() => {
    const pairCounts = new Map<string, number>();
    return spec.edges
      .map((edge, idx) => {
        const fromBox = layout.boxes.get(edge.from);
        const toBox = layout.boxes.get(edge.to);
        if (!fromBox || !toBox) {
          return null;
        }
        const pairKey = [edge.from, edge.to].sort().join('::');
        const seenCount = pairCounts.get(pairKey) ?? 0;
        pairCounts.set(pairKey, seenCount + 1);
        const geom = buildEdgePath(fromBox, toBox, seenCount);
        return { edge, idx, geom };
      })
      .filter((item): item is { edge: FlowEdge; idx: number; geom: { d: string; labelX: number; labelY: number } } => item !== null);
  }, [spec.edges, layout.boxes]);

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) {
      return null;
    }
    return spec.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [spec.nodes, selectedNodeId]);

  const mutedMarkerId = `flow-arrow-muted-${uid}`;
  const activeMarkerId = `flow-arrow-active-${uid}`;

  return (
    <div className="visual-card">
      <div className="visual-card-head">
        <div>
          <h2 className="panel-title">{spec.title}</h2>
          <p className="panel-subtitle">{spec.subtitle}</p>
        </div>
        <span className="badge badge-accent">
          Step {totalSteps > 0 ? Math.min(stepIndex + 1, totalSteps) : 1}/{Math.max(1, totalSteps)}
        </span>
      </div>

      <div className="visual-svg-frame">
        <div className="visual-svg-scroll">
          <svg
            className="visual-svg"
            viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
            role="img"
            aria-label={`${spec.title}: ${currentStep.title}`}
          >
            <defs>
              <marker
                id={mutedMarkerId}
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" fill="#4f5f7a" />
              </marker>
              <marker
                id={activeMarkerId}
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" fill="#f97316" />
              </marker>
            </defs>

            {/* Layer 1: Edge Curves & Animated Packets */}
            {renderedEdges.map(({ edge, idx, geom }) => {
              const isActive = activeEdgeSet.has(idx);
              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={geom.d}
                    fill="none"
                    stroke={isActive ? '#f97316' : '#394863'}
                    strokeWidth={isActive ? 2.4 : 1.6}
                    strokeDasharray={edge.dashed && !isActive ? '5 5' : undefined}
                    strokeOpacity={isActive ? 0.95 : 0.72}
                    markerEnd={`url(#${isActive ? activeMarkerId : mutedMarkerId})`}
                  />

                  {isActive && animateActiveFlow && (
                    <>
                      <path
                        d={geom.d}
                        fill="none"
                        stroke="#fb923c"
                        strokeWidth={2.8}
                        className="svg-edge-active"
                      />
                      <circle r="4.5" fill="#fb923c" stroke="#0b0e14" strokeWidth="1.2">
                        <animateMotion dur="1.7s" repeatCount="indefinite" path={geom.d} />
                      </circle>
                    </>
                  )}
                </g>
              );
            })}

            {/* Layer 2: Semantic Architectural Nodes */}
            {Array.from(layout.boxes.values()).map((box) => {
              const { node, shapeKind } = box;
              const isActive = activeNodeSet.has(node.id);
              const isSelected = selectedNodeId === node.id;
              const isHighlighted = isActive || isSelected;
              const style = ACCENT_STYLES[node.accent ?? 'blue'];
              const titleLines = wrapSvgLines(node.label, 22, 2);
              const subLines = wrapSvgLines(node.sublabel, 27, 2);
              const badgeText = node.badge
                ? node.badge.length > 15
                  ? `${node.badge.slice(0, 12)}...`
                  : node.badge
                : null;
              const badgeWidth = badgeText
                ? Math.min(128, Math.max(54, badgeText.length * 7 + 16))
                : 0;

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.label} (${ARCH_NODE_META[shapeKind].shortLabel}). Click to inspect details.`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => setSelectedNodeId((prev) => (prev === node.id ? null : node.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
                    }
                  }}
                >
                  <ArchNodeSilhouette
                    kind={shapeKind}
                    x={box.x}
                    y={box.y}
                    w={box.w}
                    h={box.h}
                    fill={isHighlighted ? style.fill : '#121722'}
                    stroke={isSelected ? '#eef2f8' : isActive ? style.stroke : '#334155'}
                    strokeWidth={isSelected ? 2.5 : isActive ? 2.25 : 1.25}
                    accent={style.stroke}
                    isActive={isHighlighted}
                  />

                  {/* Top-left role badge pill */}
                  {badgeText && (
                    <g transform={`translate(${box.x + 12}, ${box.y - 10})`}>
                      <rect
                        x={0}
                        y={0}
                        width={badgeWidth}
                        height={18}
                        rx={8}
                        fill={isHighlighted ? style.chipBg : '#141a26'}
                        stroke={isHighlighted ? style.stroke : '#334155'}
                        strokeWidth={1}
                      />
                      <text
                        x={badgeWidth / 2}
                        y={12.5}
                        textAnchor="middle"
                        fill={isHighlighted ? style.chipText : '#a8b6cc'}
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {badgeText}
                      </text>
                    </g>
                  )}

                  {/* Top-right semantic icon medallion */}
                  <g transform={`translate(${box.x + box.w - 22}, ${box.y + 1})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={13}
                      fill="#0b1019"
                      stroke={isSelected ? '#eef2f8' : isActive ? style.stroke : '#334155'}
                      strokeWidth={1.3}
                    />
                    <ArchNodeGlyph
                      kind={shapeKind}
                      cx={0}
                      cy={0}
                      size={15}
                      color={isHighlighted ? style.stroke : '#94a3b8'}
                    />
                  </g>

                  {node.gcpService && (
                    <g
                      transform={`translate(${box.cx - 68}, ${
                        box.y + box.h - (shapeKind === 'shield' || shapeKind === 'client' ? 31 : 25)
                      })`}
                    >
                      <rect
                        x={0}
                        y={0}
                        width={136}
                        height={18}
                        rx={6}
                        fill={isHighlighted ? '#0f2537' : '#141a26'}
                        stroke={isHighlighted ? '#38bdf8' : '#334155'}
                        strokeWidth={0.9}
                      />
                      <text
                        x={68}
                        y={12.5}
                        textAnchor="middle"
                        fill={isHighlighted ? '#bae6fd' : '#a8b6cc'}
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {node.gcpService.length > 17
                          ? `${node.gcpService.slice(0, 15)}..`
                          : node.gcpService}
                      </text>
                    </g>
                  )}

                  <text
                    x={box.cx}
                    y={box.y + (titleLines.length > 1 ? 43 : 49)}
                    textAnchor="middle"
                    fill={isHighlighted ? '#eef2f8' : '#cbd5e1'}
                    fontSize="12.5"
                    fontWeight="700"
                  >
                    {titleLines.map((line, i) => (
                      <tspan key={i} x={box.cx} dy={i === 0 ? 0 : 14}>
                        {line}
                      </tspan>
                    ))}
                  </text>

                  <text
                    x={box.cx}
                    y={box.y + (titleLines.length > 1 ? 73 : 69)}
                    textAnchor="middle"
                    fill={isHighlighted ? '#b8c4d8' : '#94a3b8'}
                    fontSize="11"
                  >
                    {subLines.map((line, i) => (
                      <tspan key={i} x={box.cx} dy={i === 0 ? 0 : 12.5}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}

            {/* Layer 3: Edge Labels (rendered above nodes so they never clip) */}
            <g className="svg-edge-labels">
              {renderedEdges.map(({ edge, idx, geom }) => {
                if (!edge.label) {
                  return null;
                }
                const isActive = activeEdgeSet.has(idx);
                const text = edge.label.length > 28 ? `${edge.label.slice(0, 25)}...` : edge.label;
                const pillWidth = Math.max(80, Math.min(216, text.length * 6.6 + 20));
                const clampedX = Math.max(
                  pillWidth / 2 + 6,
                  Math.min(layout.svgWidth - pillWidth / 2 - 6, geom.labelX),
                );
                const clampedY = Math.max(12, Math.min(layout.svgHeight - 12, geom.labelY));
                return (
                  <g key={`lbl-${edge.from}-${edge.to}-${idx}`} transform={`translate(${clampedX}, ${clampedY})`}>
                    <rect
                      x={-pillWidth / 2}
                      y={-10}
                      width={pillWidth}
                      height={19}
                      rx={6}
                      fill="#080b10"
                      fillOpacity={0.96}
                      stroke={isActive ? '#f97316' : '#283246'}
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fill={isActive ? '#fed7aa' : '#94a3b8'}
                      fontSize="10.5"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {text}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {visibleLegendKinds.length > 0 && (
          <div className="visual-legend" aria-label="Architecture Symbol Legend">
            {visibleLegendKinds.map((item) => (
              <span key={item.kind} className="visual-legend-item">
                <svg width="15" height="15" viewBox="-9 -9 18 18" aria-hidden="true">
                  <ArchNodeGlyph kind={item.kind} cx={0} cy={0} size={14} color="#94a3b8" />
                </svg>
                <span>{item.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="visual-controls">
        <button
          type="button"
          className={`btn btn-sm ${isPlaying ? 'btn-secondary' : 'btn-primary'}`}
          disabled={totalSteps <= 1}
          onClick={() => setIsPlaying((prev) => !prev)}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={totalSteps <= 1}
          onClick={() => {
            setIsPlaying(false);
            setStepIndex((prev) => (prev - 1 + totalSteps) % totalSteps);
          }}
        >
          Prev
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={totalSteps <= 1}
          onClick={() => {
            setIsPlaying(false);
            setStepIndex((prev) => (prev + 1) % totalSteps);
          }}
        >
          Next
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setIsPlaying(false);
            setStepIndex(0);
            setSelectedNodeId(null);
          }}
        >
          Reset
        </button>

        {totalSteps > 0 && (
          <div className="step-dots" aria-label="Flow Steps">
            {spec.steps.map((step, idx) => {
              const trimmedTitle = step.title.trim();
              const stepAriaLabel = /^step\s+\d+\s*[:.-]/i.test(trimmedTitle)
                ? trimmedTitle
                : `Step ${idx + 1}: ${trimmedTitle.replace(/^\d+\.\s+/, '')}`;
              return (
                <button
                  key={`${step.title}-${idx}`}
                  type="button"
                  className={`step-dot ${idx === stepIndex ? 'active' : ''}`}
                  title={step.title}
                  aria-label={stepAriaLabel}
                  aria-current={idx === stepIndex ? 'step' : undefined}
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex(idx);
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="visual-caption" aria-live="polite">
        <div className="visual-caption-title">{currentStep.title}</div>
        <div className="visual-caption-text">{currentStep.caption}</div>
      </div>

      {selectedNode ? (
        <div className="node-detail-drawer">
          <div className="row-wrap">
            <strong>{selectedNode.label}</strong>
            <span className="badge">
              {
                ARCH_NODE_META[
                  inferArchNodeKind(
                    `${selectedNode.label} ${selectedNode.sublabel} ${selectedNode.badge ?? ''} ${selectedNode.gcpService ?? ''}`,
                  )
                ].shortLabel
              }
            </span>
            {selectedNode.badge && <span className="badge badge-accent">{selectedNode.badge}</span>}
            {selectedNode.gcpService && <span className="badge">{selectedNode.gcpService}</span>}
            <span className="spacer" />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedNodeId(null)}
            >
              Close Inspector
            </button>
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{selectedNode.detail}</div>
        </div>
      ) : (
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Tip: Click any diagram node to inspect its runtime behavior and production gotchas.
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   Interactive Formula Explorer (All 8 FormulaIds, Pure SVG + Interactive Math)
   ============================================================================ */

function BigQueryScanCostVisualizer() {
  const [tableTb, setTableTb] = useState(12);
  const [queriesPerDay, setQueriesPerDay] = useState(40);
  const [partitionPct, setPartitionPct] = useState(8);
  const [clusterPct, setClusterPct] = useState(25);

  const naiveMonthlyTib = tableTb * queriesPerDay * 30;
  const optMonthlyTib = naiveMonthlyTib * (partitionPct / 100) * (clusterPct / 100);
  const billable = (tib: number) => Math.max(0, tib - 1) * 6.25;
  const naiveCost = billable(naiveMonthlyTib);
  const optCost = billable(optMonthlyTib);
  const savingsPct = naiveCost > 0 ? Math.max(0, Math.round(((naiveCost - optCost) / naiveCost) * 100)) : 0;
  const burnPctOf300 = Math.min(100, Math.round((optCost / 300) * 100));
  const runwayDays = optCost > 0 ? Math.round((300 / optCost) * 30) : 999;

  const maxTib = Math.max(1, naiveMonthlyTib);
  const naiveWidth = 380;
  const optWidth = Math.max(6, Math.round((optMonthlyTib / maxTib) * 380));

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <label className="field-label" htmlFor="bq-table-tb">
            Table Size: {tableTb} TiB
          </label>
          <input
            id="bq-table-tb"
            className="slider"
            type="range"
            min={1}
            max={50}
            value={tableTb}
            onChange={(e) => setTableTb(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="bq-qpd">
            Analytical Queries / Day: {queriesPerDay}
          </label>
          <input
            id="bq-qpd"
            className="slider"
            type="range"
            min={5}
            max={200}
            step={5}
            value={queriesPerDay}
            onChange={(e) => setQueriesPerDay(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="bq-part-pct">
            Partition Window Scanned: {partitionPct}%
          </label>
          <input
            id="bq-part-pct"
            className="slider"
            type="range"
            min={1}
            max={100}
            value={partitionPct}
            onChange={(e) => setPartitionPct(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="bq-clust-pct">
            Clustering Key Selectivity: {clusterPct}%
          </label>
          <input
            id="bq-clust-pct"
            className="slider"
            type="range"
            min={5}
            max={100}
            step={5}
            value={clusterPct}
            onChange={(e) => setClusterPct(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 215" role="img" aria-label="BigQuery Full Scan versus Partitioned and Clustered cost comparison">
          <text x="16" y="24" fill="#eef2f8" fontSize="13" fontWeight="700">
            Monthly BigQuery Scan Volume ($6.25/TiB after 1 TiB Free Tier)
          </text>

          <text x="16" y="56" fill="#fca5a5" fontSize="11.5" fontWeight="600">
            SELECT * Full Scan ({naiveMonthlyTib.toFixed(1)} TiB/mo)
          </text>
          <rect x="16" y="64" width="380" height="24" rx="5" fill="#1e293b" />
          <rect x="16" y="64" width={naiveWidth} height="24" rx="5" fill="#ef4444" className="svg-bar-transition" />
          <text x="406" y="80" fill="#fecaca" fontSize="12" fontFamily="ui-monospace, monospace" fontWeight="700">
            ${naiveCost.toFixed(0)}/mo
          </text>

          <text x="16" y="114" fill="#bbf7d0" fontSize="11.5" fontWeight="600">
            Partitioned + Clustered ({optMonthlyTib.toFixed(1)} TiB/mo)
          </text>
          <rect x="16" y="122" width="380" height="24" rx="5" fill="#1e293b" />
          <rect x="16" y="122" width={optWidth} height="24" rx="5" fill="#22c55e" className="svg-bar-transition" />
          <text x="406" y="138" fill="#bbf7d0" fontSize="12" fontFamily="ui-monospace, monospace" fontWeight="700">
            ${optCost.toFixed(0)}/mo
          </text>

          <text x="16" y="174" fill="#b6c2d6" fontSize="11.5" fontWeight="600">
            $300 GCP Free-Trial Credit Monthly Burn ({burnPctOf300}% of $300 cap)
          </text>
          <rect x="16" y="182" width="380" height="16" rx="8" fill="#111827" stroke="#394863" />
          <rect
            x="16"
            y="182"
            width={Math.max(4, Math.round((burnPctOf300 / 100) * 380))}
            height="16"
            rx="8"
            fill={burnPctOf300 >= 90 ? '#ef4444' : burnPctOf300 >= 50 ? '#eab308' : '#38bdf8'}
          />
          <text x="406" y="194" fill="#e2e8f0" fontSize="11.5" fontFamily="ui-monospace, monospace">
            {runwayDays >= 999 ? 'Within 1 TiB Free' : `${runwayDays}d runway`}
          </text>
        </svg>

        <div className="formula-metrics">
          <div className="metric-card">
            <span className="metric-value">{savingsPct}%</span>
            <span className="metric-label">Cost Reduction</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">${optCost.toFixed(0)}</span>
            <span className="metric-label">Optimized / Month</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">${naiveCost.toFixed(0)}</span>
            <span className="metric-label">Naive Scan / Month</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function KvCacheMemoryVisualizer() {
  const [paramsB, setParamsB] = useState(8);
  const [precision, setPrecision] = useState<'FP16' | 'INT8' | 'Q4_K_M'>('Q4_K_M');
  const [contextLen, setContextLen] = useState(8192);
  const [batchSize, setBatchSize] = useState(2);

  const bytesPerParam = precision === 'FP16' ? 2.0 : precision === 'INT8' ? 1.05 : 0.58;
  const weightsGb = Number((paramsB * bytesPerParam).toFixed(2));
  const kvCacheGb = Number(((paramsB / 7) * 0.00013 * contextLen * batchSize).toFixed(2));
  const overheadGb = Number((0.65 + 0.14 * batchSize + (contextLen / 32768) * 0.85).toFixed(2));
  const totalGb = Number((weightsGb + kvCacheGb + overheadGb).toFixed(2));

  const maxScaleGb = Math.max(32, Math.ceil(totalGb * 1.15));
  const barX = 18;
  const barW = 500;
  const toPx = (gb: number) => Math.round((gb / maxScaleGb) * barW);
  const wPx = toPx(weightsGb);
  const kvPx = toPx(kvCacheGb);
  const ohPx = Math.max(4, toPx(overheadGb));
  const rtxPx = barX + toPx(8);
  const l4Px = barX + toPx(24);

  const fits4070 = totalGb <= 8;
  const fitsL4 = totalGb <= 24;

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <span className="field-label">Model Parameters</span>
          <div className="row-wrap">
            {[3, 7, 8, 14, 32, 70].map((size) => (
              <button
                key={size}
                type="button"
                className={`pill ${paramsB === size ? 'active' : ''}`}
                onClick={() => setParamsB(size)}
              >
                {size}B
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label">Weight Precision</span>
          <div className="row-wrap">
            {(['FP16', 'INT8', 'Q4_K_M'] as const).map((prec) => (
              <button
                key={prec}
                type="button"
                className={`pill ${precision === prec ? 'active' : ''}`}
                onClick={() => setPrecision(prec)}
              >
                {prec}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="kv-ctx">
            Context Window: {contextLen.toLocaleString()} tokens
          </label>
          <input
            id="kv-ctx"
            className="slider"
            type="range"
            min={1024}
            max={32768}
            step={1024}
            value={contextLen}
            onChange={(e) => setContextLen(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="kv-batch">
            Concurrent Requests (Batch): {batchSize}
          </label>
          <input
            id="kv-batch"
            className="slider"
            type="range"
            min={1}
            max={16}
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 195" role="img" aria-label="Model Weights plus KV Cache VRAM Footprint versus 8GB RTX 4070 and 24GB L4">
          <text x="18" y="24" fill="#eef2f8" fontSize="13" fontWeight="700">
            Total VRAM Footprint: {totalGb.toFixed(2)} GB (Scale 0-{maxScaleGb} GB)
          </text>

          <rect x={barX} y="66" width={barW} height="38" rx="6" fill="#111827" stroke="#283246" />
          <rect x={barX} y="66" width={wPx} height="38" rx="4" fill="#38bdf8" />
          <rect x={barX + wPx} y="66" width={kvPx} height="38" fill="#f97316" />
          <rect x={barX + wPx + kvPx} y="66" width={ohPx} height="38" rx="3" fill="#a855f7" />

          {/* 8GB RTX 4070 ceiling */}
          <line x1={rtxPx} y1="42" x2={rtxPx} y2="128" stroke="#eab308" strokeWidth="2" strokeDasharray="4 3" />
          <text
            x={Math.max(50, Math.min(510, rtxPx))}
            y="38"
            textAnchor="middle"
            fill="#fef08a"
            fontSize="10.5"
            fontFamily="ui-monospace, monospace"
          >
            8GB RTX 4070
          </text>

          {/* 24GB Vertex L4 ceiling */}
          <line x1={l4Px} y1="42" x2={l4Px} y2="128" stroke="#22c55e" strokeWidth="2" strokeDasharray="4 3" />
          <text
            x={Math.max(54, Math.min(506, l4Px))}
            y={l4Px - rtxPx < 96 ? '139' : '38'}
            textAnchor="middle"
            fill="#bbf7d0"
            fontSize="10.5"
            fontFamily="ui-monospace, monospace"
          >
            24GB Vertex L4
          </text>

          {/* Legend */}
          <rect x="18" y="148" width="12" height="12" rx="3" fill="#38bdf8" />
          <text x="36" y="158" fill="#cbd5e1" fontSize="11.5">
            Weights: {weightsGb} GB
          </text>

          <rect x="175" y="148" width="12" height="12" rx="3" fill="#f97316" />
          <text x="193" y="158" fill="#cbd5e1" fontSize="11.5">
            KV Cache: {kvCacheGb} GB
          </text>

          <rect x="342" y="148" width="12" height="12" rx="3" fill="#a855f7" />
          <text x="360" y="158" fill="#cbd5e1" fontSize="11.5">
            CUDA/Act: {overheadGb} GB
          </text>
        </svg>

        <div className="row-wrap">
          <span className={`badge ${fits4070 ? 'badge-ok' : 'badge-err'}`}>
            <span>RTX 4070 (8 GB):</span>
            {fits4070 ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{fits4070 ? 'Fits' : 'OOM'}</span>
          </span>
          <span className={`badge ${fitsL4 ? 'badge-ok' : 'badge-err'}`}>
            <span>Vertex AI L4 (24 GB):</span>
            {fitsL4 ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{fitsL4 ? 'Fits' : 'OOM'}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function LittlesLawQueueVisualizer() {
  const [arrivalRps, setArrivalRps] = useState(140);
  const [capacityRps, setCapacityRps] = useState(200);
  const [batchSize, setBatchSize] = useState(4);

  const rho = Math.min(0.98, arrivalRps / Math.max(1, capacityRps));
  const baseServiceMs = 1000 / Math.max(1, capacityRps) * 3.5;
  const queueDelayMs = baseServiceMs * (rho / Math.max(0.02, 1 - rho));
  const batchWaitMs = batchSize > 1 ? ((batchSize - 1) / (2 * Math.max(1, arrivalRps))) * 1000 : 0;
  const totalWaitMs = baseServiceMs + queueDelayMs + batchWaitMs;
  const queueDepthL = (arrivalRps * totalWaitMs) / 1000;

  const plotLeft = 48;
  const plotRight = 532;
  const plotTop = 28;
  const plotBottom = 176;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;
  const maxLatencyChart = 280;

  const curvePoints: string[] = [];
  for (let i = 2; i <= 96; i += 2) {
    const r = i / 100;
    const ms = Math.min(maxLatencyChart, baseServiceMs + baseServiceMs * (r / (1 - r)));
    const x = plotLeft + r * plotW;
    const y = plotBottom - (ms / maxLatencyChart) * plotH;
    curvePoints.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  const markerX = plotLeft + rho * plotW;
  const clampedMarkerMs = Math.min(maxLatencyChart, baseServiceMs + queueDelayMs);
  const markerY = plotBottom - (clampedMarkerMs / maxLatencyChart) * plotH;
  const dangerX = plotLeft + 0.8 * plotW;

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <label className="field-label" htmlFor="ll-lambda">
            Arrival Rate (lambda): {arrivalRps} req/s
          </label>
          <input
            id="ll-lambda"
            className="slider"
            type="range"
            min={10}
            max={480}
            step={10}
            value={arrivalRps}
            onChange={(e) => setArrivalRps(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="ll-mu">
            Service Capacity (mu): {capacityRps} req/s
          </label>
          <input
            id="ll-mu"
            className="slider"
            type="range"
            min={50}
            max={500}
            step={10}
            value={capacityRps}
            onChange={(e) => setCapacityRps(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="ll-batch">
            Micro-Batch Size: {batchSize}
          </label>
          <input
            id="ll-batch"
            className="slider"
            type="range"
            min={1}
            max={32}
            value={batchSize}
            onChange={(e) => setBatchSize(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 210" role="img" aria-label="M/M/1 queueing latency elbow and Little's Law queue depth">
          <rect x={dangerX} y={plotTop} width={plotRight - dangerX} height={plotH} fill="rgba(239,68,68,0.12)" />
          <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="#475569" strokeWidth="1.2" />
          <line x1={plotLeft} y1={plotTop} x2={plotLeft} y2={plotBottom} stroke="#475569" strokeWidth="1.2" />

          <line x1={dangerX} y1={plotTop} x2={dangerX} y2={plotBottom} stroke="#ef4444" strokeDasharray="4 4" />
          <text x={plotRight - 4} y={plotTop + 28} textAnchor="end" fill="#fca5a5" fontSize="10.5">
            80%+ Saturation Elbow
          </text>

          <polyline
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.6"
            points={curvePoints.join(' ')}
          />

          <line x1={markerX} y1={plotTop} x2={markerX} y2={plotBottom} stroke="#f97316" strokeDasharray="3 3" />
          <circle cx={markerX} cy={markerY} r="6" fill="#f97316" stroke="#0b0e14" strokeWidth="2" />

          <text x={plotLeft} y="196" fill="#94a3b8" fontSize="10.5">0% Util</text>
          <text x={plotRight - 46} y="196" fill="#94a3b8" fontSize="10.5">98% Util</text>
          <text x={plotLeft + 8} y={plotTop + 14} fill="#eef2f8" fontSize="12" fontWeight="700">
            rho = {(rho * 100).toFixed(0)}% | L = lambda * W = {queueDepthL.toFixed(1)} in-flight
          </text>
        </svg>

        <div className="formula-metrics">
          <div className="metric-card">
            <span className="metric-value">{(rho * 100).toFixed(0)}%</span>
            <span className="metric-label">Utilization (rho)</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{totalWaitMs.toFixed(1)} ms</span>
            <span className="metric-label">Mean Wait W (incl. {batchWaitMs.toFixed(1)}ms batch)</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{queueDepthL.toFixed(1)}</span>
            <span className="metric-label">Queue Depth (L)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PrThresholdMatrixVisualizer() {
  const [threshold, setThreshold] = useState(0.5);
  const [baseRatePct, setBaseRatePct] = useState(2);

  const total = 10_000;
  const positives = Math.round((total * baseRatePct) / 100);
  const negatives = total - positives;

  const recallRate = 1 / (1 + Math.exp((threshold - 0.56) * 6.8));
  const fpr = Math.min(0.6, Math.exp(-threshold * 6.5) * 0.42);

  const tp = Math.min(positives, Math.round(positives * recallRate));
  const fn = positives - tp;
  const fp = Math.min(negatives, Math.round(negatives * fpr));
  const tn = negatives - fp;

  const accuracy = ((tp + tn) / total) * 100;
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 0;
  const recall = positives > 0 ? (tp / positives) * 100 : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracyTrap = baseRatePct <= 5 && recall < 40 && accuracy >= 93;

  const bars = [
    { label: 'Accuracy', value: accuracy, color: accuracyTrap ? '#eab308' : '#38bdf8' },
    { label: 'Precision', value: precision, color: '#a855f7' },
    { label: 'Recall', value: recall, color: '#22c55e' },
    { label: 'F1 Score', value: f1, color: '#f97316' },
  ];

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <label className="field-label" htmlFor="pr-thresh">
            Decision Threshold: {threshold.toFixed(2)}
          </label>
          <input
            id="pr-thresh"
            className="slider"
            type="range"
            min={0.05}
            max={0.95}
            step={0.05}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="pr-base-rate">
            Positive Base Rate (Fraud / Defect): {baseRatePct}%
          </label>
          <input
            id="pr-base-rate"
            className="slider"
            type="range"
            min={0.5}
            max={25}
            step={0.5}
            value={baseRatePct}
            onChange={(e) => setBaseRatePct(Number(e.target.value))}
          />
        </div>

        <div className="confusion-grid">
          <div className="slot-box free">
            <strong>TP: {tp}</strong>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Caught positives</div>
          </div>
          <div className="slot-box occupied">
            <strong>FP: {fp}</strong>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>False alarms</div>
          </div>
          <div className="slot-box" style={{ borderColor: 'var(--warn)', background: 'var(--warn-soft)' }}>
            <strong>FN: {fn}</strong>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Missed incidents</div>
          </div>
          <div className="slot-box">
            <strong>TN: {tn}</strong>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Clean negatives</div>
          </div>
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 190" role="img" aria-label="Precision Recall Accuracy F1 bar comparison">
          <text x="16" y="24" fill="#eef2f8" fontSize="13" fontWeight="700">
            Threshold Trade-Off Over {total.toLocaleString()} Events ({positives} positives)
          </text>
          {bars.map((bar, idx) => {
            const y = 44 + idx * 34;
            const w = Math.max(4, Math.round((bar.value / 100) * 350));
            return (
              <g key={bar.label}>
                <text x="16" y={y + 16} fill="#cbd5e1" fontSize="12" fontWeight="600">
                  {bar.label}
                </text>
                <rect x="108" y={y + 2} width="350" height="20" rx="5" fill="#1e293b" />
                <rect x="108" y={y + 2} width={w} height="20" rx="5" fill={bar.color} />
                <text x="468" y={y + 16} fill="#eef2f8" fontSize="12" fontFamily="ui-monospace, monospace" fontWeight="700">
                  {bar.value.toFixed(1)}%
                </text>
              </g>
            );
          })}
        </svg>

        {accuracyTrap && (
          <div className="callout callout-warn">
            <strong>Accuracy Trap Triggered:</strong> Accuracy looks healthy ({accuracy.toFixed(1)}%)
            only because {100 - baseRatePct}% of samples are negative, while Recall dropped to{' '}
            {recall.toFixed(1)}%! Tune threshold with PR-AUC / F-beta instead of Accuracy.
          </div>
        )}
      </div>
    </div>
  );
}

function SparkShuffleSkewVisualizer() {
  const [partitions, setPartitions] = useState(12);
  const [hotSharePct, setHotSharePct] = useState(60);
  const [saltFactor, setSaltFactor] = useState(1);

  const totalWorkSec = 1000;
  const hotWork = (totalWorkSec * hotSharePct) / 100;
  const normalWork = totalWorkSec - hotWork;
  const saltedCount = Math.min(partitions, saltFactor);
  const nonSaltedCount = Math.max(1, partitions - saltedCount);

  const durations = Array.from({ length: partitions }, (_, idx) => {
    if (idx < saltedCount) {
      return hotWork / saltedCount + normalWork / partitions;
    }
    return normalWork / Math.max(1, nonSaltedCount) * (nonSaltedCount === partitions ? 1 : (partitions - saltedCount) / partitions);
  });

  const sorted = [...durations].sort((a, b) => a - b);
  const medianSec = sorted[Math.floor(sorted.length / 2)] ?? 1;
  const maxSec = Math.max(...durations, 1);
  const skewRatio = maxSec / Math.max(1, medianSec);
  const avgSec = durations.reduce((acc, v) => acc + v, 0) / durations.length;
  const idleWastePct = Math.max(0, Math.round((1 - avgSec / maxSec) * 100));

  const chartX = 36;
  const chartW = 500;
  const chartBottom = 166;
  const chartTop = 34;
  const chartH = chartBottom - chartTop;
  const slotW = chartW / partitions;
  const medianY = chartBottom - (medianSec / maxSec) * chartH;

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <label className="field-label" htmlFor="spark-parts">
            Shuffle Partitions: {partitions}
          </label>
          <input
            id="spark-parts"
            className="slider"
            type="range"
            min={8}
            max={24}
            value={partitions}
            onChange={(e) => setPartitions(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="spark-hot">
            Hot-Key Data Share: {hotSharePct}%
          </label>
          <input
            id="spark-hot"
            className="slider"
            type="range"
            min={10}
            max={85}
            step={5}
            value={hotSharePct}
            onChange={(e) => setHotSharePct(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <span className="field-label">Key Salting Factor (N sub-keys)</span>
          <div className="row-wrap">
            {[1, 2, 4, 8].map((s) => (
              <button
                key={s}
                type="button"
                className={`pill ${saltFactor === s ? 'active' : ''}`}
                onClick={() => setSaltFactor(s)}
              >
                {s === 1 ? 'No Salt (1x)' : `Salt ${s}x`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 205" role="img" aria-label="Spark shuffle partition task duration skew histogram">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Stage Task Duration by Partition (Wall-Clock Ceiling = {maxSec.toFixed(0)}s)
          </text>

          <line x1={chartX} y1={chartBottom} x2={chartX + chartW} y2={chartBottom} stroke="#475569" />
          {durations.map((dur, idx) => {
            const barH = Math.max(6, (dur / maxSec) * chartH);
            const x = chartX + idx * slotW + 2;
            const w = Math.max(6, slotW - 4);
            const y = chartBottom - barH;
            const isStraggler = dur > medianSec * 1.8;
            return (
              <g key={idx}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={barH}
                  rx="3"
                  fill={isStraggler ? '#ef4444' : '#22c55e'}
                />
                <text
                  x={x + w / 2}
                  y={chartBottom + 14}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10.5"
                  fontFamily="ui-monospace, monospace"
                >
                  P{idx}
                </text>
              </g>
            );
          })}

          <line
            x1={chartX}
            y1={medianY}
            x2={chartX + chartW}
            y2={medianY}
            stroke="#38bdf8"
            strokeDasharray="4 3"
            strokeWidth="1.6"
          />
          <text x={chartX + chartW - 4} y={Math.max(chartTop + 10, medianY - 6)} textAnchor="end" fill="#bae6fd" fontSize="10.5">
            Median: {medianSec.toFixed(0)}s
          </text>
        </svg>

        <div className="formula-metrics">
          <div className="metric-card">
            <span className="metric-value">{skewRatio.toFixed(1)}x</span>
            <span className="metric-label">Max / Median Skew</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{maxSec.toFixed(0)}s</span>
            <span className="metric-label">Stage Wall Time</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{idleWastePct}%</span>
            <span className="metric-label">Idle Executor Waste</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function RrfHybridFusionVisualizer() {
  const [rrfK, setRrfK] = useState(60);
  const [denseWeightPct, setDenseWeightPct] = useState(50);

  const docs = useMemo(() => {
    const corpus = [
      { id: 'doc-sku', title: 'FPX-504 Gateway Error Code Runbook', bm25Rank: 1, denseRank: 7 },
      { id: 'doc-hybrid', title: 'DuitNow Timeout + FPX-504 Retry Policy', bm25Rank: 2, denseRank: 2 },
      { id: 'doc-semantic', title: 'Instant Transfer Latency Root Cause', bm25Rank: 9, denseRank: 1 },
      { id: 'doc-spam', title: 'Release Notes Mentioning FPX-504 Twice', bm25Rank: 3, denseRank: 14 },
      { id: 'doc-legacy', title: 'Settlement Reconciliation Checklist', bm25Rank: 5, denseRank: 5 },
    ];
    const wDense = denseWeightPct / 100;
    const wBm25 = 1 - wDense;

    return corpus
      .map((doc) => {
        const bm25Part = wBm25 / (rrfK + doc.bm25Rank);
        const densePart = wDense / (rrfK + doc.denseRank);
        return {
          ...doc,
          bm25Part,
          densePart,
          total: bm25Part + densePart,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [rrfK, denseWeightPct]);

  const maxScore = Math.max(0.0001, ...docs.map((d) => d.total));

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <label className="field-label" htmlFor="rrf-k">
            RRF Smoothing Constant (k): {rrfK}
          </label>
          <input
            id="rrf-k"
            className="slider"
            type="range"
            min={1}
            max={120}
            value={rrfK}
            onChange={(e) => setRrfK(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="rrf-dense">
            Fusion Mix: {100 - denseWeightPct}% BM25 / {denseWeightPct}% Dense
          </label>
          <input
            id="rrf-dense"
            className="slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={denseWeightPct}
            onChange={(e) => setDenseWeightPct(Number(e.target.value))}
          />
        </div>
        <div className="callout">
          Formula: <code>score(d) = w_bm25/(k + r_bm25) + w_dense/(k + r_dense)</code>. Lower{' '}
          <code>k</code> exaggerates top-1 ranks; higher <code>k</code> favors multi-signal consensus.
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 225" role="img" aria-label="Reciprocal Rank Fusion combined ranking chart">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Live Fused Rank Order (BM25 Exact SKU + Dense Semantic)
          </text>
          {docs.map((doc, idx) => {
            const y = 38 + idx * 36;
            const bm25W = Math.round((doc.bm25Part / maxScore) * 240);
            const denseW = Math.round((doc.densePart / maxScore) * 240);
            return (
              <g key={doc.id}>
                <text x="16" y={y + 15} fill="#eef2f8" fontSize="11.5" fontWeight="700">
                  #{idx + 1} {doc.title.slice(0, 29)}
                </text>
                <text x="16" y={y + 28} fill="#7b89a2" fontSize="10" fontFamily="ui-monospace, monospace">
                  BM25 r={doc.bm25Rank} | Dense r={doc.denseRank}
                </text>
                <rect x="242" y={y + 5} width="240" height="18" rx="4" fill="#1e293b" />
                <rect x="242" y={y + 5} width={bm25W} height="18" rx="3" fill="#f97316" />
                <rect x={242 + bm25W} y={y + 5} width={denseW} height="18" rx="3" fill="#38bdf8" />
                <text x="490" y={y + 18} fill="#cbd5e1" fontSize="11" fontFamily="ui-monospace, monospace">
                  {doc.total.toFixed(4)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function StorageIoScanVisualizer() {
  const [datasetGb, setDatasetGb] = useState(18);
  const [colsSelected, setColsSelected] = useState(5);
  const [rowSelectivityPct, setRowSelectivityPct] = useState(15);
  const [format, setFormat] = useState<'parquet' | 'csv'>('parquet');

  const colRatio = colsSelected / 40;
  const rowRatio = rowSelectivityPct / 100;
  const pruningFactor = format === 'parquet' ? colRatio * Math.max(0.12, rowRatio) : 1;

  const engines = [
    {
      name: 'Pandas (Eager)',
      scannedGb: datasetGb,
      peakRamGb: datasetGb * (format === 'csv' ? 2.6 : 1.7),
      color: '#ef4444',
    },
    {
      name: 'Polars (Lazy)',
      scannedGb: datasetGb * pruningFactor,
      peakRamGb: Math.max(0.2, datasetGb * pruningFactor * 1.35),
      color: '#38bdf8',
    },
    {
      name: 'DuckDB (Vec)',
      scannedGb: datasetGb * pruningFactor,
      peakRamGb: Math.min(24, Math.max(0.2, datasetGb * pruningFactor * 1.15)),
      color: '#22c55e',
    },
    {
      name: 'Spark (Cluster)',
      scannedGb: datasetGb * pruningFactor,
      peakRamGb: 4.0 + datasetGb * pruningFactor * 0.45,
      color: '#a855f7',
    },
  ];

  const maxRam = Math.max(36, ...engines.map((e) => e.peakRamGb));
  const ioBarW = 280;
  const laptopLineX = 152 + Math.round((32 / maxRam) * ioBarW);

  const recommended =
    datasetGb >= 85
      ? 'Spark Distributed (exceeds single-node comfortable disk/RAM envelope)'
      : format === 'csv'
        ? 'Convert CSV to Parquet first, then run DuckDB / Polars Lazy'
        : 'DuckDB or Polars Lazy (single-node vectorized pruning beats cluster startup)';

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <span className="field-label">File Format</span>
          <div className="row-wrap">
            {(['parquet', 'csv'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                className={`pill ${format === fmt ? 'active' : ''}`}
                onClick={() => setFormat(fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="io-gb">
            Dataset Size: {datasetGb} GB
          </label>
          <input
            id="io-gb"
            className="slider"
            type="range"
            min={1}
            max={150}
            value={datasetGb}
            onChange={(e) => setDatasetGb(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="io-cols">
            Columns Projected: {colsSelected} / 40
          </label>
          <input
            id="io-cols"
            className="slider"
            type="range"
            min={1}
            max={40}
            value={colsSelected}
            onChange={(e) => setColsSelected(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="io-rows">
            Row Predicate Selectivity: {rowSelectivityPct}%
          </label>
          <input
            id="io-rows"
            className="slider"
            type="range"
            min={1}
            max={100}
            value={rowSelectivityPct}
            onChange={(e) => setRowSelectivityPct(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 205" role="img" aria-label="Pandas, Polars, DuckDB, and Spark Peak RAM and Bytes Scanned comparison">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Peak RAM Footprint vs 32 GB Workstation Ceiling
          </text>
          <line x1={laptopLineX} y1="32" x2={laptopLineX} y2="178" stroke="#eab308" strokeDasharray="4 3" strokeWidth="1.6" />
          <text x={laptopLineX} y="194" textAnchor="middle" fill="#fef08a" fontSize="10.5">
            32 GB Workstation Limit
          </text>

          {engines.map((eng, idx) => {
            const y = 42 + idx * 34;
            const w = Math.max(4, Math.round((eng.peakRamGb / maxRam) * ioBarW));
            return (
              <g key={eng.name}>
                <text x="16" y={y + 16} fill="#cbd5e1" fontSize="11.5" fontWeight="600">
                  {eng.name}
                </text>
                <rect x="152" y={y + 2} width={ioBarW} height="20" rx="5" fill="#1e293b" />
                <rect x="152" y={y + 2} width={w} height="20" rx="5" fill={eng.color} />
                <text x="442" y={y + 16} fill="#eef2f8" fontSize="10.5" fontFamily="ui-monospace, monospace">
                  {eng.peakRamGb.toFixed(1)}G / {eng.scannedGb.toFixed(1)}G
                </text>
              </g>
            );
          })}
        </svg>

        <div className="callout callout-ok">
          <strong>Engine Selection:</strong> {recommended}
        </div>
      </div>
    </div>
  );
}

function K8sPodSizingVisualizer() {
  const [requestMb, setRequestMb] = useState(512);
  const [limitMb, setLimitMb] = useState(1024);
  const [peakRssMb, setPeakRssMb] = useState(768);
  const [targetRps, setTargetRps] = useState(180);
  const [gkeMode, setGkeMode] = useState<'autopilot' | 'standard'>('autopilot');

  const effectiveLimitMb = Math.max(requestMb, limitMb);
  const oomKilled = peakRssMb > effectiveLimitMb;
  const qos = requestMb === effectiveLimitMb ? 'Guaranteed' : 'Burstable';

  const replicas = Math.max(2, Math.min(12, Math.ceil(targetRps / 75)));
  const autopilotMonthly = replicas * (requestMb / 1024) * 32;
  const standardMonthly = Math.ceil((replicas * requestMb) / 4096) * 72;

  const scaleMax = Math.max(2048, requestMb, effectiveLimitMb, peakRssMb) * 1.1;
  const boxX = 36;
  const boxW = 480;
  const toX = (mb: number) => boxX + Math.round((mb / scaleMax) * boxW);
  const reqX = toX(requestMb);
  const limX = toX(effectiveLimitMb);
  const rssW = Math.round((peakRssMb / scaleMax) * boxW);

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <span className="field-label">GKE Cluster Mode</span>
          <div className="row-wrap">
            {(['autopilot', 'standard'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`pill ${gkeMode === mode ? 'active' : ''}`}
                onClick={() => setGkeMode(mode)}
              >
                {mode === 'autopilot' ? 'GKE Autopilot' : 'GKE Standard'}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="k8s-req">
            Memory Request: {requestMb} MiB
          </label>
          <input
            id="k8s-req"
            className="slider"
            type="range"
            min={256}
            max={3072}
            step={128}
            value={requestMb}
            onChange={(e) => {
              const nextReq = Number(e.target.value);
              setRequestMb(nextReq);
              if (limitMb < nextReq) {
                setLimitMb(nextReq);
              }
            }}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="k8s-lim">
            Memory Limit: {effectiveLimitMb} MiB
          </label>
          <input
            id="k8s-lim"
            className="slider"
            type="range"
            min={requestMb}
            max={4096}
            step={128}
            value={effectiveLimitMb}
            onChange={(e) => setLimitMb(Math.max(requestMb, Number(e.target.value)))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="k8s-rss">
            Actual Peak RSS: {peakRssMb} MiB
          </label>
          <input
            id="k8s-rss"
            className="slider"
            type="range"
            min={128}
            max={4096}
            step={64}
            value={peakRssMb}
            onChange={(e) => setPeakRssMb(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="k8s-rps">
            HPA Target Traffic: {targetRps} req/s
          </label>
          <input
            id="k8s-rps"
            className="slider"
            type="range"
            min={40}
            max={600}
            step={20}
            value={targetRps}
            onChange={(e) => setTargetRps(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 205" role="img" aria-label="Kubernetes Pod Memory Request versus Limit and OOMKilled Exit 137 Meter">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Pod cgroup Memory Box (QoS: {qos})
          </text>

          <rect x={boxX} y="56" width={boxW} height="38" rx="6" fill="#111827" stroke="#283246" />
          {/* OOM Danger zone beyond limit */}
          <rect x={limX} y="56" width={Math.max(0, boxX + boxW - limX)} height="38" fill="rgba(239,68,68,0.22)" />

          {/* Live RSS bar */}
          <rect
            x={boxX}
            y="63"
            width={Math.min(boxW, rssW)}
            height="24"
            rx="4"
            fill={oomKilled ? '#ef4444' : peakRssMb > requestMb ? '#eab308' : '#22c55e'}
          />

          <line x1={reqX} y1="42" x2={reqX} y2="108" stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 3" />
          <text x={Math.max(72, Math.min(488, reqX))} y="38" textAnchor="middle" fill="#bae6fd" fontSize="12.5">
            Req {requestMb}M
          </text>

          <line x1={limX} y1="42" x2={limX} y2="108" stroke="#ef4444" strokeWidth="2" />
          <text x={Math.max(82, Math.min(478, limX))} y="124" textAnchor="middle" fill="#fecaca" fontSize="12.5">
            Limit {effectiveLimitMb}M (Exit 137)
          </text>

          {/* HPA Replica Strip */}
          <text x="16" y="152" fill="#cbd5e1" fontSize="12" fontWeight="600">
            HPA Scaled Replicas ({replicas} pods @ ~75 RPS/pod):
          </text>
          {Array.from({ length: replicas }, (_, idx) => (
            <g key={idx} transform={`translate(${16 + idx * 42}, 162)`}>
              <rect
                width="36"
                height="24"
                rx="4"
                fill={oomKilled ? '#3d171c' : '#143321'}
                stroke={oomKilled ? '#ef4444' : '#22c55e'}
              />
              <text
                x="18"
                y="16"
                textAnchor="middle"
                fill="#eef2f8"
                fontSize="10"
                fontFamily="ui-monospace, monospace"
              >
                P{idx + 1}
              </text>
            </g>
          ))}
        </svg>

        <div className="row-wrap">
          <span className={`badge ${oomKilled ? 'badge-err' : 'badge-ok'}`}>
            {oomKilled ? (
              <>
                <AlertTriangleIcon size={12} />
                <span>OOMKilled (Exit 137)</span>
              </>
            ) : (
              <>
                <CheckIcon size={12} />
                <span>Healthy RSS</span>
              </>
            )}
          </span>
          <span className="badge badge-accent">QoS: {qos}</span>
          <span className="badge">
            {gkeMode === 'autopilot'
              ? `Autopilot Est: ~$${autopilotMonthly.toFixed(0)}/mo`
              : `Standard Node Pool Est: ~$${standardMonthly.toFixed(0)}/mo`}
          </span>
        </div>
      </div>
    </div>
  );
}

function ShardingReplicationVisualizer() {
  const [totalDatasetTb, setTotalDatasetTb] = useState(8);
  const [shardCount, setShardCount] = useState(6);
  const [readReplicas, setReadReplicas] = useState(3);
  const [replicationFactorN, setReplicationFactorN] = useState(3);
  const [writeQuorumW, setWriteQuorumW] = useState(2);
  const [readQuorumR, setReadQuorumR] = useState(2);
  const [walIntervalMin, setWalIntervalMin] = useState(1);

  const clampedW = Math.min(writeQuorumW, replicationFactorN);
  const clampedR = Math.min(readQuorumR, replicationFactorN);

  const metrics = calcShardingReplicationSizing({
    totalDatasetTb,
    shardCount,
    readQps: 12_000,
    readReplicas,
    replicationFactorN,
    writeQuorumW: clampedW,
    readQuorumR: clampedR,
    walArchiveIntervalMin: walIntervalMin,
  });

  const barMaxW = 292;
  const chBarW = Math.max(8, Math.round((metrics.consistentHashMovedPct / 100) * barMaxW));
  const modBarW = Math.max(8, Math.round((metrics.naiveModuloMovedPct / 100) * barMaxW));
  const visibleShards = Math.min(shardCount, 8);

  return (
    <div className="formula-layout">
      <div className="formula-controls">
        <div className="field">
          <label className="field-label" htmlFor="sr-tb">
            Total Dataset Size: {totalDatasetTb} TB
          </label>
          <input
            id="sr-tb"
            className="slider"
            type="range"
            min={1}
            max={40}
            step={1}
            value={totalDatasetTb}
            onChange={(e) => setTotalDatasetTb(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="sr-shards">
            Horizontal Shards (S): {shardCount} shards ({metrics.perShardStorageGb} GB/shard)
          </label>
          <input
            id="sr-shards"
            className="slider"
            type="range"
            min={2}
            max={16}
            step={1}
            value={shardCount}
            onChange={(e) => setShardCount(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="sr-replicas">
            Read Replicas: {readReplicas} ({metrics.readQpsPerReplica} read QPS/replica @ 12k total)
          </label>
          <input
            id="sr-replicas"
            className="slider"
            type="range"
            min={1}
            max={8}
            step={1}
            value={readReplicas}
            onChange={(e) => setReadReplicas(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="sr-rf">
            Replication Factor (N): {replicationFactorN}
          </label>
          <input
            id="sr-rf"
            aria-label="Replication Factor N"
            className="slider"
            type="range"
            min={1}
            max={5}
            value={replicationFactorN}
            onChange={(e) => setReplicationFactorN(Number(e.target.value))}
          />
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="sr-wq">
              Write Quorum (W): {clampedW}
            </label>
            <input
              id="sr-wq"
              aria-label="Write Quorum W"
              className="slider"
              type="range"
              min={1}
              max={replicationFactorN}
              value={clampedW}
              onChange={(e) => setWriteQuorumW(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="sr-rq">
              Read Quorum (R): {clampedR}
            </label>
            <input
              id="sr-rq"
              aria-label="Read Quorum R"
              className="slider"
              type="range"
              min={1}
              max={replicationFactorN}
              value={clampedR}
              onChange={(e) => setReadQuorumR(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="sr-wal">
            WAL / Backup Clone Interval (RPO): {walIntervalMin} min
          </label>
          <input
            id="sr-wal"
            className="slider"
            type="range"
            min={0}
            max={120}
            step={1}
            value={walIntervalMin}
            onChange={(e) => setWalIntervalMin(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 220" role="img" aria-label="Database Sharding Consistent Hashing Rebalance and Quorum Safety">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Keys Moved When Adding 1 Shard (Scale S={shardCount} to {shardCount + 1})
          </text>

          <text x="16" y="52" fill="#cbd5e1" fontSize="11.5">
            Consistent Hash (1/(S+1)): {metrics.consistentHashMovedPct}%
          </text>
          <rect x="248" y="39" width={barMaxW} height="16" rx="4" fill="#1e293b" />
          <rect x="248" y="39" width={chBarW} height="16" rx="4" fill="#22c55e" />

          <text x="16" y="80" fill="#cbd5e1" fontSize="11.5">
            Naive hash % S (S/(S+1)): {metrics.naiveModuloMovedPct}%
          </text>
          <rect x="248" y="67" width={barMaxW} height="16" rx="4" fill="#1e293b" />
          <rect x="248" y="67" width={modBarW} height="16" rx="4" fill="#ef4444" />

          <text x="16" y="114" fill="#eef2f8" fontSize="12" fontWeight="700">
            Shard Layout ({shardCount} shards &times; {metrics.perShardStorageGb} GB &middot; W+R={clampedW + clampedR} vs N={replicationFactorN})
          </text>

          {Array.from({ length: visibleShards }, (_, idx) => (
            <g key={idx} transform={`translate(${16 + idx * 65}, 128)`}>
              <rect
                width="58"
                height="46"
                rx="6"
                fill={metrics.stronglyConsistentQuorum ? '#14261c' : '#2d1c16'}
                stroke={metrics.stronglyConsistentQuorum ? '#22c55e' : '#eab308'}
              />
              <text x="29" y="20" textAnchor="middle" fill="#eef2f8" fontSize="11" fontWeight="700">
                Shard {idx + 1}
              </text>
              <text x="29" y="36" textAnchor="middle" fill="#a8b6cc" fontSize="10.5">
                {metrics.perShardStorageGb.toFixed(0)} GB
              </text>
            </g>
          ))}

          <text x="16" y="202" fill="#94a3b8" fontSize="11.5">
            {shardCount > 8 ? `+${shardCount - 8} additional shards active · ` : ''}
            Est. Failover RTO: ~{metrics.rtoMinutesEstimate} min &middot; Tier: {metrics.tierLabel}
          </text>
        </svg>

        <div className="row-wrap">
          <span className={`badge ${metrics.stronglyConsistentQuorum ? 'badge-ok' : 'badge-warn'}`}>
            {metrics.stronglyConsistentQuorum ? (
              <>
                <CheckIcon size={12} />
                <span>
                  Strong Quorum: W+R={clampedW + clampedR} &gt; N={replicationFactorN}
                </span>
              </>
            ) : (
              <>
                <AlertTriangleIcon size={12} />
                <span>
                  Eventual Quorum: W+R={clampedW + clampedR} &le; N={replicationFactorN}
                </span>
              </>
            )}
          </span>
          <span className="badge badge-accent">RPO: {metrics.rpoMinutes} min</span>
          <span className="badge">RTO: ~{metrics.rtoMinutesEstimate} min</span>
        </div>
      </div>
    </div>
  );
}

function renderFormulaBody(formulaId: FormulaId) {
  switch (formulaId) {
    case 'bigquery-scan-cost':
      return <BigQueryScanCostVisualizer />;
    case 'kv-cache-memory':
      return <KvCacheMemoryVisualizer />;
    case 'littles-law-queue':
      return <LittlesLawQueueVisualizer />;
    case 'pr-threshold-matrix':
      return <PrThresholdMatrixVisualizer />;
    case 'spark-shuffle-skew':
      return <SparkShuffleSkewVisualizer />;
    case 'rrf-hybrid-fusion':
      return <RrfHybridFusionVisualizer />;
    case 'storage-io-scan':
      return <StorageIoScanVisualizer />;
    case 'k8s-pod-sizing':
      return <K8sPodSizingVisualizer />;
    case 'sharding-replication-sizing':
      return <ShardingReplicationVisualizer />;
  }
}

export function InteractiveFormulaLab({ spec }: { spec: FormulaVisualSpec }) {
  return (
    <div className="visual-card">
      <div className="visual-card-head">
        <div>
          <h2 className="panel-title">{spec.title}</h2>
          <p className="panel-subtitle">{spec.subtitle}</p>
        </div>
        <span className="badge badge-accent">Interactive Formula</span>
      </div>
      {renderFormulaBody(spec.formulaId)}
    </div>
  );
}

export function VisualSpecRenderer({
  spec,
  completedActivities,
  onCompleteActivity,
  onJumpToTrack,
}: {
  spec: VisualSpec;
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  onJumpToTrack: (track: TrackId) => void;
}) {
  if (spec.kind === 'animated-flow') {
    return <AnimatedFlowDiagram spec={spec} />;
  }

  if (spec.kind === 'formula-explorer') {
    return <InteractiveFormulaLab spec={spec} />;
  }

  if (spec.simId === 'git-dag' || spec.simId === 'gcp-blueprint') {
    return (
      <div className="visual-card">
        <div className="visual-card-head">
          <div>
            <h2 className="panel-title">{spec.title}</h2>
            <p className="panel-subtitle">{spec.subtitle}</p>
          </div>
          <span className="badge badge-accent">Embedded Interactive Lab</span>
        </div>
        <GitCloudLab
          completedActivities={completedActivities}
          onCompleteActivity={onCompleteActivity}
          initialTab={spec.simId === 'gcp-blueprint' ? 'gcp' : 'git'}
        />
      </div>
    );
  }

  return (
    <div className="embed-launch-card">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="row-wrap">
          <span className="badge badge-accent">Interactive Sandbox</span>
          <span className="badge mono">{spec.simId}</span>
        </div>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{spec.title}</h2>
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{spec.subtitle}</span>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onJumpToTrack(spec.targetTrack)}
      >
        <span>Launch Sandbox Simulator</span>
        <ArrowRightIcon />
      </button>
    </div>
  );
}
