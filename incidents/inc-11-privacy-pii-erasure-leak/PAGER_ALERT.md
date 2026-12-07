# PagerDuty Alert: INC-11 (`Sev-1`)

```text
Incident ID   : PD-48911 / INC-11
Severity      : Sev-1 (Regulatory Data Privacy & Erasure SLO Breach)
Triggered At  : 2026-12-06T02:14:00Z
Service       : sea-fintech-rag-pipeline
Monitor       : DPO Privacy Guardrail & Continuous Residency Scanner
Regulatory    : ID UU PDP No. 27/2022 Art. 46 / PP 33/2026 (72h clock) & MY PDPA 2024
```

## SLO Breach & Customer Impact

- **RAG Vector Store PII Exposure:** Automated DLP sampling on the support assistant index detected raw 16-digit Indonesian NIKs, Indonesian NPWPs, Malaysian MyKad numbers, and payment card PANs persisted inside indexed support ticket chunks after release `v3.1.4`.
- **DSAR Erasure Audit Failure (Zombie PII):** A quarterly Right-to-Erasure verification audit ran 14 days after completing DSAR deletion requests (`dsar-99104` .. `dsar-99118`). Although the primary OLTP table returned 0 rows for those subjects, immutable lakehouse snapshots still decoded raw personal records in plaintext and support RAG queries still retrieved deleted users' historical tickets.
- **Data Residency Violation:** A production deployment promoted a development cloud region manifest, routing Indonesian Public-Fintech PSE production storage and KMS resources outside Jakarta (`asia-southeast2`) into `us-central1`.

## Observed Symptoms

1. Support tickets containing national IDs (`3171011508920001`, `900101-14-5678`) and card numbers appear verbatim in indexed RAG chunks and search responses.
2. Calling `execute_dsar_erasure(subject_id)` removes the subject from `oltp_profiles`, yet raw PII bytes remain readable in `lakehouse_snapshots` and the subject's RAG chunks remain searchable.
3. `residency_config.json` and `validate_residency_policy()` allow production PII workloads to deploy into `us-central1` / `US` without raising residency violations.

## Environment & Architecture

- **Service:** `sea-fintech-rag-pipeline`, an offline Python 3.12 stdlib ingestion, lakehouse storage, RAG indexing, DSAR erasure, and residency validation service.
- **Workspace Files (`work/`):**
  - `work/privacy_pipeline.py` — `scrub_ingress_pii`, `LakehouseCryptoVault`, `SubjectKeyShreddedError`, `SeaFintechPrivacyPipeline`, and `validate_residency_policy`.
  - `work/residency_config.json` — Production GCP region, storage bucket, KMS keyring, and Org Policy `resourceLocations` manifest.
- **Available Telemetry (`artifacts/`):**
  - `artifacts/app.log` — Structured ingestion, RAG indexing, DSAR worker, and deployment audit logs.
  - `artifacts/dsar_audit_report.csv` — Per-subject post-erasure audit across OLTP, Iceberg snapshots, Kafka topics, and RAG vector index.
  - `artifacts/residency_scan.txt` — Cloud compliance scanner output for the active production deployment.

## Getting Started & Verification

```bash
# 1. Initialize your isolated work/ copy (run once)
exercises/python/.venv/bin/python incidents/arena.py init inc-11-privacy-pii-erasure-leak

# 2. Inspect artifacts/ and patch incidents/inc-11-privacy-pii-erasure-leak/work/

# 3. Verify your fix against production invariants
exercises/python/.venv/bin/python incidents/arena.py verify inc-11-privacy-pii-erasure-leak --target work
```
