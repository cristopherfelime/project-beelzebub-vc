# IaC Security & FinOps Repair Starter (`exercises/iac/starter/`)

This directory contains intentionally misconfigured Terraform and GitHub Actions CI templates (`main.tf`, `ci-deploy-template.yml`) representing real anti-patterns that fail security audits and drain a `$10/mo` Google Developer Program budget.

## Known Violations to Identify & Remediate

1. **Static Service Account Key (`static-sa-key`)**: `google_service_account_key` in `main.tf` and `credentials_json: ${{ secrets.GOOGLE_CREDENTIALS }}` in `ci-deploy-template.yml` create long-lived JSON secrets instead of keyless OIDC Workload Identity Federation (`id-token: write`).
2. **Over-Privileged IAM (`overprivileged-iam`)**: Grants `roles/owner` at the project level instead of least-privilege roles (`roles/run.developer`, `roles/artifactregistry.writer`, and `roles/iam.serviceAccountUser` scoped to the runtime SA).
3. **Non-Zero Minimum Instances & Paid Ingress (`nonzero-min-instances`)**: Sets `min_instance_count = 2` and `cpu_idle = false` (plus `--min-instances 2` in CI) alongside `INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER` (~`$18/mo+` LB cost) instead of `min_instance_count = 0`, `cpu_idle = true`, and `INGRESS_TRAFFIC_ALL` + IAM `roles/run.invoker`.
4. **Wildcard WIF Condition (`wildcard-wif`)**: Sets `attribute_condition = "assertion.actor != ''"` on the OIDC provider without restricting `assertion.repository` and `assertion.ref`, letting any GitHub repository exchange tokens.
5. **Invalid OCI Image Digest (`invalid-oci-digest`)**: Deploys `--image "${{ vars.ARTIFACT_REGISTRY_IMAGE }}@${{ github.sha }}"`, which passes a 40-char Git SHA rather than a valid `sha256:<64-hex>` OCI manifest digest from `steps.build_push.outputs.digest`.
6. **Missing OIDC Auth (`missing-oidc-auth`)**: Omits `permissions.id-token: write` and `workload_identity_provider:` in `ci-deploy-template.yml`.

Compare against the hardened reference implementation in `../main.tf`, `../variables.tf`, `../modules/cloud_run_wif/main.tf`, and `../ci-deploy-template.yml`, and verify with:

```bash
exercises/python/.venv/bin/pytest -q exercises/iac
```
