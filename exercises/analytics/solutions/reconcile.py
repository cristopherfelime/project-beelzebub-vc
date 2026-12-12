"""C2 Business Analytics & Revenue Reconciliation Katas (Reference Solutions).

Pure Python 3.12 standard library only (zero external packages, 100% offline).
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Sequence, TypedDict

VALID_EVENT_TYPES: frozenset[str] = frozenset(
    {"settled", "cancelled", "refund", "late_adjustment"}
)

SUPPORTED_TIMEZONES: dict[str, int] = {
    "UTC": 0,
    "Asia/Kuala_Lumpur": 8,
    "Asia/Singapore": 8,
}


class LedgerEvent(TypedDict):
    event_id: str
    order_id: str
    merchant_id: str
    currency: str
    event_type: str
    amount_minor: int
    event_ts: str


class CurrencyReconciliation(TypedDict):
    currency: str
    gross_order_minor: int
    duplicate_minor: int
    cancelled_minor: int
    settled_minor: int
    refund_minor: int
    late_adjustment_minor: int
    net_settled_minor: int
    unexplained_residual_minor: int
    settled_order_count: int
    duplicate_order_count: int
    cancelled_order_count: int
    refund_event_count: int
    late_adjustment_count: int
    refund_rate: float | None
    cancellation_rate: float | None


class ReconciliationReport(TypedDict):
    reporting_tz: str
    by_currency: dict[str, CurrencyReconciliation]
    total_event_count: int
    unexplained_residual_zero: bool


class CutoffCurrencyDelta(TypedDict):
    currency: str
    finance_net_minor: int
    product_net_minor: int
    net_delta_minor: int
    explained_boundary_delta_minor: int
    unexplained_diff_minor: int
    finance_only_order_ids: list[str]
    product_only_order_ids: list[str]


class CutoffDivergenceReport(TypedDict):
    report_date: str
    finance_tz: str
    product_tz: str
    by_currency: dict[str, CutoffCurrencyDelta]
    all_explained: bool


class DailyTrendRow(TypedDict):
    business_date: str
    currency: str
    settled_minor: int
    refund_minor: int
    late_adjustment_minor: int
    net_settled_minor: int
    settled_order_count: int


class MerchantBreakdownRow(TypedDict):
    merchant_id: str
    currency: str
    settled_minor: int
    refund_minor: int
    late_adjustment_minor: int
    net_settled_minor: int
    settled_order_count: int
    refund_rate: float | None


class DashboardView(TypedDict):
    reporting_tz: str
    is_empty: bool
    freshness_ts: str | None
    by_currency: dict[str, CurrencyReconciliation]
    daily_trend: list[DailyTrendRow]
    merchant_breakdown: list[MerchantBreakdownRow]


class WaterfallStep(TypedDict):
    stage: str
    label: str
    delta_minor: int
    running_total_minor: int


class StakeholderBrief(TypedDict):
    headline: str
    incident_window: str
    owner: str
    finance_tz: str
    product_tz: str
    affected_decisions: list[str]
    proposed_fix: str
    currency_summaries: dict[str, str]
    reproducible_order_ids: list[str]


def sample_acceptance_ledger() -> list[LedgerEvent]:
    """Return the canonical C2 MYR acceptance fixture (expected net = 13,000)."""
    return [
        {
            "event_id": "evt-001",
            "order_id": "O-1001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 10_000,
            "event_ts": "2026-11-20T02:15:00Z",
        },
        {
            "event_id": "evt-002",
            "order_id": "O-1002",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 5_000,
            "event_ts": "2026-11-20T03:00:00Z",
        },
        {
            "event_id": "evt-003",
            "order_id": "O-1002",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "settled",
            "amount_minor": 5_000,
            "event_ts": "2026-11-20T03:01:12Z",
        },
        {
            "event_id": "evt-004",
            "order_id": "O-1001",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "refund",
            "amount_minor": 2_000,
            "event_ts": "2026-11-20T05:10:00Z",
        },
        {
            "event_id": "evt-005",
            "order_id": "O-1003",
            "merchant_id": "M-001",
            "currency": "MYR",
            "event_type": "cancelled",
            "amount_minor": 3_500,
            "event_ts": "2026-11-20T06:45:00Z",
        },
    ]


def _ensure_strict_int(value: object, field_name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{field_name} must be an exact integer minor unit, got {type(value).__name__}")
    return value


def _resolve_tz(tz_name: str) -> timezone:
    if tz_name not in SUPPORTED_TIMEZONES:
        raise ValueError(
            f"Unsupported timezone {tz_name!r}; expected one of {sorted(SUPPORTED_TIMEZONES)}"
        )
    return timezone(timedelta(hours=SUPPORTED_TIMEZONES[tz_name]))


def _parse_event_ts(raw_ts: str) -> datetime:
    if not isinstance(raw_ts, str) or not raw_ts.strip():
        raise ValueError("event_ts must be a non-empty ISO-8601 timestamp string")
    normalized = raw_ts.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        raise ValueError(f"event_ts must be timezone-aware, got {raw_ts!r}")
    return dt.astimezone(timezone.utc)


def _validate_and_normalize_event(ev: LedgerEvent) -> tuple[LedgerEvent, datetime]:
    event_id = str(ev["event_id"]).strip()
    order_id = str(ev["order_id"]).strip()
    merchant_id = str(ev["merchant_id"]).strip()
    currency = str(ev["currency"]).strip().upper()
    event_type = str(ev["event_type"]).strip().lower()
    if not event_id or not order_id or not merchant_id:
        raise ValueError("event_id, order_id, and merchant_id must be non-empty")
    if len(currency) != 3 or not currency.isalpha():
        raise ValueError(f"currency must be a 3-letter ISO code, got {currency!r}")
    if event_type not in VALID_EVENT_TYPES:
        raise ValueError(f"Unsupported event_type {event_type!r}; expected one of {sorted(VALID_EVENT_TYPES)}")
    amount_minor = _ensure_strict_int(ev["amount_minor"], "amount_minor")
    if event_type in {"settled", "cancelled", "refund"} and amount_minor < 0:
        raise ValueError(f"{event_type} amount_minor must be non-negative, got {amount_minor}")
    dt_utc = _parse_event_ts(ev["event_ts"])
    clean: LedgerEvent = {
        "event_id": event_id,
        "order_id": order_id,
        "merchant_id": merchant_id,
        "currency": currency,
        "event_type": event_type,
        "amount_minor": amount_minor,
        "event_ts": dt_utc.isoformat().replace("+00:00", "Z"),
    }
    return clean, dt_utc


def _business_date(dt_utc: datetime, tz_name: str) -> str:
    return dt_utc.astimezone(_resolve_tz(tz_name)).date().isoformat()


def safe_rate(numerator: int, denominator: int) -> float | None:
    """Compute numerator / denominator safely, returning None when denominator == 0."""
    num = _ensure_strict_int(numerator, "numerator")
    den = _ensure_strict_int(denominator, "denominator")
    if den < 0:
        raise ValueError(f"denominator must be non-negative, got {den}")
    if den == 0:
        return None
    return num / den


def _filter_events(
    events: Sequence[LedgerEvent],
    *,
    reporting_tz: str,
    start_date: str | None,
    end_date: str | None,
    merchant_ids: Sequence[str] | None,
    currencies: Sequence[str] | None,
) -> list[tuple[LedgerEvent, datetime, str]]:
    _resolve_tz(reporting_tz)
    merchant_filter = set(merchant_ids) if merchant_ids is not None else None
    currency_filter = {c.strip().upper() for c in currencies} if currencies is not None else None

    filtered: list[tuple[LedgerEvent, datetime, str]] = []
    for raw in events:
        ev, dt_utc = _validate_and_normalize_event(raw)
        bdate = _business_date(dt_utc, reporting_tz)
        if start_date is not None and bdate < start_date:
            continue
        if end_date is not None and bdate > end_date:
            continue
        if merchant_filter is not None and ev["merchant_id"] not in merchant_filter:
            continue
        if currency_filter is not None and ev["currency"] not in currency_filter:
            continue
        filtered.append((ev, dt_utc, bdate))
    return filtered


def _reconcile_currency_slice(currency: str, slice_events: list[LedgerEvent]) -> CurrencyReconciliation:
    gross_order_minor = 0
    duplicate_minor = 0
    cancelled_minor = 0
    settled_minor = 0
    refund_minor = 0
    late_adjustment_minor = 0

    settled_order_count = 0
    duplicate_order_count = 0
    cancelled_order_count = 0
    refund_event_count = 0
    late_adjustment_count = 0

    seen_settled_orders: set[tuple[str, str, str]] = set()
    seen_non_order_event_ids: set[str] = set()

    for ev in slice_events:
        etype = ev["event_type"]
        amt = ev["amount_minor"]
        if etype == "settled":
            gross_order_minor += amt
            order_key = (ev["merchant_id"], ev["order_id"], ev["currency"])
            if order_key in seen_settled_orders:
                duplicate_minor += amt
                duplicate_order_count += 1
            else:
                seen_settled_orders.add(order_key)
                settled_minor += amt
                settled_order_count += 1
        elif etype == "cancelled":
            gross_order_minor += amt
            cancelled_minor += amt
            cancelled_order_count += 1
        elif etype == "refund":
            if ev["event_id"] in seen_non_order_event_ids:
                continue
            seen_non_order_event_ids.add(ev["event_id"])
            refund_minor += amt
            refund_event_count += 1
        elif etype == "late_adjustment":
            if ev["event_id"] in seen_non_order_event_ids:
                continue
            seen_non_order_event_ids.add(ev["event_id"])
            late_adjustment_minor += amt
            late_adjustment_count += 1

    net_settled_minor = settled_minor - refund_minor + late_adjustment_minor
    settled_check = gross_order_minor - duplicate_minor - cancelled_minor
    net_check = settled_check - refund_minor + late_adjustment_minor
    unexplained_residual_minor = (settled_minor - settled_check) + (net_settled_minor - net_check)

    return {
        "currency": currency,
        "gross_order_minor": gross_order_minor,
        "duplicate_minor": duplicate_minor,
        "cancelled_minor": cancelled_minor,
        "settled_minor": settled_minor,
        "refund_minor": refund_minor,
        "late_adjustment_minor": late_adjustment_minor,
        "net_settled_minor": net_settled_minor,
        "unexplained_residual_minor": unexplained_residual_minor,
        "settled_order_count": settled_order_count,
        "duplicate_order_count": duplicate_order_count,
        "cancelled_order_count": cancelled_order_count,
        "refund_event_count": refund_event_count,
        "late_adjustment_count": late_adjustment_count,
        "refund_rate": safe_rate(refund_minor, settled_minor),
        "cancellation_rate": safe_rate(
            cancelled_order_count, settled_order_count + cancelled_order_count
        ),
    }


def reconcile_ledger(
    events: Sequence[LedgerEvent],
    *,
    reporting_tz: str = "Asia/Kuala_Lumpur",
    start_date: str | None = None,
    end_date: str | None = None,
    merchant_ids: Sequence[str] | None = None,
    currencies: Sequence[str] | None = None,
) -> ReconciliationReport:
    """Reconcile merchant payment events per currency in exact integer minor units."""
    filtered = _filter_events(
        events,
        reporting_tz=reporting_tz,
        start_date=start_date,
        end_date=end_date,
        merchant_ids=merchant_ids,
        currencies=currencies,
    )
    grouped: dict[str, list[LedgerEvent]] = {}
    for ev, _dt_utc, _bdate in filtered:
        grouped.setdefault(ev["currency"], []).append(ev)

    by_currency: dict[str, CurrencyReconciliation] = {}
    for curr in sorted(grouped):
        by_currency[curr] = _reconcile_currency_slice(curr, grouped[curr])

    return {
        "reporting_tz": reporting_tz,
        "by_currency": by_currency,
        "total_event_count": len(filtered),
        "unexplained_residual_zero": all(
            rec["unexplained_residual_minor"] == 0 for rec in by_currency.values()
        ),
    }


def explain_cutoff_divergence(
    events: Sequence[LedgerEvent],
    report_date: str,
    *,
    finance_tz: str = "Asia/Kuala_Lumpur",
    product_tz: str = "UTC",
) -> CutoffDivergenceReport:
    """Compare Finance vs Product daily totals and attribute midnight boundary deltas."""
    _resolve_tz(finance_tz)
    _resolve_tz(product_tz)

    finance_report = reconcile_ledger(
        events, reporting_tz=finance_tz, start_date=report_date, end_date=report_date
    )
    product_report = reconcile_ledger(
        events, reporting_tz=product_tz, start_date=report_date, end_date=report_date
    )

    all_currencies = sorted(
        set(finance_report["by_currency"]) | set(product_report["by_currency"])
    )

    # Identify boundary events whose business date equals report_date in exactly one timezone
    normalized = [_validate_and_normalize_event(ev) for ev in events]
    by_currency: dict[str, CutoffCurrencyDelta] = {}

    for curr in all_currencies:
        fin_net = (
            finance_report["by_currency"][curr]["net_settled_minor"]
            if curr in finance_report["by_currency"]
            else 0
        )
        prod_net = (
            product_report["by_currency"][curr]["net_settled_minor"]
            if curr in product_report["by_currency"]
            else 0
        )
        net_delta = fin_net - prod_net

        finance_only_events: list[LedgerEvent] = []
        product_only_events: list[LedgerEvent] = []
        for ev, dt_utc in normalized:
            if ev["currency"] != curr:
                continue
            in_fin = _business_date(dt_utc, finance_tz) == report_date
            in_prod = _business_date(dt_utc, product_tz) == report_date
            if in_fin and not in_prod:
                finance_only_events.append(ev)
            elif in_prod and not in_fin:
                product_only_events.append(ev)

        fin_only_recon = _reconcile_currency_slice(curr, finance_only_events)
        prod_only_recon = _reconcile_currency_slice(curr, product_only_events)
        explained_delta = fin_only_recon["net_settled_minor"] - prod_only_recon["net_settled_minor"]
        unexplained = net_delta - explained_delta

        fin_only_orders = sorted({ev["order_id"] for ev in finance_only_events})
        prod_only_orders = sorted({ev["order_id"] for ev in product_only_events})

        by_currency[curr] = {
            "currency": curr,
            "finance_net_minor": fin_net,
            "product_net_minor": prod_net,
            "net_delta_minor": net_delta,
            "explained_boundary_delta_minor": explained_delta,
            "unexplained_diff_minor": unexplained,
            "finance_only_order_ids": fin_only_orders,
            "product_only_order_ids": prod_only_orders,
        }

    return {
        "report_date": report_date,
        "finance_tz": finance_tz,
        "product_tz": product_tz,
        "by_currency": by_currency,
        "all_explained": all(d["unexplained_diff_minor"] == 0 for d in by_currency.values()),
    }


def build_dashboard_view(
    events: Sequence[LedgerEvent],
    *,
    start_date: str | None = None,
    end_date: str | None = None,
    merchant_ids: Sequence[str] | None = None,
    currencies: Sequence[str] | None = None,
    reporting_tz: str = "Asia/Kuala_Lumpur",
) -> DashboardView:
    """Build an offline dashboard projection reconciling 1:1 with reconcile_ledger."""
    filtered = _filter_events(
        events,
        reporting_tz=reporting_tz,
        start_date=start_date,
        end_date=end_date,
        merchant_ids=merchant_ids,
        currencies=currencies,
    )
    if not filtered:
        return {
            "reporting_tz": reporting_tz,
            "is_empty": True,
            "freshness_ts": None,
            "by_currency": {},
            "daily_trend": [],
            "merchant_breakdown": [],
        }

    report = reconcile_ledger(
        events,
        reporting_tz=reporting_tz,
        start_date=start_date,
        end_date=end_date,
        merchant_ids=merchant_ids,
        currencies=currencies,
    )
    latest_dt = max(dt_utc for _ev, dt_utc, _bdate in filtered)
    freshness_ts = latest_dt.isoformat().replace("+00:00", "Z")

    by_day_curr: dict[tuple[str, str], list[LedgerEvent]] = {}
    by_merch_curr: dict[tuple[str, str], list[LedgerEvent]] = {}
    for ev, _dt_utc, bdate in filtered:
        by_day_curr.setdefault((bdate, ev["currency"]), []).append(ev)
        by_merch_curr.setdefault((ev["merchant_id"], ev["currency"]), []).append(ev)

    daily_trend: list[DailyTrendRow] = []
    for bdate, curr in sorted(by_day_curr):
        rec = _reconcile_currency_slice(curr, by_day_curr[(bdate, curr)])
        daily_trend.append(
            {
                "business_date": bdate,
                "currency": curr,
                "settled_minor": rec["settled_minor"],
                "refund_minor": rec["refund_minor"],
                "late_adjustment_minor": rec["late_adjustment_minor"],
                "net_settled_minor": rec["net_settled_minor"],
                "settled_order_count": rec["settled_order_count"],
            }
        )

    merchant_breakdown: list[MerchantBreakdownRow] = []
    for merch, curr in sorted(by_merch_curr):
        rec = _reconcile_currency_slice(curr, by_merch_curr[(merch, curr)])
        merchant_breakdown.append(
            {
                "merchant_id": merch,
                "currency": curr,
                "settled_minor": rec["settled_minor"],
                "refund_minor": rec["refund_minor"],
                "late_adjustment_minor": rec["late_adjustment_minor"],
                "net_settled_minor": rec["net_settled_minor"],
                "settled_order_count": rec["settled_order_count"],
                "refund_rate": rec["refund_rate"],
            }
        )

    return {
        "reporting_tz": reporting_tz,
        "is_empty": False,
        "freshness_ts": freshness_ts,
        "by_currency": report["by_currency"],
        "daily_trend": daily_trend,
        "merchant_breakdown": merchant_breakdown,
    }


def render_reconciliation_waterfall(
    recon: CurrencyReconciliation,
) -> list[WaterfallStep]:
    """Produce gross -> settled -> net waterfall rows for one currency reconciliation."""
    gross = recon["gross_order_minor"]
    after_dup = gross - recon["duplicate_minor"]
    after_cancel = after_dup - recon["cancelled_minor"]
    after_refund = after_cancel - recon["refund_minor"]
    final_net = after_refund + recon["late_adjustment_minor"]

    return [
        {
            "stage": "gross_orders",
            "label": f"Gross intake orders ({recon['currency']})",
            "delta_minor": gross,
            "running_total_minor": gross,
        },
        {
            "stage": "duplicates",
            "label": "Less duplicate settled retries",
            "delta_minor": -recon["duplicate_minor"],
            "running_total_minor": after_dup,
        },
        {
            "stage": "cancellations",
            "label": "Less excluded cancellations",
            "delta_minor": -recon["cancelled_minor"],
            "running_total_minor": after_cancel,
        },
        {
            "stage": "settled_orders",
            "label": "Settled order subtotal",
            "delta_minor": 0,
            "running_total_minor": recon["settled_minor"],
        },
        {
            "stage": "refunds",
            "label": "Less partial and full refunds",
            "delta_minor": -recon["refund_minor"],
            "running_total_minor": after_refund,
        },
        {
            "stage": "late_adjustments",
            "label": "Plus late settlement adjustments",
            "delta_minor": recon["late_adjustment_minor"],
            "running_total_minor": final_net,
        },
        {
            "stage": "net_settled",
            "label": f"Net settled revenue ({recon['currency']})",
            "delta_minor": 0,
            "running_total_minor": recon["net_settled_minor"],
        },
    ]


def build_stakeholder_brief(
    divergence: CutoffDivergenceReport,
    *,
    incident_window: str,
    owner: str,
    affected_decisions: Sequence[str],
    proposed_fix: str,
) -> StakeholderBrief:
    """Construct a plain-language stakeholder handoff summary from a divergence report."""
    if not incident_window.strip() or not owner.strip() or not proposed_fix.strip():
        raise ValueError("incident_window, owner, and proposed_fix must be non-empty")
    decisions = [d.strip() for d in affected_decisions if d.strip()]
    if not decisions:
        raise ValueError("affected_decisions must contain at least one affected decision")

    currency_summaries: dict[str, str] = {}
    reproducible_orders: set[str] = set()
    for curr, delta in sorted(divergence["by_currency"].items()):
        currency_summaries[curr] = (
            f"{curr}: Finance ({divergence['finance_tz']})={delta['finance_net_minor']} minor vs "
            f"Product ({divergence['product_tz']})={delta['product_net_minor']} minor "
            f"(delta={delta['net_delta_minor']:+d}, unexplained={delta['unexplained_diff_minor']})"
        )
        reproducible_orders.update(delta["finance_only_order_ids"])
        reproducible_orders.update(delta["product_only_order_ids"])

    headline = (
        f"Cutoff reconciliation for {divergence['report_date']}: "
        f"{divergence['finance_tz']} vs {divergence['product_tz']} "
        f"({'fully explained' if divergence['all_explained'] else 'unexplained residual detected'})"
    )
    return {
        "headline": headline,
        "incident_window": incident_window.strip(),
        "owner": owner.strip(),
        "finance_tz": divergence["finance_tz"],
        "product_tz": divergence["product_tz"],
        "affected_decisions": decisions,
        "proposed_fix": proposed_fix.strip(),
        "currency_summaries": currency_summaries,
        "reproducible_order_ids": sorted(reproducible_orders),
    }
