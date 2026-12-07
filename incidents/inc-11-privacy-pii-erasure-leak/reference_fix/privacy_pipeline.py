from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
from pathlib import Path
from typing import Any


class SubjectKeyShreddedError(RuntimeError):
    """Raised when attempting to read or write a record whose per-subject DEK was shredded."""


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

# Official Malaysian JPN MyKad Place-of-Birth (PB) codes
_VALID_MYKAD_PB_CODES = frozenset(
    set(range(1, 17))
    | set(range(21, 69))
    | {71, 72, 74, 75, 76, 77, 78, 79}
    | set(range(82, 94))
    | {98, 99}
)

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


def scrub_ingress_pii(text: str) -> str:
    """Scrub SEA and global PII with strict precedence before RAG indexing or logging."""
    def _replace_pan(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"\D", "", raw)
        if _PAYMENT_CARD_IIN_RE.match(digits) and _luhn_valid(digits):
            return "[REDACTED_PAN]"
        return raw

    redacted = _PAN_CANDIDATE_RE.sub(_replace_pan, text)

    def _replace_nik(match: re.Match[str]) -> str:
        raw = match.group(0)
        if _is_valid_indonesian_nik(raw):
            return "[REDACTED_ID_NIK]"
        return raw

    redacted = _NIK_CANDIDATE_RE.sub(_replace_nik, redacted)
    redacted = _NPWP_RE.sub("[REDACTED_ID_NPWP]", redacted)

    def _replace_mykad(match: re.Match[str]) -> str:
        hyphenated = match.group(1) is not None
        yymmdd = match.group(1) or match.group(4)
        pb = match.group(2) or match.group(5)
        serial = match.group(3) or match.group(6)
        if yymmdd and pb and serial and _is_valid_mykad(yymmdd, pb, serial, hyphenated=hyphenated):
            return "[REDACTED_MYKAD]"
        return match.group(0)

    redacted = _MYKAD_RE.sub(_replace_mykad, redacted)
    redacted = _EMAIL_RE.sub("[REDACTED_EMAIL]", redacted)

    def _replace_phone(match: re.Match[str]) -> str:
        raw = match.group(0)
        if _ISO_DATE_RE.match(raw):
            return raw
        digits = re.sub(r"\D", "", raw)
        if 9 <= len(digits) <= 15:
            return "[REDACTED_PHONE]"
        return raw

    return _PHONE_RE.sub(_replace_phone, redacted)


def _derive_keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    chunks: list[bytes] = []
    counter = 0
    remaining = length
    while remaining > 0:
        block = hmac.new(enc_key, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
        chunks.append(block[:remaining])
        remaining -= len(block)
        counter += 1
    return b"".join(chunks)


def _xor_bytes(left: bytes, right: bytes) -> bytes:
    return bytes(a ^ b for a, b in zip(left, right, strict=True))


def _build_aad(subject_id: str, record_id: str) -> bytes:
    return f"{len(subject_id)}:{subject_id}|{len(record_id)}:{record_id}".encode("utf-8")


class LakehouseCryptoVault:
    """Per-subject envelope encryption vault for immutable lakehouse snapshots."""

    _NONCE_LEN = 16
    _TAG_LEN = 32

    def __init__(self) -> None:
        self._subject_keys: dict[str, bytes] = {}
        self._shredded_subjects: set[str] = set()
        self._snapshots: dict[str, bytes] = {}
        self._owners: dict[str, str] = {}

    def put_record(self, subject_id: str, record_id: str, payload: dict[str, Any]) -> None:
        if not subject_id.strip() or not record_id.strip():
            raise ValueError("subject_id and record_id must be non-empty")
        if subject_id in self._shredded_subjects:
            raise SubjectKeyShreddedError(
                f"Cannot write snapshot '{record_id}': DEK for '{subject_id}' was shredded"
            )
        existing_owner = self._owners.get(record_id)
        if existing_owner is not None and existing_owner != subject_id:
            raise ValueError(f"record_id '{record_id}' already belongs to another subject")

        dek = self._subject_keys.get(subject_id)
        if dek is None:
            dek = secrets.token_bytes(32)
            self._subject_keys[subject_id] = dek

        plaintext = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        nonce = secrets.token_bytes(self._NONCE_LEN)
        enc_key = hmac.new(dek, b"enc:" + nonce, hashlib.sha256).digest()
        mac_key = hmac.new(dek, b"mac:" + nonce, hashlib.sha256).digest()
        ciphertext = _xor_bytes(plaintext, _derive_keystream(enc_key, nonce, len(plaintext)))
        aad = _build_aad(subject_id, record_id)
        tag = hmac.new(mac_key, aad + b"|" + nonce + ciphertext, hashlib.sha256).digest()

        self._snapshots[record_id] = nonce + tag + ciphertext
        self._owners[record_id] = subject_id

    def read_record(self, subject_id: str, record_id: str) -> dict[str, Any]:
        if record_id not in self._snapshots:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        owner = self._owners[record_id]
        if owner != subject_id:
            raise PermissionError(f"Subject '{subject_id}' cannot read '{record_id}'")
        if subject_id in self._shredded_subjects or subject_id not in self._subject_keys:
            raise SubjectKeyShreddedError(
                f"Subject '{subject_id}' DEK was shredded; snapshot '{record_id}' is unrecoverable"
            )

        dek = self._subject_keys[subject_id]
        blob = self._snapshots[record_id]
        if len(blob) < self._NONCE_LEN + self._TAG_LEN:
            raise ValueError("Corrupted snapshot ciphertext")

        nonce = blob[: self._NONCE_LEN]
        stored_tag = blob[self._NONCE_LEN : self._NONCE_LEN + self._TAG_LEN]
        ciphertext = blob[self._NONCE_LEN + self._TAG_LEN :]

        enc_key = hmac.new(dek, b"enc:" + nonce, hashlib.sha256).digest()
        mac_key = hmac.new(dek, b"mac:" + nonce, hashlib.sha256).digest()
        aad = _build_aad(subject_id, record_id)
        expected_tag = hmac.new(mac_key, aad + b"|" + nonce + ciphertext, hashlib.sha256).digest()
        if not hmac.compare_digest(stored_tag, expected_tag):
            raise ValueError(f"Ciphertext authentication failed for snapshot '{record_id}'")

        plaintext = _xor_bytes(ciphertext, _derive_keystream(enc_key, nonce, len(ciphertext)))
        return json.loads(plaintext.decode("utf-8"))

    def shred_subject(self, subject_id: str) -> bool:
        if subject_id in self._subject_keys:
            del self._subject_keys[subject_id]
            self._shredded_subjects.add(subject_id)
            return True
        return False

    def stored_ciphertext(self, record_id: str) -> bytes:
        if record_id not in self._snapshots:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        return self._snapshots[record_id]


_INDONESIA_ALLOWED_ORG_LOCATIONS = frozenset({"in:asia-southeast2-locations", "asia-southeast2"})


def validate_residency_policy(config: dict[str, Any]) -> dict[str, Any]:
    """Enforce Indonesia PP 71/2019 & PP 33/2026 Jakarta residency for real PII workloads."""
    jurisdiction = str(config.get("jurisdiction", "")).strip().lower()
    gcp_region = str(config.get("gcp_region", "")).strip().lower()
    storage_location = str(config.get("storage_location", "")).strip().lower()
    kms_location = str(config.get("kms_keyring_location", "")).strip().lower()
    org_constraint = str(config.get("org_policy_constraint", "")).strip()
    allowed_locations = config.get("allowed_resource_locations", [])
    contains_real_pii = bool(config.get("contains_real_pii", False))

    violations: list[str] = []
    if jurisdiction == "id-uu-pdp" and contains_real_pii:
        if gcp_region != "asia-southeast2":
            violations.append(
                f"PP 71/2019 & PP 33/2026 require gcp_region='asia-southeast2' for Indonesian PII; got {gcp_region!r}"
            )
        if storage_location != "asia-southeast2":
            violations.append(
                f"Lakehouse storage_location must be pinned to 'asia-southeast2'; got {storage_location!r}"
            )
        if kms_location != "asia-southeast2":
            violations.append(
                f"KMS keyring location must be pinned to 'asia-southeast2'; got {kms_location!r}"
            )
        if org_constraint != "constraints/gcp.resourceLocations":
            violations.append(
                "org_policy_constraint must enforce 'constraints/gcp.resourceLocations'"
            )
        if not isinstance(allowed_locations, list) or not allowed_locations:
            violations.append(
                "allowed_resource_locations must explicitly pin to ['in:asia-southeast2-locations']"
            )
        else:
            normalized_locs = [str(loc).strip().lower() for loc in allowed_locations]
            non_id = [loc for loc in normalized_locs if loc not in _INDONESIA_ALLOWED_ORG_LOCATIONS]
            if non_id:
                violations.append(
                    f"allowed_resource_locations contains non-Indonesia regions: {non_id}"
                )

    return {
        "compliant": len(violations) == 0,
        "jurisdiction": jurisdiction,
        "gcp_region": gcp_region,
        "violations": violations,
    }


class SeaFintechPrivacyPipeline:
    """SEA fintech support ingestion, RAG indexing, lakehouse archival, and DSAR erasure service."""

    def __init__(self, residency_config: dict[str, Any] | None = None) -> None:
        self.residency_config = residency_config or {}
        self.vault = LakehouseCryptoVault()
        self.oltp_profiles: dict[str, dict[str, Any]] = {}
        self.rag_index: list[dict[str, str]] = []
        self.revoked_rag_acls: set[str] = set()
        self.kafka_tombstones: list[dict[str, Any]] = []
        self.audit_log: list[dict[str, Any]] = []

    def register_customer(self, subject_id: str, snapshot_id: str, profile: dict[str, Any]) -> None:
        self.oltp_profiles[subject_id] = dict(profile)
        self.vault.put_record(subject_id, snapshot_id, profile)

    def ingest_support_ticket(self, subject_id: str, ticket_id: str, body: str) -> dict[str, str]:
        scrubbed = scrub_ingress_pii(body)
        chunk = {
            "ticket_id": ticket_id,
            "subject_id": subject_id,
            "text": scrubbed,
        }
        self.rag_index.append(chunk)
        self.audit_log.append(
            {
                "event": "ticket_indexed",
                "ticket_id": ticket_id,
                "preview": scrubbed[:120],
            }
        )
        return chunk

    def query_rag(self, query_term: str, subject_id: str | None = None) -> list[dict[str, str]]:
        term = query_term.strip().lower()
        results: list[dict[str, str]] = []
        for chunk in self.rag_index:
            if chunk["subject_id"] in self.revoked_rag_acls:
                continue
            if subject_id is not None and chunk["subject_id"] != subject_id:
                continue
            if not term or term in chunk["text"].lower():
                results.append(chunk)
        return results

    def execute_dsar_erasure(self, subject_id: str) -> dict[str, Any]:
        # 1. Purge RAG vectors & revoke ACL immediately
        before_count = len(self.rag_index)
        self.rag_index = [c for c in self.rag_index if c["subject_id"] != subject_id]
        rag_purged = before_count - len(self.rag_index)
        self.revoked_rag_acls.add(subject_id)

        # 2. Erase OLTP profile
        oltp_erased = self.oltp_profiles.pop(subject_id, None) is not None

        # 3. Emit null-payload Kafka tombstone for compacted PII topics
        self.kafka_tombstones.append(
            {
                "topic": "pii.profiles.v1",
                "key": subject_id,
                "value": None,
            }
        )

        # 4. Cryptographically shred per-subject DEK across immutable lakehouse snapshots
        dek_shredded = self.vault.shred_subject(subject_id)

        # 5. Log non-PII erasure receipt (hashed subject ID only)
        subject_hash = hashlib.sha256(subject_id.encode("utf-8")).hexdigest()
        receipt = {
            "subject_id_sha256": subject_hash,
            "oltp_erased": oltp_erased,
            "rag_chunks_purged": rag_purged,
            "rag_acl_revoked": True,
            "kafka_tombstone_emitted": True,
            "dek_shredded": dek_shredded,
            "immutable_snapshots_preserved": True,
        }
        self.audit_log.append({"event": "dsar_erasure", "receipt": receipt})
        return receipt


def load_residency_config(base_dir: Path | None = None) -> dict[str, Any]:
    root = base_dir or Path(__file__).resolve().parent
    return json.loads((root / "residency_config.json").read_text(encoding="utf-8"))
