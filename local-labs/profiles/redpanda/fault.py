"""Controlled fault step for the redpanda local lab."""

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
    if ctx.mode == "offline-fixture":
        log_path = ctx.fixture_dir / "topic_payments.jsonl"
        if not log_path.is_file():
            raise labkit.StepError("fixture topic log missing; run seed first")
        records = log_path.read_text(encoding="utf-8").splitlines()
    else:
        runner = ctx.need_runner()
        res = labkit.require_ok(
            runner.exec("redpanda", ["rpk", "topic", "consume", scenario.TOPIC, "-n", str(scenario.expected_high_watermark()), "-f", "%v\n"], timeout=60),
            "redpanda fault consume",
        )
        records = [line for line in res.stdout.splitlines() if line.strip()]

    # Naive non-idempotent consumer stops on malformed payload and duplicates replayed slice
    high_watermark = len(records)
    committed_offset = scenario.MALFORMED_OFFSET
    replayed_duplicates = scenario.MALFORMED_OFFSET - scenario.REPLAY_START_OFFSET
    state = {
        "high_watermark": high_watermark,
        "committed_offset": committed_offset,
        "lag": high_watermark - committed_offset,
        "duplicate_rows": replayed_duplicates,
        "dlq_quarantined": 0,
    }
    ctx.save_state("fault", state)
    return state


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("fault", __file__))
