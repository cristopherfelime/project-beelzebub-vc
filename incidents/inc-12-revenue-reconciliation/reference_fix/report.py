"""Reporting facade for merchant-revenue-recon (reference fix)."""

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
    """Build per-currency Finance reconciliation report with zero cross-currency sums."""
    events = ingest.normalize_events(raw_events)
    by_currency = transform.aggregate_by_currency(
        events,
        reporting_tz=reporting_tz,
        report_date=report_date,
        merchant_ids=merchant_ids,
        currencies=currencies,
    )
    residual_zero = all(
        row["unexplained_residual_minor"] == 0 for row in by_currency.values()
    )
    return {
        "reporting_tz": reporting_tz,
        "report_date": report_date,
        "by_currency": by_currency,
        "unexplained_residual_zero": residual_zero,
    }


def explain_finance_vs_product_diff(
    raw_events: Sequence[dict[str, Any]],
    report_date: str,
    *,
    finance_tz: str = "Asia/Kuala_Lumpur",
    product_tz: str = "UTC",
) -> dict[str, Any]:
    """Compare Finance vs Product net figures and attribute local-midnight boundary orders."""
    events = ingest.normalize_events(raw_events)
    fin = build_finance_reconciliation_report(
        events, reporting_tz=finance_tz, report_date=report_date
    )
    prod = build_finance_reconciliation_report(
        events, reporting_tz=product_tz, report_date=report_date
    )
    by_currency: dict[str, dict[str, Any]] = {}
    all_currencies = sorted(set(fin["by_currency"]) | set(prod["by_currency"]))

    for curr in all_currencies:
        f_net = fin["by_currency"].get(curr, {}).get("net_settled_minor", 0)
        p_net = prod["by_currency"].get(curr, {}).get("net_settled_minor", 0)
        net_delta = f_net - p_net

        fin_only: list[dict[str, Any]] = []
        prod_only: list[dict[str, Any]] = []
        for ev in events:
            if ev["currency"] != curr:
                continue
            in_fin = transform.assign_business_date(ev["event_ts"], finance_tz) == report_date
            in_prod = transform.assign_business_date(ev["event_ts"], product_tz) == report_date
            if in_fin and not in_prod:
                fin_only.append(ev)
            elif in_prod and not in_fin:
                prod_only.append(ev)

        fin_only_net = transform.reconcile_currency_events(curr, fin_only)["net_settled_minor"]
        prod_only_net = transform.reconcile_currency_events(curr, prod_only)["net_settled_minor"]
        explained_delta = fin_only_net - prod_only_net
        unexplained = net_delta - explained_delta

        by_currency[curr] = {
            "currency": curr,
            "finance_net_minor": f_net,
            "product_net_minor": p_net,
            "net_delta_minor": net_delta,
            "explained_boundary_delta_minor": explained_delta,
            "unexplained_diff_minor": unexplained,
            "finance_only_order_ids": sorted({ev["order_id"] for ev in fin_only}),
            "product_only_order_ids": sorted({ev["order_id"] for ev in prod_only}),
        }

    return {
        "report_date": report_date,
        "finance_tz": finance_tz,
        "product_tz": product_tz,
        "by_currency": by_currency,
        "all_explained": all(row["unexplained_diff_minor"] == 0 for row in by_currency.values()),
    }
