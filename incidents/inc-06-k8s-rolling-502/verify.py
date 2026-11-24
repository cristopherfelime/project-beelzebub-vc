#!/usr/bin/env python3
"""Verification harness for INC-06: Rolling deploy zero-502 probes/preStop & env precedence."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

INCIDENT_DIR = Path(__file__).resolve().parent


def _strip_yaml_comment(line: str) -> str:
    in_single = False
    in_double = False
    for idx, ch in enumerate(line):
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            return line[:idx].rstrip()
    return line.rstrip()


def _split_key_value(text: str) -> tuple[str, str] | None:
    in_single = False
    in_double = False
    for idx, ch in enumerate(text):
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == ":" and not in_single and not in_double:
            next_ch = text[idx + 1 : idx + 2]
            if next_ch == "" or next_ch.isspace():
                key = text[:idx].strip().strip('"').strip("'")
                val = text[idx + 1 :].strip()
                return key, val
    return None


def _parse_scalar(raw: str) -> Any:
    val = raw.strip()
    if val in ("null", "Null", "NULL", "~", ""):
        return None
    if val in ("true", "True", "TRUE"):
        return True
    if val in ("false", "False", "FALSE"):
        return False
    if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
        return val[1:-1]
    if val.startswith("[") and val.endswith("]"):
        try:
            return json.loads(val)
        except json.JSONDecodeError:
            inner = val[1:-1].strip()
            return [_parse_scalar(item) for item in inner.split(",")] if inner else []
    if val.startswith("{") and val.endswith("}"):
        try:
            return json.loads(val)
        except json.JSONDecodeError:
            out: dict[str, Any] = {}
            inner = val[1:-1].strip()
            if inner:
                for pair in inner.split(","):
                    kv = _split_key_value(pair.strip())
                    if kv is not None:
                        out[kv[0]] = _parse_scalar(kv[1])
            return out
    if re.fullmatch(r"-?[0-9]+", val):
        return int(val)
    if re.fullmatch(r"-?[0-9]+\.[0-9]+", val):
        return float(val)
    return val


def parse_yaml_lite(text: str) -> dict[str, Any]:
    """Pure-stdlib YAML subset parser supporting mappings, lists, and inline values."""
    tokens: list[tuple[int, str]] = []
    for raw_line in text.replace("\r\n", "\n").split("\n"):
        cleaned = _strip_yaml_comment(raw_line)
        if not cleaned.strip():
            continue
        indent = len(cleaned) - len(cleaned.lstrip(" "))
        tokens.append((indent, cleaned.strip()))

    def parse_block(idx: int, min_indent: int) -> tuple[Any, int]:
        if idx >= len(tokens):
            return {}, idx
        if tokens[idx][1].startswith("- ") or tokens[idx][1] == "-":
            return parse_list(idx, tokens[idx][0])
        return parse_map(idx, tokens[idx][0])

    def parse_map(idx: int, map_indent: int) -> tuple[dict[str, Any], int]:
        mapping: dict[str, Any] = {}
        while idx < len(tokens):
            indent, line = tokens[idx]
            if indent < map_indent:
                break
            if indent > map_indent or line.startswith("- ") or line == "-":
                break
            kv = _split_key_value(line)
            if kv is None:
                raise ValueError(f"Invalid YAML mapping line: {line}")
            key, val = kv
            idx += 1
            if val == "":
                if idx < len(tokens):
                    next_indent, next_line = tokens[idx]
                    is_list = next_line.startswith("- ") or next_line == "-"
                    if next_indent > map_indent or (next_indent == map_indent and is_list):
                        child, idx = parse_block(idx, next_indent)
                        mapping[key] = child
                    else:
                        mapping[key] = {}
                else:
                    mapping[key] = {}
            else:
                mapping[key] = _parse_scalar(val)
        return mapping, idx

    def parse_list(idx: int, list_indent: int) -> tuple[list[Any], int]:
        items: list[Any] = []
        while idx < len(tokens):
            indent, line = tokens[idx]
            if indent < list_indent:
                break
            if indent != list_indent or not (line.startswith("- ") or line == "-"):
                break
            rest = line[1:].strip()
            idx += 1
            if rest == "":
                if idx < len(tokens) and tokens[idx][0] > list_indent:
                    child, idx = parse_block(idx, tokens[idx][0])
                    items.append(child)
                else:
                    items.append(None)
                continue
            kv = _split_key_value(rest)
            if kv is not None:
                item_indent = indent + 2
                item: dict[str, Any] = {}
                first_key, first_val = kv
                if first_val == "":
                    if idx < len(tokens) and tokens[idx][0] > item_indent:
                        child, idx = parse_block(idx, tokens[idx][0])
                        item[first_key] = child
                    else:
                        item[first_key] = {}
                else:
                    item[first_key] = _parse_scalar(first_val)
                while idx < len(tokens) and tokens[idx][0] >= item_indent:
                    if tokens[idx][0] > item_indent:
                        break
                    if tokens[idx][1].startswith("- "):
                        break
                    sub_map, idx = parse_map(idx, item_indent)
                    item.update(sub_map)
                items.append(item)
            else:
                items.append(_parse_scalar(rest))
        return items, idx

    parsed, _ = parse_block(0, 0)
    if not isinstance(parsed, dict):
        raise ValueError("Top-level deployment YAML must be a mapping")
    return parsed


def _load_config_module(target_name: str):
    module_path = INCIDENT_DIR / target_name / "app_config.py"
    spec = importlib.util.spec_from_file_location(f"inc06_config_{target_name}", module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {module_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _has_valid_prestop_sleep(pre_stop: dict[str, Any]) -> bool:
    if not isinstance(pre_stop, dict):
        return False
    sleep_obj = pre_stop.get("sleep")
    if isinstance(sleep_obj, dict) and isinstance(sleep_obj.get("seconds"), (int, float)):
        return float(sleep_obj["seconds"]) >= 5
    exec_obj = pre_stop.get("exec")
    if isinstance(exec_obj, dict):
        cmd = exec_obj.get("command")
        joined = " ".join(str(part) for part in cmd) if isinstance(cmd, list) else str(cmd or "")
        match = re.search(r"\bsleep\s+([0-9]+)", joined)
        if match and int(match.group(1)) >= 5:
            return True
    return False


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []

    # 1. Environment precedence test: process env must beat .env
    try:
        mod = _load_config_module(target_name)
        with tempfile.TemporaryDirectory() as tmpdir:
            dotenv_file = Path(tmpdir) / ".env"
            dotenv_file.write_text(
                "KAFKA_BOOTSTRAP=localhost:19092\n"
                "APP_PORT=8080\n"
                "LOG_LEVEL=debug\n"
                "DEFAULT_TIMEOUT_MS=5000\n",
                encoding="utf-8",
            )
            cfg = mod.load_service_config(
                dotenv_file,
                environ={"KAFKA_BOOTSTRAP": "redpanda:9092", "LOG_LEVEL": "info"},
            )
        if cfg.get("KAFKA_BOOTSTRAP") != "redpanda:9092":
            failures.append(
                f"Process env overridden by .env: expected KAFKA_BOOTSTRAP='redpanda:9092', got {cfg.get('KAFKA_BOOTSTRAP')!r}"
            )
        elif cfg.get("LOG_LEVEL") != "info" or cfg.get("DEFAULT_TIMEOUT_MS") != "5000":
            failures.append(
                f"Expected LOG_LEVEL='info' and fallback DEFAULT_TIMEOUT_MS='5000', got {cfg}"
            )
        else:
            print("[PASS] Config precedence verified: process env beats .env while defaults remain loaded")
    except Exception as exc:
        failures.append(f"Config precedence check crashed: {exc}")

    # 2. K8s Deployment zero-502 rollout hardening checks
    try:
        doc = parse_yaml_lite((target_dir / "deployment.yaml").read_text(encoding="utf-8"))
        spec = doc.get("spec") if isinstance(doc.get("spec"), dict) else {}
        selector = spec.get("selector") if isinstance(spec.get("selector"), dict) else {}
        match_labels = selector.get("matchLabels") if isinstance(selector.get("matchLabels"), dict) else {}
        template = spec.get("template") if isinstance(spec.get("template"), dict) else {}
        tmpl_meta = template.get("metadata") if isinstance(template.get("metadata"), dict) else {}
        tmpl_labels = tmpl_meta.get("labels") if isinstance(tmpl_meta.get("labels"), dict) else {}

        if not match_labels or any(tmpl_labels.get(k) != v for k, v in match_labels.items()):
            failures.append(
                f"spec.selector.matchLabels ({match_labels}) missing or mismatched with template labels ({tmpl_labels})"
            )
        else:
            print(f"[PASS] Deployment selector matches template labels: {match_labels}")

        strategy = spec.get("strategy") if isinstance(spec.get("strategy"), dict) else {}
        rolling = strategy.get("rollingUpdate") if isinstance(strategy.get("rollingUpdate"), dict) else {}
        if rolling.get("maxUnavailable") != 0:
            failures.append(
                f"Expected spec.strategy.rollingUpdate.maxUnavailable=0, got {rolling.get('maxUnavailable')!r}"
            )
        else:
            print("[PASS] RollingUpdate maxUnavailable=0 verified")

        pod_spec = template.get("spec") if isinstance(template.get("spec"), dict) else {}
        grace = pod_spec.get("terminationGracePeriodSeconds")
        if not isinstance(grace, (int, float)) or grace < 15:
            failures.append(f"Expected terminationGracePeriodSeconds >= 15, got {grace!r}")
        else:
            print(f"[PASS] terminationGracePeriodSeconds={grace} configured")

        containers = pod_spec.get("containers") if isinstance(pod_spec.get("containers"), list) else []
        if not containers or not isinstance(containers[0], dict):
            failures.append("deployment.yaml missing containers[0]")
        else:
            c0 = containers[0]
            for probe_key in ("startupProbe", "readinessProbe", "livenessProbe"):
                if not isinstance(c0.get(probe_key), dict) or not c0.get(probe_key):
                    failures.append(f"container missing {probe_key}")

            lifecycle = c0.get("lifecycle") if isinstance(c0.get("lifecycle"), dict) else {}
            pre_stop = lifecycle.get("preStop") if isinstance(lifecycle.get("preStop"), dict) else {}
            if not _has_valid_prestop_sleep(pre_stop):
                failures.append(
                    f"container missing lifecycle.preStop sleep drain hook (>=5s), got {pre_stop!r}"
                )
            else:
                print("[PASS] Probes (startup/readiness/liveness) and preStop sleep drain verified")

            pod_sc = pod_spec.get("securityContext") if isinstance(pod_spec.get("securityContext"), dict) else {}
            cnt_sc = c0.get("securityContext") if isinstance(c0.get("securityContext"), dict) else {}
            if pod_sc.get("runAsNonRoot") is not True and cnt_sc.get("runAsNonRoot") is not True:
                failures.append("securityContext.runAsNonRoot: true missing on pod or container")
            else:
                print("[PASS] securityContext.runAsNonRoot: true verified")

            env_list = c0.get("env") if isinstance(c0.get("env"), list) else []
            env_map = {
                str(item.get("name")): item.get("value")
                for item in env_list
                if isinstance(item, dict) and "name" in item
            }
            if env_map.get("KAFKA_BOOTSTRAP") != "redpanda:9092":
                failures.append(
                    f"Container env KAFKA_BOOTSTRAP must be 'redpanda:9092', got {env_map.get('KAFKA_BOOTSTRAP')!r}"
                )
            else:
                print("[PASS] Container env KAFKA_BOOTSTRAP='redpanda:9092' verified")
    except Exception as exc:
        failures.append(f"Deployment YAML parsing/validation failed: {exc}")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-06 remediation")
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
