# Data Privacy Laws & Privacy-by-Design Katas (`exercises/privacy/`)

Standalone **100% offline**, pure Python 3.12 stdlib kata pack covering Southeast Asia (Indonesia UU PDP + PP 33/2026 + PP 71/2019 + OJK/BI, Malaysia PDPA Amendment 2024, Singapore PDPA) and global (EU GDPR, EU AI Act, US CCPA/CPRA, US HIPAA) Privacy Engineering patterns.

## Included Katas & Public Contracts

All public `TypedDict` schemas (`CrossBorderTransferResult`, `JurisdictionBreachEntry`, `BreachTriageResult`, `DsarStoreStep`, `DsarErasurePlan`, `DpiaConsentResult`) and valid enum constants (`VALID_TRANSFER_JURISDICTIONS`, `VALID_BREACH_JURISDICTIONS`, `VALID_DSAR_STORES`, `VALID_SECTORS`, `VALID_SENSITIVITIES`, `DSAR_STORE_ORDER`) are declared directly in `starter/katas.py` so you can solve `.practice/katas.py` without peeking at `solutions/katas.py`.

1. **`scrub_sea_pii(text: str) -> str`** -- Multi-country SEA + global ingress PII redactor with strict precedence:
   - ISO/IEC 7812 IIN-validated + Luhn-validated payment PAN (`[REDACTED_PAN]`) before 16-digit Indonesian NIK (`[REDACTED_ID_NIK]` using official 38 BPS/Kemendagri province codes incl. Papua splits `93..96` + real calendar DDMMYY birth date with female `+40` day offset).
   - Indonesian NPWP (`[REDACTED_ID_NPWP]`), Malaysian MyKad (`[REDACTED_MYKAD]`, hyphenated or hyphenless with `08`/`01`/`60` phone-prefix & JPN PB state-code guards), email (`[REDACTED_EMAIL]`), and phone (`[REDACTED_PHONE]`).
   - Preserves trailing sentence punctuation (e.g., `"NIK is 3171011508920001."` -> `"NIK is [REDACTED_ID_NIK]."`) and keeps numeric-local-part emails intact for the email pass (`"3171011508920001@fintech.co.id"` -> `"[REDACTED_EMAIL]"`).
2. **`CryptoShredVault`** (+ `SubjectKeyShreddedError`) -- Pure-stdlib (`secrets`, `hashlib`, `hmac`, `json`) per-subject envelope encryption vault:
   - Public methods: `put_record(subject_id, record_id, payload)`, `read_record(subject_id, record_id)`, `shred_subject(subject_id)`, `stored_ciphertext(record_id)`, and `corrupt_ciphertext_for_test(record_id)`.
   - `read_record` enforces ownership (`owner != subject_id` -> `PermissionError`) BEFORE checking shredded-key status (`SubjectKeyShreddedError`).
   - Authenticates ciphertexts with length-prefixed AAD framing (`f"{len(subject_id)}:{subject_id}|{len(record_id)}:{record_id}"`).
3. **`evaluate_cross_border_transfer(...) -> CrossBorderTransferResult`** -- Cross-border personal data transfer gate across:
   - `id-uu-pdp` (UU PDP Art. 56, PP 33/2026 eff. Jan 16, 2027, PP 71/2019 PSE public domestic mandate in `asia-southeast2`, OJK/BI fintech/banking safeguards).
   - `my-pdpa-2024` (equivalent protection + TIA, biometric eKYC explicit consent).
   - `eu-gdpr` (EEA GCP `europe-*` incl. `europe-west1` & `eu-*` domestic, excluding non-EEA `europe-west2`/`europe-west6`; adequacy/SCCs + Schrems II TIA for third countries).
   - `sg-pdpa` and `us-ccpa-cpra`, plus cross-cutting `sector="healthcare"` HIPAA PHI overlay (`45 CFR 164` citation + BAA/encryption safeguards).
4. **`triage_breach_deadlines(...) -> BreachTriageResult`** -- Multi-jurisdiction breach notification triage across `id-uu-pdp` (72h / 3x24h), `my-pdpa-2024` (72h JPDP + direct statutory processor security liability where processor notifies controller rather than JPDP directly), `eu-gdpr` (72h), `sg-pdpa` (72h / 3 days), and `us-hipaa` (1440h / 60 days):
   - Enforces `math.isfinite(hours_since_discovery)` (`>= 0`).
   - Returns `min_hours_remaining = None` and `strictest_jurisdiction = None` when all jurisdictions are `exempt-encrypted`.
   - Scopes Indonesia UU PDP / PP 33/2026 accurately: uncompromised encryption mitigates data-subject harm (`notify_subjects=False`) but does NOT grant a blanket HIPAA-style regulator opt-out (precautionary 72h brief still tracked).
5. **`plan_dsar_erasure(...) -> DsarErasurePlan`** -- Deterministic multi-store DSAR erasure orchestrator strictly following `DSAR_STORE_ORDER` (`rag-vector-db` -> `oltp-postgres` -> `kafka-stream` -> `iceberg-lakehouse` -> `immutable-backups`), applying vector purge + ACL revocation, Kafka tombstones, KMS DEK crypto-shredding, and pseudonymized statutory tax-retention splits.
6. **`validate_dpia_and_consent(...) -> DpiaConsentResult`** -- Enforces Purpose Limitation and evaluates mandatory DPIA & EU AI Act Annex III high-risk triggers (`biometric-ekyc`, `automated-ai-scoring`, `minors-vulnerable-subjects`, `large-scale-processing` >= 100,000 records) across ID PP 33/2026, MY PDPA 2024, EU GDPR Art. 35, and EU AI Act.

## Offline Commands

Run reference solutions via pytest directly:

```bash
exercises/python/.venv/bin/pytest -q exercises/privacy
```

Or drill in an isolated `.practice/` sandbox via `exercises/kata.py`:

```bash
exercises/python/.venv/bin/python exercises/kata.py reset privacy
exercises/python/.venv/bin/python exercises/kata.py test privacy --target practice
exercises/python/.venv/bin/python exercises/kata.py test privacy --target solutions
```

Or via `exercises/Makefile`:

```bash
make -C exercises test-privacy
make -C exercises test-privacy TARGET=practice
```
