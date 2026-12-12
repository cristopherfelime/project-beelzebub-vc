"""Shared helpers for the Beelzebub optional local labs (stdlib only).

Every profile script (``profiles/<id>/seed.py``, ``fault.py``, ``verify.py``)
imports this module. It provides:

* atomic JSON writes and privacy-safe text sanitisation,
* a scoped :class:`ServiceRunner` that only ever addresses the lab's own
  compose project / kind cluster and refuses pulls, builds and global cleanup,
* spec safety validation shared by ``labctl.py check`` and the test-suite,
* the :class:`LabContext` handed to every profile step.

Nothing here performs network access. The only subprocesses started are the
configured Docker / kind / kubectl binaries, and only with allow-listed verbs.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType
from typing import Any, Iterable

LOCAL_LABS_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = LOCAL_LABS_DIR / "manifest.json"
MANIFEST_SCHEMA = "beelzebub.local_labs_manifest.v1"
REPORT_SCHEMA = "beelzebub.local_lab_report.v1"
JOURNAL_SCHEMA = "beelzebub.local_lab_journal.v1"
MODES = ("local-service", "offline-fixture")
PROFILE_ORDER = (
    "postgres",
    "dbt-core",
    "airflow",
    "redpanda",
    "spark",
    "kubernetes",
    "prometheus-grafana",
    "local-model",
)
MARKER_PREFIX = "beelzebub-lab"
SYNTHETIC_SECRET = "lab_only_synthetic"


# --------------------------------------------------------------------------
# Errors (exit codes mirror labctl.py)
# --------------------------------------------------------------------------


class LabError(Exception):
    exit_code = 1


class StepError(LabError):
    exit_code = 1


class MissingPrerequisite(LabError):
    exit_code = 2


class RefusedError(LabError):
    exit_code = 3


class OrderError(LabError):
    exit_code = 4


# --------------------------------------------------------------------------
# Time, JSON, digests
# --------------------------------------------------------------------------


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def canonical_json(data: Any) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def sha256_digest(data: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(data).encode("utf-8")).hexdigest()


def atomic_write_text(path: Path, text: str) -> None:
    """Write ``text`` to ``path`` atomically (temp file in same dir + rename)."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp_name, path)
    except BaseException:
        try:
            os.unlink(tmp_name)
        except FileNotFoundError:
            pass
        raise


def atomic_write_json(path: Path, data: Any) -> None:
    atomic_write_text(path, json.dumps(data, indent=2, sort_keys=True, ensure_ascii=True) + "\n")


def read_json(path: Path, default: Any = None) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default
    except json.JSONDecodeError:
        return default


# --------------------------------------------------------------------------
# Privacy-safe sanitisation
# --------------------------------------------------------------------------

_WIN_PATH_RE = re.compile(r"\b[A-Za-z]:\\[^\s'\"]*")
_POSIX_PATH_RE = re.compile(r"(?<![\w.:/<>-])/(?:[\w.@+-]+/)*[\w.@+-]+/?")
_SECRET_KV_RE = re.compile(r"(?i)\b(password|passwd|secret|token|api[_-]?key)\b\s*[=:]\s*\S+")
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


def sanitize_text(value: Any, limit: int = 200) -> str:
    """Strip absolute paths, secrets and control chars; collapse and truncate."""
    text = str(value)
    text = _CONTROL_RE.sub(" ", text)
    text = _WIN_PATH_RE.sub("<path>", text)
    text = _POSIX_PATH_RE.sub("<path>", text)
    text = _SECRET_KV_RE.sub(lambda m: f"{m.group(1)}=<redacted>", text)
    text = " ".join(text.split())
    if len(text) > limit:
        text = text[: limit - 3] + "..."
    return text


def contains_absolute_path(text: str) -> bool:
    return bool(_WIN_PATH_RE.search(text) or _POSIX_PATH_RE.search(text))


def sanitize_metrics(metrics: Any) -> dict[str, Any]:
    """Keep only scalar values (two levels: before/after) and sanitise strings."""
    clean: dict[str, Any] = {}
    if not isinstance(metrics, dict):
        return clean
    for section, values in metrics.items():
        if not isinstance(values, dict):
            continue
        out: dict[str, Any] = {}
        for key, val in values.items():
            key_s = sanitize_text(key, 64)
            if isinstance(val, bool) or val is None:
                out[key_s] = val
            elif isinstance(val, int):
                out[key_s] = val
            elif isinstance(val, float):
                out[key_s] = round(val, 4)
            else:
                out[key_s] = sanitize_text(val, 120)
        clean[sanitize_text(section, 32)] = out
    return clean


def check(check_id: str, passed: bool, detail: Any = "") -> dict[str, Any]:
    return {"id": check_id, "passed": bool(passed), "detail": sanitize_text(detail)}


# --------------------------------------------------------------------------
# Manifest + module loading
# --------------------------------------------------------------------------


def load_manifest(path: Path = MANIFEST_PATH) -> dict[str, Any]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if data.get("schema_version") != MANIFEST_SCHEMA:
        raise LabError(f"unexpected manifest schema {data.get('schema_version')!r}")
    return data


def profile_entry(manifest: dict[str, Any], profile_id: str) -> dict[str, Any]:
    for entry in manifest["profiles"]:
        if entry["id"] == profile_id:
            return entry
    raise OrderError(f"unknown profile {profile_id!r}; run `labctl.py list`")


def profile_dir(entry: dict[str, Any]) -> Path:
    return LOCAL_LABS_DIR / "profiles" / entry["id"]


def load_module_from(path: Path, module_name: str) -> ModuleType:
    if module_name in sys.modules:
        return sys.modules[module_name]
    spec = importlib.util.spec_from_file_location(module_name, str(path))
    if spec is None or spec.loader is None:
        raise LabError(f"cannot load {path.name}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    try:
        spec.loader.exec_module(module)
    except BaseException:
        sys.modules.pop(module_name, None)
        raise
    return module


def module_name_for(profile_id: str, stem: str) -> str:
    return f"beelzebub_lab_{profile_id.replace('-', '_')}_{stem}"


def load_sibling(file: str, stem: str) -> ModuleType:
    """Load ``<stem>.py`` next to ``file`` under a profile-unique module name."""
    here = Path(file).resolve().parent
    return load_module_from(here / f"{stem}.py", module_name_for(here.name, stem))


def load_step_module(profile_id: str, step: str) -> ModuleType:
    path = LOCAL_LABS_DIR / "profiles" / profile_id / f"{step}.py"
    return load_module_from(path, module_name_for(profile_id, step))


def parse_kv(text: str) -> dict[str, str]:
    """Parse ``key=value`` lines (lower-case keys) from service output."""
    out: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        match = re.match(r"^([a-z][a-z0-9_]*)=(.*)$", line)
        if match:
            out[match.group(1)] = match.group(2).strip()
    return out


def as_int(kv: dict[str, str], key: str, default: int = -1) -> int:
    try:
        return int(float(kv.get(key, default)))
    except (TypeError, ValueError):
        return default


def as_float(kv: dict[str, str], key: str, default: float = -1.0) -> float:
    try:
        return float(kv.get(key, default))
    except (TypeError, ValueError):
        return default


def delegate_to_launcher(step: str, file: str, argv: list[str] | None = None) -> int:
    """Let ``python profiles/<id>/<step>.py [opts]`` run through labctl."""
    if str(LOCAL_LABS_DIR) not in sys.path:
        sys.path.insert(0, str(LOCAL_LABS_DIR))
    import labctl  # noqa: WPS433 (deliberate late import)

    profile_id = Path(file).resolve().parent.name
    extra = sys.argv[1:] if argv is None else argv
    return labctl.main([step, "--profile", profile_id, *extra])


# --------------------------------------------------------------------------
# Scoped service runner
# --------------------------------------------------------------------------


@dataclass
class CommandResult:
    returncode: int
    stdout: str
    stderr: str

    @property
    def ok(self) -> bool:
        return self.returncode == 0

    def tail(self, limit: int = 160) -> str:
        text = (self.stderr or self.stdout or "").strip().splitlines()
        return sanitize_text(text[-1] if text else f"exit code {self.returncode}", limit)


_DOCKER_READ_ONLY = {"version", "images", "ps", "info"}
_COMPOSE_VERBS = {"up", "down", "exec", "ps", "ls", "version", "config", "logs"}
_KIND_VERBS = {"create", "delete", "get", "load", "version"}
_FORBIDDEN_TOKENS = {"pull", "push", "build", "prune", "login", "rmi", "buildx", "save", "load-image"}


class ServiceRunner:
    """Run Docker / kind / kubectl commands scoped to one lab project."""

    def __init__(
        self,
        docker_bin: str | None,
        project: str,
        profile_path: Path,
        spec_path: Path | None,
        *,
        kind_bin: str | None = None,
        kubectl_bin: str | None = None,
        kube_context: str | None = None,
        extra_env: dict[str, str] | None = None,
        timeout: int = 900,
    ) -> None:
        if not project.startswith("beelzebub-lab-"):
            raise RefusedError("project names must start with beelzebub-lab-")
        self.docker_bin = docker_bin
        self.project = project
        self.profile_path = Path(profile_path)
        self.spec_path = Path(spec_path) if spec_path else None
        self.kind_bin = kind_bin
        self.kubectl_bin = kubectl_bin
        self.kube_context = kube_context
        self.extra_env = dict(extra_env or {})
        self.timeout = timeout
        self.calls: list[list[str]] = []

    # -- low level ---------------------------------------------------------
    def _run(self, argv: list[str], stdin: str | None = None, timeout: int | None = None) -> CommandResult:
        if not argv or not argv[0]:
            raise MissingPrerequisite("required binary is not configured")
        self.calls.append(list(argv))
        env = None
        if self.extra_env:
            env = os.environ.copy()
            env.update(self.extra_env)
        try:
            proc = subprocess.run(
                argv,
                input=stdin,
                capture_output=True,
                text=True,
                env=env,
                timeout=timeout or self.timeout,
                check=False,
            )
        except FileNotFoundError as exc:
            raise MissingPrerequisite(f"binary not found: {Path(argv[0]).name}") from exc
        except PermissionError as exc:
            raise MissingPrerequisite(f"binary not executable: {Path(argv[0]).name}") from exc
        except subprocess.TimeoutExpired as exc:
            raise StepError(f"command timed out after {exc.timeout}s: {Path(argv[0]).name} {argv[1] if len(argv) > 1 else ''}") from exc
        return CommandResult(proc.returncode, proc.stdout or "", proc.stderr or "")

    @staticmethod
    def _guard(args: Iterable[str]) -> None:
        for token in args:
            if token in _FORBIDDEN_TOKENS:
                raise RefusedError(f"refusing forbidden verb `{token}` (no pulls, builds or global cleanup)")

    # -- docker (read-only verbs only) --------------------------------------
    def docker(self, *args: str, timeout: int | None = 60) -> CommandResult:
        if not args:
            raise RefusedError("empty docker command")
        verb = args[0]
        if verb == "volume":
            if len(args) < 2 or args[1] != "ls":
                raise RefusedError("only `docker volume ls` is permitted")
        elif verb == "compose":
            if len(args) < 2 or args[1] not in {"version", "ls"}:
                raise RefusedError("unscoped compose commands are limited to version and ls")
        elif verb not in _DOCKER_READ_ONLY:
            raise RefusedError(f"docker verb `{verb}` is not permitted outside the lab project")
        self._guard(args)
        return self._run([str(self.docker_bin), *args], timeout=timeout)

    # -- compose (always -p <project>) ---------------------------------------
    def compose(
        self,
        *args: str,
        stdin: str | None = None,
        timeout: int | None = None,
        container_argv: list[str] | None = None,
    ) -> CommandResult:
        """Run ``docker compose -p <project> ...``.

        ``args`` are compose-level arguments and are checked against the
        allow-list; ``container_argv`` is the command executed *inside* a lab
        container (for ``exec``) and is passed through untouched.
        """
        if self.spec_path is None:
            raise RefusedError("this profile has no compose spec")
        verb = next((a for a in args if not a.startswith("-")), "")
        if verb not in _COMPOSE_VERBS:
            raise RefusedError(f"compose verb `{verb}` is not permitted")
        self._guard(args)
        if verb == "up":
            joined = " ".join(args)
            if "--pull never" not in joined or "--no-build" not in args:
                raise RefusedError("`up` must run with --pull never --no-build")
        argv = [
            str(self.docker_bin),
            "compose",
            "-p",
            self.project,
            "-f",
            str(self.spec_path),
            "--project-directory",
            str(self.profile_path),
            *args,
            *(container_argv or []),
        ]
        return self._run(argv, stdin=stdin, timeout=timeout)

    def exec(
        self,
        service: str,
        argv: list[str],
        *,
        stdin: str | None = None,
        detach: bool = False,
        env: dict[str, str] | None = None,
        timeout: int | None = None,
    ) -> CommandResult:
        args = ["exec", "-T"]
        if detach:
            args.append("-d")
        for key, val in (env or {}).items():
            args += ["-e", f"{key}={val}"]
        args.append(service)
        return self.compose(*args, stdin=stdin, timeout=timeout, container_argv=list(argv))

    # -- kind / kubectl --------------------------------------------------------
    def kind(self, *args: str, timeout: int | None = None) -> CommandResult:
        if not args or args[0] not in _KIND_VERBS:
            raise RefusedError("kind verb not permitted")
        if args[0] in {"create", "delete"} and self.project not in args:
            raise RefusedError("kind create/delete must name the lab cluster")
        self._guard(args)
        return self._run([str(self.kind_bin), *args], timeout=timeout)

    def kubectl(self, *args: str, stdin: str | None = None, timeout: int | None = None) -> CommandResult:
        if not self.kube_context:
            raise RefusedError("kubectl requires the lab context")
        return self._run([str(self.kubectl_bin), "--context", self.kube_context, *args], stdin=stdin, timeout=timeout)


def require_ok(result: CommandResult, what: str) -> CommandResult:
    if not result.ok:
        raise StepError(f"{what} failed: {result.tail()}")
    return result


# --------------------------------------------------------------------------
# Lab context
# --------------------------------------------------------------------------


@dataclass
class LabContext:
    profile: dict[str, Any]
    state_dir: Path
    mode: str
    runner: ServiceRunner | None = None
    options: dict[str, Any] = field(default_factory=dict)

    @property
    def id(self) -> str:
        return self.profile["id"]

    @property
    def profile_path(self) -> Path:
        return profile_dir(self.profile)

    @property
    def fixture_dir(self) -> Path:
        return self.state_dir / "fixture"

    def save_state(self, name: str, data: Any) -> None:
        atomic_write_json(self.state_dir / f"{name}.json", data)

    def load_state(self, name: str, default: Any = None) -> Any:
        return read_json(self.state_dir / f"{name}.json", default)

    def marker(self, step: str, comment: str = "--") -> str:
        return f"{comment} {MARKER_PREFIX}:{self.id}:{step}"

    def need_runner(self) -> ServiceRunner:
        if self.runner is None:
            raise MissingPrerequisite("local-service mode needs a Docker runner")
        return self.runner

    def remediation(self, reference: Path | None) -> tuple[str, str | None]:
        """Return (source, text) for the remediation to apply in verify."""
        choice = self.options.get("remediation") or "reference"
        if choice == "none":
            return "none", None
        if choice == "reference":
            if reference is None:
                return "none", None
            return "reference", reference.read_text(encoding="utf-8")
        path = Path(choice)
        if not path.is_file():
            raise OrderError("remediation file not found")
        return "learner", path.read_text(encoding="utf-8")

    def log(self, message: str) -> None:
        if not self.options.get("quiet"):
            print(f"[{self.id}] {message}")


# --------------------------------------------------------------------------
# Spec safety validation
# --------------------------------------------------------------------------

SECRET_PATTERNS = (
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"ghp_[A-Za-z0-9]{20,}"),
    re.compile(r"\bsk-[A-Za-z0-9]{20,}"),
    re.compile(r"xox[abpr]-[A-Za-z0-9-]{10,}"),
    re.compile(r"AIza[0-9A-Za-z_\-]{35}"),
)

_LOOPBACK_PORT_RE = re.compile(r'^"?127\.0\.0\.1:\d{2,5}:\d{2,5}(?:/(?:tcp|udp))?"?$')
_IMAGE_RE = re.compile(r"^\s*-?\s*image:\s*[\"']?([^\s\"']+)[\"']?\s*$")


def image_is_pinned(image: str) -> bool:
    if "@sha256:" in image:
        return True
    last = image.rsplit("/", 1)[-1]
    if ":" not in last:
        return False
    tag = last.split(":", 1)[1]
    return bool(tag) and tag != "latest" and "${" not in tag


def images_in_text(text: str) -> list[str]:
    images: list[str] = []
    for line in text.splitlines():
        match = _IMAGE_RE.match(line)
        if match:
            images.append(match.group(1))
    return images


def _blocks(lines: list[str], key: str, indent: int) -> list[list[str]]:
    """Return the list items under every ``<indent>key:`` occurrence."""
    found: list[list[str]] = []
    prefix = " " * indent + key + ":"
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.rstrip() == prefix or line.startswith(prefix + " "):
            inline = line[len(prefix):].strip()
            items: list[str] = []
            if inline.startswith("["):
                items = [p.strip().strip("\"'") for p in inline.strip("[]").split(",") if p.strip()]
                found.append(items)
                i += 1
                continue
            j = i + 1
            while j < len(lines):
                nxt = lines[j]
                if not nxt.strip() or nxt.strip().startswith("#"):
                    j += 1
                    continue
                cur_indent = len(nxt) - len(nxt.lstrip())
                if cur_indent <= indent:
                    break
                stripped = nxt.strip()
                if stripped.startswith("- "):
                    items.append(stripped[2:].strip())
                elif cur_indent == indent + 2:
                    items.append(stripped)
                j += 1
            found.append(items)
            i = j
            continue
        i += 1
    return found


def compose_services(text: str) -> dict[str, list[str]]:
    lines = text.splitlines()
    services: dict[str, list[str]] = {}
    in_services = False
    current: str | None = None
    for line in lines:
        if line.startswith("services:"):
            in_services = True
            continue
        if in_services and line and not line.startswith(" ") and not line.startswith("#"):
            in_services = False
            current = None
        if not in_services:
            continue
        match = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if match:
            current = match.group(1)
            services[current] = []
            continue
        if current is not None:
            services[current].append(line)
    return services


def top_level_keys(text: str, key: str) -> list[str]:
    lines = text.splitlines()
    names: list[str] = []
    active = False
    for line in lines:
        if line.startswith(f"{key}:"):
            active = True
            continue
        if active:
            if line and not line.startswith(" ") and not line.startswith("#"):
                break
            match = re.match(r"^  ([A-Za-z0-9_-]+):", line)
            if match:
                names.append(match.group(1))
    return names


def validate_compose_text(text: str, project: str, rel: str) -> list[str]:
    problems: list[str] = []
    services = compose_services(text)
    if not services:
        problems.append(f"{rel}: no services block")
    name_match = re.search(r"^name:\s*(\S+)\s*$", text, re.MULTILINE)
    if not name_match or name_match.group(1).strip("\"'") != project:
        problems.append(f"{rel}: top-level name must be {project}")
    networks = top_level_keys(text, "networks")
    if "lab" not in networks:
        problems.append(f"{rel}: top-level isolated network `lab` missing")
    declared_volumes = set(top_level_keys(text, "volumes"))
    if re.search(r"^\s*external:\s*true", text, re.MULTILINE):
        problems.append(f"{rel}: external networks/volumes are not allowed")
    if re.search(r"^\s*device:\s*", text, re.MULTILINE):
        problems.append(f"{rel}: volume driver_opts device binds are not allowed")
    for svc, body_lines in services.items():
        body = "\n".join(body_lines)
        where = f"{rel}:{svc}"
        for forbidden, label in (
            (r"^\s*privileged:\s*true", "privileged mode"),
            (r"^\s*build:", "implicit build"),
            (r"^\s*container_name:", "container_name (breaks project scoping)"),
            (r"^\s*network_mode:", "network_mode override"),
            (r"^\s*(pid|ipc|userns_mode):\s*[\"']?host", "host namespace"),
            (r"^\s*cap_add:", "cap_add"),
            (r"^\s*devices:", "device passthrough"),
            (r"^\s*restart:\s*[\"']?(always|unless-stopped)", "auto-restart policy"),
            (r"docker\.sock", "docker socket mount"),
            (r"^\s*pull_policy:\s*[\"']?(always|missing|build)", "pull_policy other than never"),
        ):
            if re.search(forbidden, body, re.MULTILINE):
                problems.append(f"{where}: {label} is not allowed")
        imgs = images_in_text(body)
        if len(imgs) != 1:
            problems.append(f"{where}: exactly one pinned image required")
        for image in imgs:
            if not image_is_pinned(image):
                problems.append(f"{where}: image `{image}` is not pinned to an exact tag")
        for items in _blocks(body_lines, "ports", 4):
            for item in items:
                if not _LOOPBACK_PORT_RE.match(item):
                    problems.append(f"{where}: port `{item}` must be 127.0.0.1:<host>:<container>")
        nets = _blocks(body_lines, "networks", 4)
        if not nets or "lab" not in [n.rstrip(":") for n in nets[0]]:
            problems.append(f"{where}: must join the isolated `lab` network")
        for items in _blocks(body_lines, "volumes", 4):
            for item in items:
                spec = item.strip("\"'")
                src = spec.split(":", 1)[0]
                if spec.startswith("${BEELZEBUB_LOCAL_MODEL_PATH"):
                    if not spec.endswith(":ro"):
                        problems.append(f"{where}: local model mount must be read-only")
                    continue
                if src.startswith("./"):
                    if ".." in src or not spec.endswith(":ro"):
                        problems.append(f"{where}: bind `{src}` must stay inside the profile and be :ro")
                    continue
                if src.startswith(("/", "~", "..", "$")) or "\\" in src:
                    problems.append(f"{where}: host path mount `{src}` is not allowed")
                    continue
                if src not in declared_volumes:
                    problems.append(f"{where}: volume `{src}` must be a declared project-scoped volume")
        for line in body_lines:
            if re.search(r"(?i)(password|secret|token|api_key)\w*\s*[:=]", line):
                if SYNTHETIC_SECRET not in line:
                    problems.append(f"{where}: credential-like setting must use the synthetic default")
    return problems


def validate_kind_config(text: str, rel: str) -> list[str]:
    problems: list[str] = []
    if not re.search(r'apiServerAddress:\s*"?127\.0\.0\.1"?', text):
        problems.append(f"{rel}: apiServerAddress must be 127.0.0.1")
    for match in re.finditer(r"listenAddress:\s*\"?([^\s\"]+)\"?", text):
        if match.group(1) != "127.0.0.1":
            problems.append(f"{rel}: listenAddress {match.group(1)} must be 127.0.0.1")
    if "hostPort" in text and "listenAddress" not in text:
        problems.append(f"{rel}: hostPort mappings need listenAddress 127.0.0.1")
    if re.search(r"^\s*hostPath:", text, re.MULTILINE) or "extraMounts" in text:
        problems.append(f"{rel}: host mounts are not allowed")
    return problems


def validate_k8s_manifest(text: str, rel: str) -> list[str]:
    problems: list[str] = []
    for forbidden, label in (
        (r"^\s*privileged:\s*true", "privileged container"),
        (r"^\s*hostNetwork:\s*true", "hostNetwork"),
        (r"^\s*hostPID:\s*true", "hostPID"),
        (r"^\s*hostPath:", "hostPath volume"),
        (r"^\s*allowPrivilegeEscalation:\s*true", "privilege escalation"),
    ):
        if re.search(forbidden, text, re.MULTILINE):
            problems.append(f"{rel}: {label} is not allowed")
    for image in images_in_text(text):
        if not image_is_pinned(image):
            problems.append(f"{rel}: image `{image}` is not pinned")
    return problems


def scan_secrets(text: str, rel: str) -> list[str]:
    return [f"{rel}: secret-like token matched {p.pattern[:12]}..." for p in SECRET_PATTERNS if p.search(text)]


def validate_profile_specs(entry: dict[str, Any]) -> list[str]:
    """Validate every spec file of a profile. Returns human-readable problems."""
    base = profile_dir(entry)
    problems: list[str] = []
    if not base.is_dir():
        return [f"profiles/{entry['id']}: directory missing"]
    spec = LOCAL_LABS_DIR / entry["spec_path"]
    if not spec.is_file():
        problems.append(f"{entry['spec_path']}: missing")
    declared_images: set[str] = set()
    for path in sorted(base.rglob("*")):
        if not path.is_file() or "__pycache__" in path.parts:
            continue
        rel = path.relative_to(LOCAL_LABS_DIR).as_posix()
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            problems.append(f"{rel}: not UTF-8 text")
            continue
        problems += scan_secrets(text, rel)
        if path.suffix not in {".yml", ".yaml"}:
            continue
        if re.search(r"0\.0\.0\.0:\d+:\d+", text):
            problems.append(f"{rel}: 0.0.0.0 host binding is not allowed")
        if path.name == "docker-compose.yml":
            problems += validate_compose_text(text, entry["compose_project"], rel)
            declared_images.update(images_in_text(text))
        elif path.name == "kind-config.yaml":
            problems += validate_kind_config(text, rel)
        elif path.name in {"manifest.yaml", "release-v2-unhealthy.yaml"}:
            problems += validate_k8s_manifest(text, rel)
            declared_images.update(images_in_text(text))
        elif path.name == "prometheus.yml":
            if "remote_write" in text or "remote_read" in text:
                problems.append(f"{rel}: remote_write/remote_read are not allowed (offline)")
    if entry.get("driver") == "kind":
        kind_cfg = base / "kind-config.yaml"
        node = re.search(r"image:\s*(kindest/node:\S+)", kind_cfg.read_text(encoding="utf-8")) if kind_cfg.is_file() else None
        if node:
            declared_images.add(node.group(1))
    pinned = set(entry.get("pinned_images", []))
    for image in pinned:
        if not image_is_pinned(image):
            problems.append(f"manifest:{entry['id']}: pinned image `{image}` is not an exact tag")
    if declared_images and declared_images != pinned:
        problems.append(
            f"manifest:{entry['id']}: pinned_images {sorted(pinned)} != spec images {sorted(declared_images)}"
        )
    for port in entry.get("loopback_ports", []):
        if not re.match(r"^127\.0\.0\.1:\d{2,5}$", port):
            problems.append(f"manifest:{entry['id']}: port {port} must be 127.0.0.1:<port>")
    return problems


def host_ports(entry: dict[str, Any]) -> list[int]:
    return [int(p.rsplit(":", 1)[1]) for p in entry.get("loopback_ports", [])]
