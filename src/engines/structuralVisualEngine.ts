import type {
  MatrixGridPreset,
  MemoryBudgetPreset,
  ResponseCurvePreset,
  RingQuorumPreset,
  StructuralAccent,
  TimelineLanesPreset,
} from '../curriculum/types';

export interface ComputedBudgetSegment {
  id: string;
  label: string;
  value: number;
  startPct: number;
  widthPct: number;
  accent: StructuralAccent;
  detail?: string;
}

export interface MemoryBudgetLayout {
  totalCapacity: number;
  usedTotal: number;
  usedPct: number;
  overflowAmount: number;
  isOverflow: boolean;
  scaleMax: number;
  softMarkerPct: number | null;
  hardMarkerPct: number | null;
  segments: ComputedBudgetSegment[];
}

export function computeMemoryBudgetLayout(
  preset: MemoryBudgetPreset,
): MemoryBudgetLayout {
  const capacity = Math.max(1, preset.totalCapacity);
  const usedTotal = preset.segments.reduce(
    (sum, seg) => sum + Math.max(0, seg.value),
    0,
  );
  const scaleMax = Math.max(capacity, preset.hardThreshold ?? 0, usedTotal);

  let runningValue = 0;
  const segments: ComputedBudgetSegment[] = preset.segments.map((seg) => {
    const val = Math.max(0, seg.value);
    const startPct = (runningValue / scaleMax) * 100;
    const widthPct = (val / scaleMax) * 100;
    runningValue += val;
    return {
      id: seg.id,
      label: seg.label,
      value: val,
      startPct: Number(startPct.toFixed(2)),
      widthPct: Number(widthPct.toFixed(2)),
      accent: seg.accent ?? 'blue',
      detail: seg.detail,
    };
  });

  return {
    totalCapacity: capacity,
    usedTotal: Number(usedTotal.toFixed(2)),
    usedPct: Number(((usedTotal / capacity) * 100).toFixed(1)),
    overflowAmount: Number(Math.max(0, usedTotal - capacity).toFixed(2)),
    isOverflow: usedTotal > capacity,
    scaleMax,
    softMarkerPct:
      preset.softThreshold !== undefined
        ? Number(((preset.softThreshold / scaleMax) * 100).toFixed(2))
        : null,
    hardMarkerPct:
      preset.hardThreshold !== undefined
        ? Number(((preset.hardThreshold / scaleMax) * 100).toFixed(2))
        : null,
    segments,
  };
}

export interface ComputedRingNode {
  id: string;
  label: string;
  angleDeg: number;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  role: 'primary' | 'replica' | 'added' | 'down' | 'quorum';
  accent: StructuralAccent;
  detail?: string;
}

export interface RingQuorumLayout {
  cx: number;
  cy: number;
  radius: number;
  nodes: ComputedRingNode[];
  highlightedArcPath: string | null;
  quorumStrong: boolean | null;
}

export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: Number((cx + radius * Math.cos(rad)).toFixed(2)),
    y: Number((cy + radius * Math.sin(rad)).toFixed(2)),
  };
}

export function describeRingArc(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
): string {
  const normalizedSpan = ((endDeg - startDeg) % 360 + 360) % 360;
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const largeArcFlag = normalizedSpan > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x} ${end.y}`;
}

export function computeRingQuorumLayout(
  preset: RingQuorumPreset,
  cx = 160,
  cy = 132,
  radius = 84,
): RingQuorumLayout {
  const nodes: ComputedRingNode[] = preset.nodes.map((node) => {
    const pos = polarToCartesian(cx, cy, radius, node.angleDeg);
    const labelPos = polarToCartesian(cx, cy, radius + 24, node.angleDeg);
    return {
      id: node.id,
      label: node.label,
      angleDeg: node.angleDeg,
      x: pos.x,
      y: pos.y,
      labelX: labelPos.x,
      labelY: labelPos.y,
      role: node.role ?? 'primary',
      accent: node.accent ?? (node.role === 'down' ? 'red' : 'blue'),
      detail: node.detail,
    };
  });

  const highlightedArcPath =
    preset.highlightedArcStartDeg !== undefined &&
    preset.highlightedArcEndDeg !== undefined
      ? describeRingArc(
          cx,
          cy,
          radius,
          preset.highlightedArcStartDeg,
          preset.highlightedArcEndDeg,
        )
      : null;

  const quorumStrong =
    preset.replicationFactorN !== undefined &&
    preset.writeQuorumW !== undefined &&
    preset.readQuorumR !== undefined
      ? preset.writeQuorumW + preset.readQuorumR > preset.replicationFactorN
      : null;

  return {
    cx,
    cy,
    radius,
    nodes,
    highlightedArcPath,
    quorumStrong,
  };
}

export interface ComputedTimelineEvent {
  id: string;
  laneIndex: number;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  accent: StructuralAccent;
  detail?: string;
}

export interface ComputedTimelineMarker {
  id: string;
  label: string;
  x: number;
  accent: StructuralAccent;
}

export interface TimelineLanesLayout {
  svgWidth: number;
  svgHeight: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  laneHeight: number;
  lanes: { id: string; label: string; y: number; centerY: number }[];
  events: ComputedTimelineEvent[];
  markers: ComputedTimelineMarker[];
}

export function computeTimelineLanesLayout(
  preset: TimelineLanesPreset,
  svgWidth = 640,
): TimelineLanesLayout {
  const plotLeft = 148;
  const plotRight = svgWidth - 20;
  const plotTop = 34;
  const laneHeight = 42;
  const plotWidth = Math.max(120, plotRight - plotLeft);

  const lanes = preset.lanes.map((lane, idx) => {
    const y = plotTop + idx * laneHeight;
    return {
      id: lane.id,
      label: lane.label,
      y,
      centerY: y + laneHeight / 2,
    };
  });

  const events: ComputedTimelineEvent[] = preset.events.map((ev) => {
    const clampedStart = Math.max(0, Math.min(100, ev.startPct));
    const clampedEnd = Math.max(clampedStart + 2, Math.min(100, ev.endPct));
    const laneIdx = Math.max(0, Math.min(lanes.length - 1, ev.laneIndex));
    const x = plotLeft + (clampedStart / 100) * plotWidth;
    const width = ((clampedEnd - clampedStart) / 100) * plotWidth;
    const y = plotTop + laneIdx * laneHeight + 8;
    return {
      id: ev.id,
      laneIndex: laneIdx,
      label: ev.label,
      x: Number(x.toFixed(1)),
      y,
      width: Number(Math.max(12, width).toFixed(1)),
      height: laneHeight - 16,
      accent: ev.accent ?? 'blue',
      detail: ev.detail,
    };
  });

  const markers: ComputedTimelineMarker[] = (preset.markers ?? []).map((m) => {
    const pct = Math.max(0, Math.min(100, m.atPct));
    return {
      id: m.id,
      label: m.label,
      x: Number((plotLeft + (pct / 100) * plotWidth).toFixed(1)),
      accent: m.accent ?? 'orange',
    };
  });

  const svgHeight = plotTop + Math.max(1, lanes.length) * laneHeight + 30;
  return {
    svgWidth,
    svgHeight,
    plotLeft,
    plotRight,
    plotTop,
    laneHeight,
    lanes,
    events,
    markers,
  };
}

export interface ResponseCurveLayout {
  svgWidth: number;
  svgHeight: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  polylinePoints: string;
  focusCx: number;
  focusCy: number;
  dangerRectX: number | null;
  dangerRectWidth: number | null;
}

export function computeResponseCurveLayout(
  preset: ResponseCurvePreset,
  svgWidth = 600,
  svgHeight = 230,
): ResponseCurveLayout {
  const plotLeft = 58;
  const plotRight = svgWidth - 22;
  const plotTop = 26;
  const plotBottom = svgHeight - 38;
  const plotW = Math.max(100, plotRight - plotLeft);
  const plotH = Math.max(60, plotBottom - plotTop);

  const xSpan = Math.max(1e-9, preset.xMax - preset.xMin);
  const ySpan = Math.max(1e-9, preset.yMax - preset.yMin);

  const mapX = (x: number) =>
    plotLeft + (Math.max(0, Math.min(1, (x - preset.xMin) / xSpan))) * plotW;
  const mapY = (y: number) =>
    plotBottom - (Math.max(0, Math.min(1, (y - preset.yMin) / ySpan))) * plotH;

  const polylinePoints = preset.points
    .map((p) => `${mapX(p.x).toFixed(1)},${mapY(p.y).toFixed(1)}`)
    .join(' ');

  let dangerRectX: number | null = null;
  let dangerRectWidth: number | null = null;
  if (preset.dangerStartX !== undefined) {
    const startX = mapX(preset.dangerStartX);
    dangerRectX = Number(startX.toFixed(1));
    dangerRectWidth = Number(Math.max(0, plotRight - startX).toFixed(1));
  }

  return {
    svgWidth,
    svgHeight,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    polylinePoints,
    focusCx: Number(mapX(preset.focusX).toFixed(1)),
    focusCy: Number(mapY(preset.focusY).toFixed(1)),
    dangerRectX,
    dangerRectWidth,
  };
}

export interface ComputedMatrixCell {
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
  valueLabel?: string;
  state: 'active' | 'pruned' | 'skew' | 'idle';
  accent: StructuralAccent;
  detail?: string;
}

export interface MatrixGridLayout {
  svgWidth: number;
  svgHeight: number;
  gridLeft: number;
  gridTop: number;
  cellWidth: number;
  cellHeight: number;
  activeCount: number;
  prunedCount: number;
  skewCount: number;
  cells: ComputedMatrixCell[];
}

export function computeMatrixGridLayout(
  preset: MatrixGridPreset,
  svgWidth = 620,
): MatrixGridLayout {
  const rows = Math.max(1, preset.rowLabels.length);
  const cols = Math.max(1, preset.colLabels.length);
  const gridLeft = 118;
  const gridTop = 34;
  const gap = 6;
  const availW = Math.max(160, svgWidth - gridLeft - 18);
  const cellWidth = Number(((availW - gap * (cols - 1)) / cols).toFixed(1));
  const cellHeight = Math.max(28, Math.min(44, Math.floor(200 / rows)));

  let activeCount = 0;
  let prunedCount = 0;
  let skewCount = 0;

  const cells: ComputedMatrixCell[] = preset.cells.map((cell) => {
    if (cell.state === 'active') activeCount += 1;
    else if (cell.state === 'pruned') prunedCount += 1;
    else if (cell.state === 'skew') skewCount += 1;

    const r = Math.max(0, Math.min(rows - 1, cell.row));
    const c = Math.max(0, Math.min(cols - 1, cell.col));
    const accent: StructuralAccent =
      cell.accent ??
      (cell.state === 'skew'
        ? 'red'
        : cell.state === 'active'
          ? 'blue'
          : cell.state === 'pruned'
            ? 'green'
            : 'yellow');

    return {
      row: r,
      col: c,
      x: Number((gridLeft + c * (cellWidth + gap)).toFixed(1)),
      y: gridTop + r * (cellHeight + gap),
      width: cellWidth,
      height: cellHeight,
      label: cell.label,
      valueLabel: cell.valueLabel,
      state: cell.state,
      accent,
      detail: cell.detail,
    };
  });

  const svgHeight = gridTop + rows * (cellHeight + gap) + 16;
  return {
    svgWidth,
    svgHeight,
    gridLeft,
    gridTop,
    cellWidth,
    cellHeight,
    activeCount,
    prunedCount,
    skewCount,
    cells,
  };
}
