"""Seed step for the local-model lab."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any

LOCAL_LABS_DIR = Path(__file__).resolve().parents[2]
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402

scenario = labkit.load_sibling(__file__, "scenario")


def _safe_model_id(ctx: labkit.LabContext) -> str:
    env_name = ctx.profile.get("local_model_env", "BEELZEBUB_LOCAL_MODEL_PATH")
    raw = ctx.options.get("model_path") or os.environ.get(env_name)
    if raw:
        return Path(str(raw)).name
    return "offline-extractive-fixture"


def run(ctx: labkit.LabContext) -> dict[str, Any]:
    spec = scenario.load_spec(ctx.profile_path)
    model_id = _safe_model_id(ctx)
    if ctx.mode == "local-service":
        runner = ctx.need_runner()
        labkit.require_ok(runner.exec("model", ["test", "-f", "/models/local.gguf"], timeout=30), "local-model file mounted")
    settings = spec["settings"]
    state = {
        "model_id": model_id,
        "documents": len(spec["documents"]),
        "queries": len(spec["queries"]),
        "temperature": float(settings["temperature"]),
        "top_k": int(settings["top_k"]),
        "seed": int(settings["seed"]),
    }
    ctx.save_state("seed", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
