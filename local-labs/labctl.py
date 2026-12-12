#!/usr/bin/env python3
"""labctl.py -- offline-first launcher for the Beelzebub optional local labs.

Stdlib only. Every mutation is scoped to the lab's own compose project
(``beelzebub-lab-<id>``) or kind cluster; the launcher never pulls images,
never builds, never runs global cleanup and never touches repository files
(run state lives under ``--state-dir``, default
``local-labs/.local-lab-state/<id>``, which is git-ignored).

Commands::

    labctl.py list [--json]
    labctl.py preflight --profile <id|all> [--offline] [--json]
    labctl.py check     --profile <id> [--offline] [--json]
    labctl.py up        --profile <id> [--offline] [--mode local-service|offline-fixture]
    labctl.py seed      --profile <id>
    labctl.py fault     --profile <id>
    labctl.py verify    --profile <id> [--report out.json] [--remediation reference|none|<file>] [--teardown]
    labctl.py down      --profile <id> [--report out.json]
    labctl.py provision --profile <id>      (prints optional online commands; never runs them)

Exit codes: 0 ok, 1 failed, 2 missing prerequisite, 3 refused (collision or
unsafe spec), 4 usage/order error, 130 interrupted.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import socket
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

LOCAL_LABS_DIR = Path(__file__).resolve().parent
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402
from labkit import (  # noqa: E402
    CommandResult,
    LabContext,
    LabError,
    MissingPrerequisite,
    OrderError,
    RefusedError,
    ServiceRunner,
    StepError,
    check,
    require_ok,
)

STEPS = ("up", "seed", "fault", "verify", "down")
EXIT_OK, EXIT_FAILED, EXIT_MISSING, EXIT_REFUSED, EXIT_USAGE, EXIT_INTERRUPTED = 0, 1, 2, 3, 4, 130
DEFAULT_STATE_ROOT = LOCAL_LABS_DIR / ".local-lab-state"
MIN_PYTHON = (3, 10)
FIXTURE_MIN_DISK_MB = 64
LOOPBACK = "127.0.0.1"


# --------------------------------------------------------------------------
# Host probes (module-level so tests can monkeypatch them)
# --------------------------------------------------------------------------


def available_ram_mb() -> int | None:
    try:
        with open("/proc/meminfo", encoding="ascii") as handle:
            for line in handle:
                if line.startswith("MemAvailable:"):
                    return int(line.split()[1]) // 1024
    except (OSError, ValueError, IndexError):
        pass
    try:
        pages = os.sysconf("SC_AVPHYS_PAGES")
        size = os.sysconf("SC_PAGE_SIZE")
        return int(pages * size // (1024 * 1024))
    except (ValueError, OSError, AttributeError):
        return None


def free_disk_mb(path: Path) -> int | None:
    probe = Path(path)
    while not probe.exists() and probe != probe.parent:
        probe = probe.parent
    try:
        return int(shutil.disk_usage(probe).free // (1024 * 1024))
    except OSError:
        return None


def probe_port(host: str, port: int) -> bool:
    """Return True when ``host:port`` can be bound (i.e. is free)."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind((host, port))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def resolve_bin(explicit: str | None, env_name: str, default_name: str) -> str | None:
    candidate = explicit or os.environ.get(env_name) or default_name
    if not candidate:
        return None
    if os.sep in candidate or (os.altsep and os.altsep in candidate):
        path = Path(candidate)
        return str(path) if path.is_file() and os.access(path, os.X_OK) else None
    return shutil.which(candidate)


# --------------------------------------------------------------------------
# Options + journal
# --------------------------------------------------------------------------


@dataclass
class Options:
    mode: str | None = None
    offline: bool = False
    docker_bin: str | None = None
    kind_bin: str | None = None
    kubectl_bin: str | None = None
    model_path: str | None = None
    state_dir: Path = DEFAULT_STATE_ROOT
    json: bool = False
    quiet: bool = False
    report: Path | None = None
    remediation: str = "reference"
    teardown: bool = False
    extra: dict[str, Any] = field(default_factory=dict)

    def resolved_mode(self, journal: "Journal | None" = None) -> str:
        if self.mode:
            return self.mode
        if journal is not None and journal.data.get("mode"):
            return str(journal.data["mode"])
        return "local-service"


class Journal:
    """Recoverable run journal + append-only failure log inside the state dir."""

    def __init__(self, state_dir: Path, profile_id: str) -> None:
        self.state_dir = Path(state_dir)
        self.path = self.state_dir / "journal.json"
        self.failures_path = self.state_dir / "failures.log"
        default = {
            "schema_version": labkit.JOURNAL_SCHEMA,
            "profile_id": profile_id,
            "mode": None,
            "active": False,
            "owned_project": False,
            "run_id": 0,
            "in_progress": None,
            "steps": {},
            "history": [],
        }
        loaded = labkit.read_json(self.path)
        self.data = default if not isinstance(loaded, dict) else {**default, **loaded}

    def save(self) -> None:
        labkit.atomic_write_json(self.path, self.data)

    def begin(self, step: str, mode: str) -> None:
        self.data["in_progress"] = {"step": step, "mode": mode, "at": labkit.utc_now_iso()}
        self.save()

    def finish(self, step: str, status: str, mode: str) -> None:
        self.data["steps"][step] = status
        self.data["in_progress"] = None
        self.data["history"] = (self.data.get("history") or [])[-99:] + [
            {"step": step, "status": status, "mode": mode, "at": labkit.utc_now_iso()}
        ]
        self.save()

    def log_failure(self, step: str, kind: str, message: str) -> None:
        self.state_dir.mkdir(parents=True, exist_ok=True)
        line = json.dumps(
            {
                "at": labkit.utc_now_iso(),
                "step": step,
                "kind": kind,
                "message": labkit.sanitize_text(message, 240),
            },
            sort_keys=True,
        )
        with open(self.failures_path, "a", encoding="utf-8") as handle:
            handle.write(line + "\n")
            handle.flush()
            os.fsync(handle.fileno())

    def recover(self) -> dict[str, Any] | None:
        pending = self.data.get("in_progress")
        if not pending:
            return None
        self.log_failure(
            str(pending.get("step")),
            "interrupted",
            f"previous `{pending.get('step')}` did not finish; recovering with scoped actions",
        )
        self.data["in_progress"] = None
        self.data["recovered_from"] = pending
        self.save()
        return pending


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------


def say(opts: Options, message: str) -> None:
    if not opts.quiet and not opts.json:
        print(message)


def run_dir(opts: Options) -> Path:
    return opts.state_dir / "run"


def spec_path(entry: dict[str, Any]) -> Path:
    return LOCAL_LABS_DIR / entry["spec_path"]


def make_runner(entry: dict[str, Any], opts: Options) -> ServiceRunner:
    compose_spec = spec_path(entry) if entry.get("driver") == "compose" else None
    extra_env: dict[str, str] = {}
    if entry.get("optional_local_model") and opts.model_path:
        extra_env[entry.get("local_model_env", "BEELZEBUB_LOCAL_MODEL_PATH")] = opts.model_path
    return ServiceRunner(
        opts.docker_bin,
        entry["compose_project"],
        labkit.profile_dir(entry),
        compose_spec,
        kind_bin=opts.kind_bin,
        kubectl_bin=opts.kubectl_bin,
        kube_context=entry.get("kube_context"),
        extra_env=extra_env,
    )


def make_ctx(entry: dict[str, Any], opts: Options, mode: str, runner: ServiceRunner | None) -> LabContext:
    ctx = LabContext(
        profile=entry,
        state_dir=run_dir(opts),
        mode=mode,
        runner=runner if mode == "local-service" else None,
        options={
            "remediation": opts.remediation,
            "quiet": opts.quiet or opts.json,
            "model_path": opts.model_path,
            "offline": opts.offline,
            **opts.extra,
        },
    )
    ctx.state_dir.mkdir(parents=True, exist_ok=True)
    return ctx


def safe_call(fn: Callable[..., CommandResult], *args: Any, **kwargs: Any) -> CommandResult:
    try:
        return fn(*args, **kwargs)
    except (MissingPrerequisite, StepError) as exc:
        return CommandResult(127, "", str(exc))


def parse_json_records(text: str) -> list[dict[str, Any]]:
    text = text.strip()
    if not text:
        return []
    try:
        data = json.loads(text)
        if isinstance(data, list):
            return [d for d in data if isinstance(d, dict)]
        if isinstance(data, dict):
            return [data]
    except json.JSONDecodeError:
        pass
    records: list[dict[str, Any]] = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict):
            records.append(obj)
    return records


def same_file(a: str, b: Path) -> bool:
    try:
        return os.path.normcase(os.path.realpath(a.strip())) == os.path.normcase(os.path.realpath(str(b)))
    except (OSError, ValueError):
        return False


def project_status(entry: dict[str, Any], runner: ServiceRunner, journal: Journal | None) -> dict[str, Any]:
    """Detect our own running project and any unrelated collisions."""
    project = entry["compose_project"]
    owned = False
    name_collision: str | None = None
    port_collisions: list[str] = []
    if entry.get("driver") == "kind":
        res = safe_call(runner.kind, "get", "clusters", timeout=30) if runner.kind_bin else CommandResult(127, "", "")
        clusters = [c.strip() for c in res.stdout.splitlines() if c.strip()] if res.ok else []
        if project in clusters:
            if journal is not None and journal.data.get("owned_project"):
                owned = True
            else:
                name_collision = f"kind cluster `{project}` exists but was not created from this state dir"
    else:
        res = safe_call(runner.docker, "compose", "ls", "--all", "--format", "json")
        for record in parse_json_records(res.stdout) if res.ok else []:
            if record.get("Name") != project:
                continue
            configs = [c for c in str(record.get("ConfigFiles", "")).split(",") if c.strip()]
            if any(same_file(c, spec_path(entry)) for c in configs):
                owned = True
            else:
                name_collision = f"compose project `{project}` belongs to an unrelated configuration"
    res = safe_call(runner.docker, "ps", "--format", "{{json .}}")
    for record in parse_json_records(res.stdout) if res.ok else []:
        labels = str(record.get("Labels", ""))
        match = re.search(r"com\.docker\.compose\.project=([^,]+)", labels) or re.search(
            r"io\.x-k8s\.kind\.cluster=([^,]+)", labels
        )
        owner = match.group(1) if match else None
        ports = str(record.get("Ports", ""))
        for port in labkit.host_ports(entry):
            if re.search(rf"(?:^|[\s,])(?:\d+\.\d+\.\d+\.\d+|\[::\]|::):{port}->", ports) and owner != project:
                port_collisions.append(f"host port {port} is published by another project ({owner or 'unlabelled container'})")
    collisions = ([name_collision] if name_collision else []) + port_collisions
    return {
        "owned_running": owned,
        "name_collision": name_collision,
        "port_collisions": port_collisions,
        "collisions": collisions,
    }


# --------------------------------------------------------------------------
# Preflight
# --------------------------------------------------------------------------


def preflight(entry: dict[str, Any], opts: Options, journal: Journal | None = None, mode: str | None = None) -> dict[str, Any]:
    mode = mode or opts.resolved_mode(journal)
    items: list[dict[str, Any]] = []

    def add(item_id: str, ok: bool, required: bool, detail: str) -> None:
        items.append({"id": item_id, "ok": bool(ok), "required": bool(required), "detail": labkit.sanitize_text(detail)})

    version = f"{sys.version_info.major}.{sys.version_info.minor}"
    add("python_version", sys.version_info >= MIN_PYTHON, True, f"python {version} (need >= 3.10)")

    model_required = mode == "local-service"
    if mode == "offline-fixture":
        disk = free_disk_mb(opts.state_dir)
        add("disk", disk is None or disk >= FIXTURE_MIN_DISK_MB, True, f"{disk} MB free (fixture needs {FIXTURE_MIN_DISK_MB} MB)")
        if entry.get("optional_local_model"):
            _model_item(entry, opts, add, required=False)
        return _finish_preflight(entry, mode, opts, items)

    runner = make_runner(entry, opts)
    docker_ok = False
    if entry.get("requires_docker"):
        if not opts.docker_bin:
            add("docker_cli", False, True, "docker CLI not found; install Docker or set --docker-bin / BEELZEBUB_DOCKER_BIN")
        else:
            res = safe_call(runner.docker, "version", "--format", "{{.Server.Version}}", timeout=20)
            docker_ok = res.ok
            add("docker_cli", res.ok, True, f"docker server {res.stdout.strip()}" if res.ok else f"docker daemon unreachable: {res.tail()}")
    if entry.get("driver") == "compose":
        if docker_ok:
            res = safe_call(runner.docker, "compose", "version", "--short", timeout=20)
            add("docker_compose", res.ok, True, f"compose {res.stdout.strip()}" if res.ok else "docker compose plugin missing")
        else:
            add("docker_compose", False, True, "requires a reachable docker CLI")
    if entry.get("driver") == "kind":
        add("kind_cli", bool(opts.kind_bin), True, "kind found" if opts.kind_bin else "kind not found; set --kind-bin / BEELZEBUB_KIND_BIN")
        add(
            "kubectl_cli",
            bool(opts.kubectl_bin),
            True,
            "kubectl found" if opts.kubectl_bin else "kubectl not found; set --kubectl-bin / BEELZEBUB_KUBECTL_BIN",
        )

    cached: set[str] = set()
    if docker_ok:
        res = safe_call(runner.docker, "images", "--format", "{{.Repository}}:{{.Tag}}")
        if res.ok:
            cached = {line.strip() for line in res.stdout.splitlines() if line.strip()}
    for image in entry.get("pinned_images", []):
        if image in cached:
            add(f"image:{image}", True, True, "cached locally")
        elif not docker_ok:
            add(f"image:{image}", False, True, "cannot inspect the local image cache without docker")
        elif opts.offline:
            add(f"image:{image}", False, True, "not cached; --offline forbids pulls (nothing was downloaded)")
        else:
            add(f"image:{image}", False, True, "not cached; the launcher never pulls. Optional online step: labctl.py provision")
    if entry.get("adapter_image"):
        adapter = entry["adapter_image"]
        add("dbt_adapter_cached", adapter in cached, True, "dbt-postgres adapter image cached" if adapter in cached else "dbt adapter image not cached")

    owned = False
    port_collisions: list[str] = []
    if docker_ok:
        status = project_status(entry, runner, journal)
        owned = status["owned_running"]
        port_collisions = list(status["port_collisions"])
    for port in labkit.host_ports(entry):
        if owned:
            add(f"port:{port}", True, True, "held by this lab's own project")
        else:
            docker_busy = any(f"host port {port} " in msg for msg in port_collisions)
            free = (not docker_busy) and probe_port(LOOPBACK, port)
            add(f"port:{port}", free, True, f"{LOOPBACK}:{port} free" if free else f"{LOOPBACK}:{port} is already in use")

    ram = available_ram_mb()
    need_ram = int(entry.get("min_ram_mb", 0))
    if ram is None:
        add("ram", True, False, f"available RAM unknown (profile needs {need_ram} MB)")
    else:
        add("ram", ram >= need_ram, True, f"{ram} MB available, profile needs {need_ram} MB")
    disk = free_disk_mb(opts.state_dir)
    need_disk = int(entry.get("min_disk_mb", 0))
    if disk is None:
        add("disk", True, False, f"free disk unknown (profile needs {need_disk} MB)")
    else:
        add("disk", disk >= need_disk, True, f"{disk} MB free, profile needs {need_disk} MB")

    import importlib.util

    for package in entry.get("python_packages", []):
        found = importlib.util.find_spec(package) is not None
        add(f"python_package:{package}", found, True, "importable" if found else "not installed (install offline from a local wheel cache)")

    if entry.get("optional_local_model"):
        _model_item(entry, opts, add, required=model_required)
    return _finish_preflight(entry, mode, opts, items)


def _model_item(entry: dict[str, Any], opts: Options, add: Callable[..., None], required: bool) -> None:
    env_name = entry.get("local_model_env", "BEELZEBUB_LOCAL_MODEL_PATH")
    raw = opts.model_path or os.environ.get(env_name)
    exts = tuple(entry.get("local_model_extensions", [".gguf"]))
    if not raw:
        add("local_model_file", False, required, f"no local model configured; pass --model-path or export {env_name}")
        return
    path = Path(raw)
    if not path.is_file():
        add("local_model_file", False, required, "configured local model file does not exist")
    elif path.stat().st_size <= 0:
        add("local_model_file", False, required, "configured local model file is empty")
    elif exts and path.suffix.lower() not in exts:
        add("local_model_file", False, required, f"local model must be one of {', '.join(exts)}")
    else:
        size_mb = max(1, path.stat().st_size // (1024 * 1024))
        add("local_model_file", True, required, f"local model file present ({size_mb} MB, {path.suffix.lower()})")


def _finish_preflight(entry: dict[str, Any], mode: str, opts: Options, items: list[dict[str, Any]]) -> dict[str, Any]:
    missing = [item["id"] for item in items if item["required"] and not item["ok"]]
    return {
        "profile_id": entry["id"],
        "mode": mode,
        "offline": bool(opts.offline),
        "status": "ready" if not missing else "missing_prerequisite",
        "items": items,
        "missing": missing,
    }


def print_preflight(result: dict[str, Any], opts: Options) -> None:
    if opts.json:
        return
    say(opts, f"preflight {result['profile_id']} ({result['mode']}{', offline' if result['offline'] else ''}): {result['status']}")
    for item in result["items"]:
        tag = "ok" if item["ok"] else ("MISSING" if item["required"] else "info")
        say(opts, f"  [{tag}] {item['id']}: {item['detail']}")
    if result["missing"]:
        say(opts, "  missing prerequisites (nothing was started): " + ", ".join(result["missing"]))


# --------------------------------------------------------------------------
# Gate, teardown, reports
# --------------------------------------------------------------------------


def gate(entry: dict[str, Any], opts: Options, journal: Journal, mode: str) -> dict[str, Any]:
    result = preflight(entry, opts, journal, mode)
    problems = labkit.validate_profile_specs(entry)
    status: dict[str, Any] = {"owned_running": False, "collisions": [], "name_collision": None, "port_collisions": []}
    if mode == "local-service" and opts.docker_bin:
        status = project_status(entry, make_runner(entry, opts), journal)
    return {"preflight": result, "spec_problems": problems, **status}


def raise_for_gate(gated: dict[str, Any]) -> None:
    if gated["spec_problems"]:
        raise RefusedError("unsafe spec: " + "; ".join(gated["spec_problems"][:3]))
    if gated["collisions"]:
        raise RefusedError("refusing to reuse unrelated resources: " + "; ".join(gated["collisions"][:3]))
    if gated["preflight"]["missing"]:
        raise MissingPrerequisite("missing prerequisites: " + ", ".join(gated["preflight"]["missing"]))


def teardown(entry: dict[str, Any], opts: Options, runner: ServiceRunner) -> bool:
    project = entry["compose_project"]
    if entry.get("driver") == "kind":
        require_ok(runner.kind("delete", "cluster", "--name", project, timeout=300), "kind delete cluster")
        res = safe_call(runner.kind, "get", "clusters", timeout=30)
        clean = res.ok and project not in [c.strip() for c in res.stdout.splitlines()]
    else:
        require_ok(runner.compose("down", "-v", "--remove-orphans", "--timeout", "10", timeout=300), "compose down")
        ls = safe_call(runner.docker, "compose", "ls", "--all", "--format", "json")
        still_listed = any(r.get("Name") == project for r in parse_json_records(ls.stdout)) if ls.ok else True
        ps = safe_call(runner.compose, "ps", "--all", "--format", "json")
        leftover = parse_json_records(ps.stdout) if ps.ok else [{"unknown": True}]
        vols = safe_call(
            runner.docker, "volume", "ls", "--quiet", "--filter", f"label=com.docker.compose.project={project}"
        )
        leftover_vols = [v for v in vols.stdout.splitlines() if v.strip()] if vols.ok else ["unknown"]
        clean = not still_listed and not leftover and not leftover_vols
    if run_dir(opts).exists():
        shutil.rmtree(run_dir(opts))
    return clean


def build_report(
    entry: dict[str, Any],
    mode: str,
    status: str,
    checks: list[dict[str, Any]],
    metrics: dict[str, Any],
    teardown_clean: bool,
) -> dict[str, Any]:
    clean_metrics = labkit.sanitize_metrics(metrics or {})
    clean_metrics.setdefault("before", {})
    clean_metrics.setdefault("after", {})
    report: dict[str, Any] = {
        "schema_version": labkit.REPORT_SCHEMA,
        "profile_id": entry["id"],
        "execution_mode": mode,
        "status": status,
        "checks_run": [check(c.get("id", "unnamed"), bool(c.get("passed")), c.get("detail", "")) for c in checks],
        "before_after_metrics": clean_metrics,
        "teardown_clean": bool(teardown_clean),
        "completed_at": labkit.utc_now_iso(),
    }
    report["digest"] = labkit.sha256_digest(report)
    return report


def redigest(report: dict[str, Any]) -> dict[str, Any]:
    body = {k: v for k, v in report.items() if k != "digest"}
    body["digest"] = labkit.sha256_digest(body)
    return body


def assert_report_privacy(report: dict[str, Any]) -> None:
    text = labkit.canonical_json(report)
    if labkit.contains_absolute_path(text):
        raise LabError("report would contain an absolute path; refusing to write it")
    for marker in ("Traceback", "BEGIN PRIVATE KEY", labkit.SYNTHETIC_SECRET):
        if marker in text:
            raise LabError("report would contain raw logs or credentials; refusing to write it")


def write_report(path: Path, report: dict[str, Any]) -> None:
    assert_report_privacy(report)
    labkit.atomic_write_json(Path(path), report)


# --------------------------------------------------------------------------
# Step implementations
# --------------------------------------------------------------------------


def reset_run_dir(opts: Options) -> None:
    target = run_dir(opts)
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True, exist_ok=True)


def require_active(journal: Journal, mode: str, step: str, needs: tuple[str, ...] = ()) -> None:
    if not journal.data.get("active"):
        raise OrderError(f"`{step}` needs a running lab; run `up` first")
    if journal.data.get("mode") != mode:
        raise OrderError(f"lab is running in {journal.data.get('mode')} mode, not {mode}")
    for need in needs:
        if journal.data.get("steps", {}).get(need) != "passed":
            raise OrderError(f"`{step}` needs a successful `{need}` first")


def do_up(entry: dict[str, Any], opts: Options, journal: Journal, mode: str, interrupted: dict[str, Any] | None) -> int:
    if mode == "offline-fixture":
        problems = labkit.validate_profile_specs(entry)
        if problems:
            raise RefusedError("unsafe spec: " + "; ".join(problems[:3]))
        reset_run_dir(opts)
        journal.data.update(active=True, mode=mode, owned_project=False, steps={}, run_id=int(journal.data.get("run_id", 0)) + 1)
        journal.save()
        say(opts, f"[{entry['id']}] offline fixture workspace ready (no Docker, no network)")
        return EXIT_OK

    gated = gate(entry, opts, journal, mode)
    print_preflight(gated["preflight"], opts)
    raise_for_gate(gated)
    runner = make_runner(entry, opts)
    if gated["owned_running"] or interrupted or journal.data.get("active"):
        journal.log_failure("up", "recovery", "previous lab run found; running scoped teardown before up")
        say(opts, f"[{entry['id']}] recovering: scoped teardown of {entry['compose_project']} before up")
        teardown(entry, opts, runner)
    reset_run_dir(opts)
    journal.data.update(active=False, mode=mode, owned_project=True, steps={}, run_id=int(journal.data.get("run_id", 0)) + 1)
    journal.save()
    if entry.get("driver") == "kind":
        base = labkit.profile_dir(entry)
        node_image = next(i for i in entry["pinned_images"] if i.startswith("kindest/node:"))
        require_ok(
            runner.kind(
                "create", "cluster", "--name", entry["compose_project"], "--config", str(base / "kind-config.yaml"),
                "--image", node_image, "--wait", "180s", timeout=600,
            ),
            "kind create cluster",
        )
        for image in entry["pinned_images"]:
            if image == node_image:
                continue
            require_ok(runner.kind("load", "docker-image", image, "--name", entry["compose_project"], timeout=300), "kind load")
    else:
        require_ok(
            runner.compose(
                "up", "-d", "--wait", "--wait-timeout", "300", "--pull", "never", "--no-build", "--remove-orphans",
                timeout=600,
            ),
            "compose up",
        )
    journal.data["active"] = True
    journal.save()
    say(opts, f"[{entry['id']}] {entry['compose_project']} is up (loopback only: {', '.join(entry['loopback_ports'])})")
    return EXIT_OK


def do_seed_or_fault(step: str) -> Callable[..., int]:
    def _run(entry: dict[str, Any], opts: Options, journal: Journal, mode: str, interrupted: dict[str, Any] | None) -> int:
        require_active(journal, mode, step, ("seed",) if step == "fault" else ())
        runner = make_runner(entry, opts) if mode == "local-service" else None
        ctx = make_ctx(entry, opts, mode, runner)
        module = labkit.load_step_module(entry["id"], step)
        result = module.run(ctx) or {}
        ctx.save_state(f"{step}_result", labkit.sanitize_metrics({"result": result}))
        for key, val in sorted(result.items()):
            say(opts, f"  {key}={val}")
        say(opts, f"[{entry['id']}] {step} complete ({mode})")
        return EXIT_OK

    return _run


def do_verify(entry: dict[str, Any], opts: Options, journal: Journal, mode: str, interrupted: dict[str, Any] | None) -> int:
    checks: list[dict[str, Any]] = []
    metrics: dict[str, Any] = {}
    active = bool(journal.data.get("active")) and journal.data.get("mode") == mode
    if not active:
        result = preflight(entry, opts, journal, mode)
        if result["missing"]:
            status = "missing_prerequisite"
            checks = [check(f"prerequisite:{i['id']}", False, i["detail"]) for i in result["items"] if i["required"] and not i["ok"]]
        else:
            status = "failed"
            checks = [check("lab_running", False, "run `up`, `seed` and `fault` before verify")]
    elif journal.data.get("steps", {}).get("seed") != "passed":
        status = "failed"
        checks = [check("seeded", False, "run `seed` before verify")]
    else:
        runner = make_runner(entry, opts) if mode == "local-service" else None
        ctx = make_ctx(entry, opts, mode, runner)
        module = labkit.load_step_module(entry["id"], "verify")
        try:
            out = module.run(ctx) or {}
            checks = list(out.get("checks", []))
            metrics = dict(out.get("before_after_metrics", {}))
            status = "passed" if checks and all(c.get("passed") for c in checks) else "failed"
        except MissingPrerequisite as exc:
            status = "missing_prerequisite"
            checks = [check("prerequisite:runtime", False, str(exc))]
    teardown_clean = False
    if opts.teardown and active:
        teardown_clean = run_down(entry, opts, journal, mode)
    report = build_report(entry, mode, status, checks, metrics, teardown_clean)
    assert_report_privacy(report)
    labkit.atomic_write_json(opts.state_dir / "last_verify.json", report)
    if opts.report:
        write_report(opts.report, report)
    if opts.json:
        print(json.dumps(report, indent=2, sort_keys=True))
    else:
        for item in report["checks_run"]:
            say(opts, f"  [{'pass' if item['passed'] else 'FAIL'}] {item['id']}: {item['detail']}")
        say(opts, f"[{entry['id']}] verify {status} ({mode})")
    if status == "passed":
        return EXIT_OK
    return EXIT_MISSING if status == "missing_prerequisite" else EXIT_FAILED


def run_down(entry: dict[str, Any], opts: Options, journal: Journal, mode: str) -> bool:
    if mode == "offline-fixture":
        if run_dir(opts).exists():
            shutil.rmtree(run_dir(opts))
        clean = not run_dir(opts).exists()
    else:
        if not opts.docker_bin:
            raise MissingPrerequisite("docker CLI not available; nothing was torn down")
        runner = make_runner(entry, opts)
        status = project_status(entry, runner, journal)
        if status["name_collision"]:
            raise RefusedError(status["name_collision"] + "; refusing to tear it down")
        clean = teardown(entry, opts, runner)
    journal.data.update(active=False, owned_project=False)
    journal.save()
    return clean


def do_down(entry: dict[str, Any], opts: Options, journal: Journal, mode: str, interrupted: dict[str, Any] | None) -> int:
    clean = run_down(entry, opts, journal, mode)
    last = labkit.read_json(opts.state_dir / "last_verify.json")
    if isinstance(last, dict) and last.get("profile_id") == entry["id"]:
        last["teardown_clean"] = bool(clean)
        last = redigest(last)
        assert_report_privacy(last)
        labkit.atomic_write_json(opts.state_dir / "last_verify.json", last)
        if opts.report:
            write_report(opts.report, last)
    say(opts, f"[{entry['id']}] down: teardown {'clean' if clean else 'INCOMPLETE'} (scope: {entry['compose_project']})")
    return EXIT_OK if clean else EXIT_FAILED


STEP_FUNCS: dict[str, Callable[..., int]] = {
    "up": do_up,
    "seed": do_seed_or_fault("seed"),
    "fault": do_seed_or_fault("fault"),
    "verify": do_verify,
    "down": do_down,
}


def run_step(step: str, entry: dict[str, Any], opts: Options) -> int:
    opts.state_dir.mkdir(parents=True, exist_ok=True)
    journal = Journal(opts.state_dir, entry["id"])
    interrupted = journal.recover()
    if interrupted:
        say(opts, f"[{entry['id']}] previous `{interrupted.get('step')}` was interrupted; logged and recovering")
    mode = opts.resolved_mode(journal)
    journal.begin(step, mode)
    try:
        code = STEP_FUNCS[step](entry, opts, journal, mode, interrupted)
    except KeyboardInterrupt:
        journal.log_failure(step, "interrupted", "interrupted by user")
        journal.finish(step, "interrupted", mode)
        print(f"[{entry['id']}] {step} interrupted; re-run `{step}` or `down` to recover", file=sys.stderr)
        return EXIT_INTERRUPTED
    except LabError as exc:
        journal.log_failure(step, type(exc).__name__, str(exc))
        journal.finish(step, "failed", mode)
        print(f"[{entry['id']}] {step} failed: {labkit.sanitize_text(exc, 300)}", file=sys.stderr)
        return exc.exit_code
    except Exception as exc:  # pragma: no cover - defensive; keep the log recoverable
        journal.log_failure(step, "unexpected", f"{type(exc).__name__}: {exc}")
        journal.finish(step, "failed", mode)
        print(f"[{entry['id']}] {step} failed unexpectedly: {labkit.sanitize_text(exc, 300)}", file=sys.stderr)
        return EXIT_FAILED
    journal.finish(step, "passed" if code == EXIT_OK else "failed", mode)
    return code


# --------------------------------------------------------------------------
# Non-step commands
# --------------------------------------------------------------------------


def cmd_list(manifest: dict[str, Any], opts: Options) -> int:
    rows = [
        {
            "id": p["id"],
            "order": p["order"],
            "title": p["title"],
            "lesson_links": p["lesson_links"],
            "driver": p["driver"],
            "compose_project": p["compose_project"],
            "loopback_ports": p["loopback_ports"],
            "min_ram_mb": p["min_ram_mb"],
            "min_disk_mb": p["min_disk_mb"],
            "requires_docker": p["requires_docker"],
            "runtime_verified": p.get("runtime_verified", False),
        }
        for p in sorted(manifest["profiles"], key=lambda p: p["order"])
    ]
    if opts.json:
        print(json.dumps({"schema_version": manifest["schema_version"], "profiles": rows}, indent=2))
        return EXIT_OK
    for row in rows:
        print(
            f"{row['order']}. {row['id']:<20} lessons {', '.join(row['lesson_links']):<14} "
            f"RAM {row['min_ram_mb']:>5} MB  ports {', '.join(row['loopback_ports'])}"
        )
    print("Low-memory route: run one profile at a time and `down` before the next `up`.")
    return EXIT_OK


def cmd_preflight(manifest: dict[str, Any], profile: str, opts: Options) -> int:
    entries = sorted(manifest["profiles"], key=lambda p: p["order"]) if profile == "all" else [labkit.profile_entry(manifest, profile)]
    results = []
    for entry in entries:
        state = opts.state_dir if profile != "all" else (DEFAULT_STATE_ROOT / entry["id"] if opts.state_dir == DEFAULT_STATE_ROOT / "all" else opts.state_dir)
        sub = Options(**{**opts.__dict__, "state_dir": state})
        journal = Journal(state, entry["id"]) if (state / "journal.json").exists() else None
        result = preflight(entry, sub, journal)
        results.append(result)
        print_preflight(result, opts)
    if opts.json:
        payload: Any = results[0] if profile != "all" else {"profiles": results}
        print(json.dumps(payload, indent=2, sort_keys=True))
    return EXIT_OK if all(r["status"] == "ready" for r in results) else EXIT_MISSING


def cmd_check(manifest: dict[str, Any], profile: str, opts: Options) -> int:
    entry = labkit.profile_entry(manifest, profile)
    journal = Journal(opts.state_dir, entry["id"])
    mode = opts.resolved_mode(journal)
    gated = gate(entry, opts, journal, mode)
    if gated["spec_problems"] or gated["collisions"]:
        status, code = "refused", EXIT_REFUSED
    elif gated["preflight"]["missing"]:
        status, code = "missing_prerequisite", EXIT_MISSING
    else:
        status, code = "ready", EXIT_OK
    payload = {
        "profile_id": entry["id"],
        "mode": mode,
        "status": status,
        "preflight": gated["preflight"],
        "spec_problems": gated["spec_problems"],
        "collisions": gated["collisions"],
        "owned_running": gated["owned_running"],
    }
    if opts.json:
        print(json.dumps(payload, indent=2, sort_keys=True))
    else:
        print_preflight(gated["preflight"], opts)
        for problem in gated["spec_problems"]:
            say(opts, f"  [UNSAFE] {problem}")
        for collision in gated["collisions"]:
            say(opts, f"  [COLLISION] {collision}")
        say(opts, f"check {entry['id']}: {status}")
    return code


def cmd_provision(manifest: dict[str, Any], profile: str, opts: Options) -> int:
    entry = labkit.profile_entry(manifest, profile)
    print("# OPTIONAL ONLINE PROVISIONING -- the launcher never runs these commands.")
    print("# Run them yourself while online, then go back to offline mode.")
    for image in entry["pinned_images"]:
        print(f"docker pull {image}")
    if entry.get("driver") == "kind":
        print(f"# install kind {entry['pinned_tools']['kind']} and kubectl {entry['pinned_tools']['kubectl']} from your package manager")
    if entry.get("optional_local_model"):
        print("# copy a licensed GGUF model you are allowed to use onto local disk, then:")
        print(f"export {entry.get('local_model_env', 'BEELZEBUB_LOCAL_MODEL_PATH')}=<path-to-model.gguf>")
    return EXIT_OK


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="labctl.py", description="Offline-first launcher for Beelzebub optional local labs.")
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--docker-bin", help="docker CLI path or name (env BEELZEBUB_DOCKER_BIN)")
    common.add_argument("--kind-bin", help="kind CLI path or name (env BEELZEBUB_KIND_BIN)")
    common.add_argument("--kubectl-bin", help="kubectl CLI path or name (env BEELZEBUB_KUBECTL_BIN)")
    common.add_argument("--state-dir", help="disposable run state dir (default local-labs/.local-lab-state/<id>)")
    common.add_argument("--model-path", help="local model file for the local-model profile (env BEELZEBUB_LOCAL_MODEL_PATH)")
    common.add_argument("--mode", choices=labkit.MODES, help="local-service (Docker) or offline-fixture (no Docker)")
    common.add_argument("--offline", action="store_true", help="strict offline: never pull or download (the launcher never does anyway)")
    common.add_argument("--json", action="store_true", help="machine-readable output")
    common.add_argument("--quiet", action="store_true", help="suppress progress output")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("list", parents=[common], help="list profiles in rollout order")
    for name, help_text in (
        ("preflight", "check prerequisites without starting anything"),
        ("check", "preflight + spec safety + collision detection"),
        ("provision", "print optional online provisioning commands (never executed)"),
    ):
        sp = sub.add_parser(name, parents=[common], help=help_text)
        sp.add_argument("--profile", required=True)
    for name in STEPS:
        sp = sub.add_parser(name, parents=[common], help=f"{name} the lab (scoped to beelzebub-lab-<id>)")
        sp.add_argument("--profile", required=True)
        if name in {"verify", "down"}:
            sp.add_argument("--report", help="write a privacy-safe beelzebub.local_lab_report.v1 JSON here")
        if name == "verify":
            sp.add_argument("--remediation", default="reference", help="reference | none | <path to your remediation file>")
            sp.add_argument("--teardown", action="store_true", help="run scoped `down` after verify and record teardown_clean")
    return parser


def options_from_args(args: argparse.Namespace, profile_id: str | None) -> Options:
    state_dir = Path(args.state_dir) if args.state_dir else DEFAULT_STATE_ROOT / (profile_id or "all")
    return Options(
        mode=args.mode,
        offline=bool(args.offline),
        docker_bin=resolve_bin(args.docker_bin, "BEELZEBUB_DOCKER_BIN", "docker"),
        kind_bin=resolve_bin(args.kind_bin, "BEELZEBUB_KIND_BIN", "kind"),
        kubectl_bin=resolve_bin(args.kubectl_bin, "BEELZEBUB_KUBECTL_BIN", "kubectl"),
        model_path=args.model_path,
        state_dir=state_dir,
        json=bool(args.json),
        quiet=bool(args.quiet),
        report=Path(args.report) if getattr(args, "report", None) else None,
        remediation=getattr(args, "remediation", "reference") or "reference",
        teardown=bool(getattr(args, "teardown", False)),
    )


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        return EXIT_USAGE if exc.code not in (0, None) else EXIT_OK
    try:
        manifest = labkit.load_manifest()
        profile = getattr(args, "profile", None)
        opts = options_from_args(args, profile)
        if args.command == "list":
            return cmd_list(manifest, opts)
        if args.command == "preflight":
            return cmd_preflight(manifest, profile, opts)
        if profile == "all":
            raise OrderError("`--profile all` is only supported by preflight")
        if args.command == "check":
            return cmd_check(manifest, profile, opts)
        if args.command == "provision":
            return cmd_provision(manifest, profile, opts)
        entry = labkit.profile_entry(manifest, profile)
        return run_step(args.command, entry, opts)
    except LabError as exc:
        print(f"labctl: {labkit.sanitize_text(exc, 300)}", file=sys.stderr)
        return exc.exit_code


if __name__ == "__main__":
    raise SystemExit(main())
