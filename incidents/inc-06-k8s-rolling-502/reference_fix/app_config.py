"""Hardened service config loader preserving process environment precedence (override=False)."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Mapping


def parse_dotenv(text: str) -> dict[str, str]:
    parsed: dict[str, str] = {}
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        parsed[key.strip()] = val.strip().strip('"').strip("'")
    return parsed


def load_service_config(
    dotenv_path: Path,
    environ: Mapping[str, str] | None = None,
) -> dict[str, str]:
    """Load config with process environment taking strict precedence over .env defaults."""
    env_map = dict(os.environ if environ is None else environ)
    config: dict[str, str] = {}
    if dotenv_path.is_file():
        config.update(parse_dotenv(dotenv_path.read_text(encoding="utf-8")))
    # Process environment overrides .env defaults (override=False behavior).
    config.update(env_map)
    return config
