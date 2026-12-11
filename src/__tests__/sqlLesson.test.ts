import { describe, it, expect } from 'vitest';
import {
  BTREE_LEAVES,
  BTREE_ROOT,
  MVCC_SCENARIOS,
  ORDERS_HEAP_ROWS,
  SQL_QUERY_SCENARIOS,
  compareCompositeKey,
  evaluateTupleVisibility,
  getEntryVisualState,
  getMvccScenarioById,
  getOldestActiveXmin,
  getQueryScenarioById,
  getRowVisualState,
} from '../engines/sqlLesson';

describe('sqlLesson pure B-Tree & query plan engine', () => {
  it('maintains strict composite (tenant_id ASC, created_at DESC) order across leaves and root separators', () => {
    const allEntries = BTREE_LEAVES.flatMap((leaf) => leaf.entries);
    expect(allEntries).toHaveLength(ORDERS_HEAP_ROWS.length);

    // Every leaf entry maps to a unique heap row
    const rowIds = new Set(allEntries.map((e) => e.rowId));
    expect(rowIds.size).toBe(ORDERS_HEAP_ROWS.length);

    // Strict lexicographical ascending order across concatenated leaves
    for (let i = 1; i < allEntries.length; i += 1) {
      expect(compareCompositeKey(allEntries[i - 1], allEntries[i])).toBeLessThan(0);
    }

    // Root separator 0 partitions Leaf 1 (< sep0) and Leaf 2 (>= sep0, < sep1)
    const [sep0, sep1] = BTREE_ROOT.separatorKeys;
    for (const entry of BTREE_LEAVES[0].entries) {
      expect(compareCompositeKey(entry, sep0)).toBeLessThan(0);
    }
    for (const entry of BTREE_LEAVES[1].entries) {
      expect(compareCompositeKey(entry, sep0)).toBeGreaterThanOrEqual(0);
      expect(compareCompositeKey(entry, sep1)).toBeLessThan(0);
    }
    for (const entry of BTREE_LEAVES[2].entries) {
      expect(compareCompositeKey(entry, sep1)).toBeGreaterThanOrEqual(0);
    }
  });

  it('matches exact ground-truth SQL rows across all 4 query scenarios', () => {
    const tenant42Nov22 = ORDERS_HEAP_ROWS.filter(
      (r) => r.tenantId === 42 && r.day === '2026-11-22',
    ).map((r) => r.id);
    const anyTenantNov22 = ORDERS_HEAP_ROWS.filter((r) => r.day === '2026-11-22').map((r) => r.id);

    const seek = getQueryScenarioById('composite-seek');
    const seekFinal = seek.steps[seek.steps.length - 1];
    expect([...seekFinal.matchedRowIds].sort()).toEqual([...tenant42Nov22].sort());
    expect(seek.heapFetches).toBe(2);
    expect(seekFinal.treeBypassed).toBe(false);

    const indexOnly = getQueryScenarioById('index-only');
    const ioFinal = indexOnly.steps[indexOnly.steps.length - 1];
    expect([...ioFinal.matchedRowIds].sort()).toEqual([...tenant42Nov22].sort());
    expect(indexOnly.heapFetches).toBe(0);
    expect(ioFinal.visibilityMapHit).toBe(true);
    expect(indexOnly.totalPagesRead).toBeLessThan(seek.totalPagesRead);

    const missingPrefix = getQueryScenarioById('missing-prefix');
    const mpFinal = missingPrefix.steps[missingPrefix.steps.length - 1];
    expect([...mpFinal.matchedRowIds].sort()).toEqual([...anyTenantNov22].sort());
    expect(mpFinal.treeBypassed).toBe(true);
    expect(missingPrefix.rowsExamined).toBe(ORDERS_HEAP_ROWS.length);

    const nonSargable = getQueryScenarioById('non-sargable');
    const nsFinal = nonSargable.steps[nonSargable.steps.length - 1];
    expect([...nsFinal.matchedRowIds].sort()).toEqual([...tenant42Nov22].sort());
    expect(nsFinal.leafSiblingArrow).toBe('2-3');
    expect(nonSargable.heapFetches).toBeGreaterThan(seek.heapFetches);
  });

  it('reports consistent row and entry visual states', () => {
    expect(SQL_QUERY_SCENARIOS).toHaveLength(4);
    const missingPrefix = getQueryScenarioById('missing-prefix');
    const step2 = missingPrefix.steps[1];
    expect(getRowVisualState('r3', step2)).toBe('matched');
    expect(getRowVisualState('r1', step2)).toBe('scanned');
    expect(getRowVisualState('r8', step2)).toBe('idle');

    const seek = getQueryScenarioById('composite-seek');
    const seekStep2 = seek.steps[1];
    expect(getEntryVisualState('e4', seekStep2)).toBe('matched');
    expect(getEntryVisualState('e3', seekStep2)).toBe('inspected');
    expect(getEntryVisualState('e1', seekStep2)).toBe('idle');
  });
});

describe('sqlLesson pure PostgreSQL MVCC visibility engine', () => {
  it('enforces Repeatable Read isolation and VACUUM horizon pinning', () => {
    expect(MVCC_SCENARIOS).toHaveLength(3);
    const rr = getMvccScenarioById('repeatable-read');
    const tx101 = rr.snapshots[0];
    const tx103 = rr.snapshots[1];
    const [v1, v2] = rr.tuples;

    // t3: Tx 102 committed v2 ($150), Tx 101 still reads v1 ($100) and pins v1
    const t3 = rr.steps[3];
    const v1For101 = evaluateTupleVisibility(v1, tx101, t3, rr);
    const v2For101 = evaluateTupleVisibility(v2, tx101, t3, rr);
    expect(v1For101.visible).toBe(true);
    expect(v1For101.vacuumStatus).toBe('pinned');
    expect(v2For101.visible).toBe(false);
    expect(v2For101.creatorOk).toBe(false);

    // t4: Concurrent fresh reader Tx 103 reads v2 ($150) while Tx 101 still reads v1 ($100)
    const t4 = rr.steps[4];
    expect(evaluateTupleVisibility(v1, tx103, t4, rr).visible).toBe(false);
    expect(evaluateTupleVisibility(v2, tx103, t4, rr).visible).toBe(true);
    expect(evaluateTupleVisibility(v1, tx101, t4, rr).visible).toBe(true);

    // t5: Tx 101 closed -> VACUUM reclaims v1
    const t5 = rr.steps[5];
    const v1AfterVac = evaluateTupleVisibility(v1, tx103, t5, rr);
    expect(v1AfterVac.vacuumStatus).toBe('reclaimed');
    expect(v1AfterVac.verdictLabel).toBe('RECLAIMED');
  });

  it('prevents dirty reads on uncommitted/aborted writes and reclaims aborted bloat', () => {
    const aborted = getMvccScenarioById('aborted-writer');
    const tx104 = aborted.snapshots[0];
    const [v1, v2] = aborted.tuples;

    // t2: Tx 103 still in-progress -> Tx 104 sees v1 ($100), not v2 ($999)
    const t2 = aborted.steps[2];
    expect(evaluateTupleVisibility(v1, tx104, t2, aborted).visible).toBe(true);
    expect(evaluateTupleVisibility(v2, tx104, t2, aborted).visible).toBe(false);

    // t3: Tx 103 ROLLBACK -> v1 remains live, v2 is aborted bloat
    const t3 = aborted.steps[3];
    const v1PostAbort = evaluateTupleVisibility(v1, tx104, t3, aborted);
    const v2PostAbort = evaluateTupleVisibility(v2, tx104, t3, aborted);
    expect(v1PostAbort.visible).toBe(true);
    expect(v1PostAbort.vacuumStatus).toBe('live');
    expect(v2PostAbort.visible).toBe(false);
    expect(v2PostAbort.verdictLabel).toBe('ABORTED');
    expect(v2PostAbort.vacuumStatus).toBe('reclaimable');

    // t4: Autovacuum reclaims aborted v2
    const t4 = aborted.steps[4];
    expect(evaluateTupleVisibility(v2, tx104, t4, aborted).vacuumStatus).toBe('reclaimed');
  });

  it('enforces snap.xip[] exclusion (Chapter 0.3 q-0-3-4) and idle-in-transaction VACUUM pinning', () => {
    const xipScenario = getMvccScenarioById('xip-vacuum-pin');
    const tx105 = xipScenario.snapshots[0]; // snap.xmin=104, snap.xmax=110, snap.xip=[104, 108]
    const tx111 = xipScenario.snapshots[1];
    const [v1, v2, v3] = xipScenario.tuples;

    // t3: Tx 104 & Tx 110 both committed, yet Tx 105 STILL cannot see v2 (xmin=104 in snap.xip[])
    const t3 = xipScenario.steps[3];
    expect(evaluateTupleVisibility(v1, tx105, t3, xipScenario).visible).toBe(true);
    const v2For105 = evaluateTupleVisibility(v2, tx105, t3, xipScenario);
    expect(v2For105.visible).toBe(false);
    expect(v2For105.creatorReason).toContain('snap.xip');
    expect(evaluateTupleVisibility(v3, tx105, t3, xipScenario).visible).toBe(false);

    // t4: Autovacuum runs while Tx 105 is idle -> pinned by oldestActiveXmin=104
    const t4 = xipScenario.steps[4];
    expect(getOldestActiveXmin(xipScenario, t4)).toBe(104);
    expect(evaluateTupleVisibility(v1, tx111, t4, xipScenario).vacuumStatus).toBe('pinned');
    expect(evaluateTupleVisibility(v2, tx111, t4, xipScenario).vacuumStatus).toBe('pinned');
    expect(evaluateTupleVisibility(v3, tx111, t4, xipScenario).visible).toBe(true);

    // t5: Timeout kills Tx 105 -> oldest horizon advances to 111 -> v1 & v2 reclaimed
    const t5 = xipScenario.steps[5];
    expect(getOldestActiveXmin(xipScenario, t5)).toBe(111);
    expect(evaluateTupleVisibility(v1, tx111, t5, xipScenario).vacuumStatus).toBe('reclaimed');
    expect(evaluateTupleVisibility(v2, tx111, t5, xipScenario).vacuumStatus).toBe('reclaimed');
    expect(evaluateTupleVisibility(v3, tx111, t5, xipScenario).visible).toBe(true);
  });
});
