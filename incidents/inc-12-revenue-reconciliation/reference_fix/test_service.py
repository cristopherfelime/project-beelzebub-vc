"""Unit and regression test suite for merchant-revenue-recon (reference fix)."""

from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType

import pytest


def _module_dir() -> Path:
    override = os.environ.get("INC12_MODULE_DIR")
    if override:
        return Path(override).resolve()
    return Path(__file__).resolve().parent


def _load_service_modules() -> tuple[ModuleType, ModuleType, ModuleType]:
    mod_dir = _module_dir()
    for name in ("ingest", "transform", "report"):
        sys.modules.pop(name, None)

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


def test_regression_dedup_currency_isolation_cutoff_and_zero_denominator() -> None:
    """Regression test for FIN-2026-1121: fails on broken_service, passes when patched."""
    _, _, report_mod = _load_service_modules()
    incident_events = [
        {
            "event_id": "r-1",
            "order_id": "O-2000",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 4200,
            "event_ts": "2026-11-19T17:15:00Z",
        },
        {
            "event_id": "r-2",
            "order_id": "O-2001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 12500,
            "event_ts": "2026-11-20T04:00:00Z",
        },
        {
            "event_id": "r-3",
            "order_id": "O-2001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 12500,
            "event_ts": "2026-11-20T04:02:18Z",
        },
        {
            "event_id": "r-4",
            "order_id": "O-2001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "refund",
            "amount_minor": 2500,
            "event_ts": "2026-11-20T09:15:00Z",
        },
        {
            "event_id": "r-5",
            "order_id": "O-1999",
            "merchant_id": "M-002",
            "currency": "MYR",
            "event_type": "late_adjustment",
            "amount_minor": 750,
            "event_ts": "2026-11-20T10:30:00Z",
        },
        {
            "event_id": "r-6",
            "order_id": "O-2002",
            "merchant_id": "M-002",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 8000,
            "event_ts": "2026-11-20T16:30:00Z",
        },
        {
            "event_id": "r-7",
            "order_id": "O-3001",
            "merchant_id": "M-005",
            "currency": "SGD",
            "event_type": "settled",
            "amount_minor": 9000,
            "event_ts": "2026-11-20T05:00:00Z",
        },
        {
            "event_id": "r-8",
            "order_id": "O-3001",
            "merchant_id": "M-005",
            "currency": "SGD",
            "event_type": "late_adjustment",
            "amount_minor": -500,
            "event_ts": "2026-11-20T11:00:00Z",
        },
        {
            "event_id": "r-9",
            "order_id": "O-4001",
            "merchant_id": "M-007",
            "currency": "MYR",
            "event_type": "cancelled",
            "amount_minor": 4000,
            "event_ts": "2026-11-20T07:45:00Z",
        },
    ]

    fin = report_mod.build_finance_reconciliation_report(
        incident_events, reporting_tz="Asia/Kuala_Lumpur", report_date="2026-11-20"
    )
    assert "combined_net_minor" not in fin
    assert fin["unexplained_residual_zero"] is True
    assert fin["by_currency"]["MYR"]["net_settled_minor"] == 14950
    assert fin["by_currency"]["MYR"]["duplicate_minor"] == 12500
    assert fin["by_currency"]["MYR"]["late_adjustment_minor"] == 750
    assert fin["by_currency"]["SGD"]["net_settled_minor"] == 8500

    # Zero-settled merchant slice must return refund_rate=None without ZeroDivisionError
    quiet = report_mod.build_finance_reconciliation_report(
        incident_events,
        reporting_tz="Asia/Kuala_Lumpur",
        report_date="2026-11-20",
        merchant_ids=["M-007"],
    )
    assert quiet["by_currency"]["MYR"]["settled_minor"] == 0
    assert quiet["by_currency"]["MYR"]["refund_rate"] is None

    # Finance (MYT) vs Product (UTC) midnight cutoff divergence fully explained
    diff = report_mod.explain_finance_vs_product_diff(incident_events, "2026-11-20")
    assert diff["all_explained"] is True
    assert diff["by_currency"]["MYR"]["net_delta_minor"] == -3800
    assert diff["by_currency"]["MYR"]["unexplained_diff_minor"] == 0
    assert diff["by_currency"]["MYR"]["finance_only_order_ids"] == ["O-2000"]
    assert diff["by_currency"]["MYR"]["product_only_order_ids"] == ["O-2002"]

    # Reject float monetary amounts
    with pytest.raises(TypeError):
        report_mod.build_finance_reconciliation_report(
            [dict(incident_events[0], amount_minor=42.00)]
        )
