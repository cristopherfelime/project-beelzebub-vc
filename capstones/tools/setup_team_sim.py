#!/usr/bin/env python3
"""Provision an offline local bare-remote Git team simulation for Beelzebub capstones.

Uses Python 3.12 standard library only and shells out exclusively to `git`.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

TOOLS_DIR = Path(__file__).resolve().parent
CAPSTONES_ROOT = TOOLS_DIR.parent

MEMBER_SPEC_RE = re.compile(r"^(.+?)\s*<([^<>\s]+@[^<>\s]+)>:([a-zA-Z0-9_-]+)$")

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

STRICT_PRE_RECEIVE_HOOK = """#!/bin/sh
set -eu

ZERO_SHA="0000000000000000000000000000000000000000"

check_secret_paths() {
  commit_list="$1"
  old_ifs="$IFS"
  IFS='
'
  for commit in $commit_list; do
    paths=$(git diff-tree -m --no-commit-id --name-only --diff-filter=AM -r --root "$commit")
    for p in $paths; do
      [ -n "$p" ] || continue
      base=$(basename "$p" | tr '[:upper:]' '[:lower:]')
      case "$base" in
        .env.example|.env.sample|.env.template|.env.dist|.env.schema)
          ;;
        .env|.env.*|.envrc|.envrc.*|id_rsa|id_ed25519|id_dsa|id_ecdsa|credentials.json|service-account.json|*.pem|*.key|*.p12|*.pfx|*.pkcs12)
          IFS="$old_ifs"
          echo "[strict-hooks] Rejected secret or key file in push: $p" >&2
          return 1
          ;;
      esac
    done
  done
  IFS="$old_ifs"
  return 0
}

while read -r oldrev newrev refname; do
  if [ "$refname" = "refs/heads/main" ]; then
    if [ "$newrev" = "$ZERO_SHA" ]; then
      echo "[strict-hooks] Deleting refs/heads/main is permanently blocked." >&2
      exit 1
    fi
    if [ "$oldrev" != "$ZERO_SHA" ]; then
      if ! git merge-base --is-ancestor "$oldrev" "$newrev" 2>/dev/null; then
        echo "[strict-hooks] Force-push / non-fast-forward update on main is blocked." >&2
        exit 1
      fi
    fi
    if [ -z "${BEELZEBUB_SIM_ADMIN:-}" ]; then
      echo "[protected-branch] Direct pushes to main are blocked; open a PR branch instead." >&2
      echo "Hint: push a feature branch (git push -u origin feat/<topic>) and review via PR_BOARD.md." >&2
      exit 1
    fi
  fi

  if [ "$newrev" != "$ZERO_SHA" ]; then
    new_commits=$(git rev-list "$newrev" --not --all || true)
    if [ -n "$new_commits" ]; then
      check_secret_paths "$new_commits" || exit 1
    fi
  fi
done

exit 0
"""


@dataclass(frozen=True)
class TeamMember:
    name: str
    email: str
    role: str
    workspace_name: str


def _parse_member_spec(raw_spec: str) -> tuple[str, str, str]:
    match = MEMBER_SPEC_RE.fullmatch(raw_spec.strip())
    if not match:
        raise ValueError(
            f"Invalid --member '{raw_spec}'. Expected format 'Name <email>:role' "
            "(for example 'Ezra Sim <ezra@sim.local>:developer')."
        )
    name, email, role = match.groups()
    return name.strip(), email.strip(), role.strip()


def _resolve_cast(teammates: int, member_specs: list[str]) -> list[TeamMember]:
    if teammates < 0:
        raise ValueError(f"--teammates must be >= 0 (got {teammates}).")
    parsed_members = [_parse_member_spec(spec) for spec in member_specs]
    if teammates == 0 and parsed_members:
        raise ValueError("Cannot pass --member when --teammates 0 (solo mode).")
    if teammates == 0:
        return []

    total_slots = max(teammates, len(parsed_members))
    defaults: dict[int, tuple[str, str, str]] = {
        1: ("Ezra Sim", "ezra@sim.local", "developer"),
        2: ("Jasmin Reviewer", "jasmin@sim.local", "reviewer"),
    }

    roster: list[TeamMember] = []
    for idx in range(total_slots):
        slot = idx + 1
        if slot == 1:
            ws_name = "workspace-teammate"
        elif slot == 2:
            ws_name = "workspace-reviewer"
        else:
            ws_name = f"workspace-agent-{slot}"

        if idx < len(parsed_members):
            name, email, role = parsed_members[idx]
        else:
            name, email, role = defaults.get(
                slot, (f"Agent {slot}", f"agent{slot}@sim.local", "reviewer")
            )
        roster.append(TeamMember(name=name, email=email, role=role, workspace_name=ws_name))
    return roster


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


def _extract_canonical_capstone(capstone_id: str) -> str | None:
    match = re.match(r"^(cap-\d{2})\b", capstone_id.strip())
    return match.group(1) if match else None


def _copy_seed_datasets(capstone_id: str, you_dir: Path) -> int:
    canonical = _extract_canonical_capstone(capstone_id)
    if not canonical:
        raise FileNotFoundError(
            f"Cannot map capstone '{capstone_id}' to a bundled dataset directory under {CAPSTONES_ROOT / 'datasets'}."
        )
    src_dir = CAPSTONES_ROOT / "datasets" / canonical
    if not src_dir.is_dir():
        raise FileNotFoundError(f"Bundled dataset directory not found: {src_dir}")

    dst_dir = you_dir / "data"
    copied = 0
    for src_file in sorted(src_dir.rglob("*")):
        if not src_file.is_file():
            continue
        rel = src_file.relative_to(src_dir)
        if "__pycache__" in rel.parts or src_file.suffix in {".pyc", ".pyo"}:
            continue
        dst_file = dst_dir / rel
        dst_file.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src_file, dst_file)
        copied += 1
    return copied


def _build_seed_readme(
    capstone_id: str,
    roster: list[TeamMember],
    your_name: str,
    your_email: str,
    *,
    strict_hooks: bool,
    seeded_count: int,
) -> str:
    team_lines = [f"- Lead (`workspace-you`, lead): {your_name} <{your_email}>"]
    for member in roster:
        team_lines.append(
            f"- {member.role.title()} (`{member.workspace_name}`, {member.role}): {member.name} <{member.email}>"
        )

    hook_summary = (
        "`origin.git` enforces strict branch protection on `main` (blocking direct pushes, force-pushes, "
        "branch deletion, and secret/key file pushes) via `hooks/pre-receive`."
        if strict_hooks
        else "`origin.git` enforces branch protection on `main` via `hooks/pre-receive`."
    )
    dataset_note = (
        f"- Starter datasets copied into `data/` ({seeded_count} file(s)).\n"
        if seeded_count > 0
        else ""
    )

    return (
        f"# Capstone Simulation: {capstone_id}\n\n"
        "This repository is an offline local Git simulation provisioned by Beelzebub v3.1.\n\n"
        "## Rules\n\n"
        f"- {hook_summary}\n"
        "- Direct pushes from feature clones to `refs/heads/main` are rejected.\n"
        "- Open feature branches (`feat/...`, `fix/...`), push to `origin`, and track reviews in `PR_BOARD.md`.\n"
        f"{dataset_note}\n"
        "## Configured Identities\n\n"
        + "\n".join(team_lines)
        + "\n"
    )


def _build_pr_board(capstone_id: str, roster: list[TeamMember], your_name: str) -> str:
    if not roster:
        reviewer_note = (
            f"Solo protected-`main` mode (`{your_name}` in `workspace-you`). "
            "Self-review feature branches against `origin/main` before `--no-ff` merge."
        )
    else:
        cast_summary = ", ".join(
            f"`{m.name}` (`{m.workspace_name}`, `{m.role}`)" for m in roster
        )
        reviewer_note = f"Active team roster: {cast_summary}."

    first_fetch = roster[0].workspace_name if roster else "workspace-you"
    return (
        f"# PR Review Board - {capstone_id}\n\n"
        f"{reviewer_note}\n\n"
        "## Workflow\n\n"
        "1. Push a feature branch from `workspace-you/`: `git push -u origin feat/<name>`\n"
        f"2. Fetch in `{first_fetch}/`: `git fetch origin && git log --oneline origin/feat/<name>`\n"
        "3. Record review notes in this tracked `PR_BOARD.md`, commit fixes if requested, then merge `--no-ff` onto `main`:\n"
        "   `BEELZEBUB_SIM_ADMIN=1 git push origin main`\n\n"
        "## Team Cast Roster\n\n"
        "| Workspace | Name | Role |\n"
        "| --- | --- | --- |\n"
        + f"| workspace-you | {your_name} | lead |\n"
        + "".join(
            f"| {m.workspace_name} | {m.name} | {m.role} |\n" for m in roster
        )
        + "\n## Open Pull Requests\n\n"
        "| PR # | Branch | Author | Reviewer | Status | Notes |\n"
        "| --- | --- | --- | --- | --- | --- |\n"
        "| - | - | - | - | Waiting for first PR branch | Seeded initial main commit |\n"
    )


def _build_gitignore() -> str:
    return (
        ".env\n"
        ".env.*\n"
        "!.env.example\n"
        ".envrc\n"
        "*.pem\n"
        "*.key\n"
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
    members: list[str] | None = None,
    seed_datasets: bool = False,
    strict_hooks: bool = False,
) -> Path:
    roster = _resolve_cast(teammates, members or [])
    resolved_out = out_dir.resolve()
    origin_dir = resolved_out / "origin.git"
    you_dir = resolved_out / "workspace-you"
    target_dirs = [origin_dir, you_dir, *(resolved_out / m.workspace_name for m in roster)]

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

    seeded_count = _copy_seed_datasets(capstone_id, you_dir) if seed_datasets else 0
    readme_text = _build_seed_readme(
        capstone_id,
        roster,
        your_name,
        your_email,
        strict_hooks=strict_hooks,
        seeded_count=seeded_count,
    )
    pr_board_text = _build_pr_board(capstone_id, roster, your_name)
    gitignore_text = _build_gitignore()

    (you_dir / "README.md").write_text(readme_text, encoding="utf-8", newline="\n")
    (you_dir / "PR_BOARD.md").write_text(pr_board_text, encoding="utf-8", newline="\n")
    (you_dir / ".gitignore").write_text(gitignore_text, encoding="utf-8", newline="\n")

    files_to_stage = ["README.md", "PR_BOARD.md", ".gitignore"]
    if seeded_count > 0:
        files_to_stage.append("data")
    _run_git(you_dir, ["add", *files_to_stage])
    _run_git(
        you_dir,
        ["commit", "-m", f"chore(init): seed capstone {capstone_id} simulation"],
    )
    _run_git(you_dir, ["push", "-u", "origin", "main"])

    # 3. Install executable pre-receive branch protection hook on origin.git and pin local hooksPath.
    hooks_dir = origin_dir / "hooks"
    hooks_dir.mkdir(parents=True, exist_ok=True)
    hook_path = hooks_dir / "pre-receive"
    hook_body = STRICT_PRE_RECEIVE_HOOK if strict_hooks else PRE_RECEIVE_HOOK
    hook_path.write_text(hook_body, encoding="utf-8", newline="\n")
    os.chmod(hook_path, 0o755)
    _run_git(origin_dir, ["config", "core.hooksPath", "hooks"])

    # 4. Clone teammate workspace(s).
    for member in roster:
        ws_dir = resolved_out / member.workspace_name
        _run_git(resolved_out, ["clone", str(origin_dir), str(ws_dir)])
        _configure_identity(ws_dir, member.name, member.email)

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
        default=1,
        help="Number of simulated AI teammates (0 for solo protected-main, 1, 2, 3, ...)",
    )
    parser.add_argument(
        "--member",
        action="append",
        default=[],
        dest="members",
        help="Repeatable custom teammate spec 'Name <email>:role' (e.g. 'Codex Reviewer <codex@sim.local>:reviewer')",
    )
    parser.add_argument("--your-name", default="Jeremie", help="Git user.name for workspace-you")
    parser.add_argument(
        "--your-email", default="jeremie@sim.local", help="Git user.email for workspace-you"
    )
    parser.add_argument(
        "--seed-datasets",
        action="store_true",
        help="Copy matching capstones/datasets/<cap-id>/ files into workspace-you/data/",
    )
    parser.add_argument(
        "--strict-hooks",
        action="store_true",
        help="Enforce strict pre-receive hook blocking main deletes, force-pushes, and pushed .env/key files",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    try:
        roster = _resolve_cast(args.teammates, args.members)
        sim_root = setup_simulation(
            capstone_id=args.capstone,
            out_dir=Path(args.out),
            teammates=args.teammates,
            your_name=args.your_name,
            your_email=args.your_email,
            members=args.members,
            seed_datasets=args.seed_datasets,
            strict_hooks=args.strict_hooks,
        )
    except (FileExistsError, FileNotFoundError, ValueError, RuntimeError, OSError) as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    print(f"Created offline Git simulation at: {sim_root}")
    print(f"  Bare remote (protected main) : {sim_root / 'origin.git'}")
    print(f"  Developer workspace          : {sim_root / 'workspace-you'}")
    for member in roster:
        print(
            f"  {member.role.title():<28} : {sim_root / member.workspace_name} ({member.name} <{member.email}>)"
        )
    print(f"  PR board (tracked in Git)    : {sim_root / 'workspace-you' / 'PR_BOARD.md'}")
    print("Next: cd workspace-you && git switch -c feat/my-change && git push -u origin feat/my-change")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
