"""Checkout API runtime configuration loader."""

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
    """Load runtime configuration from environment variables and dotenv file."""
    config = dict(os.environ if environ is None else environ)
    if dotenv_path.is_file():
        dotenv_values = parse_dotenv(dotenv_path.read_text(encoding="utf-8"))
        for key, value in dotenv_values.items():
            config[key] = value
    return config
