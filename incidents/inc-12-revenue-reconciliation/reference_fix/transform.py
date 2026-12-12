"""Event transformation and per-currency aggregation for merchant-revenue-recon (reference fix)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Sequence

SUPPORTED_TIMEZONES: dict[str, int] = {
    "UTC": 0,
    "Asia/Kuala_Lumpur": 8,
    "Asia/Singapore": 8,
}


def _resolve_tz(reporting_tz: str) -> timezone:
    if reporting_tz not in SUPPORTED_TIMEZONES:
        raise ValueError(f"Unsupported reporting_tz: {reporting_tz}")
    return timezone(timedelta(hours=SUPPORTED_TIMEZONES[reporting_tz]))


def _parse_utc(event_ts: str) -> datetime:
    normalized = event_ts.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        raise ValueError(f"event_ts must be timezone-aware, got {event_ts!r}")
    return dt.astimezone(timezone.utc)


def assign_business_date(event_ts: str, reporting_tz: str = "Asia/Kuala_Lumpur") -> str:
    """Convert timezone-aware event_ts into YYYY-MM-DD in the requested reporting_tz."""
    dt_utc = _parse_utc(event_ts)
    return dt_utc.astimezone(_resolve_tz(reporting_tz)).date().isoformat()


def safe_rate(numerator: int, denominator: int) -> float | None:
    """Compute numerator / denominator safely, returning None when denominator == 0."""
    if denominator <= 0:
        return None
    return numerator / denominator


def build_product_activity_summary(
    events: Sequence[dict[str, Any]],
    *,
    report_date: str | None = None,
) -> dict[str, Any]:
    """Existing baseline Product activity summary (UTC date counts, preserved unchanged)."""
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


def reconcile_currency_events(currency: str, slice_events: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """Reconcile a single currency slice in exact integer minor units with control totals."""
    gross = 0
    duplicate = 0
    cancelled = 0
    settled = 0
    refund = 0
    late_adj = 0

    settled_count = 0
    duplicate_count = 0
    cancelled_count = 0
    refund_count = 0
    late_adj_count = 0

    seen_settled_orders: set[tuple[str, str, str]] = set()
    for ev in slice_events:
        etype = ev["event_type"]
        amt = ev["amount_minor"]
        if etype == "settled":
            gross += amt
            order_key = (ev["merchant_id"], ev["order_id"], ev["currency"])
            if order_key in seen_settled_orders:
                duplicate += amt
                duplicate_count += 1
            else:
                seen_settled_orders.add(order_key)
                settled += amt
                settled_count += 1
        elif etype == "cancelled":
            gross += amt
            cancelled += amt
            cancelled_count += 1
        elif etype == "refund":
            refund += amt
            refund_count += 1
        elif etype == "late_adjustment":
            late_adj += amt
            late_adj_count += 1

    net = settled - refund + late_adj
    settled_check = gross - duplicate - cancelled
    net_check = settled_check - refund + late_adj
    residual = (settled - settled_check) + (net - net_check)

    return {
        "currency": currency,
        "gross_order_minor": gross,
        "duplicate_minor": duplicate,
        "cancelled_minor": cancelled,
        "settled_minor": settled,
        "refund_minor": refund,
        "late_adjustment_minor": late_adj,
        "net_settled_minor": net,
        "unexplained_residual_minor": residual,
        "settled_order_count": settled_count,
        "duplicate_order_count": duplicate_count,
        "cancelled_order_count": cancelled_count,
        "refund_event_count": refund_count,
        "late_adjustment_count": late_adj_count,
        "refund_rate": safe_rate(refund, settled),
        "cancellation_rate": safe_rate(cancelled_count, settled_count + cancelled_count),
    }


def aggregate_by_currency(
    events: Sequence[dict[str, Any]],
    *,
    reporting_tz: str = "Asia/Kuala_Lumpur",
    report_date: str | None = None,
    merchant_ids: Sequence[str] | None = None,
    currencies: Sequence[str] | None = None,
) -> dict[str, dict[str, Any]]:
    """Aggregate normalized events strictly per currency for Finance close reporting."""
    _resolve_tz(reporting_tz)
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

    return {
        curr: reconcile_currency_events(curr, grouped[curr])
        for curr in sorted(grouped)
    }
