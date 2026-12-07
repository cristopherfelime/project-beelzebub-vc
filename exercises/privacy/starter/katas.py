from __future__ import annotations

from typing import Any, Literal, TypedDict

LARGE_SCALE_RECORD_THRESHOLD = 100_000

VALID_TRANSFER_JURISDICTIONS = frozenset(
    {"id-uu-pdp", "my-pdpa-2024", "eu-gdpr", "sg-pdpa", "us-ccpa-cpra"}
)
VALID_BREACH_JURISDICTIONS = frozenset(
    {"id-uu-pdp", "my-pdpa-2024", "eu-gdpr", "sg-pdpa", "us-hipaa"}
)
VALID_DSAR_STORES = frozenset(
    {"oltp-postgres", "iceberg-lakehouse", "kafka-stream", "rag-vector-db", "immutable-backups"}
)
VALID_SECTORS = frozenset({"private", "public", "fintech", "banking", "healthcare", "edtech"})
VALID_SENSITIVITIES = frozenset(
    {"general", "specific", "sensitive", "biometric", "financial", "children"}
)
DSAR_STORE_ORDER: tuple[str, ...] = (
    "rag-vector-db",
    "oltp-postgres",
    "kafka-stream",
    "iceberg-lakehouse",
    "immutable-backups",
)


class CrossBorderTransferResult(TypedDict):
    allowed: bool
    decision: Literal["allow", "allow-with-conditions", "block"]
    source_jurisdiction: str
    target_region: str
    is_domestic: bool
    legal_basis: str
    required_safeguards: list[str]
    violations: list[str]
    citations: list[str]


class JurisdictionBreachEntry(TypedDict):
    regulator: str
    regulator_deadline_hours: float
    subject_notification_rule: str
    hours_remaining: float
    status: Literal["overdue", "critical", "action-required", "exempt-encrypted"]
    notify_regulator: bool
    notify_subjects: bool
    notify_controller: bool
    direct_processor_liability: bool
    notes: str


class BreachTriageResult(TypedDict):
    overall_status: Literal["overdue", "critical", "action-required", "exempt-encrypted"]
    strictest_jurisdiction: str | None
    min_hours_remaining: float | None
    direct_processor_liability_jurisdictions: list[str]
    per_jurisdiction: dict[str, JurisdictionBreachEntry]


class DsarStoreStep(TypedDict):
    store: str
    priority: int
    action: str
    uses_crypto_shredding: bool
    emits_tombstone: bool
    revokes_acl: bool
    retention_split: bool
    verification_check: str


class DsarErasurePlan(TypedDict):
    subject_id: str
    has_tax_retention_hold: bool
    overall_strategy: Literal["full-erasure", "pseudonymized-retention-split"]
    requires_kms_crypto_shred: bool
    requires_kafka_tombstones: bool
    requires_rag_acl_revoke: bool
    audit_receipt_fields: list[str]
    steps: list[DsarStoreStep]
    store_actions: dict[str, DsarStoreStep]


class DpiaConsentResult(TypedDict):
    processing_purpose: str
    purpose_allowed: bool
    dpia_required: bool
    dpo_signoff_required: bool
    eu_ai_act_high_risk: bool
    risk_level: Literal["blocked", "high", "medium", "low"]
    dpia_triggers: list[str]
    applicable_frameworks: list[str]
    required_controls: list[str]
    violations: list[str]
    can_proceed: bool


class SubjectKeyShreddedError(RuntimeError):
    """Raised when reading or writing a record whose per-subject encryption key was shredded."""


# 1. Multi-country SEA + global ingress PII scrubber
def scrub_sea_pii(text: str) -> str:
    """Redact SEA and global PII with strict precedence without corrupting non-PII IDs.

    Strict redaction order:
    1. ISO/IEC 7812 IIN-validated + Luhn-validated payment PAN (space/hyphen separated or
       contiguous: Visa 4*, Mastercard 51-55 / 2221-2720, Amex 34/37, Discover 6011/644-649/65,
       JCB 3528-3589, UnionPay 62*) -> [REDACTED_PAN]
    2. 16-digit Indonesian NIK (official BPS province code in 11..19, 21, 31..36, 51..53,
       61..65, 71..76, 81..82, 91..96 incl. Papua splits 93..96; non-zero regency/district/
       serial; real calendar DDMMYY birth date with female +40 day offset) -> [REDACTED_ID_NIK]
    3. Indonesian NPWP (XX.XXX.XXX.X-XXX.XXX) -> [REDACTED_ID_NPWP]
    4. Malaysian MyKad (YYMMDD-PB-#### hyphenated or 12-digit hyphenless with real calendar
       date and valid JPN PB code; hyphenless form MUST skip 08*, 01*, and 60* prefixes so
       SEA phone numbers are never misclassified) -> [REDACTED_MYKAD]
    5. Email address (lookaheads in steps 1-4 MUST NOT match numeric prefixes directly
       preceding '@' so numeric-local-part emails become [REDACTED_EMAIL]) -> [REDACTED_EMAIL]
    6. Phone number (SEA/international/local, excluding ISO dates and order IDs) -> [REDACTED_PHONE]

    Sentence-ending punctuation (e.g. 'NIK is 3171011508920001.') must redact the token cleanly
    while preserving the trailing period.
    """
    raise NotImplementedError("TODO: implement scrub_sea_pii")


# 2. Per-subject envelope encryption vault with cryptographic erasure
class CryptoShredVault:
    """Per-subject envelope encryption vault proving immutable-ciphertext crypto-shredding.

    Uses Python stdlib only (`secrets`, `hashlib`, `hmac`, `json`).
    Each subject gets an isolated 32-byte Data Encryption Key (DEK).
    After `shred_subject(subject_id)`, the immutable ciphertext remains readable via
    `stored_ciphertext(record_id)` with zero raw PII leakage, while `read_record`
    raises `SubjectKeyShreddedError` for the record's owner.

    Security invariants:
    - `read_record` checks `owner != subject_id` -> `PermissionError` BEFORE checking
      whether `subject_id` has been shredded.
    - HMAC authentication uses length-prefixed AAD framing:
      `f"{len(subject_id)}:{subject_id}|{len(record_id)}:{record_id}"`.
    - `corrupt_ciphertext_for_test(record_id)` provides a public tamper hook for tests
      without coupling to private storage attributes.
    """

    def __init__(self) -> None:
        raise NotImplementedError("TODO: implement CryptoShredVault.__init__")

    def put_record(self, subject_id: str, record_id: str, payload: dict[str, Any]) -> None:
        """Encrypt and store a JSON-serializable dict payload under the subject's DEK.

        Raises ValueError on empty IDs or cross-subject record_id overwrite, TypeError
        if payload is not a dict, and SubjectKeyShreddedError if subject_id was shredded.
        """
        raise NotImplementedError("TODO: implement CryptoShredVault.put_record")

    def read_record(self, subject_id: str, record_id: str) -> dict[str, Any]:
        """Authenticate and decrypt a stored record.

        Raises KeyError if record_id is unknown, PermissionError if subject_id is not the
        owner, SubjectKeyShreddedError if the owner's DEK was shredded, and ValueError
        (message containing 'authentication') if ciphertext/tag tampering is detected.
        """
        raise NotImplementedError("TODO: implement CryptoShredVault.read_record")

    def shred_subject(self, subject_id: str) -> bool:
        """Destroy the subject's DEK permanently; return True if a live key was shredded."""
        raise NotImplementedError("TODO: implement CryptoShredVault.shred_subject")

    def stored_ciphertext(self, record_id: str) -> bytes:
        """Return the raw stored ciphertext blob (nonce || tag || ciphertext) for record_id."""
        raise NotImplementedError("TODO: implement CryptoShredVault.stored_ciphertext")

    def corrupt_ciphertext_for_test(self, record_id: str) -> None:
        """Flip a bit in stored ciphertext for record_id to verify tamper detection.

        Raises KeyError if record_id is unknown.
        """
        raise NotImplementedError("TODO: implement CryptoShredVault.corrupt_ciphertext_for_test")


# 3. Cross-border personal data transfer compliance evaluator
def evaluate_cross_border_transfer(
    source_jurisdiction: str,
    target_region: str,
    sector: str,
    data_sensitivity: str,
    has_adequacy_or_scc: bool,
    has_explicit_consent: bool,
    has_dpia_and_tia: bool,
) -> CrossBorderTransferResult:
    """Evaluate cross-border personal data transfer legality across SEA, EU, and US regimes.

    Valid enums (raise ValueError on unsupported values):
    - `source_jurisdiction`: `VALID_TRANSFER_JURISDICTIONS`
      (`id-uu-pdp`, `my-pdpa-2024`, `eu-gdpr`, `sg-pdpa`, `us-ccpa-cpra`)
    - `sector`: `VALID_SECTORS`
      (`private`, `public`, `fintech`, `banking`, `healthcare`, `edtech`)
    - `data_sensitivity`: `VALID_SENSITIVITIES`
      (`general`, `specific`, `sensitive`, `biometric`, `financial`, `children`)

    Domestic region mapping:
    - `id-uu-pdp`: `asia-southeast2`, `id-jakarta`
    - `my-pdpa-2024`: `asia-southeast3`, `my-kl`, `malaysia`
    - `eu-gdpr`: EEA GCP `europe-*` (`europe-west1`, `europe-west3`, `europe-west4`,
      `europe-north1`, `europe-central2`, `europe-southwest1`, etc. excluding non-EEA
      `europe-west2` UK / `europe-west6` CH), `eu-*`, and `eea`
    - `sg-pdpa`: `asia-southeast1`, `sg`
    - `us-ccpa-cpra`: `us-*` (`us-central1`, `us-east1`, `us-west1`, etc.)

    Regime rules & overlays:
    - `id-uu-pdp`: UU PDP Art. 56 + PP 33/2026 (eff. Jan 16, 2027), PP 71/2019 PSE public
      domestic mandate (`asia-southeast2`), OJK/BI fintech/banking safeguards (`allow-with-conditions`
      with `OJK/BI` safeguard when adequacy/SCC + DPIA/TIA present), private fallback explicit consent.
    - `my-pdpa-2024`: Biometric eKYC requires explicit consent; cross-border requires adequacy/SCC + TIA
      or valid explicit consent (with TIA for high sensitivity).
    - `eu-gdpr`: Chapter V + Schrems II (adequacy/SCCs + TIA for non-EEA).
    - `sg-pdpa`: Reg. 10 Transfer Limitation Obligation (comparable protection or explicit consent).
    - `us-ccpa-cpra`: Service-provider DPA for cross-border, opt-in consent for biometric/children,
      DPIA for high sensitivity.
    - `sector == "healthcare"`: Cross-cutting HIPAA PHI overlay (45 CFR 164 citation + BAA/encryption
      safeguard; requires Security Risk Analysis & 18 Safe Harbor de-identification if `not has_dpia_and_tia`,
      upgrading `allow` -> `allow-with-conditions`).

    Returns `CrossBorderTransferResult` dict with keys:
    `allowed`, `decision` (`allow` | `allow-with-conditions` | `block`),
    `source_jurisdiction`, `target_region`, `is_domestic`, `legal_basis`,
    `required_safeguards`, `violations`, `citations`.
    """
    raise NotImplementedError("TODO: implement evaluate_cross_border_transfer")


# 4. Multi-jurisdiction breach notification deadline triage
def triage_breach_deadlines(
    jurisdictions: list[str],
    hours_since_discovery: float,
    encrypted_with_safe_key: bool,
    is_processor: bool,
) -> BreachTriageResult:
    """Compute regulator and subject breach deadlines and severity flags across jurisdictions.

    Validation (raise ValueError):
    - `jurisdictions` must be non-empty and contain only `VALID_BREACH_JURISDICTIONS`.
    - `hours_since_discovery` must be a finite non-boolean number `>= 0` (reject `NaN`/`Inf`).

    Deadlines & Encryption Safe Harbor scoping:
    - `id-uu-pdp`: 72h (3x24h under UU PDP Art. 46 / PP 33/2026). Uncompromised encryption
      mitigates data-subject harm (`notify_subjects=False`) but does NOT grant a blanket
      HIPAA-style regulator opt-out; still tracks the 72h precautionary regulator filing!
    - `my-pdpa-2024`: 72h JPDP + direct statutory security liability on processors
      (when `is_processor=True`, `direct_processor_liability=True`, `notify_controller=True`,
      `notify_regulator=False` so controller files with JPDP within 72h).
    - `eu-gdpr`: 72h Lead Supervisory Authority (Art. 33); safe harbor exempt when encrypted.
    - `sg-pdpa`: 72h (3 calendar days) PDPC; safe harbor exempt when encrypted.
    - `us-hipaa`: 1440h (60 days) HHS OCR; statutory Safe Harbor exempt when encrypted.

    Status flags: `overdue` (`<= 0h`), `critical` (`<= 24h`), `action-required` (`> 24h`),
    or `exempt-encrypted`. When all jurisdictions are `exempt-encrypted`, return
    `overall_status="exempt-encrypted"`, `strictest_jurisdiction=None`, and
    `min_hours_remaining=None`.

    Returns `BreachTriageResult` dict with keys:
    `overall_status`, `strictest_jurisdiction`, `min_hours_remaining`,
    `direct_processor_liability_jurisdictions`, `per_jurisdiction`.
    """
    raise NotImplementedError("TODO: implement triage_breach_deadlines")


# 5. Multi-store DSAR erasure and tax-retention planner
def plan_dsar_erasure(
    subject_id: str,
    stores: list[str],
    has_tax_retention_hold: bool,
) -> DsarErasurePlan:
    """Generate a deterministic DSAR erasure orchestration plan across heterogeneous stores.

    Deterministic store execution order (`DSAR_STORE_ORDER`):
    1. `rag-vector-db` (`purge-vectors-and-revoke-acl`, `revokes_acl=True`)
    2. `oltp-postgres` (`pseudonymize-and-split-retention` if hold else `hard-delete-and-tombstone`)
    3. `kafka-stream` (`emit-pii-tombstones-preserve-ledger-topic` if hold else `emit-kafka-tombstones`)
    4. `iceberg-lakehouse` (`crypto-shred-pii-dek-retain-pseudonymized-ledger` if hold else
       `crypto-shred-dek-and-compact`, `uses_crypto_shredding=True`)
    5. `immutable-backups` (`crypto-shred-subject-dek`, `uses_crypto_shredding=True`, `emits_tombstone=True`)

    Returns `DsarErasurePlan` dict with keys:
    `subject_id`, `has_tax_retention_hold`, `overall_strategy`
    (`full-erasure` | `pseudonymized-retention-split`), `requires_kms_crypto_shred`,
    `requires_kafka_tombstones`, `requires_rag_acl_revoke`, `audit_receipt_fields`,
    `steps`, `store_actions`.
    """
    raise NotImplementedError("TODO: implement plan_dsar_erasure")


# 6. Purpose limitation and DPIA / EU AI Act high-risk validator
def validate_dpia_and_consent(
    processing_purpose: str,
    granted_purposes: set[str],
    uses_biometric_ekyc: bool,
    uses_automated_ai_scoring: bool,
    affects_minors: bool,
    record_count: int,
) -> DpiaConsentResult:
    """Enforce Purpose Limitation and evaluate mandatory DPIA & EU AI Act high-risk triggers.

    Triggers (`dpia_triggers`):
    - `biometric-ekyc` -> frameworks: `id-pp-33-2026`, `my-pdpa-2024`, `eu-gdpr-art-35`, `eu-ai-act-high-risk`
    - `automated-ai-scoring` -> frameworks: `id-pp-33-2026`, `eu-gdpr-art-35`, `eu-ai-act-high-risk`
    - `minors-vulnerable-subjects` -> frameworks: `id-pp-33-2026`, `my-pdpa-2024`, `eu-gdpr-art-35`
    - `large-scale-processing` (`record_count >= 100_000`) -> frameworks: `id-pp-33-2026`, `my-pdpa-2024`, `eu-gdpr-art-35`

    Risk levels:
    - `blocked` (if purpose not in `granted_purposes`; adds `purpose-limitation-violation` to `violations`)
    - `high` (if `eu_ai_act_high_risk` or `affects_minors`)
    - `medium` (if `dpia_required` only via large-scale processing)
    - `low` (otherwise)

    Returns `DpiaConsentResult` dict with keys:
    `processing_purpose`, `purpose_allowed`, `dpia_required`, `dpo_signoff_required`,
    `eu_ai_act_high_risk`, `risk_level`, `dpia_triggers`, `applicable_frameworks`,
    `required_controls`, `violations`, `can_proceed`.
    """
    raise NotImplementedError("TODO: implement validate_dpia_and_consent")
