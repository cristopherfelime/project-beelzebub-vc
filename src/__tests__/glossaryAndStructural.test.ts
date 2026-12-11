import { describe, it, expect } from 'vitest';
import {
  GLOSSARY_BY_ID,
  GLOSSARY_REGISTRY,
  detectChapterGlossaryIds,
  getGlossaryEntry,
  tokenizeWithGlossary,
} from '../engines/glossaryEngine';
import {
  computeMatrixGridLayout,
  computeMemoryBudgetLayout,
  computeResponseCurveLayout,
  computeRingQuorumLayout,
  computeTimelineLanesLayout,
  describeRingArc,
  formatAxisNumber,
  getEventsAtTimelineMarker,
  polarToCartesian,
} from '../engines/structuralVisualEngine';
import { ALL_CHAPTERS } from '../curriculum/registry';
import type { ProfessionTag } from '../curriculum/types';

const VALID_DOMAINS: readonly ProfessionTag[] = [
  'foundations',
  'git',
  'de',
  'gcp',
  'k8s',
  'systems',
  'mlops',
  'genai',
];

describe('glossaryEngine', () => {
  it('maintains 110+ unique glossary entries across all 8 domains with valid chapter links and zero alias collisions', () => {
    expect(GLOSSARY_REGISTRY.length).toBeGreaterThanOrEqual(110);

    const chapterIds = new Set(ALL_CHAPTERS.map((ch) => ch.id));
    const seenIds = new Set<string>();
    const domainCounts = new Map<ProfessionTag, number>();
    const needleOwner = new Map<string, string>();

    for (const entry of GLOSSARY_REGISTRY) {
      expect(seenIds.has(entry.id), `duplicate glossary id: ${entry.id}`).toBe(false);
      seenIds.add(entry.id);

      expect(GLOSSARY_BY_ID[entry.id]).toBe(entry);
      expect(getGlossaryEntry(entry.id)).toBe(entry);

      expect(entry.term.trim().length).toBeGreaterThan(0);
      expect(entry.oneLiner.trim().length).toBeGreaterThan(15);
      expect(entry.intuition.trim().length).toBeGreaterThan(15);
      expect(VALID_DOMAINS).toContain(entry.domain);

      domainCounts.set(entry.domain, (domainCounts.get(entry.domain) ?? 0) + 1);

      if (entry.seeChapterId !== undefined) {
        expect(
          chapterIds.has(entry.seeChapterId),
          `${entry.id} invalid seeChapterId "${entry.seeChapterId}"`,
        ).toBe(true);
      }

      const needles = [
        entry.term,
        ...(entry.aliases ?? []).filter((alias) => alias.trim().length >= 3),
      ];
      for (const needle of needles) {
        const key = needle.toLowerCase();
        const existingOwner = needleOwner.get(key);
        expect(
          existingOwner === undefined || existingOwner === entry.id,
          `glossary needle "${needle}" collides between "${existingOwner}" and "${entry.id}"`,
        ).toBe(true);
        needleOwner.set(key, entry.id);
      }
    }

    expect(getGlossaryEntry('nonexistent-term-id')).toBeUndefined();

    for (const domain of VALID_DOMAINS) {
      expect(domainCounts.get(domain) ?? 0, `domain ${domain} count`).toBeGreaterThanOrEqual(5);
    }
  });

  it('preserves code spans, CLI flags, file paths, and globs while matching whole words', () => {
    const codeTokens = tokenizeWithGlossary('Inspect `OOMKilled` and `Parquet` errors directly.');
    expect(codeTokens.filter((t) => t.kind === 'glossary')).toEqual([]);
    expect(codeTokens.filter((t) => t.kind === 'code').map((t) => t.value)).toEqual([
      'OOMKilled',
      'Parquet',
    ]);

    const cliTokens = tokenizeWithGlossary(
      'Run git push --max-direct-main --parquet-mode --git-rebase --wal-sync safely.',
    );
    expect(cliTokens.filter((t) => t.kind === 'glossary')).toEqual([]);

    const pathGlobTokens = tokenizeWithGlossary(
      'Scan /tmp/parquet/foo, data.parquet.gz, parquet.py, and data/*.parquet or .git/refs/heads/main files.',
    );
    expect(pathGlobTokens.filter((t) => t.kind === 'glossary')).toEqual([]);

    // Case-sensitive uppercase acronyms (WAL, GQA, INCLUDE) must not match lowercase prose words
    const partialWordTokens = tokenizeWithGlossary(
      'A walnut cap does not include parqueted records.',
    );
    expect(partialWordTokens.filter((t) => t.kind === 'glossary')).toEqual([]);

    const validTokens = tokenizeWithGlossary(
      'Parquet uses columnar encoding, WAL guards durability, and GQA shrinks KV-Cache.',
    );
    const matchedIds = validTokens
      .filter((t): t is Extract<typeof t, { kind: 'glossary' }> => t.kind === 'glossary')
      .map((t) => t.termId);
    expect(matchedIds).toEqual(['parquet', 'wal', 'gqa', 'kv-cache']);
  });

  it('caps repeated glossary mentions per call and across shared seenTermIds sets', () => {
    const singleCall = tokenizeWithGlossary(
      'Parquet files store zonemaps; reading Parquet avoids full scans and Parquet saves cost.',
    );
    const glossaryMatches = singleCall.filter((t) => t.kind === 'glossary');
    expect(glossaryMatches).toHaveLength(1);
    expect(glossaryMatches[0]).toEqual({ kind: 'glossary', value: 'Parquet', termId: 'parquet' });

    const sharedSeen = new Set<string>();
    const firstParagraph = tokenizeWithGlossary('Enable WAL archiving for PITR.', {
      seenTermIds: sharedSeen,
    });
    expect(firstParagraph.filter((t) => t.kind === 'glossary').map((t) => t.termId)).toEqual([
      'wal',
      'pitr',
    ]);

    const secondParagraph = tokenizeWithGlossary('Test WAL replay and PITR with PgBouncer.', {
      seenTermIds: sharedSeen,
    });
    expect(secondParagraph.filter((t) => t.kind === 'glossary').map((t) => t.termId)).toEqual([
      'pgbouncer',
    ]);

    const twoMentions = tokenizeWithGlossary('Polars lazy Polars scan and Polars again.', {
      maxMentionsPerTerm: 2,
    });
    expect(twoMentions.filter((t) => t.kind === 'glossary')).toHaveLength(2);
  });

  it('detectChapterGlossaryIds returns deterministic frequency-ordered term IDs', () => {
    const texts = [
      'DuckDB and Polars scan Parquet faster than CSV.',
      'Parquet row groups let Polars push predicates down.',
      'Even `OOMKilled` inside backticks does not count toward chapter glossary detection.',
    ];
    const ids = detectChapterGlossaryIds(texts, 3);
    expect(ids).toEqual(['parquet', 'polars', 'duckdb']);
    expect(detectChapterGlossaryIds(texts, 0)).toEqual([]);
  });
});

describe('structuralVisualEngine', () => {
  it('computes memory budget layouts for nominal and overflow states', () => {
    const nominal = computeMemoryBudgetLayout({
      id: 'nominal-pod',
      label: 'Nominal',
      totalCapacity: 1000,
      unit: 'MiB',
      softThreshold: 750,
      hardThreshold: 1000,
      status: 'nominal',
      statusLabel: 'Safe',
      caption: 'Fits comfortably under memory.max.',
      segments: [
        { id: 'model', label: 'Model', value: 400, accent: 'blue' },
        { id: 'heap', label: 'Heap', value: 250 },
      ],
    });
    expect(nominal.usedTotal).toBe(650);
    expect(nominal.usedPct).toBe(65);
    expect(nominal.overflowAmount).toBe(0);
    expect(nominal.isOverflow).toBe(false);
    expect(nominal.scaleMax).toBe(1000);
    expect(nominal.softMarkerPct).toBe(75);
    expect(nominal.hardMarkerPct).toBe(100);
    expect(nominal.segments[0]).toMatchObject({ startPct: 0, widthPct: 40, accent: 'blue' });
    expect(nominal.segments[1]).toMatchObject({ startPct: 40, widthPct: 25, accent: 'blue' });

    const overflow = computeMemoryBudgetLayout({
      id: 'oom-pod',
      label: 'OOM',
      totalCapacity: 1000,
      unit: 'MiB',
      status: 'critical',
      statusLabel: 'OOMKilled',
      caption: 'Exceeds cgroup limit.',
      segments: [
        { id: 'base', label: 'Base', value: 800, accent: 'orange' },
        { id: 'spike', label: 'Spike', value: 450, accent: 'red' },
      ],
    });
    expect(overflow.usedTotal).toBe(1250);
    expect(overflow.usedPct).toBe(125);
    expect(overflow.overflowAmount).toBe(250);
    expect(overflow.isOverflow).toBe(true);
    expect(overflow.scaleMax).toBe(1250);
    expect(overflow.softMarkerPct).toBeNull();
    expect(overflow.hardMarkerPct).toBeNull();
  });

  it('computes ring quorum geometry, arc flags, and W + R > N safety booleans', () => {
    expect(polarToCartesian(100, 100, 50, 0)).toEqual({ x: 100, y: 50 });
    expect(polarToCartesian(100, 100, 50, 90)).toEqual({ x: 150, y: 100 });
    expect(describeRingArc(100, 100, 50, 0, 90)).toContain('A 50 50 0 0 1');
    expect(describeRingArc(100, 100, 50, 0, 240)).toContain('A 50 50 0 1 1');

    const strong = computeRingQuorumLayout({
      id: 'quorum-ok',
      label: 'Strong Quorum',
      mode: 'quorum',
      status: 'nominal',
      statusLabel: 'W + R > N',
      caption: 'Reads overlap writes.',
      replicationFactorN: 3,
      writeQuorumW: 2,
      readQuorumR: 2,
      highlightedArcStartDeg: 0,
      highlightedArcEndDeg: 180,
      nodes: [
        { id: 'n1', label: 'Node 1', angleDeg: 0, role: 'primary' },
        { id: 'n2', label: 'Node 2', angleDeg: 120, role: 'quorum', accent: 'green' },
        { id: 'n3', label: 'Node 3', angleDeg: 240, role: 'down' },
      ],
    });
    expect(strong.quorumStrong).toBe(true);
    expect(strong.highlightedArcPath).not.toBeNull();
    expect(strong.nodes[2].accent).toBe('red');

    const stale = computeRingQuorumLayout({
      id: 'quorum-stale',
      label: 'Stale Read',
      mode: 'quorum',
      status: 'critical',
      statusLabel: 'Stale',
      caption: 'W + R <= N permits stale reads.',
      replicationFactorN: 3,
      writeQuorumW: 1,
      readQuorumR: 2,
      nodes: [{ id: 'n1', label: 'Node 1', angleDeg: 0 }],
    });
    expect(stale.quorumStrong).toBe(false);
    expect(stale.highlightedArcPath).toBeNull();

    const hashRing = computeRingQuorumLayout({
      id: 'hash-ring',
      label: 'Hash Ring',
      mode: 'hash-ring',
      status: 'nominal',
      statusLabel: '1/(S+1)',
      caption: 'Consistent hash rebalance.',
      nodes: [{ id: 's1', label: 'Shard 1', angleDeg: 45, role: 'added' }],
    });
    expect(hashRing.quorumStrong).toBeNull();
  });

  it('clamps timeline lane event coordinates, lane indices, and markers cleanly', () => {
    const layout = computeTimelineLanesLayout(
      {
        id: 'pit-timeline',
        label: 'Watermark Timeline',
        xAxisLabel: 'Event Time',
        status: 'watch',
        statusLabel: 'Late Event',
        caption: 'Bounded lateness window.',
        lanes: [
          { id: 'l0', label: 'Partition 0' },
          { id: 'l1', label: 'Partition 1' },
        ],
        events: [
          { id: 'e1', laneIndex: -2, label: 'Early', startPct: -10, endPct: 25 },
          { id: 'e2', laneIndex: 99, label: 'Tiny', startPct: 99, endPct: 120, accent: 'red' },
        ],
        markers: [
          { id: 'm1', label: 'WM', atPct: 150 },
        ],
      },
      640,
    );

    expect(layout.lanes).toHaveLength(2);
    expect(layout.svgHeight).toBe(34 + 2 * 42 + 30);
    expect(layout.events[0].laneIndex).toBe(0);
    expect(layout.events[0].x).toBe(layout.plotLeft);
    expect(layout.events[1].laneIndex).toBe(1);
    expect(layout.events[1].width).toBeGreaterThanOrEqual(12);
    expect(layout.events[1].accent).toBe('red');
    expect(layout.markers[0].x).toBe(layout.plotRight);
    expect(layout.markers[0].accent).toBe('orange');
  });

  it('computes response curve polyline coordinates, focus point, and optional danger band', () => {
    const withDanger = computeResponseCurveLayout({
      id: 'mm1',
      label: 'M/M/1 Knee',
      xLabel: 'Utilization',
      yLabel: 'Wait (ms)',
      xMin: 0,
      xMax: 1,
      yMin: 0,
      yMax: 100,
      dangerStartX: 0.8,
      dangerLabel: 'Knee',
      focusX: 0.5,
      focusY: 20,
      focusLabel: 'rho=0.5',
      status: 'nominal',
      statusLabel: 'Healthy',
      caption: 'Queue stays bounded.',
      points: [
        { x: 0, y: 10 },
        { x: 0.5, y: 20 },
        { x: 0.9, y: 90 },
      ],
    });

    expect(withDanger.polylinePoints.split(' ')).toHaveLength(3);
    expect(withDanger.focusCx).toBeGreaterThan(withDanger.plotLeft);
    expect(withDanger.focusCx).toBeLessThan(withDanger.plotRight);
    expect(withDanger.focusCy).toBeGreaterThan(withDanger.plotTop);
    expect(withDanger.focusCy).toBeLessThan(withDanger.plotBottom);
    expect(withDanger.dangerRectX).not.toBeNull();
    expect(withDanger.dangerRectWidth).toBeGreaterThan(0);

    const noDanger = computeResponseCurveLayout({
      id: 'pr',
      label: 'PR Curve',
      xLabel: 'Recall',
      yLabel: 'Precision',
      xMin: 0,
      xMax: 1,
      yMin: 0,
      yMax: 1,
      focusX: 0.8,
      focusY: 0.9,
      focusLabel: 'Operating Point',
      status: 'nominal',
      statusLabel: 'Balanced',
      caption: 'Optimal threshold.',
      points: [
        { x: 0.2, y: 0.98 },
        { x: 0.8, y: 0.9 },
      ],
    });
    expect(noDanger.dangerRectX).toBeNull();
    expect(noDanger.dangerRectWidth).toBeNull();
  });

  it('computes matrix grid counts, default state accents, and bounds clamping', () => {
    const grid = computeMatrixGridLayout({
      id: 'parquet-pushdown',
      label: 'Row Group Pruning',
      rowLabels: ['RG-0', 'RG-1'],
      colLabels: ['user_id', 'amount'],
      status: 'nominal',
      statusLabel: '75% Pruned',
      caption: 'Zonemap skips cold chunks.',
      cells: [
        { row: 0, col: 0, state: 'active', valueLabel: 'read' },
        { row: 0, col: 1, state: 'pruned', valueLabel: 'skip' },
        { row: 1, col: 0, state: 'skew', valueLabel: 'hot' },
        { row: 9, col: 9, state: 'idle', valueLabel: 'idle' },
      ],
    });

    expect(grid.activeCount).toBe(1);
    expect(grid.prunedCount).toBe(1);
    expect(grid.skewCount).toBe(1);
    expect(grid.cells.map((c) => c.accent)).toEqual(['blue', 'green', 'red', 'yellow']);
    expect(grid.cells[3].row).toBe(1);
    expect(grid.cells[3].col).toBe(1);
    expect(grid.idleCount).toBe(1);
    expect(grid.totalCells).toBe(4);
    expect(grid.rows).toHaveLength(2);
    expect(grid.rows[1].skewCount).toBe(1);
    expect(grid.defaultSelectedKey).toBe('1-0');
  });

  it('computes enriched inspection, stacking, staggering, tick, and live curriculum layouts across all 29 structural diagrams', () => {
    const budget = computeMemoryBudgetLayout({
      id: 'overflow-check',
      label: 'Overflow',
      totalCapacity: 100,
      unit: 'MiB',
      softThreshold: 80,
      hardThreshold: 100,
      status: 'critical',
      statusLabel: 'Over',
      caption: 'Exceeds limit.',
      segments: [
        { id: 'base', label: 'Base', value: 60 },
        { id: 'spike', label: 'Spike', value: 65, accent: 'red' },
      ],
    });
    expect(budget.capacityPct).toBe(80);
    expect(budget.headroomAmount).toBe(0);
    expect(budget.softHeadroomAmount).toBe(-45);
    expect(budget.defaultSelectedId).toBe('spike');
    expect(budget.segments[0].shareOfCapacityPct).toBe(60);

    const ring = computeRingQuorumLayout({
      id: 'ring-anchors',
      label: 'Ring',
      mode: 'quorum',
      status: 'nominal',
      statusLabel: 'Safe',
      caption: 'Quorum safe.',
      replicationFactorN: 3,
      writeQuorumW: 2,
      readQuorumR: 2,
      highlightedArcStartDeg: 0,
      highlightedArcEndDeg: 120,
      nodes: [
        { id: 'top', label: 'Top', angleDeg: 0, role: 'primary' },
        { id: 'right', label: 'Right', angleDeg: 120, role: 'quorum' },
        { id: 'left', label: 'Left', angleDeg: 240, role: 'replica' },
      ],
    });
    expect(ring.nodes.map((n) => n.labelAnchor)).toEqual(['middle', 'start', 'end']);
    expect(ring.arcSpanDeg).toBe(120);
    expect(ring.arcPct).toBe(33.3);
    expect(ring.quorumSum).toBe(4);
    expect(ring.defaultSelectedId).toBe('right');

    const tl = computeTimelineLanesLayout({
      id: 'overlap-lanes',
      label: 'Overlapping',
      xAxisLabel: 'Time',
      status: 'watch',
      statusLabel: 'Overlap',
      caption: 'Tests sub-row stacking and marker staggering.',
      lanes: [{ id: 'l0', label: 'Worker' }],
      events: [
        { id: 'e2', laneIndex: 0, label: 'Second', startPct: 20, endPct: 60, accent: 'orange' },
        { id: 'e1', laneIndex: 0, label: 'First', startPct: 10, endPct: 45 },
      ],
      markers: [
        { id: 'm1', label: 'M1', atPct: 30 },
        { id: 'm2', label: 'M2', atPct: 40 },
      ],
    });
    expect(tl.orderedEventIds).toEqual(['e1', 'e2']);
    expect(tl.laneSubRowCounts).toEqual([2]);
    expect(tl.markers.map((m) => m.tier)).toEqual([0, 1]);
    expect(getEventsAtTimelineMarker(tl, 30).map((e) => e.id).sort()).toEqual(['e1', 'e2']);

    expect(formatAxisNumber(0)).toBe('0');
    expect(formatAxisNumber(0.013)).toBe('0.013');
    expect(formatAxisNumber(1200)).toBe('1200');
    expect(formatAxisNumber(15000)).toBe('15k');

    let structuralPresetCount = 0;
    for (const ch of ALL_CHAPTERS) {
      for (const visual of ch.visuals) {
        if (visual.kind !== 'structural-diagram') continue;
        for (const preset of visual.presets) {
          structuralPresetCount += 1;
          if (visual.variant === 'memory-budget') {
            const l = computeMemoryBudgetLayout(preset as Parameters<typeof computeMemoryBudgetLayout>[0]);
            expect(l.defaultSelectedId).not.toBeNull();
            expect(Number.isFinite(l.capacityPct)).toBe(true);
          } else if (visual.variant === 'ring-quorum') {
            const l = computeRingQuorumLayout(preset as Parameters<typeof computeRingQuorumLayout>[0]);
            expect(l.defaultSelectedId).not.toBeNull();
          } else if (visual.variant === 'timeline-lanes') {
            const l = computeTimelineLanesLayout(preset as Parameters<typeof computeTimelineLanesLayout>[0]);
            expect(l.orderedEventIds.length).toBe(l.events.length);
            expect(l.defaultSelectedId).not.toBeNull();
          } else if (visual.variant === 'response-curve') {
            const l = computeResponseCurveLayout(preset as Parameters<typeof computeResponseCurveLayout>[0]);
            expect(l.areaPath.length).toBeGreaterThan(0);
            expect(l.xTicks.length).toBeGreaterThanOrEqual(4);
            expect(l.yTicks.length).toBeGreaterThanOrEqual(4);
            expect(l.nearestFocusPointIndex).toBeGreaterThanOrEqual(0);
          } else if (visual.variant === 'matrix-grid') {
            const l = computeMatrixGridLayout(preset as Parameters<typeof computeMatrixGridLayout>[0]);
            expect(l.rows.length).toBeGreaterThan(0);
            expect(l.defaultSelectedKey).not.toBeNull();
          }
        }
      }
    }
    expect(structuralPresetCount).toBeGreaterThanOrEqual(50);
  });
});
