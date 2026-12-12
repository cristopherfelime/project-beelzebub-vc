from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from types import ModuleType

import pytest


def _load_module(unique_name: str, file_path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(unique_name, file_path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[unique_name] = module
    spec.loader.exec_module(module)
    return module


_BASE_DIR = Path(__file__).resolve().parent
_TARGET = os.environ.get("BEELZEBUB_TARGET", "solutions").strip().lower()
if _TARGET not in {"solutions", "practice"}:
    raise ValueError(
        f"Unsupported BEELZEBUB_TARGET={_TARGET!r}; expected 'solutions' or 'practice'."
    )

starter_mod = _load_module("_beelzebub_analytics_starter", _BASE_DIR / "starter" / "reconcile.py")
if _TARGET == "practice":
    _target_path = _BASE_DIR / ".practice" / "reconcile.py"
    if not _target_path.is_file():
        raise FileNotFoundError(
            f"Practice file missing at {_target_path}. "
            "Initialize .practice/reconcile.py from starter/reconcile.py first."
        )
    solutions = _load_module("_beelzebub_analytics_practice", _target_path)
else:
    solutions = _load_module(
        "_beelzebub_analytics_solutions", _BASE_DIR / "solutions" / "reconcile.py"
    )


def _multi_currency_held_out_events() -> list[dict]:
    """Held-out MYR + SGD ledger with duplicates, refunds, late adjustments, and midnight boundary."""
    return [
        # MYR: 2026-11-20 in both UTC and KL (+08:00)
        {
            "event_id": "e-101",
            "order_id": "O-2001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 12_500,
            "event_ts": "2026-11-20T04:00:00Z",
        },
        # Duplicate retry of O-2001 with distinct event_id
        {
            "event_id": "e-102",
            "order_id": "O-2001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 12_500,
            "event_ts": "2026-11-20T04:02:00Z",
        },
        # Partial refund on O-2001
        {
            "event_id": "e-103",
            "order_id": "O-2001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "refund",
            "amount_minor": 2_500,
            "event_ts": "2026-11-20T09:00:00Z",
        },
        # Late settlement correction on 2026-11-20 (+750 minor units)
        {
            "event_id": "e-104",
            "order_id": "O-1999",
            "merchant_id": "M-002",
            "currency": "MYR",
            "event_type": "late_adjustment",
            "amount_minor": 750,
            "event_ts": "2026-11-20T10:30:00Z",
        },
        # Local-midnight boundary MYR order: 2026-11-20T16:30:00Z == 2026-11-21T00:30:00+08:00
        {
            "event_id": "e-105",
            "order_id": "O-2002",
            "merchant_id": "M-002",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 8_000,
            "event_ts": "2026-11-20T16:30:00Z",
        },
        # Previous UTC evening boundary MYR order: 2026-11-19T17:15:00Z == 2026-11-20T01:15:00+08:00
        {
            "event_id": "e-106",
            "order_id": "O-2000",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 4_200,
            "event_ts": "2026-11-19T17:15:00Z",
        },
        # SGD merchant M-005 on 2026-11-20 (both UTC and KL)
        {
            "event_id": "e-201",
            "order_id": "O-3001",
            "merchant_id": "M-005",
            "currency": "SGD",
            "event_type": "settled",
            "amount_minor": 9_000,
            "event_ts": "2026-11-20T05:00:00Z",
        },
        {
            "event_id": "e-202",
            "order_id": "O-3002",
            "merchant_id": "M-005",
            "currency": "SGD",
            "event_type": "cancelled",
            "amount_minor": 3_000,
            "event_ts": "2026-11-20T06:00:00Z",
        },
        {
            "event_id": "e-203",
            "order_id": "O-3001",
            "merchant_id": "M-005",
            "currency": "SGD",
            "event_type": "late_adjustment",
            "amount_minor": -500,
            "event_ts": "2026-11-20T11:00:00Z",
        },
    ]


def test_acceptance_case_myr_net_settled_13000() -> None:
    events = solutions.sample_acceptance_ledger()
    report = solutions.reconcile_ledger(events, reporting_tz="Asia/Kuala_Lumpur")

    assert report["unexplained_residual_zero"] is True
    assert list(report["by_currency"].keys()) == ["MYR"]
    myr = report["by_currency"]["MYR"]

    assert myr["gross_order_minor"] == 23_500
    assert myr["duplicate_minor"] == 5_000
    assert myr["cancelled_minor"] == 3_500
    assert myr["settled_minor"] == 15_000
    assert myr["refund_minor"] == 2_000
    assert myr["late_adjustment_minor"] == 0
    assert myr["net_settled_minor"] == 13_000
    assert myr["unexplained_residual_minor"] == 0
    assert myr["settled_order_count"] == 2
    assert myr["duplicate_order_count"] == 1
    assert myr["cancelled_order_count"] == 1
    assert myr["refund_rate"] == pytest.approx(2_000 / 15_000)
    assert myr["cancellation_rate"] == pytest.approx(1 / 3)

    waterfall = solutions.render_reconciliation_waterfall(myr)
    assert waterfall[0]["running_total_minor"] == 23_500
    assert waterfall[3]["stage"] == "settled_orders"
    assert waterfall[3]["running_total_minor"] == 15_000
    assert waterfall[-1]["stage"] == "net_settled"
    assert waterfall[-1]["running_total_minor"] == 13_000


def test_multi_currency_separation_and_late_settlement_correction() -> None:
    events = _multi_currency_held_out_events()
    report = solutions.reconcile_ledger(events, reporting_tz="Asia/Kuala_Lumpur")

    assert report["unexplained_residual_zero"] is True
    assert set(report["by_currency"].keys()) == {"MYR", "SGD"}
    # Never expose a cross-currency combined monetary total
    assert "combined_minor" not in report
    assert "total_net_minor" not in report

    myr = report["by_currency"]["MYR"]
    # MYR settled unique: O-2001 (12,500) + O-2002 (8,000) + O-2000 (4,200) = 24,700
    # Refund: 2,500; Late adjustment: +750 -> Net = 22,950
    assert myr["settled_minor"] == 24_700
    assert myr["duplicate_minor"] == 12_500
    assert myr["refund_minor"] == 2_500
    assert myr["late_adjustment_minor"] == 750
    assert myr["net_settled_minor"] == 22_950
    assert myr["unexplained_residual_minor"] == 0

    sgd = report["by_currency"]["SGD"]
    # SGD settled unique: O-3001 (9,000); cancelled: 3,000; late_adj: -500 -> Net = 8,500
    assert sgd["gross_order_minor"] == 12_000
    assert sgd["cancelled_minor"] == 3_000
    assert sgd["settled_minor"] == 9_000
    assert sgd["late_adjustment_minor"] == -500
    assert sgd["net_settled_minor"] == 8_500
    assert sgd["unexplained_residual_minor"] == 0


def test_local_midnight_timezone_cutoff_divergence_and_stakeholder_brief() -> None:
    events = _multi_currency_held_out_events()
    div = solutions.explain_cutoff_divergence(
        events,
        "2026-11-20",
        finance_tz="Asia/Kuala_Lumpur",
        product_tz="UTC",
    )
    assert div["all_explained"] is True
    myr = div["by_currency"]["MYR"]
    # Finance (KL 2026-11-20): O-2000 (4,200) + O-2001 (12,500 - 2,500) + late_adj (+750) = 14,950
    # Product (UTC 2026-11-20): O-2001 (12,500 - 2,500) + late_adj (+750) + O-2002 (8,000) = 18,750
    # Delta (Finance - Product) = 4,200 - 8,000 = -3,800
    assert myr["finance_net_minor"] == 14_950
    assert myr["product_net_minor"] == 18_750
    assert myr["net_delta_minor"] == -3_800
    assert myr["explained_boundary_delta_minor"] == -3_800
    assert myr["unexplained_diff_minor"] == 0
    assert myr["finance_only_order_ids"] == ["O-2000"]
    assert myr["product_only_order_ids"] == ["O-2002"]

    sgd = div["by_currency"]["SGD"]
    assert sgd["net_delta_minor"] == 0
    assert sgd["unexplained_diff_minor"] == 0

    brief = solutions.build_stakeholder_brief(
        div,
        incident_window="2026-11-20 00:00..23:59 MYT",
        owner="Analytics Engineering",
        affected_decisions=["Daily merchant payout check", "Executive GMV digest"],
        proposed_fix="Standardize Finance settlement marts on Asia/Kuala_Lumpur cutoff",
    )
    assert brief["reproducible_order_ids"] == ["O-2000", "O-2002"]
    assert "MYR" in brief["currency_summaries"]
    assert "-3800" in brief["currency_summaries"]["MYR"]


def test_zero_denominator_safe_rates_and_empty_filter_dashboard_parity() -> None:
    assert solutions.safe_rate(2_000, 0) is None
    assert solutions.safe_rate(0, 0) is None
    assert solutions.safe_rate(3, 6) == pytest.approx(0.5)
    with pytest.raises(ValueError):
        solutions.safe_rate(10, -1)
    with pytest.raises(TypeError):
        solutions.safe_rate(10.0, 2)  # type: ignore[arg-type]

    # Cancelled-only currency slice has settled_minor == 0 -> refund_rate is None (no ZeroDivisionError)
    cancelled_only = [
        {
            "event_id": "e-c1",
            "order_id": "O-9001",
            "merchant_id": "M-007",
            "currency": "MYR",
            "event_type": "cancelled",
            "amount_minor": 4_000,
            "event_ts": "2026-11-20T08:00:00Z",
        }
    ]
    rec = solutions.reconcile_ledger(cancelled_only)["by_currency"]["MYR"]
    assert rec["settled_minor"] == 0
    assert rec["net_settled_minor"] == 0
    assert rec["refund_rate"] is None
    assert rec["cancellation_rate"] == pytest.approx(1.0)

    # Empty filter dashboard reconciliation
    events = _multi_currency_held_out_events()
    empty_view = solutions.build_dashboard_view(events, merchant_ids=["M-999"])
    assert empty_view["is_empty"] is True
    assert empty_view["freshness_ts"] is None
    assert empty_view["by_currency"] == {}
    assert empty_view["daily_trend"] == []
    assert empty_view["merchant_breakdown"] == []

    # Filtered dashboard reconciles 1:1 with reconcile_ledger
    dash = solutions.build_dashboard_view(
        events,
        start_date="2026-11-20",
        end_date="2026-11-20",
        reporting_tz="Asia/Kuala_Lumpur",
    )
    ledger = solutions.reconcile_ledger(
        events,
        start_date="2026-11-20",
        end_date="2026-11-20",
        reporting_tz="Asia/Kuala_Lumpur",
    )
    assert dash["is_empty"] is False
    assert dash["by_currency"] == ledger["by_currency"]
    for curr, rec in dash["by_currency"].items():
        merch_net_sum = sum(
            row["net_settled_minor"]
            for row in dash["merchant_breakdown"]
            if row["currency"] == curr
        )
        day_net_sum = sum(
            row["net_settled_minor"]
            for row in dash["daily_trend"]
            if row["currency"] == curr
        )
        assert merch_net_sum == rec["net_settled_minor"]
        assert day_net_sum == rec["net_settled_minor"]


def test_plausible_wrong_fixes_and_bad_inputs_rejected() -> None:
    events = _multi_currency_held_out_events()
    report = solutions.reconcile_ledger(events, reporting_tz="Asia/Kuala_Lumpur")

    # Plausible wrong fix #1: forgetting to deduplicate settled retries inflates MYR by 12,500
    naive_no_dedup_myr = sum(
        ev["amount_minor"]
        for ev in events
        if ev["currency"] == "MYR" and ev["event_type"] == "settled"
    )
    assert report["by_currency"]["MYR"]["settled_minor"] != naive_no_dedup_myr

    # Plausible wrong fix #2: blindly summing MYR + SGD into one total violates currency isolation
    combined_wrong = (
        report["by_currency"]["MYR"]["net_settled_minor"]
        + report["by_currency"]["SGD"]["net_settled_minor"]
    )
    assert all(
        rec["net_settled_minor"] != combined_wrong for rec in report["by_currency"].values()
    )

    # Reject float monetary amounts (exact integer minor units required)
    bad_float_event = dict(events[0], amount_minor=125.0)
    with pytest.raises(TypeError):
        solutions.reconcile_ledger([bad_float_event])  # type: ignore[list-item]

    # Reject unsupported timezone
    with pytest.raises(ValueError):
        solutions.reconcile_ledger(events, reporting_tz="Mars/Olympus")


@pytest.mark.skipif(
    _TARGET == "practice",
    reason="Starter stub check runs only against default solutions target",
)
def test_starter_stubs_raise_not_implemented() -> None:
    sample = starter_mod.sample_acceptance_ledger()
    with pytest.raises(NotImplementedError):
        starter_mod.safe_rate(1, 2)
    with pytest.raises(NotImplementedError):
        starter_mod.reconcile_ledger(sample)
    with pytest.raises(NotImplementedError):
        starter_mod.explain_cutoff_divergence(sample, "2026-11-20")
    with pytest.raises(NotImplementedError):
        starter_mod.build_dashboard_view(sample)
    with pytest.raises(NotImplementedError):
        starter_mod.render_reconciliation_waterfall({})  # type: ignore[arg-type]
    with pytest.raises(NotImplementedError):
        starter_mod.build_stakeholder_brief(
            {},  # type: ignore[arg-type]
            incident_window="2026-11-20",
            owner="Data",
            affected_decisions=["Payout"],
            proposed_fix="Align timezone",
        )
