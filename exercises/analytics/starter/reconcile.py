"""C2 Business Analytics & Revenue Reconciliation Katas (Starter Stubs).

Pure Python 3.12 standard library only (zero external packages, 100% offline).
Implement each function in ``.practice/reconcile.py`` while preserving all
public contracts and integer minor-unit precision.
"""

from __future__ import annotations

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


def safe_rate(numerator: int, denominator: int) -> float | None:
    """Compute numerator / denominator safely, returning None when denominator == 0."""
    raise NotImplementedError("Implement safe_rate in .practice/reconcile.py")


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
    raise NotImplementedError("Implement reconcile_ledger in .practice/reconcile.py")


def explain_cutoff_divergence(
    events: Sequence[LedgerEvent],
    report_date: str,
    *,
    finance_tz: str = "Asia/Kuala_Lumpur",
    product_tz: str = "UTC",
) -> CutoffDivergenceReport:
    """Compare Finance vs Product daily totals and attribute midnight boundary deltas."""
    raise NotImplementedError("Implement explain_cutoff_divergence in .practice/reconcile.py")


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
    raise NotImplementedError("Implement build_dashboard_view in .practice/reconcile.py")


def render_reconciliation_waterfall(
    recon: CurrencyReconciliation,
) -> list[WaterfallStep]:
    """Produce gross -> settled -> net waterfall rows for one currency reconciliation."""
    raise NotImplementedError("Implement render_reconciliation_waterfall in .practice/reconcile.py")


def build_stakeholder_brief(
    divergence: CutoffDivergenceReport,
    *,
    incident_window: str,
    owner: str,
    affected_decisions: Sequence[str],
    proposed_fix: str,
) -> StakeholderBrief:
    """Construct a plain-language stakeholder handoff summary from a divergence report."""
    raise NotImplementedError("Implement build_stakeholder_brief in .practice/reconcile.py")
