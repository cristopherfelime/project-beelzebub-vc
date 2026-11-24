from __future__ import annotations

import sqlite3


SCHEMA_SQL = """
CREATE TABLE merchants (
    merchant_id TEXT PRIMARY KEY,
    merchant_name TEXT NOT NULL,
    category TEXT NOT NULL,
    signup_month TEXT NOT NULL
);

CREATE TABLE merchant_history (
    history_id INTEGER PRIMARY KEY,
    merchant_id TEXT NOT NULL,
    tier TEXT NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT,
    is_current INTEGER NOT NULL
);

CREATE TABLE merchant_cdc_batch (
    batch_id INTEGER PRIMARY KEY,
    merchant_id TEXT NOT NULL,
    tier TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    seq_num INTEGER NOT NULL
);

CREATE TABLE users (
    user_id TEXT PRIMARY KEY,
    signup_date TEXT NOT NULL
);

CREATE TABLE orders (
    order_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    merchant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    fee_cents INTEGER NOT NULL,
    payment_method TEXT NOT NULL,
    latency_ms INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (order_id, version)
);

CREATE INDEX idx_orders_merchant_created ON orders (merchant_id, created_at);

CREATE TABLE payments (
    payment_id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    settled_cents INTEGER NOT NULL,
    fee_cents INTEGER NOT NULL,
    status TEXT NOT NULL,
    settled_at TEXT NOT NULL
);

CREATE TABLE user_events (
    event_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    channel TEXT NOT NULL,
    event_ts TEXT NOT NULL
);

CREATE TABLE feature_history (
    feature_id INTEGER PRIMARY KEY,
    user_id TEXT NOT NULL,
    risk_score REAL NOT NULL,
    feature_ts TEXT NOT NULL
);

CREATE TABLE org_hierarchy (
    org_id TEXT PRIMARY KEY,
    parent_org_id TEXT,
    org_name TEXT NOT NULL,
    merchant_id TEXT
);

CREATE TABLE order_sink (
    order_id TEXT PRIMARY KEY,
    version INTEGER NOT NULL,
    status TEXT NOT NULL,
    amount_cents INTEGER NOT NULL
);
"""


def create_seeded_connection(db_path: str = ":memory:") -> sqlite3.Connection:
    """Create and seed a deterministic SQLite 3.53.1 database for the 25 SQL-DE katas."""
    conn = sqlite3.connect(db_path)
    conn.executescript(SCHEMA_SQL)

    conn.executemany(
        "INSERT INTO merchants (merchant_id, merchant_name, category, signup_month) VALUES (?, ?, ?, ?)",
        [
            ("m1", "Kuala Brew", "fnb", "2025-01"),
            ("m2", "Penang Tech", "electronics", "2025-01"),
            ("m3", "KL Logistics", "logistics", "2025-01"),
            ("m4", "Johor Mart", "retail", "2025-02"),
            ("m5", "Ipoh Roasters", "fnb", "2025-02"),
        ],
    )

    conn.executemany(
        "INSERT INTO merchant_history (history_id, merchant_id, tier, valid_from, valid_to, is_current) VALUES (?, ?, ?, ?, ?, ?)",
        [
            # Healthy SCD-2 history with adjacent non-overlapping boundary
            (1, "m1", "starter", "2025-01-01 00:00:00", "2025-02-01 00:00:00", 0),
            (2, "m1", "growth", "2025-02-01 00:00:00", None, 1),
            (3, "m2", "enterprise", "2025-01-01 00:00:00", None, 1),
            # Broken m3: 2 current rows + overlapping intervals [Jan..May) and [Apr..Aug)
            (4, "m3", "starter", "2025-01-01 00:00:00", "2025-05-01 00:00:00", 1),
            (5, "m3", "growth", "2025-04-01 00:00:00", "2025-08-01 00:00:00", 1),
            # Broken m4: 0 current rows
            (6, "m4", "starter", "2025-02-01 00:00:00", "2025-03-01 00:00:00", 0),
            # Healthy m5: adjacent boundary 2025-03-01 == 2025-03-01 must NOT overlap
            (7, "m5", "starter", "2025-02-01 00:00:00", "2025-03-01 00:00:00", 0),
            (8, "m5", "pro", "2025-03-01 00:00:00", None, 1),
        ],
    )

    conn.executemany(
        "INSERT INTO merchant_cdc_batch (batch_id, merchant_id, tier, updated_at, seq_num) VALUES (?, ?, ?, ?, ?)",
        [
            (1, "m1", "starter", "2025-03-01 10:00:00", 1),
            (2, "m1", "growth", "2025-03-01 10:05:00", 1),
            (3, "m1", "enterprise", "2025-03-01 10:05:00", 2),
            (4, "m2", "growth", "2025-03-01 09:00:00", 1),
            (5, "m2", "pro", "2025-03-01 11:00:00", 1),
            (6, "m4", "starter", "2025-03-01 08:00:00", 1),
        ],
    )

    conn.executemany(
        "INSERT INTO users (user_id, signup_date) VALUES (?, ?)",
        [
            ("u1", "2025-01-01"),
            ("u2", "2025-01-01"),
            ("u3", "2025-01-01"),
            ("u4", "2025-02-01"),
            ("u5", "2025-02-03"),
            ("u_cold", "2025-03-01"),
            ("u_stale", "2025-03-01"),
        ],
    )

    conn.executemany(
        """
        INSERT INTO orders (
            order_id, version, merchant_id, user_id, status,
            amount_cents, fee_cents, payment_method, latency_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            # m1: out-of-order CDC versions (o1 v1->v2; o2 v2 inserted alongside stale v1)
            ("o1", 1, "m1", "u1", "pending", 1000, 30, "card", 100, "2025-01-01 10:00:00"),
            ("o1", 2, "m1", "u1", "paid", 1200, 36, "card", 110, "2025-01-01 10:00:00"),
            ("o2", 2, "m1", "u1", "paid", 1200, 36, "fpx", 120, "2025-01-02 10:00:00"),
            ("o2", 1, "m1", "u1", "pending", 900, 27, "fpx", 900, "2025-01-02 10:00:00"),
            ("o3", 1, "m1", "u2", "paid", 1000, 30, "ewallet", 130, "2025-01-03 10:00:00"),
            # Gap on 2025-01-04 for m1, then Jan 5-6 streak
            ("o4", 1, "m1", "u1", "paid", 1400, 42, "card", 140, "2025-01-05 10:00:00"),
            ("o5", 1, "m1", "u2", "paid", 1400, 42, "card", 150, "2025-01-06 10:00:00"),
            ("o6", 1, "m1", "u1", "paid", 1000, 30, "fpx", 160, "2025-02-10 12:00:00"),
            # m1 outlier order for 2-sigma anomaly detection (50000 vs 1000..1400)
            ("o7", 1, "m1", "u1", "paid", 50000, 1500, "card", 170, "2025-03-15 14:00:00"),
            # Cancelled order excluded from paid GMV & revenue cohorts
            ("o8", 1, "m1", "u3", "cancelled", 3000, 0, "card", 180, "2025-01-11 09:00:00"),
            # m2: 4-day streak Jan 1..Jan 4 + multi-month activity + >90d LTV test row (o15)
            ("o9", 1, "m2", "u2", "paid", 2000, 60, "card", 190, "2025-01-01 11:00:00"),
            ("o10", 1, "m2", "u3", "paid", 3000, 90, "ewallet", 200, "2025-01-02 11:00:00"),
            ("o11", 1, "m2", "u2", "paid", 2500, 75, "fpx", 210, "2025-01-03 11:00:00"),
            ("o16", 1, "m2", "u2", "paid", 2000, 60, "card", 260, "2025-01-04 11:00:00"),
            ("o12", 1, "m2", "u4", "paid", 4000, 120, "card", 220, "2025-02-02 12:00:00"),
            ("o13", 1, "m2", "u4", "paid", 4000, 120, "card", 230, "2025-03-04 12:00:00"),
            ("o14", 1, "m2", "u5", "paid", 1500, 45, "ewallet", 240, "2025-02-05 12:00:00"),
            ("o15", 1, "m2", "u1", "paid", 3000, 90, "card", 250, "2025-04-15 10:00:00"),
            # m3
            ("o17", 1, "m3", "u2", "paid", 5000, 150, "fpx", 270, "2025-02-12 09:00:00"),
            ("o18", 1, "m3", "u1", "paid", 5000, 150, "card", 280, "2025-02-20 09:00:00"),
            ("o19", 1, "m3", "u1", "paid", 6000, 180, "ewallet", 290, "2025-03-20 09:00:00"),
            # m5
            ("o20", 1, "m5", "u_cold", "paid", 1800, 54, "card", 300, "2025-03-05 10:00:00"),
            ("o21", 1, "m5", "u_stale", "paid", 1900, 57, "fpx", 310, "2025-03-06 10:00:00"),
        ],
    )

    conn.executemany(
        "INSERT INTO payments (payment_id, order_id, settled_cents, fee_cents, status, settled_at) VALUES (?, ?, ?, ?, ?, ?)",
        [
            ("p1", "o1", 1200, 36, "settled", "2025-01-01 10:01:00"),
            ("p2", "o2", 1200, 36, "settled", "2025-01-02 10:01:00"),
            ("p3", "o3", 1000, 30, "settled", "2025-01-03 10:01:00"),
            ("p4", "o4", 1400, 42, "settled", "2025-01-05 10:01:00"),
            ("p5", "o5", 1400, 42, "settled", "2025-01-06 10:01:00"),
            ("p6", "o6", 1000, 30, "settled", "2025-02-10 12:01:00"),
            ("p7", "o7", 50000, 1500, "settled", "2025-03-15 14:01:00"),
            ("p9", "o9", 2000, 60, "settled", "2025-01-01 11:01:00"),
            ("p10", "o10", 3000, 90, "settled", "2025-01-02 11:01:00"),
            ("p11", "o11", 2500, 75, "settled", "2025-01-03 11:01:00"),
            ("p12", "o12", 4000, 120, "settled", "2025-02-02 12:01:00"),
            ("p13", "o13", 4000, 120, "settled", "2025-03-04 12:01:00"),
            ("p14", "o14", 1500, 45, "settled", "2025-02-05 12:01:00"),
            ("p15", "o15", 3000, 90, "settled", "2025-04-15 10:01:00"),
            ("p16", "o16", 2000, 60, "settled", "2025-01-04 11:01:00"),
            ("p17", "o17", 5000, 150, "settled", "2025-02-12 09:01:00"),
            ("p18", "o18", 5000, 150, "settled", "2025-02-20 09:01:00"),
            ("p19", "o19", 6000, 180, "settled", "2025-03-20 09:01:00"),
            ("p20", "o20", 1800, 54, "settled", "2025-03-05 10:01:00"),
            # o21 intentionally unsettled to verify non-zero reconciliation variance on m5
            # Partial refunds on m2 (o10) and m3 (o18) to exercise refund subtraction in Q15
            ("p10-refund", "o10", 500, 0, "refunded", "2025-01-03 12:00:00"),
            ("p18-refund", "o18", 1000, 0, "refunded", "2025-02-21 10:00:00"),
            # 2 orphan payments with no matching order
            ("pay-orphan-1", "ord-missing-901", 2500, 75, "settled", "2025-03-01 12:00:00"),
            ("pay-orphan-2", "ord-missing-902", 900, 27, "settled", "2025-03-02 12:00:00"),
        ],
    )

    conn.executemany(
        "INSERT INTO user_events (event_id, user_id, event_type, channel, event_ts) VALUES (?, ?, ?, ?, ?)",
        [
            # u1 Session 1 [10:00..10:25] and Session 2 [11:00] (gap 2100s > 1800s)
            ("ev1", "u1", "view", "organic", "2025-03-10 10:00:00"),
            ("ev2", "u1", "add_to_cart", "organic", "2025-03-10 10:15:00"),
            ("ev3", "u1", "checkout", "search", "2025-03-10 10:25:00"),
            ("ev4", "u1", "purchase", "email", "2025-03-10 11:00:00"),
            # u2 Session 1 [10:10..10:30] overlaps u1 Session 1
            ("ev5", "u2", "view", "paid_social", "2025-03-10 10:10:00"),
            ("ev6", "u2", "add_to_cart", "paid_social", "2025-03-10 10:20:00"),
            ("ev7", "u2", "checkout", "direct", "2025-03-10 10:30:00"),
            # u3 Session 1 [10:12..10:22] overlaps u1 and u2 -> peak concurrency = 3
            ("ev8", "u3", "view", "referral", "2025-03-10 10:12:00"),
            ("ev9", "u3", "add_to_cart", "referral", "2025-03-10 10:22:00"),
            # u4 single view
            ("ev10", "u4", "view", "organic", "2025-03-10 14:00:00"),
            # Cold-start and stale feature users
            ("ev11", "u_cold", "view", "direct", "2025-03-10 15:00:00"),
            ("ev12", "u_stale", "view", "direct", "2025-03-10 16:00:00"),
        ],
    )

    conn.executemany(
        "INSERT INTO feature_history (feature_id, user_id, risk_score, feature_ts) VALUES (?, ?, ?, ?)",
        [
            (1, "u1", 0.15, "2025-03-09 20:00:00"),
            (2, "u1", 0.42, "2025-03-10 10:20:00"),
            # Future leak relative to all u1 events (12:00 > 11:00)
            (3, "u1", 0.99, "2025-03-10 12:00:00"),
            (4, "u2", 0.25, "2025-03-10 08:00:00"),
            # Stale (>24h old relative to ev12 at 2025-03-10 16:00:00)
            (5, "u_stale", 0.80, "2025-03-09 04:00:00"),
            # u_cold intentionally has zero feature rows
        ],
    )

    conn.executemany(
        "INSERT INTO org_hierarchy (org_id, parent_org_id, org_name, merchant_id) VALUES (?, ?, ?, ?)",
        [
            ("org-root", None, "Group Holdings", None),
            ("org-sea", "org-root", "SEA Division", None),
            ("org-emea", "org-root", "EMEA Division", None),
            ("org-m1", "org-sea", "Kuala Brew Ops", "m1"),
            ("org-m2", "org-sea", "Penang Tech Ops", "m2"),
            ("org-m3", "org-emea", "KL Logistics Ops", "m3"),
        ],
    )

    conn.execute(
        "INSERT INTO order_sink (order_id, version, status, amount_cents) VALUES (?, ?, ?, ?)",
        ("ord-sink-1", 2, "paid", 2000),
    )

    conn.commit()
    return conn
