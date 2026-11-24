#!/usr/bin/env python3
"""Offline Git history, workflow, and secret-hygiene auditor for Beelzebub capstones.

Uses Python 3.12 standard library only and shells out exclusively to `git`.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

CONVENTIONAL_COMMIT_RE = re.compile(
    r"^(feat|fix|chore|docs|refactor|test|ci|perf|build|style|revert)"
    r"(\([a-zA-Z0-9_./-]+\))?(!)?:\s+\S"
)
REVERT_COMMIT_RE = re.compile(r'^(revert(\([^)]+\))?(!)?:\s+|Revert\s+")')

SAFE_ENV_FILENAMES = {
    ".env.example",
    ".env.sample",
    ".env.template",
    ".env.dist",
    ".env.schema",
}

ARTIFACT_PATH_SEGMENTS = {
    "__pycache__",
    "node_modules",
    ".venv",
    "venv",
    ".pytest_cache",
}
ARTIFACT_EXTENSIONS = {".pyc", ".pyo"}

KEY_FILE_EXTENSIONS = {".pem", ".key", ".p12", ".pfx", ".pkcs12"}
KEY_FILE_BASENAMES = {
    "id_rsa",
    "id_ed25519",
    "id_dsa",
    "id_ecdsa",
    "credentials.json",
    "service-account.json",
}

SECRET_CONTENT_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "private-key-header",
        re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----"),
    ),
    ("aws-access-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b")),
    ("google-api-key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("slack-token", re.compile(r"\bxox[baprs]-[0-9A-Za-z-]{10,}\b")),
    (
        "hardcoded-secret-assignment",
        re.compile(
            r"""(?i)\b(?:api_key|secret_key|access_token|auth_token|private_key|db_password)\b"""
            r"""\s*[:=]\s*["']([A-Za-z0-9_./+=-]{12,})["']"""
        ),
    ),
    (
        "db-uri-credentials",
        re.compile(
            r"""(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://[^:\s/"']+:([^@\s/"']+)@"""
        ),
    ),
    (
        "generic-password-assignment",
        re.compile(
            r"""(?i)\b(?:password|passwd|db_pass|db_password|client_secret)\b"""
            r"""\s*[:=]\s*["']([^"'\s]{8,})["']"""
        ),
    ),
    (
        "jwt-token",
        re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
    ),
    (
        "gcp-service-account-json",
        re.compile(r'"type"\s*:\s*"service_account"'),
    ),
    (
        "unquoted-secret-assignment",
        re.compile(
            r"""(?i)\b(?:api_key|secret_key|access_token|auth_token|private_key|db_password|client_secret)\b"""
            r"""\s*[:=]\s*([^\s"'#$,;(){}\[\]]{12,})"""
        ),
    ),
    (
        "unquoted-password-assignment",
        re.compile(
            r"""(?i)\b(?:password|passwd|db_pass)\b"""
            r"""\s*[:=]\s*([^\s"'#$,;(){}\[\]]{8,})"""
        ),
    ),
]

PLACEHOLDER_CHECK_RULES = {
    "hardcoded-secret-assignment",
    "generic-password-assignment",
    "db-uri-credentials",
    "unquoted-secret-assignment",
    "unquoted-password-assignment",
}

EXACT_PLACEHOLDERS = {
    "example",
    "sample",
    "placeholder",
    "changeme",
    "change_me",
    "replace_me",
    "dummy",
    "test_only",
}

PLACEHOLDER_PREFIXES = (
    "example_",
    "example-",
    "your_",
    "your-",
    "placeholder",
    "changeme",
    "change_me",
    "replace_me",
    "replace-me",
    "dummy",
    "test_only",
    "test-only",
    "xxxxxx",
    "sample_key",
    "sample_token",
    "sample_secret",
    "sample_pass",
    "<your",
)

MAX_SCAN_FILE_BYTES = 512 * 1024


def _is_safe_placeholder(value: str) -> bool:
    """Only exempt short explicit template placeholders; never skip >=24-char or high-complexity secrets."""
    stripped = value.strip()
    if re.fullmatch(
        r"(?i)(?:self|cls|var|vars|env|secrets|config|settings|args|ctx|os\.environ)\.[A-Za-z0-9_.]+",
        stripped,
    ):
        return True
    if len(stripped) >= 24:
        return False
    lowered = stripped.lower()
    matches_template = lowered in EXACT_PLACEHOLDERS or lowered.startswith(PLACEHOLDER_PREFIXES)
    if not matches_template:
        return False
    if len(stripped) >= 16:
        char_classes = sum(
            [
                any(ch.islower() for ch in stripped),
                any(ch.isupper() for ch in stripped),
                any(ch.isdigit() for ch in stripped),
                any(not ch.isalnum() and ch not in {"_", "-"} for ch in stripped),
            ]
        )
        if char_classes >= 3:
            return False
    return True


def _run_git(
    repo_path: Path,
    args: list[str],
    *,
    text: bool = True,
    input_data: str | bytes | None = None,
) -> subprocess.CompletedProcess[Any]:
    return subprocess.run(
        ["git", "-c", "core.quotepath=false", "-C", str(repo_path), *args],
        input=input_data,
        capture_output=True,
        text=text,
        encoding="utf-8" if text else None,
        errors="replace" if text else None,
        check=False,
    )


def _detect_git_repo(repo_path: Path) -> tuple[bool, bool, str | None]:
    if not repo_path.exists():
        return False, False, f"Path does not exist: {repo_path}"
    if not repo_path.is_dir():
        return False, False, f"Path is not a directory: {repo_path}"

    git_dir_res = _run_git(repo_path, ["rev-parse", "--git-dir"])
    if git_dir_res.returncode != 0:
        err = git_dir_res.stderr.strip() or "Not a valid Git repository."
        return False, False, err

    bare_res = _run_git(repo_path, ["rev-parse", "--is-bare-repository"])
    is_bare = bare_res.returncode == 0 and bare_res.stdout.strip().lower() == "true"
    return True, is_bare, None


def _get_branches(repo_path: Path) -> dict[str, list[str]]:
    local_res = _run_git(
        repo_path, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]
    )
    remote_res = _run_git(
        repo_path, ["for-each-ref", "--format=%(refname:short)", "refs/remotes"]
    )
    local = [line.strip() for line in local_res.stdout.splitlines() if line.strip()]
    remote = [line.strip() for line in remote_res.stdout.splitlines() if line.strip()]
    return {"local": local, "remote": remote}


def _get_head_info(repo_path: Path, is_bare: bool) -> dict[str, Any]:
    head_sha_res = _run_git(repo_path, ["rev-parse", "--verify", "HEAD"])
    has_commits = head_sha_res.returncode == 0
    sha = head_sha_res.stdout.strip() if has_commits else None

    sym_res = _run_git(repo_path, ["symbolic-ref", "--quiet", "--short", "HEAD"])
    if sym_res.returncode == 0:
        branch = sym_res.stdout.strip()
        detached = False
    else:
        branch = None
        detached = has_commits

    return {
        "branch": branch,
        "sha": sha,
        "detached": detached,
        "has_commits": has_commits,
        "is_bare": is_bare,
    }


def _commit_has_non_empty_diff(repo_path: Path, sha: str, is_merge: bool) -> bool:
    """Verify a candidate revert commit modifies at least one file (reject --allow-empty fakes)."""
    if is_merge:
        return False
    diff_res = _run_git(
        repo_path,
        ["diff-tree", "--no-commit-id", "--name-only", "-r", "--root", sha],
    )
    if diff_res.returncode != 0:
        return False
    return any(line.strip() for line in diff_res.stdout.splitlines())


def _parse_commits(repo_path: Path, has_head: bool, branches: list[str]) -> dict[str, Any]:
    if not has_head and not branches:
        return {
            "total_commits": 0,
            "non_merge_commits": 0,
            "merge_commits": 0,
            "revert_commits": 0,
            "real_revert_commits": 0,
            "main_real_revert_commits": 0,
            "conventional_commit_count": 0,
            "conventional_commit_rate": 0.0,
            "non_conventional_commits": [],
            "authors": [],
            "author_count": 0,
            "multi_author": False,
            "direct_main_commits": 0,
            "direct_main_commit_subjects": [],
        }

    main_ref = (
        "refs/heads/main"
        if "main" in branches
        else ("refs/heads/master" if "master" in branches else None)
    )
    main_reachable_shas: set[str] | None = None
    if main_ref:
        reach_res = _run_git(repo_path, ["rev-list", main_ref])
        if reach_res.returncode == 0:
            main_reachable_shas = {
                line.strip() for line in reach_res.stdout.splitlines() if line.strip()
            }

    log_targets: list[str] = ["--branches"]
    if has_head:
        log_targets.append("HEAD")

    log_res = _run_git(
        repo_path,
        ["log", *log_targets, "--format=%H%x1f%P%x1f%an%x1f%ae%x1f%s%x1e"],
    )

    commits_seen: set[str] = set()
    total_commits = 0
    non_merge_commits = 0
    merge_commits = 0
    revert_commits = 0
    real_revert_commits = 0
    main_real_revert_commits = 0
    conventional_commit_count = 0
    non_conventional_commits: list[str] = []
    authors_map: dict[str, dict[str, Any]] = {}

    for raw_record in log_res.stdout.split("\x1e"):
        record = raw_record.strip("\n\r ")
        if not record:
            continue
        parts = record.split("\x1f", 4)
        if len(parts) < 5:
            continue
        sha, parents_raw, author_name, author_email, subject = parts
        if sha in commits_seen:
            continue
        commits_seen.add(sha)

        parents = [p for p in parents_raw.split() if p]
        is_merge = len(parents) > 1
        total_commits += 1

        if is_merge:
            merge_commits += 1
        else:
            non_merge_commits += 1
            if CONVENTIONAL_COMMIT_RE.match(subject) or REVERT_COMMIT_RE.match(subject):
                conventional_commit_count += 1
            else:
                non_conventional_commits.append(f"{sha[:7]} {subject}")

        if REVERT_COMMIT_RE.match(subject):
            revert_commits += 1
            if _commit_has_non_empty_diff(repo_path, sha, is_merge):
                real_revert_commits += 1
                if main_reachable_shas is None or sha in main_reachable_shas:
                    main_real_revert_commits += 1

        author_key = f"{author_name} <{author_email}>"
        if author_key not in authors_map:
            authors_map[author_key] = {
                "name": author_name,
                "email": author_email,
                "commits": 0,
            }
        authors_map[author_key]["commits"] += 1

    conventional_rate = (
        round(conventional_commit_count / non_merge_commits, 4)
        if non_merge_commits > 0
        else 1.0 if total_commits > 0 else 0.0
    )

    direct_main_commits = 0
    direct_main_subjects: list[str] = []

    if main_ref:
        main_res = _run_git(
            repo_path,
            ["log", "--first-parent", main_ref, "--format=%H%x1f%P%x1f%s%x1e"],
        )
        for raw_record in main_res.stdout.split("\x1e"):
            record = raw_record.strip("\n\r ")
            if not record:
                continue
            parts = record.split("\x1f", 2)
            if len(parts) < 3:
                continue
            sha, parents_raw, subject = parts
            parents = [p for p in parents_raw.split() if p]
            # Exclude root seed commit (0 parents) and proper PR merge commits (>=2 parents).
            if len(parents) == 1:
                direct_main_commits += 1
                direct_main_subjects.append(f"{sha[:7]} {subject}")

    authors = sorted(authors_map.values(), key=lambda item: (-item["commits"], item["email"]))
    return {
        "total_commits": total_commits,
        "non_merge_commits": non_merge_commits,
        "merge_commits": merge_commits,
        "revert_commits": revert_commits,
        "real_revert_commits": real_revert_commits,
        "main_real_revert_commits": main_real_revert_commits,
        "conventional_commit_count": conventional_commit_count,
        "conventional_commit_rate": conventional_rate,
        "non_conventional_commits": non_conventional_commits[:15],
        "authors": authors,
        "author_count": len(authors),
        "multi_author": len(authors) > 1,
        "direct_main_commits": direct_main_commits,
        "direct_main_commit_subjects": direct_main_subjects[:15],
    }


def _get_tags(repo_path: Path) -> dict[str, Any]:
    tag_res = _run_git(
        repo_path,
        ["for-each-ref", "--format=%(refname:short)\t%(objecttype)", "refs/tags"],
    )
    tags: list[dict[str, str]] = []
    annotated = 0
    lightweight = 0
    for line in tag_res.stdout.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t", 1)
        name = parts[0].strip()
        obj_type = parts[1].strip() if len(parts) > 1 else "commit"
        kind = "annotated" if obj_type == "tag" else "lightweight"
        if kind == "annotated":
            annotated += 1
        else:
            lightweight += 1
        tags.append({"name": name, "kind": kind})

    return {
        "tags": tags,
        "tag_count": len(tags),
        "annotated_tag_count": annotated,
        "lightweight_tag_count": lightweight,
    }


def _get_working_tree_status(repo_path: Path, is_bare: bool) -> dict[str, Any]:
    if is_bare:
        return {"clean": True, "dirty_files": [], "checked": False}
    status_res = _run_git(repo_path, ["status", "--porcelain"])
    dirty_files = [line.rstrip("\n") for line in status_res.stdout.splitlines() if line.strip()]
    return {
        "clean": len(dirty_files) == 0,
        "dirty_files": dirty_files,
        "checked": True,
    }


def _classify_path_violations(
    rel_path: str,
    env_set: set[str],
    artifact_set: set[str],
    key_set: set[str],
) -> None:
    pure_path = Path(rel_path)
    basename = pure_path.name
    lower_name = basename.lower()
    parts_lower = {part.lower() for part in pure_path.parts}

    is_env_file = (
        lower_name in {".env", ".envrc"}
        or lower_name.startswith((".env.", ".envrc."))
    ) and lower_name not in SAFE_ENV_FILENAMES
    if is_env_file:
        env_set.add(rel_path)

    if parts_lower & ARTIFACT_PATH_SEGMENTS or pure_path.suffix.lower() in ARTIFACT_EXTENSIONS:
        artifact_set.add(rel_path)

    if pure_path.suffix.lower() in KEY_FILE_EXTENSIONS or lower_name in KEY_FILE_BASENAMES:
        key_set.add(rel_path)


def _scan_blob_bytes(
    rel_path: str,
    raw_bytes: bytes,
    findings: list[dict[str, Any]],
    seen_findings: set[tuple[str, str, int]],
) -> None:
    if len(raw_bytes) > MAX_SCAN_FILE_BYTES or b"\x00" in raw_bytes:
        return

    text_content = raw_bytes.decode("utf-8", errors="replace")
    for line_no, line in enumerate(text_content.splitlines(), start=1):
        for rule_name, pattern in SECRET_CONTENT_PATTERNS:
            match = pattern.search(line)
            if not match:
                continue
            if rule_name in PLACEHOLDER_CHECK_RULES and match.groups():
                if _is_safe_placeholder(match.group(1)):
                    continue
            dedupe_key = (rel_path, rule_name, line_no)
            if dedupe_key not in seen_findings:
                seen_findings.add(dedupe_key)
                findings.append(
                    {
                        "path": rel_path,
                        "rule": rule_name,
                        "line": line_no,
                    }
                )
            break


def _inspect_tracked_files(repo_path: Path, has_head: bool, is_bare: bool) -> dict[str, Any]:
    tracked_paths: list[str] = []
    if has_head:
        ls_tree = _run_git(repo_path, ["ls-tree", "-r", "-z", "--name-only", "HEAD"])
        if ls_tree.returncode == 0:
            tracked_paths = [p for p in ls_tree.stdout.split("\0") if p]
    elif not is_bare:
        ls_files = _run_git(repo_path, ["ls-files", "-z"])
        if ls_files.returncode == 0:
            tracked_paths = [p for p in ls_files.stdout.split("\0") if p]

    env_set: set[str] = set()
    artifact_set: set[str] = set()
    key_set: set[str] = set()
    secret_findings: list[dict[str, Any]] = []
    seen_findings: set[tuple[str, str, int]] = set()

    for rel_path in tracked_paths:
        _classify_path_violations(rel_path, env_set, artifact_set, key_set)
        if not has_head:
            continue
        show_res = _run_git(repo_path, ["show", f"HEAD:{rel_path}"], text=False)
        if show_res.returncode == 0:
            _scan_blob_bytes(rel_path, show_res.stdout, secret_findings, seen_findings)

    # Scan full reachable Git history so secrets removed via `git rm` are still flagged.
    if has_head:
        rev_list = _run_git(repo_path, ["rev-list", "--all", "--objects"])
        if rev_list.returncode == 0 and rev_list.stdout.strip():
            batch_check = _run_git(
                repo_path,
                ["cat-file", "--batch-check=%(objecttype)\t%(objectsize)\t%(objectname)\t%(rest)"],
                input_data=rev_list.stdout,
            )
            if batch_check.returncode == 0:
                blob_paths: dict[str, str] = {}
                for line in batch_check.stdout.splitlines():
                    parts = line.split("\t", 3)
                    if len(parts) < 4 or parts[0] != "blob":
                        continue
                    try:
                        size = int(parts[1])
                    except ValueError:
                        continue
                    oid = parts[2].strip()
                    rel_path = parts[3]
                    if not rel_path:
                        continue
                    _classify_path_violations(rel_path, env_set, artifact_set, key_set)
                    if oid not in blob_paths and size <= MAX_SCAN_FILE_BYTES:
                        blob_paths[oid] = rel_path

                if blob_paths:
                    batch_input = ("\n".join(blob_paths.keys()) + "\n").encode("utf-8")
                    batch_res = _run_git(
                        repo_path,
                        ["cat-file", "--batch"],
                        text=False,
                        input_data=batch_input,
                    )
                    if batch_res.returncode == 0:
                        raw_stream: bytes = batch_res.stdout
                        pos = 0
                        total_len = len(raw_stream)
                        while pos < total_len:
                            nl = raw_stream.find(b"\n", pos)
                            if nl == -1:
                                break
                            header = raw_stream[pos:nl].decode("utf-8", errors="replace").split()
                            pos = nl + 1
                            if len(header) >= 3 and header[1] == "blob":
                                oid = header[0]
                                try:
                                    size = int(header[2])
                                except ValueError:
                                    break
                                raw_blob = raw_stream[pos : pos + size]
                                pos += size + 1
                                rel_path = blob_paths.get(oid)
                                if rel_path:
                                    _scan_blob_bytes(
                                        rel_path, raw_blob, secret_findings, seen_findings
                                    )
                            elif len(header) >= 2 and header[1] == "missing":
                                continue
                            else:
                                break

    env_violations = sorted(env_set)
    artifact_violations = sorted(artifact_set)
    key_file_violations = sorted(key_set)

    clean = (
        len(env_violations) == 0
        and len(artifact_violations) == 0
        and len(key_file_violations) == 0
        and len(secret_findings) == 0
    )

    return {
        "clean": clean,
        "tracked_file_count": len(tracked_paths),
        "env_files_committed": env_violations,
        "artifact_paths_committed": artifact_violations,
        "key_files_committed": key_file_violations,
        "secret_findings": secret_findings,
    }


def audit_repository(
    repo_path: Path,
    *,
    require_tag: bool = False,
    require_revert: bool = False,
    max_direct_main: int | None = None,
    min_conventional_rate: float = 0.80,
) -> dict[str, Any]:
    resolved = repo_path.resolve()
    valid, is_bare, err = _detect_git_repo(resolved)
    if not valid:
        return {
            "valid_repo": False,
            "repo_path": str(resolved),
            "error": err or "Invalid git repository.",
            "audit_passed": False,
        }

    branches = _get_branches(resolved)
    head = _get_head_info(resolved, is_bare)
    history = _parse_commits(resolved, bool(head["has_commits"]), branches["local"])
    tags = _get_tags(resolved)
    working_tree = _get_working_tree_status(resolved, is_bare)
    hygiene = _inspect_tracked_files(resolved, bool(head["has_commits"]), is_bare)

    conv_ok = (min_conventional_rate <= 0.0) or (
        history["conventional_commit_rate"] >= min_conventional_rate
    )
    policy_checks: list[dict[str, Any]] = [
        {
            "name": "hygiene-clean",
            "passed": bool(hygiene["clean"]),
            "detail": (
                "No committed .env/.envrc, build artifacts, or secret patterns detected."
                if hygiene["clean"]
                else "Flagged committed .env/.envrc, artifact paths, key files, or secret patterns."
            ),
        },
        {
            "name": "conventional-commits",
            "passed": conv_ok,
            "detail": (
                f"Conventional commit rate: {history['conventional_commit_rate'] * 100:.1f}% "
                f"(minimum required: {min_conventional_rate * 100:.1f}%)."
            ),
        },
    ]

    if working_tree["checked"]:
        policy_checks.append(
            {
                "name": "working-tree-clean",
                "passed": bool(working_tree["clean"]),
                "detail": (
                    "Working tree is clean."
                    if working_tree["clean"]
                    else f"Working tree has {len(working_tree['dirty_files'])} dirty/untracked path(s)."
                ),
            }
        )

    if require_tag:
        tag_ok = tags["annotated_tag_count"] >= 1
        policy_checks.append(
            {
                "name": "require-tag",
                "passed": tag_ok,
                "detail": (
                    f"Found {tags['annotated_tag_count']} annotated tag(s) "
                    f"({tags['tag_count']} total tag(s))."
                ),
            }
        )

    if require_revert:
        revert_ok = history["main_real_revert_commits"] > 0
        policy_checks.append(
            {
                "name": "require-revert",
                "passed": revert_ok,
                "detail": (
                    f"Found {history['main_real_revert_commits']} main-reachable real revert commit(s) "
                    f"with non-empty diff ({history['real_revert_commits']} across all branches, "
                    f"{history['revert_commits']} subject match(es))."
                ),
            }
        )

    if max_direct_main is not None:
        direct_ok = history["direct_main_commits"] <= max_direct_main
        policy_checks.append(
            {
                "name": "max-direct-main",
                "passed": direct_ok,
                "detail": (
                    f"Direct single-parent commits on main: "
                    f"{history['direct_main_commits']} (max allowed: {max_direct_main})."
                ),
            }
        )

    audit_passed = all(check["passed"] for check in policy_checks)
    digest_payload = {
        "head_sha": head["sha"],
        "audit_passed": audit_passed,
        "conventional_commit_rate": history["conventional_commit_rate"],
        "real_revert_commits": history["real_revert_commits"],
        "main_real_revert_commits": history["main_real_revert_commits"],
        "direct_main_commits": history["direct_main_commits"],
        "hygiene_clean": hygiene["clean"],
        "working_tree_clean": working_tree["clean"],
        "annotated_tag_count": tags["annotated_tag_count"],
    }
    audit_digest = hashlib.sha256(
        json.dumps(digest_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()

    return {
        "valid_repo": True,
        "repo_path": str(resolved),
        "head": head,
        "branches": branches,
        "history": history,
        "tags": tags,
        "working_tree": working_tree,
        "hygiene": hygiene,
        "policy_checks": policy_checks,
        "audit_passed": audit_passed,
        "audit_digest": audit_digest,
    }


def _format_human_report(report: dict[str, Any]) -> str:
    if not report.get("valid_repo"):
        return f"[ERROR] {report.get('error', 'Invalid repository')} ({report.get('repo_path')})"

    head = report["head"]
    branches = report["branches"]
    history = report["history"]
    tags = report["tags"]
    working_tree = report["working_tree"]
    hygiene = report["hygiene"]

    lines: list[str] = [
        "Beelzebub Capstone Git Audit",
        f"Repository : {report['repo_path']}",
        f"Mode       : {'bare' if head['is_bare'] else 'working-tree'}",
        f"HEAD       : {head['branch'] or ('detached' if head['detached'] else 'unborn')} "
        f"({(head['sha'] or 'none')[:12]})",
        f"Branches   : local={len(branches['local'])} [{', '.join(branches['local']) or 'none'}]",
        f"Tags       : {tags['tag_count']} "
        f"(annotated={tags['annotated_tag_count']}, lightweight={tags['lightweight_tag_count']})",
        "",
        "Commit History:",
        f"  Total commits          : {history['total_commits']}",
        f"  Non-merge commits      : {history['non_merge_commits']}",
        f"  Merge commits          : {history['merge_commits']}",
        f"  Revert commits         : {history['revert_commits']} (real diff={history['real_revert_commits']})",
        f"  Conventional commits   : {history['conventional_commit_count']} "
        f"({history['conventional_commit_rate'] * 100:.1f}%)",
        f"  Distinct authors       : {history['author_count']} "
        f"(multi_author={'yes' if history['multi_author'] else 'no'})",
        f"  Direct main commits    : {history['direct_main_commits']}",
        "",
        "Working Tree & Hygiene:",
        f"  Working tree clean     : {'yes' if working_tree['clean'] else 'no'}",
        f"  Hygiene clean          : {'yes' if hygiene['clean'] else 'no'} "
        f"(tracked_files={hygiene['tracked_file_count']})",
    ]

    if hygiene["env_files_committed"]:
        lines.append(f"  Committed .env files   : {', '.join(hygiene['env_files_committed'])}")
    if hygiene["artifact_paths_committed"]:
        lines.append(
            f"  Committed artifacts    : {', '.join(hygiene['artifact_paths_committed'])}"
        )
    if hygiene["key_files_committed"]:
        lines.append(f"  Committed key files    : {', '.join(hygiene['key_files_committed'])}")
    if hygiene["secret_findings"]:
        formatted = ", ".join(
            f"{item['path']}:{item['line']} ({item['rule']})"
            for item in hygiene["secret_findings"]
        )
        lines.append(f"  Secret pattern matches : {formatted}")

    lines.append("")
    lines.append(f"Audit Result: {'PASS' if report['audit_passed'] else 'FAIL'}")
    lines.append(f"Audit Digest: {report['audit_digest']}")
    for check in report["policy_checks"]:
        status = "PASS" if check["passed"] else "FAIL"
        lines.append(f"  [{status}] {check['name']}: {check['detail']}")

    return "\n".join(lines)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Audit a Git repository for Beelzebub capstone hygiene and workflow history."
    )
    parser.add_argument("repo_path", help="Path to local Git repository or bare origin.git")
    parser.add_argument("--json", action="store_true", help="Emit strict JSON output")
    parser.add_argument(
        "--require-tag",
        action="store_true",
        help="Require at least one Git tag in the policy check summary",
    )
    parser.add_argument(
        "--require-revert",
        action="store_true",
        help="Require at least one revert commit in the policy check summary",
    )
    parser.add_argument(
        "--max-direct-main",
        type=int,
        default=None,
        help="Maximum allowed non-root single-parent commits on refs/heads/main",
    )
    parser.add_argument(
        "--min-conventional-rate",
        type=float,
        default=0.80,
        help="Minimum required Conventional Commit rate in [0.0, 1.0] (default: 0.80; 0.0 disables)",
    )
    parser.add_argument(
        "--strict-exit",
        action="store_true",
        help="Exit with code 2 when audit_passed is false",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    report = audit_repository(
        Path(args.repo_path),
        require_tag=args.require_tag,
        require_revert=args.require_revert,
        max_direct_main=args.max_direct_main,
        min_conventional_rate=args.min_conventional_rate,
    )

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        stream = sys.stdout if report.get("valid_repo") else sys.stderr
        print(_format_human_report(report), file=stream)

    if not report.get("valid_repo"):
        return 1
    if args.strict_exit and not report.get("audit_passed"):
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
