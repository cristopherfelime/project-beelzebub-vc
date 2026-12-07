# INC-11 Progressive Triage Hints

Use these only if you get stuck while investigating `artifacts/` and patching `work/`.

<details>
<summary>Hint 1: Symptom Triage (What to inspect in artifacts/)</summary>

1. Inspect `artifacts/dsar_audit_report.csv` to see which stores still hold readable data after `oltp_rows=0` for erased subjects (`lakehouse_plaintext_leak=true`, `rag_chunks_remaining>0`, `kafka_tombstone=false`, `dek_shredded=false`).
2. Inspect `artifacts/residency_scan.txt` to compare the active production `gcp_region`, `storage_location`, `kms_keyring_location`, and `allowed_resource_locations` against the Indonesia PP 71/2019 & PP 33/2026 baseline (`asia-southeast2`).
3. Search `artifacts/app.log` for `WARN` and `ERROR` entries mentioning `dlp_hit`, `dsar_audit`, `zombie_pii`, and `residency_drift`.

</details>

<details>
<summary>Hint 2: Root Cause Isolation</summary>

1. **Incomplete Ingress Redaction:** `scrub_ingress_pii` in `work/privacy_pipeline.py` only strips email and `+62` phone patterns, letting payment PANs, 16-digit Indonesian NIKs (including female `+40` day offsets and 2022 Papua splits `93..96`), Indonesian NPWPs, and Malaysian MyKads flow verbatim into `rag_index`. Additionally, `ingest_support_ticket` bypasses scrubbing before appending chunks to `rag_index`.
2. **Naive OLTP-Only DSAR Delete:** `LakehouseCryptoVault` stores unencrypted plaintext JSON bytes in immutable snapshots, and `execute_dsar_erasure` only pops the subject from `oltp_profiles` without purging `rag_index`, revoking RAG ACLs, emitting Kafka null-payload tombstones, or destroying a per-subject Data Encryption Key (DEK).
3. **Production Residency Drift & No-Op Policy Gate:** `work/residency_config.json` is still pointed at `us-central1` / `US` (`in:us-locations`), and `validate_residency_policy` returns `compliant=True` unconditionally instead of validating Jakarta (`asia-southeast2`) pinning and `constraints/gcp.resourceLocations`.

</details>

<details>
<summary>Hint 3: Fix & Verification Checklist</summary>

1. **`scrub_ingress_pii` & `ingest_support_ticket`:**
   - Redact in strict order: ISO/IEC 7812 IIN + Luhn PAN (`[REDACTED_PAN]`) -> 16-digit Indonesian NIK with official 38 BPS province codes + calendar DDMMYY incl. female `+40` (`[REDACTED_ID_NIK]`) -> Indonesian NPWP (`[REDACTED_ID_NPWP]`) -> Malaysian MyKad hyphenated & hyphenless with `08`/`01`/`60` phone guards & valid JPN PB codes (`[REDACTED_MYKAD]`) -> Email (`[REDACTED_EMAIL]`) -> SEA/global Phone (`[REDACTED_PHONE]`).
   - Preserve sentence-ending periods (e.g., `"NIK is 3171011508920001."`), numeric-local-part emails (`"3171011508920001@fintech.co.id"` -> `"[REDACTED_EMAIL]"`), order IDs (`ORD-2026-00012345`), and ISO dates (`2027-01-16`).
   - Always scrub ticket text inside `ingest_support_ticket` before storing chunks in `rag_index`.
2. **`LakehouseCryptoVault` & `execute_dsar_erasure`:**
   - Generate an isolated 32-byte per-subject DEK (`secrets.token_bytes(32)`), encrypt payloads with per-record random nonces + HMAC-SHA256 CTR keystream + authenticated length-prefixed AAD tag (`f"{len(subject_id)}:{subject_id}|{len(record_id)}:{record_id}"`).
   - In `read_record(subject_id, record_id)`, check `owner != subject_id` -> `PermissionError` BEFORE checking shredded-key status (`SubjectKeyShreddedError`).
   - In `execute_dsar_erasure(subject_id)`: purge `rag_index` entries for `subject_id` and add to `revoked_rag_acls`, delete `oltp_profiles[subject_id]`, emit a `None`-value Kafka tombstone to `kafka_tombstones`, and call `vault.shred_subject(subject_id)` while preserving immutable snapshot ciphertext bytes. Return a non-PII audit receipt containing `subject_id_sha256`.
3. **`work/residency_config.json` & `validate_residency_policy`:**
   - Pin `gcp_region`, `storage_location`, and `kms_keyring_location` to `"asia-southeast2"`, set `org_policy_constraint` to `"constraints/gcp.resourceLocations"`, and restrict `allowed_resource_locations` strictly to `["in:asia-southeast2-locations"]`.
   - Implement `validate_residency_policy(config)` to check those invariants when `contains_real_pii` is `True` for `id-uu-pdp` and return `{"compliant": False, "violations": [...]}` on any `us-central1` / `US` / non-Jakarta drift.
4. Run:
   ```bash
   exercises/python/.venv/bin/python incidents/inc-11-privacy-pii-erasure-leak/verify.py --target work
   ```

</details>
