"""Seed step for the redpanda local lab."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

LOCAL_LABS_DIR = Path(__file__).resolve().parents[2]
if str(LOCAL_LABS_DIR) not in sys.path:
    sys.path.insert(0, str(LOCAL_LABS_DIR))

import labkit  # noqa: E402

scenario = labkit.load_sibling(__file__, "scenario")


def run(ctx: labkit.LabContext) -> dict[str, Any]:
    records = scenario.build_records()
    if ctx.mode == "offline-fixture":
        log_path = ctx.fixture_dir / "topic_payments.jsonl"
        labkit.atomic_write_text(log_path, "\n".join(records) + "\n")
    else:
        runner = ctx.need_runner()
        for topic in (scenario.TOPIC, scenario.DLQ_TOPIC):
            runner.exec("redpanda", ["rpk", "topic", "delete", topic], timeout=30)
            labkit.require_ok(
                runner.exec("redpanda", ["rpk", "topic", "create", topic, "-p", "1", "-r", "1"], timeout=30),
                f"redpanda create topic {topic}",
            )
        labkit.require_ok(
            runner.exec("redpanda", ["rpk", "topic", "produce", scenario.TOPIC], stdin="\n".join(records) + "\n", timeout=60),
            "redpanda produce seed batch",
        )
    state = {
        "high_watermark": len(records),
        "valid_events": scenario.VALID_COUNT,
        "duplicate_events": scenario.DUPLICATE_COUNT,
        "malformed_events": 1,
    }
    ctx.save_state("seed", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("seed", __file__))
