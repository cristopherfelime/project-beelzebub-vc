# Cloud Labs Bootstrap (`$10/mo` Guardrails, Remote State, AR & Keyless GitHub WIF)

`bootstrap/` provisions the shared foundation for Labs 01-05 inside your dedicated sandbox GCP project:

1. **GCS Remote State Bucket (`us-central1`)**: Uniform bucket-level access, public access prevention enforced, object versioning enabled, `soft_delete_policy { retention_duration_seconds = 0 }` (zero hidden soft-delete retention billing), and a lifecycle rule keeping only the **5 newest object versions** (`num_newer_versions = 5`).
2. **Gross Billing Budget (`$10.00` USD)**: `credit_types_treatment = "EXCLUDE_ALL_CREDITS"` with alerts at `20%`, `50%`, `80%`, and `95%` (plus a `1.0` `FORECASTED_SPEND` rule) published to a Pub/Sub topic so warnings arrive *before* the `$10` GDP credit runs out.
3. **Artifact Registry Docker Repository (`us-central1`)**: Hardened cleanup policies (`cleanup_policy_dry_run = false`) keeping at most **2 most recent versions** per package (`keep_count = 2`) paired with an `action = "DELETE"` rule for `tag_state = "ANY"` older than **1 day** (`86400s`) so tagged and untagged layers alike stay under the `0.5 GB` Always Free limit.
4. **Keyless GitHub OIDC Workload Identity Federation**: Strictly restricts `attribute_condition` to your exact `assertion.repository` and `assertion.ref` (`refs/heads/main`) with zero static JSON keys.

---

## Step-by-Step Setup

1. **Create the initial state bucket once** (or import it after creation) so parameterized `-backend-config` works cleanly:
   ```bash
   export PROJECT_ID="beelzebub-sandbox-01"
   export STATE_BUCKET="${PROJECT_ID}-tf-state"
   gcloud storage buckets create "gs://${STATE_BUCKET}" \
     --project="${PROJECT_ID}" \
     --location="us-central1" \
     --uniform-bucket-level-access
   gcloud storage buckets update "gs://${STATE_BUCKET}" --versioning
   ```

2. **Look up your Billing Account ID:**
   ```bash
   gcloud billing accounts list
   ```

3. **Initialize Terraform with parameterized `-backend-config` (never hardcode bucket names in `.tf`):**
   ```bash
   cd cloud-labs/bootstrap
   terraform init \
     -backend-config="bucket=${STATE_BUCKET}" \
     -backend-config="prefix=cloud-labs/bootstrap"
   ```

4. **Import the bootstrap state bucket if you created it in step 1, then apply:**
   ```bash
   terraform import \
     -var="project_id=${PROJECT_ID}" \
     -var="billing_account_id=<BILLING_ACCOUNT_ID>" \
     -var="state_bucket_name=${STATE_BUCKET}" \
     -var="github_org=<YOUR_GITHUB_USER>" \
     -var="github_repo=<YOUR_REPO>" \
     google_storage_bucket.tf_state "${STATE_BUCKET}"

   terraform apply \
     -var="project_id=${PROJECT_ID}" \
     -var="billing_account_id=<BILLING_ACCOUNT_ID>" \
     -var="state_bucket_name=${STATE_BUCKET}" \
     -var="github_org=<YOUR_GITHUB_USER>" \
     -var="github_repo=<YOUR_REPO>"
   ```

5. **Verify your budget alerts and cleanup policies exist:**
   ```bash
   gcloud billing budgets list --billing-account="<BILLING_ACCOUNT_ID>"
   gcloud artifacts repositories describe beelzebub-labs --location=us-central1
   ```

Remember to also set the **BigQuery `100 GiB/day` custom quota cap** in Cloud Console before running Lab 01.
