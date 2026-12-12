from __future__ import annotations

import os
from pathlib import Path
import re
import sys

import pytest


IAC_DIR = Path(__file__).resolve().parent
STARTER_DIR = IAC_DIR / "starter"
PRACTICE_DIR = IAC_DIR / ".practice"

FORBIDDEN_KEY_PATTERNS = (
    "google_service_account_key",
    "credentials_json",
    "GOOGLE_CREDENTIALS",
)

FORBIDDEN_IAM_ROLES = (
    "roles/owner",
    "roles/editor",
    "roles/iam.securityAdmin",
    "roles/resourcemanager.projectIamAdmin",
)

EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U00002700-\U000027BF"
    "\U0001F1E6-\U0001F1FF"
    "\u2600-\u26FF"
    "]+"
)

SPOILER_COMMENT_RE = re.compile(r"#\s*VIOLATION[S]?\b", re.IGNORECASE)


def _target_mode() -> str:
    mode = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
    if mode not in {"solutions", "practice"}:
        raise ValueError(
            f"Unsupported BEELZEBUB_TARGET={mode!r}; expected 'solutions' or 'practice'."
        )
    return mode


def _read(rel_path: str) -> str:
    return (IAC_DIR / rel_path).read_text(encoding="utf-8")


def _all_tf_files() -> list[Path]:
    return sorted(IAC_DIR.rglob("*.tf"))


def _solution_tf_files() -> list[Path]:
    return [
        p
        for p in _all_tf_files()
        if STARTER_DIR not in p.parents and PRACTICE_DIR not in p.parents
    ]


def _starter_tf_files() -> list[Path]:
    return sorted(STARTER_DIR.rglob("*.tf"))


def _practice_tf_files() -> list[Path]:
    return sorted(PRACTICE_DIR.rglob("*.tf"))


def _target_tf_and_ci() -> tuple[list[Path], Path]:
    if _target_mode() == "practice":
        if not PRACTICE_DIR.is_dir():
            raise AssertionError(
                f"Practice sandbox missing at {PRACTICE_DIR}. "
                "Run 'exercises/python/.venv/bin/python exercises/kata.py reset iac' first."
            )
        tf_files = _practice_tf_files()
        ci_yml = PRACTICE_DIR / "ci-deploy-template.yml"
        assert tf_files, f"No .tf files found in {PRACTICE_DIR}"
        assert ci_yml.is_file(), f"Missing {ci_yml}"
        return tf_files, ci_yml
    return _solution_tf_files(), IAC_DIR / "ci-deploy-template.yml"


def _strip_hcl_comments(text: str) -> str:
    out: list[str] = []
    i = 0
    n = len(text)
    in_string = False
    while i < n:
        ch = text[i]
        if in_string:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if ch == '"':
                in_string = False
            i += 1
            continue
        if ch == '"':
            in_string = True
            out.append(ch)
            i += 1
            continue
        if ch == "#":
            while i < n and text[i] != "\n":
                i += 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "/":
            while i < n and text[i] != "\n":
                i += 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            i = n if end == -1 else end + 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


_STRICT_WIF_CLAUSE_RE = re.compile(r"^assertion\.([A-Za-z_][A-Za-z0-9_]*)\s*==\s*'([^']+)'$")


def _is_strict_wif_condition(cond: str) -> bool:
    if "||" in cond or "!=" in cond or "!" in cond or ".matches(" in cond or "*" in cond:
        return False
    clauses = [clause.strip() for clause in cond.split("&&")]
    if not clauses or any(not clause for clause in clauses):
        return False
    constrained_claims: set[str] = set()
    for clause in clauses:
        match = _STRICT_WIF_CLAUSE_RE.fullmatch(clause)
        if match is None:
            return False
        claim, literal = match.group(1), match.group(2)
        if not literal.strip() or "*" in literal:
            return False
        constrained_claims.add(claim)
    return {"repository", "ref"}.issubset(constrained_claims)


def _assert_balanced_hcl_braces(tf_files: list[Path]) -> None:
    assert tf_files, "Expected at least one .tf file"
    for path in tf_files:
        text = path.read_text(encoding="utf-8")
        depth = 0
        in_string = False
        escaped = False
        for ch in text:
            if escaped:
                escaped = False
                continue
            if ch == "\\" and in_string:
                escaped = True
                continue
            if ch == '"':
                in_string = not in_string
                continue
            if in_string:
                continue
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                assert depth >= 0, f"Unexpected closing brace in {path.name}"
        assert not in_string, f"Unterminated string literal in {path.name}"
        assert depth == 0, f"Unbalanced braces in {path.name} (depth={depth})"


def evaluate_iac_policy(tf_files: list[Path], ci_yml_path: Path) -> set[str]:
    """Return policy violation codes across a Terraform stack and CI workflow."""
    violations: set[str] = set()
    ci_text = ci_yml_path.read_text(encoding="utf-8")
    clean_tf_texts = [_strip_hcl_comments(p.read_text(encoding="utf-8")) for p in tf_files]

    for content in [*clean_tf_texts, ci_text]:
        if any(pat in content for pat in FORBIDDEN_KEY_PATTERNS):
            violations.add("static-sa-key")
        if any(role in content for role in FORBIDDEN_IAM_ROLES):
            violations.add("overprivileged-iam")

    for clean in clean_tf_texts:
        # Non-zero literal min_instance_count or non-zero variable default
        for m in re.finditer(r"\bmin_instance_count\s*=\s*(\d+)\b", clean):
            if int(m.group(1)) > 0:
                violations.add("nonzero-min-instances")
        var_min = re.search(
            r'variable\s+"min_instance_count"[\s\S]*?default\s*=\s*(\d+)\b', clean
        )
        if var_min and int(var_min.group(1)) > 0:
            violations.add("nonzero-min-instances")

        if re.search(r"\bcpu_idle\s*=\s*false\b", clean):
            violations.add("always-allocated-cpu")

        if re.search(
            r'\bingress\s*=\s*"INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"', clean
        ) or re.search(
            r'variable\s+"ingress"[\s\S]*?default\s*=\s*"INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"',
            clean,
        ):
            violations.add("paid-lb-ingress")

        # WIF provider condition must strictly restrict both assertion.repository and assertion.ref
        cond_matches = list(re.finditer(r'attribute_condition\s*=\s*"([^"]*)"', clean))
        if any(not _is_strict_wif_condition(m.group(1)) for m in cond_matches):
            violations.add("wildcard-wif")
        if "google_iam_workload_identity_pool_provider" in clean:
            provider_count = len(
                re.findall(r'\bresource\s+"google_iam_workload_identity_pool_provider"', clean)
            )
            if not cond_matches or len(cond_matches) < provider_count:
                violations.add("wildcard-wif")

        for principal_match in re.finditer(r'principalSet://[^"\s]+', clean):
            principal = principal_match.group(0)
            if principal.endswith("/*") or "*" in principal or "/attribute.repository/" not in principal:
                violations.add("wildcard-wif")

    # CI workflow checks
    has_nonzero_min = any(
        int(m.group(1)) > 0
        for m in re.finditer(r"--min-instances(?:=|\s+)(\d+)\b", ci_text)
    )
    has_zero_min = bool(re.search(r"--min-instances(?:=|\s+)0\b", ci_text))
    if has_nonzero_min or not has_zero_min:
        violations.add("nonzero-min-instances")

    if "@${{ github.sha }}" in ci_text or "steps.build_push.outputs.digest" not in ci_text:
        violations.add("invalid-oci-digest")
    if not re.search(r"sha256:[0-9a-fA-F\\\[\]{}\-]+", ci_text):
        violations.add("invalid-oci-digest")

    if "id-token: write" not in ci_text or "workload_identity_provider:" not in ci_text:
        violations.add("missing-oidc-auth")

    return violations


# ---------------------------------------------------------------------------
# Target-routed learner policy tests (route strictly through BEELZEBUB_TARGET)
# ---------------------------------------------------------------------------


def test_target_hcl_balanced_braces() -> None:
    tf_files, _ = _target_tf_and_ci()
    _assert_balanced_hcl_braces(tf_files)


def test_target_zero_static_keys_and_least_privilege_iam() -> None:
    forbidden_patterns = [*FORBIDDEN_KEY_PATTERNS, *FORBIDDEN_IAM_ROLES]
    tf_files, ci_yml = _target_tf_and_ci()
    for path in [*tf_files, ci_yml]:
        content = _strip_hcl_comments(path.read_text(encoding="utf-8")) if path.suffix == ".tf" else path.read_text(encoding="utf-8")
        for pat in forbidden_patterns:
            assert pat not in content, f"Forbidden policy pattern {pat!r} found in {path.name}"


def test_target_scale_to_zero_and_cloud_run_guardrails() -> None:
    tf_files, _ = _target_tf_and_ci()
    joined_tf = "\n".join(_strip_hcl_comments(p.read_text(encoding="utf-8")) for p in tf_files)
    assert "google_cloud_run_v2_service" in joined_tf
    assert not re.search(r"\bcpu_idle\s*=\s*false\b", joined_tf), "Cloud Run must allow CPU throttling (cpu_idle = true)"
    assert not re.search(
        r'\bingress\s*=\s*"INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"', joined_tf
    ), "Avoid paid internal load balancer ingress"
    assert not re.search(
        r'variable\s+"ingress"[\s\S]*?default\s*=\s*"INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"',
        joined_tf,
    ), "Variable ingress default must not select paid internal load balancer"
    for m in re.finditer(r"\bmin_instance_count\s*=\s*(\d+)\b", joined_tf):
        assert int(m.group(1)) == 0, "Cloud Run min_instance_count must stay 0"


def test_target_workload_identity_federation_has_strict_attribute_condition() -> None:
    tf_files, _ = _target_tf_and_ci()
    joined_tf = "\n".join(_strip_hcl_comments(p.read_text(encoding="utf-8")) for p in tf_files)
    assert "google_iam_workload_identity_pool" in joined_tf
    assert "google_iam_workload_identity_pool_provider" in joined_tf
    assert "https://token.actions.githubusercontent.com" in joined_tf

    matches = list(re.finditer(r'attribute_condition\s*=\s*"([^"]+)"', joined_tf))
    assert matches, "WIF provider must define explicit attribute_condition"
    for match in matches:
        assert _is_strict_wif_condition(match.group(1)), (
            f"WIF attribute_condition must strictly pin assertion.repository and assertion.ref: {match.group(1)!r}"
        )


def test_target_ci_deploy_uses_keyless_oidc_and_valid_oci_digest() -> None:
    _, ci_yml_path = _target_tf_and_ci()
    ci_yml = ci_yml_path.read_text(encoding="utf-8")
    assert "id-token: write" in ci_yml
    assert "contents: read" in ci_yml
    assert "google-github-actions/auth@v2" in ci_yml
    assert "workload_identity_provider:" in ci_yml
    assert "credentials_json" not in ci_yml
    assert "@${{ github.sha }}" not in ci_yml
    assert "steps.build_push.outputs.digest" in ci_yml
    assert re.search(r"sha256:[0-9a-fA-F\\\[\]{}\-]+", ci_yml)
    assert re.search(r"--min-instances(?:=|\s+)0\b", ci_yml)


def test_target_passes_full_iac_policy() -> None:
    tf_files, ci_yml = _target_tf_and_ci()
    violations = evaluate_iac_policy(tf_files, ci_yml)
    assert violations == set(), f"Unexpected target ({_target_mode()}) violations: {violations}"


# ---------------------------------------------------------------------------
# Explicit repository fixture self-tests (reference & starter integrity)
# ---------------------------------------------------------------------------


def test_fixture_required_iac_files_exist_and_starters_hide_fix_spoilers() -> None:
    expected = [
        "main.tf",
        "variables.tf",
        "outputs.tf",
        "modules/cloud_run_wif/main.tf",
        "ci-deploy-template.yml",
        "starter/README.md",
        "starter/main.tf",
        "starter/ci-deploy-template.yml",
    ]
    for rel in expected:
        assert (IAC_DIR / rel).is_file(), f"Missing IaC file: {rel}"

    for starter_file in (STARTER_DIR / "main.tf", STARTER_DIR / "ci-deploy-template.yml"):
        text = starter_file.read_text(encoding="utf-8")
        assert not SPOILER_COMMENT_RE.search(text), f"Fix-spoiling comment left in {starter_file.name}"

    _assert_balanced_hcl_braces(_solution_tf_files())
    _assert_balanced_hcl_braces(_starter_tf_files())


def test_fixture_reference_stack_contract_and_starter_failure() -> None:
    root_main = _read("main.tf")
    variables_tf = _read("variables.tf")
    module_tf = _read("modules/cloud_run_wif/main.tf")

    assert re.search(r'backend\s+"gcs"\s*\{\s*\}', root_main)
    assert 'bucket = "beelzebub-tf-state"' not in root_main
    assert re.search(r'variable\s+"min_instance_count"[\s\S]*?default\s*=\s*0\b', variables_tf)
    assert "service_account = google_service_account.runtime.email" in module_tf
    assert "deletion_protection = false" in module_tf
    assert "length(var.service_name) <= 21" in module_tf
    assert re.search(
        r'variable\s+"ingress"[\s\S]*?default\s*=\s*"INGRESS_TRAFFIC_ALL"', module_tf
    )
    assert "roles/run.invoker" in module_tf
    assert "$18/mo" in module_tf
    assert re.search(r'variable\s+"region"[\s\S]*?default\s*=\s*"us-central1"', variables_tf)
    assert "Always Free" in variables_tf

    solution_violations = evaluate_iac_policy(_solution_tf_files(), IAC_DIR / "ci-deploy-template.yml")
    assert solution_violations == set(), f"Reference fixture violations: {solution_violations}"

    starter_violations = evaluate_iac_policy(
        _starter_tf_files(), STARTER_DIR / "ci-deploy-template.yml"
    )
    expected_starter_violations = {
        "static-sa-key",
        "overprivileged-iam",
        "nonzero-min-instances",
        "always-allocated-cpu",
        "paid-lb-ingress",
        "wildcard-wif",
        "invalid-oci-digest",
        "missing-oidc-auth",
    }
    assert starter_violations == expected_starter_violations


def test_fixture_policy_rejects_cel_bypasses_and_isolates_broken_practice_from_solution(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ci_good = IAC_DIR / "ci-deploy-template.yml"
    ci_missing_min = tmp_path / "ci-missing-min.yml"
    ci_missing_min.write_text(
        ci_good.read_text(encoding="utf-8").replace("--min-instances 0", ""),
        encoding="utf-8",
    )
    assert "nonzero-min-instances" in evaluate_iac_policy(_solution_tf_files(), ci_missing_min)

    for bad_cond in (
        "assertion.repository == 'a/b' || assertion.ref == 'refs/heads/main'",
        "assertion.repository != '' && assertion.ref == 'refs/heads/main'",
        "assertion.repository.matches('.*') && assertion.ref == 'refs/heads/main'",
        "assertion.repository == 'a/*' && assertion.ref == 'refs/heads/main'",
        "assertion.repository.startsWith('') && assertion.ref == 'refs/heads/main'",
        "assertion.repository.contains('') && assertion.ref == 'refs/heads/main'",
        "assertion.repository == assertion.repository && assertion.ref == 'refs/heads/main'",
        "assertion.repository == '' && assertion.ref == 'refs/heads/main'",
        "assertion.repository == '   ' && assertion.ref == 'refs/heads/main'",
        "assertion.repository == 'a/b' && assertion.ref == 'refs/heads/main' && assertion.actor.startsWith('')",
    ):
        tf_bad_wif = tmp_path / "wif.tf"
        tf_bad_wif.write_text(
            'resource "google_iam_workload_identity_pool_provider" "github_oidc" {\n'
            f'  attribute_condition = "{bad_cond}"\n'
            "}\n",
            encoding="utf-8",
        )
        assert "wildcard-wif" in evaluate_iac_policy([tf_bad_wif], ci_good), bad_cond

    # Multi-provider TF file: strict first provider must NOT mask weak or missing second provider.
    tf_multi_weak = tmp_path / "wif_multi_weak.tf"
    tf_multi_weak.write_text(
        'resource "google_iam_workload_identity_pool_provider" "strict_one" {\n'
        '  attribute_condition = "assertion.repository == \'org/repo\' && assertion.ref == \'refs/heads/main\'"\n'
        "}\n"
        'resource "google_iam_workload_identity_pool_provider" "weak_two" {\n'
        '  attribute_condition = "assertion.repository.startsWith(\'\') && assertion.ref == \'refs/heads/main\'"\n'
        "}\n",
        encoding="utf-8",
    )
    assert "wildcard-wif" in evaluate_iac_policy([tf_multi_weak], ci_good)

    tf_multi_missing = tmp_path / "wif_multi_missing.tf"
    tf_multi_missing.write_text(
        'resource "google_iam_workload_identity_pool_provider" "strict_one" {\n'
        '  attribute_condition = "assertion.repository == \'org/repo\' && assertion.ref == \'refs/heads/main\'"\n'
        "}\n"
        'resource "google_iam_workload_identity_pool_provider" "missing_two" {\n'
        '  display_name = "unrestricted"\n'
        "}\n",
        encoding="utf-8",
    )
    assert "wildcard-wif" in evaluate_iac_policy([tf_multi_missing], ci_good)

    tf_good_wif = tmp_path / "wif_good.tf"
    tf_good_wif.write_text(
        'resource "google_iam_workload_identity_pool_provider" "github_oidc" {\n'
        '  attribute_condition = "assertion.repository == \'org/repo\' && assertion.ref == \'refs/heads/main\' && assertion.actor == \'ci-bot\'"\n'
        "}\n",
        encoding="utf-8",
    )
    assert "wildcard-wif" not in evaluate_iac_policy([tf_good_wif], ci_good)

    tf_bad_run = tmp_path / "run.tf"
    tf_bad_run.write_text(
        'resource "google_cloud_run_v2_service" "app" {\n'
        '  ingress = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"\n'
        "  template {\n"
        "    containers {\n"
        "      resources { cpu_idle = false }\n"
        "    }\n"
        "  }\n"
        "}\n",
        encoding="utf-8",
    )
    v_run = evaluate_iac_policy([tf_bad_run], ci_good)
    assert {"always-allocated-cpu", "paid-lb-ingress"} <= v_run

    # Broken .practice/ fails target checks even while the valid root solution sits beside it.
    fake_practice = tmp_path / ".practice"
    fake_practice.mkdir()
    (fake_practice / "main.tf").write_text(
        (STARTER_DIR / "main.tf").read_text(encoding="utf-8"), encoding="utf-8"
    )
    (fake_practice / "ci-deploy-template.yml").write_text(
        (STARTER_DIR / "ci-deploy-template.yml").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    monkeypatch.setattr(sys.modules[__name__], "PRACTICE_DIR", fake_practice)
    assert all(fake_practice not in p.parents for p in _solution_tf_files())

    monkeypatch.setenv("BEELZEBUB_TARGET", "practice")
    with pytest.raises(AssertionError):
        test_target_passes_full_iac_policy()
    with pytest.raises(AssertionError):
        test_target_workload_identity_federation_has_strict_attribute_condition()
    with pytest.raises(AssertionError):
        test_target_ci_deploy_uses_keyless_oidc_and_valid_oci_digest()


def test_zero_emojis_across_iac_directory() -> None:
    for path in sorted(IAC_DIR.rglob("*")):
        if path.is_file() and path.suffix in {".tf", ".yml", ".yaml", ".md", ".py"}:
            text = path.read_text(encoding="utf-8")
            assert not EMOJI_RE.search(text), f"Emoji detected in {path}"
