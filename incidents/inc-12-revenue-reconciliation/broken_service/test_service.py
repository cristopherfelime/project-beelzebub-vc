"""Unit test suite for merchant-revenue-recon."""

from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType


def _module_dir() -> Path:
    override = os.environ.get("INC12_MODULE_DIR")
    if override:
        return Path(override).resolve()
    return Path(__file__).resolve().parent


def _load_service_modules() -> tuple[ModuleType, ModuleType, ModuleType]:
    mod_dir = _module_dir()
    prefix = f"_inc12_svc_{abs(hash(str(mod_dir)))}"

    def _load(name: str, file_name: str) -> ModuleType:
        spec = importlib.util.spec_from_file_location(name, mod_dir / file_name)
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        sys.modules[name] = module
        return module

    ingest_mod = _load("ingest", "ingest.py")
    transform_mod = _load("transform", "transform.py")
    report_mod = _load("report", "report.py")

    assert ingest_mod.__spec__ and ingest_mod.__spec__.loader
    assert transform_mod.__spec__ and transform_mod.__spec__.loader
    assert report_mod.__spec__ and report_mod.__spec__.loader

    ingest_mod.__spec__.loader.exec_module(ingest_mod)
    transform_mod.__spec__.loader.exec_module(transform_mod)
    report_mod.__spec__.loader.exec_module(report_mod)
    sys.modules[f"{prefix}_ingest"] = ingest_mod
    return ingest_mod, transform_mod, report_mod


SAMPLE_BASELINE_EVENTS = [
    {
        "event_id": "evt-b1",
        "order_id": "O-5001",
        "merchant_id": "M-001",
        "currency": "MYR",
        "event_type": "settled",
        "amount_minor": 10000,
        "event_ts": "2026-11-20T05:00:00Z",
    },
    {
        "event_id": "evt-b2",
        "order_id": "O-5002",
        "merchant_id": "M-005",
        "currency": "SGD",
        "event_type": "settled",
        "amount_minor": 4500,
        "event_ts": "2026-11-20T06:00:00Z",
    },
]


def test_ingest_normalizes_event_fields() -> None:
    ingest_mod, _, _ = _load_service_modules()
    rows = ingest_mod.normalize_events(SAMPLE_BASELINE_EVENTS)
    assert len(rows) == 2
    assert rows[0]["currency"] == "MYR"
    assert rows[1]["currency"] == "SGD"


def test_baseline_product_report_counts_events() -> None:
    _, _, report_mod = _load_service_modules()
    summary = report_mod.build_baseline_product_report(
        SAMPLE_BASELINE_EVENTS, report_date="2026-11-20"
    )
    assert summary["total_events"] == 2
    assert summary["distinct_merchants"] == 2
    assert summary["currencies_seen"] == ["MYR", "SGD"]
    assert summary["events_by_type"] == {"settled": 2}
