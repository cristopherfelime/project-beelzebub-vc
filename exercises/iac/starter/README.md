# IaC Security & FinOps Repair Starter (`exercises/iac/starter/`)

This directory contains a misconfigured Terraform stack (`main.tf`) and GitHub Actions workflow (`ci-deploy-template.yml`) that fail Beelzebub's security and `$10/mo` budget policies.

## Repair Objectives

1. Initialize your non-destructive sandbox:
   ```bash
   exercises/python/.venv/bin/python exercises/kata.py reset iac
   ```
2. Audit `exercises/iac/.practice/main.tf` and `exercises/iac/.practice/ci-deploy-template.yml` for:
   - Long-lived static credentials and over-privileged IAM bindings
   - Permissive OIDC Workload Identity Federation conditions
   - Idle compute charges and paid load-balancer ingress settings
   - Unpinned or invalid container image references in CI deployment
3. Verify your practice edits:
   ```bash
   exercises/python/.venv/bin/python exercises/kata.py test iac --target practice
   ```
4. Compare against the hardened reference stack in `../` only after completing your own repair pass.
