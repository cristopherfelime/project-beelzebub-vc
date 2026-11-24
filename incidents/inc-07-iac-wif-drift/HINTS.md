# INC-07 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Inspect `artifacts/plan_drift.txt` for out-of-band Cloud Run scaling/ingress settings, IAM role bindings, static key resources, and the WIF provider condition.
2. Scan `artifacts/app.log` for warning and error entries related to billing projections, OIDC claims (`repository`, `ref`), IAM audit findings, and `gcloud run deploy` failures.
3. Inspect both `work/main.tf` and `work/ci-deploy.yml` side by side.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Cost Drift (`work/main.tf` & `work/ci-deploy.yml`):**
   - `min_instance_count` drifted to `3` (and CI passes `--min-instances 3`) instead of scaling to zero (`0`), and `ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"` adds an unnecessary `$18/mo` forwarding rule instead of `INGRESS_TRAFFIC_ALL`.
2. **WIF Fork Takeover (`work/main.tf`):**
   - `attribute_condition = "assertion.repository.matches('.*')"` and `principalSet://.../workloadIdentityPools/.../*` permit any GitHub repository/branch (including forks) to impersonate the deployer service account.
3. **Static Keys & Broad IAM (`work/main.tf` & `work/ci-deploy.yml`):**
   - `google_service_account_key` creates a long-lived static key and `roles/editor` violates least privilege; `ci-deploy.yml` uses `credentials_json` and lacks `permissions: id-token: write`.
4. **Invalid OCI Digest (`work/ci-deploy.yml`):**
   - `--image "${{ vars.ARTIFACT_REGISTRY_IMAGE }}@${{ github.sha }}"` passes a 40-char Git SHA instead of a `sha256:<64-hex>` OCI manifest digest.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`work/main.tf`:**
   - Remove `google_service_account_key` completely.
   - Replace `roles/editor` with least-privilege roles (`roles/run.developer`, `roles/artifactregistry.reader`) plus `roles/iam.serviceAccountUser` scoped to the runtime SA.
   - Restrict WIF `attribute_condition` to `"assertion.repository == '${local.github_repository}' && assertion.ref == '${var.github_branch}'"` and scope `principalSet://` to `/attribute.repository/${local.github_repository}`.
   - Set Cloud Run `min_instance_count = 0` and `ingress = "INGRESS_TRAFFIC_ALL"`.
2. **`work/ci-deploy.yml`:**
   - Set `permissions: contents: read` and `id-token: write`.
   - Authenticate with `google-github-actions/auth@v2` using `workload_identity_provider:` and `service_account:` (no `credentials_json` or static key secrets).
   - Resolve the `sha256:` OCI digest via `gcloud artifacts docker images describe ... --format='value(image_summary.digest)'` into `IMAGE_DIGEST` and deploy with `--image "${ARTIFACT_REGISTRY_IMAGE}@${IMAGE_DIGEST}" --min-instances 0 --quiet`.
3. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-07-iac-wif-drift/verify.py --target work
   ```

</details>
