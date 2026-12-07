from __future__ import annotations

import hashlib
import hmac
import json
import math
import re
import secrets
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

_HIGH_SENSITIVITIES = frozenset({"specific", "sensitive", "biometric", "financial", "children"})

# Official 38 Indonesian BPS/Kemendagri 2-digit province codes (incl. 2022 Papua splits 93..96)
_VALID_ID_PROVINCES = frozenset(
    {
        11, 12, 13, 14, 15, 16, 17, 18, 19,
        21,
        31, 32, 33, 34, 35, 36,
        51, 52, 53,
        61, 62, 63, 64, 65,
        71, 72, 73, 74, 75, 76,
        81, 82,
        91, 92, 93, 94, 95, 96,
    }
)

# Official Malaysian JPN MyKad Place-of-Birth (PB) state and foreign-birth codes
_VALID_MYKAD_PB_CODES = frozenset(
    set(range(1, 17))
    | set(range(21, 69))
    | {71, 72, 74, 75, 76, 77, 78, 79}
    | set(range(82, 94))
    | {98, 99}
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


# ---------------------------------------------------------------------------
# 1. Multi-country SEA + global ingress PII scrubber
# ---------------------------------------------------------------------------
# ISO/IEC 7812 payment card IIN prefixes (Visa, Mastercard, Amex, Discover, JCB, UnionPay)
_PAYMENT_CARD_IIN_RE = re.compile(
    r"^(?:4\d{12}(?:\d{3})?(?:\d{3})?"
    r"|5[1-5]\d{14}"
    r"|2(?:22[1-9]|2[3-9]\d|[3-6]\d{2}|7[01]\d|720)\d{12}"
    r"|3[47]\d{13}"
    r"|6(?:011|5\d{2}|4[4-9]\d)\d{12}"
    r"|35(?:2[89]|[3-8]\d)\d{12}"
    r"|62\d{14,17})$"
)

# Negative lookaheads preserve sentence-ending periods (e.g. "NIK is 3171011508920001.")
# while preventing matches inside decimals (\.\d) or email local parts (@ / .local@).
_TAIL_GUARD = r"(?![\w@-])(?!\.\d)(?!\.[A-Za-z0-9._%+-]+@)"

_PAN_CANDIDATE_RE = re.compile(rf"(?<![\w+@-])(?<!\d\.)\d(?:[ -]?\d){{12,18}}{_TAIL_GUARD}")
_NIK_CANDIDATE_RE = re.compile(rf"(?<![\w+@-])(?<!\d\.)\d{{16}}{_TAIL_GUARD}")
_NPWP_RE = re.compile(
    rf"(?<![\w@-])(?<!\d\.)\d{{2}}\.\d{{3}}\.\d{{3}}\.\d-\d{{3}}\.\d{{3}}{_TAIL_GUARD}"
)
_MYKAD_RE = re.compile(
    rf"(?<![\w+@-])(?<!\d\.)(?:(\d{{6}})-(\d{{2}})-(\d{{4}})|(\d{{6}})(\d{{2}})(\d{{4}})){_TAIL_GUARD}"
)
_EMAIL_RE = re.compile(
    r"(?<![\w.+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?![\w-])(?!\.\d)"
)
_PHONE_RE = re.compile(
    r"(?<![\w@-])(?<!\d\.)(?:"
    r"\+\d{1,3}(?:[ -]*\(?\d{1,4}\)?){2,5}"
    r"|"
    r"\(\d{2,4}\)[ -]?\d{3,4}[ -]?\d{3,4}"
    r"|"
    r"0\d{1,3}(?:[ -]\d{3,4}){2,3}"
    r"|"
    r"0[1-9]\d{8,11}"
    r"|"
    r"\d{3}[ -]\d{3}[ -]\d{4}"
    rf"){_TAIL_GUARD}"
)
_ISO_DATE_RE = re.compile(r"^\d{4}[-/]\d{2}[-/]\d{2}$")


def _luhn_valid(digits: str) -> bool:
    if not digits.isdigit() or not (13 <= len(digits) <= 19):
        return False
    total = 0
    for idx, ch in enumerate(digits[::-1]):
        n = int(ch)
        if idx % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def _is_valid_calendar_day(year_2d: int, month: int, day: int) -> bool:
    if not (1 <= month <= 12):
        return False
    if month in (4, 6, 9, 11):
        max_days = 30
    elif month == 2:
        max_days = 29 if year_2d % 4 == 0 else 28
    else:
        max_days = 31
    return 1 <= day <= max_days


def _is_valid_indonesian_nik(digits: str) -> bool:
    if len(digits) != 16 or not digits.isdigit():
        return False
    province = int(digits[0:2])
    regency = int(digits[2:4])
    district = int(digits[4:6])
    if province not in _VALID_ID_PROVINCES or regency == 0 or district == 0:
        return False

    raw_day = int(digits[6:8])
    month = int(digits[8:10])
    year_2d = int(digits[10:12])
    serial = int(digits[12:16])
    if serial == 0:
        return False

    if 41 <= raw_day <= 71:
        day = raw_day - 40
    elif 1 <= raw_day <= 31:
        day = raw_day
    else:
        return False
    return _is_valid_calendar_day(year_2d, month, day)


def _is_valid_mykad(yymmdd: str, pb: str, serial: str, *, hyphenated: bool) -> bool:
    if len(yymmdd) != 6 or len(pb) != 2 or len(serial) != 4:
        return False
    if not hyphenated and yymmdd.startswith(("08", "01", "60")):
        return False
    year_2d = int(yymmdd[0:2])
    month = int(yymmdd[2:4])
    day = int(yymmdd[4:6])
    pb_num = int(pb)
    if pb_num not in _VALID_MYKAD_PB_CODES:
        return False
    return _is_valid_calendar_day(year_2d, month, day)


def scrub_sea_pii(text: str) -> str:
    """Redact SEA and global PII with strict precedence without corrupting non-PII IDs."""
    # 1. Payment PAN (ISO/IEC 7812 IIN + Luhn) strictly BEFORE 16-digit Indonesian NIK
    def _replace_pan(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"\D", "", raw)
        if _PAYMENT_CARD_IIN_RE.match(digits) and _luhn_valid(digits):
            return "[REDACTED_PAN]"
        return raw

    redacted = _PAN_CANDIDATE_RE.sub(_replace_pan, text)

    # 2. 16-digit Indonesian NIK (official BPS province + real calendar DDMMYY incl. female +40)
    def _replace_nik(match: re.Match[str]) -> str:
        raw = match.group(0)
        if _is_valid_indonesian_nik(raw):
            return "[REDACTED_ID_NIK]"
        return raw

    redacted = _NIK_CANDIDATE_RE.sub(_replace_nik, redacted)

    # 3. Indonesian NPWP (XX.XXX.XXX.X-XXX.XXX)
    redacted = _NPWP_RE.sub("[REDACTED_ID_NPWP]", redacted)

    # 4. Malaysian MyKad (YYMMDD-PB-#### hyphenated or hyphenless with SEA phone/PB guards)
    def _replace_mykad(match: re.Match[str]) -> str:
        hyphenated = match.group(1) is not None
        yymmdd = match.group(1) or match.group(4)
        pb = match.group(2) or match.group(5)
        serial = match.group(3) or match.group(6)
        if yymmdd and pb and serial and _is_valid_mykad(yymmdd, pb, serial, hyphenated=hyphenated):
            return "[REDACTED_MYKAD]"
        return match.group(0)

    redacted = _MYKAD_RE.sub(_replace_mykad, redacted)

    # 5. Email addresses (before phone so numeric email local parts stay intact)
    redacted = _EMAIL_RE.sub("[REDACTED_EMAIL]", redacted)

    # 6. SEA & international phone numbers
    def _replace_phone(match: re.Match[str]) -> str:
        raw = match.group(0)
        if _ISO_DATE_RE.match(raw):
            return raw
        digits = re.sub(r"\D", "", raw)
        if 9 <= len(digits) <= 15:
            return "[REDACTED_PHONE]"
        return raw

    return _PHONE_RE.sub(_replace_phone, redacted)


# ---------------------------------------------------------------------------
# 2. Per-subject envelope encryption vault with cryptographic erasure
# ---------------------------------------------------------------------------
def _derive_keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    chunks: list[bytes] = []
    counter = 0
    remaining = length
    while remaining > 0:
        block = hmac.new(
            enc_key,
            nonce + counter.to_bytes(4, "big"),
            hashlib.sha256,
        ).digest()
        chunks.append(block[:remaining])
        remaining -= len(block)
        counter += 1
    return b"".join(chunks)


def _xor_bytes(left: bytes, right: bytes) -> bytes:
    return bytes(a ^ b for a, b in zip(left, right, strict=True))


def _build_aad(subject_id: str, record_id: str) -> bytes:
    return f"{len(subject_id)}:{subject_id}|{len(record_id)}:{record_id}".encode("utf-8")


class CryptoShredVault:
    """Per-subject envelope encryption vault proving immutable-ciphertext crypto-shredding."""

    _NONCE_LEN = 16
    _TAG_LEN = 32

    def __init__(self) -> None:
        self._subject_keys: dict[str, bytes] = {}
        self._shredded_subjects: set[str] = set()
        self._records: dict[str, bytes] = {}
        self._record_owners: dict[str, str] = {}

    def put_record(self, subject_id: str, record_id: str, payload: dict[str, Any]) -> None:
        if not isinstance(subject_id, str) or not subject_id.strip():
            raise ValueError("subject_id must be a non-empty string")
        if not isinstance(record_id, str) or not record_id.strip():
            raise ValueError("record_id must be a non-empty string")
        if not isinstance(payload, dict):
            raise TypeError("payload must be a dict")
        if subject_id in self._shredded_subjects:
            raise SubjectKeyShreddedError(
                f"Cannot write record '{record_id}': subject '{subject_id}' key has been shredded"
            )
        existing_owner = self._record_owners.get(record_id)
        if existing_owner is not None and existing_owner != subject_id:
            raise ValueError(
                f"record_id '{record_id}' already belongs to another subject"
            )

        dek = self._subject_keys.get(subject_id)
        if dek is None:
            dek = secrets.token_bytes(32)
            self._subject_keys[subject_id] = dek

        plaintext = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        nonce = secrets.token_bytes(self._NONCE_LEN)
        enc_key = hmac.new(dek, b"enc:" + nonce, hashlib.sha256).digest()
        mac_key = hmac.new(dek, b"mac:" + nonce, hashlib.sha256).digest()

        keystream = _derive_keystream(enc_key, nonce, len(plaintext))
        ciphertext = _xor_bytes(plaintext, keystream)
        aad = _build_aad(subject_id, record_id)
        tag = hmac.new(mac_key, aad + b"|" + nonce + ciphertext, hashlib.sha256).digest()

        self._records[record_id] = nonce + tag + ciphertext
        self._record_owners[record_id] = subject_id

    def read_record(self, subject_id: str, record_id: str) -> dict[str, Any]:
        if record_id not in self._records:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        owner = self._record_owners[record_id]
        # Enforce ownership ACL BEFORE checking shredded-key status so a shredded caller
        # trying to access another subject's live record always receives PermissionError.
        if owner != subject_id:
            raise PermissionError(
                f"Subject '{subject_id}' is not authorized to read record '{record_id}'"
            )
        if subject_id in self._shredded_subjects or subject_id not in self._subject_keys:
            raise SubjectKeyShreddedError(
                f"Subject '{subject_id}' DEK was cryptographically shredded; record '{record_id}' is unrecoverable"
            )

        dek = self._subject_keys[subject_id]
        blob = self._records[record_id]
        if len(blob) < self._NONCE_LEN + self._TAG_LEN:
            raise ValueError("Corrupted ciphertext blob")

        nonce = blob[: self._NONCE_LEN]
        stored_tag = blob[self._NONCE_LEN : self._NONCE_LEN + self._TAG_LEN]
        ciphertext = blob[self._NONCE_LEN + self._TAG_LEN :]

        enc_key = hmac.new(dek, b"enc:" + nonce, hashlib.sha256).digest()
        mac_key = hmac.new(dek, b"mac:" + nonce, hashlib.sha256).digest()
        aad = _build_aad(subject_id, record_id)
        expected_tag = hmac.new(mac_key, aad + b"|" + nonce + ciphertext, hashlib.sha256).digest()
        if not hmac.compare_digest(stored_tag, expected_tag):
            raise ValueError(f"Ciphertext authentication failed for record '{record_id}'")

        keystream = _derive_keystream(enc_key, nonce, len(ciphertext))
        plaintext = _xor_bytes(ciphertext, keystream)
        loaded = json.loads(plaintext.decode("utf-8"))
        if not isinstance(loaded, dict):
            raise ValueError("Decrypted payload is not a JSON object")
        return loaded

    def shred_subject(self, subject_id: str) -> bool:
        if subject_id in self._subject_keys:
            del self._subject_keys[subject_id]
            self._shredded_subjects.add(subject_id)
            return True
        return False

    def stored_ciphertext(self, record_id: str) -> bytes:
        if record_id not in self._records:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        return self._records[record_id]

    def corrupt_ciphertext_for_test(self, record_id: str) -> None:
        """Flip a byte in the stored ciphertext for record_id to verify tamper detection."""
        if record_id not in self._records:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        raw = bytearray(self._records[record_id])
        raw[-1] ^= 0xFF
        self._records[record_id] = bytes(raw)


# ---------------------------------------------------------------------------
# 3. Cross-border personal data transfer compliance evaluator
# ---------------------------------------------------------------------------
_DOMESTIC_REGIONS: dict[str, frozenset[str]] = {
    "id-uu-pdp": frozenset({"asia-southeast2", "id-jakarta"}),
    "my-pdpa-2024": frozenset({"asia-southeast3", "my-kl", "malaysia"}),
    "eu-gdpr": frozenset(
        {
            "europe-west1",
            "europe-west3",
            "europe-west4",
            "europe-west8",
            "europe-west9",
            "europe-west10",
            "europe-west12",
            "europe-north1",
            "europe-central2",
            "europe-southwest1",
            "eu-west1",
            "eu-west3",
            "eu-west4",
            "eu-central1",
            "eu-north1",
            "eea",
        }
    ),
    "sg-pdpa": frozenset({"asia-southeast1", "sg"}),
    "us-ccpa-cpra": frozenset({"us-central1", "us-east1", "us-east4", "us-west1", "us-west2"}),
}
_NON_EEA_EUROPE_REGIONS = frozenset({"europe-west2", "europe-west6"})


def _is_domestic_region(jurisdiction: str, target_region: str) -> bool:
    reg = target_region.strip().lower()
    if reg in _DOMESTIC_REGIONS[jurisdiction]:
        return True
    if jurisdiction == "eu-gdpr":
        if reg in _NON_EEA_EUROPE_REGIONS:
            return False
        if reg.startswith("europe-") or reg.startswith("eu-"):
            return True
    if jurisdiction == "us-ccpa-cpra" and reg.startswith("us-"):
        return True
    return False


def evaluate_cross_border_transfer(
    source_jurisdiction: str,
    target_region: str,
    sector: str,
    data_sensitivity: str,
    has_adequacy_or_scc: bool,
    has_explicit_consent: bool,
    has_dpia_and_tia: bool,
) -> CrossBorderTransferResult:
    """Evaluate cross-border personal data transfer legality across SEA, EU, and US regimes."""
    jurisdiction = source_jurisdiction.strip().lower()
    region = target_region.strip().lower()
    sec = sector.strip().lower()
    sens = data_sensitivity.strip().lower()

    if jurisdiction not in VALID_TRANSFER_JURISDICTIONS:
        raise ValueError(
            f"Unsupported source_jurisdiction {source_jurisdiction!r}; expected one of {sorted(VALID_TRANSFER_JURISDICTIONS)}"
        )
    if not region:
        raise ValueError("target_region must be non-empty")
    if sec not in VALID_SECTORS:
        raise ValueError(f"Unsupported sector {sector!r}; expected one of {sorted(VALID_SECTORS)}")
    if sens not in VALID_SENSITIVITIES:
        raise ValueError(
            f"Unsupported data_sensitivity {data_sensitivity!r}; expected one of {sorted(VALID_SENSITIVITIES)}"
        )

    is_domestic = _is_domestic_region(jurisdiction, region)
    required_safeguards: list[str] = []
    violations: list[str] = []
    citations: list[str] = []
    legal_basis = "blocked"
    allowed = False
    decision: Literal["allow", "allow-with-conditions", "block"] = "block"

    if jurisdiction == "id-uu-pdp":
        citations.append("ID UU PDP No. 27/2022 Art. 56")
        citations.append("ID PP 33/2026 (eff. Jan 16, 2027)")

        if sec == "public":
            citations.append("ID PP 71/2019 PSE Lingkup Publik")
            if not is_domestic:
                violations.append(
                    "PSE Lingkup Publik must host and process public-sector data domestically in asia-southeast2 (Jakarta)"
                )
                required_safeguards.append("Relocate workload to asia-southeast2 (Indonesia)")
            else:
                allowed = True
                decision = "allow"
                legal_basis = "domestic-residency"
        elif is_domestic:
            allowed = True
            decision = "allow"
            legal_basis = "domestic-residency"
            if sec in {"fintech", "banking"}:
                citations.append("OJK/BI Domestic Core Processing Safeguards")
        else:
            # Cross-border private / fintech / banking / healthcare / edtech
            if sec in {"fintech", "banking"}:
                citations.append("OJK/BI Cross-Border Financial Data Safeguards")
                if not has_adequacy_or_scc:
                    violations.append(
                        "OJK/BI regulated financial transfers require adequacy determination or binding contractual safeguards"
                    )
                if not has_dpia_and_tia:
                    violations.append(
                        "OJK/BI and PP 33/2026 require documented DPIA and Transfer Impact Assessment before cross-border transfer"
                    )
                if not violations:
                    allowed = True
                    decision = "allow-with-conditions"
                    legal_basis = "adequacy-or-scc"
                    required_safeguards.extend(
                        [
                            "File OJK/BI cross-border data-center notification and supervisory audit access",
                            "Maintain Indonesia domestic disaster-recovery copy in asia-southeast2",
                            "Retain PP 33/2026 DPIA/TIA and DPO sign-off record",
                        ]
                    )
            else:
                if sens in _HIGH_SENSITIVITIES and not has_dpia_and_tia:
                    violations.append(
                        "PP 33/2026 requires DPIA and TIA for cross-border transfer of specific/sensitive data"
                    )
                if has_adequacy_or_scc:
                    if not violations:
                        allowed = True
                        decision = "allow" if has_dpia_and_tia else "allow-with-conditions"
                        legal_basis = "adequacy-or-scc"
                        if not has_dpia_and_tia:
                            required_safeguards.append(
                                "Document lightweight TIA for PP 33/2026 auditability"
                            )
                elif has_explicit_consent:
                    if not violations:
                        allowed = True
                        decision = "allow-with-conditions"
                        legal_basis = "explicit-consent"
                        required_safeguards.append(
                            "Log revocable explicit data-subject consent per UU PDP Art. 56(4)"
                        )
                else:
                    violations.append(
                        "UU PDP Art. 56 requires adequacy, binding safeguards/SCCs, or fallback explicit consent"
                    )

    elif jurisdiction == "my-pdpa-2024":
        citations.append("MY PDPA Amendment Act 2024 (Sec. 129 cross-border & biometric sensitive data)")
        if sens == "biometric" and not has_explicit_consent:
            violations.append(
                "MY PDPA Amendment 2024 classifies biometric eKYC data as Sensitive Personal Data requiring explicit consent"
            )
        if is_domestic:
            if not violations:
                allowed = True
                decision = "allow"
                legal_basis = "domestic-residency"
        else:
            if has_adequacy_or_scc and has_dpia_and_tia:
                if not violations:
                    allowed = True
                    decision = "allow"
                    legal_basis = "equivalent-law-and-tia"
                    required_safeguards.append("Retain MY PDPA 2024 Transfer Impact Assessment for JPDP audit")
            elif has_explicit_consent and sens != "biometric":
                if not has_dpia_and_tia and sens in _HIGH_SENSITIVITIES:
                    violations.append(
                        "High-sensitivity cross-border transfer under MY PDPA 2024 requires documented TIA"
                    )
                if not violations:
                    allowed = True
                    decision = "allow-with-conditions"
                    legal_basis = "explicit-consent"
                    required_safeguards.append("Record explicit transfer consent under MY PDPA Sec. 129(3)")
            else:
                if not has_adequacy_or_scc:
                    violations.append(
                        "MY PDPA 2024 cross-border transfer requires equivalent protection/binding safeguards or valid consent"
                    )
                if not has_dpia_and_tia:
                    violations.append(
                        "MY PDPA 2024 requires a Transfer Impact Assessment (TIA) to verify destination protection"
                    )

    elif jurisdiction == "eu-gdpr":
        citations.append("EU GDPR Chapter V (Art. 44-49) & Schrems II")
        if is_domestic:
            allowed = True
            decision = "allow"
            legal_basis = "domestic-eea"
        else:
            if not has_adequacy_or_scc:
                violations.append(
                    "EU GDPR Chapter V requires an adequacy decision or Standard Contractual Clauses (SCCs) for non-EEA transfers"
                )
            if not has_dpia_and_tia:
                violations.append(
                    "Schrems II requires a Transfer Impact Assessment (TIA) and supplementary measures alongside SCCs"
                )
            if not violations:
                allowed = True
                decision = "allow"
                legal_basis = "adequacy-or-scc-with-tia"
                required_safeguards.append("Enforce supplementary technical controls (encryption with EU-held keys)")

    elif jurisdiction == "sg-pdpa":
        citations.append("SG PDPA Transfer Limitation Obligation (PDPA Regulations Reg. 10)")
        if is_domestic:
            allowed = True
            decision = "allow"
            legal_basis = "domestic-residency"
        else:
            if sens in _HIGH_SENSITIVITIES and not has_dpia_and_tia:
                violations.append(
                    "Sensitive cross-border transfers under SG PDPA require documented DPIA/TIA controls"
                )
            if has_adequacy_or_scc:
                if not violations:
                    allowed = True
                    decision = "allow"
                    legal_basis = "comparable-protection-scc"
                    required_safeguards.append("Bind recipient via ASEAN MCCs or APEC CBPR/PRP certification")
            elif has_explicit_consent:
                if not violations:
                    allowed = True
                    decision = "allow-with-conditions"
                    legal_basis = "explicit-consent"
                    required_safeguards.append("Provide clear written summary of destination protection standards")
            else:
                violations.append(
                    "SG PDPA Reg. 10 requires legally enforceable comparable protection or informed consent"
                )

    elif jurisdiction == "us-ccpa-cpra":
        citations.append("US California CCPA/CPRA (Cal. Civ. Code Sec. 1798.100+)")
        if sec == "public" and not is_domestic:
            violations.append("US public-sector workloads must remain within US sovereign cloud regions")
        if sens in {"biometric", "children"} and not has_explicit_consent:
            violations.append(
                "CPRA/US biometric and minor data rules require affirmative opt-in consent"
            )
        if sens in _HIGH_SENSITIVITIES and not has_dpia_and_tia:
            violations.append(
                "CPRA cybersecurity audit and risk-assessment rules require documented DPIA/risk assessment for sensitive personal information"
            )
        if not is_domestic and not has_adequacy_or_scc:
            violations.append(
                "Cross-border vendor transfers under CPRA require a written Service Provider/Contractor DPA"
            )

        if not violations:
            allowed = True
            decision = "allow"
            legal_basis = "domestic-residency" if is_domestic else "service-provider-dpa"
            required_safeguards.append(
                "Honor Global Privacy Control (GPC) opt-out and Limit Use of Sensitive Personal Information signals"
            )

    # Cross-cutting Healthcare PHI / HIPAA overlay
    if sec == "healthcare":
        citations.append("US HIPAA Privacy & Security Rules (45 CFR 164)")
        required_safeguards.append(
            "Execute signed HIPAA Business Associate Agreement (BAA) and restrict storage/inference to HIPAA-eligible encrypted tiers"
        )
        if not has_dpia_and_tia:
            required_safeguards.append(
                "Complete HIPAA Security Risk Analysis and strip 18 Safe Harbor identifiers prior to ML/RAG ingestion"
            )
            if allowed and decision == "allow":
                decision = "allow-with-conditions"

    return {
        "allowed": allowed,
        "decision": decision,
        "source_jurisdiction": jurisdiction,
        "target_region": region,
        "is_domestic": is_domestic,
        "legal_basis": legal_basis,
        "required_safeguards": required_safeguards,
        "violations": violations,
        "citations": citations,
    }


# ---------------------------------------------------------------------------
# 4. Multi-jurisdiction breach notification deadline triage
# ---------------------------------------------------------------------------
_BREACH_RULES: dict[str, dict[str, Any]] = {
    "id-uu-pdp": {
        "regulator": "PDP Authority (Komdigi interim / PP 33/2026)",
        "deadline_hours": 72.0,
        "subject_rule": "Within 72h (3x24h) written notice to affected data subjects alongside regulator",
        "direct_processor_liability": True,
        "supports_blanket_encryption_opt_out": False,
        "processor_note": "Processor must notify controller immediately and bears statutory security duties under UU PDP Art. 51 / PP 33/2026.",
        "controller_note": "UU PDP Art. 46 & PP 33/2026 mandate 3x24h (72h) written notice to both regulator and affected subjects.",
    },
    "my-pdpa-2024": {
        "regulator": "JPDP (Personal Data Protection Commissioner Malaysia)",
        "deadline_hours": 72.0,
        "subject_rule": "Without unnecessary delay (within 72h when significant harm threshold is met)",
        "direct_processor_liability": True,
        "supports_blanket_encryption_opt_out": True,
        "processor_note": "MY PDPA Amendment 2024 imposes direct statutory security liability on data processors; notify the data controller immediately so the controller files with JPDP within 72h.",
        "controller_note": "MY PDPA Amendment 2024 mandates 72h notification to JPDP for notifiable breaches.",
    },
    "eu-gdpr": {
        "regulator": "EU Lead Supervisory Authority (GDPR Art. 33)",
        "deadline_hours": 72.0,
        "subject_rule": "Without undue delay when breach poses high risk to rights and freedoms (Art. 34)",
        "direct_processor_liability": True,
        "supports_blanket_encryption_opt_out": True,
        "processor_note": "GDPR Art. 33(2) requires processor to notify controller without undue delay.",
        "controller_note": "GDPR Art. 33 requires notification within 72h unless unlikely to result in risk.",
    },
    "sg-pdpa": {
        "regulator": "PDPC Singapore",
        "deadline_hours": 72.0,
        "subject_rule": "As soon as practicable if significant harm or significant scale (>= 500 individuals)",
        "direct_processor_liability": False,
        "supports_blanket_encryption_opt_out": True,
        "processor_note": "Data intermediary must notify organization without undue delay (SG PDPA Sec. 26C(3)).",
        "controller_note": "SG PDPA mandates PDPC notification within 3 calendar days (72h) once assessed as notifiable.",
    },
    "us-hipaa": {
        "regulator": "HHS Office for Civil Rights (OCR)",
        "deadline_hours": 1440.0,
        "subject_rule": "Without unreasonable delay and no later than 60 calendar days (1440h)",
        "direct_processor_liability": True,
        "supports_blanket_encryption_opt_out": True,
        "processor_note": "Business Associate has direct HIPAA Security Rule liability and must notify Covered Entity within 60 days.",
        "controller_note": "HIPAA Breach Notification Rule (45 CFR 164.404/408) sets a 60-day (1440h) ceiling.",
    },
}

_STATUS_SEVERITY: dict[str, int] = {
    "exempt-encrypted": 0,
    "action-required": 1,
    "critical": 2,
    "overdue": 3,
}


def triage_breach_deadlines(
    jurisdictions: list[str],
    hours_since_discovery: float,
    encrypted_with_safe_key: bool,
    is_processor: bool,
) -> BreachTriageResult:
    """Compute regulator and subject breach deadlines and severity flags across jurisdictions."""
    if not jurisdictions:
        raise ValueError("jurisdictions must be a non-empty list")
    if (
        isinstance(hours_since_discovery, bool)
        or not isinstance(hours_since_discovery, (int, float))
        or not math.isfinite(hours_since_discovery)
        or hours_since_discovery < 0
    ):
        raise ValueError("hours_since_discovery must be a finite number >= 0")

    normalized: list[str] = []
    seen: set[str] = set()
    for raw_j in jurisdictions:
        j = raw_j.strip().lower()
        if j not in VALID_BREACH_JURISDICTIONS:
            raise ValueError(
                f"Unsupported breach jurisdiction {raw_j!r}; expected one of {sorted(VALID_BREACH_JURISDICTIONS)}"
            )
        if j not in seen:
            seen.add(j)
            normalized.append(j)

    per_jurisdiction: dict[str, JurisdictionBreachEntry] = {}
    direct_processor_liability_jurisdictions: list[str] = []
    overall_status: Literal["overdue", "critical", "action-required", "exempt-encrypted"] = (
        "exempt-encrypted"
    )
    strictest_jurisdiction: str | None = None
    min_hours_remaining: float | None = None

    for j in normalized:
        rule = _BREACH_RULES[j]
        deadline_h = float(rule["deadline_hours"])
        hours_remaining = round(deadline_h - float(hours_since_discovery), 2)
        direct_proc = bool(is_processor and rule["direct_processor_liability"])
        if direct_proc:
            direct_processor_liability_jurisdictions.append(j)

        if encrypted_with_safe_key and rule["supports_blanket_encryption_opt_out"]:
            status: Literal["overdue", "critical", "action-required", "exempt-encrypted"] = (
                "exempt-encrypted"
            )
            notify_regulator = False
            notify_subjects = False
            notes = (
                "Ciphertext protected with uncompromised key; encryption safe harbor applies. "
                + ("Still notify controller of security incident." if is_processor else "Log incident internally.")
            )
        elif encrypted_with_safe_key:
            # Indonesia UU PDP Art. 35/46 & PP 33/2026: encryption mitigates data-subject harm
            # but is a baseline safeguard rather than a blanket HIPAA-style regulator opt-out.
            if hours_remaining <= 0.0:
                status = "overdue"
            elif hours_remaining <= 24.0:
                status = "critical"
            else:
                status = "action-required"
            notify_regulator = not is_processor
            notify_subjects = False
            notes = (
                "Encryption with uncompromised key mitigates data-subject harm under ID UU PDP Art. 35/46 & PP 33/2026 "
                "but does NOT grant a blanket HIPAA-style regulator opt-out; "
                + (
                    "notify controller immediately to support precautionary 72h regulator brief."
                    if is_processor
                    else "file a precautionary 72h (3x24h) brief with PDP Authority documenting key integrity."
                )
            )
        else:
            if hours_remaining <= 0.0:
                status = "overdue"
            elif hours_remaining <= 24.0:
                status = "critical"
            else:
                status = "action-required"
            notify_regulator = not is_processor
            notify_subjects = not is_processor
            notes = str(rule["processor_note"] if is_processor else rule["controller_note"])

        if _STATUS_SEVERITY[status] > _STATUS_SEVERITY[overall_status]:
            overall_status = status

        if status != "exempt-encrypted" and (
            min_hours_remaining is None or hours_remaining < min_hours_remaining
        ):
            min_hours_remaining = hours_remaining
            strictest_jurisdiction = j

        per_jurisdiction[j] = {
            "regulator": rule["regulator"],
            "regulator_deadline_hours": deadline_h,
            "subject_notification_rule": rule["subject_rule"],
            "hours_remaining": hours_remaining,
            "status": status,
            "notify_regulator": notify_regulator,
            "notify_subjects": notify_subjects,
            "notify_controller": bool(is_processor),
            "direct_processor_liability": direct_proc,
            "notes": notes,
        }

    return {
        "overall_status": overall_status,
        "strictest_jurisdiction": strictest_jurisdiction,
        "min_hours_remaining": min_hours_remaining,
        "direct_processor_liability_jurisdictions": direct_processor_liability_jurisdictions,
        "per_jurisdiction": per_jurisdiction,
    }


# ---------------------------------------------------------------------------
# 5. Multi-store DSAR erasure and tax-retention planner
# ---------------------------------------------------------------------------
_STORE_EXECUTION_ORDER: dict[str, int] = {
    store: idx for idx, store in enumerate(DSAR_STORE_ORDER, start=1)
}


def plan_dsar_erasure(
    subject_id: str,
    stores: list[str],
    has_tax_retention_hold: bool,
) -> DsarErasurePlan:
    """Generate a deterministic DSAR erasure orchestration plan across heterogeneous data stores."""
    if not isinstance(subject_id, str) or not subject_id.strip():
        raise ValueError("subject_id must be a non-empty string")
    if not stores:
        raise ValueError("stores must be a non-empty list")

    deduped: list[str] = []
    seen: set[str] = set()
    for raw_store in stores:
        store = raw_store.strip().lower()
        if store not in VALID_DSAR_STORES:
            raise ValueError(
                f"Unsupported store {raw_store!r}; expected one of {sorted(VALID_DSAR_STORES)}"
            )
        if store not in seen:
            seen.add(store)
            deduped.append(store)

    ordered_stores = sorted(deduped, key=lambda s: _STORE_EXECUTION_ORDER[s])

    steps: list[DsarStoreStep] = []
    store_actions: dict[str, DsarStoreStep] = {}

    for idx, store in enumerate(ordered_stores, start=1):
        entry: DsarStoreStep
        if store == "rag-vector-db":
            entry = {
                "store": store,
                "priority": idx,
                "action": "purge-vectors-and-revoke-acl",
                "uses_crypto_shredding": False,
                "emits_tombstone": False,
                "revokes_acl": True,
                "retention_split": False,
                "verification_check": (
                    f"Confirm 0 embeddings returned for subject_id={subject_id}, ACL revoked, and semantic cache invalidated"
                ),
            }
        elif store == "oltp-postgres":
            if has_tax_retention_hold:
                entry = {
                    "store": store,
                    "priority": idx,
                    "action": "pseudonymize-and-split-retention",
                    "uses_crypto_shredding": False,
                    "emits_tombstone": True,
                    "revokes_acl": False,
                    "retention_split": True,
                    "verification_check": (
                        f"Verify direct PII columns nulled for subject_id={subject_id} while statutory tax/invoice ledger retains pseudonymized token"
                    ),
                }
            else:
                entry = {
                    "store": store,
                    "priority": idx,
                    "action": "hard-delete-and-tombstone",
                    "uses_crypto_shredding": False,
                    "emits_tombstone": True,
                    "revokes_acl": False,
                    "retention_split": False,
                    "verification_check": (
                        f"Verify 0 PII rows for subject_id={subject_id} and non-PII erasure receipt logged"
                    ),
                }
        elif store == "kafka-stream":
            action = (
                "emit-pii-tombstones-preserve-ledger-topic"
                if has_tax_retention_hold
                else "emit-kafka-tombstones"
            )
            entry = {
                "store": store,
                "priority": idx,
                "action": action,
                "uses_crypto_shredding": False,
                "emits_tombstone": True,
                "revokes_acl": False,
                "retention_split": has_tax_retention_hold,
                "verification_check": (
                    f"Confirm null-payload tombstone emitted for key={subject_id} across compacted PII topics"
                ),
            }
        elif store == "iceberg-lakehouse":
            action = (
                "crypto-shred-pii-dek-retain-pseudonymized-ledger"
                if has_tax_retention_hold
                else "crypto-shred-dek-and-compact"
            )
            entry = {
                "store": store,
                "priority": idx,
                "action": action,
                "uses_crypto_shredding": True,
                "emits_tombstone": False,
                "revokes_acl": False,
                "retention_split": has_tax_retention_hold,
                "verification_check": (
                    f"Verify KMS DEK destroyed for subject_id={subject_id} and Iceberg rewrite_data_files + expire_snapshots scheduled"
                ),
            }
        else:  # immutable-backups
            entry = {
                "store": store,
                "priority": idx,
                "action": "crypto-shred-subject-dek",
                "uses_crypto_shredding": True,
                "emits_tombstone": True,
                "revokes_acl": False,
                "retention_split": has_tax_retention_hold,
                "verification_check": (
                    f"Verify KMS DEK destroyed for subject_id={subject_id} and post-restore suppression list updated"
                ),
            }

        steps.append(entry)
        store_actions[store] = entry

    return {
        "subject_id": subject_id,
        "has_tax_retention_hold": bool(has_tax_retention_hold),
        "overall_strategy": "pseudonymized-retention-split" if has_tax_retention_hold else "full-erasure",
        "requires_kms_crypto_shred": any(step["uses_crypto_shredding"] for step in steps),
        "requires_kafka_tombstones": any(
            step["store"] == "kafka-stream" and step["emits_tombstone"] for step in steps
        ),
        "requires_rag_acl_revoke": any(step["revokes_acl"] for step in steps),
        "audit_receipt_fields": [
            "erasure_request_id",
            "subject_id_sha256",
            "completed_at_utc",
            "stores_processed",
            "kms_dek_destruction_proof",
        ],
        "steps": steps,
        "store_actions": store_actions,
    }


# ---------------------------------------------------------------------------
# 6. Purpose limitation and DPIA / EU AI Act high-risk validator
# ---------------------------------------------------------------------------
def validate_dpia_and_consent(
    processing_purpose: str,
    granted_purposes: set[str],
    uses_biometric_ekyc: bool,
    uses_automated_ai_scoring: bool,
    affects_minors: bool,
    record_count: int,
) -> DpiaConsentResult:
    """Enforce Purpose Limitation and evaluate mandatory DPIA & EU AI Act high-risk triggers."""
    if not isinstance(processing_purpose, str) or not processing_purpose.strip():
        raise ValueError("processing_purpose must be a non-empty string")
    if record_count < 0:
        raise ValueError("record_count must be >= 0")

    purpose = processing_purpose.strip().lower()
    normalized_granted = {p.strip().lower() for p in granted_purposes if isinstance(p, str) and p.strip()}
    purpose_allowed = purpose in normalized_granted

    violations: list[str] = []
    if not purpose_allowed:
        violations.append("purpose-limitation-violation")

    dpia_triggers: list[str] = []
    applicable_frameworks: list[str] = []
    required_controls: list[str] = []

    def _add_unique(target: list[str], item: str) -> None:
        if item not in target:
            target.append(item)

    if uses_biometric_ekyc:
        dpia_triggers.append("biometric-ekyc")
        _add_unique(applicable_frameworks, "id-pp-33-2026")
        _add_unique(applicable_frameworks, "my-pdpa-2024")
        _add_unique(applicable_frameworks, "eu-gdpr-art-35")
        _add_unique(applicable_frameworks, "eu-ai-act-high-risk")
        _add_unique(required_controls, "Collect revocable explicit biometric consent and liveness anti-spoofing audit")

    if uses_automated_ai_scoring:
        dpia_triggers.append("automated-ai-scoring")
        _add_unique(applicable_frameworks, "id-pp-33-2026")
        _add_unique(applicable_frameworks, "eu-gdpr-art-35")
        _add_unique(applicable_frameworks, "eu-ai-act-high-risk")
        _add_unique(
            required_controls,
            "Provide meaningful human-in-the-loop review, contestability, and EU AI Act FRIA documentation",
        )

    if affects_minors:
        dpia_triggers.append("minors-vulnerable-subjects")
        _add_unique(applicable_frameworks, "id-pp-33-2026")
        _add_unique(applicable_frameworks, "my-pdpa-2024")
        _add_unique(applicable_frameworks, "eu-gdpr-art-35")
        _add_unique(required_controls, "Enforce verifiable parental/guardian consent and age-appropriate defaults")

    if record_count >= LARGE_SCALE_RECORD_THRESHOLD:
        dpia_triggers.append("large-scale-processing")
        _add_unique(applicable_frameworks, "id-pp-33-2026")
        _add_unique(applicable_frameworks, "my-pdpa-2024")
        _add_unique(applicable_frameworks, "eu-gdpr-art-35")
        _add_unique(required_controls, "Appoint DPO and maintain continuous Record of Processing Activities (RoPA)")

    dpia_required = len(dpia_triggers) > 0
    dpo_signoff_required = dpia_required
    eu_ai_act_high_risk = bool(uses_biometric_ekyc or uses_automated_ai_scoring)

    if dpia_required:
        _add_unique(required_controls, "Complete formal DPIA with DPO sign-off prior to production launch")

    risk_level: Literal["blocked", "high", "medium", "low"]
    if not purpose_allowed:
        risk_level = "blocked"
        _add_unique(
            required_controls,
            f"Obtain fresh explicit consent for purpose '{purpose}' before processing",
        )
    elif eu_ai_act_high_risk or affects_minors:
        risk_level = "high"
    elif dpia_required:
        risk_level = "medium"
    else:
        risk_level = "low"

    return {
        "processing_purpose": purpose,
        "purpose_allowed": purpose_allowed,
        "dpia_required": dpia_required,
        "dpo_signoff_required": dpo_signoff_required,
        "eu_ai_act_high_risk": eu_ai_act_high_risk,
        "risk_level": risk_level,
        "dpia_triggers": dpia_triggers,
        "applicable_frameworks": applicable_frameworks,
        "required_controls": required_controls,
        "violations": violations,
        "can_proceed": purpose_allowed,
    }
