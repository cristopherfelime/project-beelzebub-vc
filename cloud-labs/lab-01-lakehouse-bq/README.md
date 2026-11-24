# Lab 01 — Bounded BigQuery & US-Regional GCS Lakehouse (`$0` Idle)

This lab pairs an **Always Free US single-region GCS landing bucket** (`us-central1`, `5 GB` free tier) with a **partitioned and clustered BigQuery table** enforcing `require_partition_filter = true`, dry-run byte estimation, and keyless `dbt` OAuth authentication.

## Cost Guardrails (`$10/mo` GDP + Always Free)

- **GCS Location:** `us-central1` (`STANDARD`) — single-region US storage qualifies for the `5 GB/mo` Always Free tier, with a `7-day` auto-delete lifecycle rule on raw landing objects.
- **BigQuery Free Tier:** `10 GiB` active storage/month + `1 TiB` query bytes processed/month.
- **Hard Daily Quota Cap:** Configure `Query usage per day = 100 GiB` and `Query usage per user per day = 100 GiB` in IAM & Admin -> Quotas before running ad-hoc queries.
- **Partition Filter Enforcement:** `require_partition_filter = true` causes BigQuery to reject full-table scans that omit `WHERE event_ts ...` at query validation time (`0` bytes billed).

---

## Step-by-Step Walkthrough

1. **Initialize with your bootstrap remote state bucket:**
   ```bash
   export PROJECT_ID="beelzebub-sandbox-01"
   export STATE_BUCKET="${PROJECT_ID}-tf-state"

   cd cloud-labs/lab-01-lakehouse-bq
   terraform init \
     -backend-config="bucket=${STATE_BUCKET}" \
     -backend-config="prefix=cloud-labs/lab-01-lakehouse-bq"

   terraform apply \
     -var="project_id=${PROJECT_ID}"
   ```

2. **Generate a small Parquet file locally and upload to the GCS landing bucket:**
   ```bash
   export RAW_BUCKET="$(terraform output -raw landing_bucket_name)"
   # Keep sample datasets tiny (< 50 MB) to stay safely inside Always Free 5 GB.
   gcloud storage cp ./sample_orders.parquet "gs://${RAW_BUCKET}/raw/orders/dt=2026-11-24/sample_orders.parquet"
   ```

3. **Dry-run cost estimation BEFORE running SQL (`0` bytes billed):**
   ```bash
   bq query --location=us-central1 --use_legacy_sql=false --dry_run \
     "SELECT merchant_id, SUM(amount_cents) AS gross_cents
      FROM \`${PROJECT_ID}.beelzebub_lakehouse.fct_orders\`
      WHERE event_ts >= TIMESTAMP('2026-11-24 00:00:00 UTC')
        AND event_ts < TIMESTAMP('2026-11-25 00:00:00 UTC')
      GROUP BY merchant_id"
   ```

4. **Execute with a strict `--maximum_bytes_billed` circuit breaker (`100 MiB = 104857600`):**
   ```bash
   bq query --location=us-central1 --use_legacy_sql=false \
     --maximum_bytes_billed=104857600 \
     < sql/01_partitioned_tables.sql
   ```

5. **Configure keyless `dbt-bigquery` (`~/.dbt/profiles.yml`):**
   Use [`dbt_profile_example.yml`](./dbt_profile_example.yml) (`method: oauth`, `location: us-central1`, `maximum_bytes_billed: 104857600`) after running `gcloud auth application-default login`.

6. **Tear down and generate `CLOUD_AUDIT.json` at session end:**
   ```bash
   cd ../..
   ./cloud-labs/tools/teardown_lab.sh cloud-labs/lab-01-lakehouse-bq "${PROJECT_ID}" lab-01-lakehouse-bq
   ```
