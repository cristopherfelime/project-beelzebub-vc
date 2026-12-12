"""Reporting facade for merchant-revenue-recon."""

from __future__ import annotations

from typing import Any, Sequence

import ingest
import transform


def build_baseline_product_report(
    raw_events: Sequence[dict[str, Any]],
    *,
    report_date: str | None = None,
) -> dict[str, Any]:
    """Existing baseline Product report consumed by hourly adoption monitors."""
    events = ingest.normalize_events(raw_events)
    return transform.build_product_activity_summary(events, report_date=report_date)


def build_finance_reconciliation_report(
    raw_events: Sequence[dict[str, Any]],
    *,
    reporting_tz: str = "Asia/Kuala_Lumpur",
    report_date: str | None = None,
    merchant_ids: Sequence[str] | None = None,
    currencies: Sequence[str] | None = None,
) -> dict[str, Any]:
    """Build daily Finance settlement summary across merchant currencies."""
    events = ingest.normalize_events(raw_events)
    by_currency = transform.aggregate_by_currency(
        events,
        reporting_tz=reporting_tz,
        report_date=report_date,
        merchant_ids=merchant_ids,
        currencies=currencies,
    )
    combined_net = sum(row["net_settled_minor"] for row in by_currency.values())
    return {
        "reporting_tz": reporting_tz,
        "report_date": report_date,
        "by_currency": by_currency,
        "combined_net_minor": combined_net,
    }


def explain_finance_vs_product_diff(
    raw_events: Sequence[dict[str, Any]],
    report_date: str,
    *,
    finance_tz: str = "Asia/Kuala_Lumpur",
    product_tz: str = "UTC",
) -> dict[str, Any]:
    """Compare Finance and Product net figures for a single report date."""
    fin = build_finance_reconciliation_report(
        raw_events, reporting_tz=finance_tz, report_date=report_date
    )
    prod = build_finance_reconciliation_report(
        raw_events, reporting_tz=product_tz, report_date=report_date
    )
    by_currency: dict[str, dict[str, Any]] = {}
    for curr in sorted(set(fin["by_currency"]) | set(prod["by_currency"])):
        f_net = fin["by_currency"].get(curr, {}).get("net_settled_minor", 0)
        p_net = prod["by_currency"].get(curr, {}).get("net_settled_minor", 0)
        by_currency[curr] = {
            "currency": curr,
            "finance_net_minor": f_net,
            "product_net_minor": p_net,
            "net_delta_minor": f_net - p_net,
            "explained_boundary_delta_minor": 0,
            "unexplained_diff_minor": f_net - p_net,
            "finance_only_order_ids": [],
            "product_only_order_ids": [],
        }
    return {
        "report_date": report_date,
        "finance_tz": finance_tz,
        "product_tz": product_tz,
        "by_currency": by_currency,
        "all_explained": False,
    }
