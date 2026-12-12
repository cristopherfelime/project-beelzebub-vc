#!/usr/bin/env python3
"""Offline pytest suite for Beelzebub capstone Git simulator and auditor tools."""

from __future__ import annotations

import csv
import json
import math
import os
import re
import stat
import subprocess
import sys
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
CAPSTONES_DIR = TOOLS_DIR.parent
DATASETS_DIR = CAPSTONES_DIR / "datasets"
SETUP_TEAM_SIM = TOOLS_DIR / "setup_team_sim.py"
GIT_AUDIT = TOOLS_DIR / "git_audit.py"
VERIFY_CAPSTONE = TOOLS_DIR / "verify_capstone.py"

if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from conformance._reference import install_reference_adapter  # noqa: E402


def _run_cmd(
    args: list[str],
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    merged_env = os.environ.copy()
    if env:
        merged_env.update(env)
    return subprocess.run(
        args,
        cwd=str(cwd) if cwd else None,
        env=merged_env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def _git(repo_dir: Path, args: list[str], *, env: dict[str, str] | None = None) -> str:
    res = _run_cmd(["git", "-C", str(repo_dir), *args], env=env)
    assert res.returncode == 0, f"git {' '.join(args)} failed: {res.stderr}\n{res.stdout}"
    return res.stdout.strip()


def test_setup_team_sim_single_teammate_and_branch_protection(tmp_path: Path) -> None:
    sim_dir = tmp_path / "sim-one"
    res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-02-git-branching",
            "--out",
            str(sim_dir),
            "--teammates",
            "1",
            "--your-name",
            "Jeremie",
            "--your-email",
            "jeremie@sim.local",
        ]
    )
    assert res.returncode == 0, res.stderr

    origin_git = sim_dir / "origin.git"
    you_ws = sim_dir / "workspace-you"
    mate_ws = sim_dir / "workspace-teammate"
    reviewer_ws = sim_dir / "workspace-reviewer"
    tracked_pr_board = you_ws / "PR_BOARD.md"
    mate_pr_board = mate_ws / "PR_BOARD.md"
    stale_root_pr_board = sim_dir / "PR_BOARD.md"
    hook_path = origin_git / "hooks" / "pre-receive"

    assert origin_git.is_dir()
    assert you_ws.is_dir()
    assert mate_ws.is_dir()
    assert not reviewer_ws.exists()
    assert tracked_pr_board.is_file()
    assert mate_pr_board.is_file()
    assert not stale_root_pr_board.exists()
    assert hook_path.is_file()
    assert (hook_path.stat().st_mode & stat.S_IXUSR) != 0

    assert _git(you_ws, ["config", "user.name"]) == "Jeremie"
    assert _git(you_ws, ["config", "user.email"]) == "jeremie@sim.local"
    assert _git(mate_ws, ["config", "user.name"]) == "Ezra Sim"
    assert _git(mate_ws, ["config", "user.email"]) == "ezra@sim.local"

    # Direct push to protected main from workspace-you must fail.
    (you_ws / "direct.txt").write_text("direct push attempt\n", encoding="utf-8")
    _git(you_ws, ["add", "direct.txt"])
    _git(you_ws, ["commit", "-m", "feat: attempt direct main push"])
    direct_push = _run_cmd(["git", "-C", str(you_ws), "push", "origin", "main"])
    assert direct_push.returncode != 0
    assert "[protected-branch]" in direct_push.stderr

    # Pushing a feature branch must succeed.
    _git(you_ws, ["checkout", "-b", "feat/hello"])
    (you_ws / "hello.py").write_text("print('hello offline sim')\n", encoding="utf-8")
    _git(you_ws, ["add", "hello.py"])
    _git(you_ws, ["commit", "-m", "feat: add hello module"])
    feat_push = _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/hello"])
    assert feat_push.returncode == 0, feat_push.stderr

    # Admin override allows maintainer PR merge push to main.
    _git(you_ws, ["checkout", "main"])
    admin_push = _run_cmd(
        ["git", "-C", str(you_ws), "push", "origin", "main"],
        env={"BEELZEBUB_SIM_ADMIN": "1"},
    )
    assert admin_push.returncode == 0, admin_push.stderr


def test_setup_team_sim_two_teammates(tmp_path: Path) -> None:
    sim_dir = tmp_path / "sim-two"
    res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-04-mlops-collab",
            "--out",
            str(sim_dir),
            "--teammates",
            "2",
        ]
    )
    assert res.returncode == 0, res.stderr

    reviewer_ws = sim_dir / "workspace-reviewer"
    assert reviewer_ws.is_dir()
    assert (reviewer_ws / "README.md").is_file()
    assert (reviewer_ws / "PR_BOARD.md").is_file()
    assert _git(reviewer_ws, ["config", "user.name"]) == "Jasmin Reviewer"
    assert _git(reviewer_ws, ["config", "user.email"]) == "jasmin@sim.local"


def test_git_audit_json_history_tags_merges_and_reverts(tmp_path: Path) -> None:
    repo = tmp_path / "audit-repo"
    repo.mkdir()
    _git(repo, ["init", "-b", "main"])
    _git(repo, ["config", "user.name", "Jeremie"])
    _git(repo, ["config", "user.email", "jeremie@sim.local"])
    _git(repo, ["config", "commit.gpgsign", "false"])

    (repo / "app.py").write_text("VALUE = 1\n", encoding="utf-8")
    _git(repo, ["add", "app.py"])
    _git(repo, ["commit", "-m", "chore(init): seed application"])

    # Feature branch by second author merged with --no-ff
    _git(repo, ["checkout", "-b", "feat/pipeline"])
    _git(repo, ["config", "user.name", "Ezra Sim"])
    _git(repo, ["config", "user.email", "ezra@sim.local"])
    (repo / "pipeline.py").write_text("def run():\n    return 42\n", encoding="utf-8")
    _git(repo, ["add", "pipeline.py"])
    _git(repo, ["commit", "-m", "feat(pipeline): add deterministic runner"])

    _git(repo, ["checkout", "main"])
    _git(repo, ["config", "user.name", "Jeremie"])
    _git(repo, ["config", "user.email", "jeremie@sim.local"])
    _git(
        repo,
        ["merge", "--no-ff", "feat/pipeline", "-m", "merge: accept feat/pipeline"],
    )

    # Commit and revert cleanly
    (repo / "buggy.txt").write_text("bad config\n", encoding="utf-8")
    _git(repo, ["add", "buggy.txt"])
    _git(repo, ["commit", "-m", "fix(config): temporary toggle"])
    _git(repo, ["revert", "--no-edit", "HEAD"])

    _git(repo, ["tag", "-a", "v1.0.0", "-m", "capstone release"])
    _git(repo, ["tag", "checkpoint-1"])

    audit_res = _run_cmd(
        [
            sys.executable,
            str(GIT_AUDIT),
            str(repo),
            "--json",
            "--require-tag",
            "--require-revert",
            "--max-direct-main",
            "2",
        ]
    )
    assert audit_res.returncode == 0, audit_res.stderr
    payload = json.loads(audit_res.stdout)

    assert payload["valid_repo"] is True
    assert payload["audit_passed"] is True
    assert payload["history"]["total_commits"] == 5
    assert payload["history"]["merge_commits"] == 1
    assert payload["history"]["revert_commits"] == 1
    assert payload["history"]["multi_author"] is True
    assert payload["history"]["author_count"] == 2
    assert payload["tags"]["tag_count"] == 2
    assert payload["tags"]["annotated_tag_count"] == 1
    assert payload["tags"]["lightweight_tag_count"] == 1
    assert payload["working_tree"]["clean"] is True
    assert payload["hygiene"]["clean"] is True


def test_git_audit_flags_env_artifacts_and_secrets_without_leaking_values(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "dirty-secrets-repo"
    repo.mkdir()
    _git(repo, ["init", "-b", "main"])
    _git(repo, ["config", "user.name", "Jeremie"])
    _git(repo, ["config", "user.email", "jeremie@sim.local"])
    _git(repo, ["config", "commit.gpgsign", "false"])

    fake_aws_key = "AKIA" + "IOSFODNN7EXAMPLE"
    (repo / ".env.example").write_text("KAFKA_BOOTSTRAP=localhost:9092\n", encoding="utf-8")
    (repo / ".env").write_text("DB_PASSWORD=super_secret_local_pw\n", encoding="utf-8")
    (repo / "config.py").write_text(f'AWS_KEY = "{fake_aws_key}"\n', encoding="utf-8")
    pycache_dir = repo / "__pycache__"
    pycache_dir.mkdir()
    (pycache_dir / "config.cpython-312.pyc").write_bytes(b"pyc-artifact")

    _git(repo, ["add", "-f", ".env.example", ".env", "config.py", "__pycache__/config.cpython-312.pyc"])
    _git(repo, ["commit", "-m", "chore: commit unsafe fixtures"])

    audit_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json"])
    assert audit_res.returncode == 0, audit_res.stderr
    payload = json.loads(audit_res.stdout)

    hygiene = payload["hygiene"]
    assert hygiene["clean"] is False
    assert payload["audit_passed"] is False
    assert ".env" in hygiene["env_files_committed"]
    assert ".env.example" not in hygiene["env_files_committed"]
    assert "__pycache__/config.cpython-312.pyc" in hygiene["artifact_paths_committed"]
    assert any(
        item["path"] == "config.py" and item["rule"] == "aws-access-key"
        for item in hygiene["secret_findings"]
    )
    # Raw secret values must never be echoed back in the audit output.
    assert fake_aws_key not in audit_res.stdout


def test_git_audit_invalid_path_returns_exit_one(tmp_path: Path) -> None:
    missing_res = _run_cmd(
        [sys.executable, str(GIT_AUDIT), str(tmp_path / "does-not-exist"), "--json"]
    )
    assert missing_res.returncode == 1
    missing_payload = json.loads(missing_res.stdout)
    assert missing_payload["valid_repo"] is False

    plain_dir = tmp_path / "not-a-repo"
    plain_dir.mkdir()
    plain_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(plain_dir), "--json"])
    assert plain_res.returncode == 1
    plain_payload = json.loads(plain_res.stdout)
    assert plain_payload["valid_repo"] is False


def test_git_audit_human_readable_output(tmp_path: Path) -> None:
    repo = tmp_path / "human-repo"
    repo.mkdir()
    _git(repo, ["init", "-b", "main"])
    _git(repo, ["config", "user.name", "Jeremie"])
    _git(repo, ["config", "user.email", "jeremie@sim.local"])
    _git(repo, ["config", "commit.gpgsign", "false"])

    (repo / "README.md").write_text("# Human Output Check\n", encoding="utf-8")
    _git(repo, ["add", "README.md"])
    _git(repo, ["commit", "-m", "docs: add readme"])

    res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo)])
    assert res.returncode == 0
    assert "Beelzebub Capstone Git Audit" in res.stdout
    assert "Audit Result: PASS" in res.stdout


def test_git_audit_catches_deleted_historical_secrets_and_strict_exit(tmp_path: Path) -> None:
    repo = tmp_path / "historical-secret-repo"
    repo.mkdir()
    _git(repo, ["init", "-b", "main"])
    _git(repo, ["config", "user.name", "Jeremie"])
    _git(repo, ["config", "user.email", "jeremie@sim.local"])
    _git(repo, ["config", "commit.gpgsign", "false"])

    fake_aws_key = "AKIA" + "IOSFODNN7EXAMPLE"
    (repo / ".env").write_text("SECRET=123456\n", encoding="utf-8")
    (repo / "leaked.py").write_text(f'AWS_KEY = "{fake_aws_key}"\n', encoding="utf-8")
    _git(repo, ["add", ".env", "leaked.py"])
    _git(repo, ["commit", "-m", "chore: accidental secret commit"])

    # Removing the leaked files via git rm does not purge reachable blob history.
    _git(repo, ["rm", ".env", "leaked.py"])
    (repo / "app.py").write_text("print('clean')\n", encoding="utf-8")
    _git(repo, ["add", "app.py"])
    _git(repo, ["commit", "-m", "fix: remove secret files from HEAD"])

    audit_res = _run_cmd(
        [sys.executable, str(GIT_AUDIT), str(repo), "--json", "--strict-exit"]
    )
    assert audit_res.returncode == 2
    payload = json.loads(audit_res.stdout)

    assert payload["valid_repo"] is True
    assert payload["audit_passed"] is False
    assert payload["hygiene"]["clean"] is False
    assert ".env" in payload["hygiene"]["env_files_committed"]
    assert any(
        item["path"] == "leaked.py" and item["rule"] == "aws-access-key"
        for item in payload["hygiene"]["secret_findings"]
    )
    assert fake_aws_key not in audit_res.stdout


def test_setup_team_sim_sets_local_hooks_path_and_blocks_partial_init(tmp_path: Path) -> None:
    clean_dir = tmp_path / "sim-hooks"
    res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-02-git-branching",
            "--out",
            str(clean_dir),
            "--teammates",
            "1",
        ]
    )
    assert res.returncode == 0, res.stderr
    assert _git(clean_dir / "origin.git", ["config", "core.hooksPath"]) == "hooks"

    partial_dir = tmp_path / "sim-partial"
    existing_ws = partial_dir / "workspace-you"
    existing_ws.mkdir(parents=True)
    fail_res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-02-git-branching",
            "--out",
            str(partial_dir),
            "--teammates",
            "1",
        ]
    )
    assert fail_res.returncode != 0
    assert not (partial_dir / "origin.git").exists()


def _init_repo(repo: Path, name: str = "Jeremie", email: str = "jeremie@sim.local") -> None:
    repo.mkdir(parents=True, exist_ok=True)
    _git(repo, ["init", "-b", "main"])
    _git(repo, ["config", "user.name", name])
    _git(repo, ["config", "user.email", email])
    _git(repo, ["config", "commit.gpgsign", "false"])


def test_git_audit_rejects_empty_revert_and_accepts_real_revert_diff(tmp_path: Path) -> None:
    repo = tmp_path / "empty-revert-repo"
    _init_repo(repo)
    (repo / "app.py").write_text("VALUE = 1\n", encoding="utf-8")
    _git(repo, ["add", "app.py"])
    _git(repo, ["commit", "-m", "chore(init): seed repo"])

    # Fake empty commit mimicking a revert subject must NOT satisfy --require-revert.
    _git(repo, ["commit", "--allow-empty", "-m", "revert: fake empty revert"])
    fake_res = _run_cmd(
        [sys.executable, str(GIT_AUDIT), str(repo), "--json", "--require-revert"]
    )
    assert fake_res.returncode == 0, fake_res.stderr
    fake_payload = json.loads(fake_res.stdout)
    assert fake_payload["history"]["revert_commits"] == 1
    assert fake_payload["history"]["real_revert_commits"] == 0
    assert fake_payload["audit_passed"] is False
    revert_check = next(
        c for c in fake_payload["policy_checks"] if c["name"] == "require-revert"
    )
    assert revert_check["passed"] is False

    # A genuine revert with a non-empty diff must pass --require-revert.
    (repo / "buggy.py").write_text("BUG = True\n", encoding="utf-8")
    _git(repo, ["add", "buggy.py"])
    _git(repo, ["commit", "-m", "feat: add buggy toggle"])
    _git(repo, ["revert", "--no-edit", "HEAD"])

    real_res = _run_cmd(
        [sys.executable, str(GIT_AUDIT), str(repo), "--json", "--require-revert"]
    )
    assert real_res.returncode == 0, real_res.stderr
    real_payload = json.loads(real_res.stdout)
    assert real_payload["history"]["real_revert_commits"] == 1
    assert real_payload["audit_passed"] is True


def test_git_audit_enforces_conventional_commit_rate_and_deterministic_digest(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "non-conventional-repo"
    _init_repo(repo)
    for idx in range(3):
        (repo / f"f{idx}.txt").write_text(f"row {idx}\n", encoding="utf-8")
        _git(repo, ["add", f"f{idx}.txt"])
        _git(repo, ["commit", "-m", f"random commit message {idx}"])

    default_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json"])
    assert default_res.returncode == 0, default_res.stderr
    default_payload = json.loads(default_res.stdout)
    assert default_payload["history"]["conventional_commit_rate"] == 0.0
    assert default_payload["audit_passed"] is False
    conv_check = next(
        c for c in default_payload["policy_checks"] if c["name"] == "conventional-commits"
    )
    assert conv_check["passed"] is False
    digest_a = default_payload["audit_digest"]
    assert re.fullmatch(r"[0-9a-f]{64}", digest_a)

    # Re-running on unchanged state produces identical digest.
    repeat_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json"])
    assert json.loads(repeat_res.stdout)["audit_digest"] == digest_a

    # Explicit 0.0 threshold disables the conventional commit gate.
    disabled_res = _run_cmd(
        [
            sys.executable,
            str(GIT_AUDIT),
            str(repo),
            "--json",
            "--min-conventional-rate",
            "0.0",
        ]
    )
    disabled_payload = json.loads(disabled_res.stdout)
    assert disabled_payload["audit_passed"] is True
    assert disabled_payload["audit_digest"] != digest_a


def test_git_audit_expanded_secrets_envrc_and_tightened_placeholders(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "expanded-secrets-repo"
    _init_repo(repo)

    db_uri = "postgres://" + "admin:supersecret" + "@db.internal:5432/app"
    raw_pw = "MyProdPass" + "123!"
    jwt_val = (
        "eyJhbGciOiJIUzI1NiJ9."
        + "eyJzdWIiOiIxMjM0NTY3ODkwIn0."
        + "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
    )
    long_sample_secret = "sample_" + "prod_9f8e7d6c5b4a321098765"

    (repo / ".env.example").write_text('API_KEY = "your_api_key_here"\n', encoding="utf-8")
    (repo / ".envrc").write_text("export LOCAL_SECRET=1\n", encoding="utf-8")
    (repo / "db.py").write_text(f'DB_URL = "{db_uri}"\n', encoding="utf-8")
    (repo / "auth.py").write_text(
        f'password = "{raw_pw}"\nTOKEN = "{jwt_val}"\n',
        encoding="utf-8",
    )
    (repo / "bypass_attempt.py").write_text(
        f'API_KEY = "{long_sample_secret}"\n',
        encoding="utf-8",
    )
    _git(repo, ["add", ".env.example", ".envrc", "db.py", "auth.py", "bypass_attempt.py"])
    _git(repo, ["commit", "-m", "chore: add fixtures"])

    # Removing .envrc from HEAD must still be flagged in reachable history.
    _git(repo, ["rm", ".envrc"])
    _git(repo, ["commit", "-m", "fix: drop envrc from HEAD"])

    res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json"])
    assert res.returncode == 0, res.stderr
    payload = json.loads(res.stdout)
    hygiene = payload["hygiene"]

    assert payload["audit_passed"] is False
    assert ".envrc" in hygiene["env_files_committed"]

    rules_by_path = {(f["path"], f["rule"]) for f in hygiene["secret_findings"]}
    assert ("db.py", "db-uri-credentials") in rules_by_path
    assert ("auth.py", "generic-password-assignment") in rules_by_path
    assert ("auth.py", "jwt-token") in rules_by_path
    assert ("bypass_attempt.py", "hardcoded-secret-assignment") in rules_by_path
    # Genuine short template placeholder in .env.example is permitted.
    assert not any(f["path"] == ".env.example" for f in hygiene["secret_findings"])
    # Secret values must never leak in audit output.
    for leaked in (raw_pw, jwt_val, long_sample_secret, "supersecret"):
        assert leaked not in res.stdout


def test_verify_capstone_cap00_pass_and_missing_doc_fail(tmp_path: Path) -> None:
    repo = tmp_path / "cap00-repo"
    _init_repo(repo)
    (repo / ".gitignore").write_text(".venv/\n__pycache__/\n.pytest_cache/\n", encoding="utf-8")
    _git(repo, ["add", ".gitignore"])
    _git(repo, ["commit", "-m", "chore(init): seed repo"])

    seed_sha = _git(repo, ["rev-parse", "--short=7", "HEAD"])
    _git(repo, ["switch", "-c", "feat/validator"])
    (repo / "src").mkdir()
    (repo / "tests").mkdir()
    (repo / "src" / "validator.py").write_text(
        "from decimal import Decimal\ndef add_cents(a: str, b: str) -> Decimal:\n    return Decimal(a) + Decimal(b)\n",
        encoding="utf-8",
    )
    (repo / "tests" / "test_validator.py").write_text(
        "from decimal import Decimal\nfrom src.validator import add_cents\n"
        "def test_decimal():\n    assert add_cents('0.10', '0.20') == Decimal('0.30')\n",
        encoding="utf-8",
    )
    install_reference_adapter(repo, "cap-00", valid=True)
    _git(repo, ["add", "src", "tests", "beelzebub_adapter.py"])
    _git(repo, ["commit", "-m", "feat(core): add validator"])
    culprit_sha = _git(repo, ["rev-parse", "--short=7", "HEAD"])
    (repo / "BISECT_REPORT.md").write_text(
        f"# Bisect Report\nGood SHA: {seed_sha}\nCulprit SHA: {culprit_sha}\nFixed cleanly.\n",
        encoding="utf-8",
    )
    _git(repo, ["add", "BISECT_REPORT.md"])
    _git(repo, ["commit", "-m", "docs(bisect): document verified bisect SHAs"])

    _git(repo, ["switch", "main"])
    _git(repo, ["merge", "--no-ff", "feat/validator", "-m", "merge: accept feat/validator"])
    _git(repo, ["tag", "-a", "v0.1.0", "-m", "cap-00 release"])

    out_file = tmp_path / "cap00_verify.json"
    ok_res = _run_cmd(
        [
            sys.executable,
            str(VERIFY_CAPSTONE),
            "--capstone",
            "cap-00",
            "--repo",
            str(repo),
            "--json",
            "--out",
            str(out_file),
        ]
    )
    assert ok_res.returncode == 0, ok_res.stderr + ok_res.stdout
    ok_payload = json.loads(ok_res.stdout)
    assert ok_payload["schema_version"] == "beelzebub.verify_report.v2"
    assert ok_payload["rubric_version"] == "2026.12.v1"
    assert ok_payload["verified_passed"] is True
    assert ok_payload["conformance_passed"] is True
    assert ok_payload["essential_checks_skipped"] is False
    assert ok_payload["dirty_working_tree"] is False
    assert ok_payload["passing_score"] == 80
    assert ok_payload["git_audit_passed"] is True
    assert ok_payload["tests_passed"] is True
    assert ok_payload["failed_checks"] == []
    assert ok_payload["max_achievable_score"] == 100
    assert ok_payload["git_audit_digest"] != ok_payload["submission_digest"]
    assert ok_payload["suggested_grade_skeleton"]["provisional"] is True
    assert ok_payload["suggested_grade_skeleton"]["passed"] is False
    assert out_file.is_file()
    assert json.loads(out_file.read_text(encoding="utf-8"))["git_audit_digest"] == ok_payload["git_audit_digest"]

    # Removing BISECT_REPORT.md should cause deterministic failure.
    _git(repo, ["switch", "-c", "fix/remove-report"])
    _git(repo, ["rm", "BISECT_REPORT.md"])
    _git(repo, ["commit", "-m", "chore: drop bisect report"])
    _git(repo, ["switch", "main"])
    _git(repo, ["merge", "--no-ff", "fix/remove-report", "-m", "merge: drop report"])

    fail_res = _run_cmd(
        [
            sys.executable,
            str(VERIFY_CAPSTONE),
            "--capstone",
            "cap-00",
            "--repo",
            str(repo),
            "--json",
            "--skip-pytest",
        ]
    )
    assert fail_res.returncode == 2
    fail_payload = json.loads(fail_res.stdout)
    assert fail_payload["verified_passed"] is False
    assert "bisect-report-present" in fail_payload["failed_checks"]


def test_verify_capstone_cap05_pass_and_manifest_security_failures(tmp_path: Path) -> None:
    good_repo = tmp_path / "cap05-good"
    _init_repo(good_repo, name="Jeremie", email="jeremie@sim.local")
    (good_repo / ".gitignore").write_text(".venv/\n__pycache__/\n.pytest_cache/\n", encoding="utf-8")
    (good_repo / ".dockerignore").write_text(".env\n.git\ntests/\n", encoding="utf-8")
    (good_repo / "Dockerfile").write_text(
        'FROM python:3.12-slim\nUSER 10001\nENTRYPOINT ["uvicorn", "app.main:app"]\n',
        encoding="utf-8",
    )
    (good_repo / "PR_BOARD.md").write_text("# PR Board\nReviewed and approved.\n", encoding="utf-8")
    (good_repo / "POSTMORTEM.md").write_text("# Postmortem\nTimeline and root cause.\n", encoding="utf-8")
    (good_repo / "k8s").mkdir()
    (good_repo / "cloudrun").mkdir()
    (good_repo / "tests").mkdir()
    (good_repo / "k8s" / "deployment.yaml").write_text(
        """apiVersion: apps/v1
kind: Deployment
metadata:
  name: scorer
spec:
  selector:
    matchLabels:
      app: scorer
  template:
    metadata:
      labels:
        app: scorer
    spec:
      containers:
        - name: api
          image: scorer:v1
          resources:
            requests:
              cpu: "250m"
              memory: "512Mi"
            limits:
              memory: "1Gi"
          readinessProbe:
            httpGet:
              path: /ready
              port: 8000
          livenessProbe:
            httpGet:
              path: /live
              port: 8000
          lifecycle:
            preStop:
              exec:
                command: ["sh", "-c", "sleep 2"]
""",
        encoding="utf-8",
    )
    (good_repo / "k8s" / "hpa.yaml").write_text(
        """apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: scorer-hpa
spec:
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 65
""",
        encoding="utf-8",
    )
    (good_repo / "cloudrun" / "service.yaml").write_text(
        """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        run.googleapis.com/cpu-throttling: "true"
        run.googleapis.com/ingress: "all"
""",
        encoding="utf-8",
    )
    (good_repo / "src").mkdir()
    (good_repo / "src" / "scorer.py").write_text(
        "def score(x: float) -> float:\n    return round(x * 2.0, 4)\n", encoding="utf-8"
    )
    (good_repo / "tests" / "test_smoke.py").write_text(
        "from src.scorer import score\ndef test_ok():\n    assert score(0.25) == 0.5\n",
        encoding="utf-8",
    )
    install_reference_adapter(good_repo, "cap-05", valid=True)
    _git(good_repo, ["add", "."])
    _git(good_repo, ["commit", "-m", "chore(init): seed platform"])

    # Second author commit + canary PR + real revert
    _git(good_repo, ["switch", "-c", "feat/canary"])
    _git(good_repo, ["config", "user.name", "Ezra Sim"])
    _git(good_repo, ["config", "user.email", "ezra@sim.local"])
    (good_repo / "canary.txt").write_text("bad canary\n", encoding="utf-8")
    _git(good_repo, ["add", "canary.txt"])
    _git(good_repo, ["commit", "-m", "feat(canary): test change"])
    _git(good_repo, ["switch", "main"])
    _git(good_repo, ["config", "user.name", "Jeremie"])
    _git(good_repo, ["config", "user.email", "jeremie@sim.local"])
    _git(good_repo, ["merge", "--no-ff", "feat/canary", "-m", "merge: accept canary"])
    _git(good_repo, ["switch", "-c", "revert/canary"])
    _git(good_repo, ["revert", "--no-edit", "-m", "1", "HEAD"])
    _git(good_repo, ["switch", "main"])
    _git(good_repo, ["merge", "--no-ff", "revert/canary", "-m", "merge: revert canary"])
    _git(good_repo, ["tag", "-a", "v1.0.1", "-m", "hotfix release"])

    good_res = _run_cmd(
        [
            sys.executable,
            str(VERIFY_CAPSTONE),
            "--capstone",
            "cap-05",
            "--repo",
            str(good_repo),
            "--json",
        ]
    )
    assert good_res.returncode == 0, good_res.stderr + good_res.stdout
    good_payload = json.loads(good_res.stdout)
    assert good_payload["verified_passed"] is True
    assert good_payload["tests_passed"] is True

    # Broken cap-05 repo: invalid K8s Deployment + Cloud Run minScale=2 + static SA + roles/owner
    bad_repo = tmp_path / "cap05-bad"
    _init_repo(bad_repo, name="Jeremie", email="jeremie@sim.local")
    (bad_repo / ".dockerignore").write_text(".env\n", encoding="utf-8")
    (bad_repo / "Dockerfile").write_text("FROM python:3.12-slim\nUSER 10001\n", encoding="utf-8")
    (bad_repo / "PR_BOARD.md").write_text("# PR Board\n", encoding="utf-8")
    (bad_repo / "POSTMORTEM.md").write_text("# Postmortem\n", encoding="utf-8")
    (bad_repo / "k8s").mkdir()
    (bad_repo / "cloudrun").mkdir()
    (bad_repo / "config").mkdir()
    (bad_repo / "k8s" / "deployment.yaml").write_text(
        """apiVersion: apps/v1
kind: Deployment
metadata:
  name: broken-scorer
spec:
  template:
    spec:
      containers:
        - name: api
          image: scorer:broken
          resources:
            limits:
              memory: "128Mi"
          livenessProbe:
            httpGet:
              path: /live
              port: 8000
""",
        encoding="utf-8",
    )
    (bad_repo / "cloudrun" / "service.yaml").write_text(
        """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: broken-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "2"
""",
        encoding="utf-8",
    )
    (bad_repo / "config" / "sa.json").write_text(
        '{"type": "' + 'service_account", "project_id": "demo"}\n',
        encoding="utf-8",
    )
    (bad_repo / "config" / "iam.yaml").write_text(
        "role: roles/" + "owner\n",
        encoding="utf-8",
    )
    _git(bad_repo, ["add", "."])
    _git(bad_repo, ["commit", "-m", "chore: broken manifests"])
    _git(bad_repo, ["tag", "-a", "v0.1.0", "-m", "broken"])

    bad_res = _run_cmd(
        [
            sys.executable,
            str(VERIFY_CAPSTONE),
            "--capstone",
            "cap-05",
            "--repo",
            str(bad_repo),
            "--json",
            "--skip-pytest",
        ]
    )
    assert bad_res.returncode == 2
    bad_payload = json.loads(bad_res.stdout)
    assert bad_payload["verified_passed"] is False
    failed = set(bad_payload["failed_checks"])
    assert "k8s-deployment-valid" in failed
    assert "k8s-hpa-present" in failed
    assert "cloudrun-minscale-zero" in failed
    assert "iam-zero-static-keys-or-owner" in failed


def test_all_rubrics_unified_passing_score_and_criteria_sum() -> None:
    for idx in range(8):
        rubric_path = CAPSTONES_DIR / f"cap-0{idx}" / "GRADING_RUBRIC.json"
        assert rubric_path.is_file(), f"Missing {rubric_path}"
        data = json.loads(rubric_path.read_text(encoding="utf-8"))
        assert isinstance(data, dict), f"{rubric_path} should be a JSON object"
        assert data["passingScore"] == 80
        assert data["maxScore"] == 100
        criteria = data["criteria"]
        assert sum(int(item["maxScore"]) for item in criteria) == 100


def test_starter_datasets_and_doc_fixes_integrity() -> None:
    expected_datasets = [
        DATASETS_DIR / "cap-00" / "orders_dirty.csv",
        DATASETS_DIR / "cap-00" / "events_dirty.jsonl",
        DATASETS_DIR / "cap-01" / "day1_orders.jsonl",
        DATASETS_DIR / "cap-01" / "day2_orders.jsonl",
        DATASETS_DIR / "cap-01" / "merchants_day1.csv",
        DATASETS_DIR / "cap-01" / "merchants_day2_multichange.csv",
        DATASETS_DIR / "cap-02" / "cdc_stream_out_of_order.jsonl",
        DATASETS_DIR / "cap-04" / "fraud_labels.csv",
        DATASETS_DIR / "cap-04" / "feature_history.csv",
        DATASETS_DIR / "cap-06" / "runbooks_corpus.jsonl",
        DATASETS_DIR / "cap-06" / "golden_v1.jsonl",
    ]
    for path in expected_datasets:
        assert path.is_file(), f"Missing starter dataset: {path}"
        assert 0 < path.stat().st_size < 25 * 1024

    # cap-00 BOM + dirty cases
    orders_raw = (DATASETS_DIR / "cap-00" / "orders_dirty.csv").read_bytes()
    assert orders_raw.startswith(b"\xef\xbb\xbf")
    with (DATASETS_DIR / "cap-00" / "orders_dirty.csv").open(encoding="utf-8-sig") as fh:
        order_rows = list(csv.DictReader(fh))
    amounts = [row["amount"] for row in order_rows]
    assert "0.10" in amounts and "0.20" in amounts and "-45.50" in amounts and "NaN" in amounts

    events_lines = (DATASETS_DIR / "cap-00" / "events_dirty.jsonl").read_text(encoding="utf-8").splitlines()
    valid_events, bad_events = 0, 0
    for line in events_lines:
        try:
            json.loads(line)
            valid_events += 1
        except json.JSONDecodeError:
            bad_events += 1
    assert valid_events >= 6 and bad_events >= 2

    # cap-01 multichange merchant batch
    with (DATASETS_DIR / "cap-01" / "merchants_day2_multichange.csv").open(encoding="utf-8") as fh:
        m_rows = list(csv.DictReader(fh))
    assert sum(1 for r in m_rows if r["merchant_id"] == "M-001") >= 2

    # cap-02 out-of-order version=3 before version=1 + poison pill
    cdc_versions = []
    cdc_bad = 0
    for line in (DATASETS_DIR / "cap-02" / "cdc_stream_out_of_order.jsonl").read_text(encoding="utf-8").splitlines():
        try:
            obj = json.loads(line)
            if obj.get("event_id") == "evt-002":
                cdc_versions.append(obj["version"])
        except json.JSONDecodeError:
            cdc_bad += 1
    assert cdc_versions == [3, 1, 2]
    assert cdc_bad >= 1

    # cap-04 labels + future leak + stale TTL + cold start
    with (DATASETS_DIR / "cap-04" / "fraud_labels.csv").open(encoding="utf-8") as fh:
        labels = list(csv.DictReader(fh))
    with (DATASETS_DIR / "cap-04" / "feature_history.csv").open(encoding="utf-8") as fh:
        features = list(csv.DictReader(fh))
    assert len(labels) == 200
    assert sum(int(r["is_fraud"]) for r in labels) == 6
    feat_users = {r["user_id"] for r in features}
    cold_users = {r["user_id"] for r in labels if r["slice_tag"] == "cold_start"}
    assert len(cold_users) >= 5 and cold_users.isdisjoint(feat_users)
    assert any(r["is_synthetic_leak"] == "1" for r in features)

    # cap-06 20 runbooks (2 injected) + 20 stratified golden queries
    runbooks = [
        json.loads(line)
        for line in (DATASETS_DIR / "cap-06" / "runbooks_corpus.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    golden = [
        json.loads(line)
        for line in (DATASETS_DIR / "cap-06" / "golden_v1.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    assert len(runbooks) == 20
    assert sum(1 for rb in runbooks if rb["contains_injection"]) == 2
    assert len(golden) == 20
    slices = {s: sum(1 for q in golden if q["slice"] == s) for s in {q["slice"] for q in golden}}
    assert slices == {
        "exact_code": 5,
        "semantic_paraphrase": 5,
        "regional_terms": 5,
        "prompt_injection": 5,
    }

    # Compose files & doc fixes
    for cap_id in ("cap-01", "cap-02", "cap-05", "cap-06", "cap-07"):
        assert (CAPSTONES_DIR / cap_id / "docker-compose.yml").is_file()
    assert (CAPSTONES_DIR / "cap-05" / "prometheus.yml").is_file()
    assert (CAPSTONES_DIR / "cap-07" / "prometheus.yml").is_file()
    cap02_spec = (CAPSTONES_DIR / "cap-02" / "SPEC.md").read_text(encoding="utf-8")
    assert "except Exception: pass" not in cap02_spec
    cap02_gh = (CAPSTONES_DIR / "cap-02" / "GITHUB_MODE.md").read_text(encoding="utf-8")
    assert "project-beelzebub-vc" in cap02_gh
    cap07_gh = (CAPSTONES_DIR / "cap-07" / "GITHUB_MODE.md").read_text(encoding="utf-8")
    assert "run: python3 capstones/tools/git_audit.py ." not in cap07_gh

    # Verify cap-05 & cap-07 specs document preStop without leaking teammate defect spoilers
    cap02_spec = (CAPSTONES_DIR / "cap-02" / "SPEC.md").read_text(encoding="utf-8")
    assert "--repo ~/beelzebub-capstones/cap-02/workspace-you" in cap02_spec
    assert "--repo ~/beelzebub-capstones/cap-02/origin.git" not in cap02_spec
    cap05_spec = (CAPSTONES_DIR / "cap-05" / "SPEC.md").read_text(encoding="utf-8")
    assert "lifecycle.preStop" in cap05_spec
    assert "128Mi" not in cap05_spec
    assert "hotfix/canary-probes-memory" not in cap05_spec
    assert "restore readinessProbe and 1Gi memory limit" not in cap05_spec
    cap06_spec = (CAPSTONES_DIR / "cap-06" / "SPEC.md").read_text(encoding="utf-8")
    assert "regional_terms" in cap06_spec
    assert "manglish_regional" not in cap06_spec
    cap07_spec = (CAPSTONES_DIR / "cap-07" / "SPEC.md").read_text(encoding="utf-8")
    assert "lifecycle.preStop" in cap07_spec
    assert "GCP_OWNER_SA_KEY_JSON" not in cap07_spec
    assert "fix/cache-bypass" not in cap07_spec

    # Verify new cap-03 generator, cap-05 drift CSVs (PSI > 0.25), and cap-07 bundle
    gen_out = CAPSTONES_DIR.parent / "incidents"  # unused; generate inside pytest tmp below in dedicated test
    del gen_out
    assert (DATASETS_DIR / "cap-03" / "generate_events.py").is_file()
    assert (DATASETS_DIR / "cap-07" / "README.md").is_file()
    assert (DATASETS_DIR / "cap-07" / "sample_events.jsonl").is_file()
    assert (DATASETS_DIR / "cap-07" / "sample_runbooks.jsonl").is_file()

    with (DATASETS_DIR / "cap-05" / "baseline_features.csv").open(encoding="utf-8") as fh:
        base_probs = [float(r["predicted_prob"]) for r in csv.DictReader(fh)]
    with (DATASETS_DIR / "cap-05" / "drifted_features.csv").open(encoding="utf-8") as fh:
        drift_rows = list(csv.DictReader(fh))
        drift_probs = [float(r["predicted_prob"]) for r in drift_rows]
    assert len(base_probs) >= 100 and len(drift_probs) >= 100
    assert any(r["velocity_1h"] == "" for r in drift_rows)

    lo, hi = min(base_probs), max(base_probs)
    edges = [lo + (hi - lo) * i / 10 for i in range(11)]
    psi = 0.0
    for b in range(10):
        b_cnt = sum(1 for v in base_probs if (edges[b] <= v < edges[b + 1]) or (b == 9 and v >= edges[b]) or (b == 0 and v < edges[0]))
        d_cnt = sum(1 for v in drift_probs if (edges[b] <= v < edges[b + 1]) or (b == 9 and v >= edges[b]) or (b == 0 and v < edges[0]))
        p = max(b_cnt / len(base_probs), 1e-6)
        q = max(d_cnt / len(drift_probs), 1e-6)
        psi += (q - p) * math.log(q / p)
    assert psi > 0.25


def test_setup_team_sim_solo_custom_cast_seed_datasets_and_strict_hooks(tmp_path: Path) -> None:
    # 1. --teammates 0 solo protected-main mode + --seed-datasets
    solo_dir = tmp_path / "sim-solo"
    solo_res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-00",
            "--out",
            str(solo_dir),
            "--teammates",
            "0",
            "--seed-datasets",
        ]
    )
    assert solo_res.returncode == 0, solo_res.stderr
    assert (solo_dir / "workspace-you" / "PR_BOARD.md").is_file()
    assert not (solo_dir / "PR_BOARD.md").exists()
    assert not (solo_dir / "workspace-teammate").exists()
    assert (solo_dir / "workspace-you" / "data" / "orders_dirty.csv").is_file()
    assert (solo_dir / "workspace-you" / "data" / "events_dirty.jsonl").is_file()

    # 2. --teammates 3 + repeatable --member + --strict-hooks
    cast_dir = tmp_path / "sim-three"
    cast_res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-05",
            "--out",
            str(cast_dir),
            "--teammates",
            "3",
            "--member",
            "Ezra Alpha <ezra1@sim.local>:developer",
            "--member",
            "Jasmin One <jasmin1@sim.local>:reviewer",
            "--member",
            "Jasmin Two <jasmin2@sim.local>:security",
            "--strict-hooks",
        ]
    )
    assert cast_res.returncode == 0, cast_res.stderr
    assert _git(cast_dir / "workspace-teammate", ["config", "user.name"]) == "Ezra Alpha"
    assert _git(cast_dir / "workspace-reviewer", ["config", "user.name"]) == "Jasmin One"
    assert _git(cast_dir / "workspace-agent-3", ["config", "user.name"]) == "Jasmin Two"
    pr_board = (cast_dir / "workspace-you" / "PR_BOARD.md").read_text(encoding="utf-8")
    assert "Jasmin Two" in pr_board and "security" in pr_board

    you_ws = cast_dir / "workspace-you"
    # Strict hooks block force-push to main even with BEELZEBUB_SIM_ADMIN=1
    _git(you_ws, ["checkout", "-b", "feat/ok"])
    (you_ws / "ok.txt").write_text("clean\n", encoding="utf-8")
    _git(you_ws, ["add", "ok.txt"])
    _git(you_ws, ["commit", "-m", "feat: add clean file"])
    assert _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/ok"]).returncode == 0

    _git(you_ws, ["checkout", "main"])
    _git(you_ws, ["commit", "--amend", "--no-edit", "-m", "chore(init): amended root"])
    force_main = _run_cmd(
        ["git", "-C", str(you_ws), "push", "--force", "origin", "main"],
        env={"BEELZEBUB_SIM_ADMIN": "1"},
    )
    assert force_main.returncode != 0
    assert "[strict-hooks]" in force_main.stderr

    # Strict hooks block deleting main even with BEELZEBUB_SIM_ADMIN=1
    del_main = _run_cmd(
        ["git", "-C", str(you_ws), "push", "origin", ":main"],
        env={"BEELZEBUB_SIM_ADMIN": "1"},
    )
    assert del_main.returncode != 0
    assert "[strict-hooks]" in del_main.stderr

    # Strict hooks block .env and *.key on feature branches, while permitting .env.example
    _git(you_ws, ["reset", "--hard", "origin/main"])
    _git(you_ws, ["checkout", "-b", "feat/secrets"])
    (you_ws / ".env").write_text("BAD=1\n", encoding="utf-8")
    _git(you_ws, ["add", "-f", ".env"])
    _git(you_ws, ["commit", "-m", "chore: accidental env"])
    push_env = _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/secrets"])
    assert push_env.returncode != 0
    assert "[strict-hooks]" in push_env.stderr

    _git(you_ws, ["reset", "--hard", "origin/main"])
    (you_ws / "prod.key").write_text("KEYDATA\n", encoding="utf-8")
    _git(you_ws, ["add", "-f", "prod.key"])
    _git(you_ws, ["commit", "-m", "chore: accidental key"])
    push_key = _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/secrets"])
    assert push_key.returncode != 0
    assert "[strict-hooks]" in push_key.stderr

    _git(you_ws, ["reset", "--hard", "origin/main"])
    (you_ws / ".env.example").write_text("PORT=8000\n", encoding="utf-8")
    _git(you_ws, ["add", ".env.example"])
    _git(you_ws, ["commit", "-m", "docs: add env example"])
    push_example = _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/secrets"])
    assert push_example.returncode == 0, push_example.stderr


def test_verify_capstone_venv_detection_sha_check_cap03_and_cap07(tmp_path: Path) -> None:
    # 1. cap-00: .venv/bin/pytest auto-detection + invalid SHA rejection & rubric deduction
    repo00 = tmp_path / "cap00-venv"
    _init_repo(repo00)
    (repo00 / ".gitignore").write_text(".venv/\n__pycache__/\n", encoding="utf-8")
    _git(repo00, ["add", ".gitignore"])
    _git(repo00, ["commit", "-m", "chore(init): seed"])

    venv_bin = repo00 / ".venv" / "bin"
    venv_bin.mkdir(parents=True)
    mock_pytest = venv_bin / "pytest"
    mock_pytest.write_text("#!/bin/sh\necho '1 passed from repo-venv'\nexit 0\n", encoding="utf-8")
    os.chmod(mock_pytest, 0o755)

    _git(repo00, ["switch", "-c", "feat/bisect-bad-sha"])
    (repo00 / "src").mkdir()
    (repo00 / "tests").mkdir()
    (repo00 / "src" / "app.py").write_text("def double(x: int) -> int:\n    return x * 2\n", encoding="utf-8")
    (repo00 / "tests" / "test_app.py").write_text(
        "from src.app import double\ndef test_x():\n    assert double(3) == 6\n", encoding="utf-8"
    )
    (repo00 / "BISECT_REPORT.md").write_text(
        "# Bisect\nCulprit SHA: deadbeef99\n",
        encoding="utf-8",
    )
    install_reference_adapter(repo00, "cap-00", valid=True)
    _git(repo00, ["add", "src", "tests", "BISECT_REPORT.md", "beelzebub_adapter.py"])
    _git(repo00, ["commit", "-m", "feat: add app with bogus sha"])
    _git(repo00, ["switch", "main"])
    _git(repo00, ["merge", "--no-ff", "feat/bisect-bad-sha", "-m", "merge: add app"])
    _git(repo00, ["tag", "-a", "v0.1.0", "-m", "rel"])

    res00 = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-00", "--repo", str(repo00), "--json"]
    )
    assert res00.returncode == 2
    p00 = json.loads(res00.stdout)
    pytest_chk = next(c for c in p00["checks"] if c["id"] == "pytest-suite")
    assert pytest_chk["passed"] is True and ".venv/bin/pytest" in pytest_chk["detail"]
    assert "bisect-shas-valid" in p00["failed_checks"]
    assert p00["max_achievable_score"] == 80

    # 2. cap-03: mock `go` toolchain executes `go test -race ./...` when present
    repo03 = tmp_path / "cap03-go"
    _init_repo(repo03)
    (repo03 / "go.mod").write_text("module example.com/cap03\ngo 1.23\n", encoding="utf-8")
    (repo03 / "pool_test.go").write_text(
        'package main\nimport "testing"\nfunc TestPool(t *testing.T) {\n\tgot := 2 + 2\n\tif got != 4 {\n\t\tt.Fatalf("bad")\n\t}\n}\n',
        encoding="utf-8",
    )
    install_reference_adapter(repo03, "cap-03", valid=True)
    _git(repo03, ["add", "go.mod", "pool_test.go", "beelzebub_adapter.py"])
    _git(repo03, ["commit", "-m", "chore(init): seed go repo"])
    _git(repo03, ["switch", "-c", "feat/bench"])
    (repo03 / "BENCHMARK_AND_DESIGN.md").write_text("# Bench\n100k rows/sec.\n", encoding="utf-8")
    _git(repo03, ["add", "BENCHMARK_AND_DESIGN.md"])
    _git(repo03, ["commit", "-m", "docs: add benchmark doc"])
    _git(repo03, ["switch", "main"])
    _git(repo03, ["merge", "--no-ff", "feat/bench", "-m", "merge: feat/bench"])
    _git(repo03, ["tag", "-a", "v0.1.0", "-m", "rel"])

    mock_bin = tmp_path / "mock-go-bin"
    mock_bin.mkdir()
    fake_go = mock_bin / "go"
    fake_go.write_text("#!/bin/sh\necho 'ok example.com/cap03 0.01s'\nexit 0\n", encoding="utf-8")
    os.chmod(fake_go, 0o755)
    res03 = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-03", "--repo", str(repo03), "--json"],
        env={"PATH": f"{mock_bin}:{os.environ.get('PATH', '')}"},
    )
    assert res03.returncode == 0, res03.stderr + res03.stdout
    p03 = json.loads(res03.stdout)
    sys_chk = next(c for c in p03["checks"] if c["id"] == "systems-test-suite")
    assert sys_chk["passed"] is True and sys_chk["skipped"] is False
    assert p03["verified_passed"] is True
    assert p03["conformance_passed"] is True

    # 3. cap-07: verifies deploy/sql/*.sql + HPA YAML + full rubric deductions
    repo07 = tmp_path / "cap07-bad"
    _init_repo(repo07)
    (repo07 / "PR_BOARD.md").write_text("# PR Board\n", encoding="utf-8")
    (repo07 / ".github" / "workflows").mkdir(parents=True)
    (repo07 / ".github" / "workflows" / "ci.yml").write_text("name: ci\n", encoding="utf-8")
    (repo07 / "deploy").mkdir()
    (repo07 / "deploy" / "k8s-serving.yaml").write_text(
        """apiVersion: apps/v1
kind: Deployment
metadata:
  name: platform
spec:
  selector:
    matchLabels:
      app: platform
  template:
    metadata:
      labels:
        app: platform
    spec:
      containers:
        - name: api
          image: platform:v1
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              memory: "512Mi"
          readinessProbe:
            httpGet:
              path: /ready
              port: 8000
          livenessProbe:
            httpGet:
              path: /live
              port: 8000
          lifecycle:
            preStop:
              exec:
                command: ["sh", "-c", "sleep 2"]
---
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: platform-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
""",
        encoding="utf-8",
    )
    _git(repo07, ["add", "."])
    _git(repo07, ["commit", "-m", "chore: seed incomplete cap-07"])
    res07 = _run_cmd(
        [
            sys.executable,
            str(VERIFY_CAPSTONE),
            "--capstone",
            "cap-07",
            "--repo",
            str(repo07),
            "--json",
            "--skip-pytest",
        ]
    )
    assert res07.returncode == 2
    p07 = json.loads(res07.stdout)
    failed07 = set(p07["failed_checks"])
    assert "pgvector-sql-present" in failed07
    assert "k8s-hpa-present" in failed07
    assert "capacity-sheet-present" in failed07
    assert "staff-adr-present" in failed07
    # end-to-end (20) + capacity/adr (20) + deploy/finops (15) + git-tech-lead (15) = 70 deducted -> max 30
    assert p07["max_achievable_score"] == 30

    # 4. Deterministic cap-03 event generator smoke check
    gen_file = tmp_path / "events.ndjson"
    gen_res = _run_cmd(
        [
            sys.executable,
            str(DATASETS_DIR / "cap-03" / "generate_events.py"),
            "--rows",
            "100",
            "--format",
            "ndjson",
            "--out",
            str(gen_file),
            "--seed",
            "42",
        ]
    )
    assert gen_res.returncode == 0, gen_res.stderr
    assert len(gen_file.read_text(encoding="utf-8").splitlines()) == 100


def test_phase6_strict_hooks_merge_and_case_bypass_blocked(tmp_path: Path) -> None:
    sim_dir = tmp_path / "sim-strict-merge"
    res = _run_cmd(
        [
            sys.executable,
            str(SETUP_TEAM_SIM),
            "--capstone",
            "cap-02",
            "--out",
            str(sim_dir),
            "--teammates",
            "1",
            "--strict-hooks",
        ]
    )
    assert res.returncode == 0, res.stderr
    you_ws = sim_dir / "workspace-you"

    # 1. Uppercase .ENV must be blocked by lowercased strict pre-receive check.
    _git(you_ws, ["switch", "-c", "feat/upper-env"])
    (you_ws / ".ENV").write_text("SECRET=1\n", encoding="utf-8")
    _git(you_ws, ["add", "-f", ".ENV"])
    _git(you_ws, ["commit", "-m", "chore: uppercase env"])
    push_upper = _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/upper-env"])
    assert push_upper.returncode != 0
    assert "[strict-hooks]" in push_upper.stderr

    # 2. Secret file introduced inside a merge commit (-m flag on git diff-tree) must be blocked.
    _git(you_ws, ["switch", "main"])
    _git(you_ws, ["switch", "-c", "feat/side"])
    (you_ws / "side.txt").write_text("side\n", encoding="utf-8")
    _git(you_ws, ["add", "side.txt"])
    _git(you_ws, ["commit", "-m", "feat: side change"])

    _git(you_ws, ["switch", "main"])
    _git(you_ws, ["switch", "-c", "feat/merge-smuggle"])
    (you_ws / "base.txt").write_text("base\n", encoding="utf-8")
    _git(you_ws, ["add", "base.txt"])
    _git(you_ws, ["commit", "-m", "feat: base change"])
    _git(you_ws, ["merge", "--no-ff", "--no-commit", "feat/side"])
    (you_ws / ".env").write_text("SMUGGLED=1\n", encoding="utf-8")
    _git(you_ws, ["add", "-f", ".env"])
    _git(you_ws, ["commit", "-m", "merge: smuggle env inside merge commit"])

    push_merge = _run_cmd(["git", "-C", str(you_ws), "push", "-u", "origin", "feat/merge-smuggle"])
    assert push_merge.returncode != 0
    assert "[strict-hooks]" in push_merge.stderr


def test_phase6_git_audit_annotated_tag_dirty_tree_main_revert_and_unquoted_secrets(
    tmp_path: Path,
) -> None:
    repo = tmp_path / "phase6-audit"
    _init_repo(repo)
    (repo / "app.py").write_text("VALUE = 1\n", encoding="utf-8")
    _git(repo, ["add", "app.py"])
    _git(repo, ["commit", "-m", "chore(init): seed"])

    # Lightweight tag alone fails --require-tag.
    _git(repo, ["tag", "v0.0.1-light"])
    light_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json", "--require-tag"])
    assert light_res.returncode == 0
    light_payload = json.loads(light_res.stdout)
    assert light_payload["audit_passed"] is False
    tag_chk = next(c for c in light_payload["policy_checks"] if c["name"] == "require-tag")
    assert tag_chk["passed"] is False

    # Annotated tag passes --require-tag.
    _git(repo, ["tag", "-a", "v0.1.0", "-m", "annotated release"])
    ann_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json", "--require-tag"])
    assert json.loads(ann_res.stdout)["audit_passed"] is True

    # Revert on an unmerged side branch must NOT satisfy --require-revert for main.
    _git(repo, ["switch", "-c", "feat/side-revert"])
    (repo / "tmp.py").write_text("TMP = 1\n", encoding="utf-8")
    _git(repo, ["add", "tmp.py"])
    _git(repo, ["commit", "-m", "feat: temp"])
    _git(repo, ["revert", "--no-edit", "HEAD"])
    _git(repo, ["switch", "main"])
    side_rev_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json", "--require-revert"])
    side_rev_payload = json.loads(side_rev_res.stdout)
    assert side_rev_payload["history"]["real_revert_commits"] == 1
    assert side_rev_payload["history"]["main_real_revert_commits"] == 0
    assert side_rev_payload["audit_passed"] is False

    # Merging the revert onto main satisfies --require-revert.
    _git(repo, ["merge", "--no-ff", "feat/side-revert", "-m", "merge: bring revert to main"])
    main_rev_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json", "--require-revert"])
    assert json.loads(main_rev_res.stdout)["audit_passed"] is True

    # Dirty untracked file triggers working-tree-clean failure in policy_checks.
    (repo / "scratch.txt").write_text("dirty\n", encoding="utf-8")
    dirty_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json"])
    dirty_payload = json.loads(dirty_res.stdout)
    assert dirty_payload["audit_passed"] is False
    wt_chk = next(c for c in dirty_payload["policy_checks"] if c["name"] == "working-tree-clean")
    assert wt_chk["passed"] is False
    (repo / "scratch.txt").unlink()

    # Unquoted secret and GCP service-account JSON detection without leaking secret values.
    unquoted_tok = "sk_live_" + "9f8e7d6c5b4a3210"
    (repo / "creds.yaml").write_text(f"API_KEY: {unquoted_tok}\n", encoding="utf-8")
    (repo / "svc.txt").write_text('{"type": "service_account", "project_id": "demo"}\n', encoding="utf-8")
    _git(repo, ["add", "creds.yaml", "svc.txt"])
    _git(repo, ["commit", "-m", "chore: leak unquoted secret and sa json"])
    sec_res = _run_cmd([sys.executable, str(GIT_AUDIT), str(repo), "--json"])
    sec_payload = json.loads(sec_res.stdout)
    rules = {(f["path"], f["rule"]) for f in sec_payload["hygiene"]["secret_findings"]}
    assert ("creds.yaml", "unquoted-secret-assignment") in rules
    assert ("svc.txt", "gcp-service-account-json") in rules
    assert unquoted_tok not in sec_res.stdout


def test_phase6_verify_capstone_tightened_gates(tmp_path: Path) -> None:
    # 1. Bare repo without --skip-pytest must fail verified_passed (passes only with --skip-pytest).
    sim_dir = tmp_path / "bare-gate"
    assert _run_cmd(
        [sys.executable, str(SETUP_TEAM_SIM), "--capstone", "cap-00", "--out", str(sim_dir), "--teammates", "0"]
    ).returncode == 0
    origin_git = sim_dir / "origin.git"
    you_ws = sim_dir / "workspace-you"
    seed_sha = _git(you_ws, ["rev-parse", "--short=7", "HEAD"])
    _git(you_ws, ["switch", "-c", "feat/cap00"])
    (you_ws / "src").mkdir()
    (you_ws / "tests").mkdir()
    (you_ws / "src" / "app.py").write_text("def add_one(v: int) -> int:\n    return v + 1\n", encoding="utf-8")
    (you_ws / "tests" / "test_app.py").write_text(
        "from src.app import add_one\ndef test_x():\n    assert add_one(1) == 2\n", encoding="utf-8"
    )
    install_reference_adapter(you_ws, "cap-00", valid=True)
    _git(you_ws, ["add", "src", "tests", "beelzebub_adapter.py"])
    _git(you_ws, ["commit", "-m", "feat: add app"])
    culprit_sha = _git(you_ws, ["rev-parse", "--short=7", "HEAD"])
    # Include a sha256: digest to verify sha256 digests are ignored while real SHAs count >= 2.
    (you_ws / "BISECT_REPORT.md").write_text(
        f"# Bisect\nGood: {seed_sha}\nCulprit: {culprit_sha}\nImage: sha256:deadbeef12345678\n",
        encoding="utf-8",
    )
    _git(you_ws, ["add", "BISECT_REPORT.md"])
    _git(you_ws, ["commit", "-m", "docs: add bisect report"])
    _git(you_ws, ["switch", "main"])
    _git(you_ws, ["merge", "--no-ff", "feat/cap00", "-m", "merge: cap00"])
    _git(you_ws, ["tag", "-a", "v0.1.0", "-m", "rel"])
    _git(you_ws, ["push", "origin", "main", "--tags"], env={"BEELZEBUB_SIM_ADMIN": "1"})

    bare_fail = _run_cmd([sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-00", "--repo", str(origin_git), "--json"])
    assert bare_fail.returncode == 2
    assert json.loads(bare_fail.stdout)["verified_passed"] is False

    # In verifier v2, skipping essential checks on a bare repo still cannot award verified_passed=True.
    bare_skip = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-00", "--repo", str(origin_git), "--json", "--skip-pytest"]
    )
    assert bare_skip.returncode == 2
    bare_skip_payload = json.loads(bare_skip.stdout)
    assert bare_skip_payload["git_audit_passed"] is True
    assert bare_skip_payload["essential_checks_skipped"] is True
    assert bare_skip_payload["verified_passed"] is False

    # Running on the working-tree checkout passes cleanly.
    ws_ok = _run_cmd([sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-00", "--repo", str(you_ws), "--json"])
    assert ws_ok.returncode == 0, ws_ok.stderr + ws_ok.stdout
    assert json.loads(ws_ok.stdout)["verified_passed"] is True

    # 2. cap-00 single SHA (plus a sha256: image digest) fails >= 2 SHA check.
    _git(you_ws, ["switch", "-c", "fix/one-sha"])
    (you_ws / "BISECT_REPORT.md").write_text(
        f"# Bisect\nOnly culprit: {culprit_sha}\nDigest: sha256:abcdef0123456789\n",
        encoding="utf-8",
    )
    _git(you_ws, ["add", "BISECT_REPORT.md"])
    _git(you_ws, ["commit", "-m", "docs: single sha only"])
    _git(you_ws, ["switch", "main"])
    _git(you_ws, ["merge", "--no-ff", "fix/one-sha", "-m", "merge: one sha"])
    one_sha_res = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-00", "--repo", str(you_ws), "--json", "--skip-pytest"]
    )
    assert one_sha_res.returncode == 2
    assert "bisect-shas-valid" in json.loads(one_sha_res.stdout)["failed_checks"]

    # 3. cap-04 required manifest keys & >= 0.90 conventional commit rate.
    repo04 = tmp_path / "cap04-manifest"
    _init_repo(repo04)
    (repo04 / ".gitignore").write_text(".venv/\n__pycache__/\n.pytest_cache/\n", encoding="utf-8")
    (repo04 / "src").mkdir()
    (repo04 / "tests").mkdir()
    (repo04 / "artifacts").mkdir()
    (repo04 / "src" / "pipe.py").write_text("def run(x: int) -> int:\n    return x + 1\n", encoding="utf-8")
    (repo04 / "tests" / "test_pipe.py").write_text(
        "from src.pipe import run\ndef test_p():\n    assert run(1) == 2\n", encoding="utf-8"
    )
    (repo04 / "artifacts" / "lineage_manifest.json").write_text('{"git_sha": "abc"}', encoding="utf-8")
    install_reference_adapter(repo04, "cap-04", valid=True)
    _git(repo04, ["add", "."])
    _git(repo04, ["commit", "-m", "chore(init): seed cap04"])
    _git(repo04, ["tag", "-a", "v0.4.0", "-m", "cap04"])
    res04_bad = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-04", "--repo", str(repo04), "--json"]
    )
    assert res04_bad.returncode == 2
    assert "lineage-manifest-valid" in json.loads(res04_bad.stdout)["failed_checks"]

    (repo04 / "artifacts" / "lineage_manifest.json").write_text(
        json.dumps(
            {
                "git_sha": "abc1234",
                "dataset_sha256": "deadbeef" * 8,
                "model_signature": {"inputs": ["x"], "outputs": ["prob"]},
                "hyperparams": {"max_depth": 4},
                "seed": 42,
                "registry_alias": "champion",
            }
        ),
        encoding="utf-8",
    )
    _git(repo04, ["add", "artifacts/lineage_manifest.json"])
    _git(repo04, ["commit", "-m", "feat(lineage): complete manifest"])
    res04_ok = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-04", "--repo", str(repo04), "--json"]
    )
    assert res04_ok.returncode == 0, res04_ok.stderr + res04_ok.stdout
    assert json.loads(res04_ok.stdout)["verified_passed"] is True

    # 4. cap-05 Dockerfile ending in USER root, missing K8s requests, Cloud Run cpu-throttling=false,
    #    paid ingress, and forbidden IAM/key patterns.
    repo05 = tmp_path / "cap05-hardened"
    _init_repo(repo05)
    (repo05 / ".dockerignore").write_text(".env\n", encoding="utf-8")
    (repo05 / "Dockerfile").write_text("FROM python:3.12-slim\nUSER 10001\nUSER root\n", encoding="utf-8")
    (repo05 / "PR_BOARD.md").write_text("# PR Board\n", encoding="utf-8")
    (repo05 / "POSTMORTEM.md").write_text("# Postmortem\n", encoding="utf-8")
    (repo05 / "k8s").mkdir()
    (repo05 / "cloudrun").mkdir()
    (repo05 / "infra").mkdir()
    (repo05 / "k8s" / "deployment.yaml").write_text(
        """apiVersion: apps/v1
kind: Deployment
metadata:
  name: scorer
spec:
  selector:
    matchLabels:
      app: scorer
  template:
    metadata:
      labels:
        app: scorer
    spec:
      containers:
        - name: api
          image: scorer:v1
          resources:
            limits:
              memory: "512Mi"
          readinessProbe:
            httpGet: {path: /ready, port: 8000}
          livenessProbe:
            httpGet: {path: /live, port: 8000}
          lifecycle:
            preStop:
              exec: {command: ["sleep", "2"]}
""",
        encoding="utf-8",
    )
    (repo05 / "cloudrun" / "service.yaml").write_text(
        """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        run.googleapis.com/cpu-throttling: "false"
        run.googleapis.com/ingress: "internal-and-cloud-load-balancing"
""",
        encoding="utf-8",
    )
    (repo05 / "infra" / "iam.tf").write_text('role = "roles/resourcemanager.projectIamAdmin"\n', encoding="utf-8")
    _git(repo05, ["add", "."])
    _git(repo05, ["commit", "-m", "chore: seed bad cap05"])
    _git(repo05, ["tag", "-a", "v1.0.1", "-m", "rel"])
    res05 = _run_cmd(
        [sys.executable, str(VERIFY_CAPSTONE), "--capstone", "cap-05", "--repo", str(repo05), "--json", "--skip-pytest"]
    )
    assert res05.returncode == 2
    failed05 = set(json.loads(res05.stdout)["failed_checks"])
    assert {
        "dockerfile-non-root",
        "k8s-deployment-valid",
        "k8s-hpa-present",
        "cloudrun-minscale-zero",
        "iam-zero-static-keys-or-owner",
    } <= failed05


def test_phase7_multistage_dockerfile_cloudrun_annotations_and_cap02_rubric(tmp_path: Path) -> None:
    def _seed_cap05_base(repo: Path, dockerfile_text: str, cloudrun_yaml: str) -> dict[str, object]:
        _init_repo(repo)
        (repo / ".dockerignore").write_text(".env\n", encoding="utf-8")
        (repo / "Dockerfile").write_text(dockerfile_text, encoding="utf-8")
        (repo / "PR_BOARD.md").write_text("# PR Board\n", encoding="utf-8")
        (repo / "POSTMORTEM.md").write_text("# Postmortem\n", encoding="utf-8")
        (repo / "k8s").mkdir()
        (repo / "cloudrun").mkdir()
        (repo / "k8s" / "deployment.yaml").write_text(
            """apiVersion: apps/v1
kind: Deployment
metadata:
  name: scorer
spec:
  selector:
    matchLabels:
      app: scorer
  template:
    metadata:
      labels:
        app: scorer
    spec:
      containers:
        - name: api
          image: scorer:v1
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              memory: "512Mi"
          readinessProbe:
            httpGet: {path: /ready, port: 8000}
          livenessProbe:
            httpGet: {path: /live, port: 8000}
          lifecycle:
            preStop:
              exec: {command: ["sleep", "2"]}
""",
            encoding="utf-8",
        )
        (repo / "k8s" / "hpa.yaml").write_text(
            """apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: scorer-hpa
spec:
  minReplicas: 1
  maxReplicas: 4
""",
            encoding="utf-8",
        )
        (repo / "cloudrun" / "service.yaml").write_text(cloudrun_yaml, encoding="utf-8")
        _git(repo, ["add", "."])
        _git(repo, ["commit", "-m", "chore: seed cap05 phase7 fixture"])
        _git(repo, ["tag", "-a", "v1.0.0", "-m", "rel"])
        res = _run_cmd(
            [
                sys.executable,
                str(VERIFY_CAPSTONE),
                "--capstone",
                "cap-05",
                "--repo",
                str(repo),
                "--json",
                "--skip-pytest",
            ]
        )
        assert res.returncode in {0, 2}, res.stderr + res.stdout
        return json.loads(res.stdout)

    # 1. Multi-stage Dockerfile with USER 10001 only in builder stage must fail final stage root check.
    multi_root = _seed_cap05_base(
        tmp_path / "cap05-multistage-root",
        "FROM python:3.12 AS builder\nUSER 10001\nRUN echo build\nFROM python:3.12-slim\nCMD [\"app\"]\n",
        """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
""",
    )
    assert "dockerfile-non-root" in multi_root["failed_checks"]

    # 2. Multi-stage Dockerfile with USER 10001 after the final FROM passes.
    multi_ok = _seed_cap05_base(
        tmp_path / "cap05-multistage-ok",
        "FROM python:3.12 AS builder\nUSER root\nFROM python:3.12-slim\nUSER 10001\nCMD [\"app\"]\n",
        """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        run.googleapis.com/scalingMode: "manual"
        run.googleapis.com/manualInstanceCount: "0"
""",
    )
    assert "dockerfile-non-root" not in multi_ok["failed_checks"]
    assert "cloudrun-minscale-zero" not in multi_ok["failed_checks"]

    # 3. Cloud Run bypasses via run.googleapis.com/minScale, manualInstanceCount, and scalingMode=manual.
    cr_bypasses = [
        (
            "doc-run-minscale",
            """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
  annotations:
    run.googleapis.com/minScale: "1"
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
""",
        ),
        (
            "tmpl-run-minscale",
            """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
        run.googleapis.com/minScale: "2"
""",
        ),
        (
            "doc-manual-count",
            """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
  annotations:
    run.googleapis.com/manualInstanceCount: "2"
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
""",
        ),
        (
            "doc-scaling-manual-no-zero",
            """apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: scorer-cr
  annotations:
    run.googleapis.com/scalingMode: "manual"
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "0"
""",
        ),
    ]
    for label, yaml_text in cr_bypasses:
        payload = _seed_cap05_base(
            tmp_path / f"cap05-{label}",
            "FROM python:3.12-slim\nUSER 10001\n",
            yaml_text,
        )
        assert "cloudrun-minscale-zero" in payload["failed_checks"], label

    # 4. cap-02 GRADING_RUBRIC.json criterion teammate-pr-bug-review uses spoiler-free wording.
    rubric02 = json.loads((CAPSTONES_DIR / "cap-02" / "GRADING_RUBRIC.json").read_text(encoding="utf-8"))
    review_item = next(c for c in rubric02["criteria"] if c["id"] == "teammate-pr-bug-review")
    assert review_item["description"] == (
        "Review log (PR_BOARD.md or GitHub PR comments) accurately identifies BOTH planted "
        "ordering/idempotency and error-handling/DLQ defects in the teammate PR before approving final merge."
    )


