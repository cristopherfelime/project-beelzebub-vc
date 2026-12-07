# Data Privacy Laws & Privacy-by-Design Katas (`exercises/privacy/`)

Standalone **100% offline**, pure Python 3.12 stdlib kata pack covering Southeast Asia (Indonesia UU PDP + PP 33/2026 + PP 71/2019 + OJK/BI, Malaysia PDPA Amendment 2024, Singapore PDPA) and global (EU GDPR, EU AI Act, US CCPA/CPRA, US HIPAA) Privacy Engineering patterns.

## Included Katas

1. **`scrub_sea_pii`** -- Multi-country SEA + global ingress PII redactor with strict precedence: Luhn-validated payment PAN (`[REDACTED_PAN]`) before 16-digit Indonesian NIK (`[REDACTED_ID_NIK]` with valid BPS/Kemendagri region + DDMMYY birth date including female `+40` day offset), Indonesian NPWP (`[REDACTED_ID_NPWP]`), Malaysian MyKad (`[REDACTED_MYKAD]`, hyphenated or hyphenless), email (`[REDACTED_EMAIL]`), and phone (`[REDACTED_PHONE]`), without corrupting order IDs, ISO dates, or non-Luhn reference codes.
2. **`CryptoShredVault`** (+ `SubjectKeyShreddedError`) -- Pure-stdlib (`secrets`, `hashlib`, `hmac`, `json`) per-subject envelope encryption proving that after `shred_subject(subject_id)`, immutable ciphertext stays intact on lakehouse/backup storage with zero raw PII leakage while `read_record` raises `SubjectKeyShreddedError`.
3. **`evaluate_cross_border_transfer`** -- Cross-border personal data transfer gate across `id-uu-pdp` (UU PDP Art. 56, PP 33/2026 eff. Jan 16, 2027, PP 71/2019 PSE public domestic mandate in `asia-southeast2`, OJK/BI fintech safeguards), `my-pdpa-2024` (equivalent protection + TIA, biometric eKYC explicit consent), `eu-gdpr` (adequacy/SCCs + Schrems II TIA), `sg-pdpa`, and `us-ccpa-cpra`.
4. **`triage_breach_deadlines`** -- Multi-jurisdiction breach notification triage across `id-uu-pdp` (72h / 3x24h), `my-pdpa-2024` (72h JPDP + direct processor liability), `eu-gdpr` (72h), `sg-pdpa` (72h / 3 days), and `us-hipaa` (1440h / 60 days), flagging `overdue`, `critical` (`<= 24h` left), `action-required`, or `exempt-encrypted`.
5. **`plan_dsar_erasure`** -- Deterministic multi-store DSAR erasure orchestrator across `rag-vector-db` (vector purge + ACL revocation), `oltp-postgres`, `kafka-stream` (tombstones), `iceberg-lakehouse` (KMS DEK crypto-shredding + compaction), and `immutable-backups` (KMS DEK crypto-shredding + post-restore suppression), supporting pseudonymized statutory tax-retention splits.
6. **`validate_dpia_and_consent`** -- Enforces Purpose Limitation and evaluates mandatory DPIA & EU AI Act Annex III high-risk triggers (`biometric-ekyc`, `automated-ai-scoring`, `minors-vulnerable-subjects`, `large-scale-processing` >= 100,000 records) across ID PP 33/2026, MY PDPA 2024, EU GDPR Art. 35, and EU AI Act.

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
