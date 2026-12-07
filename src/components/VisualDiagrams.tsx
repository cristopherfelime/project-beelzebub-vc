import { Suspense, lazy, useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangleIcon, ArrowRightIcon, CheckIcon } from './UiIcons';
import { InlineText } from './InlineText';
import { LiveEquationRibbon } from './MathExpression';
import { StructuralDiagramRenderer } from './StructuralDiagrams';
import type {
  EmbeddedSimId,
  FlowEdge,
  FlowNode,
  FlowStep,
  FormulaId,
  VisualSpec,
} from '../curriculum/types';
import {
  DEFAULT_RRF_CANDIDATES,
  FORMULA_EQUATION_SPECS,
  calcBigQueryScanCost,
  calcK8sPodSizing,
  calcKvCacheMemory,
  calcLittlesLawQueue,
  calcPrThresholdMatrix,
  calcRrfHybridFusion,
  calcShardingReplicationSizing,
  calcSparkShuffleSkew,
  calcStorageIoScan,
  type KvCacheInput,
} from '../engines/formulaEngine';
import type { GcpBudgetMode, TrackId } from '../types/sandbox';

const GitCloudLab = lazy(() =>
  import('../labs/GitCloudLab').then((m) => ({ default: m.GitCloudLab })),
);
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

export interface VisualJumpTarget {
  tab?: string;
  drillId?: string;
  simId?: EmbeddedSimId;
}

const EMBEDDED_SIM_TARGET_TAB: Record<EmbeddedSimId, string> = {
  'git-dag': 'git',
  'gcp-blueprint': 'gcp',
  'gcp-net-iam': 'net-iam',
  'gcp-privacy': 'privacy',
  'de-kafka': 'kafka',
  'de-dns': 'dns',
  'de-airflow-flink': 'airflow-flink',
  'de-lakehouse': 'lakehouse',
  'mlops-vram': 'vram',
  'mlops-rag': 'rag',
  'mlops-manglish': 'eval-pit',
  'mlops-ab-cuped': 'ab-cuped',
  'mlops-drift-slo': 'drift-slo',
  'mlops-rag-eval': 'rag-eval',
  'rust-ownership': 'rust',
  'go-concurrency': 'go',
  'spark-dag': 'spark',
  'scala-types': 'scala',
  'dist-systems': 'theory',
};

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

  const offsetShift =
    (pairOffsetIndex % 2 === 0 ? 1 : -1) * Math.floor((pairOffsetIndex + 1) / 2) * 14;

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
      .filter(
        (
          item,
        ): item is {
          edge: FlowEdge;
          idx: number;
          geom: { d: string; labelX: number; labelY: number };
        } => item !== null,
      );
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
          <p className="panel-subtitle">
            <InlineText text={spec.subtitle} />
          </p>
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
                  <g
                    key={`lbl-${edge.from}-${edge.to}-${idx}`}
                    transform={`translate(${clampedX}, ${clampedY})`}
                  >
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
          <div className="visual-legend" role="group" aria-label="Architecture Symbol Legend">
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
          <div className="step-dots" role="group" aria-label="Flow Steps">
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
   Interactive Formula Explorer (All 9 FormulaIds, Powered by formulaEngine.ts)
   ============================================================================ */

function BigQueryScanCostVisualizer({
  initialBudgetMode,
  onBudgetModeChange,
}: {
  initialBudgetMode?: GcpBudgetMode;
  onBudgetModeChange?: (mode: GcpBudgetMode) => void;
}) {
  const [tableTb, setTableTb] = useState(4);
  const [queriesPerDay, setQueriesPerDay] = useState(10);
  const [selectedColumns, setSelectedColumns] = useState(4);
  const [partitionDaysQueried, setPartitionDaysQueried] = useState(7);
  const [selectStar, setSelectStar] = useState(false);
  const [partitionFilterApplied, setPartitionFilterApplied] = useState(true);
  const [creditBudgetUsd, setCreditBudgetUsd] = useState<10 | 300>(
    initialBudgetMode === 'trial-300-onetime' ? 300 : 10,
  );
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialBudgetMode) {
      setCreditBudgetUsd(initialBudgetMode === 'trial-300-onetime' ? 300 : 10);
    }
  }, [initialBudgetMode]);

  const res = useMemo(
    () =>
      calcBigQueryScanCost({
        tableSizeTb: tableTb,
        totalColumns: 40,
        selectedColumns,
        selectStar,
        partitionDaysTotal: 365,
        partitionDaysQueried,
        partitionFilterApplied,
        queriesPerMonth: queriesPerDay * 30,
        creditBudgetUsd,
      }),
    [
      tableTb,
      queriesPerDay,
      selectedColumns,
      partitionDaysQueried,
      selectStar,
      partitionFilterApplied,
      creditBudgetUsd,
    ],
  );

  const maxTib = Math.max(1, res.unoptimizedMonthlyTb);
  const naiveWidth = 380;
  const optWidth = Math.max(6, Math.round((res.monthlyScannedTb / maxTib) * 380));
  const clampedBurnPct = Math.min(100, Math.round(res.budgetBurnPct));
  const effectiveSelCols = selectStar ? 40 : selectedColumns;
  const effectivePartDays = partitionFilterApplied ? partitionDaysQueried : 365;
  const monthlyQueries = queriesPerDay * 30;

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['bigquery-scan-cost']}
        bindings={{
          Table_TB: { value: tableTb },
          Sel_Cols: { value: effectiveSelCols },
          Total_Cols: { value: 40 },
          Part_Days: { value: effectivePartDays },
          Queries: { value: monthlyQueries },
        }}
        resultLabel={`Billable = ${res.billableTb.toFixed(2)} TB ($${res.monthlyCostUsd.toFixed(2)}/mo)`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
        <div className="field">
          <span className="field-label">GCP Credit Guardrail Tier</span>
          <div className="mode-switch" role="group" aria-label="BigQuery Credit Budget Tier">
            <button
              type="button"
              aria-pressed={creditBudgetUsd === 10}
              className={`mode-btn ${creditBudgetUsd === 10 ? 'active' : ''}`}
              onClick={() => {
                setCreditBudgetUsd(10);
                onBudgetModeChange?.('gdp-10-monthly');
              }}
            >
              $10/mo GDP
            </button>
            <button
              type="button"
              aria-pressed={creditBudgetUsd === 300}
              className={`mode-btn ${creditBudgetUsd === 300 ? 'active' : ''}`}
              onClick={() => {
                setCreditBudgetUsd(300);
                onBudgetModeChange?.('trial-300-onetime');
              }}
            >
              $300 Trial
            </button>
          </div>
        </div>
        <div className="field">
          <span className="field-label">Query Anti-Pattern Toggles</span>
          <div className="row-wrap">
            <button
              type="button"
              className={`pill ${selectStar ? 'active' : ''}`}
              aria-pressed={selectStar}
              onClick={() => setSelectStar((prev) => !prev)}
            >
              {selectStar ? 'SELECT * (All 40 cols)' : `Projected (${selectedColumns}/40 cols)`}
            </button>
            <button
              type="button"
              className={`pill ${partitionFilterApplied ? 'active' : ''}`}
              aria-pressed={partitionFilterApplied}
              onClick={() => setPartitionFilterApplied((prev) => !prev)}
            >
              {partitionFilterApplied ? 'Partition Filter ON' : 'No Partition Filter'}
            </button>
          </div>
        </div>
        <div
          className={`field ${activeVarKey === 'Table_TB' ? 'formula-field-active' : ''}`}
          onMouseEnter={() => setActiveVarKey('Table_TB')}
          onMouseLeave={() => setActiveVarKey(null)}
          onFocus={() => setActiveVarKey('Table_TB')}
          onBlur={() => setActiveVarKey(null)}
        >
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
        <div
          className={`field ${activeVarKey === 'Queries' ? 'formula-field-active' : ''}`}
          onMouseEnter={() => setActiveVarKey('Queries')}
          onMouseLeave={() => setActiveVarKey(null)}
          onFocus={() => setActiveVarKey('Queries')}
          onBlur={() => setActiveVarKey(null)}
        >
          <label className="field-label" htmlFor="bq-qpd">
            Analytical Queries / Day: {queriesPerDay} ({queriesPerDay * 30}/mo)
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
        <div
          className={`field ${activeVarKey === 'Sel_Cols' ? 'formula-field-active' : ''}`}
          onMouseEnter={() => setActiveVarKey('Sel_Cols')}
          onMouseLeave={() => setActiveVarKey(null)}
          onFocus={() => setActiveVarKey('Sel_Cols')}
          onBlur={() => setActiveVarKey(null)}
        >
          <label className="field-label" htmlFor="bq-cols">
            Columns Selected: {selectStar ? '40 (SELECT *)' : `${selectedColumns} / 40`}
          </label>
          <input
            id="bq-cols"
            className="slider"
            type="range"
            min={1}
            max={40}
            value={selectedColumns}
            disabled={selectStar}
            onChange={(e) => setSelectedColumns(Number(e.target.value))}
          />
        </div>
        <div
          className={`field ${activeVarKey === 'Part_Days' ? 'formula-field-active' : ''}`}
          onMouseEnter={() => setActiveVarKey('Part_Days')}
          onMouseLeave={() => setActiveVarKey(null)}
          onFocus={() => setActiveVarKey('Part_Days')}
          onBlur={() => setActiveVarKey(null)}
        >
          <label className="field-label" htmlFor="bq-part-days">
            Partition Days Queried: {partitionFilterApplied ? `${partitionDaysQueried} / 365d` : '365 / 365d'}
          </label>
          <input
            id="bq-part-days"
            className="slider"
            type="range"
            min={1}
            max={365}
            value={partitionDaysQueried}
            disabled={!partitionFilterApplied}
            onChange={(e) => setPartitionDaysQueried(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg
          viewBox="0 0 560 215"
          role="img"
          aria-label="BigQuery Full Scan versus Partitioned and Column-Pruned cost comparison"
        >
          <text x="16" y="24" fill="#eef2f8" fontSize="13" fontWeight="700">
            Monthly BigQuery Scan Volume ($6.25/TiB after {res.freeTierTb} TiB Free Tier)
          </text>

          <text x="16" y="56" fill="#fca5a5" fontSize="11.5" fontWeight="600">
            SELECT * Full Scan ({res.unoptimizedMonthlyTb.toFixed(1)} TiB/mo)
          </text>
          <rect x="16" y="64" width="380" height="24" rx="5" fill="#1e293b" />
          <rect
            x="16"
            y="64"
            width={naiveWidth}
            height="24"
            rx="5"
            fill="#ef4444"
            className="svg-bar-transition"
          />
          <text x="406" y="80" fill="#fecaca" fontSize="12" fontFamily="ui-monospace, monospace" fontWeight="700">
            ${res.unoptimizedMonthlyCostUsd.toFixed(0)}/mo
          </text>

          <text x="16" y="114" fill="#bbf7d0" fontSize="11.5" fontWeight="600">
            Active Query Plan ({res.monthlyScannedTb.toFixed(1)} TiB/mo, {res.billableTb.toFixed(1)} TiB billable)
          </text>
          <rect x="16" y="122" width="380" height="24" rx="5" fill="#1e293b" />
          <rect
            x="16"
            y="122"
            width={optWidth}
            height="24"
            rx="5"
            fill={res.budgetBurnPct > 100 ? '#eab308' : '#22c55e'}
            className="svg-bar-transition"
          />
          <text x="406" y="138" fill="#bbf7d0" fontSize="12" fontFamily="ui-monospace, monospace" fontWeight="700">
            ${res.monthlyCostUsd.toFixed(2)}/mo
          </text>

          <text x="16" y="174" fill="#b6c2d6" fontSize="11.5" fontWeight="600">
            ${res.creditBudgetUsd} {res.creditBudgetUsd === 10 ? 'GDP Monthly' : 'Trial'} Budget Burn ({res.budgetBurnPct.toFixed(1)}%)
          </text>
          <rect x="16" y="182" width="380" height="16" rx="8" fill="#111827" stroke="#394863" />
          <rect
            x="16"
            y="182"
            width={Math.max(4, Math.round((clampedBurnPct / 100) * 380))}
            height="16"
            rx="8"
            fill={res.budgetBurnPct >= 90 ? '#ef4444' : res.budgetBurnPct >= 50 ? '#eab308' : '#38bdf8'}
          />
          <text x="406" y="194" fill="#e2e8f0" fontSize="11.5" fontFamily="ui-monospace, monospace">
            {res.creditRunwayDays === null ? 'Within 1 TiB Free' : `${res.creditRunwayDays}d runway`}
          </text>
        </svg>

        <div className="formula-metrics">
          <div className="metric-card">
            <span className="metric-value">{res.savingsPct.toFixed(1)}%</span>
            <span className="metric-label">Scan Reduction</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{res.budgetBurnPct.toFixed(1)}%</span>
            <span className="metric-label">Of ${res.creditBudgetUsd} Budget</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">${res.monthlyCostUsd.toFixed(2)}</span>
            <span className="metric-label">Active / Month</span>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

interface KvPresetModel {
  id: 'qwen-7b' | 'llama-8b' | 'qwen-14b' | 'llama-70b';
  label: string;
  layers: number;
  queryHeads: number;
  kvHeads: number;
  headDim: number;
  weightsByPrecisionGb: Record<'FP16' | 'INT8' | 'Q4_K_M', number>;
}

const KV_MODEL_PRESETS: KvPresetModel[] = [
  {
    id: 'qwen-7b',
    label: 'Qwen2.5 7B (GQA 4)',
    layers: 28,
    queryHeads: 28,
    kvHeads: 4,
    headDim: 128,
    weightsByPrecisionGb: { FP16: 15.2, INT8: 8.1, Q4_K_M: 4.7 },
  },
  {
    id: 'llama-8b',
    label: 'Llama-3 8B (GQA 8)',
    layers: 32,
    queryHeads: 32,
    kvHeads: 8,
    headDim: 128,
    weightsByPrecisionGb: { FP16: 16.0, INT8: 8.5, Q4_K_M: 4.9 },
  },
  {
    id: 'qwen-14b',
    label: 'Qwen2.5 14B (GQA 8)',
    layers: 48,
    queryHeads: 40,
    kvHeads: 8,
    headDim: 128,
    weightsByPrecisionGb: { FP16: 29.4, INT8: 15.4, Q4_K_M: 9.0 },
  },
  {
    id: 'llama-70b',
    label: 'Llama-3 70B (GQA 8)',
    layers: 80,
    queryHeads: 64,
    kvHeads: 8,
    headDim: 128,
    weightsByPrecisionGb: { FP16: 140.0, INT8: 72.0, Q4_K_M: 41.0 },
  },
];

function KvCacheMemoryVisualizer() {
  const [presetId, setPresetId] = useState<KvPresetModel['id']>('llama-8b');
  const [precision, setPrecision] = useState<'FP16' | 'INT8' | 'Q4_K_M'>('Q4_K_M');
  const [kvDtypeBytes, setKvDtypeBytes] = useState<1 | 2>(2);
  const [contextLen, setContextLen] = useState(8192);
  const [batchSize, setBatchSize] = useState(2);
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const preset = KV_MODEL_PRESETS.find((p) => p.id === presetId) ?? KV_MODEL_PRESETS[1];
  const modelWeightsGb = preset.weightsByPrecisionGb[precision];

  const res = useMemo(() => {
    const kvInput: KvCacheInput & { queryHeads?: number } = {
      layers: preset.layers,
      kvHeads: preset.kvHeads,
      queryHeads: preset.queryHeads,
      headDim: preset.headDim,
      contextLength: contextLen,
      batchSize,
      kvDtypeBytes,
      targetGpuVramGb: 24,
      modelWeightsGb,
    };
    return calcKvCacheMemory(kvInput);
  }, [preset, contextLen, batchSize, kvDtypeBytes, modelWeightsGb]);

  const maxScaleGb = Math.max(32, Math.ceil(res.totalVramGb * 1.15));
  const barX = 18;
  const barW = 500;
  const toPx = (gb: number) => Math.round((gb / maxScaleGb) * barW);
  const wPx = toPx(res.modelWeightsGb);
  const kvPx = toPx(res.totalKvGb);
  const ohPx = Math.max(4, toPx(res.cudaOverheadGb));
  const rtxPx = barX + toPx(8);
  const l4Px = barX + toPx(24);
  const fitsColabL4_22_5Gb = res.totalVramGb <= 22.5;
  const fitsColabA100_40Gb = res.totalVramGb <= 40;
  const fitsColabA100_80Gb = res.totalVramGb <= 80;

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['kv-cache-memory']}
        bindings={{
          Layers: { value: preset.layers },
          KV_Heads: { value: preset.kvHeads },
          Head_Dim: { value: preset.headDim },
          Context_Len: { value: contextLen, display: contextLen.toLocaleString() },
          Batch: { value: batchSize },
          Bytes_Per_Elem: { value: kvDtypeBytes },
        }}
        resultLabel={`KV = ${res.totalKvGb.toFixed(2)} GB (Total ${res.totalVramGb.toFixed(2)} GB)`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div
            className={`field ${
              activeVarKey === 'Layers' || activeVarKey === 'KV_Heads' || activeVarKey === 'Head_Dim'
                ? 'formula-field-active'
                : ''
            }`}
            onMouseEnter={() => setActiveVarKey('KV_Heads')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('KV_Heads')}
            onBlur={() => setActiveVarKey(null)}
          >
            <span className="field-label">Transformer Architecture Preset</span>
            <div className="row-wrap" role="group" aria-label="Transformer Architecture Preset">
              {KV_MODEL_PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={presetId === item.id}
                  className={`pill ${presetId === item.id ? 'active' : ''}`}
                  onClick={() => setPresetId(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div
            className={`field ${activeVarKey === 'Bytes_Per_Elem' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Bytes_Per_Elem')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Bytes_Per_Elem')}
            onBlur={() => setActiveVarKey(null)}
          >
            <span className="field-label">Weight Precision &amp; KV Cache Dtype</span>
            <div className="row-wrap" role="group" aria-label="Weight Precision and KV Cache Dtype">
              {(['FP16', 'INT8', 'Q4_K_M'] as const).map((prec) => (
                <button
                  key={prec}
                  type="button"
                  aria-pressed={precision === prec}
                  className={`pill ${precision === prec ? 'active' : ''}`}
                  onClick={() => setPrecision(prec)}
                >
                  {prec}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={kvDtypeBytes === 2}
                className={`pill ${kvDtypeBytes === 2 ? 'active' : ''}`}
                onClick={() => setKvDtypeBytes(2)}
              >
                KV FP16 (2B)
              </button>
              <button
                type="button"
                aria-pressed={kvDtypeBytes === 1}
                className={`pill ${kvDtypeBytes === 1 ? 'active' : ''}`}
                onClick={() => setKvDtypeBytes(1)}
              >
                KV FP8 (1B)
              </button>
            </div>
          </div>
          <div
            className={`field ${activeVarKey === 'Context_Len' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Context_Len')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Context_Len')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="kv-ctx">
              Context Window: {contextLen.toLocaleString()} tokens ({res.kvPerSequenceMb} MiB/seq)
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
          <div
            className={`field ${activeVarKey === 'Batch' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Batch')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Batch')}
            onBlur={() => setActiveVarKey(null)}
          >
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
        <svg
          viewBox="0 0 560 195"
          role="img"
          aria-label="Model Weights plus exact GQA KV Cache VRAM Footprint versus 8 GiB RTX 4070 and 24 GiB L4"
        >
          <text x="18" y="24" fill="#eef2f8" fontSize="13" fontWeight="700">
            Total VRAM: {res.totalVramGb.toFixed(2)} GiB (2 x {preset.layers}L x {preset.kvHeads}kv / {preset.queryHeads}q x {preset.headDim}d)
          </text>

          <rect x={barX} y="66" width={barW} height="38" rx="6" fill="#111827" stroke="#283246" />
          <rect x={barX} y="66" width={wPx} height="38" rx="4" fill="#38bdf8" />
          <rect x={barX + wPx} y="66" width={kvPx} height="38" fill="#f97316" />
          <rect x={barX + wPx + kvPx} y="66" width={ohPx} height="38" rx="3" fill="#a855f7" />

          {/* 8 GiB RTX 4070 ceiling */}
          <line x1={rtxPx} y1="42" x2={rtxPx} y2="128" stroke="#eab308" strokeWidth="2" strokeDasharray="4 3" />
          <text
            x={Math.max(50, Math.min(510, rtxPx))}
            y="38"
            textAnchor="middle"
            fill="#fef08a"
            fontSize="10.5"
            fontFamily="ui-monospace, monospace"
          >
            8 GiB RTX 4070
          </text>

          {/* 24 GiB Vertex L4 ceiling */}
          <line x1={l4Px} y1="42" x2={l4Px} y2="128" stroke="#22c55e" strokeWidth="2" strokeDasharray="4 3" />
          <text
            x={Math.max(54, Math.min(506, l4Px))}
            y={l4Px - rtxPx < 96 ? '139' : '38'}
            textAnchor="middle"
            fill="#bbf7d0"
            fontSize="10.5"
            fontFamily="ui-monospace, monospace"
          >
            24 GiB Vertex L4
          </text>

          {/* Legend */}
          <rect x="18" y="148" width="12" height="12" rx="3" fill="#38bdf8" />
          <text x="36" y="158" fill="#cbd5e1" fontSize="11.5">
            Weights: {res.modelWeightsGb} GiB
          </text>

          <rect x="175" y="148" width="12" height="12" rx="3" fill="#f97316" />
          <text x="193" y="158" fill="#cbd5e1" fontSize="11.5">
            KV Cache: {res.totalKvGb} GiB
          </text>

          <rect x="342" y="148" width="12" height="12" rx="3" fill="#a855f7" />
          <text x="360" y="158" fill="#cbd5e1" fontSize="11.5">
            CUDA Overhead: {res.cudaOverheadGb} GiB
          </text>
        </svg>

        <div className="row-wrap">
          <span className={`badge ${res.fitsRtx4070_8Gb ? 'badge-ok' : 'badge-err'}`}>
            <span>RTX 4070 (8 GiB):</span>
            {res.fitsRtx4070_8Gb ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{res.fitsRtx4070_8Gb ? 'Fits' : 'OOM'}</span>
          </span>
          <span className={`badge ${res.fitsVertexL4_24Gb ? 'badge-ok' : 'badge-err'}`}>
            <span>Vertex AI L4 (24 GiB):</span>
            {res.fitsVertexL4_24Gb ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{res.fitsVertexL4_24Gb ? 'Fits' : 'OOM'}</span>
          </span>
          <span className={`badge ${fitsColabL4_22_5Gb ? 'badge-ok' : 'badge-err'}`}>
            <span>Colab L4 (22.5 GiB, ~1.6 CU/hr):</span>
            {fitsColabL4_22_5Gb ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{fitsColabL4_22_5Gb ? 'Fits' : 'OOM'}</span>
          </span>
          <span className={`badge ${fitsColabA100_40Gb ? 'badge-ok' : 'badge-err'}`}>
            <span>Colab A100 (40 GiB, ~5.3 CU/hr):</span>
            {fitsColabA100_40Gb ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{fitsColabA100_40Gb ? 'Fits' : 'OOM'}</span>
          </span>
          <span className={`badge ${fitsColabA100_80Gb ? 'badge-ok' : 'badge-err'}`}>
            <span>Colab A100 (80 GiB, ~7.5 CU/hr):</span>
            {fitsColabA100_80Gb ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{fitsColabA100_80Gb ? 'Fits' : 'OOM'}</span>
          </span>
          <span className="badge badge-accent">
            GQA + KV Savings vs MHA: {res.gqaSavingsPct}%
          </span>
          <span className="badge">
            Max Seqs on L4: {res.maxSequencesInTargetGpu}
          </span>
        </div>
      </div>
      </div>
    </div>
  );
}

function LittlesLawQueueVisualizer() {
  const [arrivalRatePerSec, setArrivalRatePerSec] = useState(140);
  const [serviceTimeMs, setServiceTimeMs] = useState(25);
  const [workerCount, setWorkerCount] = useState(5);
  const [batchSize, setBatchSize] = useState(4);
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const res = useMemo(
    () =>
      calcLittlesLawQueue({
        arrivalRatePerSec,
        serviceTimeMs,
        workerCount,
        microBatchSize: batchSize,
      }),
    [arrivalRatePerSec, serviceTimeMs, workerCount, batchSize],
  );

  const plotLeft = 48;
  const plotRight = 532;
  const plotTop = 28;
  const plotBottom = 176;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;
  const maxLatencyChart = Math.max(280, Math.round(serviceTimeMs * 10));

  const curvePoints = useMemo(() => {
    const pts: string[] = [];
    for (let i = 2; i <= 96; i += 2) {
      const r = i / 100;
      const sample = calcLittlesLawQueue({
        arrivalRatePerSec: res.totalCapacityPerSec * r,
        serviceTimeMs,
        workerCount,
        microBatchSize: batchSize,
      });
      const ms = Math.min(maxLatencyChart, sample.totalWaitMs ?? maxLatencyChart);
      const x = plotLeft + r * plotW;
      const y = plotBottom - (ms / maxLatencyChart) * plotH;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts;
  }, [res.totalCapacityPerSec, serviceTimeMs, workerCount, batchSize, maxLatencyChart, plotW, plotH]);

  const clampedRho = Math.min(0.98, res.utilizationRho);
  const markerX = plotLeft + clampedRho * plotW;
  const markerWaitMs =
    res.isUnstable || res.totalWaitMs === null
      ? maxLatencyChart
      : Math.min(maxLatencyChart, res.totalWaitMs);
  const markerY = plotBottom - (markerWaitMs / maxLatencyChart) * plotH;
  const dangerX = plotLeft + 0.8 * plotW;

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['littles-law-queue']}
        bindings={{
          lambda: { value: arrivalRatePerSec },
          Workers: { value: workerCount },
          Worker_Rate: {
            value: res.singleWorkerCapacityPerSec,
            display: res.singleWorkerCapacityPerSec.toFixed(1),
          },
          W:
            res.totalWaitMs === null
              ? { value: 'inf', display: 'inf' }
              : {
                  value: Number((res.totalWaitMs / 1000).toFixed(3)),
                  display: (res.totalWaitMs / 1000).toFixed(3),
                },
        }}
        resultLabel={
          res.isUnstable || res.wipItemsL === null
            ? `rho = ${(res.utilizationRho * 100).toFixed(0)}% | UNSTABLE (+${res.lagGrowthPerSec}/s)`
            : `rho = ${(res.utilizationRho * 100).toFixed(0)}% | L = ${res.wipItemsL.toFixed(1)} items`
        }
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div
            className={`field ${activeVarKey === 'lambda' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('lambda')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('lambda')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="ll-lambda">
              Arrival Rate (lambda): {arrivalRatePerSec} req/s
            </label>
            <input
              id="ll-lambda"
              className="slider"
              type="range"
              min={10}
              max={480}
              step={10}
              value={arrivalRatePerSec}
              onChange={(e) => setArrivalRatePerSec(Number(e.target.value))}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'Worker_Rate' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Worker_Rate')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Worker_Rate')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="ll-svc">
              Service Time per Item (W_svc): {serviceTimeMs} ms
            </label>
            <input
              id="ll-svc"
              className="slider"
              type="range"
              min={5}
              max={100}
              step={5}
              value={serviceTimeMs}
              onChange={(e) => setServiceTimeMs(Number(e.target.value))}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'Workers' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Workers')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Workers')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="ll-workers">
              Consumer Workers: {workerCount} (cap {res.totalCapacityPerSec} req/s)
            </label>
            <input
              id="ll-workers"
              className="slider"
              type="range"
              min={1}
              max={12}
              value={workerCount}
              onChange={(e) => setWorkerCount(Number(e.target.value))}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'W' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('W')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('W')}
            onBlur={() => setActiveVarKey(null)}
          >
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
        <svg
          viewBox="0 0 560 210"
          role="img"
          aria-label="M/M/1 queueing latency elbow and Little's Law queue depth"
        >
          <rect
            x={dangerX}
            y={plotTop}
            width={plotRight - dangerX}
            height={plotH}
            fill="rgba(239,68,68,0.12)"
          />
          <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="#475569" strokeWidth="1.2" />
          <line x1={plotLeft} y1={plotTop} x2={plotLeft} y2={plotBottom} stroke="#475569" strokeWidth="1.2" />

          <line x1={dangerX} y1={plotTop} x2={dangerX} y2={plotBottom} stroke="#ef4444" strokeDasharray="4 4" />
          <text x={plotRight - 4} y={plotTop + 28} textAnchor="end" fill="#fca5a5" fontSize="10.5">
            80%+ Saturation Elbow
          </text>

          <polyline fill="none" stroke="#38bdf8" strokeWidth="2.6" points={curvePoints.join(' ')} />

          <line x1={markerX} y1={plotTop} x2={markerX} y2={plotBottom} stroke="#f97316" strokeDasharray="3 3" />
          <circle
            cx={markerX}
            cy={markerY}
            r="6"
            fill={res.isUnstable ? '#ef4444' : '#f97316'}
            stroke="#0b0e14"
            strokeWidth="2"
          />

          <text x={plotLeft} y="196" fill="#94a3b8" fontSize="10.5">0% Util</text>
          <text x={plotRight - 52} y="196" fill="#94a3b8" fontSize="10.5">100% Util</text>
          <text x={plotLeft + 8} y={plotTop + 14} fill="#eef2f8" fontSize="12" fontWeight="700">
            rho = {(res.utilizationRho * 100).toFixed(0)}% |{' '}
            {res.isUnstable || res.wipItemsL === null
              ? `UNSTABLE (+${res.lagGrowthPerSec}/s lag)`
              : `L = ${res.wipItemsL.toFixed(1)} in-flight`}
          </text>
        </svg>

        <div className="formula-metrics">
          <div className="metric-card">
            <span className="metric-value">{(res.utilizationRho * 100).toFixed(0)}%</span>
            <span className="metric-label">Utilization (rho)</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">
              {res.totalWaitMs === null ? 'Unbounded' : `${res.totalWaitMs.toFixed(1)} ms`}
            </span>
            <span className="metric-label">Mean Wait W (incl. {res.batchWaitMs}ms batch)</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">
              {res.wipItemsL === null ? `+${res.lagGrowthPerSec}/s` : res.wipItemsL.toFixed(1)}
            </span>
            <span className="metric-label">
              {res.isUnstable
                ? `Lag Growth (Need >= ${res.recommendedWorkers} workers)`
                : 'In-Flight WIP (L)'}
            </span>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

function PrThresholdMatrixVisualizer() {
  const [threshold, setThreshold] = useState(0.5);
  const [positiveRatePct, setPositiveRatePct] = useState(2);
  const [fpCostUsd, setFpCostUsd] = useState(5);
  const [fnCostUsd, setFnCostUsd] = useState(120);
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const res = useMemo(
    () =>
      calcPrThresholdMatrix({
        totalSamples: 10_000,
        positiveRatePct,
        threshold,
        falsePositiveCostUsd: fpCostUsd,
        falseNegativeCostUsd: fnCostUsd,
      }),
    [positiveRatePct, threshold, fpCostUsd, fnCostUsd],
  );

  const accuracyPct = res.accuracy * 100;
  const precisionPct = res.precision * 100;
  const recallPct = res.recall * 100;
  const f1Pct = res.f1 * 100;

  const bars = [
    {
      label: 'Accuracy',
      value: accuracyPct,
      color: res.accuracyTrapTriggered ? '#eab308' : '#38bdf8',
    },
    { label: 'Precision', value: precisionPct, color: '#a855f7' },
    { label: 'Recall', value: recallPct, color: '#22c55e' },
    { label: 'F1 Score', value: f1Pct, color: '#f97316' },
  ];

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['pr-threshold-matrix']}
        bindings={{
          P: { value: res.precision, display: res.precision.toFixed(3) },
          R: { value: res.recall, display: res.recall.toFixed(3) },
          FP: { value: res.fp },
          Cost_FP: { value: fpCostUsd },
          FN: { value: res.fn },
          Cost_FN: { value: fnCostUsd },
        }}
        resultLabel={`F1 = ${f1Pct.toFixed(1)}% | Cost = $${res.expectedCostUsd.toLocaleString()}`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div
            className={`field ${
              activeVarKey === 'P' || activeVarKey === 'R' ? 'formula-field-active' : ''
            }`}
            onMouseEnter={() => setActiveVarKey('P')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('P')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="pr-thresh">
              Decision Threshold: {res.threshold.toFixed(2)}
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
          <div
            className={`field ${activeVarKey === 'R' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('R')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('R')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="pr-base-rate">
              Positive Base Rate (Fraud / Defect): {positiveRatePct}%
            </label>
            <input
              id="pr-base-rate"
              className="slider"
              type="range"
              min={0.5}
              max={25}
              step={0.5}
              value={positiveRatePct}
              onChange={(e) => setPositiveRatePct(Number(e.target.value))}
            />
          </div>
          <div className="grid-2">
            <div
              className={`field ${activeVarKey === 'Cost_FP' ? 'formula-field-active' : ''}`}
              onMouseEnter={() => setActiveVarKey('Cost_FP')}
              onMouseLeave={() => setActiveVarKey(null)}
              onFocus={() => setActiveVarKey('Cost_FP')}
              onBlur={() => setActiveVarKey(null)}
            >
              <label className="field-label" htmlFor="pr-fp-cost">
                FP Cost: ${fpCostUsd}
              </label>
              <input
                id="pr-fp-cost"
                className="slider"
                type="range"
                min={1}
                max={50}
                value={fpCostUsd}
                onChange={(e) => setFpCostUsd(Number(e.target.value))}
              />
            </div>
            <div
              className={`field ${activeVarKey === 'Cost_FN' ? 'formula-field-active' : ''}`}
              onMouseEnter={() => setActiveVarKey('Cost_FN')}
              onMouseLeave={() => setActiveVarKey(null)}
              onFocus={() => setActiveVarKey('Cost_FN')}
              onBlur={() => setActiveVarKey(null)}
            >
              <label className="field-label" htmlFor="pr-fn-cost">
                FN Cost: ${fnCostUsd}
              </label>
              <input
                id="pr-fn-cost"
                className="slider"
                type="range"
                min={10}
                max={500}
                step={10}
                value={fnCostUsd}
                onChange={(e) => setFnCostUsd(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="confusion-grid">
            <div className="slot-box free">
              <strong>TP: {res.tp}</strong>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Caught positives</div>
            </div>
            <div
              className={`slot-box occupied ${activeVarKey === 'FP' ? 'formula-field-active' : ''}`}
              onMouseEnter={() => setActiveVarKey('FP')}
              onMouseLeave={() => setActiveVarKey(null)}
            >
              <strong>FP: {res.fp}</strong>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>False alarms</div>
            </div>
            <div
              className={`slot-box ${activeVarKey === 'FN' ? 'formula-field-active' : ''}`}
              style={{ borderColor: 'var(--warn)', background: 'var(--warn-soft)' }}
              onMouseEnter={() => setActiveVarKey('FN')}
              onMouseLeave={() => setActiveVarKey(null)}
            >
              <strong>FN: {res.fn}</strong>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Missed incidents</div>
            </div>
            <div className="slot-box">
              <strong>TN: {res.tn}</strong>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Clean negatives</div>
            </div>
          </div>
        </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 190" role="img" aria-label="Precision Recall Accuracy F1 bar comparison">
          <text x="16" y="24" fill="#eef2f8" fontSize="13" fontWeight="700">
            Threshold Trade-Off (10,000 Events, {res.positives} positives) | Total Cost (10k events): ${res.expectedCostUsd.toLocaleString()}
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

        {res.accuracyTrapTriggered && (
          <div className="callout callout-warn">
            <strong>Accuracy Trap Triggered:</strong> Accuracy looks healthy ({accuracyPct.toFixed(1)}%)
            near the always-negative baseline ({(res.alwaysNegativeAccuracy * 100).toFixed(1)}%), while
            Recall dropped to {recallPct.toFixed(1)}%! Tune threshold with PR-AUC &amp; asymmetric cost.
          </div>
        )}
      </div>
      </div>
    </div>
  );
}

function SparkShuffleSkewVisualizer() {
  const [datasetGb, setDatasetGb] = useState(32);
  const [partitions, setPartitions] = useState(12);
  const [skewFactor, setSkewFactor] = useState(12);
  const [combineMode, setCombineMode] = useState<'groupByKey' | 'reduceByKey'>('groupByKey');
  const [saltBuckets, setSaltBuckets] = useState(1);
  const [executorRamGb, setExecutorRamGb] = useState(8);
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const res = useMemo(
    () =>
      calcSparkShuffleSkew({
        datasetGb,
        partitions,
        skewFactor,
        combineMode,
        saltBuckets,
        executorRamGb,
      }),
    [datasetGb, partitions, skewFactor, combineMode, saltBuckets, executorRamGb],
  );

  const maxMb = Math.max(1, res.maxPartitionMb);
  const chartX = 36;
  const chartW = 500;
  const chartBottom = 166;
  const chartTop = 34;
  const chartH = chartBottom - chartTop;
  const slotW = chartW / Math.max(1, res.partitionSizesMb.length);
  const medianY = chartBottom - (res.medianPartitionMb / maxMb) * chartH;

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['spark-shuffle-skew']}
        bindings={{
          Shuffle_GB: { value: res.shuffleGb, display: res.shuffleGb.toFixed(1) },
          Skew: { value: skewFactor },
          Partitions: { value: partitions },
          Salt: { value: saltBuckets },
        }}
        resultLabel={`Max Task = ${(res.maxPartitionMb / 1024).toFixed(2)} GB (${res.stragglerSlowdownX.toFixed(1)}x skew)`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div
            className={`field ${activeVarKey === 'Shuffle_GB' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Shuffle_GB')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Shuffle_GB')}
            onBlur={() => setActiveVarKey(null)}
          >
            <span className="field-label">Aggregation Strategy</span>
            <div className="mode-switch" role="group" aria-label="Spark Aggregation Strategy">
              <button
                type="button"
                aria-pressed={combineMode === 'groupByKey'}
                className={`mode-btn ${combineMode === 'groupByKey' ? 'active' : ''}`}
                onClick={() => setCombineMode('groupByKey')}
              >
                groupByKey
              </button>
              <button
                type="button"
                aria-pressed={combineMode === 'reduceByKey'}
                className={`mode-btn ${combineMode === 'reduceByKey' ? 'active' : ''}`}
                onClick={() => setCombineMode('reduceByKey')}
              >
                reduceByKey (Map Combine)
              </button>
            </div>
          </div>
          <div
            className={`field ${activeVarKey === 'Shuffle_GB' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Shuffle_GB')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Shuffle_GB')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="spark-dataset">
              Input Dataset Size: {datasetGb} GB ({res.shuffleGb} GB shuffled)
            </label>
            <input
              id="spark-dataset"
              className="slider"
              type="range"
              min={4}
              max={128}
              step={4}
              value={datasetGb}
              onChange={(e) => setDatasetGb(Number(e.target.value))}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'Partitions' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Partitions')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Partitions')}
            onBlur={() => setActiveVarKey(null)}
          >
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
          <div
            className={`field ${activeVarKey === 'Skew' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Skew')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Skew')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="spark-hot">
              Hot-Key Skew Multiplier: {skewFactor}x
            </label>
            <input
              id="spark-hot"
              className="slider"
              type="range"
              min={1}
              max={30}
              step={1}
              value={skewFactor}
              onChange={(e) => setSkewFactor(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="spark-ram">
              Executor RAM: {executorRamGb} GB
            </label>
            <input
              id="spark-ram"
              className="slider"
              type="range"
              min={2}
              max={32}
              step={2}
              value={executorRamGb}
              onChange={(e) => setExecutorRamGb(Number(e.target.value))}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'Salt' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Salt')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Salt')}
            onBlur={() => setActiveVarKey(null)}
          >
            <span className="field-label">Key Salting Factor (N sub-keys)</span>
            <div className="row-wrap" role="group" aria-label="Key Salting Factor">
              {[1, 2, 4, 8].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={saltBuckets === s}
                  className={`pill ${saltBuckets === s ? 'active' : ''}`}
                  onClick={() => setSaltBuckets(s)}
                >
                  {s === 1 ? 'No Salt (1x)' : `Salt ${s}x`}
                </button>
              ))}
            </div>
          </div>
        </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 205" role="img" aria-label="Spark shuffle partition size skew histogram">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Partition Shuffle Payload (Max Task = {res.maxPartitionMb.toFixed(0)} MB)
          </text>

          <line x1={chartX} y1={chartBottom} x2={chartX + chartW} y2={chartBottom} stroke="#475569" />
          {res.partitionSizesMb.map((sizeMb, idx) => {
            const barH = Math.max(6, (sizeMb / maxMb) * chartH);
            const x = chartX + idx * slotW + 2;
            const w = Math.max(6, slotW - 4);
            const y = chartBottom - barH;
            const isStraggler = sizeMb > res.medianPartitionMb * 1.8;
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
          <text
            x={chartX + chartW - 4}
            y={Math.max(chartTop + 10, medianY - 6)}
            textAnchor="end"
            fill="#bae6fd"
            fontSize="10.5"
          >
            Median: {res.medianPartitionMb.toFixed(0)} MB
          </text>
        </svg>

        <div className="row-wrap">
          <span
            className={`badge ${
              res.oomRisk === 'oom'
                ? 'badge-err'
                : res.oomRisk === 'spill'
                  ? 'badge-warn'
                  : 'badge-ok'
            }`}
          >
            {res.oomRisk === 'oom' ? (
              <>
                <AlertTriangleIcon size={12} />
                <span>OOM Risk (Spill {res.spillRiskMb.toFixed(0)} MB)</span>
              </>
            ) : res.oomRisk === 'spill' ? (
              <>
                <AlertTriangleIcon size={12} />
                <span>Disk Spill ({res.spillRiskMb.toFixed(0)} MB)</span>
              </>
            ) : (
              <>
                <CheckIcon size={12} />
                <span>Fits In Execution Memory</span>
              </>
            )}
          </span>
        </div>

        <div className="formula-metrics">
          <div className="metric-card">
            <span className="metric-value">{res.stragglerSlowdownX.toFixed(1)}x</span>
            <span className="metric-label">Max / Median Skew</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{res.maxPartitionMb.toFixed(0)} MB</span>
            <span className="metric-label">Max Partition</span>
          </div>
          <div className="metric-card">
            <span className="metric-value">{res.idleExecutorWastePct}%</span>
            <span className="metric-label">Idle Executor Waste</span>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

function RrfHybridFusionVisualizer() {
  const [rrfK, setRrfK] = useState(60);
  const [denseWeightPct, setDenseWeightPct] = useState(50);
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const res = useMemo(
    () =>
      calcRrfHybridFusion(
        DEFAULT_RRF_CANDIDATES,
        rrfK,
        denseWeightPct / 100,
        (100 - denseWeightPct) / 100,
      ),
    [rrfK, denseWeightPct],
  );

  const maxScore = Math.max(0.0001, res.maxRrfScore);
  const topDoc = res.rankings[0];

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['rrf-hybrid-fusion']}
        bindings={{
          w_dense: { value: res.denseWeight, display: res.denseWeight.toFixed(2) },
          w_lex: { value: res.lexicalWeight, display: res.lexicalWeight.toFixed(2) },
          k: { value: res.k },
          Rank_dense: { value: topDoc?.denseRank ?? 1 },
          Rank_lex: { value: topDoc?.lexicalRank ?? 1 },
        }}
        resultLabel={`#1 Score = ${(topDoc?.rrfScore ?? 0).toFixed(4)} (Spread ${res.scoreSpreadPct.toFixed(1)}%)`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div
            className={`field ${activeVarKey === 'k' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('k')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('k')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="rrf-k">
              RRF Smoothing Constant (k): {res.k}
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
          <div
            className={`field ${
              activeVarKey === 'w_dense' || activeVarKey === 'w_lex' ? 'formula-field-active' : ''
            }`}
            onMouseEnter={() => setActiveVarKey('w_dense')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('w_dense')}
            onBlur={() => setActiveVarKey(null)}
          >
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
            Formula: <code>score(d) = w_dense/(k + r_dense) + w_lex/(k + r_lex)</code>. Score spread:{' '}
            <strong>{res.scoreSpreadPct.toFixed(1)}%</strong>.
          </div>
        </div>

      <div className="formula-svg-box">
        <svg viewBox="0 0 560 195" role="img" aria-label="Reciprocal Rank Fusion combined ranking chart">
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Live Fused Rank Order (BM25 Exact Code + Dense Semantic)
          </text>
          {res.rankings.map((doc, idx) => {
            const y = 38 + idx * 36;
            const bm25W = Math.round((doc.lexicalContribution / maxScore) * 240);
            const denseW = Math.round((doc.denseContribution / maxScore) * 240);
            return (
              <g key={doc.id}>
                <text x="16" y={y + 15} fill="#eef2f8" fontSize="11.5" fontWeight="700">
                  #{doc.finalRank} {doc.label.slice(0, 29)}
                </text>
                <text x="16" y={y + 28} fill="#7b89a2" fontSize="10" fontFamily="ui-monospace, monospace">
                  BM25 r={doc.lexicalRank} | Dense r={doc.denseRank}
                </text>
                <rect x="242" y={y + 5} width="240" height="18" rx="4" fill="#1e293b" />
                <rect x="242" y={y + 5} width={bm25W} height="18" rx="3" fill="#f97316" />
                <rect x={242 + bm25W} y={y + 5} width={denseW} height="18" rx="3" fill="#38bdf8" />
                <text x="490" y={y + 18} fill="#cbd5e1" fontSize="11" fontFamily="ui-monospace, monospace">
                  {doc.rrfScore.toFixed(4)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      </div>
    </div>
  );
}

function StorageIoScanVisualizer() {
  const [datasetGb, setDatasetGb] = useState(48);
  const [colsSelected, setColsSelected] = useState(5);
  const [rowSelectivityPct, setRowSelectivityPct] = useState(15);
  const [availableRamGb, setAvailableRamGb] = useState(16);
  const [format, setFormat] = useState<'parquet' | 'csv'>('parquet');
  const [executionMode, setExecutionMode] = useState<'streaming' | 'eager'>('streaming');
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const scanResult = useMemo(
    () =>
      calcStorageIoScan({
        rawDatasetGb: datasetGb,
        format,
        totalColumns: 40,
        selectedColumns: colsSelected,
        predicateSelectivityPct: rowSelectivityPct,
        availableRamGb,
        executionMode,
      }),
    [datasetGb, format, colsSelected, rowSelectivityPct, availableRamGb, executionMode],
  );

  const colorByEngine: Record<string, string> = {
    pandas: '#ef4444',
    'polars-lazy': '#38bdf8',
    duckdb: '#22c55e',
    spark: '#a855f7',
  };

  const shortLabelByEngine: Record<string, string> = {
    pandas: 'Pandas (Eager)',
    'polars-lazy': executionMode === 'eager' ? 'Polars (.collect())' : 'Polars (Streaming)',
    duckdb: executionMode === 'eager' ? 'DuckDB (.fetchall())' : 'DuckDB (Vec)',
    spark: 'Spark (Cluster)',
  };

  const maxRam = Math.max(availableRamGb * 1.25, 36, ...scanResult.benchmarks.map((b) => b.peakRamGb));
  const ioBarX = 160;
  const ioBarW = 246;
  const ramCeilingX = ioBarX + Math.round((availableRamGb / maxRam) * ioBarW);
  const clampedCeilingLabelX = Math.max(ioBarX + 44, Math.min(504, ramCeilingX));

  const polarsBench = scanResult.benchmarks.find((b) => b.engine === 'polars-lazy');
  const duckdbBench = scanResult.benchmarks.find((b) => b.engine === 'duckdb');
  const eagerEngineOom =
    executionMode === 'eager' && Boolean(polarsBench?.willOom || duckdbBench?.willOom);
  const recommendedBench =
    scanResult.benchmarks.find((b) => b.engine === scanResult.recommendedEngine) ??
    scanResult.benchmarks[0];

  const oomEnginesList = scanResult.benchmarks
    .filter((b) => b.willOom)
    .map((b) => shortLabelByEngine[b.engine] ?? b.label);

  const compressionRatio = format === 'parquet' ? 0.25 : 1.0;
  const rowSelectivityRatio = rowSelectivityPct / 100;

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['storage-io-scan']}
        bindings={{
          Raw_GB: { value: datasetGb },
          Compression: { value: compressionRatio, display: compressionRatio.toFixed(2) },
          Cols_Sel: { value: colsSelected },
          Row_Selectivity: {
            value: Number(rowSelectivityRatio.toFixed(2)),
            display: rowSelectivityRatio.toFixed(2),
          },
        }}
        resultLabel={`Best Scan = ${recommendedBench.bytesScannedGb.toFixed(1)} GB (${recommendedBench.estimatedSeconds}s)`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div
            className={`field ${activeVarKey === 'Compression' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Compression')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Compression')}
            onBlur={() => setActiveVarKey(null)}
          >
            <span className="field-label">File Format</span>
            <div className="row-wrap" role="group" aria-label="File Format">
              {(['parquet', 'csv'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  aria-pressed={format === fmt}
                  className={`pill ${format === fmt ? 'active' : ''}`}
                  onClick={() => setFormat(fmt)}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Execution Mode (Polars / DuckDB)</span>
            <div className="row-wrap" role="group" aria-label="Execution Mode">
              <button
                type="button"
                aria-pressed={executionMode === 'streaming'}
                className={`pill ${executionMode === 'streaming' ? 'active' : ''}`}
                onClick={() => setExecutionMode('streaming')}
              >
                Streaming (engine=&quot;streaming&quot;)
              </button>
              <button
                type="button"
                aria-pressed={executionMode === 'eager'}
                className={`pill ${executionMode === 'eager' ? 'active' : ''}`}
                onClick={() => setExecutionMode('eager')}
              >
                Eager (.collect() OOM risk)
              </button>
            </div>
          </div>
          <div
            className={`field ${activeVarKey === 'Raw_GB' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Raw_GB')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Raw_GB')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="io-gb">
              Raw Dataset Size: {datasetGb} GB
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
            <label className="field-label" htmlFor="io-ram">
              Workstation RAM Limit: {availableRamGb} GB
            </label>
            <input
              id="io-ram"
              className="slider"
              type="range"
              min={8}
              max={64}
              step={8}
              value={availableRamGb}
              onChange={(e) => setAvailableRamGb(Number(e.target.value))}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'Cols_Sel' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Cols_Sel')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Cols_Sel')}
            onBlur={() => setActiveVarKey(null)}
          >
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
          <div
            className={`field ${activeVarKey === 'Row_Selectivity' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Row_Selectivity')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Row_Selectivity')}
            onBlur={() => setActiveVarKey(null)}
          >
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
        <svg
          viewBox="0 0 560 212"
          role="img"
          aria-label="Pandas, Polars, DuckDB, and Spark Peak RAM and Bytes Scanned comparison"
        >
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Peak RAM Footprint vs {availableRamGb} GB Workstation Ceiling ({executionMode})
          </text>
          <line
            x1={ramCeilingX}
            y1="32"
            x2={ramCeilingX}
            y2="182"
            stroke="#eab308"
            strokeDasharray="4 3"
            strokeWidth="1.6"
          />
          <text
            x={clampedCeilingLabelX}
            y="198"
            textAnchor="middle"
            fill="#fef08a"
            fontSize="10.5"
          >
            {availableRamGb} GB RAM Limit
          </text>

          {scanResult.benchmarks.map((eng, idx) => {
            const y = 42 + idx * 34;
            const w = Math.max(4, Math.min(ioBarW, Math.round((eng.peakRamGb / maxRam) * ioBarW)));
            const barFill = eng.willOom ? '#ef4444' : (colorByEngine[eng.engine] ?? '#38bdf8');
            return (
              <g key={eng.engine}>
                <text x="16" y={y + 16} fill="#cbd5e1" fontSize="11.5" fontWeight="600">
                  {shortLabelByEngine[eng.engine] ?? eng.label}
                </text>
                <rect x={ioBarX} y={y + 2} width={ioBarW} height="20" rx="5" fill="#1e293b" />
                <rect x={ioBarX} y={y + 2} width={w} height="20" rx="5" fill={barFill} />
                <text
                  x={ioBarX + ioBarW + 8}
                  y={y + 16}
                  fill={eng.willOom ? '#fecaca' : '#eef2f8'}
                  fontSize="10.5"
                  fontFamily="ui-monospace, monospace"
                >
                  {eng.peakRamGb.toFixed(1)}G / {eng.bytesScannedGb.toFixed(1)}G
                  {eng.willOom ? ' OOM' : ''}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="row-wrap">
          {eagerEngineOom ? (
            <span className="badge badge-err">
              <AlertTriangleIcon size={12} />
              <span>
                OOM Risk (Exit 137): Eager mode exceeds {availableRamGb} GB RAM
              </span>
            </span>
          ) : oomEnginesList.length > 0 ? (
            <span className="badge badge-warn">
              <AlertTriangleIcon size={12} />
              <span>OOM Exceeds {availableRamGb} GB: {oomEnginesList.join(', ')}</span>
            </span>
          ) : (
            <span className="badge badge-ok">
              <CheckIcon size={12} />
              <span>All Engines Within {availableRamGb} GB RAM</span>
            </span>
          )}
          <span className="badge badge-accent">
            Recommended: {recommendedBench.label}
          </span>
          {format === 'parquet' && (
            <span className="badge">
              Parquet vs CSV Speedup: {scanResult.parquetSpeedupVsCsv}x
            </span>
          )}
        </div>

        <div className={`callout ${eagerEngineOom ? 'callout-err' : 'callout-ok'}`}>
          {eagerEngineOom ? (
            polarsBench?.willOom && duckdbBench?.willOom ? (
              <>
                <strong>OOMKilled (Exit 137) &mdash; Eager Materialization Trap:</strong> Polars{' '}
                <code>.collect()</code> materializes {polarsBench.peakRamGb.toFixed(1)} GB against
                your {availableRamGb} GB ceiling without streaming (keep the plan lazy and use{' '}
                <code>engine=&quot;streaming&quot;</code>), while DuckDB{' '}
                <code>.fetchall()</code> still applies Parquet projection/predicate pushdown (
                {duckdbBench.bytesScannedGb.toFixed(1)} GB scanned) but inflates result rows into{' '}
                {duckdbBench.peakRamGb.toFixed(1)} GB of Python tuples (stream out via{' '}
                <code>COPY ... TO</code> or <code>.fetch_record_batch()</code>).
              </>
            ) : polarsBench?.willOom ? (
              <>
                <strong>OOMKilled (Exit 137) &mdash; Polars Eager Materialization Trap:</strong>{' '}
                Polars <code>.collect()</code> materializes {polarsBench.peakRamGb.toFixed(1)} GB
                against your {availableRamGb} GB ceiling because eager materialization buffers full
                intermediates in RAM instead of streaming chunked batches. Keep the plan lazy and
                sink or stream via <code>engine=&quot;streaming&quot;</code>.
              </>
            ) : (
              <>
                <strong>OOMKilled (Exit 137) &mdash; DuckDB Python Materialization Trap:</strong>{' '}
                DuckDB <code>.fetchall()</code> materializes{' '}
                {duckdbBench?.peakRamGb.toFixed(1)} GB against your {availableRamGb} GB ceiling
                &mdash; Parquet projection/predicate pushdown still runs inside DuckDB (
                {duckdbBench?.bytesScannedGb.toFixed(1)} GB scanned), but pulling rows into Python
                tuples OOMs the host heap. Stream results via <code>COPY ... TO</code> or{' '}
                <code>.fetch_record_batch()</code>.
              </>
            )
          ) : (
            <>
              <strong>Engine Selection:</strong> {recommendedBench.label} ({recommendedBench.estimatedSeconds}s
              est., {recommendedBench.peakRamGb.toFixed(1)} GB peak RAM) &mdash; {recommendedBench.note}
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

function K8sPodSizingVisualizer() {
  const [cpuRequestMillicores, setCpuRequestMillicores] = useState(500);
  const [cpuLimitMillicores, setCpuLimitMillicores] = useState(1000);
  const [memoryRequestMiB, setMemoryRequestMiB] = useState(512);
  const [memoryLimitMiB, setMemoryLimitMiB] = useState(1024);
  const [peakAppMemoryMiB, setPeakAppMemoryMiB] = useState(768);
  const [currentCpuUtilizationPct, setCurrentCpuUtilizationPct] = useState(140);
  const [gkeTier, setGkeTier] = useState<'autopilot' | 'standard'>('autopilot');
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

  const effectiveCpuLimit =
    cpuLimitMillicores > 0 ? Math.max(cpuRequestMillicores, cpuLimitMillicores) : 0;
  const effectiveMemLimit =
    memoryLimitMiB > 0 ? Math.max(memoryRequestMiB, memoryLimitMiB) : 0;

  const res = useMemo(
    () =>
      calcK8sPodSizing({
        cpuRequestMillicores,
        cpuLimitMillicores: effectiveCpuLimit,
        memoryRequestMiB,
        memoryLimitMiB: effectiveMemLimit,
        peakAppMemoryMiB,
        currentReplicas: 2,
        minReplicas: 2,
        maxReplicas: 12,
        currentCpuUtilizationPct,
        targetCpuUtilizationPct: 70,
        gkeTier,
        hoursPerDay: 24,
      }),
    [
      cpuRequestMillicores,
      effectiveCpuLimit,
      memoryRequestMiB,
      effectiveMemLimit,
      peakAppMemoryMiB,
      currentCpuUtilizationPct,
      gkeTier,
    ],
  );

  const hpaBlocked = res.hpaBlocked;
  const allNotes = useMemo(() => {
    const items = [...res.notes];
    if (hpaBlocked && !items.some((note) => note.toLowerCase().includes('hpa'))) {
      items.push(
        'HPA blocked (<unknown>): requests.cpu=0 prevents HorizontalPodAutoscaler from computing utilization percentage.',
      );
    }
    return items;
  }, [res.notes, hpaBlocked]);

  const scaleMax = Math.max(
    2048,
    res.effectiveMemoryRequestMiB,
    res.effectiveMemoryLimitMiB,
    peakAppMemoryMiB,
  ) * 1.1;
  const boxX = 36;
  const boxW = 480;
  const toX = (mb: number) => boxX + Math.round((mb / scaleMax) * boxW);
  const reqX = toX(res.effectiveMemoryRequestMiB);
  const limX = toX(res.effectiveMemoryLimitMiB);
  const rssW = Math.round((peakAppMemoryMiB / scaleMax) * boxW);

  return (
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['k8s-pod-sizing']}
        bindings={{
          CPU_Pct: { value: currentCpuUtilizationPct },
          Mem_Limit: {
            value: res.effectiveMemoryLimitMiB,
            display: res.effectiveMemoryLimitMiB > 0 ? String(res.effectiveMemoryLimitMiB) : 'Unset',
          },
          Peak_RAM: { value: peakAppMemoryMiB },
        }}
        resultLabel={`${hpaBlocked ? 'HPA Blocked' : `${res.desiredReplicas} pods`} | ${
          res.effectiveMemoryLimitMiB > 0
            ? `Headroom ${res.memoryHeadroomMiB >= 0 ? '+' : ''}${res.memoryHeadroomMiB} MiB`
            : 'Limit Unset'
        }`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
        <div className="field">
          <span className="field-label">GKE Cluster Mode</span>
          <div className="mode-switch" role="group" aria-label="GKE Cluster Tier">
            {(['autopilot', 'standard'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                aria-pressed={gkeTier === tier}
                className={`mode-btn ${gkeTier === tier ? 'active' : ''}`}
                onClick={() => setGkeTier(tier)}
              >
                {tier === 'autopilot' ? 'GKE Autopilot' : 'GKE Standard'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="k8s-cpu-req">
              CPU Request: {cpuRequestMillicores}m
            </label>
            <input
              id="k8s-cpu-req"
              className="slider"
              type="range"
              min={0}
              max={2000}
              step={250}
              value={cpuRequestMillicores}
              onChange={(e) => {
                const nextReq = Number(e.target.value);
                setCpuRequestMillicores(nextReq);
                if (cpuLimitMillicores > 0 && cpuLimitMillicores < nextReq) {
                  setCpuLimitMillicores(nextReq);
                }
              }}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="k8s-cpu-lim">
              CPU Limit: {effectiveCpuLimit === 0 ? 'Unset (0)' : `${effectiveCpuLimit}m`}
            </label>
            <input
              id="k8s-cpu-lim"
              className="slider"
              type="range"
              min={0}
              max={4000}
              step={250}
              value={effectiveCpuLimit}
              onChange={(e) => {
                const raw = Number(e.target.value);
                setCpuLimitMillicores(raw === 0 ? 0 : Math.max(cpuRequestMillicores, raw));
              }}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label className="field-label" htmlFor="k8s-req">
              Memory Request: {memoryRequestMiB} MiB
            </label>
            <input
              id="k8s-req"
              className="slider"
              type="range"
              min={0}
              max={3072}
              step={128}
              value={memoryRequestMiB}
              onChange={(e) => {
                const nextReq = Number(e.target.value);
                setMemoryRequestMiB(nextReq);
                if (memoryLimitMiB > 0 && memoryLimitMiB < nextReq) {
                  setMemoryLimitMiB(nextReq);
                }
              }}
            />
          </div>
          <div
            className={`field ${activeVarKey === 'Mem_Limit' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('Mem_Limit')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('Mem_Limit')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="k8s-lim">
              Memory Limit: {effectiveMemLimit === 0 ? 'Unset (0)' : `${effectiveMemLimit} MiB`}
            </label>
            <input
              id="k8s-lim"
              className="slider"
              type="range"
              min={0}
              max={4096}
              step={128}
              value={effectiveMemLimit}
              onChange={(e) => {
                const raw = Number(e.target.value);
                setMemoryLimitMiB(raw === 0 ? 0 : Math.max(memoryRequestMiB, raw));
              }}
            />
          </div>
        </div>

        <div
          className={`field ${activeVarKey === 'Peak_RAM' ? 'formula-field-active' : ''}`}
          onMouseEnter={() => setActiveVarKey('Peak_RAM')}
          onMouseLeave={() => setActiveVarKey(null)}
          onFocus={() => setActiveVarKey('Peak_RAM')}
          onBlur={() => setActiveVarKey(null)}
        >
          <label className="field-label" htmlFor="k8s-rss">
            Actual Peak RSS: {peakAppMemoryMiB} MiB
          </label>
          <input
            id="k8s-rss"
            className="slider"
            type="range"
            min={128}
            max={4096}
            step={64}
            value={peakAppMemoryMiB}
            onChange={(e) => setPeakAppMemoryMiB(Number(e.target.value))}
          />
        </div>
        <div
          className={`field ${activeVarKey === 'CPU_Pct' ? 'formula-field-active' : ''}`}
          onMouseEnter={() => setActiveVarKey('CPU_Pct')}
          onMouseLeave={() => setActiveVarKey(null)}
          onFocus={() => setActiveVarKey('CPU_Pct')}
          onBlur={() => setActiveVarKey(null)}
        >
          <label className="field-label" htmlFor="k8s-cpu-util">
            Current CPU Utilization (Target 70%): {currentCpuUtilizationPct}%
          </label>
          <input
            id="k8s-cpu-util"
            className="slider"
            type="range"
            min={10}
            max={300}
            step={10}
            value={currentCpuUtilizationPct}
            onChange={(e) => setCurrentCpuUtilizationPct(Number(e.target.value))}
          />
        </div>
      </div>

      <div className="formula-svg-box">
        <svg
          viewBox="0 0 560 205"
          role="img"
          aria-label="Kubernetes Pod Memory Request versus Limit, QoS Class, and OOMKilled Exit 137 Meter"
        >
          <text x="16" y="22" fill="#eef2f8" fontSize="13" fontWeight="700">
            Pod cgroup Sizing (QoS: {res.qosClass} | CPU {res.effectiveCpuRequestMillicores}m/{effectiveCpuLimit || 'inf'} | Mem {res.effectiveMemoryRequestMiB}/{res.effectiveMemoryLimitMiB || 'inf'} MiB)
          </text>

          <rect x={boxX} y="56" width={boxW} height="38" rx="6" fill="#111827" stroke="#283246" />
          {res.effectiveMemoryLimitMiB > 0 && (
            <rect
              x={limX}
              y="56"
              width={Math.max(0, boxX + boxW - limX)}
              height="38"
              fill="rgba(239,68,68,0.22)"
            />
          )}

          <rect
            x={boxX}
            y="63"
            width={Math.min(boxW, rssW)}
            height="24"
            rx="4"
            fill={
              res.oomKilledRisk
                ? '#ef4444'
                : res.effectiveMemoryRequestMiB > 0 && peakAppMemoryMiB > res.effectiveMemoryRequestMiB
                  ? '#eab308'
                  : '#22c55e'
            }
          />

          {res.effectiveMemoryRequestMiB > 0 && (
            <>
              <line x1={reqX} y1="42" x2={reqX} y2="108" stroke="#38bdf8" strokeWidth="2" strokeDasharray="4 3" />
              <text x={Math.max(72, Math.min(488, reqX))} y="38" textAnchor="middle" fill="#bae6fd" fontSize="12.5">
                Req {res.effectiveMemoryRequestMiB}M
              </text>
            </>
          )}

          {res.effectiveMemoryLimitMiB > 0 && (
            <>
              <line x1={limX} y1="42" x2={limX} y2="108" stroke="#ef4444" strokeWidth="2" />
              <text x={Math.max(82, Math.min(478, limX))} y="124" textAnchor="middle" fill="#fecaca" fontSize="12.5">
                Limit {res.effectiveMemoryLimitMiB}M (Exit 137)
              </text>
            </>
          )}

          {/* HPA Replica Strip */}
          <text
            x="16"
            y="152"
            fill={hpaBlocked ? '#fecaca' : '#cbd5e1'}
            fontSize="12"
            fontWeight="600"
          >
            {hpaBlocked
              ? 'HPA Status: <unknown> — requests.cpu=0 blocks HPA!'
              : `HPA Scaled Replicas (${res.desiredReplicas} pods | ${res.totalRequestedVcpu} vCPU / ${res.totalRequestedMemGb} GiB RAM):`}
          </text>
          {Array.from({ length: res.desiredReplicas }, (_, idx) => (
            <g key={idx} transform={`translate(${16 + idx * 42}, 162)`}>
              <rect
                width="36"
                height="24"
                rx="4"
                fill={res.oomKilledRisk ? '#3d171c' : hpaBlocked ? '#3a2e10' : '#143321'}
                stroke={res.oomKilledRisk ? '#ef4444' : hpaBlocked ? '#eab308' : '#22c55e'}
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
          <span className={`badge ${res.oomKilledRisk ? 'badge-err' : 'badge-ok'}`}>
            {res.oomKilledRisk ? (
              <>
                <AlertTriangleIcon size={12} />
                <span>OOMKilled (Exit {res.exitCode})</span>
              </>
            ) : (
              <>
                <CheckIcon size={12} />
                <span>Exit {res.exitCode} (Healthy RSS)</span>
              </>
            )}
          </span>
          <span
            className={`badge ${
              res.qosClass === 'Guaranteed'
                ? 'badge-ok'
                : res.qosClass === 'BestEffort'
                  ? 'badge-err'
                  : 'badge-accent'
            }`}
          >
            QoS: {res.qosClass}
          </span>
          {hpaBlocked && (
            <span className="badge badge-err">
              <AlertTriangleIcon size={12} />
              <span>HPA: &lt;unknown&gt; &mdash; requests.cpu=0 blocks HPA!</span>
            </span>
          )}
          {res.cpuThrottlingRisk && (
            <span className="badge badge-warn">
              <AlertTriangleIcon size={12} />
              <span>CFS CPU Throttling Risk</span>
            </span>
          )}
          <span className="badge">
            {gkeTier === 'autopilot'
              ? `Autopilot Est: ~$${res.monthlyAutopilotUsd.toFixed(0)}/mo`
              : `Standard Pool Est: ~$${res.monthlyStandardUsd.toFixed(0)}/mo`}
          </span>
        </div>

        {allNotes.length > 0 && (
          <div
            className={`callout ${
              res.oomKilledRisk || hpaBlocked
                ? 'callout-err'
                : res.qosClass === 'Guaranteed'
                  ? 'callout-ok'
                  : 'callout-warn'
            }`}
          >
            {allNotes.length === 1 ? (
              allNotes[0]
            ) : (
              <ul className="lesson-bullets" style={{ margin: 0, paddingLeft: 18 }}>
                {allNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        )}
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
  const [activeVarKey, setActiveVarKey] = useState<string | null>(null);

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
    <div className="formula-visualizer-stack">
      <LiveEquationRibbon
        spec={FORMULA_EQUATION_SPECS['sharding-replication-sizing']}
        bindings={{
          S: { value: shardCount },
          W: { value: clampedW },
          R: { value: clampedR },
          N: { value: replicationFactorN },
        }}
        resultLabel={`Move ${metrics.consistentHashMovedPct}% | W+R=${clampedW + clampedR} ${metrics.stronglyConsistentQuorum ? '>' : '<='} N=${replicationFactorN}`}
        activeVarKey={activeVarKey}
        onHoverVar={setActiveVarKey}
        onSelectVar={setActiveVarKey}
      />
      <div className="formula-layout">
        <div className="formula-controls">
          <div className="field">
            <label className="field-label" htmlFor="sr-tb">
              Total Dataset Size: {totalDatasetTb} TiB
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
          <div
            className={`field ${activeVarKey === 'S' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('S')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('S')}
            onBlur={() => setActiveVarKey(null)}
          >
            <label className="field-label" htmlFor="sr-shards">
              Horizontal Shards (S): {shardCount} shards ({metrics.perShardStorageGb} GiB/shard)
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
          <div
            className={`field ${activeVarKey === 'N' ? 'formula-field-active' : ''}`}
            onMouseEnter={() => setActiveVarKey('N')}
            onMouseLeave={() => setActiveVarKey(null)}
            onFocus={() => setActiveVarKey('N')}
            onBlur={() => setActiveVarKey(null)}
          >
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
              onChange={(e) => {
                const nextN = Number(e.target.value);
                setReplicationFactorN(nextN);
                setWriteQuorumW((prev) => Math.min(prev, nextN));
                setReadQuorumR((prev) => Math.min(prev, nextN));
              }}
            />
          </div>
          <div className="grid-2">
            <div
              className={`field ${activeVarKey === 'W' ? 'formula-field-active' : ''}`}
              onMouseEnter={() => setActiveVarKey('W')}
              onMouseLeave={() => setActiveVarKey(null)}
              onFocus={() => setActiveVarKey('W')}
              onBlur={() => setActiveVarKey(null)}
            >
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
            <div
              className={`field ${activeVarKey === 'R' ? 'formula-field-active' : ''}`}
              onMouseEnter={() => setActiveVarKey('R')}
              onMouseLeave={() => setActiveVarKey(null)}
              onFocus={() => setActiveVarKey('R')}
              onBlur={() => setActiveVarKey(null)}
            >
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
            Shard Layout ({shardCount} shards &times; {metrics.perShardStorageGb} GiB &middot; W+R={clampedW + clampedR} vs N={replicationFactorN})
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
                {metrics.perShardStorageGb.toFixed(0)} GiB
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
    </div>
  );
}

function renderFormulaBody(
  formulaId: FormulaId,
  gcpBudgetMode?: GcpBudgetMode,
  onBudgetModeChange?: (mode: GcpBudgetMode) => void,
) {
  switch (formulaId) {
    case 'bigquery-scan-cost':
      return (
        <BigQueryScanCostVisualizer
          initialBudgetMode={gcpBudgetMode}
          onBudgetModeChange={onBudgetModeChange}
        />
      );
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

export function InteractiveFormulaLab({
  spec,
  gcpBudgetMode,
  onBudgetModeChange,
}: {
  spec: FormulaVisualSpec;
  gcpBudgetMode?: GcpBudgetMode;
  onBudgetModeChange?: (mode: GcpBudgetMode) => void;
}) {
  return (
    <div className="visual-card">
      <div className="visual-card-head">
        <div>
          <h2 className="panel-title">{spec.title}</h2>
          <p className="panel-subtitle">
            <InlineText text={spec.subtitle} />
          </p>
        </div>
        <span className="badge badge-accent">Interactive Formula</span>
      </div>
      {renderFormulaBody(spec.formulaId, gcpBudgetMode, onBudgetModeChange)}
    </div>
  );
}

export function VisualSpecRenderer({
  spec,
  completedActivities,
  onCompleteActivity,
  onJumpToTrack,
  gcpBudgetMode,
  onBudgetModeChange,
}: {
  spec: VisualSpec;
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  onJumpToTrack: (track: TrackId, target?: VisualJumpTarget) => void;
  gcpBudgetMode?: GcpBudgetMode;
  onBudgetModeChange?: (mode: GcpBudgetMode) => void;
}) {
  if (spec.kind === 'animated-flow') {
    return <AnimatedFlowDiagram spec={spec} />;
  }

  if (spec.kind === 'formula-explorer') {
    return (
      <InteractiveFormulaLab
        spec={spec}
        gcpBudgetMode={gcpBudgetMode}
        onBudgetModeChange={onBudgetModeChange}
      />
    );
  }

  if (spec.kind === 'structural-diagram') {
    return <StructuralDiagramRenderer spec={spec} />;
  }

  const targetTab = EMBEDDED_SIM_TARGET_TAB[spec.simId];

  if (spec.simId === 'git-dag' || spec.simId === 'gcp-blueprint' || spec.simId === 'gcp-privacy') {
    const gitCloudInitialTab =
      spec.simId === 'gcp-blueprint'
        ? 'gcp'
        : spec.simId === 'gcp-privacy'
          ? 'privacy'
          : 'git';
    return (
      <div className="visual-card">
        <div className="visual-card-head">
          <div>
            <h2 className="panel-title">{spec.title}</h2>
            <p className="panel-subtitle">
              <InlineText text={spec.subtitle} />
            </p>
          </div>
          <div className="row-wrap">
            <span className="badge badge-accent">Embedded Interactive Lab</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onJumpToTrack(spec.targetTrack, { tab: targetTab, simId: spec.simId })}
            >
              <span>Open Full Lab</span>
              <ArrowRightIcon />
            </button>
          </div>
        </div>
        <Suspense fallback={<div className="panel">Loading Git &amp; Cloud Lab...</div>}>
          <GitCloudLab
            completedActivities={completedActivities}
            onCompleteActivity={onCompleteActivity}
            initialTab={gitCloudInitialTab}
            initialBudgetMode={gcpBudgetMode}
            onBudgetModeChange={onBudgetModeChange}
          />
        </Suspense>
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
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          <InlineText text={spec.subtitle} />
        </span>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onJumpToTrack(spec.targetTrack, { tab: targetTab, simId: spec.simId })}
      >
        <span>Launch Sandbox Simulator</span>
        <ArrowRightIcon />
      </button>
    </div>
  );
}
