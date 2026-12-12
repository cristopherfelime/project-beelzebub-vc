/**
 * Lazily loaded held-out SQL Crucible verification fixture sets.
 * Kept separate from `sqlCrucibleEngine.ts` so Vite splits held-out cases into a
 * dedicated lazy chunk and hardcoding primary example rows fails execution grading.
 */
import type { SqlCrucibleChallenge, SqlFixtureCase } from '../engines/sqlCrucibleEngine';

export const SQL_CRUCIBLE_FIXTURE_VERSION = '2026.12.v1';

export const SQL_CRUCIBLE_HELD_OUT_FIXTURES: Record<string, SqlFixtureCase[]> = {
  'sql-window-dedup': [
    {
      id: 'dedup-alt-1',
      label: 'Held-out case 1 (out-of-order multi-version & single-event orders)',
      isHeldOut: true,
      hint: 'Verify ordering by version DESC across arbitrary order IDs, including single-version orders and out-of-order inserts.',
      sqliteSchemaSql: `CREATE TABLE order_cdc_events (
  event_id   TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL,
  version    INTEGER NOT NULL,
  status     TEXT NOT NULL,
  event_ts   TEXT NOT NULL
);
INSERT INTO order_cdc_events (event_id, order_id, version, status, event_ts) VALUES
  ('ev-901', 'ord-X', 2, 'PAID',      '2026-12-01 08:05:00'),
  ('ev-904', 'ord-X', 4, 'SHIPPED',   '2026-12-01 08:20:00'),
  ('ev-902', 'ord-X', 1, 'CREATED',   '2026-12-01 08:00:00'),
  ('ev-903', 'ord-X', 3, 'PACKED',    '2026-12-01 08:12:00'),
  ('ev-910', 'ord-Y', 1, 'CREATED',   '2026-12-01 09:00:00'),
  ('ev-921', 'ord-Z', 7, 'CANCELLED', '2026-12-01 10:30:00'),
  ('ev-920', 'ord-Z', 5, 'AUTH',      '2026-12-01 10:00:00');`,
      expectedColumns: ['event_id', 'order_id', 'version', 'status', 'event_ts'],
      expectedRows: [
        ['ev-904', 'ord-X', 4, 'SHIPPED', '2026-12-01 08:20:00'],
        ['ev-910', 'ord-Y', 1, 'CREATED', '2026-12-01 09:00:00'],
        ['ev-921', 'ord-Z', 7, 'CANCELLED', '2026-12-01 10:30:00'],
      ],
    },
    {
      id: 'dedup-alt-2',
      label: 'Held-out case 2 (tied version broken by latest event_ts & clock skew)',
      isHeldOut: true,
      hint: 'Break tied versions by event_ts DESC while still prioritizing higher version over a later timestamp on a stale version.',
      sqliteSchemaSql: `CREATE TABLE order_cdc_events (
  event_id   TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL,
  version    INTEGER NOT NULL,
  status     TEXT NOT NULL,
  event_ts   TEXT NOT NULL
);
INSERT INTO order_cdc_events (event_id, order_id, version, status, event_ts) VALUES
  ('ev-t1', 'ord-T1', 3, 'RETRY_1', '2026-12-02 12:00:00'),
  ('ev-t2', 'ord-T1', 3, 'SETTLED', '2026-12-02 12:00:05'),
  ('ev-t0', 'ord-T1', 2, 'AUTH',    '2026-12-02 11:59:00'),
  ('ev-t3', 'ord-T2', 10, 'FINAL',  '2026-12-02 14:00:00'),
  ('ev-t4', 'ord-T2', 9, 'PENDING', '2026-12-02 14:15:00');`,
      expectedColumns: ['event_id', 'order_id', 'version', 'status', 'event_ts'],
      expectedRows: [
        ['ev-t2', 'ord-T1', 3, 'SETTLED', '2026-12-02 12:00:05'],
        ['ev-t3', 'ord-T2', 10, 'FINAL', '2026-12-02 14:00:00'],
      ],
    },
  ],
  'sql-gaps-islands': [
    {
      id: 'gaps-alt-1',
      label: 'Held-out case 1 (month-end rollover & duplicate active days)',
      isHeldOut: true,
      hint: 'Deduplicate multiple events on the same date and handle calendar month rollovers without day-of-month arithmetic bugs.',
      sqliteSchemaSql: `CREATE TABLE merchant_daily_activity (
  merchant_id    TEXT NOT NULL,
  activity_date  TEXT NOT NULL
);
INSERT INTO merchant_daily_activity (merchant_id, activity_date) VALUES
  ('m_A', '2026-01-30'),
  ('m_A', '2026-01-31'),
  ('m_A', '2026-01-31'),
  ('m_A', '2026-02-01'),
  ('m_A', '2026-02-03'),
  ('m_B', '2026-02-27'),
  ('m_B', '2026-02-28'),
  ('m_B', '2026-03-01');`,
      expectedColumns: ['merchant_id', 'streak_start', 'streak_end', 'streak_days'],
      expectedRows: [
        ['m_A', '2026-01-30', '2026-02-01', 3],
        ['m_A', '2026-02-03', '2026-02-03', 1],
        ['m_B', '2026-02-27', '2026-03-01', 3],
      ],
    },
    {
      id: 'gaps-alt-2',
      label: 'Held-out case 2 (year boundary, triple duplicates & alternating gaps)',
      isHeldOut: true,
      hint: 'Verify year rollover (Dec 31 -> Jan 1), duplicate-day deduplication, and deterministic ordering by (merchant_id, streak_start).',
      sqliteSchemaSql: `CREATE TABLE merchant_daily_activity (
  merchant_id    TEXT NOT NULL,
  activity_date  TEXT NOT NULL
);
INSERT INTO merchant_daily_activity (merchant_id, activity_date) VALUES
  ('m_10', '2025-12-30'),
  ('m_10', '2025-12-31'),
  ('m_10', '2026-01-01'),
  ('m_10', '2026-01-01'),
  ('m_10', '2026-01-01'),
  ('m_10', '2026-01-04'),
  ('m_10', '2026-01-05'),
  ('m_20', '2026-01-02'),
  ('m_20', '2026-01-04'),
  ('m_20', '2026-01-06');`,
      expectedColumns: ['merchant_id', 'streak_start', 'streak_end', 'streak_days'],
      expectedRows: [
        ['m_10', '2025-12-30', '2026-01-01', 3],
        ['m_10', '2026-01-04', '2026-01-05', 2],
        ['m_20', '2026-01-02', '2026-01-02', 1],
        ['m_20', '2026-01-04', '2026-01-04', 1],
        ['m_20', '2026-01-06', '2026-01-06', 1],
      ],
    },
  ],
  'sql-retention-cohort': [
    {
      id: 'cohort-alt-1',
      label: 'Held-out case 1 (pre-signup events, dormant signups & multi-click dedup)',
      isHeldOut: true,
      hint: 'Exclude pre-signup events inside the LEFT JOIN ON predicate, preserve dormant users as NULL activity_month, and keep full cohort_users denominator.',
      sqliteSchemaSql: `CREATE TABLE users (
  user_id    TEXT PRIMARY KEY,
  signup_ts  TEXT NOT NULL
);
CREATE TABLE user_events (
  event_id   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  event_ts   TEXT NOT NULL
);
INSERT INTO users (user_id, signup_ts) VALUES
  ('ua', '2026-08-10 10:00:00'),
  ('ub', '2026-08-15 12:00:00'),
  ('uc', '2026-09-01 08:00:00'),
  ('ud', '2026-09-20 15:00:00');
INSERT INTO user_events (event_id, user_id, event_ts) VALUES
  ('ev1', 'ua', '2026-08-09 23:59:59'),
  ('ev2', 'ua', '2026-08-10 10:00:00'),
  ('ev3', 'ua', '2026-08-22 11:00:00'),
  ('ev4', 'ua', '2026-09-05 09:00:00'),
  ('ev5', 'ub', '2026-08-01 00:00:00'),
  ('ev6', 'uc', '2026-09-02 10:00:00'),
  ('ev7', 'ud', '2026-09-25 10:00:00');`,
      expectedColumns: ['cohort_month', 'activity_month', 'cohort_users', 'retained_users'],
      expectedRows: [
        ['2026-08-01', null, 2, 0],
        ['2026-08-01', '2026-08-01', 2, 1],
        ['2026-08-01', '2026-09-01', 2, 1],
        ['2026-09-01', '2026-09-01', 2, 2],
      ],
    },
    {
      id: 'cohort-alt-2',
      label: 'Held-out case 2 (cross-year cohorts & zero-event cohort)',
      isHeldOut: true,
      hint: 'Preserve cohorts whose users have zero post-signup events and order cleanly across year boundaries.',
      sqliteSchemaSql: `CREATE TABLE users (
  user_id    TEXT PRIMARY KEY,
  signup_ts  TEXT NOT NULL
);
CREATE TABLE user_events (
  event_id   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  event_ts   TEXT NOT NULL
);
INSERT INTO users (user_id, signup_ts) VALUES
  ('ux1', '2025-12-05 09:00:00'),
  ('ux2', '2025-12-18 09:00:00'),
  ('uy1', '2026-01-03 09:00:00');
INSERT INTO user_events (event_id, user_id, event_ts) VALUES
  ('ex1', 'ux1', '2025-12-06 09:00:00'),
  ('ex2', 'ux1', '2026-01-10 09:00:00'),
  ('ex3', 'ux2', '2026-01-11 09:00:00');`,
      expectedColumns: ['cohort_month', 'activity_month', 'cohort_users', 'retained_users'],
      expectedRows: [
        ['2025-12-01', '2025-12-01', 2, 1],
        ['2025-12-01', '2026-01-01', 2, 2],
        ['2026-01-01', null, 1, 0],
      ],
    },
  ],
  'sql-sessionization-30m': [
    {
      id: 'session-alt-1',
      label: 'Held-out case 1 (exact 1800s vs 1801s boundary & interleaved users)',
      isHeldOut: true,
      hint: 'A new session begins strictly when the inactivity gap is > 1800 seconds (exact 30m00s stays in the current session).',
      sqliteSchemaSql: `CREATE TABLE clickstream (
  event_id  TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TEXT NOT NULL,
  page      TEXT NOT NULL
);
INSERT INTO clickstream (event_id, user_id, event_ts, page) VALUES
  ('k1', 'u_alpha', '2026-12-01 10:00:00', '/a'),
  ('k4', 'u_beta',  '2026-12-01 10:10:00', '/x'),
  ('k2', 'u_alpha', '2026-12-01 10:30:00', '/b'),
  ('k5', 'u_beta',  '2026-12-01 10:55:00', '/y'),
  ('k3', 'u_alpha', '2026-12-01 11:00:01', '/c'),
  ('k6', 'u_beta',  '2026-12-01 11:24:59', '/z');`,
      expectedColumns: ['event_id', 'user_id', 'event_ts', 'page', 'session_seq'],
      expectedRows: [
        ['k1', 'u_alpha', '2026-12-01 10:00:00', '/a', 1],
        ['k2', 'u_alpha', '2026-12-01 10:30:00', '/b', 1],
        ['k3', 'u_alpha', '2026-12-01 11:00:01', '/c', 2],
        ['k4', 'u_beta',  '2026-12-01 10:10:00', '/x', 1],
        ['k5', 'u_beta',  '2026-12-01 10:55:00', '/y', 2],
        ['k6', 'u_beta',  '2026-12-01 11:24:59', '/z', 2],
      ],
    },
    {
      id: 'session-alt-2',
      label: 'Held-out case 2 (chained 25m events across hour boundary & 3 sessions)',
      isHeldOut: true,
      hint: 'Chained activity every 25 minutes across wall-clock hours remains session 1; subsequent >30m gaps increment session_seq.',
      sqliteSchemaSql: `CREATE TABLE clickstream (
  event_id  TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TEXT NOT NULL,
  page      TEXT NOT NULL
);
INSERT INTO clickstream (event_id, user_id, event_ts, page) VALUES
  ('s1', 'u_chain', '2026-12-05 08:00:00', '/1'),
  ('s2', 'u_chain', '2026-12-05 08:25:00', '/2'),
  ('s3', 'u_chain', '2026-12-05 08:50:00', '/3'),
  ('s4', 'u_chain', '2026-12-05 09:15:00', '/4'),
  ('s5', 'u_chain', '2026-12-05 10:00:00', '/5'),
  ('s6', 'u_chain', '2026-12-05 12:00:00', '/6'),
  ('s7', 'u_solo',  '2026-12-05 09:00:00', '/home');`,
      expectedColumns: ['event_id', 'user_id', 'event_ts', 'page', 'session_seq'],
      expectedRows: [
        ['s1', 'u_chain', '2026-12-05 08:00:00', '/1', 1],
        ['s2', 'u_chain', '2026-12-05 08:25:00', '/2', 1],
        ['s3', 'u_chain', '2026-12-05 08:50:00', '/3', 1],
        ['s4', 'u_chain', '2026-12-05 09:15:00', '/4', 1],
        ['s5', 'u_chain', '2026-12-05 10:00:00', '/5', 2],
        ['s6', 'u_chain', '2026-12-05 12:00:00', '/6', 3],
        ['s7', 'u_solo',  '2026-12-05 09:00:00', '/home', 1],
      ],
    },
  ],
  'sql-scd2-multichange': [
    {
      id: 'scd2-alt-1',
      label: 'Held-out case 1 (existing history, 3 out-of-order updates, no-op & multi-row new customer)',
      isHeldOut: true,
      hint: 'Preserve prior expired rows, keep only the latest intra-batch staging row per customer, and avoid churning unchanged current tiers.',
      sqliteSchemaSql: `CREATE TABLE dim_customer_scd2 (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  valid_from   TEXT NOT NULL,
  valid_to     TEXT,
  is_current   INTEGER NOT NULL
);
CREATE TABLE stg_customer_updates (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
INSERT INTO dim_customer_scd2 (customer_id, tier, valid_from, valid_to, is_current) VALUES
  ('c_01', 'bronze', '2026-10-01 00:00:00', '2026-10-15 00:00:00', 0),
  ('c_01', 'silver', '2026-10-15 00:00:00', NULL, 1),
  ('c_02', 'gold',   '2026-10-01 00:00:00', NULL, 1);
INSERT INTO stg_customer_updates (customer_id, tier, updated_at) VALUES
  ('c_01', 'enterprise', '2026-11-20 18:00:00'),
  ('c_01', 'gold',       '2026-11-20 09:00:00'),
  ('c_01', 'platinum',   '2026-11-20 14:00:00'),
  ('c_02', 'gold',       '2026-11-20 12:00:00'),
  ('c_03', 'silver',     '2026-11-20 10:00:00'),
  ('c_03', 'gold',       '2026-11-20 16:00:00');`,
      expectedColumns: ['customer_id', 'tier', 'valid_from', 'valid_to', 'is_current'],
      expectedRows: [
        ['c_01', 'bronze', '2026-10-01 00:00:00', '2026-10-15 00:00:00', 0],
        ['c_01', 'silver', '2026-10-15 00:00:00', '2026-11-20 18:00:00', 0],
        ['c_01', 'enterprise', '2026-11-20 18:00:00', null, 1],
        ['c_02', 'gold', '2026-10-01 00:00:00', null, 1],
        ['c_03', 'gold', '2026-11-20 16:00:00', null, 1],
      ],
    },
    {
      id: 'scd2-alt-2',
      label: 'Held-out case 2 (tier reversion to historical value & untouched customer)',
      isHeldOut: true,
      hint: 'When a customer returns to a previously expired tier, close only the active is_current = 1 row and insert a new active row.',
      sqliteSchemaSql: `CREATE TABLE dim_customer_scd2 (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  valid_from   TEXT NOT NULL,
  valid_to     TEXT,
  is_current   INTEGER NOT NULL
);
CREATE TABLE stg_customer_updates (
  customer_id  TEXT NOT NULL,
  tier         TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
INSERT INTO dim_customer_scd2 (customer_id, tier, valid_from, valid_to, is_current) VALUES
  ('c_90', 'gold',   '2026-09-01 00:00:00', '2026-10-01 00:00:00', 0),
  ('c_90', 'silver', '2026-10-01 00:00:00', NULL, 1),
  ('c_91', 'bronze', '2026-09-01 00:00:00', NULL, 1);
INSERT INTO stg_customer_updates (customer_id, tier, updated_at) VALUES
  ('c_90', 'gold',   '2026-11-25 11:00:00');`,
      expectedColumns: ['customer_id', 'tier', 'valid_from', 'valid_to', 'is_current'],
      expectedRows: [
        ['c_90', 'gold', '2026-09-01 00:00:00', '2026-10-01 00:00:00', 0],
        ['c_90', 'silver', '2026-10-01 00:00:00', '2026-11-25 11:00:00', 0],
        ['c_90', 'gold', '2026-11-25 11:00:00', null, 1],
        ['c_91', 'bronze', '2026-09-01 00:00:00', null, 1],
      ],
    },
  ],
  'sql-asof-pit-ttl': [
    {
      id: 'asof-alt-1',
      label: 'Held-out case 1 (exact 86400s vs 86401s TTL, future-only user & multi-snapshot PIT)',
      isHeldOut: true,
      hint: 'Keep exact 24h (86400s) snapshots, null out 86401s stale rows without dropping labels, and never leak future feature_ts > event_ts.',
      sqliteSchemaSql: `CREATE TABLE fraud_labels (
  txn_id    TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TEXT NOT NULL,
  is_fraud  INTEGER NOT NULL
);
CREATE TABLE user_features (
  user_id      TEXT NOT NULL,
  feature_ts   TEXT NOT NULL,
  velocity_1h  REAL NOT NULL
);
INSERT INTO fraud_labels (txn_id, user_id, event_ts, is_fraud) VALUES
  ('tx-10', 'u_exact24', '2026-12-02 12:00:00', 0),
  ('tx-11', 'u_over24',  '2026-12-02 12:00:01', 1),
  ('tx-12', 'u_multi',   '2026-12-02 12:00:00', 1),
  ('tx-13', 'u_future',  '2026-12-02 12:00:00', 0);
INSERT INTO user_features (user_id, feature_ts, velocity_1h) VALUES
  ('u_exact24', '2026-12-01 12:00:00', 3.25),
  ('u_over24',  '2026-12-01 12:00:00', 8.5),
  ('u_multi',   '2026-12-02 01:00:00', 2.0),
  ('u_multi',   '2026-12-02 11:30:00', 6.75),
  ('u_multi',   '2026-12-02 12:00:01', 99.9),
  ('u_future',  '2026-12-02 13:00:00', 12.0);`,
      expectedColumns: ['txn_id', 'user_id', 'event_ts', 'is_fraud', 'velocity_1h'],
      expectedRows: [
        ['tx-10', 'u_exact24', '2026-12-02 12:00:00', 0, 3.25],
        ['tx-11', 'u_over24', '2026-12-02 12:00:01', 1, null],
        ['tx-12', 'u_multi', '2026-12-02 12:00:00', 1, 6.75],
        ['tx-13', 'u_future', '2026-12-02 12:00:00', 0, null],
      ],
    },
    {
      id: 'asof-alt-2',
      label: 'Held-out case 2 (exact event_ts match & multiple labels for same user)',
      isHeldOut: true,
      hint: 'Partition PIT ranking by txn_id (not user_id) so multiple transactions for one user each receive their own causal feature snapshot.',
      sqliteSchemaSql: `CREATE TABLE fraud_labels (
  txn_id    TEXT PRIMARY KEY,
  user_id   TEXT NOT NULL,
  event_ts  TEXT NOT NULL,
  is_fraud  INTEGER NOT NULL
);
CREATE TABLE user_features (
  user_id      TEXT NOT NULL,
  feature_ts   TEXT NOT NULL,
  velocity_1h  REAL NOT NULL
);
INSERT INTO fraud_labels (txn_id, user_id, event_ts, is_fraud) VALUES
  ('tx-20', 'u_same', '2026-12-05 09:00:00', 0),
  ('tx-21', 'u_same', '2026-12-05 15:00:00', 1),
  ('tx-22', 'u_none', '2026-12-05 15:00:00', 0);
INSERT INTO user_features (user_id, feature_ts, velocity_1h) VALUES
  ('u_same', '2026-12-05 09:00:00', 1.5),
  ('u_same', '2026-12-05 14:45:00', 9.2);`,
      expectedColumns: ['txn_id', 'user_id', 'event_ts', 'is_fraud', 'velocity_1h'],
      expectedRows: [
        ['tx-20', 'u_same', '2026-12-05 09:00:00', 0, 1.5],
        ['tx-21', 'u_same', '2026-12-05 15:00:00', 1, 9.2],
        ['tx-22', 'u_none', '2026-12-05 15:00:00', 0, null],
      ],
    },
  ],
  'sql-bq-partitioned': [
    {
      id: 'bq-alt-1',
      label: 'Held-out case 1 (non-SETTLED exclusion, partition boundaries & aggregation)',
      isHeldOut: true,
      hint: "Filter status = 'SETTLED', restrict event_date strictly to 2026-11-01..2026-11-07, and SUM(amount_myr) per (event_date, merchant_id).",
      sqliteSchemaSql: `CREATE TABLE payments_fact (
  payment_id        TEXT PRIMARY KEY,
  event_date        TEXT NOT NULL,
  merchant_id       TEXT NOT NULL,
  status            TEXT NOT NULL,
  amount_myr        REAL NOT NULL,
  raw_payload_json  TEXT NOT NULL
);
INSERT INTO payments_fact VALUES
  ('q1', '2026-10-31', 'm_x', 'SETTLED', 999.0, '{}'),
  ('q2', '2026-11-01', 'm_x', 'SETTLED', 40.5,  '{}'),
  ('q3', '2026-11-01', 'm_x', 'SETTLED', 59.5,  '{}'),
  ('q4', '2026-11-01', 'm_x', 'FAILED',  500.0, '{}'),
  ('q5', '2026-11-04', 'm_y', 'PENDING', 200.0, '{}'),
  ('q6', '2026-11-04', 'm_y', 'SETTLED', 75.25, '{}'),
  ('q7', '2026-11-07', 'm_z', 'SETTLED', 310.0, '{}'),
  ('q8', '2026-11-08', 'm_z', 'SETTLED', 888.0, '{}');
ATTACH DATABASE ':memory:' AS analytics;
CREATE TABLE analytics.payments_fact AS SELECT * FROM payments_fact;`,
      expectedColumns: ['event_date', 'merchant_id', 'total_amount_myr'],
      expectedRows: [
        ['2026-11-01', 'm_x', 100.0],
        ['2026-11-04', 'm_y', 75.25],
        ['2026-11-07', 'm_z', 310.0],
      ],
    },
    {
      id: 'bq-alt-2',
      label: 'Held-out case 2 (fractional sums, multiple merchants & refunded rows)',
      isHeldOut: true,
      hint: 'Verify fractional SUM(amount_myr), exclusion of REFUNDED rows, and grouping by both event_date and merchant_id.',
      sqliteSchemaSql: `CREATE TABLE payments_fact (
  payment_id        TEXT PRIMARY KEY,
  event_date        TEXT NOT NULL,
  merchant_id       TEXT NOT NULL,
  status            TEXT NOT NULL,
  amount_myr        REAL NOT NULL,
  raw_payload_json  TEXT NOT NULL
);
INSERT INTO payments_fact VALUES
  ('r1', '2026-11-02', 'm_1', 'SETTLED',  12.5,  '{}'),
  ('r2', '2026-11-02', 'm_1', 'SETTLED',  37.25, '{}'),
  ('r3', '2026-11-02', 'm_2', 'SETTLED',  80.0,  '{}'),
  ('r4', '2026-11-05', 'm_1', 'REFUNDED', 50.0,  '{}'),
  ('r5', '2026-11-06', 'm_2', 'SETTLED',  19.75, '{}');
ATTACH DATABASE ':memory:' AS analytics;
CREATE TABLE analytics.payments_fact AS SELECT * FROM payments_fact;`,
      expectedColumns: ['event_date', 'merchant_id', 'total_amount_myr'],
      expectedRows: [
        ['2026-11-02', 'm_1', 49.75],
        ['2026-11-02', 'm_2', 80.0],
        ['2026-11-06', 'm_2', 19.75],
      ],
    },
  ],
  'sql-sargable-btree': [
    {
      id: 'btree-alt-1',
      label: 'Held-out case 1 (sub-second 23:59:59.999 boundary & B-Tree index seek)',
      isHeldOut: true,
      hint: "Use half-open bounds >= '2026-11-20 00:00:00' AND < '2026-11-21 00:00:00' so sub-second rows like 23:59:59.999 are retained via composite index seek.",
      sqliteSchemaSql: `CREATE TABLE ledger_entries (
  entry_id      INTEGER PRIMARY KEY,
  merchant_id   TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL
);
CREATE INDEX idx_ledger_merchant_created ON ledger_entries (merchant_id, created_at);
INSERT INTO ledger_entries (entry_id, merchant_id, created_at, amount_cents) VALUES
  (10, 'm_8842', '2026-11-19 23:59:59.999', 500),
  (11, 'm_8842', '2026-11-20 00:00:00.000', 1100),
  (12, 'm_8842', '2026-11-20 14:22:10.125', 2200),
  (13, 'm_8842', '2026-11-20 23:59:59.999', 3300),
  (14, 'm_8842', '2026-11-21 00:00:00.000', 4400),
  (15, 'm_0001', '2026-11-20 10:00:00',     9900);`,
      expectedColumns: ['entry_id', 'merchant_id', 'created_at', 'amount_cents'],
      expectedRows: [
        [11, 'm_8842', '2026-11-20 00:00:00.000', 1100],
        [12, 'm_8842', '2026-11-20 14:22:10.125', 2200],
        [13, 'm_8842', '2026-11-20 23:59:59.999', 3300],
      ],
    },
    {
      id: 'btree-alt-2',
      label: 'Held-out case 2 (prefix-decoy merchant ID & millisecond boundaries)',
      isHeldOut: true,
      hint: 'Match exact merchant_id equality and half-open timestamp range without hardcoding example entry IDs.',
      sqliteSchemaSql: `CREATE TABLE ledger_entries (
  entry_id      INTEGER PRIMARY KEY,
  merchant_id   TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  amount_cents  INTEGER NOT NULL
);
CREATE INDEX idx_ledger_merchant_created ON ledger_entries (merchant_id, created_at);
INSERT INTO ledger_entries (entry_id, merchant_id, created_at, amount_cents) VALUES
  (101, 'm_8842',  '2026-11-18 12:00:00',     100),
  (102, 'm_8842',  '2026-11-20 08:15:30.050', 6400),
  (103, 'm_8842',  '2026-11-20 23:59:59.001', 1250),
  (104, 'm_8842',  '2026-11-21 00:00:00.001', 700),
  (105, 'm_88420', '2026-11-20 12:00:00',     800);`,
      expectedColumns: ['entry_id', 'merchant_id', 'created_at', 'amount_cents'],
      expectedRows: [
        [102, 'm_8842', '2026-11-20 08:15:30.050', 6400],
        [103, 'm_8842', '2026-11-20 23:59:59.001', 1250],
      ],
    },
  ],
};

export function getFixtureCasesForChallenge(challenge: SqlCrucibleChallenge): SqlFixtureCase[] {
  const primary: SqlFixtureCase = {
    id: `${challenge.id}:primary`,
    label: 'Visible example dataset',
    isHeldOut: false,
    sqliteSchemaSql: challenge.sqliteSchemaSql,
    expectedColumns: challenge.expectedColumns,
    expectedRows: challenge.expectedRows,
  };
  const heldOut = SQL_CRUCIBLE_HELD_OUT_FIXTURES[challenge.id] ?? [];
  return [primary, ...heldOut];
}
