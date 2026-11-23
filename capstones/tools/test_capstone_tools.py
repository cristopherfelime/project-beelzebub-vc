#!/usr/bin/env python3
"""Offline pytest suite for Beelzebub capstone Git simulator and auditor tools."""

from __future__ import annotations

import json
import os
import stat
import subprocess
import sys
from pathlib import Path

TOOLS_DIR = Path(__file__).resolve().parent
SETUP_TEAM_SIM = TOOLS_DIR / "setup_team_sim.py"
GIT_AUDIT = TOOLS_DIR / "git_audit.py"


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
    pr_board = sim_dir / "PR_BOARD.md"
    hook_path = origin_git / "hooks" / "pre-receive"

    assert origin_git.is_dir()
    assert you_ws.is_dir()
    assert mate_ws.is_dir()
    assert not reviewer_ws.exists()
    assert pr_board.is_file()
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
