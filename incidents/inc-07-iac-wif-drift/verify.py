#!/usr/bin/env python3
"""Verification harness for INC-07: IaC FinOps drift, WIF OIDC guardrails & OCI digest."""

from __future__ import annotations

import argparse
import ast
import re
import sys
from pathlib import Path

INCIDENT_DIR = Path(__file__).resolve().parent


def _strip_hcl_comments(text: str) -> str:
    # Remove /* ... */ block comments and # / // line comments outside string literals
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


def _strip_yaml_comments(text: str) -> str:
    cleaned_lines: list[str] = []
    for line in text.splitlines():
        in_single = False
        in_double = False
        cut = len(line)
        for idx, ch in enumerate(line):
            if ch == "'" and not in_double:
                in_single = not in_single
            elif ch == '"' and not in_single:
                in_double = not in_double
            elif ch == "#" and not in_single and not in_double:
                cut = idx
                break
        cleaned_lines.append(line[:cut].rstrip())
    return "\n".join(cleaned_lines)


def _check_balanced_hcl(text: str) -> str | None:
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
            if depth < 0:
                return "Unexpected closing brace '}' in main.tf"
    if in_string:
        return "Unterminated string literal in main.tf"
    if depth != 0:
        return f"Unbalanced braces in main.tf (depth={depth})"
    return None


def _eval_wif_condition(condition: str, repo: str, ref: str) -> bool | None:
    """Safely evaluate restricted CEL equality conjunction for WIF attribute_condition."""
    normalized = condition.replace("${local.github_repository}", "beelzebub-org/ingest-api")
    normalized = normalized.replace("${var.github_org}/${var.github_repo}", "beelzebub-org/ingest-api")
    normalized = normalized.replace("${var.github_branch}", "refs/heads/main")
    if ".matches(" in normalized or "||" in normalized or "!=" in normalized or "true" == normalized.strip().lower():
        return None

    py_expr = normalized.replace("&&", " and ")
    py_expr = re.sub(r"\bassertion\.repository\b", "assertion_repository", py_expr)
    py_expr = re.sub(r"\bassertion\.ref\b", "assertion_ref", py_expr)
    try:
        tree = ast.parse(py_expr, mode="eval")
    except SyntaxError:
        return None

    env = {"assertion_repository": repo, "assertion_ref": ref}

    def _eval_node(node: ast.AST) -> object:
        if isinstance(node, ast.Expression):
            return _eval_node(node.body)
        if isinstance(node, ast.BoolOp) and isinstance(node.op, ast.And):
            return all(bool(_eval_node(v)) for v in node.values)
        if isinstance(node, ast.Compare) and len(node.ops) == 1 and len(node.comparators) == 1:
            if not isinstance(node.ops[0], ast.Eq):
                raise ValueError("Unsupported operator")
            return _eval_node(node.left) == _eval_node(node.comparators[0])
        if isinstance(node, ast.Name) and node.id in env:
            return env[node.id]
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            return node.value
        raise ValueError("Unsupported AST node")

    try:
        result = _eval_node(tree)
        return bool(result)
    except ValueError:
        return None


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []
    tf_path = target_dir / "main.tf"
    ci_path = target_dir / "ci-deploy.yml"

    if not tf_path.is_file():
        failures.append(f"Missing Terraform manifest: {tf_path}")
    if not ci_path.is_file():
        failures.append(f"Missing CI workflow: {ci_path}")
    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1

    tf_clean = _strip_hcl_comments(tf_path.read_text(encoding="utf-8"))
    ci_clean = _strip_yaml_comments(ci_path.read_text(encoding="utf-8"))

    # 1. HCL syntax balance
    balance_err = _check_balanced_hcl(tf_clean)
    if balance_err:
        failures.append(balance_err)
    else:
        print("[PASS] Terraform HCL braces and string literals are balanced")

    # 2. Cloud Run FinOps & Ingress drift checks
    if 'resource "google_cloud_run_v2_service" "app"' not in tf_clean:
        failures.append("Missing google_cloud_run_v2_service.app resource")
    else:
        if "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER" in tf_clean:
            failures.append(
                "Cloud Run ingress still uses INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER ($18/mo drift)"
            )
        elif not re.search(r'ingress\s*=\s*"INGRESS_TRAFFIC_ALL"', tf_clean):
            failures.append('Cloud Run service must set ingress = "INGRESS_TRAFFIC_ALL"')
        else:
            print('[PASS] Cloud Run ingress set to "INGRESS_TRAFFIC_ALL"')

        min_counts = [int(m.group(1)) for m in re.finditer(r"\bmin_instance_count\s*=\s*(\d+)\b", tf_clean)]
        nonzero_mins = [val for val in min_counts if val > 0]
        if nonzero_mins or 0 not in min_counts:
            failures.append(
                f"Cloud Run scaling must enforce min_instance_count = 0 with no non-zero settings (found {min_counts or 'none'})"
            )
        else:
            print("[PASS] Cloud Run min_instance_count = 0 (scale-to-zero) verified")

        if re.search(r"\bcpu_idle\s*=\s*false\b", tf_clean) or not re.search(r"\bcpu_idle\s*=\s*true\b", tf_clean):
            failures.append("Cloud Run container resources must enforce cpu_idle = true")
        else:
            print("[PASS] Cloud Run cpu_idle = true verified")

    # 3. Workload Identity Federation strict claim guardrails
    if "https://token.actions.githubusercontent.com" not in tf_clean:
        failures.append("WIF OIDC issuer_uri must be https://token.actions.githubusercontent.com")

    cond_match = re.search(r'attribute_condition\s*=\s*"([^"]+)"', tf_clean)
    if cond_match is None:
        failures.append("WIF provider missing attribute_condition")
    else:
        cond = cond_match.group(1)
        trusted_ok = _eval_wif_condition(cond, "beelzebub-org/ingest-api", "refs/heads/main")
        fork_ok = _eval_wif_condition(cond, "external-fork/ingest-api", "refs/heads/main")
        branch_ok = _eval_wif_condition(cond, "beelzebub-org/ingest-api", "refs/heads/feature")
        if (
            "assertion.repository" not in cond
            or "assertion.ref" not in cond
            or trusted_ok is not True
            or fork_ok is not False
            or branch_ok is not False
        ):
            failures.append(
                f"WIF attribute_condition is overly permissive or incomplete: {cond!r}"
            )
        else:
            print("[PASS] WIF attribute_condition rejects external forks and non-main branches")

    principals = [m.group(0) for m in re.finditer(r'principalSet://[^"\s]+', tf_clean)]
    if not principals:
        failures.append("Missing principalSet:// WIF binding on deployer service account")
    else:
        bad_principals = [
            p
            for p in principals
            if "*" in p or p.endswith("/*") or "/attribute.repository/" not in p or p.rstrip("/").endswith("/attribute.repository")
        ]
        if bad_principals:
            failures.append(
                f"WIF principalSet must scope strictly to /attribute.repository/<repo> without wildcards, got {bad_principals!r}"
            )
        else:
            print("[PASS] WIF IAM principalSet scoped to repository attribute")

    # 4. Zero static SA keys & least-privilege IAM
    forbidden = (
        "google_service_account_key",
        "credentials_json",
        "GOOGLE_CREDENTIALS",
        "GCP_SA_KEY",
        "roles/owner",
        "roles/editor",
        "roles/iam.securityAdmin",
        "roles/resourcemanager.projectIamAdmin",
    )
    for pat in forbidden:
        if pat in tf_clean:
            failures.append(f"Forbidden static-key/overprivileged pattern {pat!r} in main.tf")
        if pat in ci_clean:
            failures.append(f"Forbidden static-key/overprivileged pattern {pat!r} in ci-deploy.yml")

    if "roles/run.developer" not in tf_clean or "roles/iam.serviceAccountUser" not in tf_clean:
        failures.append(
            "Least-privilege deployer IAM missing roles/run.developer or scoped roles/iam.serviceAccountUser"
        )
    else:
        print("[PASS] Zero static keys and least-privilege deployer IAM verified")

    # 5. CI workflow keyless OIDC, scale-to-zero flag & real OCI sha256 digest
    if not re.search(r"id-token:\s*write", ci_clean) or not re.search(r"contents:\s*read", ci_clean):
        failures.append("ci-deploy.yml missing minimal OIDC permissions (contents: read, id-token: write)")
    if (
        "google-github-actions/auth@v2" not in ci_clean
        or "workload_identity_provider:" not in ci_clean
        or "service_account:" not in ci_clean
    ):
        failures.append("ci-deploy.yml must use google-github-actions/auth@v2 with workload_identity_provider and service_account")

    if re.search(r"--min-instances\s+[1-9][0-9]*\b", ci_clean):
        failures.append("ci-deploy.yml forces non-zero --min-instances")
    elif not re.search(r"--min-instances\s+0\b", ci_clean):
        failures.append("ci-deploy.yml missing --min-instances 0")

    if re.search(r"@\$\{\{\s*github\.sha\s*\}\}", ci_clean) or "@${GITHUB_SHA}" in ci_clean:
        failures.append("ci-deploy.yml passes raw Git SHA after '@' instead of a resolved OCI sha256 digest")
    elif "image_summary.digest" not in ci_clean and not re.search(r"@sha256:[0-9a-f]{64}", ci_clean):
        failures.append("ci-deploy.yml does not resolve or pin an immutable OCI sha256 digest")
    else:
        print("[PASS] CI workflow uses keyless OIDC, --min-instances 0, and resolved OCI digest")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-07 remediation")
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
