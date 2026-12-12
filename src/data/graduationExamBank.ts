import type { SqlFixtureCase } from '../engines/sqlCrucibleEngine';
import type { RoleTrackId } from '../types/sandbox';

export const GRADUATION_EXAM_FIXTURE_VERSION = '2026.12.v1';

export interface ExamSqlTaskSpec {
  taskId: string;
  title: string;
  prompt: string;
  schemaSql: string;
  starterSql: string;
  referenceSql: string;
  orderSensitive: boolean;
  requiresIndexScan?: boolean;
  fixtures: [SqlFixtureCase, SqlFixtureCase];
  coachingNote: string;
}

export interface ExamSqlVariantSpec {
  variantId: string;
  roles: readonly RoleTrackId[];
  title: string;
  tasks: [ExamSqlTaskSpec, ExamSqlTaskSpec];
}

export interface ExamCliVariantSpec {
  variantId: string;
  sectionId: 'python' | 'maintenance' | 'change_request';
  roles: readonly RoleTrackId[];
  title: string;
  summary: string;
  initCommand: string;
  verifyCommandTemplate: string;
  coachingNote: string;
}

export interface ExamDesignCheckAnchor {
  checkId: 'requirements' | 'quantified_tradeoffs' | 'failure_recovery' | 'followup_adaptation';
  label: string;
  critical: boolean;
  anchor0: string;
  anchor3: string;
  anchor5: string;
}

export interface ExamDesignVariantSpec {
  variantId: string;
  roles: readonly RoleTrackId[];
  title: string;
  initialPrompt: string;
  constraints: readonly string[];
  followUpPrompt: string;
  checks: readonly [
    ExamDesignCheckAnchor,
    ExamDesignCheckAnchor,
    ExamDesignCheckAnchor,
    ExamDesignCheckAnchor,
  ];
  postSubmissionCoaching: string;
}

const DESIGN_CHECK_ANCHORS: readonly [
  ExamDesignCheckAnchor,
  ExamDesignCheckAnchor,
  ExamDesignCheckAnchor,
  ExamDesignCheckAnchor,
] = [
  {
    checkId: 'requirements',
    label: 'Requirements & Non-Functional Bounds',
    critical: true,
    anchor0: 'Misses core SLO, data grain, or correctness constraints.',
    anchor3: 'Covers functional scope but leaves latency, cost, or consistency bounds vague.',
    anchor5: 'Explicitly defines SLOs, data grain, idempotency, and security/cost bounds.',
  },
  {
    checkId: 'quantified_tradeoffs',
    label: 'Quantified Engineering Trade-Offs',
    critical: true,
    anchor0: 'Lists buzzwords with no sizing math or rejected alternatives.',
    anchor3: 'Names alternatives but omits concrete capacity, latency, or budget calculations.',
    anchor5: 'Computes back-of-the-envelope storage/throughput/cost numbers and justifies rejected options.',
  },
  {
    checkId: 'failure_recovery',
    label: 'Failure Modes & Operational Recovery',
    critical: false,
    anchor0: 'No rollback, replay, backpressure, or degradation plan.',
    anchor3: 'Mentions retries or alerts but lacks safe replay/rollback verification steps.',
    anchor5: 'Details blast radius, DLQ/backfill replay, rollback trigger, and post-incident checks.',
  },
  {
    checkId: 'followup_adaptation',
    label: 'Adaptation to Timed Follow-Up Constraint',
    critical: false,
    anchor0: 'Ignores the revealed follow-up constraint or contradicts earlier guarantees.',
    anchor3: 'Partially addresses the follow-up without updating capacity or migration path.',
    anchor5: 'Cleanly adapts architecture, contract versioning, and operational guardrails to the twist.',
  },
];

export const EXAM_SQL_VARIANTS: readonly ExamSqlVariantSpec[] = [
  {
    variantId: 'sql-de-v1',
    roles: ['data-engineer', 'full-staff', 'applied-genai'],
    title: 'Multi-Currency Settlements & Point-in-Time SCD2 Tiers',
    tasks: [
      {
        taskId: 'exam-sql-de-v1-q1',
        title: 'Task 1: Deduplicated Multi-Currency Net Settlement Ledger',
        prompt:
          'Return one row per (currency, merchant_id) with column net_minor_units (integer) from ledger_events. Deduplicate by event_id (keep one row per event_id), ignore status = "CANCELLED", add amount_minor for "SETTLED", subtract amount_minor for "REFUND", and include only groups with net_minor_units <> 0. Never sum unlike currencies together. Order by currency ASC, merchant_id ASC.',
        schemaSql: `
CREATE TABLE ledger_events (
  event_id TEXT,
  merchant_id TEXT,
  currency TEXT,
  event_type TEXT,
  status TEXT,
  amount_minor INTEGER
);`,
        starterSql: `-- Deduplicate event_id, keep SETTLED/REFUND (ignore CANCELLED), return currency, merchant_id, net_minor_units
SELECT currency, merchant_id, 0 AS net_minor_units
FROM ledger_events
GROUP BY currency, merchant_id
ORDER BY currency ASC, merchant_id ASC;`,
        referenceSql: `WITH dedup AS (
  SELECT DISTINCT event_id, merchant_id, currency, event_type, status, amount_minor
  FROM ledger_events
  WHERE status <> 'CANCELLED'
)
SELECT
  currency,
  merchant_id,
  SUM(CASE WHEN event_type = 'REFUND' THEN -amount_minor ELSE amount_minor END) AS net_minor_units
FROM dedup
WHERE event_type IN ('SETTLED', 'REFUND')
GROUP BY currency, merchant_id
HAVING SUM(CASE WHEN event_type = 'REFUND' THEN -amount_minor ELSE amount_minor END) <> 0
ORDER BY currency ASC, merchant_id ASC;`,
        orderSensitive: true,
        fixtures: [
          {
            id: 'sql-de-v1-q1-f1',
            label: 'Primary multi-currency duplicate + refund batch',
            isHeldOut: false,
            sqliteSchemaSql: `
CREATE TABLE ledger_events (
  event_id TEXT,
  merchant_id TEXT,
  currency TEXT,
  event_type TEXT,
  status TEXT,
  amount_minor INTEGER
);
INSERT INTO ledger_events VALUES
  ('e1', 'm1', 'MYR', 'SETTLED', 'POSTED', 10000),
  ('e2', 'm1', 'MYR', 'SETTLED', 'POSTED', 5000),
  ('e2', 'm1', 'MYR', 'SETTLED', 'POSTED', 5000),
  ('e3', 'm1', 'MYR', 'REFUND',  'POSTED', 2000),
  ('e4', 'm1', 'MYR', 'SETTLED', 'CANCELLED', 9000),
  ('e5', 'm1', 'SGD', 'SETTLED', 'POSTED', 4200),
  ('e6', 'm2', 'SGD', 'SETTLED', 'POSTED', 3000),
  ('e7', 'm2', 'SGD', 'REFUND',  'POSTED', 3000);`,
            expectedColumns: ['currency', 'merchant_id', 'net_minor_units'],
            expectedRows: [
              ['MYR', 'm1', 13000],
              ['SGD', 'm1', 4200],
            ],
          },
          {
            id: 'sql-de-v1-q1-f2',
            label: 'Alternate USD/MYR held-out batch with triple replay',
            isHeldOut: true,
            sqliteSchemaSql: `
CREATE TABLE ledger_events (
  event_id TEXT,
  merchant_id TEXT,
  currency TEXT,
  event_type TEXT,
  status TEXT,
  amount_minor INTEGER
);
INSERT INTO ledger_events VALUES
  ('x1', 'm9', 'USD', 'SETTLED', 'POSTED', 8000),
  ('x1', 'm9', 'USD', 'SETTLED', 'POSTED', 8000),
  ('x1', 'm9', 'USD', 'SETTLED', 'POSTED', 8000),
  ('x2', 'm9', 'USD', 'REFUND',  'POSTED', 1500),
  ('x3', 'm3', 'MYR', 'SETTLED', 'POSTED', 1200),
  ('x4', 'm3', 'MYR', 'REFUND',  'CANCELLED', 1200);`,
            expectedColumns: ['currency', 'merchant_id', 'net_minor_units'],
            expectedRows: [
              ['MYR', 'm3', 1200],
              ['USD', 'm9', 6500],
            ],
          },
        ],
        coachingNote:
          'Deduplicate by event_id before summing so replay duplicates never inflate totals, keep currencies strictly partitioned, and filter CANCELLED rows before aggregation.',
      },
      {
        taskId: 'exam-sql-de-v1-q2',
        title: 'Task 2: As-Of SCD2 Tier Join Without Double-Counting',
        prompt:
          'Join orders (order_id, customer_id, order_date, amount_minor) to customer_tiers_scd2 (customer_id, tier, valid_from, valid_to) where valid_from <= order_date AND (valid_to IS NULL OR order_date < valid_to). Return tier and total_minor (SUM(amount_minor)), ordered by tier ASC.',
        schemaSql: `
CREATE TABLE customer_tiers_scd2 (
  customer_id TEXT,
  tier TEXT,
  valid_from TEXT,
  valid_to TEXT
);
CREATE TABLE orders (
  order_id TEXT,
  customer_id TEXT,
  order_date TEXT,
  amount_minor INTEGER
);`,
        starterSql: `SELECT t.tier, SUM(o.amount_minor) AS total_minor
FROM orders o
JOIN customer_tiers_scd2 t ON t.customer_id = o.customer_id
GROUP BY t.tier
ORDER BY t.tier ASC;`,
        referenceSql: `SELECT
  t.tier,
  SUM(o.amount_minor) AS total_minor
FROM orders o
JOIN customer_tiers_scd2 t
  ON t.customer_id = o.customer_id
 AND t.valid_from <= o.order_date
 AND (t.valid_to IS NULL OR o.order_date < t.valid_to)
GROUP BY t.tier
ORDER BY t.tier ASC;`,
        orderSensitive: true,
        fixtures: [
          {
            id: 'sql-de-v1-q2-f1',
            label: 'Primary boundary-date SCD2 history',
            isHeldOut: false,
            sqliteSchemaSql: `
CREATE TABLE customer_tiers_scd2 (customer_id TEXT, tier TEXT, valid_from TEXT, valid_to TEXT);
CREATE TABLE orders (order_id TEXT, customer_id TEXT, order_date TEXT, amount_minor INTEGER);
INSERT INTO customer_tiers_scd2 VALUES
  ('c1', 'bronze', '2026-01-01', '2026-03-01'),
  ('c1', 'gold',   '2026-03-01', NULL),
  ('c2', 'silver', '2026-01-01', NULL);
INSERT INTO orders VALUES
  ('o1', 'c1', '2026-02-28', 1500),
  ('o2', 'c1', '2026-03-01', 4000),
  ('o3', 'c2', '2026-03-05', 2500);`,
            expectedColumns: ['tier', 'total_minor'],
            expectedRows: [
              ['bronze', 1500],
              ['gold', 4000],
              ['silver', 2500],
            ],
          },
          {
            id: 'sql-de-v1-q2-f2',
            label: 'Alternate multi-transition SCD2 history',
            isHeldOut: true,
            sqliteSchemaSql: `
CREATE TABLE customer_tiers_scd2 (customer_id TEXT, tier TEXT, valid_from TEXT, valid_to TEXT);
CREATE TABLE orders (order_id TEXT, customer_id TEXT, order_date TEXT, amount_minor INTEGER);
INSERT INTO customer_tiers_scd2 VALUES
  ('c7', 'starter', '2026-01-01', '2026-02-01'),
  ('c7', 'pro',     '2026-02-01', '2026-04-01'),
  ('c7', 'enterprise', '2026-04-01', NULL);
INSERT INTO orders VALUES
  ('a1', 'c7', '2026-01-15', 900),
  ('a2', 'c7', '2026-02-01', 2100),
  ('a3', 'c7', '2026-04-01', 7000);`,
            expectedColumns: ['tier', 'total_minor'],
            expectedRows: [
              ['enterprise', 7000],
              ['pro', 2100],
              ['starter', 900],
            ],
          },
        ],
        coachingNote:
          'Half-open intervals [valid_from, valid_to) prevent boundary-day orders from matching two SCD2 rows and doubling revenue.',
      },
    ],
  },
  {
    variantId: 'sql-de-v2',
    roles: ['data-engineer', 'platform-sre', 'full-staff'],
    title: 'Rolling Revenue Windows & Unpaid Invoice Reconciliation',
    tasks: [
      {
        taskId: 'exam-sql-de-v2-q1',
        title: 'Task 1: 3-Day Rolling Revenue Per Region',
        prompt:
          'From daily_rev(region, rev_date, rev_cents) with one row per region/day, return region, rev_date, and rolling_3_rows_cents as the sum of rev_cents over the current row and 2 preceding rows within each region ordered by rev_date ASC. Order output by region ASC, rev_date ASC.',
        schemaSql: `
CREATE TABLE daily_rev (
  region TEXT,
  rev_date TEXT,
  rev_cents INTEGER
);`,
        starterSql: `SELECT region, rev_date, rev_cents AS rolling_3_rows_cents
FROM daily_rev
ORDER BY region ASC, rev_date ASC;`,
        referenceSql: `SELECT
  region,
  rev_date,
  SUM(rev_cents) OVER (
    PARTITION BY region
    ORDER BY rev_date ASC
    ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
  ) AS rolling_3_rows_cents
FROM daily_rev
ORDER BY region ASC, rev_date ASC;`,
        orderSensitive: true,
        fixtures: [
          {
            id: 'sql-de-v2-q1-f1',
            label: 'Primary two-region daily ledger',
            isHeldOut: false,
            sqliteSchemaSql: `
CREATE TABLE daily_rev (region TEXT, rev_date TEXT, rev_cents INTEGER);
INSERT INTO daily_rev VALUES
  ('apac', '2026-05-01', 100),
  ('apac', '2026-05-02', 200),
  ('apac', '2026-05-03', 300),
  ('apac', '2026-05-04', 400),
  ('emea', '2026-05-01', 50),
  ('emea', '2026-05-02', 75);`,
            expectedColumns: ['region', 'rev_date', 'rolling_3_rows_cents'],
            expectedRows: [
              ['apac', '2026-05-01', 100],
              ['apac', '2026-05-02', 300],
              ['apac', '2026-05-03', 600],
              ['apac', '2026-05-04', 900],
              ['emea', '2026-05-01', 50],
              ['emea', '2026-05-02', 125],
            ],
          },
          {
            id: 'sql-de-v2-q1-f2',
            label: 'Alternate held-out window sequence',
            isHeldOut: true,
            sqliteSchemaSql: `
CREATE TABLE daily_rev (region TEXT, rev_date TEXT, rev_cents INTEGER);
INSERT INTO daily_rev VALUES
  ('us', '2026-06-10', 500),
  ('us', '2026-06-11', 0),
  ('us', '2026-06-12', 250),
  ('us', '2026-06-13', 750);`,
            expectedColumns: ['region', 'rev_date', 'rolling_3_rows_cents'],
            expectedRows: [
              ['us', '2026-06-10', 500],
              ['us', '2026-06-11', 500],
              ['us', '2026-06-12', 750],
              ['us', '2026-06-13', 1000],
            ],
          },
        ],
        coachingNote:
          'Specify ROWS BETWEEN 2 PRECEDING AND CURRENT ROW explicitly so duplicate or default RANGE framing never alters rolling totals.',
      },
      {
        taskId: 'exam-sql-de-v2-q2',
        title: 'Task 2: Unpaid Invoice Balance Reconciliation',
        prompt:
          'Given invoices(invoice_id, amount_cents) and payments(payment_id, invoice_id, paid_cents), return invoice_id and balance_due_cents for every invoice where amount_cents - COALESCE(SUM(paid_cents), 0) > 0, including invoices with zero payments. Order by invoice_id ASC.',
        schemaSql: `
CREATE TABLE invoices (invoice_id TEXT, amount_cents INTEGER);
CREATE TABLE payments (payment_id TEXT, invoice_id TEXT, paid_cents INTEGER);`,
        starterSql: `SELECT i.invoice_id, i.amount_cents AS balance_due_cents
FROM invoices i
ORDER BY i.invoice_id ASC;`,
        referenceSql: `WITH paid AS (
  SELECT invoice_id, SUM(paid_cents) AS total_paid
  FROM payments
  GROUP BY invoice_id
)
SELECT
  i.invoice_id,
  i.amount_cents - COALESCE(p.total_paid, 0) AS balance_due_cents
FROM invoices i
LEFT JOIN paid p ON p.invoice_id = i.invoice_id
WHERE i.amount_cents - COALESCE(p.total_paid, 0) > 0
ORDER BY i.invoice_id ASC;`,
        orderSensitive: true,
        fixtures: [
          {
            id: 'sql-de-v2-q2-f1',
            label: 'Primary partial, full, and zero-payment invoices',
            isHeldOut: false,
            sqliteSchemaSql: `
CREATE TABLE invoices (invoice_id TEXT, amount_cents INTEGER);
CREATE TABLE payments (payment_id TEXT, invoice_id TEXT, paid_cents INTEGER);
INSERT INTO invoices VALUES ('inv-1', 1000), ('inv-2', 2500), ('inv-3', 800);
INSERT INTO payments VALUES ('p1', 'inv-1', 600), ('p2', 'inv-1', 400), ('p3', 'inv-2', 1000);`,
            expectedColumns: ['invoice_id', 'balance_due_cents'],
            expectedRows: [
              ['inv-2', 1500],
              ['inv-3', 800],
            ],
          },
          {
            id: 'sql-de-v2-q2-f2',
            label: 'Alternate held-out overpayment and multi-installment invoices',
            isHeldOut: true,
            sqliteSchemaSql: `
CREATE TABLE invoices (invoice_id TEXT, amount_cents INTEGER);
CREATE TABLE payments (payment_id TEXT, invoice_id TEXT, paid_cents INTEGER);
INSERT INTO invoices VALUES ('b1', 5000), ('b2', 3000), ('b3', 1200);
INSERT INTO payments VALUES ('x1', 'b1', 2000), ('x2', 'b1', 1500), ('x3', 'b2', 3500);`,
            expectedColumns: ['invoice_id', 'balance_due_cents'],
            expectedRows: [
              ['b1', 1500],
              ['b3', 1200],
            ],
          },
        ],
        coachingNote:
          'Pre-aggregate payments by invoice_id and use LEFT JOIN + COALESCE so unpaid invoices are never dropped and multi-payment invoices never fan out.',
      },
    ],
  },
  {
    variantId: 'sql-ml-v3',
    roles: ['mlops', 'applied-genai', 'full-staff'],
    title: 'Point-in-Time Feature Lookup & Zero-Safe Slice Precision',
    tasks: [
      {
        taskId: 'exam-sql-ml-v3-q1',
        title: 'Task 1: Leakage-Free Point-in-Time Feature Join',
        prompt:
          'For each prediction in labels(pred_id, entity_id, label_ts), find the single most recent feature row in features(entity_id, feature_ts, risk_score) with feature_ts <= label_ts. Return pred_id and risk_score (NULL if no prior feature exists), ordered by pred_id ASC.',
        schemaSql: `
CREATE TABLE labels (pred_id TEXT, entity_id TEXT, label_ts TEXT);
CREATE TABLE features (entity_id TEXT, feature_ts TEXT, risk_score INTEGER);`,
        starterSql: `SELECT l.pred_id, NULL AS risk_score
FROM labels l
ORDER BY l.pred_id ASC;`,
        referenceSql: `WITH ranked AS (
  SELECT
    l.pred_id,
    f.risk_score,
    ROW_NUMBER() OVER (PARTITION BY l.pred_id ORDER BY f.feature_ts DESC) AS rn
  FROM labels l
  LEFT JOIN features f
    ON f.entity_id = l.entity_id
   AND f.feature_ts <= l.label_ts
)
SELECT pred_id, risk_score
FROM ranked
WHERE rn = 1
ORDER BY pred_id ASC;`,
        orderSensitive: true,
        fixtures: [
          {
            id: 'sql-ml-v3-q1-f1',
            label: 'Primary future-leakage and cold-start entity test',
            isHeldOut: false,
            sqliteSchemaSql: `
CREATE TABLE labels (pred_id TEXT, entity_id TEXT, label_ts TEXT);
CREATE TABLE features (entity_id TEXT, feature_ts TEXT, risk_score INTEGER);
INSERT INTO labels VALUES
  ('p1', 'u1', '2026-04-10T12:00:00Z'),
  ('p2', 'u2', '2026-04-10T09:00:00Z');
INSERT INTO features VALUES
  ('u1', '2026-04-10T10:00:00Z', 40),
  ('u1', '2026-04-10T11:30:00Z', 65),
  ('u1', '2026-04-10T13:00:00Z', 99),
  ('u2', '2026-04-10T10:00:00Z', 80);`,
            expectedColumns: ['pred_id', 'risk_score'],
            expectedRows: [
              ['p1', 65],
              ['p2', null],
            ],
          },
          {
            id: 'sql-ml-v3-q1-f2',
            label: 'Alternate exact-timestamp boundary test',
            isHeldOut: true,
            sqliteSchemaSql: `
CREATE TABLE labels (pred_id TEXT, entity_id TEXT, label_ts TEXT);
CREATE TABLE features (entity_id TEXT, feature_ts TEXT, risk_score INTEGER);
INSERT INTO labels VALUES
  ('k1', 'e9', '2026-05-01T08:00:00Z'),
  ('k2', 'e8', '2026-05-01T08:00:00Z');
INSERT INTO features VALUES
  ('e9', '2026-05-01T08:00:00Z', 55),
  ('e9', '2026-05-01T08:00:01Z', 95);`,
            expectedColumns: ['pred_id', 'risk_score'],
            expectedRows: [
              ['k1', 55],
              ['k2', null],
            ],
          },
        ],
        coachingNote:
          'LEFT JOIN with feature_ts <= label_ts preserves cold-start entities as NULL while blocking future feature leakage.',
      },
      {
        taskId: 'exam-sql-ml-v3-q2',
        title: 'Task 2: Zero-Denominator Safe Slice Precision Audit',
        prompt:
          'From eval_preds(segment, y_true, y_pred) where values are 0 or 1, return segment, tp (y_true=1 and y_pred=1), fp (y_true=0 and y_pred=1), and precision_pct rounded to 1 decimal place (0.0 when tp + fp = 0). Order by segment ASC.',
        schemaSql: `
CREATE TABLE eval_preds (segment TEXT, y_true INTEGER, y_pred INTEGER);`,
        starterSql: `SELECT segment, 0 AS tp, 0 AS fp, 0.0 AS precision_pct
FROM eval_preds
GROUP BY segment
ORDER BY segment ASC;`,
        referenceSql: `SELECT
  segment,
  SUM(CASE WHEN y_true = 1 AND y_pred = 1 THEN 1 ELSE 0 END) AS tp,
  SUM(CASE WHEN y_true = 0 AND y_pred = 1 THEN 1 ELSE 0 END) AS fp,
  CASE
    WHEN SUM(CASE WHEN y_pred = 1 THEN 1 ELSE 0 END) = 0 THEN 0.0
    ELSE ROUND(
      100.0 * SUM(CASE WHEN y_true = 1 AND y_pred = 1 THEN 1 ELSE 0 END)
      / SUM(CASE WHEN y_pred = 1 THEN 1 ELSE 0 END),
      1
    )
  END AS precision_pct
FROM eval_preds
GROUP BY segment
ORDER BY segment ASC;`,
        orderSensitive: true,
        fixtures: [
          {
            id: 'sql-ml-v3-q2-f1',
            label: 'Primary mixed + zero-predicted-positive slice',
            isHeldOut: false,
            sqliteSchemaSql: `
CREATE TABLE eval_preds (segment TEXT, y_true INTEGER, y_pred INTEGER);
INSERT INTO eval_preds VALUES
  ('mobile', 1, 1), ('mobile', 1, 1), ('mobile', 0, 1), ('mobile', 0, 0),
  ('web', 1, 0), ('web', 0, 0);`,
            expectedColumns: ['segment', 'tp', 'fp', 'precision_pct'],
            expectedRows: [
              ['mobile', 2, 1, 66.7],
              ['web', 0, 0, 0],
            ],
          },
          {
            id: 'sql-ml-v3-q2-f2',
            label: 'Alternate held-out high/low precision slices',
            isHeldOut: true,
            sqliteSchemaSql: `
CREATE TABLE eval_preds (segment TEXT, y_true INTEGER, y_pred INTEGER);
INSERT INTO eval_preds VALUES
  ('enterprise', 1, 1), ('enterprise', 0, 1), ('enterprise', 0, 1), ('enterprise', 0, 1),
  ('smb', 1, 1), ('smb', 1, 1);`,
            expectedColumns: ['segment', 'tp', 'fp', 'precision_pct'],
            expectedRows: [
              ['enterprise', 1, 3, 25],
              ['smb', 2, 0, 100],
            ],
          },
        ],
        coachingNote:
          'Guard precision denominators with CASE WHEN predicted_positives = 0 THEN 0.0 and use 100.0 floating-point multiplication to avoid integer truncation.',
      },
    ],
  },
];

export const EXAM_CLI_VARIANTS: readonly ExamCliVariantSpec[] = [
  {
    variantId: 'py-de-v1',
    sectionId: 'python',
    roles: ['data-engineer', 'full-staff'],
    title: 'Deterministic Multi-Currency Ledger Aggregator & Tests',
    summary:
      'Implement an integer-minor-unit settlement normalizer with idempotent replay keys, quarantine routing, and non-trivial learner pytest cases.',
    initCommand:
      'exercises/python/.venv/bin/python exercises/exam_runner.py init --section python --variant py-de-v1 --out /tmp/{{attemptId}}-py',
    verifyCommandTemplate:
      'exercises/python/.venv/bin/python exercises/exam_runner.py verify --section python --variant py-de-v1 --work-dir /tmp/{{attemptId}}-py --role {{role}} --attempt-id {{attemptId}} --report /tmp/{{attemptId}}-python-report.json',
    coachingNote:
      'Avoid float money arithmetic, isolate validation errors to quarantine without aborting valid rows, and write tests covering duplicate IDs and mixed currencies.',
  },
  {
    variantId: 'py-mlops-v2',
    sectionId: 'python',
    roles: ['mlops', 'applied-genai', 'platform-sre', 'full-staff'],
    title: 'Bounded Token-Bucket Rate Limiter & Drift Guard',
    summary:
      'Implement a deterministic sliding-window rate/latency guard with explicit clock injection, malformed payload rejection, and unit tests.',
    initCommand:
      'exercises/python/.venv/bin/python exercises/exam_runner.py init --section python --variant py-mlops-v2 --out /tmp/{{attemptId}}-py',
    verifyCommandTemplate:
      'exercises/python/.venv/bin/python exercises/exam_runner.py verify --section python --variant py-mlops-v2 --work-dir /tmp/{{attemptId}}-py --role {{role}} --attempt-id {{attemptId}} --report /tmp/{{attemptId}}-python-report.json',
    coachingNote:
      'Inject deterministic timestamps instead of wall-clock sleeps, enforce strict window boundaries, and test zero-budget and out-of-order timestamps.',
  },
  {
    variantId: 'maint-de-v1',
    sectionId: 'maintenance',
    roles: ['data-engineer', 'full-staff'],
    title: 'Unfamiliar Batch Reconciliation Service Defect',
    summary:
      'Diagnose a multi-file ingestion/reporting service whose nightly totals drift on late-arriving refunds; add a regression test failing on the starter and patch cleanly.',
    initCommand:
      'exercises/python/.venv/bin/python exercises/exam_runner.py init --section maintenance --variant maint-de-v1 --out /tmp/{{attemptId}}-maint',
    verifyCommandTemplate:
      'exercises/python/.venv/bin/python exercises/exam_runner.py verify --section maintenance --variant maint-de-v1 --work-dir /tmp/{{attemptId}}-maint --role {{role}} --attempt-id {{attemptId}} --report /tmp/{{attemptId}}-maint-report.json',
    coachingNote:
      'Trace state across ingestion, transform, and report modules before patching; prove your regression test fails against the original code before fixing.',
  },
  {
    variantId: 'maint-platform-v2',
    sectionId: 'maintenance',
    roles: ['platform-sre', 'mlops', 'applied-genai', 'full-staff'],
    title: 'Unfamiliar Retry & Circuit-Breaker Service Defect',
    summary:
      'Diagnose a multi-file worker queue service that retries non-idempotent 4xx errors and leaks half-open breaker slots; add a failing-then-passing regression test.',
    initCommand:
      'exercises/python/.venv/bin/python exercises/exam_runner.py init --section maintenance --variant maint-platform-v2 --out /tmp/{{attemptId}}-maint',
    verifyCommandTemplate:
      'exercises/python/.venv/bin/python exercises/exam_runner.py verify --section maintenance --variant maint-platform-v2 --work-dir /tmp/{{attemptId}}-maint --role {{role}} --attempt-id {{attemptId}} --report /tmp/{{attemptId}}-maint-report.json',
    coachingNote:
      'Separate transient 5xx/timeout retries from terminal 4xx faults, bound retry counts, and verify half-open slot release on exceptions.',
  },
  {
    variantId: 'chg-cap01-v1',
    sectionId: 'change_request',
    roles: ['data-engineer', 'full-staff'],
    title: 'Post-Submission Change: Retroactive Tier Restatement',
    summary:
      'Modify a baseline lakehouse processor to restate one historical partition without duplicating SCD2 active rows, backed by a new regression test.',
    initCommand:
      'exercises/python/.venv/bin/python exercises/exam_runner.py init --section change_request --variant chg-cap01-v1 --out /tmp/{{attemptId}}-chg',
    verifyCommandTemplate:
      'exercises/python/.venv/bin/python exercises/exam_runner.py verify --section change_request --variant chg-cap01-v1 --work-dir /tmp/{{attemptId}}-chg --role {{role}} --attempt-id {{attemptId}} --report /tmp/{{attemptId}}-chg-report.json',
    coachingNote:
      'Preserve unchanged partitions, verify exactly one active row per entity after restatement, and keep baseline regression tests green.',
  },
  {
    variantId: 'chg-cap06-v2',
    sectionId: 'change_request',
    roles: ['applied-genai', 'mlops', 'platform-sre', 'full-staff'],
    title: 'Post-Submission Change: Grounded Abstention & Citation Guard',
    summary:
      'Extend a baseline RAG/serving pipeline to abstain cleanly when top retrieval evidence falls below threshold and reject uncited claims.',
    initCommand:
      'exercises/python/.venv/bin/python exercises/exam_runner.py init --section change_request --variant chg-cap06-v2 --out /tmp/{{attemptId}}-chg',
    verifyCommandTemplate:
      'exercises/python/.venv/bin/python exercises/exam_runner.py verify --section change_request --variant chg-cap06-v2 --work-dir /tmp/{{attemptId}}-chg --role {{role}} --attempt-id {{attemptId}} --report /tmp/{{attemptId}}-chg-report.json',
    coachingNote:
      'Validate citation IDs strictly against retrieved chunk IDs, return explicit abstention status below score threshold, and keep latency budgets intact.',
  },
];

export const EXAM_DESIGN_VARIANTS: readonly ExamDesignVariantSpec[] = [
  {
    variantId: 'des-de-v1',
    roles: ['data-engineer', 'full-staff'],
    title: 'Multi-Currency Settlement Lakehouse & Finance SLA',
    initialPrompt:
      'Design an idempotent daily + near-real-time merchant settlement pipeline handling 8M events/day across 3 currencies with Finance reconciliation by 06:00 local time and $500/month cloud ceiling.',
    constraints: [
      'Exact integer minor-unit arithmetic; never mix currencies in a single sum.',
      'Late refunds arrive up to 14 days after settlement.',
      'Replaying any 24h window must produce byte-identical control totals.',
    ],
    followUpPrompt:
      'TIMED FOLLOW-UP: An upstream gateway switches merchant_id format mid-month and Finance requests a 7-day retroactive restatement without breaking live dashboard queries. How do you evolve your schema, backfill, and audit sign-off?',
    checks: DESIGN_CHECK_ANCHORS,
    postSubmissionCoaching:
      'Strong answers separate immutable bronze logs from idempotent partition-overwrite silver/gold tables, size storage/scan cost explicitly, and version merchant key crosswalks before backfilling.',
  },
  {
    variantId: 'des-de-v2',
    roles: ['data-engineer', 'full-staff'],
    title: 'Skewed Clickstream Attribution & Warehouse Cost Guard',
    initialPrompt:
      'Design a streaming + batch attribution pipeline ingesting 15k events/sec where 2 enterprise tenants produce 45% of traffic, keeping p99 end-to-end freshness under 5 minutes and warehouse scan bills predictable.',
    constraints: [
      'Out-of-order mobile events arrive up to 30 minutes late.',
      'Malformed schema payloads must never stall healthy partitions.',
      'Analysts query 90-day lookbacks interactively.',
    ],
    followUpPrompt:
      'TIMED FOLLOW-UP: A noisy tenant spikes 8x during a flash sale while a downstream consumer falls 40 minutes behind. Specify exact backpressure, salting, and cost-cap safeguards.',
    checks: DESIGN_CHECK_ANCHORS,
    postSubmissionCoaching:
      'Address hot-key salting or isolated tenant topics, bounded watermarks + late-data side output, DLQ quarantine, and partition/cluster pruning.',
  },
  {
    variantId: 'des-ml-v1',
    roles: ['mlops', 'full-staff'],
    title: 'Low-Latency Fraud Scoring With Zero Training-Serving Skew',
    initialPrompt:
      'Design an online fraud scoring service (p95 <= 45ms at 1,200 RPS) backed by offline point-in-time feature generation, canary rollout, and automatic rollback.',
    constraints: [
      'Cold-start merchants have no historical velocity features.',
      'Feature staleness > 5 minutes must degrade safely rather than block checkout.',
      'Monthly serving + monitoring budget is tightly capped.',
    ],
    followUpPrompt:
      'TIMED FOLLOW-UP: A newly promoted model changes a feature normalization contract and spikes p95 latency to 240ms while raising false declines. Walk through detection, automated rollback, and postmortem actions.',
    checks: DESIGN_CHECK_ANCHORS,
    postSubmissionCoaching:
      'Pair schema-versioned ONNX artifacts with dual-read compatibility, explicit fallback thresholds on stale features, and automated canary rollback tied to both latency and calibration drift.',
  },
  {
    variantId: 'des-ai-v1',
    roles: ['applied-genai', 'full-staff'],
    title: 'Enterprise Hybrid RAG Assistant With Grounded Citations',
    initialPrompt:
      'Design an internal policy & runbook assistant over 120k changing documents with role-based access control, hybrid lexical+vector retrieval, strict citation grounding, and offline eval regression gates.',
    constraints: [
      'Users must never see excerpts from documents outside their ACL group.',
      'Unsupported questions must trigger explicit abstention instead of hallucination.',
      'p95 latency <= 2.5s under 150 concurrent staff users.',
    ],
    followUpPrompt:
      'TIMED FOLLOW-UP: A quarterly policy update invalidates 18% of corpus chunks and introduces unanswerable questions. How do you re-index atomically, evaluate Recall@5/MRR/abstention by slice, and block bad prompts in CI?',
    checks: DESIGN_CHECK_ANCHORS,
    postSubmissionCoaching:
      'Enforce ACL filtering before vector/BM25 scoring, version index aliases for atomic cutover, enforce citation subset validation, and gate deploys on held-out slice regression metrics.',
  },
  {
    variantId: 'des-platform-v1',
    roles: ['platform-sre', 'full-staff'],
    title: 'Multi-Tenant Kubernetes Rollout & Zero-Downtime Migration',
    initialPrompt:
      'Design a scale-to-zero + autoscaled microservice platform handling bursty API traffic and PostgreSQL schema migrations with strict error budgets, supply-chain pinning, and fast rollback.',
    constraints: [
      'Zero table-locking DDL outages during peak hours.',
      'Secrets must never live in images or plain env dumps.',
      'Every release must be reproducible and reversible within 3 minutes.',
    ],
    followUpPrompt:
      'TIMED FOLLOW-UP: A deployment passes liveness checks but leaks DB connections under load, causing cascading 503s across tenants. Describe readiness probes, pool isolation, rollback, and blameless postmortem evidence.',
    checks: DESIGN_CHECK_ANCHORS,
    postSubmissionCoaching:
      'Separate liveness from dependency-aware readiness, enforce expand-and-contract migrations, bound per-tenant connection pools/HPA limits, and pin immutable image digests.',
  },
];

export function getExamSqlVariant(variantId: string): ExamSqlVariantSpec | undefined {
  return EXAM_SQL_VARIANTS.find((v) => v.variantId === variantId);
}

export function getExamCliVariant(variantId: string): ExamCliVariantSpec | undefined {
  return EXAM_CLI_VARIANTS.find((v) => v.variantId === variantId);
}

export function getExamDesignVariant(variantId: string): ExamDesignVariantSpec | undefined {
  return EXAM_DESIGN_VARIANTS.find((v) => v.variantId === variantId);
}
