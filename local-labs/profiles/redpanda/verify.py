"""Machine verification step for the redpanda local lab."""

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
    fault_state = ctx.load_state("fault") or {}
    if ctx.mode == "offline-fixture":
        log_path = ctx.fixture_dir / "topic_payments.jsonl"
        if not log_path.is_file():
            raise labkit.StepError("fixture topic log missing; run seed first")
        records = log_path.read_text(encoding="utf-8").splitlines()
        after = scenario.replay_idempotent_sqlite(records, ctx.fixture_dir / "sink.sqlite")
    else:
        runner = ctx.need_runner()
        res = labkit.require_ok(
            runner.exec("redpanda", ["rpk", "topic", "consume", scenario.TOPIC, "-n", str(scenario.expected_high_watermark()), "-f", "%v\n"], timeout=60),
            "redpanda verify consume",
        )
        records = [line for line in res.stdout.splitlines() if line.strip()]
        after = scenario.replay_idempotent_sqlite(records, ctx.fixture_dir / "sink.sqlite")
        # Publish quarantined record to DLQ topic in Redpanda
        labkit.require_ok(
            runner.exec("redpanda", ["rpk", "topic", "produce", scenario.DLQ_TOPIC], stdin="{corrupt-json-poison-pill\n", timeout=30),
            "redpanda produce dlq",
        )

    checks = [
        labkit.check(
            "lag_drained",
            after["lag"] == 0 and after["committed_offset"] == after["high_watermark"],
            f"committed={after['committed_offset']} high_watermark={after['high_watermark']} lag={after['lag']}",
        ),
        labkit.check(
            "valid_events_exactly_once",
            after["unique_valid_rows"] == scenario.VALID_COUNT and after["duplicate_rows"] == 0,
            f"unique_rows={after['unique_valid_rows']} duplicate_rows={after['duplicate_rows']}",
        ),
        labkit.check(
            "malformed_event_quarantined",
            after["dlq_quarantined"] == 1,
            f"dlq_quarantined={after['dlq_quarantined']}",
        ),
    ]
    return {
        "checks": checks,
        "before_after_metrics": {
            "before": {
                "committed_offset": int(fault_state.get("committed_offset", scenario.MALFORMED_OFFSET)),
                "lag": int(fault_state.get("lag", scenario.expected_high_watermark() - scenario.MALFORMED_OFFSET)),
                "duplicate_rows": int(fault_state.get("duplicate_rows", 7)),
                "dlq_quarantined": int(fault_state.get("dlq_quarantined", 0)),
            },
            "after": after,
        },
    }


if __name__ == "__main__":
    raise SystemExit(labkit.delegate_to_launcher("verify", __file__))
