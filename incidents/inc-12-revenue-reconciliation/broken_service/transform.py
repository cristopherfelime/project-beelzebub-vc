"""Event transformation and per-currency aggregation for merchant-revenue-recon."""

from __future__ import annotations

from typing import Any, Sequence

SUPPORTED_TIMEZONES: dict[str, int] = {
    "UTC": 0,
    "Asia/Kuala_Lumpur": 8,
    "Asia/Singapore": 8,
}


def assign_business_date(event_ts: str, reporting_tz: str = "Asia/Kuala_Lumpur") -> str:
    """Return YYYY-MM-DD business date for a payment event timestamp."""
    if reporting_tz not in SUPPORTED_TIMEZONES:
        raise ValueError(f"Unsupported reporting_tz: {reporting_tz}")
    return event_ts[:10]


def build_product_activity_summary(
    events: Sequence[dict[str, Any]],
    *,
    report_date: str | None = None,
) -> dict[str, Any]:
    """Existing baseline Product activity summary (UTC date counts)."""
    selected = [
        ev
        for ev in events
        if report_date is None or ev["event_ts"][:10] == report_date
    ]
    by_type: dict[str, int] = {}
    merchants: set[str] = set()
    currencies: set[str] = set()
    for ev in selected:
        etype = ev["event_type"]
        by_type[etype] = by_type.get(etype, 0) + 1
        merchants.add(ev["merchant_id"])
        currencies.add(ev["currency"])
    return {
        "report_date": report_date,
        "total_events": len(selected),
        "distinct_merchants": len(merchants),
        "currencies_seen": sorted(currencies),
        "events_by_type": by_type,
    }


def aggregate_by_currency(
    events: Sequence[dict[str, Any]],
    *,
    reporting_tz: str = "Asia/Kuala_Lumpur",
    report_date: str | None = None,
    merchant_ids: Sequence[str] | None = None,
    currencies: Sequence[str] | None = None,
) -> dict[str, dict[str, Any]]:
    """Aggregate normalized events per currency for Finance close reporting."""
    merchant_filter = set(merchant_ids) if merchant_ids is not None else None
    currency_filter = {c.upper() for c in currencies} if currencies is not None else None

    grouped: dict[str, list[dict[str, Any]]] = {}
    for ev in events:
        bdate = assign_business_date(ev["event_ts"], reporting_tz=reporting_tz)
        if report_date is not None and bdate != report_date:
            continue
        if merchant_filter is not None and ev["merchant_id"] not in merchant_filter:
            continue
        if currency_filter is not None and ev["currency"] not in currency_filter:
            continue
        grouped.setdefault(ev["currency"], []).append(ev)

    summary: dict[str, dict[str, Any]] = {}
    for curr in sorted(grouped):
        gross = 0
        cancelled = 0
        settled = 0
        refund = 0
        settled_count = 0
        cancelled_count = 0
        for ev in grouped[curr]:
            etype = ev["event_type"]
            amt = ev["amount_minor"]
            if etype == "settled":
                gross += amt
                settled += amt
                settled_count += 1
            elif etype == "cancelled":
                gross += amt
                cancelled += amt
                cancelled_count += 1
            elif etype == "refund":
                refund += amt

        net = settled - refund
        summary[curr] = {
            "currency": curr,
            "gross_order_minor": gross,
            "duplicate_minor": 0,
            "cancelled_minor": cancelled,
            "settled_minor": settled,
            "refund_minor": refund,
            "late_adjustment_minor": 0,
            "net_settled_minor": net,
            "settled_order_count": settled_count,
            "duplicate_order_count": 0,
            "cancelled_order_count": cancelled_count,
            "refund_rate": refund / settled,
            "cancellation_rate": cancelled_count / (settled_count + cancelled_count),
        }
    return summary
