import { useCallback, useEffect, useMemo, useState } from 'react';
import type { VisualSpec } from '../curriculum/types';
import {
  BTREE_LEAVES,
  BTREE_ROOT,
  MVCC_SCENARIOS,
  ORDERS_HEAP_ROWS,
  SQL_QUERY_SCENARIOS,
  evaluateTupleVisibility,
  getEntryVisualState,
  getMvccScenarioById,
  getOldestActiveXmin,
  getQueryScenarioById,
  getRowVisualState,
  type BTreeLeafNode,
  type MvccScenarioId,
  type QueryScenarioId,
} from '../engines/sqlLesson';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, XMarkIcon } from './UiIcons';

const QUERY_SCENARIO_IDS: readonly QueryScenarioId[] = SQL_QUERY_SCENARIOS.map((s) => s.id);
const MVCC_SCENARIO_IDS: readonly MvccScenarioId[] = MVCC_SCENARIOS.map((s) => s.id);
const HEAP_PAGE_NUMBERS: readonly (1 | 2 | 3)[] = [1, 2, 3];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function PlayIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M4.2 3.1a.7.7 0 0 1 1.05-.6l7.8 4.9a.7.7 0 0 1 0 1.2l-7.8 4.9a.7.7 0 0 1-1.05-.6V3.1Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="3.5" y="2.8" width="3.2" height="10.4" rx="0.8" />
      <rect x="9.3" y="2.8" width="3.2" height="10.4" rx="0.8" />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.2 7.5A4.8 4.8 0 1 1 4.6 11" />
      <path d="M3 4.2v3.5h3.5" />
    </svg>
  );
}

function BTreeDesktopSvg({
  scenarioId,
  stepIndex,
  selectedRowId,
  onSelectRow,
}: {
  scenarioId: QueryScenarioId;
  stepIndex: number;
  selectedRowId: string | null;
  onSelectRow: (rowId: string) => void;
}) {
  const scenario = getQueryScenarioById(scenarioId);
  const step = scenario.steps[stepIndex] ?? scenario.steps[0];
  const isIndexOnly = scenarioId === 'index-only';

  const leafCenters = [132, 390, 648] as const;
  const leafWidth = 236;
  const leafTop = 132;
  const leafHeight = 166;
  const rootPointerXs = [230, 390, 550] as const;

  return (
    <div className="sql-lesson-btree-desktop">
      <svg
        className="sql-lesson-tree-svg"
        viewBox="0 0 780 314"
        role="img"
        aria-label={`Composite B-Tree diagram for ${scenario.label}, ${step.title}`}
      >
        <defs>
          <marker
            id="sql-arrow-active"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--accent)" />
          </marker>
          <marker
            id="sql-arrow-sky"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--sky, #5b9bd5)" />
          </marker>
          <marker
            id="sql-arrow-muted"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--border-strong)" />
          </marker>
        </defs>

        <g className={step.treeBypassed ? 'sql-lesson-svg-dimmed' : undefined}>
          {/* Curved branches from Root pointers to Leaf pages */}
          {BTREE_LEAVES.map((leaf, idx) => {
            const sx = rootPointerXs[idx];
            const sy = 88;
            const tx = leafCenters[idx];
            const ty = leafTop - 3;
            const midY = (sy + ty) / 2;
            const isActiveBranch = step.activeBranchIndex === idx && !step.treeBypassed;
            const branchClass = isActiveBranch
              ? 'sql-lesson-branch sql-lesson-branch-active'
              : 'sql-lesson-branch';

            return (
              <g key={leaf.id}>
                <path
                  d={`M ${sx} ${sy} C ${sx} ${midY + 6}, ${tx} ${midY - 6}, ${tx} ${ty}`}
                  className={branchClass}
                  markerEnd={isActiveBranch ? 'url(#sql-arrow-active)' : 'url(#sql-arrow-muted)'}
                />
                {isActiveBranch && (
                  <circle cx={(sx + tx) / 2} cy={midY} r="4.5" className="sql-lesson-branch-dot" />
                )}
              </g>
            );
          })}

          {/* Doubly-linked leaf sibling connectors */}
          {(['1-2', '2-3'] as const).map((pair, idx) => {
            const leftEdge = leafCenters[idx] + leafWidth / 2 + 2;
            const rightEdge = leafCenters[idx + 1] - leafWidth / 2 - 2;
            const y = leafTop + 82;
            const active = step.leafSiblingArrow === pair && !step.treeBypassed;
            return (
              <g key={pair}>
                <line
                  x1={leftEdge}
                  y1={y}
                  x2={rightEdge}
                  y2={y}
                  className={
                    active
                      ? 'sql-lesson-sibling-link sql-lesson-sibling-active'
                      : 'sql-lesson-sibling-link'
                  }
                  markerEnd={active ? 'url(#sql-arrow-active)' : 'url(#sql-arrow-muted)'}
                  markerStart={active ? undefined : 'url(#sql-arrow-muted)'}
                />
              </g>
            );
          })}

          {/* Root Page */}
          <g>
            <rect
              x="146"
              y="10"
              width="488"
              height="78"
              rx="12"
              className={
                step.activeRoot
                  ? 'sql-lesson-node-box sql-lesson-node-active-sky'
                  : 'sql-lesson-node-box'
              }
            />
            <text x="390" y="33" textAnchor="middle" className="sql-lesson-svg-node-title">
              Root Page -- (tenant_id ASC, created_at DESC)
            </text>

            {/* Separator key 0 */}
            <rect
              x="248"
              y="46"
              width="124"
              height="30"
              rx="7"
              className={
                step.activeSeparatorIndex === 0
                  ? 'sql-lesson-sep-box sql-lesson-sep-active'
                  : 'sql-lesson-sep-box'
              }
            />
            <text x="310" y="66" textAnchor="middle" className="sql-lesson-svg-mono-label">
              {BTREE_ROOT.separators[0]}
            </text>

            {/* Separator key 1 */}
            <rect
              x="408"
              y="46"
              width="124"
              height="30"
              rx="7"
              className={
                step.activeSeparatorIndex === 1
                  ? 'sql-lesson-sep-box sql-lesson-sep-active'
                  : 'sql-lesson-sep-box'
              }
            />
            <text x="470" y="66" textAnchor="middle" className="sql-lesson-svg-mono-label">
              {BTREE_ROOT.separators[1]}
            </text>

            {/* Pointer sockets */}
            {rootPointerXs.map((px, idx) => (
              <circle
                key={px}
                cx={px}
                cy="88"
                r={step.activeBranchIndex === idx && !step.treeBypassed ? '5.5' : '4'}
                className={
                  step.activeBranchIndex === idx && !step.treeBypassed
                    ? 'sql-lesson-socket sql-lesson-socket-active'
                    : 'sql-lesson-socket'
                }
              />
            ))}
          </g>

          {/* Leaf Pages */}
          {BTREE_LEAVES.map((leaf, leafIdx) => {
            const x = leafCenters[leafIdx] - leafWidth / 2;
            const isActiveLeaf = step.activeLeafIds.includes(leaf.id) && !step.treeBypassed;
            const isVisitedLeaf = step.visitedLeafIds.includes(leaf.id) && !step.treeBypassed;
            const boxClass = isActiveLeaf
              ? 'sql-lesson-node-box sql-lesson-node-active-sky'
              : isVisitedLeaf
                ? 'sql-lesson-node-box sql-lesson-node-visited'
                : 'sql-lesson-node-box';

            return (
              <g key={leaf.id}>
                <rect x={x} y={leafTop} width={leafWidth} height={leafHeight} rx="12" className={boxClass} />
                <text x={x + 14} y={leafTop + 24} className="sql-lesson-svg-leaf-title">
                  {leaf.label}
                </text>
                <text x={x + leafWidth - 14} y={leafTop + 24} textAnchor="end" className="sql-lesson-svg-leaf-sub">
                  {leaf.rangeSummary}
                </text>

                {leaf.entries.map((entry, entryIdx) => {
                  const ey = leafTop + 36 + entryIdx * 40;
                  const state = getEntryVisualState(entry.id, step);
                  const isSelected = selectedRowId === entry.rowId;
                  const rowRectClass =
                    state === 'matched'
                      ? 'sql-lesson-entry-box sql-lesson-entry-matched'
                      : state === 'inspected'
                        ? 'sql-lesson-entry-box sql-lesson-entry-inspected'
                        : 'sql-lesson-entry-box';

                  return (
                    <g
                      key={entry.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${leaf.label} entry ${entry.keyLabel}, order ${entry.includeLabel}, TID ${entry.tid}`}
                      aria-pressed={isSelected}
                      className="sql-lesson-svg-interactive"
                      onClick={() => onSelectRow(entry.rowId)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onSelectRow(entry.rowId);
                        }
                      }}
                    >
                      <rect
                        x={x + 10}
                        y={ey}
                        width={leafWidth - 20}
                        height="34"
                        rx="7"
                        className={isSelected ? `${rowRectClass} sql-lesson-entry-selected` : rowRectClass}
                      />
                      <text x={x + 18} y={ey + 21} className="sql-lesson-svg-entry-key">
                        {entry.keyLabel}
                      </text>
                      <text x={x + leafWidth - 18} y={ey + 21} textAnchor="end" className="sql-lesson-svg-entry-tid">
                        {isIndexOnly ? entry.includeLabel.split('  ')[0] : entry.tid}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>

        {/* Bypassed overlay badge during Seq Scan */}
        {step.treeBypassed && (
          <g>
            <rect x="130" y="132" width="520" height="50" rx="12" className="sql-lesson-overlay-pill sql-lesson-overlay-warn" />
            <text x="390" y="162" textAnchor="middle" className="sql-lesson-overlay-text">
              B-Tree Bypassed -- Leading key tenant_id missing -&gt; Seq Scan
            </text>
          </g>
        )}

        {/* Visibility Map bypass badge during Index-Only Scan */}
        {step.visibilityMapHit && (
          <g>
            <rect x="180" y="274" width="420" height="32" rx="9" className="sql-lesson-overlay-pill sql-lesson-overlay-ok" />
            <text x="390" y="295" textAnchor="middle" className="sql-lesson-overlay-text-ok">
              Visibility Map: All-Visible -&gt; 0 Heap Fetches!
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

function BTreeMobileStack({
  scenarioId,
  stepIndex,
  selectedRowId,
  onSelectRow,
}: {
  scenarioId: QueryScenarioId;
  stepIndex: number;
  selectedRowId: string | null;
  onSelectRow: (rowId: string) => void;
}) {
  const scenario = getQueryScenarioById(scenarioId);
  const step = scenario.steps[stepIndex] ?? scenario.steps[0];
  const isIndexOnly = scenarioId === 'index-only';

  return (
    <div className="sql-lesson-btree-mobile" aria-label="Composite B-Tree structure (vertical view)">
      {step.treeBypassed && (
        <div className="sql-lesson-mobile-banner sql-lesson-banner-warn" role="status">
          B-Tree bypassed: leading key <code>tenant_id</code> is omitted, forcing a full Heap Seq Scan.
        </div>
      )}

      {step.visibilityMapHit && (
        <div className="sql-lesson-mobile-banner sql-lesson-banner-ok" role="status">
          Visibility Map: pages all-visible -- 0 Heap Fetches needed!
        </div>
      )}

      <div className={step.treeBypassed ? 'sql-lesson-mobile-tree-dimmed' : 'sql-lesson-mobile-tree'}>
        <div
          className={`sql-lesson-mobile-root ${step.activeRoot ? 'is-active-sky' : ''}`}
        >
          <div className="sql-lesson-mobile-node-head">
            <strong>Root Page</strong>
            <span className="sql-lesson-muted">(tenant_id ASC, created_at DESC)</span>
          </div>
          <div className="sql-lesson-sep-row">
            {BTREE_ROOT.separators.map((sep, idx) => (
              <span
                key={sep}
                className={`sql-lesson-sep-chip mono ${
                  step.activeSeparatorIndex === idx ? 'is-active' : ''
                }`}
              >
                {sep}
              </span>
            ))}
          </div>
        </div>

        <div className="sql-lesson-mobile-leaves">
          {BTREE_LEAVES.map((leaf: BTreeLeafNode, leafIdx) => {
            const isActiveLeaf = step.activeLeafIds.includes(leaf.id) && !step.treeBypassed;
            const isActiveBranch = step.activeBranchIndex === leafIdx && !step.treeBypassed;
            const showSiblingSpill = step.leafSiblingArrow === '2-3' && leaf.id === 'leaf-3';

            return (
              <div key={leaf.id} className="sql-lesson-mobile-leaf-wrap">
                <div className={`sql-lesson-mobile-branch ${isActiveBranch || showSiblingSpill ? 'is-active' : ''}`}>
                  <span className="sql-lesson-mobile-branch-line" aria-hidden="true" />
                  <span className="sql-lesson-mobile-branch-tag mono">
                    {showSiblingSpill
                      ? 'Sibling spill -> Leaf 3'
                      : BTREE_ROOT.branchLabels[leafIdx]}
                  </span>
                </div>

                <div className={`sql-lesson-mobile-leaf ${isActiveLeaf ? 'is-active-sky' : ''}`}>
                  <div className="sql-lesson-mobile-node-head">
                    <strong>{leaf.label}</strong>
                    <span className="sql-lesson-muted">{leaf.rangeSummary}</span>
                  </div>
                  <div className="sql-lesson-mobile-entries">
                    {leaf.entries.map((entry) => {
                      const state = getEntryVisualState(entry.id, step);
                      const isSelected = selectedRowId === entry.rowId;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          aria-pressed={isSelected}
                          className={`sql-lesson-mobile-entry is-${state} ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => onSelectRow(entry.rowId)}
                        >
                          <span className="mono">{entry.keyLabel}</span>
                          <span className="sql-lesson-mobile-entry-meta mono">
                            {isIndexOnly ? entry.includeLabel : entry.tid}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BTreeQueryVisual() {
  const [scenarioId, setScenarioId] = useState<QueryScenarioId>('composite-seek');
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const scenario = useMemo(() => getQueryScenarioById(scenarioId), [scenarioId]);
  const safeStepIdx = Math.min(stepIdx, scenario.steps.length - 1);
  const step = scenario.steps[safeStepIdx] ?? scenario.steps[0];

  const handleSelectScenario = useCallback((nextId: QueryScenarioId) => {
    setScenarioId(nextId);
    setStepIdx(0);
    setIsPlaying(false);
    setSelectedRowId(null);
  }, []);

  const { getTabProps } = useTablistKeyboardNav<QueryScenarioId>(
    QUERY_SCENARIO_IDS,
    scenarioId,
    handleSelectScenario,
  );

  useEffect(() => {
    if (!isPlaying) return;
    if (safeStepIdx >= scenario.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIdx(safeStepIdx + 1), prefersReducedMotion ? 3000 : 2300);
    return () => window.clearTimeout(timer);
  }, [isPlaying, safeStepIdx, scenario.steps.length, prefersReducedMotion]);

  const handlePlayToggle = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (safeStepIdx >= scenario.steps.length - 1) {
      setStepIdx(0);
    }
    setIsPlaying(true);
  };

  const selectedRow = useMemo(
    () => ORDERS_HEAP_ROWS.find((row) => row.id === selectedRowId) ?? null,
    [selectedRowId],
  );

  const verdictToneClass =
    scenario.verdict === 'fastest' || scenario.verdict === 'fast'
      ? 'sql-lesson-pill-ok'
      : scenario.verdict === 'partial'
        ? 'sql-lesson-pill-warn'
        : 'sql-lesson-pill-err';

  return (
    <section
      className="sql-lesson-card"
      aria-label="Interactive Composite B-Tree Traversal and Query Execution Visualizer"
    >
      <header className="sql-lesson-header">
        <div className="sql-lesson-header-copy">

          <h2 className="sql-lesson-title">How a B-tree finds matching orders</h2>
          <p className="sql-lesson-subtitle">
            Change the query and trace an illustrative plan through eight orders. Real plans depend on table statistics and costs.
          </p>
        </div>
        <span className={`sql-lesson-pill ${verdictToneClass}`}>{scenario.verdictLabel}</span>
      </header>

      {/* Scenario switcher */}
      <div
        className="sql-lesson-tabs"
        role="tablist"
        aria-label="SQL query execution scenarios"
      >
        {SQL_QUERY_SCENARIOS.map((item) => {
          const active = item.id === scenarioId;
          const navProps = getTabProps(item.id);
          return (
            <button
              key={item.id}
              id={`sql-btree-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="sql-btree-panel"
              className={`sql-lesson-tab ${active ? 'is-active' : ''}`}
              onClick={() => handleSelectScenario(item.id)}
              {...navProps}
            >
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <div
        id="sql-btree-panel"
        role="tabpanel"
        aria-labelledby={`sql-btree-tab-${scenarioId}`}
        className="sql-lesson-body"
      >
        {/* SQL Query & Index Signature */}
        <div className="sql-lesson-sql-box">
          <div className="sql-lesson-sql-meta">
            <span className="sql-lesson-sql-tag">Index</span>
            <code className="sql-lesson-index-def">
              idx_orders_tenant_ts (tenant_id, created_at DESC) INCLUDE (order_id, amount_cents, status)
            </code>
          </div>
          <pre className="sql-lesson-sql-pre">
            {scenario.sqlLines.map((line, i) => (
              <span key={i} className={`sql-lesson-sql-line tone-${line.tone ?? 'neutral'}`}>
                {line.text}
                {'\n'}
              </span>
            ))}
          </pre>
        </div>

        {/* Stepper & Playback Controls */}
        <div className="sql-lesson-controls" role="group" aria-label="Traversal playback controls">
          <div className="sql-lesson-control-buttons">
            <button
              type="button"
              className="sql-lesson-btn"
              disabled={safeStepIdx === 0}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((prev) => Math.max(0, prev - 1));
              }}
            >
              <ArrowLeftIcon size={14} />
              <span>Prev</span>
            </button>

            <button
              type="button"
              className={`sql-lesson-btn sql-lesson-btn-amber ${isPlaying ? 'is-playing' : ''}`}
              onClick={handlePlayToggle}
              aria-pressed={isPlaying}
            >
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
              <span>{isPlaying ? 'Pause' : safeStepIdx >= scenario.steps.length - 1 ? 'Replay' : 'Play'}</span>
            </button>

            <button
              type="button"
              className="sql-lesson-btn"
              disabled={safeStepIdx >= scenario.steps.length - 1}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((prev) => Math.min(scenario.steps.length - 1, prev + 1));
              }}
            >
              <span>Next</span>
              <ArrowRightIcon size={14} />
            </button>

            <button
              type="button"
              className="sql-lesson-btn sql-lesson-btn-ghost"
              onClick={() => {
                setIsPlaying(false);
                setStepIdx(0);
              }}
              aria-label="Reset traversal to step 1"
            >
              <ResetIcon />
              <span>Reset</span>
            </button>
          </div>

          <div className="sql-lesson-step-dots" role="group" aria-label="Jump to traversal step">
            {scenario.steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                className={`sql-lesson-step-dot ${idx === safeStepIdx ? 'is-active' : idx < safeStepIdx ? 'is-done' : ''}`}
                aria-current={idx === safeStepIdx ? 'step' : undefined}
                aria-label={`Step ${idx + 1}: ${s.title}`}
                onClick={() => {
                  setIsPlaying(false);
                  setStepIdx(idx);
                }}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>

        {/* Step explanation (live region) */}
        <div className="sql-lesson-callout" aria-live="polite">
          <div className="sql-lesson-callout-head">
            <strong className="sql-lesson-callout-title">{step.title}</strong>
            <span className="sql-lesson-step-counter mono">
              Step {safeStepIdx + 1} / {scenario.steps.length}
            </span>
          </div>
          <p className="sql-lesson-callout-text">{step.caption}</p>
        </div>

        {/* Illustrated B-Tree (Desktop SVG + Mobile Vertical Tree) */}
        <div className="sql-lesson-stage">
          <BTreeDesktopSvg
            scenarioId={scenarioId}
            stepIndex={safeStepIdx}
            selectedRowId={selectedRowId}
            onSelectRow={(rowId) => setSelectedRowId((prev) => (prev === rowId ? null : rowId))}
          />
          <BTreeMobileStack
            scenarioId={scenarioId}
            stepIndex={safeStepIdx}
            selectedRowId={selectedRowId}
            onSelectRow={(rowId) => setSelectedRowId((prev) => (prev === rowId ? null : rowId))}
          />
        </div>

        {/* Heap Table Pages */}
        <div className="sql-lesson-heap-section">
          <div className="sql-lesson-section-bar">
            <h3 className="sql-lesson-section-heading">
              Heap Table Pages (<code>orders</code> -- unsorted disk order)
            </h3>
            <span className="sql-lesson-legend">
              <span className="sql-lesson-legend-item">
                <span className="sql-lesson-swatch swatch-ok" aria-hidden="true" />
                Matched
              </span>
              <span className="sql-lesson-legend-item">
                <span className="sql-lesson-swatch swatch-warn" aria-hidden="true" />
                Scanned
              </span>
              <span className="sql-lesson-legend-item">
                <span className="sql-lesson-swatch swatch-sky" aria-hidden="true" />
                Active Page
              </span>
            </span>
          </div>

          <div className="sql-lesson-heap-grid">
            {HEAP_PAGE_NUMBERS.map((pageNum) => {
              const pageRows = ORDERS_HEAP_ROWS.filter((r) => r.heapPage === pageNum);
              const pageActive = step.activeHeapPages.includes(pageNum);
              const pageSkippedByVm = step.visibilityMapHit;

              return (
                <div
                  key={pageNum}
                  className={`sql-lesson-heap-page ${
                    pageActive ? 'is-active' : pageSkippedByVm ? 'is-vm-skipped' : ''
                  }`}
                >
                  <div className="sql-lesson-heap-page-head">
                    <strong>Heap Page {pageNum}</strong>
                    <span className="sql-lesson-heap-tag">
                      {pageActive
                        ? 'Read'
                        : pageSkippedByVm
                          ? 'Skipped (VM)'
                          : 'Untouched'}
                    </span>
                  </div>
                  <div className="sql-lesson-heap-rows">
                    {pageRows.map((row) => {
                      const state = getRowVisualState(row.id, step);
                      const isSelected = selectedRowId === row.id;
                      return (
                        <button
                          key={row.id}
                          type="button"
                          aria-pressed={isSelected}
                          className={`sql-lesson-heap-row is-${state} ${isSelected ? 'is-selected' : ''}`}
                          onClick={() =>
                            setSelectedRowId((prev) => (prev === row.id ? null : row.id))
                          }
                        >
                          <div className="sql-lesson-heap-row-top">
                            <span className="mono">
                              #{row.orderId} &middot; T-{row.tenantId}
                            </span>
                            <span className="sql-lesson-row-badge">
                              {state === 'matched'
                                ? pageSkippedByVm
                                  ? 'FROM LEAF'
                                  : 'MATCH'
                                : state === 'scanned'
                                  ? 'DISCARD'
                                  : row.tid}
                            </span>
                          </div>
                          <div className="sql-lesson-heap-row-sub">
                            <span className="mono">{row.shortDate}</span>
                            <span className="mono">
                              {row.amountUsd} &middot; {row.status}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedRow && (
            <div className="sql-lesson-inspector-note" role="status">
              <strong>
                Inspecting Order #{selectedRow.orderId} (TID {selectedRow.tid}):
              </strong>{' '}
              <code>tenant_id = {selectedRow.tenantId}</code>,{' '}
              <code>created_at = {selectedRow.createdAt}</code>, {selectedRow.amountUsd} ({selectedRow.status}) on Heap Page {selectedRow.heapPage}.
            </div>
          )}
        </div>

        {/* EXPLAIN (ANALYZE, BUFFERS) Comparison Metrics */}
        <div className="sql-lesson-metrics" aria-label="Execution plan metrics">
          <div className="sql-lesson-metric">
            <span className="sql-lesson-metric-label">Planner Node</span>
            <strong className="sql-lesson-metric-value">{scenario.planNode}</strong>
          </div>
          <div className="sql-lesson-metric">
            <span className="sql-lesson-metric-label">Pages Read (step / total)</span>
            <strong className="sql-lesson-metric-value mono">
              {step.pagesTouchedSoFar} / {scenario.totalPagesRead}
            </strong>
          </div>
          <div className="sql-lesson-metric">
            <span className="sql-lesson-metric-label">Heap Fetches</span>
            <strong className="sql-lesson-metric-value mono">{scenario.heapFetches}</strong>
          </div>
          <div className="sql-lesson-metric">
            <span className="sql-lesson-metric-label">Examined -&gt; Returned</span>
            <strong className="sql-lesson-metric-value mono">
              {scenario.rowsExamined} -&gt; {scenario.rowsReturned} rows
            </strong>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
 * Visual 2: Interactive PostgreSQL MVCC Snapshot Timeline & Tuple Versions
 * ============================================================================ */

function MvccSnapshotVisual() {
  const [scenarioId, setScenarioId] = useState<MvccScenarioId>('repeatable-read');
  const [stepIdx, setStepIdx] = useState(3);
  const [readerId, setReaderId] = useState<string>('snap-101');
  const [selectedTupleId, setSelectedTupleId] = useState<string>('v1');
  const [isPlaying, setIsPlaying] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();

  const scenario = useMemo(() => getMvccScenarioById(scenarioId), [scenarioId]);
  const safeStepIdx = Math.min(stepIdx, scenario.steps.length - 1);
  const step = scenario.steps[safeStepIdx] ?? scenario.steps[0];

  const activeSnapshot = useMemo(
    () => scenario.snapshots.find((s) => s.id === readerId) ?? scenario.snapshots[0],
    [scenario.snapshots, readerId],
  );

  const handleSelectScenario = useCallback((nextId: MvccScenarioId) => {
    const nextScenario = getMvccScenarioById(nextId);
    setScenarioId(nextId);
    setReaderId(nextScenario.snapshots[0].id);
    setSelectedTupleId(nextScenario.tuples[0].id);
    // Start at an illuminating mid-scenario step so Step 1 immediately communicates the concept
    const defaultStep = nextId === 'repeatable-read' ? 3 : nextId === 'aborted-writer' ? 2 : 3;
    setStepIdx(Math.min(defaultStep, nextScenario.steps.length - 1));
    setIsPlaying(false);
  }, []);

  const { getTabProps } = useTablistKeyboardNav<MvccScenarioId>(
    MVCC_SCENARIO_IDS,
    scenarioId,
    handleSelectScenario,
  );

  useEffect(() => {
    if (!isPlaying) return;
    if (safeStepIdx >= scenario.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIdx(safeStepIdx + 1), prefersReducedMotion ? 3000 : 2300);
    return () => window.clearTimeout(timer);
  }, [isPlaying, safeStepIdx, scenario.steps.length, prefersReducedMotion]);

  const handleSelectReader = (nextSnapId: string) => {
    setReaderId(nextSnapId);
    const snap = scenario.snapshots.find((s) => s.id === nextSnapId);
    if (snap && safeStepIdx < snap.takenAtStep) {
      setIsPlaying(false);
      setStepIdx(snap.takenAtStep);
    }
  };

  const handlePlayToggle = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (safeStepIdx >= scenario.steps.length - 1) {
      setStepIdx(0);
    }
    setIsPlaying(true);
  };

  const tupleEvaluations = useMemo(
    () =>
      scenario.tuples.map((tuple) => ({
        tuple,
        result: evaluateTupleVisibility(tuple, activeSnapshot, step, scenario),
      })),
    [scenario, activeSnapshot, step],
  );

  const selectedEntry =
    tupleEvaluations.find((item) => item.tuple.id === selectedTupleId) ?? tupleEvaluations[0];

  const visibleTuple = tupleEvaluations.find((item) => item.result.visible)?.tuple ?? null;
  const oldestActiveXmin = getOldestActiveXmin(scenario, step);

  const hasPinnedTuple = tupleEvaluations.some((item) => item.result.vacuumStatus === 'pinned');
  const statusPillClass =
    step.vacuumRan && !hasPinnedTuple
      ? 'sql-lesson-pill-ok'
      : hasPinnedTuple && step.vacuumRan
        ? 'sql-lesson-pill-err'
        : hasPinnedTuple
          ? 'sql-lesson-pill-warn'
          : 'sql-lesson-pill-sky';

  return (
    <section
      className="sql-lesson-card"
      aria-label="Interactive PostgreSQL MVCC Snapshot Timeline and Tuple Version Explorer"
    >
      <header className="sql-lesson-header">
        <div className="sql-lesson-header-copy">

          <h2 className="sql-lesson-title">Which version can each reader see?</h2>
          <p className="sql-lesson-subtitle">
            Move through the transaction timeline and switch readers to see which changes are visible.
          </p>
        </div>
        <span className={`sql-lesson-pill ${statusPillClass}`}>{step.vacuumStatusLabel}</span>
      </header>

      {/* Scenario switcher */}
      <div
        className="sql-lesson-tabs"
        role="tablist"
        aria-label="PostgreSQL MVCC scenarios"
      >
        {MVCC_SCENARIOS.map((item) => {
          const active = item.id === scenarioId;
          const navProps = getTabProps(item.id);
          return (
            <button
              key={item.id}
              id={`sql-mvcc-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="sql-mvcc-panel"
              className={`sql-lesson-tab ${active ? 'is-active' : ''}`}
              onClick={() => handleSelectScenario(item.id)}
              {...navProps}
            >
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <div
        id="sql-mvcc-panel"
        role="tabpanel"
        aria-labelledby={`sql-mvcc-tab-${scenarioId}`}
        className="sql-lesson-body"
      >
        {/* Interactive Controls: Playback + Reader Perspective */}
        <div className="sql-lesson-controls">
          <div className="sql-lesson-control-buttons" role="group" aria-label="Timeline playback controls">
            <button
              type="button"
              className="sql-lesson-btn"
              disabled={safeStepIdx === 0}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((prev) => Math.max(0, prev - 1));
              }}
            >
              <ArrowLeftIcon size={14} />
              <span>Prev</span>
            </button>

            <button
              type="button"
              className={`sql-lesson-btn sql-lesson-btn-amber ${isPlaying ? 'is-playing' : ''}`}
              onClick={handlePlayToggle}
              aria-pressed={isPlaying}
            >
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
              <span>{isPlaying ? 'Pause' : safeStepIdx >= scenario.steps.length - 1 ? 'Replay' : 'Play'}</span>
            </button>

            <button
              type="button"
              className="sql-lesson-btn"
              disabled={safeStepIdx >= scenario.steps.length - 1}
              onClick={() => {
                setIsPlaying(false);
                setStepIdx((prev) => Math.min(scenario.steps.length - 1, prev + 1));
              }}
            >
              <span>Next</span>
              <ArrowRightIcon size={14} />
            </button>
          </div>

          <div className="sql-lesson-reader-group" role="group" aria-label="Select reader snapshot perspective">
            <span className="sql-lesson-control-label">Reader:</span>
            {scenario.snapshots.map((snap) => {
              const active = snap.id === activeSnapshot.id;
              return (
                <button
                  key={snap.id}
                  type="button"
                  aria-pressed={active}
                  className={`sql-lesson-reader-pill ${active ? 'is-active' : ''}`}
                  onClick={() => handleSelectReader(snap.id)}
                >
                  {snap.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Snapshot Timeline Rail & Scrubber */}
        <div className="sql-lesson-timeline-panel">
          <div className="sql-lesson-timeline-track" role="group" aria-label="MVCC timeline milestones">
            {scenario.steps.map((s, idx) => {
              const isCurrent = idx === safeStepIdx;
              const isPast = idx < safeStepIdx;
              const isSnapshotOrigin = idx === activeSnapshot.takenAtStep;
              return (
                <button
                  key={s.timeLabel}
                  type="button"
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`sql-lesson-time-node ${
                    isCurrent ? 'is-current' : isPast ? 'is-past' : ''
                  } ${isSnapshotOrigin ? 'is-snap-origin' : ''}`}
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIdx(idx);
                  }}
                >
                  <span className="sql-lesson-time-code mono">{s.timeLabel}</span>
                  <span className="sql-lesson-time-label">{s.shortLabel}</span>
                  {isSnapshotOrigin && (
                    <span className="sql-lesson-snap-flag">Snap taken</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="sql-lesson-scrubber-row">
            <label htmlFor={`mvcc-scrub-${scenarioId}`} className="sql-lesson-scrubber-label">
              Scrub time:
            </label>
            <input
              id={`mvcc-scrub-${scenarioId}`}
              type="range"
              min={0}
              max={scenario.steps.length - 1}
              step={1}
              value={safeStepIdx}
              aria-valuetext={`${step.timeLabel}: ${step.shortLabel}`}
              className="sql-lesson-range"
              onChange={(event) => {
                setIsPlaying(false);
                setStepIdx(Number(event.target.value));
              }}
            />
            <span className="sql-lesson-step-counter mono">
              {step.timeLabel} / t{scenario.steps.length - 1}
            </span>
          </div>

          {/* Lane events happening at current time */}
          <div className="sql-lesson-lane-events">
            {step.events.map((ev, idx) => (
              <div key={idx} className={`sql-lesson-lane-chip tone-${ev.tone}`}>
                <span className="sql-lesson-lane-tag">{ev.lane}</span>
                <span>{ev.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Active Step Narrative */}
        <div className="sql-lesson-callout" aria-live="polite">
          <div className="sql-lesson-callout-head">
            <strong className="sql-lesson-callout-title">{step.headline}</strong>
          </div>
          <p className="sql-lesson-callout-text">{step.explanation}</p>
        </div>

        {/* Active Reader Snapshot Header Ribbon */}
        <div className="sql-lesson-snapshot-ribbon">
          <div className="sql-lesson-snap-struct">
            <span className="sql-lesson-snap-title">{activeSnapshot.label}</span>
            <div className="sql-lesson-snap-fields mono">
              <span>snap.xmin = {activeSnapshot.xmin}</span>
              <span>snap.xmax = {activeSnapshot.xmax}</span>
              <span>
                snap.xip = [{activeSnapshot.xip.join(', ')}]
              </span>
              {oldestActiveXmin !== null && (
                <span className="sql-lesson-horizon-tag">
                  oldest active xmin = {oldestActiveXmin}
                </span>
              )}
            </div>
          </div>
          <div className="sql-lesson-snap-readout">
            <span className="sql-lesson-readout-label">SELECT returns:</span>
            <strong className="sql-lesson-readout-val">
              {safeStepIdx < activeSnapshot.takenAtStep
                ? `Not open yet (t${activeSnapshot.takenAtStep})`
                : visibleTuple
                  ? `${visibleTuple.valueLabel} (${visibleTuple.versionLabel})`
                  : 'No visible version'}
            </strong>
          </div>
        </div>

        {/* Heap Tuple Version Cards */}
        <div className="sql-lesson-tuples-section">
          <div className="sql-lesson-section-bar">
            <h3 className="sql-lesson-section-heading">
              Heap Versions on Disk for <code>{scenario.rowTitle}</code>
            </h3>
            <span className="sql-lesson-muted">Click any version to inspect its xmin/xmax check</span>
          </div>

          <div className="sql-lesson-tuples-grid">
            {tupleEvaluations.map(({ tuple, result }) => {
              const isSelected = selectedEntry?.tuple.id === tuple.id;
              const cardStateClass = !result.existsAtStep
                ? 'state-unwritten'
                : result.vacuumStatus === 'reclaimed'
                  ? 'state-reclaimed'
                  : result.visible
                    ? 'state-visible'
                    : result.xminStatus === 'aborted'
                      ? 'state-aborted'
                      : result.vacuumStatus === 'pinned'
                        ? 'state-pinned'
                        : 'state-invisible';

              return (
                <button
                  key={tuple.id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`sql-lesson-tuple-card ${cardStateClass} ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setSelectedTupleId(tuple.id)}
                >
                  <div className="sql-lesson-tuple-head">
                    <span className="sql-lesson-tuple-name">{tuple.versionLabel}</span>
                    <span className={`sql-lesson-verdict-badge ${cardStateClass}`}>
                      {result.visible && <CheckIcon size={13} />}
                      {!result.visible && result.existsAtStep && result.readerActiveAtStep && (
                        <XMarkIcon size={13} />
                      )}
                      <span>{result.verdictLabel}</span>
                    </span>
                  </div>

                  <div className="sql-lesson-tuple-value">{tuple.valueLabel}</div>

                  <div className="sql-lesson-tuple-headers mono">
                    <span>
                      xmin = {tuple.xmin}{' '}
                      <em className="sql-lesson-tx-state">({result.xminStatus})</em>
                    </span>
                    <span>
                      xmax = {result.effectiveXmax ?? 0}
                      {result.xmaxStatus && (
                        <>
                          {' '}
                          <em className="sql-lesson-tx-state">({result.xmaxStatus})</em>
                        </>
                      )}
                    </span>
                  </div>

                  {result.vacuumStatus === 'pinned' && (
                    <div className="sql-lesson-tuple-foot foot-warn">
                      VACUUM pinned (horizon {oldestActiveXmin})
                    </div>
                  )}
                  {result.vacuumStatus === 'reclaimed' && (
                    <div className="sql-lesson-tuple-foot foot-muted">
                      Space freed by VACUUM
                    </div>
                  )}
                  {result.vacuumStatus === 'reclaimable' && (
                    <div className="sql-lesson-tuple-foot foot-err">
                      Dead tuple awaiting VACUUM
                    </div>
                  )}
                  {result.vacuumStatus === 'live' && result.existsAtStep && (
                    <div className="sql-lesson-tuple-foot foot-ok">
                      Active heap tuple
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Visibility Formula Inspector */}
        {selectedEntry && (
          <div className="sql-lesson-formula-inspector" aria-live="polite">
            <div className="sql-lesson-inspector-head">
              <strong>
                Visibility Check: {selectedEntry.tuple.versionLabel} ({selectedEntry.tuple.valueLabel}) for {activeSnapshot.shortLabel}
              </strong>
              <span className={`sql-lesson-pill ${selectedEntry.result.visible ? 'sql-lesson-pill-ok' : 'sql-lesson-pill-sky'}`}>
                {selectedEntry.result.verdictLabel}
              </span>
            </div>

            <div className="sql-lesson-clause-list">
              <div className="sql-lesson-clause">
                <span className={`sql-lesson-clause-badge ${selectedEntry.result.creatorOk ? 'is-pass' : 'is-fail'}`}>
                  {selectedEntry.result.creatorOk ? 'PASS' : 'FAIL'}
                </span>
                <div>
                  <strong>1. Creator (xmin):</strong> {selectedEntry.result.creatorReason}
                </div>
              </div>

              <div className="sql-lesson-clause">
                <span className={`sql-lesson-clause-badge ${selectedEntry.result.deleterOk ? 'is-pass' : 'is-fail'}`}>
                  {selectedEntry.result.deleterOk ? 'PASS' : 'FAIL'}
                </span>
                <div>
                  <strong>2. Deleter (xmax):</strong> {selectedEntry.result.deleterReason}
                </div>
              </div>

              <div className="sql-lesson-clause">
                <span
                  className={`sql-lesson-clause-badge ${
                    selectedEntry.result.vacuumStatus === 'pinned'
                      ? 'is-warn'
                      : selectedEntry.result.vacuumStatus === 'reclaimed' ||
                          selectedEntry.result.vacuumStatus === 'live'
                        ? 'is-pass'
                        : 'is-info'
                  }`}
                >
                  VACUUM
                </span>
                <div>
                  <strong>3. Reclamation Horizon:</strong> {selectedEntry.result.vacuumReason}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function SqlVisuals({ visual }: { visual: VisualSpec }) {
  if (visual.id === 'flow-ch-0-3-sql-mvcc') {
    return <BTreeQueryVisual />;
  }

  if (visual.id === 'struct-0-3-mvcc-snapshot') {
    return <MvccSnapshotVisual />;
  }

  return null;
}
