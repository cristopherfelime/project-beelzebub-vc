#!/usr/bin/env python3
"""Verification harness for INC-01: OOMKilled (Exit 137) & K8s pod memory/probes."""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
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


def parse_k8s_memory_mib(raw: Any) -> float:
    """Convert Kubernetes memory quantity strings (Ki, Mi, Gi, M, G, bytes) into MiB."""
    if isinstance(raw, (int, float)):
        return float(raw) / (1024.0 * 1024.0)
    if not isinstance(raw, str):
        raise ValueError(f"Invalid memory quantity: {raw!r}")
    match = re.fullmatch(r"\s*([0-9]+(?:\.[0-9]+)?)\s*(Ki|Mi|Gi|Ti|K|M|G|T)?\s*", raw)
    if not match:
        raise ValueError(f"Unrecognized K8s memory unit: {raw!r}")
    num = float(match.group(1))
    unit = match.group(2) or ""
    factors = {
        "": 1.0 / (1024.0 * 1024.0),
        "Ki": 1.0 / 1024.0,
        "Mi": 1.0,
        "Gi": 1024.0,
        "Ti": 1024.0 * 1024.0,
        "K": 1000.0 / (1024.0 * 1024.0),
        "M": 1_000_000.0 / (1024.0 * 1024.0),
        "G": 1_000_000_000.0 / (1024.0 * 1024.0),
        "T": 1_000_000_000_000.0 / (1024.0 * 1024.0),
    }
    return num * factors[unit]


def _load_worker_module(target_dir: Path):
    worker_path = target_dir / "worker.py"
    spec = importlib.util.spec_from_file_location(f"inc01_worker_{target_dir.name}", worker_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {worker_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []

    # 1. Bounded worker memory / LRU cache verification
    try:
        mod = _load_worker_module(target_dir)
        worker = mod.EventWorker(max_cache_size=500)
        for i in range(5000):
            res = worker.process_event(f"evt-{i}", {"seq": i, "payload": "x" * 64})
            if res.get("status") != "processed":
                failures.append(f"Expected initial event evt-{i} to be processed, got {res}")
                break

        size_after_5k = worker.cache_size()
        if not (0 < size_after_5k <= 500):
            failures.append(f"Unbounded state leak: expected cache_size in (0, 500], got {size_after_5k}")
        else:
            print(f"[PASS] Worker deduplication state bounded after 5,000 events: {size_after_5k} <= 500")

        dup_res = worker.process_event("evt-4999", {"seq": 4999})
        if dup_res.get("status") != "duplicate":
            failures.append(f"Recent event evt-4999 should deduplicate as 'duplicate', got {dup_res}")
        else:
            print("[PASS] Recent event evt-4999 deduplicated accurately")

        evicted_res = worker.process_event("evt-0", {"seq": 0})
        if evicted_res.get("status") != "processed" or worker.cache_size() > 500:
            failures.append(
                f"Expected oldest event evt-0 to be evicted (reprocessed) with cache <= 500; "
                f"got status={evicted_res.get('status')} size={worker.cache_size()}"
            )
        else:
            print("[PASS] Oldest event evt-0 was evicted cleanly while staying <= 500")
    except Exception as exc:
        failures.append(f"Worker test crashed: {exc}")

    # 2. K8s deployment YAML verification
    try:
        manifest_path = target_dir / "deployment.yaml"
        doc = parse_yaml_lite(manifest_path.read_text(encoding="utf-8"))
        spec = doc.get("spec") if isinstance(doc.get("spec"), dict) else {}
        selector = spec.get("selector") if isinstance(spec.get("selector"), dict) else {}
        match_labels = selector.get("matchLabels") if isinstance(selector.get("matchLabels"), dict) else {}
        template = spec.get("template") if isinstance(spec.get("template"), dict) else {}
        tmpl_meta = template.get("metadata") if isinstance(template.get("metadata"), dict) else {}
        tmpl_labels = tmpl_meta.get("labels") if isinstance(tmpl_meta.get("labels"), dict) else {}

        if not match_labels:
            failures.append("deployment.yaml missing spec.selector.matchLabels")
        elif any(tmpl_labels.get(k) != v for k, v in match_labels.items()):
            failures.append(
                f"spec.template.metadata.labels ({tmpl_labels}) does not satisfy spec.selector.matchLabels ({match_labels})"
            )
        else:
            print(f"[PASS] Deployment selector matches template labels: {match_labels}")

        pod_spec = template.get("spec") if isinstance(template.get("spec"), dict) else {}
        containers = pod_spec.get("containers") if isinstance(pod_spec.get("containers"), list) else []
        if not containers or not isinstance(containers[0], dict):
            failures.append("deployment.yaml missing containers[0]")
        else:
            c0 = containers[0]
            resources = c0.get("resources") if isinstance(c0.get("resources"), dict) else {}
            requests = resources.get("requests") if isinstance(resources.get("requests"), dict) else {}
            limits = resources.get("limits") if isinstance(resources.get("limits"), dict) else {}

            if "memory" not in requests:
                failures.append("container missing resources.requests.memory")
            if "memory" not in limits:
                failures.append("container missing resources.limits.memory")

            if "memory" in requests and "memory" in limits:
                req_mib = parse_k8s_memory_mib(requests["memory"])
                lim_mib = parse_k8s_memory_mib(limits["memory"])
                if req_mib < 256.0:
                    failures.append(f"resources.requests.memory too low ({requests['memory']} = {req_mib:.0f}MiB < 256MiB)")
                if lim_mib < 512.0:
                    failures.append(f"resources.limits.memory too low ({limits['memory']} = {lim_mib:.0f}MiB < 512MiB)")
                elif lim_mib < req_mib:
                    failures.append(f"limits.memory ({lim_mib:.0f}MiB) < requests.memory ({req_mib:.0f}MiB)")
                else:
                    print(f"[PASS] Pod memory sizing verified: requests={requests['memory']} limits={limits['memory']}")

            if not isinstance(c0.get("readinessProbe"), dict) or not c0.get("readinessProbe"):
                failures.append("container missing readinessProbe")
            else:
                print("[PASS] Container readinessProbe configured")
    except Exception as exc:
        failures.append(f"Deployment YAML parsing/validation failed: {exc}")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-01 remediation")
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
