# PagerDuty Alert: INC-07 (`Sev-1` / `Sev-2`)

```text
Incident ID   : PD-41102 / INC-07
Severity      : Sev-1 (Security Policy Violation & Failed Deploys) / Sev-2 (Budget Burn)
Triggered At  : 2026-11-24T00:12:00Z
Service       : beelzebub-ingest-api (Cloud Run & GitHub Actions Deploy Pipeline)
Monitor       : GCP FinOps Budget Alert, IAM Security Scanner & Deploy CI Gate
```

## SLO Breach & Customer Impact

- **Budget Anomaly:** Cloud Run staging/prod monthly run-rate jumped from `$2.10/mo` to `$112.40/mo` after an unreviewed console/config drift change kept idle containers and extra network forwarding active continuously.
- **Security Audit Alert:** IAM Federation telemetry recorded a token exchange originating from an unapproved external GitHub fork repository (`external-fork/beelzebub-ingest-api`), alongside an alert for long-lived service account key usage and overly broad project permissions.
- **Deploy Pipeline Outage:** Continuous deployment jobs on `main` fail during `gcloud run deploy` with invalid container image reference errors.

## Observed Symptoms

1. Container instances never scale down to zero during zero-traffic periods, and internal load-balancer ingress charges persist even for a single-service deployment.
2. GitHub Actions deployment workflow authenticates with a static secret blob rather than short-lived federated OIDC tokens, and the federation pool accepts tokens from unintended repositories or branches.
3. Container rollout fails when passing a raw Git commit SHA directly as an `@digest` reference.

## Environment & Architecture

- **Service:** `beelzebub-ingest-api` infrastructure definition (`main.tf`) and GitHub Actions deployment workflow (`ci-deploy.yml`).
- **Workspace Files (`work/`):**
  - `work/main.tf` — Terraform infrastructure definition (GCS state, service accounts, WIF pool/provider, Cloud Run v2 service).
  - `work/ci-deploy.yml` — GitHub Actions CI/CD deployment pipeline.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Structured FinOps billing, Cloud Audit OIDC/IAM, and CI/CD runner logs.
  - `artifacts/plan_drift.txt` — Captured `terraform plan` drift report and IAM/CI policy scan summary.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-07-iac-wif-drift

# 2. Inspect artifacts/ and patch incidents/inc-07-iac-wif-drift/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-07-iac-wif-drift --target work
```
