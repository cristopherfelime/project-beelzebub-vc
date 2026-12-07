# Beelzebub Tier-2 Live GCP Cloud Labs (`$10/mo` GDP Credit + Always Free Tier)

This directory contains optional, real-GCP hands-on labs engineered to run safely inside a **$10/month Google Developer Program (GDP) recurring credit** + **GCP Always Free Tier** envelope, with deterministic offline dry-runs and a strict **zero-billable-idle** teardown auditor (`tools/cloud_audit.py`).

Every lab is self-contained, parameterized for remote GCS Terraform state, and designed so that:
- All idle infrastructure costs **`$0.00/month`** after running `tools/teardown_lab.sh`.
- All compute defaults to **`us-central1`** (Cloud Run Tier-1 / Always Free eligible, US single-region GCS 5 GB Always Free, BigQuery 10 GiB storage + 1 TiB/mo query free tier).
- Zero static JSON service account keys exist anywhere (GitHub Actions uses OIDC Workload Identity Federation; local developer CLI uses Application Default Credentials).
- Zero `$18/mo+` load balancers, Cloud NAT gateways, or Serverless VPC Access Connectors are provisioned.

---

## 1. Dedicated Sandbox Project Checklist

Never run learning labs in a production, personal billing-shared, or multi-tenant project. Create one dedicated sandbox project first:

1. **Create an isolated project** (example ID `beelzebub-sandbox-<your-initials>-01`):
   ```bash
   export PROJECT_ID="beelzebub-sandbox-01"
   gcloud projects create "${PROJECT_ID}" --name="Beelzebub Sandbox"
   gcloud config set project "${PROJECT_ID}"
   ```
2. **Link your `$10/mo` GDP billing account** and confirm the billing account ID:
   ```bash
   gcloud billing accounts list
   gcloud billing projects link "${PROJECT_ID}" --billing-account="<BILLING_ACCOUNT_ID>"
   ```
3. **Authenticate Application Default Credentials locally (no JSON keyfiles):**
   ```bash
   gcloud auth login
   gcloud auth application-default login
   gcloud auth application-default set-quota-project "${PROJECT_ID}"
   ```
4. **Apply `cloud-labs/bootstrap/` first** to create the GCS Terraform state bucket (zero soft-delete + `keep-5` versions), Artifact Registry repo (`keep-2` recent versions + delete older versions `>1d` across `ANY` tag state), `$10.00` billing budget (`EXCLUDE_ALL_CREDITS`), and keyless GitHub OIDC WIF pool.
5. **Apply a hard BigQuery daily quota cap (`100 GiB/day`)** in Cloud Console -> *IAM & Admin -> Quotas & System Limits* -> BigQuery API -> `Query usage per day` (`100 GiB`) and `Query usage per user per day` (`100 GiB`). This prevents an unpruned `SELECT *` loop from burning past the 1 TiB/mo free tier.

---

## 2. Why `EXCLUDE_ALL_CREDITS` Is Critical on Billing Budgets

By default, Google Cloud Billing budgets use `INCLUDE_SPECIFIED_CREDITS` (net spend after credits). Under a **$10/month** recurring Developer Program credit:
- **With net-spend alerts (WRONG):** While your `$10` credit absorbs charges (`$0` -> `$9.99`), GCP reports net spend as **`$0.00`**, so `20%`, `50%`, `80%`, and `95%` alerts stay silent. The alert only fires *after* the entire `$10` credit is gone and your credit card is already incurring out-of-pocket charges.
- **With `credit_types_treatment = "EXCLUDE_ALL_CREDITS"` (MANDATORY HERE):** Alerts measure **gross list-price consumption** against the `$10.00` cap, so Pub/Sub + email alerts fire reliably at **`$2.00` (20%)**, **`$5.00` (50%)**, **`$8.00` (80%)**, and **`$9.50` (95%)** *before* real charges begin.

---

## 3. `us-central1` Always Free Rule vs. `asia-southeast1` Tier-2 Pricing

All labs default to `region = "us-central1"`:
- **Cloud Run v2 (Tier-1):** Eligible for the monthly Always Free quota (`2,000,000` requests, `360,000` vCPU-seconds, `180,000` GiB-seconds) when `min_instance_count = 0` and `cpu_idle = true`. Tier-2 regions (such as `asia-southeast1` Singapore) incur ~1.4x unit pricing and receive zero Always Free Cloud Run compute.
- **Cloud Storage (US single-region):** `us-central1`, `us-east1`, and `us-west1` qualify for the `5 GB-months` Standard storage Always Free tier (`5,000` Class A ops, `50,000` Class B ops). Dual-region, multi-region (`US`), or non-US buckets like `asia-southeast1` are billed from byte 1.
- **Artifact Registry:** `0.5 GB/month` free storage across repositories -> stay safely under `450 MiB` via `keep-2` + delete older versions (`tag_state = "ANY"`) after 1 day.
- **Cloud Run Ingress vs. `$18/mo` LB:** Use `INGRESS_TRAFFIC_ALL` paired with IAM `roles/run.invoker` (authenticated callers pass OIDC identity tokens directly to `*.run.app` at `$0` fixed cost) instead of `INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER`, which requires a forwarding rule / Cloud Load Balancer starting around `$18/mo+`.

### Synthetic Zero-PII Sandbox (`us-central1`) vs. Regulated Residency (`asia-southeast2` / `asia-southeast1` / `europe-west1`)

Per Beelzebub `ch-1-9` and `ch-7-7`, **`us-central1` is strictly reserved for 100% synthetic, zero-PII learning sandboxes**. Never ingest real customer PII, production MyKad/KTP/NRIC identifiers, payment PANs, or regulated financial logs into a US sandbox project:
- For regulated production or regional data-residency workloads (Indonesia PDP Law / OJK, Singapore PDPA, Malaysia PDPA, EU GDPR), pin compute and storage to compliant regions such as **`asia-southeast2`** (Jakarta), **`asia-southeast1`** (Singapore), or **`europe-west1`** (Belgium) and enforce the GCP Organization Policy **`constraints/gcp.resourceLocations`** so resources cannot be provisioned outside approved jurisdictions.
- `tools/cloud_audit.py` and `tools/teardown_lab.sh` include `asia-southeast2` alongside `us-central1`, `us-east1`, `us-west1`, and `asia-southeast1` in their default regional sweep (and accept `--locations` for additional regions such as `europe-west1`) so accidental regional deployments are caught during teardown.

---

## 4. HARD NO Credit-Nuke Table (Do NOT Provision Unbounded)

Leaving any of the resources below running will wipe out a `$10/mo` credit in **hours to a few days**:

| Resource / Pattern | Typical Minimum Cost | Why It Nukes `$10/mo` | `$0`-Idle Alternative in This Track |
| --- | --- | --- | --- |
| **Cloud Composer (Airflow)** | `$300 - $450/mo` | Always-on GKE control plane + Cloud SQL + Redis | Local `docker-compose`, Cloud Scheduler + Cloud Run Jobs |
| **24/7 Vertex AI GPU / L4 Endpoint** | `$450 - $700+/mo` | Dedicated `g2-standard-4` + NVIDIA L4 VM billed 24/7 | Pay-per-token `gemini-2.5-flash` (`lab-04`) or CPU ONNX Cloud Run (`lab-03`); optional Tier-2B [`colab-labs/`](../colab-labs/README.md) (Google Colab 200 CUs/mo via Google AI Pro at `$0` extra GCP billing) |
| **AlloyDB for PostgreSQL** | `$250+/mo` | Minimum primary + storage compute instance 24/7 | Local Postgres/DuckDB in `exercises/` or Ephemeral `<2h` test |
| **Vertex Vector Search / Feature Store Online Nodes** | `$100 - $350/mo` | Dedicated minimum serving replica nodes billed hourly | DuckDB / SQLite local vector & PIT feature drills (`exercises/sql-de`) |
| **Cloud SQL / Memorystore Redis Left Overnight** | `$10 - $65/mo` | Hourly instance uptime ticks even at 0 QPS | Tear down in same session (`tools/teardown_lab.sh`) |
| **24/7 Streaming Dataflow Pipeline** | `$60 - $200+/mo` | Worker GCE VMs + Persistent Disks stay pinned 24/7 | Bounded Pub/Sub push -> scale-to-zero Cloud Run (`lab-02`) |
| **Cloud NAT / Serverless VPC Access Connector** | `$15 - $45/mo` | Fixed hourly gateway / `e2-micro` x2 minimum instances | Direct Cloud Run + IAM invoker (`INGRESS_TRAFFIC_ALL`) |
| **HTTP(S) / Internal Cloud Load Balancer** | `$18+/mo` | Minimum forwarding rule + proxy hours before any traffic | Cloud Run `*.run.app` HTTPS + IAM `roles/run.invoker` (`$0`) |

---

## 5. Teardown Discipline & Lab Directory Map

Every live session MUST end with `tools/teardown_lab.sh` and an offline/cloud verification snapshot (`CLOUD_AUDIT.json`) that can be imported directly into the Beelzebub app (`validateCloudAuditJson`):

1. Run lab workflow inside one bounded session (`< 2 hours` for `lab-05`).
2. Execute teardown + audit:
   ```bash
   ./cloud-labs/tools/teardown_lab.sh cloud-labs/lab-02-pubsub-run "${PROJECT_ID}" lab-02-pubsub-run
   ```
3. Confirm exit code `0` and `"zeroBillableIdle": true` in `CLOUD_AUDIT.json`. Exit code `2` means billable idle resources remain; run the emitted `remediationCommands` immediately.

| Directory | Lab Focus | Idle Cost | Key Files |
| --- | --- | --- | --- |
| [`bootstrap/`](./bootstrap/README.md) | State bucket (`keep-5`), `$10` budget (`EXCLUDE_ALL_CREDITS`), AR (`keep-2`), GitHub WIF | `$0` (under free tier) | `main.tf`, `budgets.tf`, `wif.tf` |
| [`lab-01-lakehouse-bq/`](./lab-01-lakehouse-bq/README.md) | US-regional GCS + partitioned/clustered BQ (`require_partition_filter`), `--dry_run`, dbt OAuth | `$0` (under 5 GB / 10 GiB) | `main.tf`, `sql/01_partitioned_tables.sql`, `dbt_profile_example.yml` |
| [`lab-02-pubsub-run/`](./lab-02-pubsub-run/README.md) | Pub/Sub + DLQ + Pub/Sub SA IAM + scale-to-zero Cloud Run v2 | `$0` | `main.tf` |
| [`lab-03-ml-serving/`](./lab-03-ml-serving/README.md) | CPU ONNX FastAPI Cloud Run (`min=0`), Secret shell, `90/10` canary, OCI digest CI | `$0` | `main.tf`, `deploy-canary.yml` |
| [`lab-04-genai-eval/`](./lab-04-genai-eval/README.md) | Bounded 20-query `gemini-2.5-flash` + `gemini-embedding-001` embeddings eval with `$` ceiling guard | `$0` | `main.tf`, `run_bounded_eval.py` |
| [`lab-05-ephemeral-burst/`](./lab-05-ephemeral-burst/README.md) | `<2h` same-session GKE Autopilot (`port-forward`), Dataproc Serverless, cached CPU KFP v2 | `$0` after same-day destroy | `gke/main.tf`, `dataproc/submit_batch.sh`, `vertex-kfp/run_cpu_pipeline.py` |
| [`tools/`](./tools/cloud_audit.py) | 12-check zero-billable-idle auditor, teardown script, offline pytest suite | `$0` | `cloud_audit.py`, `teardown_lab.sh`, `test_cloud_audit.py` |
