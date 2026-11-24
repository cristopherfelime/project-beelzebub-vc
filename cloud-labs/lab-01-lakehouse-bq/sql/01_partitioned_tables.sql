-- Lab 01: Partitioned & Clustered BigQuery Lakehouse Guardrails
-- Run dry-run estimation first via bq CLI:
--   bq query --location=us-central1 --use_legacy_sql=false --dry_run < sql/01_partitioned_tables.sql
-- Execute with a strict 100 MiB scan ceiling:
--   bq query --location=us-central1 --use_legacy_sql=false --maximum_bytes_billed=104857600 ...

CREATE TABLE IF NOT EXISTS `beelzebub_lakehouse.fct_orders` (
  order_id STRING NOT NULL,
  merchant_id STRING NOT NULL,
  status STRING NOT NULL,
  amount_cents INT64 NOT NULL,
  event_ts TIMESTAMP NOT NULL
)
PARTITION BY DATE(event_ts)
CLUSTER BY merchant_id, status
OPTIONS (
  description = 'Partitioned daily by event_ts and clustered by merchant_id, status for partition pruning.',
  require_partition_filter = TRUE,
  partition_expiration_days = 7
);

-- [GOOD] Sargable half-open timestamp range prunes partitions and skips non-matching clusters.
-- Wrapping event_ts in DATE(event_ts) in the WHERE clause can inhibit partition pruning depending on expression shape;
-- prefer direct half-open TIMESTAMP comparisons.
SELECT
  merchant_id,
  status,
  COUNT(*) AS order_count,
  SUM(amount_cents) AS gross_amount_cents
FROM `beelzebub_lakehouse.fct_orders`
WHERE event_ts >= TIMESTAMP('2026-11-24 00:00:00 UTC')
  AND event_ts < TIMESTAMP('2026-11-25 00:00:00 UTC')
  AND merchant_id = 'm_0042'
GROUP BY merchant_id, status;

-- [BAD - REJECTED AT VALIDATION TIME BY require_partition_filter = TRUE]
-- SELECT COUNT(*) FROM `beelzebub_lakehouse.fct_orders`;
