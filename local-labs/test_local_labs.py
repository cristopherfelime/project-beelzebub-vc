"""Offline validation suite for local-labs/ (stdlib + pytest only, zero network)."""

from __future__ import annotations

import json
import os
import re
import socket
import stat
import sys
from pathlib import Path
from typing import Any

import pytest

LOCAL_LABS_DIR = Path(__file__).resolve().parent
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labctl  # noqa: E402
import labkit  # noqa: E402


# --------------------------------------------------------------------------
# Fake executable Docker CLI builder (100% offline, stateful, strictly local)
# --------------------------------------------------------------------------

FAKE_DOCKER_SCRIPT = r'''#!/usr/bin/env python3
"""Stateful fake Docker CLI for testing labctl.py completely offline."""

import json
import os
import sys
from pathlib import Path

STATE_FILE = Path(os.environ["FAKE_DOCKER_STATE"])
CALLS_FILE = Path(os.environ["FAKE_DOCKER_CALLS"])


def load_state():
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    return {
        "images": [],
        "projects": {},
        "containers": [],
        "volumes": [],
        "pg": {"seeded": False, "indexed": False, "migrated": False, "blocker": False},
        "dbt": {
            "seeded": False,
            "faulted": False,
            "builds_after_fault": 0,
            "base_revenue": 4039250,
            "late_delta": 2500,
        },
    }


def save_state(state):
    STATE_FILE.write_text(json.dumps(state, indent=2), encoding="utf-8")


def log_call(argv):
    with open(CALLS_FILE, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(argv) + "\n")


def parse_compose(args):
    project = None
    spec = None
    i = 0
    rest = []
    while i < len(args):
        tok = args[i]
        if tok == "-p" and i + 1 < len(args):
            project = args[i + 1]
            i += 2
        elif tok == "-f" and i + 1 < len(args):
            spec = args[i + 1]
            i += 2
        elif tok == "--project-directory" and i + 1 < len(args):
            i += 2
        else:
            rest.append(tok)
            i += 1
    return project, spec, rest


def handle_pg_exec(state, stdin_text, argv_tail):
    pg = state["pg"]
    joined = " ".join(argv_tail)
    if "application_name=lab_blocker" in joined:
        pg["blocker"] = True
        save_state(state)
        return 0, ""

    if "CREATE TABLE lab.orders" in stdin_text:
        pg["seeded"] = True
        pg["indexed"] = False
        pg["migrated"] = False
        pg["blocker"] = False
        save_state(state)
        return 0, "rows_loaded=200000\n"

    if "DROP INDEX IF EXISTS lab.orders_region_created_idx" in stdin_text:
        pg["indexed"] = False
        pg["migrated"] = False
        pg["blocker"] = False
        save_state(state)
        plan = [{
            "Plan": {
                "Node Type": "Seq Scan",
                "Relation Name": "orders",
                "Actual Rows": 3288,
                "Rows Removed by Filter": 196712,
                "Actual Loops": 1,
            },
            "Execution Time": 48.2,
        }]
        return 0, f"plan_json={json.dumps(plan)}\nreport_orders=3288\nreport_total_cents=164972332\n"

    if "migration_blocked" in stdin_text:
        blocked = 1 if pg["blocker"] else 0
        stranded = 1 if pg["blocker"] else 0
        if not blocked:
            pg["migrated"] = True
            save_state(state)
        return 0, f"migration_blocked={blocked}\nstranded_sessions={stranded}\n"

    if "pg_terminate_backend" in stdin_text and "CREATE INDEX" in stdin_text:
        pg["blocker"] = False
        pg["migrated"] = True
        pg["indexed"] = True
        save_state(state)
        return 0, "terminated_blockers=1\n"

    if "migration_applied=" in stdin_text:
        if pg["indexed"]:
            plan = [{
                "Plan": {
                    "Node Type": "Index Only Scan",
                    "Index Name": "orders_region_created_idx",
                    "Relation Name": "orders",
                    "Actual Rows": 3288,
                    "Rows Removed by Filter": 0,
                    "Actual Loops": 1,
                },
                "Execution Time": 2.4,
            }]
        else:
            plan = [{
                "Plan": {
                    "Node Type": "Seq Scan",
                    "Relation Name": "orders",
                    "Actual Rows": 3288,
                    "Rows Removed by Filter": 196712,
                    "Actual Loops": 1,
                },
                "Execution Time": 47.9,
            }]
        stranded = 1 if pg["blocker"] else 0
        waiting = 1 if (pg["blocker"] and not pg["migrated"]) else 0
        out = (
            f"plan_json={json.dumps(plan)}\n"
            f"report_orders=3288\n"
            f"report_total_cents=164972332\n"
            f"migration_applied={1 if pg['migrated'] else 0}\n"
            f"index_present={1 if pg['indexed'] else 0}\n"
            f"stranded_sessions={stranded}\n"
            f"waiting_locks={waiting}\n"
        )
        return 0, out

    return 0, ""


def handle_dbt_exec(state, service, stdin_text, argv_tail):
    dbt = state["dbt"]
    if service == "dbt":
        if dbt["faulted"]:
            dbt["builds_after_fault"] += 1
        save_state(state)
        return 0, "Done. PASS=5 WARN=0 ERROR=0 SKIP=0 TOTAL=5\n"

    # service == warehouse (psql)
    if "CREATE TABLE raw.orders_raw" in stdin_text:
        dbt["seeded"] = True
        dbt["faulted"] = False
        dbt["builds_after_fault"] = 0
        save_state(state)
        return 0, "raw_orders_loaded=515\nraw_customers_loaded=50\n"

    if "tier = 'enterprise'" in stdin_text:
        dbt["faulted"] = True
        dbt["builds_after_fault"] = 0
        save_state(state)
        src_rev = dbt["base_revenue"] + dbt["late_delta"]
        out = (
            f"source_revenue_cents={src_rev}\n"
            f"fct_row_count=500\n"
            f"fct_revenue_cents={dbt['base_revenue']}\n"
            f"checksum=stale0001\n"
            f"customer_7_versions=1\n"
        )
        return 0, out

    if "fct_row_count=" in stdin_text:
        if dbt["faulted"] and dbt["builds_after_fault"] >= 1:
            rev = dbt["base_revenue"] + dbt["late_delta"]
            out = (
                f"source_revenue_cents={rev}\n"
                f"fct_row_count=500\n"
                f"fct_revenue_cents={rev}\n"
                f"checksum=reconciled500v2\n"
                f"customer_7_versions=2\n"
            )
            return 0, out
        rev = dbt["base_revenue"]
        src_rev = rev + (dbt["late_delta"] if dbt["faulted"] else 0)
        out = (
            f"source_revenue_cents={src_rev}\n"
            f"fct_row_count=500\n"
            f"fct_revenue_cents={rev}\n"
            f"checksum=baseline500v1\n"
            f"customer_7_versions=1\n"
        )
        return 0, out

    return 0, ""


def main():
    argv = sys.argv[1:]
    log_call(argv)
    state = load_state()

    if not argv:
        return 1
    if argv[0] == "version":
        print("27.3.1")
        return 0
    if argv[0] == "images":
        for img in state["images"]:
            print(img)
        return 0
    if argv[0] == "ps":
        for c in state["containers"]:
            print(json.dumps(c))
        return 0
    if argv[0] == "volume" and len(argv) >= 2 and argv[1] == "ls":
        filt = ""
        for i, tok in enumerate(argv):
            if tok == "--filter" and i + 1 < len(argv):
                filt = argv[i + 1]
        prefix = "label=com.docker.compose.project="
        target_proj = filt[len(prefix):] if filt.startswith(prefix) else None
        for v in state["volumes"]:
            if target_proj is None or v.get("project") == target_proj:
                print(v["name"])
        return 0
    if argv[0] == "compose":
        if len(argv) >= 2 and argv[1] == "version":
            print("2.29.7")
            return 0
        if len(argv) >= 2 and argv[1] == "ls":
            out = [
                {"Name": name, "Status": "running(1)", "ConfigFiles": cfg}
                for name, cfg in state["projects"].items()
            ]
            print(json.dumps(out))
            return 0

        project, spec, rest = parse_compose(argv[1:])
        verb = rest[0] if rest else ""
        if verb == "up":
            if "--pull" not in rest or "never" not in rest or "--no-build" not in rest:
                print("refusing up without --pull never --no-build", file=sys.stderr)
                return 1
            state["projects"][project] = spec or ""
            state["containers"] = [c for c in state["containers"] if c.get("project") != project]
            state["containers"].append({
                "ID": f"cid-{project}",
                "project": project,
                "Labels": f"com.docker.compose.project={project}",
                "Ports": "",
            })
            state["volumes"] = [v for v in state["volumes"] if v.get("project") != project]
            state["volumes"].append({"project": project, "name": f"{project}_data"})
            save_state(state)
            return 0
        if verb == "down":
            state["projects"].pop(project, None)
            state["containers"] = [c for c in state["containers"] if c.get("project") != project]
            state["volumes"] = [v for v in state["volumes"] if v.get("project") != project]
            save_state(state)
            return 0
        if verb == "ps":
            matching = [c for c in state["containers"] if c.get("project") == project]
            print(json.dumps(matching))
            return 0
        if verb == "exec":
            # Parse flags (-T, -d, -e K=V) until service name
            idx = 1
            while idx < len(rest):
                tok = rest[idx]
                if tok in {"-T", "-d"}:
                    idx += 1
                elif tok == "-e":
                    idx += 2
                else:
                    break
            service = rest[idx]
            container_argv = rest[idx + 1:]
            stdin_text = sys.stdin.read() if not sys.stdin.isatty() else ""
            if project == "beelzebub-lab-postgres":
                rc, out = handle_pg_exec(state, stdin_text, container_argv)
                sys.stdout.write(out)
                return rc
            if project == "beelzebub-lab-dbt-core":
                rc, out = handle_dbt_exec(state, service, stdin_text, container_argv)
                sys.stdout.write(out)
                return rc
            return 0

    print(f"unsupported fake docker command: {argv}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
'''


def make_fake_docker(
    tmp_path: Path,
    *,
    images: list[str] | None = None,
    projects: dict[str, str] | None = None,
    containers: list[dict[str, Any]] | None = None,
    volumes: list[dict[str, Any]] | None = None,
) -> tuple[Path, Path, Path]:
    bin_path = tmp_path / "fake-docker"
    state_path = tmp_path / "fake_docker_state.json"
    calls_path = tmp_path / "fake_docker_calls.jsonl"
    bin_path.write_text(FAKE_DOCKER_SCRIPT, encoding="utf-8")
    bin_path.chmod(bin_path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    initial = {
        "images": list(images or []),
        "projects": dict(projects or {}),
        "containers": list(containers or []),
        "volumes": list(volumes or []),
        "pg": {"seeded": False, "indexed": False, "migrated": False, "blocker": False},
        "dbt": {
            "seeded": False,
            "faulted": False,
            "builds_after_fault": 0,
            "base_revenue": 4039250,
            "late_delta": 2500,
        },
    }
    state_path.write_text(json.dumps(initial, indent=2), encoding="utf-8")
    calls_path.write_text("", encoding="utf-8")
    return bin_path, state_path, calls_path


def read_calls(calls_path: Path) -> list[list[str]]:
    if not calls_path.exists():
        return []
    return [json.loads(line) for line in calls_path.read_text(encoding="utf-8").splitlines() if line.strip()]


# --------------------------------------------------------------------------
# 1. Manifest, all 8 profiles, safety policies, README, zero Unicode emojis
# --------------------------------------------------------------------------


def test_manifest_and_all_eight_profiles_valid() -> None:
    manifest = labkit.load_manifest()
    assert manifest["schema_version"] == labkit.MANIFEST_SCHEMA
    assert manifest["report_schema_version"] == labkit.REPORT_SCHEMA
    assert manifest["network_policy"]["host_bind_address"] == "127.0.0.1"
    assert manifest["network_policy"]["pulls_in_offline_mode"] is False
    assert manifest["network_policy"]["implicit_builds"] is False
    assert manifest["network_policy"]["browser_controls_docker"] is False

    ids = [p["id"] for p in sorted(manifest["profiles"], key=lambda x: x["order"])]
    assert tuple(ids) == labkit.PROFILE_ORDER
    assert manifest["low_memory_route"]["order"] == list(labkit.PROFILE_ORDER)

    for entry in manifest["profiles"]:
        pid = entry["id"]
        assert entry["compose_project"] == f"beelzebub-lab-{pid}"
        assert (LOCAL_LABS_DIR / entry["brief_path"]).is_file(), f"{pid}: missing BRIEF.md"
        assert (LOCAL_LABS_DIR / entry["spec_path"]).is_file(), f"{pid}: missing spec"
        for extra in entry.get("extra_specs", []):
            assert (LOCAL_LABS_DIR / extra).is_file(), f"{pid}: missing extra spec {extra}"
        for step in ("seed", "fault", "verify"):
            assert (labkit.profile_dir(entry) / f"{step}.py").is_file(), f"{pid}: missing {step}.py"

        # Full spec safety validation (pinned tags, 127.0.0.1-only ports, isolated lab network,
        # no privileged: true, no hostPath, no real credentials, pinned_images == spec images)
        problems = labkit.validate_profile_specs(entry)
        assert problems == [], f"{pid} spec safety issues: {problems}"
        for img in entry["pinned_images"]:
            assert not img.endswith(":latest")
            assert labkit.image_is_pinned(img)


def test_readme_documents_rollout_offline_and_import() -> None:
    readme = (LOCAL_LABS_DIR / "README.md").read_text(encoding="utf-8")
    for pid in labkit.PROFILE_ORDER:
        assert pid in readme
    assert "beelzebub.local_lab_report.v1" in readme
    assert "127.0.0.1" in readme
    assert "--pull never" in readme
    assert "Low-Memory Sequential Route" in readme


def test_zero_unicode_emojis_in_local_labs() -> None:
    emoji_re = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")
    for path in LOCAL_LABS_DIR.rglob("*"):
        if not path.is_file() or "__pycache__" in path.parts or ".local-lab-state" in path.parts:
            continue
        text = path.read_text(encoding="utf-8")
        assert not emoji_re.search(text), f"Unicode emoji found in {path.relative_to(LOCAL_LABS_DIR)}"


def test_spec_validators_reject_unsafe_specs() -> None:
    bad_compose = """
name: wrong-name
services:
  db:
    image: postgres:latest
    privileged: true
    ports:
      - "0.0.0.0:5432:5432"
    environment:
      POSTGRES_PASSWORD: real_secret_value
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
"""
    problems = labkit.validate_compose_text(bad_compose, "beelzebub-lab-postgres", "bad.yml")
    joined = "\n".join(problems)
    assert "top-level name" in joined
    assert "not pinned" in joined
    assert "privileged mode" in joined
    assert "127.0.0.1:<host>:<container>" in joined
    assert "synthetic default" in joined
    assert "docker socket" in joined

    runner = labkit.ServiceRunner("/bin/true", "beelzebub-lab-postgres", LOCAL_LABS_DIR, LOCAL_LABS_DIR / "profiles/postgres/docker-compose.yml")
    with pytest.raises(labkit.RefusedError):
        runner.docker("pull", "postgres:16.4-alpine")
    with pytest.raises(labkit.RefusedError):
        runner.compose("up", "-d")  # missing --pull never --no-build
    with pytest.raises(labkit.RefusedError):
        runner.docker("system", "prune")


def test_list_command_json_and_text(capsys: pytest.CaptureFixture[str]) -> None:
    assert labctl.main(["list", "--json"]) == labctl.EXIT_OK
    payload = json.loads(capsys.readouterr().out)
    assert [p["id"] for p in payload["profiles"]] == list(labkit.PROFILE_ORDER)

    assert labctl.main(["list"]) == labctl.EXIT_OK
    text = capsys.readouterr().out
    assert "postgres" in text and "local-model" in text


# --------------------------------------------------------------------------
# 2. Preflight checks: missing Docker, missing image, port conflict, low RAM, missing model
# --------------------------------------------------------------------------


def test_preflight_catches_missing_docker_binary(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    rc = labctl.main([
        "preflight",
        "--profile", "postgres",
        "--offline",
        "--json",
        "--docker-bin", str(tmp_path / "no-such-docker"),
        "--state-dir", str(tmp_path / "state"),
    ])
    assert rc == labctl.EXIT_MISSING
    data = json.loads(capsys.readouterr().out)
    assert data["status"] == "missing_prerequisite"
    assert "docker_cli" in data["missing"]


def test_preflight_catches_missing_cached_image_without_pulling(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    docker_bin, state_path, calls_path = make_fake_docker(tmp_path, images=[])
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 8192)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    rc = labctl.main([
        "preflight",
        "--profile", "postgres",
        "--offline",
        "--json",
        "--docker-bin", str(docker_bin),
        "--state-dir", str(tmp_path / "state"),
    ])
    assert rc == labctl.EXIT_MISSING
    data = json.loads(capsys.readouterr().out)
    assert "image:postgres:16.4-alpine" in data["missing"]
    detail = next(i["detail"] for i in data["items"] if i["id"] == "image:postgres:16.4-alpine")
    assert "--offline forbids pulls" in detail
    # Prove zero pull calls were ever issued to fake docker
    calls = read_calls(calls_path)
    assert all("pull" not in c for c in calls)


def test_preflight_catches_occupied_loopback_port_conflict(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    docker_bin, state_path, calls_path = make_fake_docker(tmp_path, images=["postgres:16.4-alpine"])
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 8192)

    # Bind a real ephemeral loopback socket and verify probe_port detects it occupied
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", 0))
    sock.listen(1)
    occupied_port = sock.getsockname()[1]
    try:
        assert labctl.probe_port("127.0.0.1", occupied_port) is False
        monkeypatch.setattr(labctl, "probe_port", lambda host, port: False if port == 15432 else True)
        rc = labctl.main([
            "preflight",
            "--profile", "postgres",
            "--offline",
            "--json",
            "--docker-bin", str(docker_bin),
            "--state-dir", str(tmp_path / "state"),
        ])
    finally:
        sock.close()

    assert rc == labctl.EXIT_MISSING
    data = json.loads(capsys.readouterr().out)
    assert "port:15432" in data["missing"]


def test_preflight_catches_insufficient_ram(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    docker_bin, state_path, calls_path = make_fake_docker(tmp_path, images=["postgres:16.4-alpine"])
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 128)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    rc = labctl.main([
        "preflight",
        "--profile", "postgres",
        "--offline",
        "--json",
        "--docker-bin", str(docker_bin),
        "--state-dir", str(tmp_path / "state"),
    ])
    assert rc == labctl.EXIT_MISSING
    data = json.loads(capsys.readouterr().out)
    assert "ram" in data["missing"]


def test_preflight_catches_missing_and_invalid_local_model_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    docker_bin, state_path, calls_path = make_fake_docker(
        tmp_path, images=["ghcr.io/ggml-org/llama.cpp:server-b5000"]
    )
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.delenv("BEELZEBUB_LOCAL_MODEL_PATH", raising=False)
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 16384)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    # 1. Missing model path
    rc = labctl.main([
        "preflight",
        "--profile", "local-model",
        "--offline",
        "--json",
        "--docker-bin", str(docker_bin),
        "--state-dir", str(tmp_path / "state"),
    ])
    assert rc == labctl.EXIT_MISSING
    data = json.loads(capsys.readouterr().out)
    assert "local_model_file" in data["missing"]

    # 2. Wrong extension
    bad_file = tmp_path / "weights.bin"
    bad_file.write_bytes(b"synthetic")
    rc = labctl.main([
        "preflight",
        "--profile", "local-model",
        "--offline",
        "--json",
        "--docker-bin", str(docker_bin),
        "--model-path", str(bad_file),
        "--state-dir", str(tmp_path / "state"),
    ])
    assert rc == labctl.EXIT_MISSING
    data = json.loads(capsys.readouterr().out)
    assert "local_model_file" in data["missing"]

    # 3. Valid non-empty .gguf passes preflight
    good_file = tmp_path / "synthetic-tiny.gguf"
    good_file.write_bytes(b"GGUF" + b"\x00" * 64)
    rc = labctl.main([
        "preflight",
        "--profile", "local-model",
        "--offline",
        "--json",
        "--docker-bin", str(docker_bin),
        "--model-path", str(good_file),
        "--state-dir", str(tmp_path / "state"),
    ])
    assert rc == labctl.EXIT_OK
    data = json.loads(capsys.readouterr().out)
    assert data["status"] == "ready"


# --------------------------------------------------------------------------
# 3. Collision refusal: unrelated compose project name or host port
# --------------------------------------------------------------------------


def test_refuses_unrelated_project_name_collision(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    unrelated_cfg = str(tmp_path / "unrelated-app" / "docker-compose.yml")
    docker_bin, state_path, calls_path = make_fake_docker(
        tmp_path,
        images=["postgres:16.4-alpine"],
        projects={"beelzebub-lab-postgres": unrelated_cfg},
    )
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 8192)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    common = ["--profile", "postgres", "--offline", "--docker-bin", str(docker_bin), "--state-dir", str(tmp_path / "state")]
    assert labctl.main(["check", "--json", *common]) == labctl.EXIT_REFUSED
    out = json.loads(capsys.readouterr().out)
    assert out["status"] == "refused"
    assert any("unrelated configuration" in c for c in out["collisions"])

    assert labctl.main(["up", *common]) == labctl.EXIT_REFUSED
    assert labctl.main(["down", *common]) == labctl.EXIT_REFUSED

    # Prove unrelated project was never mutated or torn down
    calls = read_calls(calls_path)
    assert all("up" not in c and "down" not in c for c in calls)
    state = json.loads(state_path.read_text(encoding="utf-8"))
    assert "beelzebub-lab-postgres" in state["projects"]


def test_refuses_unrelated_container_port_collision(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    docker_bin, state_path, calls_path = make_fake_docker(
        tmp_path,
        images=["postgres:16.4-alpine"],
        containers=[{
            "ID": "unrelated-pg",
            "project": "other-prod-stack",
            "Labels": "com.docker.compose.project=other-prod-stack",
            "Ports": "127.0.0.1:15432->5432/tcp",
        }],
    )
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 8192)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    common = ["--profile", "postgres", "--offline", "--docker-bin", str(docker_bin), "--state-dir", str(tmp_path / "state")]
    assert labctl.main(["check", "--json", *common]) == labctl.EXIT_REFUSED
    out = json.loads(capsys.readouterr().out)
    assert any("other-prod-stack" in c for c in out["collisions"])
    assert labctl.main(["up", *common]) == labctl.EXIT_REFUSED
    calls = read_calls(calls_path)
    assert all("up" not in c for c in calls)


# --------------------------------------------------------------------------
# 4. Fake executable Docker CLI end-to-end TWICE for postgres & dbt-core + recovery
# --------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("profile_id", "cached_images"),
    [
        ("postgres", ["postgres:16.4-alpine"]),
        ("dbt-core", ["postgres:16.4-alpine", "ghcr.io/dbt-labs/dbt-postgres:1.8.2"]),
    ],
)
def test_fake_docker_end_to_end_twice_and_scoped_teardown(
    profile_id: str,
    cached_images: list[str],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Seed an unrelated existing Docker project to prove teardown is strictly scoped
    docker_bin, state_path, calls_path = make_fake_docker(
        tmp_path,
        images=cached_images,
        projects={"unrelated-user-app": str(tmp_path / "unrelated" / "docker-compose.yml")},
        containers=[{
            "ID": "cid-unrelated",
            "project": "unrelated-user-app",
            "Labels": "com.docker.compose.project=unrelated-user-app",
            "Ports": "127.0.0.1:19999->80/tcp",
        }],
        volumes=[{"project": "unrelated-user-app", "name": "unrelated-user-app_data"}],
    )
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 16384)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    state_dir = tmp_path / f"state-{profile_id}"
    for run_num in (1, 2):
        report_path = tmp_path / f"report-{profile_id}-run{run_num}.json"
        common = [
            "--profile", profile_id,
            "--offline",
            "--quiet",
            "--docker-bin", str(docker_bin),
            "--state-dir", str(state_dir),
        ]
        assert labctl.main(["check", *common]) == labctl.EXIT_OK
        assert labctl.main(["up", *common]) == labctl.EXIT_OK
        assert labctl.main(["seed", *common]) == labctl.EXIT_OK
        assert labctl.main(["fault", *common]) == labctl.EXIT_OK
        assert labctl.main(["verify", *common, "--report", str(report_path)]) == labctl.EXIT_OK
        assert labctl.main(["down", *common, "--report", str(report_path)]) == labctl.EXIT_OK

        report = json.loads(report_path.read_text(encoding="utf-8"))
        assert report["schema_version"] == labkit.REPORT_SCHEMA
        assert report["profile_id"] == profile_id
        assert report["execution_mode"] == "local-service"
        assert report["status"] == "passed"
        assert report["teardown_clean"] is True
        assert report["digest"].startswith("sha256:")
        assert all(c["passed"] for c in report["checks_run"])
        labctl.assert_report_privacy(report)

        # Verify digest integrity
        body = {k: v for k, v in report.items() if k != "digest"}
        assert report["digest"] == labkit.sha256_digest(body)

        # Scoped teardown: lab project gone, unrelated project completely untouched
        final_state = json.loads(state_path.read_text(encoding="utf-8"))
        assert f"beelzebub-lab-{profile_id}" not in final_state["projects"]
        assert "unrelated-user-app" in final_state["projects"]
        assert any(v["name"] == "unrelated-user-app_data" for v in final_state["volumes"])
        assert not (state_dir / "run").exists()

    # Never pulled, built (Docker image build), or globally pruned
    calls = read_calls(calls_path)
    assert calls, "expected fake docker invocations"
    for call in calls:
        docker_portion = call[: call.index("exec")] if "exec" in call else call
        assert "pull" not in docker_portion or "--pull" in docker_portion
        assert "prune" not in docker_portion and "build" not in docker_portion and "rmi" not in docker_portion


def test_interrupted_run_recovery_and_failure_log(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pg_spec = str(LOCAL_LABS_DIR / "profiles" / "postgres" / "docker-compose.yml")
    docker_bin, state_path, calls_path = make_fake_docker(
        tmp_path,
        images=["postgres:16.4-alpine"],
        projects={"beelzebub-lab-postgres": pg_spec, "other-project": "/opt/other/compose.yml"},
        containers=[
            {
                "ID": "cid-stale-lab",
                "project": "beelzebub-lab-postgres",
                "Labels": "com.docker.compose.project=beelzebub-lab-postgres",
                "Ports": "",
            },
            {
                "ID": "cid-other",
                "project": "other-project",
                "Labels": "com.docker.compose.project=other-project",
                "Ports": "",
            },
        ],
    )
    monkeypatch.setenv("FAKE_DOCKER_STATE", str(state_path))
    monkeypatch.setenv("FAKE_DOCKER_CALLS", str(calls_path))
    monkeypatch.setattr(labctl, "available_ram_mb", lambda: 8192)
    monkeypatch.setattr(labctl, "probe_port", lambda host, port: True)

    state_dir = tmp_path / "state-interrupted"
    journal = labctl.Journal(state_dir, "postgres")
    journal.data.update(
        active=True,
        mode="local-service",
        owned_project=True,
        in_progress={"step": "fault", "mode": "local-service", "at": "2026-12-12T00:00:00Z"},
    )
    journal.save()

    common = ["--profile", "postgres", "--offline", "--quiet", "--docker-bin", str(docker_bin), "--state-dir", str(state_dir)]
    assert labctl.main(["up", *common]) == labctl.EXIT_OK

    # Failure log recorded interruption + scoped recovery
    failures_text = (state_dir / "failures.log").read_text(encoding="utf-8")
    assert "interrupted" in failures_text
    assert "recovery" in failures_text

    # Scoped down ran before fresh up, and other-project was untouched
    calls = read_calls(calls_path)
    down_idx = next(i for i, c in enumerate(calls) if "compose" in c and "down" in c)
    up_idx = next(i for i, c in enumerate(calls) if "compose" in c and "up" in c)
    assert down_idx < up_idx
    assert "beelzebub-lab-postgres" in calls[down_idx]
    final_state = json.loads(state_path.read_text(encoding="utf-8"))
    assert "other-project" in final_state["projects"]


def test_postgres_verify_fails_without_remediation(tmp_path: Path) -> None:
    state_dir = tmp_path / "pg-noremediation"
    report_path = tmp_path / "pg-fail.json"
    common = ["--profile", "postgres", "--mode", "offline-fixture", "--quiet", "--state-dir", str(state_dir)]
    assert labctl.main(["up", *common]) == labctl.EXIT_OK
    assert labctl.main(["seed", *common]) == labctl.EXIT_OK
    assert labctl.main(["fault", *common]) == labctl.EXIT_OK
    rc = labctl.main(["verify", *common, "--remediation", "none", "--teardown", "--report", str(report_path)])
    assert rc == labctl.EXIT_FAILED
    report = json.loads(report_path.read_text(encoding="utf-8"))
    assert report["status"] == "failed"
    assert report["teardown_clean"] is True
    failed_ids = {c["id"] for c in report["checks_run"] if not c["passed"]}
    assert {"plan_uses_index", "migration_completed", "no_stranded_sessions"} <= failed_ids


# --------------------------------------------------------------------------
# 5. All 8 profiles offline-fixture lifecycle + privacy & sample report validation
# --------------------------------------------------------------------------


@pytest.mark.parametrize("profile_id", labkit.PROFILE_ORDER)
def test_all_eight_profiles_offline_fixture_lifecycle(profile_id: str, tmp_path: Path) -> None:
    state_dir = tmp_path / f"fixture-{profile_id}"
    report_path = tmp_path / f"{profile_id}.json"
    common = ["--profile", profile_id, "--mode", "offline-fixture", "--quiet", "--state-dir", str(state_dir)]
    assert labctl.main(["check", *common]) == labctl.EXIT_OK
    assert labctl.main(["up", *common]) == labctl.EXIT_OK
    assert labctl.main(["seed", *common]) == labctl.EXIT_OK
    assert labctl.main(["fault", *common]) == labctl.EXIT_OK
    assert labctl.main(["verify", *common, "--teardown", "--report", str(report_path)]) == labctl.EXIT_OK

    report = json.loads(report_path.read_text(encoding="utf-8"))
    assert report["schema_version"] == labkit.REPORT_SCHEMA
    assert report["profile_id"] == profile_id
    assert report["execution_mode"] == "offline-fixture"
    assert report["status"] == "passed"
    assert report["teardown_clean"] is True
    assert report["checks_run"] and all(c["passed"] for c in report["checks_run"])
    assert "before" in report["before_after_metrics"] and "after" in report["before_after_metrics"]
    labctl.assert_report_privacy(report)


def test_sample_report_and_privacy_guard() -> None:
    sample_path = LOCAL_LABS_DIR / "sample_local_lab_report_v1.json"
    assert sample_path.is_file()
    report = json.loads(sample_path.read_text(encoding="utf-8"))

    required_keys = {
        "schema_version",
        "profile_id",
        "execution_mode",
        "status",
        "checks_run",
        "before_after_metrics",
        "teardown_clean",
        "completed_at",
        "digest",
    }
    assert required_keys == set(report.keys())
    assert report["schema_version"] == "beelzebub.local_lab_report.v1"
    assert report["execution_mode"] in {"local-service", "offline-fixture"}
    assert report["status"] in {"passed", "failed", "missing_prerequisite"}
    assert isinstance(report["teardown_clean"], bool)
    assert report["completed_at"].endswith("Z")
    assert report["digest"].startswith("sha256:")
    body = {k: v for k, v in report.items() if k != "digest"}
    assert report["digest"] == labkit.sha256_digest(body)
    labctl.assert_report_privacy(report)

    # Negative privacy checks: reject absolute paths, tracebacks, private keys, synthetic secret
    for bad_value in (
        "/home/user/secret/file.sql",
        r"C:\Users\User\secret.txt",
        "Traceback (most recent call last):",
        "-----BEGIN PRIVATE KEY-----",
        labkit.SYNTHETIC_SECRET,
    ):
        leaky = dict(report)
        leaky["checks_run"] = [{"id": "leak", "passed": True, "detail": bad_value}]
        with pytest.raises(labkit.LabError):
            labctl.assert_report_privacy(leaky)


def test_local_model_grades_answers_against_retrieved_and_expected_sources(monkeypatch) -> None:
    module = labkit.load_step_module("local-model", "verify")
    scenario = module.scenario
    spec = scenario.load_spec(LOCAL_LABS_DIR / "profiles" / "local-model")
    expected = [item["relevant_id"] for item in spec["queries"]]
    seen = []

    def respond(prompt, settings):
        source = expected[len(seen)]
        seen.append(prompt)
        assert f"[{source}]" in prompt
        return f"Answer [{source}]"

    success = scenario.evaluate_strategy("hybrid_bm25_trigram", spec, generate=respond)
    assert len(seen) == len(expected)
    assert success["answer_mode"] == "local-generation"
    assert success["citation_grounded_rate"] == 1
    for answer in ("No citation", "[doc-01] [doc-99]"):
        failed = scenario.evaluate_strategy("hybrid_bm25_trigram", spec, generate=lambda *_: answer)
        assert failed["citation_grounded_rate"] == 0
        assert failed["citation_failure_ids"] != "none"

    def unavailable(*args, **kwargs):
        raise ConnectionRefusedError()

    monkeypatch.setattr(scenario, "HTTPConnection", unavailable)
    with pytest.raises(RuntimeError, match="Local generation failed"):
        scenario.generate_local_answer("test", spec["settings"])
