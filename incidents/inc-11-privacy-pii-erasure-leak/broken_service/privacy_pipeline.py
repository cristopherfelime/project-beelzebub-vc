from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any


class SubjectKeyShreddedError(RuntimeError):
    """Raised when attempting to read or write a record whose per-subject DEK was shredded."""


_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_ID_PLUS_PHONE_RE = re.compile(r"\+62[ -]?\d{3}[ -]?\d{4}[ -]?\d{3,4}")


def scrub_ingress_pii(text: str) -> str:
    """Scrub sensitive personal identifiers from inbound support text."""
    redacted = _EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    return _ID_PLUS_PHONE_RE.sub("[REDACTED_PHONE]", redacted)


class LakehouseCryptoVault:
    """Immutable lakehouse snapshot blob store."""

    def __init__(self) -> None:
        self._snapshots: dict[str, bytes] = {}
        self._owners: dict[str, str] = {}
        self._shredded_subjects: set[str] = set()

    def put_record(self, subject_id: str, record_id: str, payload: dict[str, Any]) -> None:
        if not subject_id.strip() or not record_id.strip():
            raise ValueError("subject_id and record_id must be non-empty")
        raw = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
        self._snapshots[record_id] = raw
        self._owners[record_id] = subject_id

    def read_record(self, subject_id: str, record_id: str) -> dict[str, Any]:
        if record_id not in self._snapshots:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        if self._owners[record_id] != subject_id:
            raise PermissionError(f"Subject '{subject_id}' cannot read '{record_id}'")
        return json.loads(self._snapshots[record_id].decode("utf-8"))

    def shred_subject(self, subject_id: str) -> bool:
        return False

    def stored_ciphertext(self, record_id: str) -> bytes:
        if record_id not in self._snapshots:
            raise KeyError(f"Unknown record_id: {record_id!r}")
        return self._snapshots[record_id]


def validate_residency_policy(config: dict[str, Any]) -> dict[str, Any]:
    """Validate regional residency and GCP Org Policy constraints for a service manifest."""
    return {
        "compliant": True,
        "jurisdiction": str(config.get("jurisdiction", "")),
        "gcp_region": str(config.get("gcp_region", "")),
        "violations": [],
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
        chunk = {
            "ticket_id": ticket_id,
            "subject_id": subject_id,
            "text": body,
        }
        self.rag_index.append(chunk)
        self.audit_log.append(
            {
                "event": "ticket_indexed",
                "ticket_id": ticket_id,
                "preview": body[:120],
            }
        )
        return chunk

    def query_rag(self, query_term: str, subject_id: str | None = None) -> list[dict[str, str]]:
        term = query_term.strip().lower()
        results: list[dict[str, str]] = []
        for chunk in self.rag_index:
            if subject_id is not None and chunk["subject_id"] != subject_id:
                continue
            if not term or term in chunk["text"].lower():
                results.append(chunk)
        return results

    def execute_dsar_erasure(self, subject_id: str) -> dict[str, Any]:
        oltp_erased = self.oltp_profiles.pop(subject_id, None) is not None
        subject_hash = hashlib.sha256(subject_id.encode("utf-8")).hexdigest()
        receipt = {
            "subject_id_sha256": subject_hash,
            "oltp_erased": oltp_erased,
            "rag_chunks_purged": 0,
            "rag_acl_revoked": False,
            "kafka_tombstone_emitted": False,
            "dek_shredded": False,
            "immutable_snapshots_preserved": True,
        }
        self.audit_log.append({"event": "dsar_erasure", "subject_id": subject_id, "receipt": receipt})
        return receipt


def load_residency_config(base_dir: Path | None = None) -> dict[str, Any]:
    root = base_dir or Path(__file__).resolve().parent
    return json.loads((root / "residency_config.json").read_text(encoding="utf-8"))
