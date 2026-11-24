#!/usr/bin/env python3
"""Verification harness for INC-10: Docker 0.0.0.0 bind, split-listener DNS & hygiene."""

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
        raise ValueError("Top-level compose YAML must be a mapping")
    return parsed


def _load_consumer_api(target_dir: Path):
    mod_path = target_dir / "consumer_api.py"
    spec = importlib.util.spec_from_file_location(f"inc10_api_{target_dir.name}", mod_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {mod_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _parse_compose_env(raw_env: Any) -> dict[str, str]:
    if isinstance(raw_env, dict):
        return {str(k): str(v) for k, v in raw_env.items()}
    if isinstance(raw_env, list):
        out: dict[str, str] = {}
        for item in raw_env:
            text = str(item)
            if "=" in text:
                k, v = text.split("=", 1)
                out[k.strip()] = v.strip()
        return out
    return {}


def run_verification(target_name: str) -> int:
    target_dir = INCIDENT_DIR / target_name
    if not target_dir.is_dir():
        print(f"[FAIL] Target directory does not exist: {target_dir}")
        if target_name == "work":
            print(f"Hint: Run exercises/python/.venv/bin/python incidents/arena.py init {INCIDENT_DIR.name}")
        return 1

    failures: list[str] = []

    # 1. Behavioral consumer_api.py bind & broker DNS checks
    try:
        mod = _load_consumer_api(target_dir)
        bind_cfg = mod.get_bind_config({})
        if bind_cfg.get("host") != "0.0.0.0" or int(bind_cfg.get("port", 0)) != 8080:
            failures.append(
                f"consumer_api.py default bind must be 0.0.0.0:8080 for bridge routing, got {bind_cfg}"
            )
        else:
            print("[PASS] consumer_api.py defaults to container-reachable bind 0.0.0.0:8080")

        bootstrap = mod.get_broker_bootstrap({})
        if bootstrap != "redpanda:9092":
            failures.append(
                f"consumer_api.py default KAFKA_BOOTSTRAP must be 'redpanda:9092', got {bootstrap!r}"
            )
        else:
            print("[PASS] consumer_api.py defaults to internal Compose broker 'redpanda:9092'")

        svc = mod.ConsumerApiService({})
        hc = svc.healthcheck()
        res = svc.consume_record({"event_id": "evt-smoke"}, reachable_brokers={"redpanda:9092"})
        if hc.get("status") != "ok" or not res.get("accepted"):
            failures.append(f"ConsumerApiService smoke check failed: health={hc} res={res}")
        else:
            print("[PASS] ConsumerApiService connects to redpanda:9092 and passes healthcheck")
    except Exception as exc:
        failures.append(f"consumer_api.py check failed: {type(exc).__name__}: {exc}")

    # 2. Dockerfile non-root USER and 0.0.0.0 entrypoint checks
    dockerfile_path = target_dir / "Dockerfile"
    if not dockerfile_path.is_file():
        failures.append("Missing Dockerfile")
    else:
        df_lines = [
            line.strip()
            for line in dockerfile_path.read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        ]
        user_directives = [line for line in df_lines if re.match(r"^USER\s+", line, re.IGNORECASE)]
        if not user_directives:
            failures.append("Dockerfile missing non-root USER directive")
        else:
            final_user = user_directives[-1].split(None, 1)[1].strip()
            if final_user in ("root", "0", "0:0"):
                failures.append(f"Dockerfile runs as privileged USER {final_user!r}")
            else:
                print(f"[PASS] Dockerfile drops privileges with final USER {final_user}")

        entry_lines = [
            line for line in df_lines if re.match(r"^(CMD|ENTRYPOINT)\b", line, re.IGNORECASE)
        ]
        joined_entry = " ".join(entry_lines)
        if "127.0.0.1" in joined_entry or "localhost" in joined_entry:
            failures.append(f"Dockerfile CMD/ENTRYPOINT binds loopback address: {joined_entry}")
        elif "--host" in joined_entry and "0.0.0.0" not in joined_entry:
            failures.append(f"Dockerfile --host flag must specify 0.0.0.0: {joined_entry}")
        else:
            print("[PASS] Dockerfile CMD/ENTRYPOINT uses non-loopback host binding")

    # 3. docker-compose.yml split-listener, healthcheck & env checks
    compose_path = target_dir / "docker-compose.yml"
    if not compose_path.is_file():
        failures.append("Missing docker-compose.yml")
    else:
        try:
            compose = parse_yaml_lite(compose_path.read_text(encoding="utf-8"))
            services = compose.get("services") if isinstance(compose.get("services"), dict) else {}
            redpanda = services.get("redpanda") if isinstance(services.get("redpanda"), dict) else {}
            consumer = (
                services.get("consumer-api") if isinstance(services.get("consumer-api"), dict) else {}
            )

            raw_cmd = redpanda.get("command", "")
            cmd_str = " ".join(str(x) for x in raw_cmd) if isinstance(raw_cmd, list) else str(raw_cmd)
            if "internal://localhost" in cmd_str or "internal://127.0.0.1" in cmd_str:
                failures.append("redpanda advertises localhost/127.0.0.1 on internal listener")
            elif "internal://redpanda:9092" not in cmd_str:
                failures.append("redpanda missing advertised listener internal://redpanda:9092")
            else:
                print("[PASS] redpanda advertises internal://redpanda:9092 cleanly")

            hc = redpanda.get("healthcheck") if isinstance(redpanda.get("healthcheck"), dict) else {}
            if not hc.get("test"):
                failures.append("redpanda missing healthcheck.test")
            else:
                print("[PASS] redpanda healthcheck configured")

            depends = consumer.get("depends_on")
            cond = (
                depends.get("redpanda", {}).get("condition")
                if isinstance(depends, dict) and isinstance(depends.get("redpanda"), dict)
                else None
            )
            if cond != "service_healthy":
                failures.append(
                    f"consumer-api depends_on.redpanda.condition must be 'service_healthy', got {cond!r}"
                )
            else:
                print("[PASS] consumer-api waits on redpanda condition: service_healthy")

            env_map = _parse_compose_env(consumer.get("environment"))
            if env_map.get("APP_HOST") != "0.0.0.0":
                failures.append(f"consumer-api env APP_HOST must be '0.0.0.0', got {env_map.get('APP_HOST')!r}")
            elif env_map.get("KAFKA_BOOTSTRAP") != "redpanda:9092":
                failures.append(
                    f"consumer-api env KAFKA_BOOTSTRAP must be 'redpanda:9092', got {env_map.get('KAFKA_BOOTSTRAP')!r}"
                )
            else:
                print("[PASS] consumer-api Compose env sets APP_HOST=0.0.0.0 and KAFKA_BOOTSTRAP=redpanda:9092")
        except Exception as exc:
            failures.append(f"docker-compose.yml parsing failed: {exc}")

    # 4. .dockerignore secret exclusion check
    dockerignore_path = target_dir / ".dockerignore"
    if not dockerignore_path.is_file():
        failures.append("Missing .dockerignore (build context leaks .env secrets)")
    else:
        rules = {
            line.strip()
            for line in dockerignore_path.read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        }
        if not any(pat in rules for pat in (".env", ".env*", ".env.*", "*.env")):
            failures.append(f".dockerignore does not exclude .env files (rules={sorted(rules)})")
        else:
            print("[PASS] .dockerignore excludes .env secret files from build context")

    if failures:
        for msg in failures:
            print(f"[FAIL] {msg}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify INC-10 remediation")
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
