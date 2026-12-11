/**
 * Pure Node-safe simulation engine for Chapter 0.3 SQL Internals teaching visuals:
 *  1. Composite B-Tree (tenant_id ASC, created_at DESC) INCLUDE (...) traversal vs Seq Scan
 *  2. PostgreSQL MVCC snapshot visibility (xmin / xmax / snap.xip[]) & VACUUM horizon
 *
 * Zero React imports, zero browser globals, zero network calls.
 */

export interface OrderRow {
  id: string;
  orderId: number;
  tenantId: number;
  createdAt: string;
  shortDate: string;
  day: string;
  amountUsd: string;
  status: 'PAID' | 'OPEN';
  heapPage: 1 | 2 | 3;
  tid: string;
}

export interface BTreeLeafEntry {
  id: string;
  rowId: string;
  tenantId: number;
  createdAt: string;
  shortDate: string;
  keyLabel: string;
  includeLabel: string;
  tid: string;
}

export type BTreeLeafId = 'leaf-1' | 'leaf-2' | 'leaf-3';

export interface BTreeLeafNode {
  id: BTreeLeafId;
  label: string;
  rangeSummary: string;
  entries: readonly BTreeLeafEntry[];
}

export interface BTreeRootNode {
  id: 'root';
  label: string;
  separators: readonly [string, string];
  separatorKeys: readonly [
    { tenantId: number; createdAt: string },
    { tenantId: number; createdAt: string },
  ];
  branchLabels: readonly [string, string, string];
}

export type QueryScenarioId =
  | 'composite-seek'
  | 'index-only'
  | 'missing-prefix'
  | 'non-sargable';

export interface SqlCodeLine {
  text: string;
  tone?: 'neutral' | 'good' | 'sky' | 'warn' | 'bad';
}

export interface BTreeTraversalStep {
  id: string;
  title: string;
  caption: string;
  activeRoot: boolean;
  activeSeparatorIndex: number | null;
  activeBranchIndex: number | null;
  visitedLeafIds: readonly BTreeLeafId[];
  activeLeafIds: readonly BTreeLeafId[];
  leafSiblingArrow: '1-2' | '2-3' | null;
  inspectedEntryIds: readonly string[];
  matchedEntryIds: readonly string[];
  activeHeapPages: readonly (1 | 2 | 3)[];
  scannedRowIds: readonly string[];
  matchedRowIds: readonly string[];
  treeBypassed: boolean;
  visibilityMapHit: boolean;
  pagesTouchedSoFar: number;
  rowsExaminedSoFar: number;
}

export interface SqlQueryScenario {
  id: QueryScenarioId;
  label: string;
  shortLabel: string;
  planNode: string;
  complexity: string;
  verdict: 'fastest' | 'fast' | 'partial' | 'slow';
  verdictLabel: string;
  sqlLines: readonly SqlCodeLine[];
  summary: string;
  totalPagesRead: number;
  heapFetches: number;
  rowsExamined: number;
  rowsReturned: number;
  steps: readonly BTreeTraversalStep[];
}

/**
 * Unsorted heap pages representing physical insertion order on disk.
 * Matches Chapter 0.3 schema: orders(order_id, tenant_id, created_at, amount_cents, status).
 */
export const ORDERS_HEAP_ROWS: readonly OrderRow[] = [
  {
    id: 'r1',
    orderId: 1041,
    tenantId: 42,
    createdAt: '2026-11-20 14:00',
    shortDate: 'Nov 20',
    day: '2026-11-20',
    amountUsd: '$48',
    status: 'PAID',
    heapPage: 1,
    tid: '(1,1)',
  },
  {
    id: 'r2',
    orderId: 1042,
    tenantId: 10,
    createdAt: '2026-11-23 11:20',
    shortDate: 'Nov 23',
    day: '2026-11-23',
    amountUsd: '$92',
    status: 'PAID',
    heapPage: 1,
    tid: '(1,2)',
  },
  {
    id: 'r3',
    orderId: 1043,
    tenantId: 88,
    createdAt: '2026-11-22 16:05',
    shortDate: 'Nov 22',
    day: '2026-11-22',
    amountUsd: '$31',
    status: 'OPEN',
    heapPage: 1,
    tid: '(1,3)',
  },
  {
    id: 'r4',
    orderId: 1044,
    tenantId: 42,
    createdAt: '2026-11-23 08:45',
    shortDate: 'Nov 23',
    day: '2026-11-23',
    amountUsd: '$120',
    status: 'PAID',
    heapPage: 2,
    tid: '(2,1)',
  },
  {
    id: 'r5',
    orderId: 1045,
    tenantId: 10,
    createdAt: '2026-11-21 19:15',
    shortDate: 'Nov 21',
    day: '2026-11-21',
    amountUsd: '$15',
    status: 'PAID',
    heapPage: 2,
    tid: '(2,2)',
  },
  {
    id: 'r6',
    orderId: 1046,
    tenantId: 42,
    createdAt: '2026-11-22 09:30',
    shortDate: 'Nov 22 09:30',
    day: '2026-11-22',
    amountUsd: '$75',
    status: 'PAID',
    heapPage: 2,
    tid: '(2,3)',
  },
  {
    id: 'r7',
    orderId: 1047,
    tenantId: 88,
    createdAt: '2026-11-24 10:10',
    shortDate: 'Nov 24',
    day: '2026-11-24',
    amountUsd: '$64',
    status: 'PAID',
    heapPage: 3,
    tid: '(3,1)',
  },
  {
    id: 'r8',
    orderId: 1048,
    tenantId: 42,
    createdAt: '2026-11-22 18:10',
    shortDate: 'Nov 22 18:10',
    day: '2026-11-22',
    amountUsd: '$210',
    status: 'OPEN',
    heapPage: 3,
    tid: '(3,2)',
  },
];

/**
 * Lexicographical comparator for composite index (tenant_id ASC, created_at DESC).
 * Returns negative when `a` appears before `b` in the B-Tree leaf sequence.
 */
export function compareCompositeKey(
  a: { tenantId: number; createdAt: string },
  b: { tenantId: number; createdAt: string },
): number {
  if (a.tenantId !== b.tenantId) {
    return a.tenantId - b.tenantId;
  }
  if (a.createdAt === b.createdAt) {
    return 0;
  }
  return a.createdAt > b.createdAt ? -1 : 1;
}

export const BTREE_ROOT: BTreeRootNode = {
  id: 'root',
  label: 'Root Page (idx_orders_tenant_ts)',
  separators: ['(42, Nov 23)', '(42, Nov 20)'],
  separatorKeys: [
    { tenantId: 42, createdAt: '2026-11-23 08:45' },
    { tenantId: 42, createdAt: '2026-11-20 14:00' },
  ],
  branchLabels: ['< (42, Nov 23)', '[ (42, Nov 23) .. (42, Nov 20) )', '>= (42, Nov 20)'],
};

export const BTREE_LEAVES: readonly BTreeLeafNode[] = [
  {
    id: 'leaf-1',
    label: 'Leaf 1',
    rangeSummary: 'tenant 10',
    entries: [
      {
        id: 'e1',
        rowId: 'r2',
        tenantId: 10,
        createdAt: '2026-11-23 11:20',
        shortDate: 'Nov 23',
        keyLabel: '(10, Nov 23)',
        includeLabel: '#1042  $92  PAID',
        tid: '(1,2)',
      },
      {
        id: 'e2',
        rowId: 'r5',
        tenantId: 10,
        createdAt: '2026-11-21 19:15',
        shortDate: 'Nov 21',
        keyLabel: '(10, Nov 21)',
        includeLabel: '#1045  $15  PAID',
        tid: '(2,2)',
      },
    ],
  },
  {
    id: 'leaf-2',
    label: 'Leaf 2',
    rangeSummary: 'tenant 42 (recent)',
    entries: [
      {
        id: 'e3',
        rowId: 'r4',
        tenantId: 42,
        createdAt: '2026-11-23 08:45',
        shortDate: 'Nov 23',
        keyLabel: '(42, Nov 23)',
        includeLabel: '#1044  $120  PAID',
        tid: '(2,1)',
      },
      {
        id: 'e4',
        rowId: 'r8',
        tenantId: 42,
        createdAt: '2026-11-22 18:10',
        shortDate: 'Nov 22 18:10',
        keyLabel: '(42, Nov 22 18:10)',
        includeLabel: '#1048  $210  OPEN',
        tid: '(3,2)',
      },
      {
        id: 'e5',
        rowId: 'r6',
        tenantId: 42,
        createdAt: '2026-11-22 09:30',
        shortDate: 'Nov 22 09:30',
        keyLabel: '(42, Nov 22 09:30)',
        includeLabel: '#1046  $75  PAID',
        tid: '(2,3)',
      },
    ],
  },
  {
    id: 'leaf-3',
    label: 'Leaf 3',
    rangeSummary: 'tenant 42 (old) + 88',
    entries: [
      {
        id: 'e6',
        rowId: 'r1',
        tenantId: 42,
        createdAt: '2026-11-20 14:00',
        shortDate: 'Nov 20',
        keyLabel: '(42, Nov 20)',
        includeLabel: '#1041  $48  PAID',
        tid: '(1,1)',
      },
      {
        id: 'e7',
        rowId: 'r7',
        tenantId: 88,
        createdAt: '2026-11-24 10:10',
        shortDate: 'Nov 24',
        keyLabel: '(88, Nov 24)',
        includeLabel: '#1047  $64  PAID',
        tid: '(3,1)',
      },
      {
        id: 'e8',
        rowId: 'r3',
        tenantId: 88,
        createdAt: '2026-11-22 16:05',
        shortDate: 'Nov 22',
        keyLabel: '(88, Nov 22)',
        includeLabel: '#1043  $31  OPEN',
        tid: '(1,3)',
      },
    ],
  },
];

export const SQL_QUERY_SCENARIOS: readonly SqlQueryScenario[] = [
  {
    id: 'composite-seek',
    label: 'Composite Index Seek',
    shortLabel: 'Index Seek',
    planNode: 'Index Scan',
    complexity: 'O(log N + k)',
    verdict: 'fast',
    verdictLabel: 'Index scan · O(log N + k)',
    sqlLines: [
      { text: 'SELECT * FROM orders', tone: 'neutral' },
      { text: 'WHERE tenant_id = 42', tone: 'good' },
      { text: "  AND created_at >= '2026-11-22' AND created_at < '2026-11-23';", tone: 'sky' },
    ],
    summary:
      'Matches the leftmost prefix (tenant_id = 42) plus a sargable half-open range on created_at, descending straight into Leaf 2 and touching only 2 targeted heap pages.',
    totalPagesRead: 4,
    heapFetches: 2,
    rowsExamined: 3,
    rowsReturned: 2,
    steps: [
      {
        id: 'cs-1',
        title: '1. Compare target key at Root Page',
        caption:
          'Leading equality tenant_id = 42 plus upper bound created_at < Nov 23 routes between separators (42, Nov 23) and (42, Nov 20). The executor follows the middle pointer directly to Leaf 2, pruning Leaf 1 and Leaf 3.',
        activeRoot: true,
        activeSeparatorIndex: 0,
        activeBranchIndex: 1,
        visitedLeafIds: [],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 1,
        rowsExaminedSoFar: 0,
      },
      {
        id: 'cs-2',
        title: '2. Slice matching keys in Leaf 2',
        caption:
          'Keys inside Leaf 2 are already sorted by created_at DESC: Postgres skips (42, Nov 23), matches (42, Nov 22 18:10) and (42, Nov 22 09:30), and stops before Leaf 3 because the next separator is (42, Nov 20) < Nov 22.',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: 1,
        visitedLeafIds: ['leaf-2'],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: ['e3'],
        matchedEntryIds: ['e4', 'e5'],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 2,
        rowsExaminedSoFar: 3,
      },
      {
        id: 'cs-3',
        title: '3. Follow matching TIDs to Heap Pages',
        caption:
          'Because SELECT * asks for every column (and verifies tuple visibility), Postgres follows only TIDs (3,2) and (2,3) to fetch #1048 and #1046 from Heap Pages 3 and 2. Total work: 4 pages (Root + Leaf 2 + 2 Heap pages).',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: 1,
        visitedLeafIds: ['leaf-2'],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: ['e3'],
        matchedEntryIds: ['e4', 'e5'],
        activeHeapPages: [2, 3],
        scannedRowIds: [],
        matchedRowIds: ['r8', 'r6'],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 4,
        rowsExaminedSoFar: 3,
      },
    ],
  },
  {
    id: 'index-only',
    label: 'Covering Index-Only Scan',
    shortLabel: 'Index-Only',
    planNode: 'Index Only Scan',
    complexity: 'O(log N + k), 0 heap',
    verdict: 'fastest',
    verdictLabel: 'Index only · No heap reads',
    sqlLines: [
      { text: 'SELECT order_id, amount_cents, status FROM orders', tone: 'good' },
      { text: 'WHERE tenant_id = 42', tone: 'good' },
      { text: "  AND created_at >= '2026-11-22' AND created_at < '2026-11-23';", tone: 'sky' },
    ],
    summary:
      'All selected columns live inside INCLUDE (order_id, amount_cents, status). With Heap Pages marked all-visible in the Visibility Map, Postgres returns rows straight from Leaf 2 with zero heap reads.',
    totalPagesRead: 2,
    heapFetches: 0,
    rowsExamined: 3,
    rowsReturned: 2,
    steps: [
      {
        id: 'io-1',
        title: '1. Seek Root straight to Leaf 2',
        caption:
          'Leftmost prefix tenant_id = 42 and half-open range [Nov 22, Nov 23) select the middle pointer at the Root page, skipping Leaf 1 and Leaf 3 entirely.',
        activeRoot: true,
        activeSeparatorIndex: 0,
        activeBranchIndex: 1,
        visitedLeafIds: [],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 1,
        rowsExaminedSoFar: 0,
      },
      {
        id: 'io-2',
        title: '2. Read INCLUDE payload directly from Leaf 2',
        caption:
          'Leaf 2 stores INCLUDE (order_id, amount_cents, status) alongside each key: #1048 ($210, OPEN) and #1046 ($75, PAID) are already in the index entry.',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: 1,
        visitedLeafIds: ['leaf-2'],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: ['e3'],
        matchedEntryIds: ['e4', 'e5'],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 2,
        rowsExaminedSoFar: 3,
      },
      {
        id: 'io-3',
        title: '3. Visibility Map hit -- skip Heap completely',
        caption:
          'The Visibility Map confirms pages 2 and 3 are all-visible to current transactions, so Postgres skips heap fetches completely (Heap Fetches: 0). Total work: just 2 pages (Root + Leaf 2)!',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: 1,
        visitedLeafIds: ['leaf-2'],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: ['e3'],
        matchedEntryIds: ['e4', 'e5'],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: ['r8', 'r6'],
        treeBypassed: false,
        visibilityMapHit: true,
        pagesTouchedSoFar: 2,
        rowsExaminedSoFar: 3,
      },
    ],
  },
  {
    id: 'missing-prefix',
    label: 'Missing Leading Column',
    shortLabel: 'Missing Prefix',
    planNode: 'Seq Scan',
    complexity: 'O(N) full table',
    verdict: 'slow',
    verdictLabel: 'Sequential scan',
    sqlLines: [
      { text: 'SELECT order_id, amount_cents FROM orders', tone: 'neutral' },
      { text: "WHERE created_at >= '2026-11-22' AND created_at < '2026-11-23';", tone: 'bad' },
      { text: '-- tenant_id omitted: this plan scans the table', tone: 'warn' },
    ],
    summary:
      'Omitting the leading key tenant_id scatters Nov 22 rows across every tenant branch. Just like searching a phonebook by last name without knowing the city, the example plan uses a sequential scan. Other plans, including skip scans, can be cheaper for different data.',
    totalPagesRead: 3,
    heapFetches: 8,
    rowsExamined: 8,
    rowsReturned: 3,
    steps: [
      {
        id: 'mp-1',
        title: '1. Planner rejects B-Tree (prefix broken)',
        caption:
          'Because idx_orders_tenant_ts groups by tenant_id first, Nov 22 rows appear in Leaf 2 (tenant 42) and Leaf 3 (tenant 88). Without tenant_id, the planner cannot binary-seek a single slice and switches to Seq Scan.',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: null,
        visitedLeafIds: [],
        activeLeafIds: [],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: true,
        visibilityMapHit: false,
        pagesTouchedSoFar: 0,
        rowsExaminedSoFar: 0,
      },
      {
        id: 'mp-2',
        title: '2. Seq Scan Heap Page 1 (3 rows checked)',
        caption:
          'Reads every tuple on Heap Page 1 sequentially: discards #1041 (Nov 20) and #1042 (Nov 23), and keeps #1043 (tenant 88, Nov 22).',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: null,
        visitedLeafIds: [],
        activeLeafIds: [],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [1],
        scannedRowIds: ['r1', 'r2'],
        matchedRowIds: ['r3'],
        treeBypassed: true,
        visibilityMapHit: false,
        pagesTouchedSoFar: 1,
        rowsExaminedSoFar: 3,
      },
      {
        id: 'mp-3',
        title: '3. Seq Scan Heap Page 2 (6 rows checked)',
        caption:
          'Continues scanning Heap Page 2: discards #1044 (Nov 23) and #1045 (Nov 21), and keeps #1046 (tenant 42, Nov 22 09:30).',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: null,
        visitedLeafIds: [],
        activeLeafIds: [],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [1, 2],
        scannedRowIds: ['r1', 'r2', 'r4', 'r5'],
        matchedRowIds: ['r3', 'r6'],
        treeBypassed: true,
        visibilityMapHit: false,
        pagesTouchedSoFar: 2,
        rowsExaminedSoFar: 6,
      },
      {
        id: 'mp-4',
        title: '4. Seq Scan Heap Page 3 (100% of table read)',
        caption:
          'Finishes Heap Page 3: discards #1047 (Nov 24) and keeps #1048 (tenant 42, Nov 22 18:10). Returned 3 rows after reading all 8 rows across 100% of heap pages -- catastrophic at 18M rows.',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: null,
        visitedLeafIds: [],
        activeLeafIds: [],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [1, 2, 3],
        scannedRowIds: ['r1', 'r2', 'r4', 'r5', 'r7'],
        matchedRowIds: ['r3', 'r6', 'r8'],
        treeBypassed: true,
        visibilityMapHit: false,
        pagesTouchedSoFar: 3,
        rowsExaminedSoFar: 8,
      },
    ],
  },
  {
    id: 'non-sargable',
    label: 'Non-Sargable DATE() Trap',
    shortLabel: 'DATE() Trap',
    planNode: 'Index + Filter (or Seq Scan)',
    complexity: 'Scans entire tenant slice',
    verdict: 'partial',
    verdictLabel: 'Index scan with filter',
    sqlLines: [
      { text: 'SELECT order_id, amount_cents FROM orders', tone: 'neutral' },
      { text: 'WHERE tenant_id = 42', tone: 'good' },
      { text: "  AND DATE(created_at) = '2026-11-22';  -- filter after the seek", tone: 'bad' },
    ],
    summary:
      'Wrapping created_at in DATE(...) breaks B-Tree ordering on the second key. Postgres must scan every historical key for tenant_id = 42 across multiple leaves and evaluate DATE() row by row (or fall back to Seq Scan on large tenants).',
    totalPagesRead: 6,
    heapFetches: 4,
    rowsExamined: 4,
    rowsReturned: 2,
    steps: [
      {
        id: 'ns-1',
        title: '1. Leading key matches, but range bound is opaque',
        caption:
          'The planner sees tenant_id = 42 and enters Leaf 2, but DATE(created_at) is non-sargable: the index stores raw timestamps, not DATE() outputs, so Postgres cannot set a range start or stop key.',
        activeRoot: true,
        activeSeparatorIndex: 0,
        activeBranchIndex: 1,
        visitedLeafIds: [],
        activeLeafIds: ['leaf-2'],
        leafSiblingArrow: null,
        inspectedEntryIds: [],
        matchedEntryIds: [],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 1,
        rowsExaminedSoFar: 0,
      },
      {
        id: 'ns-2',
        title: '2. Walk every tenant 42 entry across Leaf 2 -> Leaf 3',
        caption:
          'Without a stop boundary on created_at, Postgres scans all of Leaf 2 AND follows the leaf sibling link into Leaf 3 until tenant_id changes to 88 -- inspecting old Nov 20 and Nov 23 keys unnecessarily.',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: 1,
        visitedLeafIds: ['leaf-2', 'leaf-3'],
        activeLeafIds: ['leaf-2', 'leaf-3'],
        leafSiblingArrow: '2-3',
        inspectedEntryIds: ['e3', 'e6'],
        matchedEntryIds: ['e4', 'e5'],
        activeHeapPages: [],
        scannedRowIds: [],
        matchedRowIds: [],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 3,
        rowsExaminedSoFar: 4,
      },
      {
        id: 'ns-3',
        title: '3. Fetch all tenant 42 heap rows & filter DATE() per row',
        caption:
          'Touches all 3 Heap Pages to check every tenant 42 row (#1044, #1048, #1046, #1041), discarding Nov 23 and Nov 20 after CPU filtering. On a large tenant with millions of rows, Postgres drops the index for a full Seq Scan.',
        activeRoot: false,
        activeSeparatorIndex: null,
        activeBranchIndex: 1,
        visitedLeafIds: ['leaf-2', 'leaf-3'],
        activeLeafIds: ['leaf-2', 'leaf-3'],
        leafSiblingArrow: '2-3',
        inspectedEntryIds: ['e3', 'e6'],
        matchedEntryIds: ['e4', 'e5'],
        activeHeapPages: [1, 2, 3],
        scannedRowIds: ['r4', 'r1'],
        matchedRowIds: ['r8', 'r6'],
        treeBypassed: false,
        visibilityMapHit: false,
        pagesTouchedSoFar: 6,
        rowsExaminedSoFar: 4,
      },
    ],
  },
];

export function getQueryScenarioById(id: QueryScenarioId): SqlQueryScenario {
  return SQL_QUERY_SCENARIOS.find((s) => s.id === id) ?? SQL_QUERY_SCENARIOS[0];
}

export function getRowVisualState(
  rowId: string,
  step: BTreeTraversalStep,
): 'matched' | 'scanned' | 'idle' {
  if (step.matchedRowIds.includes(rowId)) {
    return 'matched';
  }
  if (step.scannedRowIds.includes(rowId)) {
    return 'scanned';
  }
  return 'idle';
}

export function getEntryVisualState(
  entryId: string,
  step: BTreeTraversalStep,
): 'matched' | 'inspected' | 'idle' {
  if (step.matchedEntryIds.includes(entryId)) {
    return 'matched';
  }
  if (step.inspectedEntryIds.includes(entryId)) {
    return 'inspected';
  }
  return 'idle';
}

/* ============================================================================
 * Part B: PostgreSQL MVCC Snapshot Timeline & Tuple Visibility Evaluator
 * ============================================================================ */

export type TxStatus = 'not-started' | 'in-progress' | 'committed' | 'aborted';

export type MvccScenarioId = 'repeatable-read' | 'aborted-writer' | 'xip-vacuum-pin';

export interface MvccSnapshot {
  id: string;
  label: string;
  shortLabel: string;
  txId: number;
  xmin: number;
  xmax: number;
  xip: readonly number[];
  takenAtStep: number;
  closedAtStep: number | null;
  summary: string;
}

export interface HeapTupleVersion {
  id: string;
  versionLabel: string;
  valueLabel: string;
  xmin: number;
  xmax: number | null;
  createdAtStep: number;
  expiredAtStep: number | null;
  detail: string;
}

export interface MvccTimelineEvent {
  lane: 'reader' | 'writer' | 'vacuum';
  label: string;
  tone: 'sky' | 'accent' | 'ok' | 'err' | 'warn';
}

export interface MvccTimelineStep {
  index: number;
  timeLabel: string;
  shortLabel: string;
  headline: string;
  explanation: string;
  txStates: Readonly<Record<number, TxStatus>>;
  activeReaderIds: readonly string[];
  vacuumRan: boolean;
  vacuumStatusLabel: string;
  events: readonly MvccTimelineEvent[];
}

export interface MvccScenario {
  id: MvccScenarioId;
  label: string;
  shortLabel: string;
  rowTitle: string;
  summary: string;
  snapshots: readonly MvccSnapshot[];
  tuples: readonly HeapTupleVersion[];
  steps: readonly MvccTimelineStep[];
}

export interface TupleVisibilityResult {
  existsAtStep: boolean;
  readerActiveAtStep: boolean;
  visible: boolean;
  effectiveXmax: number | null;
  xminStatus: TxStatus;
  xmaxStatus: TxStatus | null;
  creatorOk: boolean;
  creatorReason: string;
  deleterOk: boolean;
  deleterReason: string;
  vacuumStatus: 'not-created' | 'live' | 'pinned' | 'reclaimable' | 'reclaimed';
  vacuumReason: string;
  verdictLabel:
    | 'NOT WRITTEN'
    | 'VISIBLE'
    | 'INVISIBLE'
    | 'EXPIRED'
    | 'ABORTED'
    | 'RECLAIMED'
    | 'READER IDLE';
}

export const MVCC_SCENARIOS: readonly MvccScenario[] = [
  {
    id: 'repeatable-read',
    label: 'Repeatable Read Snapshot',
    shortLabel: 'Consistent Snapshot',
    rowTitle: 'accounts (id = 42)',
    summary:
      'Tx 101 captures a snapshot at xid <= 101 before Tx 102 updates $100 -> $150 and commits. Both readers run concurrently with zero read/write locks.',
    snapshots: [
      {
        id: 'snap-101',
        label: 'Tx 101 (Pinned Snapshot)',
        shortLabel: 'Tx 101 (xmax=102)',
        txId: 101,
        xmin: 101,
        xmax: 102,
        xip: [],
        takenAtStep: 1,
        closedAtStep: 5,
        summary: 'Opened at t1 before Tx 102 started; sees only tuples committed with xmin < 102.',
      },
      {
        id: 'snap-103',
        label: 'Tx 103 (Fresh Snapshot)',
        shortLabel: 'Tx 103 (xmax=104)',
        txId: 103,
        xmin: 103,
        xmax: 104,
        xip: [],
        takenAtStep: 4,
        closedAtStep: null,
        summary: 'Opened at t4 after Tx 102 committed; sees v2 ($150) while Tx 101 still reads v1 ($100).',
      },
    ],
    tuples: [
      {
        id: 'v1',
        versionLabel: 'Tuple v1',
        valueLabel: '$100',
        xmin: 90,
        xmax: 102,
        createdAtStep: 0,
        expiredAtStep: 2,
        detail: 'Original committed heap row written by xid=90. Stamped xmax=102 when Tx 102 updates the row.',
      },
      {
        id: 'v2',
        versionLabel: 'Tuple v2',
        valueLabel: '$150',
        xmin: 102,
        xmax: null,
        createdAtStep: 2,
        expiredAtStep: null,
        detail: 'Appended replacement heap tuple written by Tx 102. Never overwrites v1 in place.',
      },
    ],
    steps: [
      {
        index: 0,
        timeLabel: 't0',
        shortLabel: 'Initial Row',
        headline: 't0: Committed Tuple v1 ($100) sits live on the heap',
        explanation:
          'Before concurrent traffic arrives, Tuple v1 (xmin=90, xmax=0) is the sole committed version on disk.',
        txStates: { 90: 'committed', 102: 'not-started' },
        activeReaderIds: [],
        vacuumRan: false,
        vacuumStatusLabel: 'Clean Heap',
        events: [{ lane: 'writer', label: 'xid=90 committed v1 ($100)', tone: 'ok' }],
      },
      {
        index: 1,
        timeLabel: 't1',
        shortLabel: 'Tx 101 BEGIN',
        headline: 't1: Reader Tx 101 acquires snapshot (snap.xmax = 102)',
        explanation:
          'Tx 101 begins a REPEATABLE READ transaction. Its snapshot horizon is snap.xmin=101, snap.xmax=102, snap.xip=[]. Any xid >= 102 will be invisible to Tx 101.',
        txStates: { 90: 'committed', 102: 'not-started' },
        activeReaderIds: ['snap-101'],
        vacuumRan: false,
        vacuumStatusLabel: 'Horizon: 101',
        events: [{ lane: 'reader', label: 'Tx 101 BEGIN (snap.xmax=102)', tone: 'sky' }],
      },
      {
        index: 2,
        timeLabel: 't2',
        shortLabel: 'Tx 102 UPDATE',
        headline: 't2: Writer Tx 102 appends v2 ($150) without blocking Tx 101',
        explanation:
          'PostgreSQL does not overwrite v1 in place. Tx 102 appends v2 (xmin=102) and stamps v1.xmax=102. Because Tx 102 is still in-progress, Tx 101 continues reading v1 ($100).',
        txStates: { 90: 'committed', 102: 'in-progress' },
        activeReaderIds: ['snap-101'],
        vacuumRan: false,
        vacuumStatusLabel: 'Writer Active',
        events: [
          { lane: 'reader', label: 'Tx 101 open (reads v1)', tone: 'sky' },
          { lane: 'writer', label: 'Tx 102 UPDATE -> appends v2 ($150)', tone: 'accent' },
        ],
      },
      {
        index: 3,
        timeLabel: 't3',
        shortLabel: 'Tx 102 COMMIT',
        headline: 't3: Tx 102 commits -- Tx 101 STILL reads v1 ($100)!',
        explanation:
          'Even after Tx 102 commits, v2 has xmin=102 >= Tx 101 snap.xmax(102), and v1 has xmax=102 >= 102. Tx 101 sees a consistent photograph ($100), while v1 is pinned against VACUUM.',
        txStates: { 90: 'committed', 102: 'committed' },
        activeReaderIds: ['snap-101'],
        vacuumRan: false,
        vacuumStatusLabel: 'v1 Pinned by Tx 101',
        events: [
          { lane: 'reader', label: 'Tx 101 SELECT -> sees v1 ($100)', tone: 'ok' },
          { lane: 'writer', label: 'Tx 102 COMMIT (v2 live)', tone: 'accent' },
        ],
      },
      {
        index: 4,
        timeLabel: 't4',
        shortLabel: 'Tx 103 SELECT',
        headline: 't4: Fresh Reader Tx 103 sees v2 ($150) concurrently',
        explanation:
          'Switch the active reader pill between Tx 101 and Tx 103! Both queries run simultaneously with zero row locks: Tx 101 reads $100 and Tx 103 reads $150 from the same heap page.',
        txStates: { 90: 'committed', 102: 'committed' },
        activeReaderIds: ['snap-101', 'snap-103'],
        vacuumRan: false,
        vacuumStatusLabel: 'v1 Still Pinned',
        events: [
          { lane: 'reader', label: 'Tx 101 -> $100 | Tx 103 -> $150', tone: 'ok' },
          { lane: 'vacuum', label: 'VACUUM blocked (Tx 101 xmin=101)', tone: 'warn' },
        ],
      },
      {
        index: 5,
        timeLabel: 't5',
        shortLabel: 'Tx 101 END + VACUUM',
        headline: 't5: Tx 101 finishes -- VACUUM reclaims dead Tuple v1',
        explanation:
          'Once Tx 101 ends, the oldest active snapshot horizon moves past xid=102. Autovacuum can now safely reclaim dead Tuple v1 space for future inserts.',
        txStates: { 90: 'committed', 102: 'committed' },
        activeReaderIds: ['snap-103'],
        vacuumRan: true,
        vacuumStatusLabel: 'v1 Reclaimed',
        events: [
          { lane: 'reader', label: 'Tx 101 COMMIT (closed)', tone: 'sky' },
          { lane: 'vacuum', label: 'VACUUM reclaims dead v1', tone: 'ok' },
        ],
      },
    ],
  },
  {
    id: 'aborted-writer',
    label: 'Uncommitted & Aborted Write',
    shortLabel: 'Aborted Write',
    rowTitle: 'accounts (id = 42)',
    summary:
      'Tx 103 writes a bad update ($999) and hits ROLLBACK. Concurrent Reader Tx 104 never observes dirty data, and the aborted tuple becomes dead bloat until VACUUM.',
    snapshots: [
      {
        id: 'snap-104',
        label: 'Tx 104 (Concurrent Reader)',
        shortLabel: 'Tx 104 (xip=[103])',
        txId: 104,
        xmin: 103,
        xmax: 105,
        xip: [103],
        takenAtStep: 2,
        closedAtStep: null,
        summary: 'Began while Tx 103 was in-flight (xid=103 recorded in snap.xip[]). Never observes $999.',
      },
    ],
    tuples: [
      {
        id: 'v1',
        versionLabel: 'Tuple v1',
        valueLabel: '$100',
        xmin: 90,
        xmax: 103,
        createdAtStep: 0,
        expiredAtStep: 1,
        detail: 'Committed row written by xid=90. Tentatively stamped xmax=103, which is ignored once Tx 103 rolls back.',
      },
      {
        id: 'v2',
        versionLabel: 'Tuple v2',
        valueLabel: '$999',
        xmin: 103,
        xmax: null,
        createdAtStep: 1,
        expiredAtStep: null,
        detail: 'Tentative heap tuple written by Tx 103. Invisible while in-flight and dead bloat after ROLLBACK.',
      },
    ],
    steps: [
      {
        index: 0,
        timeLabel: 't0',
        shortLabel: 'Initial Row',
        headline: 't0: Committed Tuple v1 ($100) is live',
        explanation: 'Tuple v1 (xmin=90, xmax=0) is visible to all readers.',
        txStates: { 90: 'committed', 103: 'not-started' },
        activeReaderIds: [],
        vacuumRan: false,
        vacuumStatusLabel: 'Clean Heap',
        events: [{ lane: 'writer', label: 'xid=90 committed v1 ($100)', tone: 'ok' }],
      },
      {
        index: 1,
        timeLabel: 't1',
        shortLabel: 'Tx 103 UPDATE',
        headline: 't1: Writer Tx 103 writes tentative v2 ($999) -- uncommitted',
        explanation:
          'Tx 103 writes Tuple v2 (xmin=103) to the heap and stamps v1.xmax=103, but pg_xact marks xid=103 in-progress.',
        txStates: { 90: 'committed', 103: 'in-progress' },
        activeReaderIds: [],
        vacuumRan: false,
        vacuumStatusLabel: 'Tx 103 In-Flight',
        events: [{ lane: 'writer', label: 'Tx 103 UPDATE $999 (uncommitted)', tone: 'accent' }],
      },
      {
        index: 2,
        timeLabel: 't2',
        shortLabel: 'Tx 104 SELECT',
        headline: 't2: Reader Tx 104 ignores uncommitted v2 (No Dirty Read!)',
        explanation:
          'Tx 104 captures snap.xmax=105, snap.xip=[103]. Because xid=103 is in-progress (and in snap.xip[]), v2 is strictly invisible and v1.xmax=103 is ignored. Tx 104 reads $100.',
        txStates: { 90: 'committed', 103: 'in-progress' },
        activeReaderIds: ['snap-104'],
        vacuumRan: false,
        vacuumStatusLabel: 'No Dirty Read',
        events: [
          { lane: 'reader', label: 'Tx 104 SELECT -> sees v1 ($100)', tone: 'ok' },
          { lane: 'writer', label: 'Tx 103 still uncommitted', tone: 'warn' },
        ],
      },
      {
        index: 3,
        timeLabel: 't3',
        shortLabel: 'Tx 103 ROLLBACK',
        headline: 't3: Tx 103 rolls back -- v2 becomes dead bloat',
        explanation:
          'pg_xact records xid=103 as ABORTED. Postgres ignores v1.xmax=103 so v1 stays live forever, while aborted v2 ($999) consumes heap bytes until VACUUM reclaims it.',
        txStates: { 90: 'committed', 103: 'aborted' },
        activeReaderIds: ['snap-104'],
        vacuumRan: false,
        vacuumStatusLabel: 'Aborted Bloat',
        events: [
          { lane: 'writer', label: 'Tx 103 ROLLBACK (ABORTED)', tone: 'err' },
          { lane: 'reader', label: 'Tx 104 hint-bit skips dead v2', tone: 'sky' },
        ],
      },
      {
        index: 4,
        timeLabel: 't4',
        shortLabel: 'Autovacuum',
        headline: 't4: Autovacuum reclaims aborted Tuple v2 immediately',
        explanation:
          'Because no snapshot can ever see an aborted tuple, VACUUM reclaims v2 ($999) right away while committed v1 ($100) remains untouched.',
        txStates: { 90: 'committed', 103: 'aborted' },
        activeReaderIds: ['snap-104'],
        vacuumRan: true,
        vacuumStatusLabel: 'v2 Reclaimed',
        events: [{ lane: 'vacuum', label: 'VACUUM frees aborted v2 ($999)', tone: 'ok' }],
      },
    ],
  },
  {
    id: 'xip-vacuum-pin',
    label: 'snap.xip[] & VACUUM Pin',
    shortLabel: 'xip[] & Bloat',
    rowTitle: 'accounts (id = 42)',
    summary:
      'Matches Chapter 0.3 Internals & Quiz: Tx 105 holds snap.xmin=104, snap.xmax=110, snap.xip=[104, 108] idle in transaction. Even after Tx 104 and Tx 110 commit, Tx 105 ignores v2 (104 in xip[]) and blocks VACUUM from reclaiming dead tuples.',
    snapshots: [
      {
        id: 'snap-105',
        label: 'Tx 105 (Idle in Transaction)',
        shortLabel: 'Tx 105 (xip=[104,108])',
        txId: 105,
        xmin: 104,
        xmax: 110,
        xip: [104, 108],
        takenAtStep: 2,
        closedAtStep: 5,
        summary: 'Idle analytics session holding snap.xmin=104, snap.xmax=110, snap.xip=[104, 108]. Pins VACUUM horizon.',
      },
      {
        id: 'snap-111',
        label: 'Tx 111 (Fresh OLTP Reader)',
        shortLabel: 'Tx 111 (xmax=112)',
        txId: 111,
        xmin: 111,
        xmax: 112,
        xip: [],
        takenAtStep: 4,
        closedAtStep: null,
        summary: 'Fresh OLTP query after Tx 104 and Tx 110 committed; sees v3 ($180) cleanly.',
      },
    ],
    tuples: [
      {
        id: 'v1',
        versionLabel: 'Tuple v1',
        valueLabel: '$100',
        xmin: 90,
        xmax: 104,
        createdAtStep: 0,
        expiredAtStep: 1,
        detail: 'Original committed row (xmin=90). Expired by Tx 104, yet pinned while Tx 105 stays open.',
      },
      {
        id: 'v2',
        versionLabel: 'Tuple v2',
        valueLabel: '$125',
        xmin: 104,
        xmax: 110,
        createdAtStep: 1,
        expiredAtStep: 3,
        detail: 'Written by concurrent Tx 104 (listed in Tx 105 snap.xip[]). Invisible to Tx 105 even after Tx 104 commits!',
      },
      {
        id: 'v3',
        versionLabel: 'Tuple v3',
        valueLabel: '$180',
        xmin: 110,
        xmax: null,
        createdAtStep: 3,
        expiredAtStep: null,
        detail: 'Latest committed version written by Tx 110 (xmin=110 >= Tx 105 snap.xmax=110).',
      },
    ],
    steps: [
      {
        index: 0,
        timeLabel: 't0',
        shortLabel: 'Initial Row',
        headline: 't0: Committed Tuple v1 ($100) is live',
        explanation: 'Single live version v1 (xmin=90, xmax=0) on disk.',
        txStates: { 90: 'committed', 104: 'not-started', 110: 'not-started' },
        activeReaderIds: [],
        vacuumRan: false,
        vacuumStatusLabel: 'Clean Heap',
        events: [{ lane: 'writer', label: 'xid=90 committed v1 ($100)', tone: 'ok' }],
      },
      {
        index: 1,
        timeLabel: 't1',
        shortLabel: 'Tx 104 Writes v2',
        headline: 't1: Concurrent Writer Tx 104 writes v2 ($125) -- still in flight',
        explanation: 'Tx 104 appends v2 (xmin=104) and marks v1.xmax=104, but has not committed yet.',
        txStates: { 90: 'committed', 104: 'in-progress', 110: 'not-started' },
        activeReaderIds: [],
        vacuumRan: false,
        vacuumStatusLabel: 'Tx 104 Active',
        events: [{ lane: 'writer', label: 'Tx 104 UPDATE -> v2 ($125, open)', tone: 'accent' }],
      },
      {
        index: 2,
        timeLabel: 't2',
        shortLabel: 'Tx 105 Idle Snap',
        headline: 't2: Tx 105 opens snapshot (xip=[104, 108]) and goes idle',
        explanation:
          'Tx 105 records snap.xmin=104, snap.xmax=110, snap.xip=[104, 108] because Tx 104 is in flight, then sits idle in transaction.',
        txStates: { 90: 'committed', 104: 'in-progress', 110: 'not-started' },
        activeReaderIds: ['snap-105'],
        vacuumRan: false,
        vacuumStatusLabel: 'Horizon Pinned @ 104',
        events: [{ lane: 'reader', label: 'Tx 105 BEGIN (idle in transaction)', tone: 'warn' }],
      },
      {
        index: 3,
        timeLabel: 't3',
        shortLabel: 'Tx 104 & 110 Commit',
        headline: 't3: Tx 104 commits v2, then Tx 110 commits v3 ($180)',
        explanation:
          'Notice the snap.xip[] rule: even though Tx 104 committed and 104 < 110, Tx 105 STILL cannot see v2 because 104 is in snap.xip=[104, 108]. Tx 105 reads v1 ($100).',
        txStates: { 90: 'committed', 104: 'committed', 110: 'committed' },
        activeReaderIds: ['snap-105'],
        vacuumRan: false,
        vacuumStatusLabel: '2 Dead Versions Pinned',
        events: [
          { lane: 'writer', label: 'Tx 104 COMMIT (v2) -> Tx 110 COMMIT (v3)', tone: 'accent' },
          { lane: 'reader', label: 'Tx 105 ignores v2 (104 in xip[])', tone: 'sky' },
        ],
      },
      {
        index: 4,
        timeLabel: 't4',
        shortLabel: 'VACUUM Blocked!',
        headline: 't4: Autovacuum runs -- BLOCKED by idle Tx 105 (Bloat!)',
        explanation:
          'Tx 111 already reads v3 ($180), yet Autovacuum cannot reclaim v1 (xmax=104) or v2 (xmax=110) because idle Tx 105 still pins oldest snap.xmin=104!',
        txStates: { 90: 'committed', 104: 'committed', 110: 'committed' },
        activeReaderIds: ['snap-105', 'snap-111'],
        vacuumRan: true,
        vacuumStatusLabel: 'VACUUM Blocked -- Bloat!',
        events: [
          { lane: 'vacuum', label: 'VACUUM blocked: xmax >= oldest xmin(104)', tone: 'err' },
          { lane: 'reader', label: 'Tx 111 -> $180 | Idle Tx 105 pins bloat', tone: 'warn' },
        ],
      },
      {
        index: 5,
        timeLabel: 't5',
        shortLabel: 'Timeout + Reclaim',
        headline: 't5: idle_in_transaction_session_timeout kills Tx 105 -> VACUUM reclaims',
        explanation:
          'Terminating the forgotten idle session advances the global horizon from 104 to 111. VACUUM immediately frees both dead tuples v1 and v2, leaving lean live v3 ($180).',
        txStates: { 90: 'committed', 104: 'committed', 110: 'committed' },
        activeReaderIds: ['snap-111'],
        vacuumRan: true,
        vacuumStatusLabel: 'v1 & v2 Reclaimed',
        events: [
          { lane: 'reader', label: 'Tx 105 terminated by timeout', tone: 'sky' },
          { lane: 'vacuum', label: 'VACUUM reclaims v1 & v2 cleanly', tone: 'ok' },
        ],
      },
    ],
  },
];

export function getMvccScenarioById(id: MvccScenarioId): MvccScenario {
  return MVCC_SCENARIOS.find((s) => s.id === id) ?? MVCC_SCENARIOS[0];
}

export function getOldestActiveXmin(
  scenario: MvccScenario,
  step: MvccTimelineStep,
): number | null {
  let oldest: number | null = null;
  for (const snap of scenario.snapshots) {
    if (!step.activeReaderIds.includes(snap.id)) {
      continue;
    }
    if (oldest === null || snap.xmin < oldest) {
      oldest = snap.xmin;
    }
  }
  return oldest;
}

/**
 * Evaluates PostgreSQL MVCC tuple visibility & VACUUM reclaimability at a given timeline step.
 * Implements:
 *   Visible(tuple, snap) iff
 *     (xmin committed AND xmin < snap.xmax AND xmin not in snap.xip[])
 *     AND (xmax unset OR xmax aborted OR xmax >= snap.xmax OR xmax in snap.xip[])
 */
export function evaluateTupleVisibility(
  tuple: HeapTupleVersion,
  snapshot: MvccSnapshot,
  step: MvccTimelineStep,
  scenario: MvccScenario,
): TupleVisibilityResult {
  const existsAtStep = tuple.createdAtStep <= step.index;
  const readerActiveAtStep = step.index >= snapshot.takenAtStep;

  if (!existsAtStep) {
    return {
      existsAtStep: false,
      readerActiveAtStep,
      visible: false,
      effectiveXmax: null,
      xminStatus: 'not-started',
      xmaxStatus: null,
      creatorOk: false,
      creatorReason: `Tuple not yet inserted at ${step.timeLabel} (written at t${tuple.createdAtStep}).`,
      deleterOk: false,
      deleterReason: 'No tuple exists yet.',
      vacuumStatus: 'not-created',
      vacuumReason: 'Not yet written to heap.',
      verdictLabel: 'NOT WRITTEN',
    };
  }

  const xminStatus: TxStatus = step.txStates[tuple.xmin] ?? 'committed';
  const effectiveXmax =
    tuple.expiredAtStep !== null && tuple.expiredAtStep <= step.index ? tuple.xmax : null;
  const xmaxStatus: TxStatus | null =
    effectiveXmax !== null && effectiveXmax > 0
      ? (step.txStates[effectiveXmax] ?? 'committed')
      : null;

  // Evaluate VACUUM status first (depends on global oldest active xmin, independent of selected reader)
  const oldestActiveXmin = getOldestActiveXmin(scenario, step);
  let vacuumStatus: TupleVisibilityResult['vacuumStatus'] = 'live';
  let vacuumReason = 'Live head tuple on the heap page.';

  if (xminStatus === 'aborted') {
    if (step.vacuumRan) {
      vacuumStatus = 'reclaimed';
      vacuumReason = `Aborted tuple (xmin=${tuple.xmin}) reclaimed by VACUUM.`;
    } else {
      vacuumStatus = 'reclaimable';
      vacuumReason = `Aborted tuple (xmin=${tuple.xmin}) is dead bloat awaiting VACUUM.`;
    }
  } else if (effectiveXmax !== null && effectiveXmax > 0 && xmaxStatus === 'committed') {
    const pinnedByHorizon = oldestActiveXmin !== null && effectiveXmax >= oldestActiveXmin;
    if (pinnedByHorizon) {
      vacuumStatus = 'pinned';
      vacuumReason = `Pinned by active reader horizon snap.xmin=${oldestActiveXmin} (xmax=${effectiveXmax} >= ${oldestActiveXmin}) -- VACUUM cannot reclaim yet.`;
    } else if (step.vacuumRan) {
      vacuumStatus = 'reclaimed';
      vacuumReason = `Dead tuple (xmax=${effectiveXmax}) safely reclaimed by VACUUM once horizon passed.`;
    } else {
      vacuumStatus = 'reclaimable';
      vacuumReason = `Dead tuple (xmax=${effectiveXmax}) is eligible for VACUUM reclamation.`;
    }
  }

  // Evaluate creator (xmin) visibility against selected snapshot
  let creatorOk = false;
  let creatorReason = '';
  if (!readerActiveAtStep) {
    creatorReason = `${snapshot.shortLabel} has not started yet at ${step.timeLabel} (begins at t${snapshot.takenAtStep}).`;
  } else if (xminStatus === 'in-progress') {
    creatorReason = `xmin=${tuple.xmin} is still in-progress (uncommitted) -- invisible to prevent dirty reads.`;
  } else if (xminStatus === 'aborted') {
    creatorReason = `xmin=${tuple.xmin} aborted via ROLLBACK -- never visible.`;
  } else if (tuple.xmin >= snapshot.xmax) {
    creatorReason = `xmin=${tuple.xmin} >= snap.xmax(${snapshot.xmax}) -- written after snapshot was taken.`;
  } else if (snapshot.xip.includes(tuple.xmin)) {
    creatorReason = `xmin=${tuple.xmin} is in snap.xip=[${snapshot.xip.join(', ')}] -- still in-flight at snapshot time.`;
  } else {
    creatorOk = true;
    creatorReason = `xmin=${tuple.xmin} committed, ${tuple.xmin} < snap.xmax(${snapshot.xmax}), and not in snap.xip[].`;
  }

  // Evaluate deleter (xmax) visibility against selected snapshot
  let deleterOk = false;
  let deleterReason = '';
  if (!readerActiveAtStep) {
    deleterReason = `Advance to t${snapshot.takenAtStep} or later to evaluate ${snapshot.shortLabel}.`;
  } else if (effectiveXmax === null || effectiveXmax === 0) {
    deleterOk = true;
    deleterReason = 'xmax=0 (no updater or deleter has expired this tuple).';
  } else if (xmaxStatus === 'in-progress') {
    deleterOk = true;
    deleterReason = `xmax=${effectiveXmax} is still uncommitted -- deletion not visible yet.`;
  } else if (xmaxStatus === 'aborted') {
    deleterOk = true;
    deleterReason = `xmax=${effectiveXmax} aborted via ROLLBACK -- expiration ignored, tuple stays live.`;
  } else if (effectiveXmax >= snapshot.xmax) {
    deleterOk = true;
    deleterReason = `xmax=${effectiveXmax} >= snap.xmax(${snapshot.xmax}) -- deletion happened after snapshot.`;
  } else if (snapshot.xip.includes(effectiveXmax)) {
    deleterOk = true;
    deleterReason = `xmax=${effectiveXmax} is in snap.xip=[${snapshot.xip.join(', ')}] -- deletion was in-flight at snapshot time.`;
  } else {
    deleterOk = false;
    deleterReason = `xmax=${effectiveXmax} committed before snapshot -- tuple is expired for this reader.`;
  }

  const visible = readerActiveAtStep && vacuumStatus !== 'reclaimed' && creatorOk && deleterOk;

  let verdictLabel: TupleVisibilityResult['verdictLabel'];
  if (vacuumStatus === 'reclaimed') {
    verdictLabel = 'RECLAIMED';
  } else if (!readerActiveAtStep) {
    verdictLabel = 'READER IDLE';
  } else if (xminStatus === 'aborted') {
    verdictLabel = 'ABORTED';
  } else if (visible) {
    verdictLabel = 'VISIBLE';
  } else if (creatorOk && !deleterOk) {
    verdictLabel = 'EXPIRED';
  } else {
    verdictLabel = 'INVISIBLE';
  }

  return {
    existsAtStep,
    readerActiveAtStep,
    visible,
    effectiveXmax,
    xminStatus,
    xmaxStatus,
    creatorOk,
    creatorReason,
    deleterOk,
    deleterReason,
    vacuumStatus,
    vacuumReason,
    verdictLabel,
  };
}
