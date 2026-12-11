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
  shareOfCapacityPct: number;
  accent: StructuralAccent;
  detail?: string;
}

export interface MemoryBudgetLayout {
  totalCapacity: number;
  usedTotal: number;
  usedPct: number;
  overflowAmount: number;
  headroomAmount: number;
  softHeadroomAmount: number | null;
  isOverflow: boolean;
  scaleMax: number;
  capacityPct: number;
  softMarkerPct: number | null;
  hardMarkerPct: number | null;
  defaultSelectedId: string | null;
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
  const isOverflow = usedTotal > capacity;

  let runningValue = 0;
  let crossingSegmentId: string | null = null;
  let largestSegmentId: string | null = null;
  let largestValue = -1;

  const segments: ComputedBudgetSegment[] = preset.segments.map((seg) => {
    const val = Math.max(0, seg.value);
    const prevRunning = runningValue;
    const startPct = (runningValue / scaleMax) * 100;
    const widthPct = (val / scaleMax) * 100;
    const shareOfCapacityPct = (val / capacity) * 100;
    runningValue += val;

    if (isOverflow && crossingSegmentId === null && prevRunning <= capacity && runningValue > capacity) {
      crossingSegmentId = seg.id;
    }
    if (val > largestValue) {
      largestValue = val;
      largestSegmentId = seg.id;
    }

    return {
      id: seg.id,
      label: seg.label,
      value: val,
      startPct: Number(startPct.toFixed(2)),
      widthPct: Number(widthPct.toFixed(2)),
      shareOfCapacityPct: Number(shareOfCapacityPct.toFixed(1)),
      accent: seg.accent ?? 'blue',
      detail: seg.detail,
    };
  });

  const defaultSelectedId =
    (isOverflow ? crossingSegmentId : null) ?? largestSegmentId ?? segments[0]?.id ?? null;

  return {
    totalCapacity: capacity,
    usedTotal: Number(usedTotal.toFixed(2)),
    usedPct: Number(((usedTotal / capacity) * 100).toFixed(1)),
    overflowAmount: Number(Math.max(0, usedTotal - capacity).toFixed(2)),
    headroomAmount: Number(Math.max(0, capacity - usedTotal).toFixed(2)),
    softHeadroomAmount:
      preset.softThreshold !== undefined
        ? Number((preset.softThreshold - usedTotal).toFixed(2))
        : null,
    isOverflow,
    scaleMax,
    capacityPct: Number(((capacity / scaleMax) * 100).toFixed(2)),
    softMarkerPct:
      preset.softThreshold !== undefined
        ? Number(((preset.softThreshold / scaleMax) * 100).toFixed(2))
        : null,
    hardMarkerPct:
      preset.hardThreshold !== undefined
        ? Number(((preset.hardThreshold / scaleMax) * 100).toFixed(2))
        : null,
    defaultSelectedId,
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
  calloutX: number;
  calloutY: number;
  labelAnchor: 'start' | 'middle' | 'end';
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
  arcSpanDeg: number | null;
  arcPct: number | null;
  quorumStrong: boolean | null;
  quorumSum: number | null;
  defaultSelectedId: string | null;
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

function ringLabelAnchor(angleDeg: number): 'start' | 'middle' | 'end' {
  const norm = ((angleDeg % 360) + 360) % 360;
  if (norm <= 22 || norm >= 338 || (norm >= 158 && norm <= 202)) {
    return 'middle';
  }
  return norm < 180 ? 'start' : 'end';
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
    const anchor = ringLabelAnchor(node.angleDeg);
    const calloutRadius = anchor === 'middle' ? radius + 28 : radius + 22;
    const calloutPos = polarToCartesian(cx, cy, calloutRadius, node.angleDeg);
    return {
      id: node.id,
      label: node.label,
      angleDeg: node.angleDeg,
      x: pos.x,
      y: pos.y,
      labelX: labelPos.x,
      labelY: labelPos.y,
      calloutX: calloutPos.x,
      calloutY: calloutPos.y,
      labelAnchor: anchor,
      role: node.role ?? 'primary',
      accent: node.accent ?? (node.role === 'down' ? 'red' : 'blue'),
      detail: node.detail,
    };
  });

  const hasArc =
    preset.highlightedArcStartDeg !== undefined &&
    preset.highlightedArcEndDeg !== undefined;
  const arcSpanDeg = hasArc
    ? Number(
        (
          (((preset.highlightedArcEndDeg! - preset.highlightedArcStartDeg!) % 360) + 360) %
          360
        ).toFixed(1),
      )
    : null;
  const arcPct = arcSpanDeg !== null ? Number(((arcSpanDeg / 360) * 100).toFixed(1)) : null;
  const highlightedArcPath = hasArc
    ? describeRingArc(
        cx,
        cy,
        radius,
        preset.highlightedArcStartDeg!,
        preset.highlightedArcEndDeg!,
      )
    : null;

  const quorumSum =
    preset.writeQuorumW !== undefined && preset.readQuorumR !== undefined
      ? preset.writeQuorumW + preset.readQuorumR
      : null;

  const quorumStrong =
    preset.replicationFactorN !== undefined && quorumSum !== null
      ? quorumSum > preset.replicationFactorN
      : null;

  const priorityNode =
    nodes.find((n) => n.role === 'quorum') ??
    nodes.find((n) => n.role === 'added') ??
    nodes.find((n) => n.role === 'down') ??
    nodes[0];

  return {
    cx,
    cy,
    radius,
    nodes,
    highlightedArcPath,
    arcSpanDeg,
    arcPct,
    quorumStrong,
    quorumSum,
    defaultSelectedId: priorityNode?.id ?? null,
  };
}

export interface ComputedTimelineEvent {
  id: string;
  laneIndex: number;
  label: string;
  startPct: number;
  endPct: number;
  widthPct: number;
  subRow: number;
  chronologicalIndex: number;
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
  atPct: number;
  tier: 0 | 1;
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
  laneSubRowCounts: number[];
  orderedEventIds: string[];
  defaultSelectedId: string | null;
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

  const laneSubRowEnds: number[][] = lanes.map(() => []);

  const rawEvents = preset.events.map((ev, origIndex) => {
    const clampedStart = Math.max(0, Math.min(100, ev.startPct));
    const clampedEnd = Math.max(clampedStart + 2, Math.min(100, ev.endPct));
    const laneIdx = Math.max(0, Math.min(Math.max(0, lanes.length - 1), ev.laneIndex));
    return {
      ev,
      origIndex,
      clampedStart: Number(clampedStart.toFixed(1)),
      clampedEnd: Number(clampedEnd.toFixed(1)),
      laneIdx,
    };
  });

  // Assign deterministic sub-rows within each lane if events overlap in time
  const subRowByOrigIndex = new Map<number, number>();
  for (let lIdx = 0; lIdx < lanes.length; lIdx += 1) {
    const laneItems = rawEvents
      .filter((item) => item.laneIdx === lIdx)
      .sort((a, b) => a.clampedStart - b.clampedStart || a.origIndex - b.origIndex);
    const ends = laneSubRowEnds[lIdx];
    for (const item of laneItems) {
      let placedRow = -1;
      for (let r = 0; r < ends.length; r += 1) {
        if (ends[r] <= item.clampedStart + 0.5) {
          placedRow = r;
          ends[r] = item.clampedEnd;
          break;
        }
      }
      if (placedRow === -1) {
        placedRow = ends.length;
        ends.push(item.clampedEnd);
      }
      subRowByOrigIndex.set(item.origIndex, placedRow);
    }
  }

  const chronologicalOrder = [...rawEvents].sort(
    (a, b) => a.clampedStart - b.clampedStart || a.laneIdx - b.laneIdx || a.origIndex - b.origIndex,
  );
  const orderedEventIds = chronologicalOrder.map((item) => item.ev.id);
  const chronoIndexById = new Map<string, number>();
  orderedEventIds.forEach((id, idx) => chronoIndexById.set(id, idx));

  const events: ComputedTimelineEvent[] = rawEvents.map(
    ({ ev, origIndex, clampedStart, clampedEnd, laneIdx }) => {
      const widthPct = Number(Math.max(2, clampedEnd - clampedStart).toFixed(1));
      const x = plotLeft + (clampedStart / 100) * plotWidth;
      const width = (widthPct / 100) * plotWidth;
      const y = plotTop + laneIdx * laneHeight + 8;
      return {
        id: ev.id,
        laneIndex: laneIdx,
        label: ev.label,
        startPct: clampedStart,
        endPct: clampedEnd,
        widthPct,
        subRow: subRowByOrigIndex.get(origIndex) ?? 0,
        chronologicalIndex: chronoIndexById.get(ev.id) ?? origIndex,
        x: Number(x.toFixed(1)),
        y,
        width: Number(Math.max(12, width).toFixed(1)),
        height: laneHeight - 16,
        accent: ev.accent ?? 'blue',
        detail: ev.detail,
      };
    },
  );

  // Compute staggered marker tiers when markers are within 24% horizontally
  const rawMarkers = (preset.markers ?? []).map((m, idx) => ({
    m,
    idx,
    pct: Number(Math.max(0, Math.min(100, m.atPct)).toFixed(1)),
  }));
  const sortedMarkers = [...rawMarkers].sort((a, b) => a.pct - b.pct || a.idx - b.idx);
  const tierByIdx = new Map<number, 0 | 1>();
  let lastPctTier0 = -100;
  for (const item of sortedMarkers) {
    if (item.pct - lastPctTier0 < 24) {
      tierByIdx.set(item.idx, 1);
    } else {
      tierByIdx.set(item.idx, 0);
      lastPctTier0 = item.pct;
    }
  }

  const markers: ComputedTimelineMarker[] = rawMarkers.map(({ m, idx, pct }) => ({
    id: m.id,
    label: m.label,
    atPct: pct,
    tier: tierByIdx.get(idx) ?? 0,
    x: Number((plotLeft + (pct / 100) * plotWidth).toFixed(1)),
    accent: m.accent ?? 'orange',
  }));

  const laneSubRowCounts = laneSubRowEnds.map((ends) => Math.max(1, ends.length));
  const salientEvent =
    events.find((e) => e.accent === 'red') ??
    events.find((e) => e.accent === 'orange') ??
    (orderedEventIds.length > 0 ? events.find((e) => e.id === orderedEventIds[0]) : undefined);

  const svgHeight = plotTop + Math.max(1, lanes.length) * laneHeight + 30;
  return {
    svgWidth,
    svgHeight,
    plotLeft,
    plotRight,
    plotTop,
    laneHeight,
    lanes,
    laneSubRowCounts,
    orderedEventIds,
    defaultSelectedId: salientEvent?.id ?? null,
    events,
    markers,
  };
}

export function getEventsAtTimelineMarker(
  layout: TimelineLanesLayout,
  markerAtPct: number,
  tolerancePct = 2.5,
): ComputedTimelineEvent[] {
  return layout.events.filter(
    (ev) => ev.startPct - tolerancePct <= markerAtPct && ev.endPct + tolerancePct >= markerAtPct,
  );
}

export interface ComputedCurvePoint {
  index: number;
  x: number;
  y: number;
  cx: number;
  cy: number;
  label?: string;
  inDangerZone: boolean;
  isFocusMatch: boolean;
}

export interface ComputedAxisTick {
  value: number;
  label: string;
  pos: number;
}

export interface ResponseCurveLayout {
  svgWidth: number;
  svgHeight: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  polylinePoints: string;
  areaPath: string;
  focusCx: number;
  focusCy: number;
  focusInDangerZone: boolean;
  nearestFocusPointIndex: number;
  dangerRectX: number | null;
  dangerRectWidth: number | null;
  points: ComputedCurvePoint[];
  xTicks: ComputedAxisTick[];
  yTicks: ComputedAxisTick[];
}

export function formatAxisNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const abs = Math.abs(val);
  if (abs === 0) return '0';
  if (abs >= 10000) return `${Number((val / 1000).toFixed(1))}k`;
  if (Number.isInteger(val)) return String(val);
  if (abs >= 100) return String(Math.round(val));
  if (abs >= 10) return String(Number(val.toFixed(1)));
  if (abs >= 1) return String(Number(val.toFixed(2)));
  return String(Number(val.toFixed(3)));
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
    plotLeft + Math.max(0, Math.min(1, (x - preset.xMin) / xSpan)) * plotW;
  const mapY = (y: number) =>
    plotBottom - Math.max(0, Math.min(1, (y - preset.yMin) / ySpan)) * plotH;

  const focusCx = Number(mapX(preset.focusX).toFixed(1));
  const focusCy = Number(mapY(preset.focusY).toFixed(1));
  const focusInDangerZone =
    preset.dangerStartX !== undefined ? preset.focusX >= preset.dangerStartX : false;

  let nearestFocusPointIndex = preset.points.length > 0 ? 0 : -1;
  let nearestDistSq = Number.POSITIVE_INFINITY;

  const points: ComputedCurvePoint[] = preset.points.map((p, index) => {
    const cx = Number(mapX(p.x).toFixed(1));
    const cy = Number(mapY(p.y).toFixed(1));
    const normDx = (p.x - preset.focusX) / xSpan;
    const normDy = (p.y - preset.focusY) / ySpan;
    const distSq = normDx * normDx + normDy * normDy;
    if (distSq < nearestDistSq) {
      nearestDistSq = distSq;
      nearestFocusPointIndex = index;
    }
    const isFocusMatch = distSq <= 0.0004;
    return {
      index,
      x: p.x,
      y: p.y,
      cx,
      cy,
      label: p.label,
      inDangerZone: preset.dangerStartX !== undefined ? p.x >= preset.dangerStartX : false,
      isFocusMatch,
    };
  });

  const polylinePoints = points.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');

  const areaPath =
    points.length >= 2
      ? `M ${points[0].cx.toFixed(1)} ${plotBottom.toFixed(1)} ` +
        points.map((p) => `L ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ') +
        ` L ${points[points.length - 1].cx.toFixed(1)} ${plotBottom.toFixed(1)} Z`
      : '';

  let dangerRectX: number | null = null;
  let dangerRectWidth: number | null = null;
  if (preset.dangerStartX !== undefined) {
    const startX = mapX(preset.dangerStartX);
    dangerRectX = Number(startX.toFixed(1));
    dangerRectWidth = Number(Math.max(0, plotRight - startX).toFixed(1));
  }

  const xTickCount = 4;
  const xTicks: ComputedAxisTick[] = Array.from({ length: xTickCount + 1 }, (_, i) => {
    const t = i / xTickCount;
    const value = preset.xMin + t * xSpan;
    return {
      value: Number(value.toFixed(4)),
      label: formatAxisNumber(value),
      pos: Number((plotLeft + t * plotW).toFixed(1)),
    };
  });

  const yTickCount = 3;
  const yTicks: ComputedAxisTick[] = Array.from({ length: yTickCount + 1 }, (_, i) => {
    const t = i / yTickCount;
    const value = preset.yMin + t * ySpan;
    return {
      value: Number(value.toFixed(4)),
      label: formatAxisNumber(value),
      pos: Number((plotBottom - t * plotH).toFixed(1)),
    };
  });

  return {
    svgWidth,
    svgHeight,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    polylinePoints,
    areaPath,
    focusCx,
    focusCy,
    focusInDangerZone,
    nearestFocusPointIndex,
    dangerRectX,
    dangerRectWidth,
    points,
    xTicks,
    yTicks,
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

export interface ComputedMatrixRow {
  index: number;
  label: string;
  cells: ComputedMatrixCell[];
  activeCount: number;
  prunedCount: number;
  skewCount: number;
  idleCount: number;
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
  idleCount: number;
  totalCells: number;
  defaultSelectedKey: string | null;
  rows: ComputedMatrixRow[];
  cells: ComputedMatrixCell[];
}

export function computeMatrixGridLayout(
  preset: MatrixGridPreset,
  svgWidth = 620,
): MatrixGridLayout {
  const rowCount = Math.max(1, preset.rowLabels.length);
  const colCount = Math.max(1, preset.colLabels.length);
  const gridLeft = 118;
  const gridTop = 34;
  const gap = 6;
  const availW = Math.max(160, svgWidth - gridLeft - 18);
  const cellWidth = Number(((availW - gap * (colCount - 1)) / colCount).toFixed(1));
  const cellHeight = Math.max(28, Math.min(44, Math.floor(200 / rowCount)));

  let activeCount = 0;
  let prunedCount = 0;
  let skewCount = 0;
  let idleCount = 0;

  const cells: ComputedMatrixCell[] = preset.cells.map((cell) => {
    if (cell.state === 'active') activeCount += 1;
    else if (cell.state === 'pruned') prunedCount += 1;
    else if (cell.state === 'skew') skewCount += 1;
    else idleCount += 1;

    const r = Math.max(0, Math.min(rowCount - 1, cell.row));
    const c = Math.max(0, Math.min(colCount - 1, cell.col));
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

  const rows: ComputedMatrixRow[] = preset.rowLabels.map((label, index) => {
    const rowCells = cells
      .filter((cell) => cell.row === index)
      .sort((a, b) => a.col - b.col);
    return {
      index,
      label,
      cells: rowCells,
      activeCount: rowCells.filter((c) => c.state === 'active').length,
      prunedCount: rowCells.filter((c) => c.state === 'pruned').length,
      skewCount: rowCells.filter((c) => c.state === 'skew').length,
      idleCount: rowCells.filter((c) => c.state === 'idle').length,
    };
  });

  const salientCell =
    cells.find((c) => c.state === 'skew') ??
    cells.find((c) => c.state === 'active') ??
    cells[0];

  const svgHeight = gridTop + rowCount * (cellHeight + gap) + 16;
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
    idleCount,
    totalCells: cells.length,
    defaultSelectedKey: salientCell ? `${salientCell.row}-${salientCell.col}` : null,
    rows,
    cells,
  };
}
