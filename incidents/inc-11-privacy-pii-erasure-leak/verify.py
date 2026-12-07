#!/usr/bin/env python3
"""Verification harness for INC-11: SEA PII RAG scrubbing, DSAR crypto-shredding & residency."""

from __future__ import annotations

import argparse
import importlib.util
import json
import sys
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent


def _load_pipeline_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "privacy_pipeline.py"
    spec = importlib.util.spec_from_file_location(f"inc11_privacy_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    config_path = target_dir / "residency_config.json"
    if not config_path.is_file():
        print(f"[FAIL] Missing residency config: {config_path}")
        return 1

    failures: list[str] = []

    try:
        mod = _load_pipeline_module(target_name)
        config = json.loads(config_path.read_text(encoding="utf-8"))

        # ------------------------------------------------------------------
        # 1. Ingress SEA PII scrubber & RAG vector-index hygiene
        # ------------------------------------------------------------------
        ticket_sample = (
            "Order ORD-2026-00012345 on 2027-01-16: NIK is 3171011508920001. "
            "Female NIK 3273015508920002, Papua split 9371011508920001, "
            "NPWP 09.254.294.3-407.000, MyKad 900101-14-5678 and 951231081234, "
            "card 4532-0151-1283-0366, email 3171011508920001@fintech.co.id, "
            "phones +62 812-3456-7890, 081215145678, +60 12-345 6789."
        )
        scrubbed = mod.scrub_ingress_pii(ticket_sample)
        leaked_tokens = [
            tok
            for tok in (
                "3171011508920001",
                "3273015508920002",
                "9371011508920001",
                "09.254.294.3-407.000",
                "900101-14-5678",
                "951231081234",
                "4532-0151-1283-0366",
                "fintech.co.id",
                "081215145678",
                "12-345 6789",
            )
            if tok in scrubbed
        ]
        if leaked_tokens:
            failures.append(f"scrub_ingress_pii leaked raw SEA PII tokens: {leaked_tokens}")
        elif "ORD-2026-00012345" not in scrubbed or "2027-01-16" not in scrubbed:
            failures.append(f"scrub_ingress_pii corrupted non-PII order ID or ISO date: {scrubbed}")
        elif "[REDACTED_ID_NIK]." not in scrubbed or "[REDACTED_MYKAD]" not in scrubbed or "[REDACTED_PAN]" not in scrubbed:
            failures.append(f"scrub_ingress_pii missing expected redaction tags: {scrubbed}")
        elif "081215145678" in scrubbed or "[REDACTED_MYKAD], +60" in scrubbed:
            failures.append(f"scrub_ingress_pii misclassified Indonesian 08xx phone as MyKad: {scrubbed}")
        else:
            print("[PASS] Ingress PII scrubber redacts NIK/NPWP/MyKad/PAN/email/phones while preserving order IDs & dates")

        pipeline = mod.SeaFintechPrivacyPipeline(residency_config=config)
        budi_profile = {
            "name": "Budi Santoso",
            "nik": "3171011508920001",
            "email": "budi.santoso@example.co.id",
            "segment": "retail-gold",
        }
        aisyah_profile = {
            "name": "Aisyah Rahman",
            "mykad": "900101-14-5678",
            "email": "aisyah@example.com.my",
            "segment": "retail-silver",
        }
        pipeline.register_customer("subj-budi", "snap-2026-12-01-budi", budi_profile)
        pipeline.register_customer("subj-aisyah", "snap-2026-12-01-aisyah", aisyah_profile)

        indexed = pipeline.ingest_support_ticket(
            "subj-budi",
            "tkt-9001",
            "Refund dispute for ORD-2026-00012345. NIK is 3171011508920001. MyKad 900101-14-5678.",
        )
        pipeline.ingest_support_ticket(
            "subj-aisyah",
            "tkt-9002",
            "Transfer limit inquiry for MY account 951231081234.",
        )
        if "3171011508920001" in indexed["text"] or "900101-14-5678" in indexed["text"]:
            failures.append(f"Raw NIK/MyKad leaked into rag_index chunk: {indexed['text']!r}")
        elif any("3171011508920001" in str(entry) for entry in pipeline.audit_log):
            failures.append("Raw NIK leaked into service audit_log preview")
        else:
            print("[PASS] Support RAG index and audit log contain zero raw NIK/MyKad/PAN PII")

        # ------------------------------------------------------------------
        # 2. Per-subject lakehouse encryption & multi-store DSAR erasure
        # ------------------------------------------------------------------
        budi_ct_before = pipeline.vault.stored_ciphertext("snap-2026-12-01-budi")
        if b"Budi Santoso" in budi_ct_before or b"3171011508920001" in budi_ct_before:
            failures.append(
                "Immutable lakehouse snapshot stores plaintext PII instead of per-subject ciphertext"
            )
        elif pipeline.vault.read_record("subj-budi", "snap-2026-12-01-budi") != budi_profile:
            failures.append("Vault failed to decrypt live subject snapshot before DSAR erasure")
        else:
            print("[PASS] Lakehouse snapshots encrypt payloads under per-subject DEKs with zero plaintext leakage")

        receipt = pipeline.execute_dsar_erasure("subj-budi")
        budi_ct_after = pipeline.vault.stored_ciphertext("snap-2026-12-01-budi")
        dsar_start_failures = len(failures)

        if "subj-budi" in pipeline.oltp_profiles:
            failures.append("DSAR erasure failed to remove subject from oltp_profiles")
        if pipeline.query_rag("refund", subject_id="subj-budi") or any(
            c["subject_id"] == "subj-budi" for c in pipeline.rag_index
        ):
            failures.append("DSAR erasure left zombie chunks for erased subject in rag_index")
        if "subj-budi" not in pipeline.revoked_rag_acls:
            failures.append("DSAR erasure did not revoke RAG ACL for erased subject")
        if not any(
            t.get("key") == "subj-budi" and t.get("value") is None for t in pipeline.kafka_tombstones
        ):
            failures.append("DSAR erasure did not emit a null-payload Kafka tombstone for subj-budi")
        if not receipt.get("dek_shredded") or budi_ct_after != budi_ct_before:
            failures.append(
                f"DSAR erasure must shred DEK while keeping immutable snapshot ciphertext intact: {receipt}"
            )

        # Erased subject snapshot read must raise SubjectKeyShreddedError
        shred_raised = False
        try:
            pipeline.vault.read_record("subj-budi", "snap-2026-12-01-budi")
        except mod.SubjectKeyShreddedError:
            shred_raised = True
        except Exception as exc:
            failures.append(f"Expected SubjectKeyShreddedError after shredding, got {type(exc).__name__}: {exc}")
        if not shred_raised:
            failures.append("Shredded subject snapshot was still readable after DSAR erasure (zombie PII)")

        # Shredded subject reading another subject's live snapshot must raise PermissionError
        perm_raised = False
        try:
            pipeline.vault.read_record("subj-budi", "snap-2026-12-01-aisyah")
        except PermissionError:
            perm_raised = True
        except Exception as exc:
            failures.append(f"Expected PermissionError on cross-subject read, got {type(exc).__name__}: {exc}")
        if not perm_raised:
            failures.append("Cross-subject lakehouse read by shredded subject did not raise PermissionError")

        # Unrelated subject (Aisyah) must remain completely unaffected
        if pipeline.vault.read_record("subj-aisyah", "snap-2026-12-01-aisyah") != aisyah_profile:
            failures.append("Shredding subj-budi corrupted unrelated subject subj-aisyah's lakehouse snapshot")
        if not pipeline.query_rag("transfer", subject_id="subj-aisyah"):
            failures.append("DSAR erasure for subj-budi accidentally purged unrelated subj-aisyah RAG chunks")
        if len(failures) == dsar_start_failures:
            print("[PASS] DSAR erasure shreds per-subject DEK, purges RAG + revokes ACL, emits Kafka tombstone & isolates other subjects")

        # ------------------------------------------------------------------
        # 3. Indonesia PP 71/2019 & PP 33/2026 residency config & policy gate
        # ------------------------------------------------------------------
        residency_verdict = mod.validate_residency_policy(config)
        if config.get("gcp_region") != "asia-southeast2" or config.get("storage_location") != "asia-southeast2":
            failures.append(
                f"residency_config.json still drifts outside Jakarta (asia-southeast2): "
                f"gcp_region={config.get('gcp_region')!r}, storage_location={config.get('storage_location')!r}"
            )
        elif config.get("kms_keyring_location") != "asia-southeast2":
            failures.append(
                f"residency_config.json kms_keyring_location must be 'asia-southeast2', got {config.get('kms_keyring_location')!r}"
            )
        elif config.get("allowed_resource_locations") != ["in:asia-southeast2-locations"]:
            failures.append(
                f"residency_config.json allowed_resource_locations must pin strictly to ['in:asia-southeast2-locations'], "
                f"got {config.get('allowed_resource_locations')!r}"
            )
        elif not residency_verdict.get("compliant"):
            failures.append(f"validate_residency_policy rejected compliant Jakarta config: {residency_verdict}")
        else:
            # Ensure policy validator actively catches US residency drift (prevents hardcoded True)
            drift_cfg = dict(config)
            drift_cfg["gcp_region"] = "us-central1"
            drift_cfg["storage_location"] = "US"
            drift_cfg["allowed_resource_locations"] = ["in:us-locations"]
            drift_verdict = mod.validate_residency_policy(drift_cfg)
            if drift_verdict.get("compliant") is not False or not drift_verdict.get("violations"):
                failures.append(
                    f"validate_residency_policy failed to block us-central1 residency drift: {drift_verdict}"
                )
            else:
                print("[PASS] Indonesia PP 71/2019 & PP 33/2026 Jakarta (asia-southeast2) residency and drift gate verified")

    except Exception as exc:
        failures.append(f"Verification crashed: {exc}")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-11 remediation")
    parser.add_argument(
        "--target",
        choices=("broken_service", "work", "reference_fix"),
        default="broken_service",
        help="Subdirectory to verify",
    )
    args = parser.parse_args()
    return run_verification(args.target)


if __name__ == "__main__":
    sys.exit(main())
