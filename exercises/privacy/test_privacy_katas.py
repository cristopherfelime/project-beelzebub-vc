from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType

import pytest


def _load_module(unique_name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(unique_name, file_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[unique_name] = module
    spec.loader.exec_module(module)
    return module


_BASE_DIR = Path(__file__).resolve().parent
_TARGET = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
if _TARGET not in {"solutions", "practice"}:
    raise ValueError(f"Unsupported BEELZEBUB_TARGET={_TARGET!r}; expected 'solutions' or 'practice'.")

starter_katas = _load_module("_beelzebub_privacy_starter", _BASE_DIR / "starter" / "katas.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "katas.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. Run: exercises/python/.venv/bin/python exercises/kata.py reset privacy"
        )
    solutions = _load_module("_beelzebub_privacy_practice", _target_path)
else:
    solutions = _load_module("_beelzebub_privacy_solutions", _BASE_DIR / "solutions" / "katas.py")


# ---------------------------------------------------------------------------
# Kata 1: scrub_sea_pii
# ---------------------------------------------------------------------------
def test_kata_01_scrub_sea_pii_precedence_pan_iin_before_nik() -> None:
    # 3578011508920009 (JCB 35xx) and 5171011508920005 (Mastercard 51xx) pass BOTH
    # ISO/IEC 7812 IIN + Luhn AND NIK structure -> strict precedence classifies as [REDACTED_PAN].
    # 3171011508920018 (Jakarta 31xx) passes Luhn but is NOT a payment card IIN -> [REDACTED_ID_NIK].
    # 1234567890123452 passes Luhn but is neither a payment card IIN nor a valid NIK -> untouched.
    text = (
        "card=4532-0151-1283-0366 spaced=4111 1111 1111 1111 "
        "jcb_overlap=3578011508920009 mc_overlap=5171011508920005 "
        "jakarta_luhn_nik=3171011508920018 non_iin_ref=1234567890123452."
    )
    out = solutions.scrub_sea_pii(text)
    assert out == (
        "card=[REDACTED_PAN] spaced=[REDACTED_PAN] "
        "jcb_overlap=[REDACTED_PAN] mc_overlap=[REDACTED_PAN] "
        "jakarta_luhn_nik=[REDACTED_ID_NIK] non_iin_ref=1234567890123452."
    )


def test_kata_01_scrub_sea_pii_indonesian_nik_bps_provinces_and_calendar() -> None:
    # Valid: Jakarta male, Bandung female (+40), leap-year Feb 29 female (69/02/92), Papua Selatan split (93)
    text = (
        "NIK is 3171011508920001. female_nik=3273015508920002 "
        "leap_female=3171016902920001 papua_split=9371011508920001 "
        "npwp=09.254.294.3-407.000."
    )
    out = solutions.scrub_sea_pii(text)
    assert out == (
        "NIK is [REDACTED_ID_NIK]. female_nik=[REDACTED_ID_NIK] "
        "leap_female=[REDACTED_ID_NIK] papua_split=[REDACTED_ID_NIK] "
        "npwp=[REDACTED_ID_NPWP]."
    )

    # Invalid BPS province (25), invalid Feb 31 (71/02/95), invalid non-leap Feb 29 (69/02/95)
    invalid = (
        "bad_prov=2571011508920001 bad_feb31=3171017102950001 "
        "bad_nonleap_feb29=3171016902950001"
    )
    assert solutions.scrub_sea_pii(invalid) == invalid


def test_kata_01_scrub_sea_pii_mykad_email_and_phones() -> None:
    text = (
        "mykad_h=900101-14-5678 mykad_plain=951231081234 "
        "email=siti08123456789@fintech.co.id numeric_email=3171011508920001@fintech.co.id "
        "dotted_email=3171011508920001.ops@fintech.co.id "
        "id_phone=+62 812-3456-7890 my_phone=+60 12-345 6789 sg_phone=+65 9123 4567 "
        "local_id=0812-3456-7890 local_plain=081215145678 my_mobile=011205145678 "
        "my_noplus=601205145678."
    )
    out = solutions.scrub_sea_pii(text)
    assert "mykad_h=[REDACTED_MYKAD]" in out
    assert "mykad_plain=[REDACTED_MYKAD]" in out
    assert "email=[REDACTED_EMAIL]" in out
    assert "numeric_email=[REDACTED_EMAIL]" in out
    assert "dotted_email=[REDACTED_EMAIL]" in out
    assert "id_phone=[REDACTED_PHONE]" in out
    assert "my_phone=[REDACTED_PHONE]" in out
    assert "sg_phone=[REDACTED_PHONE]" in out
    assert "local_id=[REDACTED_PHONE]" in out
    assert "local_plain=[REDACTED_PHONE]" in out
    assert "my_mobile=[REDACTED_PHONE]" in out
    assert "my_noplus=[REDACTED_MYKAD]" not in out


def test_kata_01_scrub_sea_pii_preserves_order_ids_dates_and_non_luhn_codes() -> None:
    text = (
        "order=ORD-2026-00012345 inv=INV-3171011508920001 "
        "date=2027-01-16 ref=9988776655443322 bad_nik=3171017208920001 "
        "bad_mykad=901345-00-1234 bad_mykad_pb=900101-73-1234"
    )
    assert solutions.scrub_sea_pii(text) == text


# ---------------------------------------------------------------------------
# Kata 2: CryptoShredVault
# ---------------------------------------------------------------------------
def test_kata_02_crypto_shred_vault_roundtrip_and_semantic_security() -> None:
    vault = solutions.CryptoShredVault()
    payload = {
        "name": "Budi Santoso",
        "nik": "3171011508920001",
        "email": "budi@example.co.id",
        "balance_idr": 1_500_000,
    }
    vault.put_record("subj-budi", "rec-001", payload)
    vault.put_record("subj-budi", "rec-002", payload)

    assert vault.read_record("subj-budi", "rec-001") == payload
    ct1 = vault.stored_ciphertext("rec-001")
    ct2 = vault.stored_ciphertext("rec-002")
    assert isinstance(ct1, bytes) and len(ct1) > 48
    assert ct1 != ct2  # random nonces prevent identical plaintext -> identical ciphertext
    assert b"Budi" not in ct1
    assert b"3171011508920001" not in ct1
    assert b"budi@example.co.id" not in ct1


def test_kata_02_crypto_shred_vault_shredding_and_isolation() -> None:
    vault = solutions.CryptoShredVault()
    vault.put_record("subj-a", "lake-row-1", {"nik": "3171011508920001", "tier": "gold"})
    vault.put_record("subj-b", "lake-row-2", {"mykad": "900101-14-5678", "tier": "silver"})

    ct_before = vault.stored_ciphertext("lake-row-1")
    assert vault.shred_subject("subj-a") is True
    assert vault.shred_subject("subj-a") is False  # idempotent
    assert vault.shred_subject("subj-unknown") is False

    # Immutable ciphertext stays intact on lakehouse/backup storage, with zero raw PII
    ct_after = vault.stored_ciphertext("lake-row-1")
    assert ct_after == ct_before
    assert b"3171011508920001" not in ct_after

    # Reading or writing under shredded subject raises SubjectKeyShreddedError
    with pytest.raises(solutions.SubjectKeyShreddedError):
        vault.read_record("subj-a", "lake-row-1")
    with pytest.raises(solutions.SubjectKeyShreddedError):
        vault.put_record("subj-a", "lake-row-3", {"new": "data"})

    # Shredded subject attempting to read another subject's live record MUST raise PermissionError
    with pytest.raises(PermissionError):
        vault.read_record("subj-a", "lake-row-2")

    # Subject B remains completely unaffected
    assert vault.read_record("subj-b", "lake-row-2") == {"mykad": "900101-14-5678", "tier": "silver"}


def test_kata_02_crypto_shred_vault_acl_and_tamper_detection() -> None:
    vault = solutions.CryptoShredVault()
    vault.put_record("subj-owner", "rec-sec", {"secret": "my-kyc-doc"})

    with pytest.raises(PermissionError):
        vault.read_record("subj-intruder", "rec-sec")

    # Length-prefixed AAD framing prevents delimiter collisions like ("a:b", "c") vs ("a", "b:c")
    vault.put_record("a:b", "c", {"v": 1})
    vault.put_record("a", "b:c", {"v": 2})
    assert vault.read_record("a:b", "c") == {"v": 1}
    assert vault.read_record("a", "b:c") == {"v": 2}

    # Public tamper helper verifies authenticated decryption rejects bit flips
    vault.corrupt_ciphertext_for_test("rec-sec")
    with pytest.raises(ValueError, match="authentication"):
        vault.read_record("subj-owner", "rec-sec")

    with pytest.raises(KeyError):
        vault.corrupt_ciphertext_for_test("rec-missing")


# ---------------------------------------------------------------------------
# Kata 3: evaluate_cross_border_transfer
# ---------------------------------------------------------------------------
def test_kata_03_indonesia_uu_pdp_pp33_pp71_and_ojk_rules() -> None:
    # PP 71/2019 PSE public domestic mandate: cross-border MUST block
    pub_blocked = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="id-uu-pdp",
        target_region="us-central1",
        sector="public",
        data_sensitivity="general",
        has_adequacy_or_scc=True,
        has_explicit_consent=True,
        has_dpia_and_tia=True,
    )
    assert pub_blocked["allowed"] is False
    assert pub_blocked["decision"] == "block"
    assert any("asia-southeast2" in v for v in pub_blocked["violations"])

    # PP 71/2019 PSE public hosted in Jakarta (asia-southeast2): allowed
    pub_domestic = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="id-uu-pdp",
        target_region="asia-southeast2",
        sector="public",
        data_sensitivity="specific",
        has_adequacy_or_scc=False,
        has_explicit_consent=False,
        has_dpia_and_tia=False,
    )
    assert pub_domestic["allowed"] is True
    assert pub_domestic["is_domestic"] is True

    # OJK/BI fintech cross-border requires adequacy/SCC + DPIA/TIA and emits conditional safeguards
    fintech_ok = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="id-uu-pdp",
        target_region="asia-southeast1",
        sector="fintech",
        data_sensitivity="financial",
        has_adequacy_or_scc=True,
        has_explicit_consent=False,
        has_dpia_and_tia=True,
    )
    assert fintech_ok["allowed"] is True
    assert fintech_ok["decision"] == "allow-with-conditions"
    assert any("OJK/BI" in s for s in fintech_ok["required_safeguards"])

    fintech_no_tia = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="id-uu-pdp",
        target_region="asia-southeast1",
        sector="fintech",
        data_sensitivity="financial",
        has_adequacy_or_scc=True,
        has_explicit_consent=True,
        has_dpia_and_tia=False,
    )
    assert fintech_no_tia["allowed"] is False

    # Private general fallback explicit consent (UU PDP Art. 56(4))
    private_consent = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="id-uu-pdp",
        target_region="europe-west1",
        sector="private",
        data_sensitivity="general",
        has_adequacy_or_scc=False,
        has_explicit_consent=True,
        has_dpia_and_tia=False,
    )
    assert private_consent["allowed"] is True
    assert private_consent["legal_basis"] == "explicit-consent"


def test_kata_03_my_pdpa_2024_eu_gdpr_sg_pdpa_us_ccpa_and_hipaa_overlay() -> None:
    # MY PDPA 2024: biometric eKYC without explicit consent MUST block
    my_bio_blocked = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="my-pdpa-2024",
        target_region="asia-southeast1",
        sector="fintech",
        data_sensitivity="biometric",
        has_adequacy_or_scc=True,
        has_explicit_consent=False,
        has_dpia_and_tia=True,
    )
    assert my_bio_blocked["allowed"] is False
    assert any("biometric" in v.lower() for v in my_bio_blocked["violations"])

    my_bio_allowed = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="my-pdpa-2024",
        target_region="asia-southeast1",
        sector="fintech",
        data_sensitivity="biometric",
        has_adequacy_or_scc=True,
        has_explicit_consent=True,
        has_dpia_and_tia=True,
    )
    assert my_bio_allowed["allowed"] is True

    # EU GDPR: GCP EEA region (europe-west1) is domestic; non-EEA (europe-west2 UK / us-central1) requires SCC + TIA
    eu_gcp_domestic = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="eu-gdpr",
        target_region="europe-west1",
        sector="private",
        data_sensitivity="general",
        has_adequacy_or_scc=False,
        has_explicit_consent=False,
        has_dpia_and_tia=False,
    )
    assert eu_gcp_domestic["is_domestic"] is True
    assert eu_gcp_domestic["allowed"] is True
    assert eu_gcp_domestic["decision"] == "allow"

    eu_uk_non_eea = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="eu-gdpr",
        target_region="europe-west2",
        sector="private",
        data_sensitivity="general",
        has_adequacy_or_scc=False,
        has_explicit_consent=False,
        has_dpia_and_tia=False,
    )
    assert eu_uk_non_eea["is_domestic"] is False
    assert eu_uk_non_eea["allowed"] is False

    eu_no_tia = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="eu-gdpr",
        target_region="us-central1",
        sector="private",
        data_sensitivity="general",
        has_adequacy_or_scc=True,
        has_explicit_consent=False,
        has_dpia_and_tia=False,
    )
    assert eu_no_tia["allowed"] is False

    eu_ok = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="eu-gdpr",
        target_region="us-central1",
        sector="private",
        data_sensitivity="general",
        has_adequacy_or_scc=True,
        has_explicit_consent=False,
        has_dpia_and_tia=True,
    )
    assert eu_ok["allowed"] is True

    # SG PDPA domestic & cross-border
    sg_ok = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="sg-pdpa",
        target_region="us-west1",
        sector="private",
        data_sensitivity="general",
        has_adequacy_or_scc=True,
        has_explicit_consent=False,
        has_dpia_and_tia=False,
    )
    assert sg_ok["allowed"] is True

    # US CCPA/CPRA biometric requires opt-in consent + DPIA
    us_bio_blocked = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="us-ccpa-cpra",
        target_region="us-central1",
        sector="private",
        data_sensitivity="biometric",
        has_adequacy_or_scc=True,
        has_explicit_consent=False,
        has_dpia_and_tia=True,
    )
    assert us_bio_blocked["allowed"] is False

    # Healthcare sector triggers cross-cutting HIPAA PHI overlay (BAA + 45 CFR 164)
    us_health = solutions.evaluate_cross_border_transfer(
        source_jurisdiction="us-ccpa-cpra",
        target_region="us-central1",
        sector="healthcare",
        data_sensitivity="general",
        has_adequacy_or_scc=True,
        has_explicit_consent=True,
        has_dpia_and_tia=False,
    )
    assert us_health["allowed"] is True
    assert us_health["decision"] == "allow-with-conditions"
    assert any("HIPAA" in c for c in us_health["citations"])
    assert any("BAA" in s for s in us_health["required_safeguards"])

    with pytest.raises(ValueError):
        solutions.evaluate_cross_border_transfer(
            source_jurisdiction="unknown-law",
            target_region="us-central1",
            sector="private",
            data_sensitivity="general",
            has_adequacy_or_scc=True,
            has_explicit_consent=True,
            has_dpia_and_tia=True,
        )


# ---------------------------------------------------------------------------
# Kata 4: triage_breach_deadlines
# ---------------------------------------------------------------------------
def test_kata_04_triage_breach_deadlines_status_bands_and_processor_liability() -> None:
    # 52h elapsed -> 20h left for 72h regimes (critical), 1388h left for US HIPAA (action-required)
    res_crit = solutions.triage_breach_deadlines(
        jurisdictions=["id-uu-pdp", "my-pdpa-2024", "eu-gdpr", "sg-pdpa", "us-hipaa"],
        hours_since_discovery=52.0,
        encrypted_with_safe_key=False,
        is_processor=True,
    )
    assert res_crit["overall_status"] == "critical"
    assert res_crit["min_hours_remaining"] == pytest.approx(20.0)
    assert res_crit["per_jurisdiction"]["id-uu-pdp"]["status"] == "critical"
    assert res_crit["per_jurisdiction"]["id-uu-pdp"]["regulator_deadline_hours"] == 72.0
    assert res_crit["per_jurisdiction"]["my-pdpa-2024"]["direct_processor_liability"] is True
    assert res_crit["per_jurisdiction"]["my-pdpa-2024"]["notify_controller"] is True
    assert res_crit["per_jurisdiction"]["my-pdpa-2024"]["notify_regulator"] is False
    assert "my-pdpa-2024" in res_crit["direct_processor_liability_jurisdictions"]
    assert res_crit["per_jurisdiction"]["us-hipaa"]["regulator_deadline_hours"] == 1440.0
    assert res_crit["per_jurisdiction"]["us-hipaa"]["status"] == "action-required"
    assert res_crit["per_jurisdiction"]["sg-pdpa"]["notify_controller"] is True

    # 80h elapsed -> 72h regimes overdue (-8.0h)
    res_overdue = solutions.triage_breach_deadlines(
        jurisdictions=["id-uu-pdp", "us-hipaa"],
        hours_since_discovery=80.0,
        encrypted_with_safe_key=False,
        is_processor=False,
    )
    assert res_overdue["overall_status"] == "overdue"
    assert res_overdue["strictest_jurisdiction"] == "id-uu-pdp"
    assert res_overdue["per_jurisdiction"]["id-uu-pdp"]["status"] == "overdue"
    assert res_overdue["per_jurisdiction"]["id-uu-pdp"]["hours_remaining"] == pytest.approx(-8.0)
    assert res_overdue["per_jurisdiction"]["id-uu-pdp"]["notify_regulator"] is True
    assert res_overdue["per_jurisdiction"]["id-uu-pdp"]["notify_subjects"] is True


def test_kata_04_triage_breach_deadlines_encrypted_safe_harbor_and_validation() -> None:
    # Safe-harbor regimes return exempt-encrypted with min_hours_remaining=None
    res_safe = solutions.triage_breach_deadlines(
        jurisdictions=["eu-gdpr", "my-pdpa-2024", "sg-pdpa", "us-hipaa"],
        hours_since_discovery=90.0,
        encrypted_with_safe_key=True,
        is_processor=False,
    )
    assert res_safe["overall_status"] == "exempt-encrypted"
    assert res_safe["min_hours_remaining"] is None
    assert res_safe["strictest_jurisdiction"] is None
    for info in res_safe["per_jurisdiction"].values():
        assert info["status"] == "exempt-encrypted"
        assert info["notify_regulator"] is False
        assert info["notify_subjects"] is False

    # ID UU PDP / PP 33/2026: encryption mitigates harm (notify_subjects=False) but does NOT
    # grant a blanket HIPAA-style regulator opt-out (precautionary 72h filing still tracked)
    res_id_enc = solutions.triage_breach_deadlines(
        jurisdictions=["id-uu-pdp", "us-hipaa"],
        hours_since_discovery=52.0,
        encrypted_with_safe_key=True,
        is_processor=False,
    )
    assert res_id_enc["per_jurisdiction"]["us-hipaa"]["status"] == "exempt-encrypted"
    assert res_id_enc["per_jurisdiction"]["id-uu-pdp"]["status"] == "critical"
    assert res_id_enc["per_jurisdiction"]["id-uu-pdp"]["notify_regulator"] is True
    assert res_id_enc["per_jurisdiction"]["id-uu-pdp"]["notify_subjects"] is False
    assert res_id_enc["overall_status"] == "critical"
    assert res_id_enc["strictest_jurisdiction"] == "id-uu-pdp"
    assert res_id_enc["min_hours_remaining"] == pytest.approx(20.0)

    with pytest.raises(ValueError):
        solutions.triage_breach_deadlines([], 10.0, False, False)
    with pytest.raises(ValueError):
        solutions.triage_breach_deadlines(["id-uu-pdp"], -1.0, False, False)
    with pytest.raises(ValueError):
        solutions.triage_breach_deadlines(["id-uu-pdp"], float("nan"), False, False)
    with pytest.raises(ValueError):
        solutions.triage_breach_deadlines(["id-uu-pdp"], float("inf"), False, False)
    with pytest.raises(ValueError):
        solutions.triage_breach_deadlines(["unknown-law"], 5.0, False, False)


# ---------------------------------------------------------------------------
# Kata 5: plan_dsar_erasure
# ---------------------------------------------------------------------------
def test_kata_05_plan_dsar_erasure_full_and_tax_retention_split() -> None:
    all_stores = [
        "immutable-backups",
        "iceberg-lakehouse",
        "kafka-stream",
        "oltp-postgres",
        "rag-vector-db",
    ]
    full_plan = solutions.plan_dsar_erasure(
        subject_id="usr-9921",
        stores=all_stores,
        has_tax_retention_hold=False,
    )
    assert full_plan["overall_strategy"] == "full-erasure"
    assert full_plan["requires_kms_crypto_shred"] is True
    assert full_plan["requires_kafka_tombstones"] is True
    assert full_plan["requires_rag_acl_revoke"] is True
    # Deterministic execution order: RAG ACL revoke first, immutable backups last
    ordered_names = [s["store"] for s in full_plan["steps"]]
    assert ordered_names == [
        "rag-vector-db",
        "oltp-postgres",
        "kafka-stream",
        "iceberg-lakehouse",
        "immutable-backups",
    ]
    assert full_plan["store_actions"]["oltp-postgres"]["action"] == "hard-delete-and-tombstone"
    assert full_plan["store_actions"]["iceberg-lakehouse"]["uses_crypto_shredding"] is True
    assert full_plan["store_actions"]["immutable-backups"]["uses_crypto_shredding"] is True
    assert full_plan["store_actions"]["kafka-stream"]["emits_tombstone"] is True
    assert full_plan["store_actions"]["rag-vector-db"]["revokes_acl"] is True

    # With tax retention hold: pseudonymized retention split across OLTP & Lakehouse
    hold_plan = solutions.plan_dsar_erasure(
        subject_id="usr-9921",
        stores=list(reversed(all_stores)),
        has_tax_retention_hold=True,
    )
    assert hold_plan["overall_strategy"] == "pseudonymized-retention-split"
    assert [s["store"] for s in hold_plan["steps"]] == ordered_names
    assert hold_plan["store_actions"]["oltp-postgres"]["action"] == "pseudonymize-and-split-retention"
    assert hold_plan["store_actions"]["oltp-postgres"]["retention_split"] is True
    assert hold_plan["store_actions"]["iceberg-lakehouse"]["uses_crypto_shredding"] is True
    assert hold_plan["store_actions"]["iceberg-lakehouse"]["retention_split"] is True

    with pytest.raises(ValueError):
        solutions.plan_dsar_erasure("", ["oltp-postgres"], False)
    with pytest.raises(ValueError):
        solutions.plan_dsar_erasure("usr-1", ["redis-unknown"], False)


# ---------------------------------------------------------------------------
# Kata 6: validate_dpia_and_consent
# ---------------------------------------------------------------------------
def test_kata_06_validate_dpia_and_consent_purpose_limitation_and_triggers() -> None:
    # Undeclared purpose -> blocked regardless of low volume
    blocked = solutions.validate_dpia_and_consent(
        processing_purpose="targeted_ads",
        granted_purposes={"order_fulfillment", "fraud_detection"},
        uses_biometric_ekyc=False,
        uses_automated_ai_scoring=False,
        affects_minors=False,
        record_count=500,
    )
    assert blocked["purpose_allowed"] is False
    assert blocked["can_proceed"] is False
    assert blocked["risk_level"] == "blocked"
    assert "purpose-limitation-violation" in blocked["violations"]
    assert blocked["dpia_required"] is False

    # Benign consented purpose below large-scale threshold
    low_risk = solutions.validate_dpia_and_consent(
        processing_purpose="order_fulfillment",
        granted_purposes={"order_fulfillment"},
        uses_biometric_ekyc=False,
        uses_automated_ai_scoring=False,
        affects_minors=False,
        record_count=10_000,
    )
    assert low_risk["can_proceed"] is True
    assert low_risk["dpia_required"] is False
    assert low_risk["eu_ai_act_high_risk"] is False
    assert low_risk["risk_level"] == "low"

    # Biometric eKYC + automated AI credit scoring + minors + large scale
    high_risk = solutions.validate_dpia_and_consent(
        processing_purpose="ekyc_credit_onboarding",
        granted_purposes={"ekyc_credit_onboarding"},
        uses_biometric_ekyc=True,
        uses_automated_ai_scoring=True,
        affects_minors=True,
        record_count=250_000,
    )
    assert high_risk["can_proceed"] is True
    assert high_risk["dpia_required"] is True
    assert high_risk["dpo_signoff_required"] is True
    assert high_risk["eu_ai_act_high_risk"] is True
    assert high_risk["risk_level"] == "high"
    assert set(high_risk["dpia_triggers"]) == {
        "biometric-ekyc",
        "automated-ai-scoring",
        "minors-vulnerable-subjects",
        "large-scale-processing",
    }
    assert set(high_risk["applicable_frameworks"]) == {
        "id-pp-33-2026",
        "my-pdpa-2024",
        "eu-gdpr-art-35",
        "eu-ai-act-high-risk",
    }

    with pytest.raises(ValueError):
        solutions.validate_dpia_and_consent("", {"a"}, False, False, False, 10)
    with pytest.raises(ValueError):
        solutions.validate_dpia_and_consent("a", {"a"}, False, False, False, -5)


@pytest.mark.skipif(_TARGET == "practice", reason="Starter stub check runs only against default solutions target")
def test_all_6_starter_katas_raise_not_implemented() -> None:
    with pytest.raises(NotImplementedError):
        starter_katas.scrub_sea_pii("test")
    with pytest.raises(NotImplementedError):
        starter_katas.CryptoShredVault()
    with pytest.raises(NotImplementedError):
        starter_katas.evaluate_cross_border_transfer(
            "id-uu-pdp", "asia-southeast2", "private", "general", True, True, True
        )
    with pytest.raises(NotImplementedError):
        starter_katas.triage_breach_deadlines(["id-uu-pdp"], 10.0, False, False)
    with pytest.raises(NotImplementedError):
        starter_katas.plan_dsar_erasure("usr-1", ["oltp-postgres"], False)
    with pytest.raises(NotImplementedError):
        starter_katas.validate_dpia_and_consent("a", {"a"}, False, False, False, 10)
