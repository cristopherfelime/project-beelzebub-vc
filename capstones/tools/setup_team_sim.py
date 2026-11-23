#!/usr/bin/env python3
"""Provision an offline local bare-remote Git team simulation for Beelzebub capstones.

Uses Python 3.12 standard library only and shells out exclusively to `git`.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

PRE_RECEIVE_HOOK = """#!/bin/sh
set -eu

while read -r oldrev newrev refname; do
  if [ "$refname" = "refs/heads/main" ]; then
    if [ -z "${BEELZEBUB_SIM_ADMIN:-}" ]; then
      echo "[protected-branch] Direct pushes to main are blocked; open a PR branch instead." >&2
      echo "Hint: push a feature branch (git push -u origin feat/<topic>) and review via PR_BOARD.md." >&2
      exit 1
    fi
  fi
done

exit 0
"""


def _run_git(cwd: Path, args: list[str]) -> subprocess.CompletedProcess[str]:
    res = subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(
            f"git {' '.join(args)} failed in {cwd} (exit {res.returncode}): "
            f"{res.stderr.strip() or res.stdout.strip()}"
        )
    return res


def _configure_identity(repo_path: Path, name: str, email: str) -> None:
    _run_git(repo_path, ["config", "user.name", name])
    _run_git(repo_path, ["config", "user.email", email])
    _run_git(repo_path, ["config", "commit.gpgsign", "false"])


def _build_seed_readme(capstone_id: str, teammates: int, your_name: str, your_email: str) -> str:
    team_lines = [
        f"- Developer (`workspace-you`): {your_name} <{your_email}>",
        "- Teammate (`workspace-teammate`): Ezra Sim <ezra@sim.local>",
    ]
    if teammates == 2:
        team_lines.append("- Reviewer (`workspace-reviewer`): Jasmin Reviewer <jasmin@sim.local>")

    return (
        f"# Capstone Simulation: {capstone_id}\n\n"
        "This repository is an offline local Git team simulation provisioned by Beelzebub v2.\n\n"
        "## Rules\n\n"
        "- `origin.git` enforces branch protection on `main` via `hooks/pre-receive`.\n"
        "- Direct pushes from feature clones to `refs/heads/main` are rejected.\n"
        "- Open feature branches (`feat/...`, `fix/...`), push to `origin`, and track reviews in `PR_BOARD.md`.\n\n"
        "## Configured Identities\n\n"
        + "\n".join(team_lines)
        + "\n"
    )


def _build_pr_board(capstone_id: str, teammates: int) -> str:
    reviewer_note = (
        "Both `Ezra Sim` (`workspace-teammate`) and `Jasmin Reviewer` (`workspace-reviewer`) "
        "participate in reviews."
        if teammates == 2
        else "`Ezra Sim` (`workspace-teammate`) acts as your teammate and code reviewer."
    )
    return (
        f"# PR Review Board - {capstone_id}\n\n"
        f"{reviewer_note}\n\n"
        "## Workflow\n\n"
        "1. Push a feature branch from `workspace-you/`: `git push -u origin feat/<name>`\n"
        "2. Fetch in `workspace-teammate/`: `git fetch origin && git log --oneline origin/feat/<name>`\n"
        "3. Record review notes below, commit fixes if requested, then merge `--no-ff` onto `main`:\n"
        "   `BEELZEBUB_SIM_ADMIN=1 git push origin main`\n\n"
        "## Open Pull Requests\n\n"
        "| PR # | Branch | Author | Reviewer | Status | Notes |\n"
        "| --- | --- | --- | --- | --- | --- |\n"
        "| - | - | - | - | Waiting for first PR branch | Seeded initial main commit |\n"
    )


def _build_gitignore() -> str:
    return (
        ".env\n"
        ".env.*\n"
        "!.env.example\n"
        "__pycache__/\n"
        "*.pyc\n"
        ".pytest_cache/\n"
        ".venv/\n"
        "venv/\n"
        "node_modules/\n"
        "dist/\n"
        "target/\n"
    )


def setup_simulation(
    *,
    capstone_id: str,
    out_dir: Path,
    teammates: int,
    your_name: str,
    your_email: str,
) -> Path:
    resolved_out = out_dir.resolve()
    origin_dir = resolved_out / "origin.git"
    you_dir = resolved_out / "workspace-you"
    teammate_dir = resolved_out / "workspace-teammate"
    target_dirs = [origin_dir, you_dir, teammate_dir]
    if teammates >= 2:
        target_dirs.append(resolved_out / "workspace-reviewer")

    existing_targets = [path for path in target_dirs if path.exists()]
    if existing_targets:
        raise FileExistsError(
            f"Simulation target already exists at {existing_targets[0]}. Choose an empty or new --out directory."
        )

    resolved_out.mkdir(parents=True, exist_ok=True)

    # 1. Initialize bare central remote with default branch main.
    init_res = subprocess.run(
        ["git", "init", "--bare", "-b", "main", str(origin_dir)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    if init_res.returncode != 0:
        _run_git(resolved_out, ["init", "--bare", str(origin_dir)])
        _run_git(origin_dir, ["symbolic-ref", "HEAD", "refs/heads/main"])

    # 2. Clone developer workspace and seed initial main commit before enabling hook.
    _run_git(resolved_out, ["clone", str(origin_dir), str(you_dir)])
    _configure_identity(you_dir, your_name, your_email)
    _run_git(you_dir, ["checkout", "-B", "main"])

    readme_text = _build_seed_readme(capstone_id, teammates, your_name, your_email)
    pr_board_text = _build_pr_board(capstone_id, teammates)
    gitignore_text = _build_gitignore()

    (you_dir / "README.md").write_text(readme_text, encoding="utf-8", newline="\n")
    (you_dir / "PR_BOARD.md").write_text(pr_board_text, encoding="utf-8", newline="\n")
    (you_dir / ".gitignore").write_text(gitignore_text, encoding="utf-8", newline="\n")
    (resolved_out / "PR_BOARD.md").write_text(pr_board_text, encoding="utf-8", newline="\n")

    _run_git(you_dir, ["add", "README.md", "PR_BOARD.md", ".gitignore"])
    _run_git(
        you_dir,
        ["commit", "-m", f"chore(init): seed capstone {capstone_id} team simulation"],
    )
    _run_git(you_dir, ["push", "-u", "origin", "main"])

    # 3. Install executable pre-receive branch protection hook on origin.git and pin local hooksPath.
    hooks_dir = origin_dir / "hooks"
    hooks_dir.mkdir(parents=True, exist_ok=True)
    hook_path = hooks_dir / "pre-receive"
    hook_path.write_text(PRE_RECEIVE_HOOK, encoding="utf-8", newline="\n")
    os.chmod(hook_path, 0o755)
    _run_git(origin_dir, ["config", "core.hooksPath", "hooks"])

    # 4. Clone teammate workspace(s).
    _run_git(resolved_out, ["clone", str(origin_dir), str(teammate_dir)])
    _configure_identity(teammate_dir, "Ezra Sim", "ezra@sim.local")

    if teammates >= 2:
        reviewer_dir = resolved_out / "workspace-reviewer"
        _run_git(resolved_out, ["clone", str(origin_dir), str(reviewer_dir)])
        _configure_identity(reviewer_dir, "Jasmin Reviewer", "jasmin@sim.local")

    return resolved_out


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Create an offline bare-remote Git team simulation for Beelzebub capstones."
    )
    parser.add_argument("--capstone", required=True, help="Capstone ID (e.g. cap-02-git-branching)")
    parser.add_argument("--out", required=True, help="Output directory for simulation workspaces")
    parser.add_argument(
        "--teammates",
        type=int,
        choices=[1, 2],
        default=1,
        help="Number of simulated AI teammates (1 or 2)",
    )
    parser.add_argument("--your-name", default="Jeremie", help="Git user.name for workspace-you")
    parser.add_argument(
        "--your-email", default="jeremie@sim.local", help="Git user.email for workspace-you"
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    try:
        sim_root = setup_simulation(
            capstone_id=args.capstone,
            out_dir=Path(args.out),
            teammates=args.teammates,
            your_name=args.your_name,
            your_email=args.your_email,
        )
    except (FileExistsError, RuntimeError, OSError) as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    print(f"Created offline Git team simulation at: {sim_root}")
    print(f"  Bare remote (protected main) : {sim_root / 'origin.git'}")
    print(f"  Developer workspace          : {sim_root / 'workspace-you'}")
    print(f"  Teammate workspace           : {sim_root / 'workspace-teammate'}")
    if args.teammates >= 2:
        print(f"  Reviewer workspace           : {sim_root / 'workspace-reviewer'}")
    print(f"  PR board (tracked in Git)    : {sim_root / 'workspace-you' / 'PR_BOARD.md'}")
    print("Next: cd workspace-you && git switch -c feat/my-change && git push -u origin feat/my-change")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
