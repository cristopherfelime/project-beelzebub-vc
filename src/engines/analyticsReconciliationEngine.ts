/**
 * Pure Node-safe Multi-Currency Business Analytics & Reconciliation Engine (C2).
 * Implements the synthetic merchant payments case shared with cap-01.
 * Never sums unlike currencies into a single monetary total; uses integer minor units exclusively.
 */

export type MerchantCurrency = 'MYR' | 'SGD';

export type LedgerEventType = 'ORDER' | 'REFUND' | 'LATE_ADJUSTMENT';

export type LedgerEventStatus = 'SETTLED' | 'CANCELLED' | 'PENDING';

export interface MerchantLedgerEvent {
  eventId: string;
  merchantId: string;
  merchantName: string;
  currency: MerchantCurrency;
  eventType: LedgerEventType;
  status: LedgerEventStatus;
  /** Exact integer minor units (e.g., sen/cents). Never float! */
  amountMinor: number;
  /** ISO-8601 UTC timestamp. */
  occurredAtUtc: string;
  /** Local business date in Asia/Kuala_Lumpur (+08:00). */
  localBusinessDate: string;
  /** UTC business date for demonstrating Finance vs Product cutoff divergence. */
  utcBusinessDate: string;
  isLateCorrection?: boolean;
}

/**
 * Authoritative C2 synthetic dataset matching AGENTS/ASTRA_PLANS/03_PRACTICE.md:
 * - MYR merchant m-kuala: two settled orders (10,000 + 5,000), a duplicate of 5,000,
 *   a partial refund of 2,000, and one excluded cancellation (3,500) -> net settled = 13,000!
 * - Plus a late correction (-500) and a local-midnight boundary order (2026-05-01T16:30:00Z = 2026-05-02 00:30 +08:00).
 * - Plus SGD merchant m-marina kept strictly separate from MYR totals.
 */
export const SYNTHETIC_MERCHANT_LEDGER: readonly MerchantLedgerEvent[] = [
  {
    eventId: 'evt-myr-001',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'ORDER',
    status: 'SETTLED',
    amountMinor: 10000,
    occurredAtUtc: '2026-05-01T02:15:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  {
    eventId: 'evt-myr-002',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'ORDER',
    status: 'SETTLED',
    amountMinor: 5000,
    occurredAtUtc: '2026-05-01T04:00:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  // Exact duplicate replay of evt-myr-002
  {
    eventId: 'evt-myr-002',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'ORDER',
    status: 'SETTLED',
    amountMinor: 5000,
    occurredAtUtc: '2026-05-01T04:00:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  {
    eventId: 'evt-myr-003',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'REFUND',
    status: 'SETTLED',
    amountMinor: 2000,
    occurredAtUtc: '2026-05-01T06:30:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  {
    eventId: 'evt-myr-004',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'ORDER',
    status: 'CANCELLED',
    amountMinor: 3500,
    occurredAtUtc: '2026-05-01T08:10:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  // Local-midnight boundary case: 16:30Z on May 1 is 00:30+08 on May 2!
  {
    eventId: 'evt-myr-005',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'ORDER',
    status: 'SETTLED',
    amountMinor: 4000,
    occurredAtUtc: '2026-05-01T16:30:00Z',
    localBusinessDate: '2026-05-02',
    utcBusinessDate: '2026-05-01',
  },
  // Separate late settlement correction on May 2
  {
    eventId: 'evt-myr-006',
    merchantId: 'm-kuala',
    merchantName: 'Kuala Coffee Roasters',
    currency: 'MYR',
    eventType: 'LATE_ADJUSTMENT',
    status: 'SETTLED',
    amountMinor: -500,
    occurredAtUtc: '2026-05-02T03:00:00Z',
    localBusinessDate: '2026-05-02',
    utcBusinessDate: '2026-05-02',
    isLateCorrection: true,
  },
  // Second currency (SGD) - MUST NEVER BE ADDED TO MYR
  {
    eventId: 'evt-sgd-001',
    merchantId: 'm-marina',
    merchantName: 'Marina Tea House',
    currency: 'SGD',
    eventType: 'ORDER',
    status: 'SETTLED',
    amountMinor: 8000,
    occurredAtUtc: '2026-05-01T05:00:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  {
    eventId: 'evt-sgd-002',
    merchantId: 'm-marina',
    merchantName: 'Marina Tea House',
    currency: 'SGD',
    eventType: 'REFUND',
    status: 'SETTLED',
    amountMinor: 1200,
    occurredAtUtc: '2026-05-01T07:00:00Z',
    localBusinessDate: '2026-05-01',
    utcBusinessDate: '2026-05-01',
  },
  {
    eventId: 'evt-sgd-003',
    merchantId: 'm-marina',
    merchantName: 'Marina Tea House',
    currency: 'SGD',
    eventType: 'ORDER',
    status: 'SETTLED',
    amountMinor: 6000,
    occurredAtUtc: '2026-05-02T02:00:00Z',
    localBusinessDate: '2026-05-02',
    utcBusinessDate: '2026-05-02',
  },
];

export interface ReconciliationFilter {
  date?: string | 'all';
  merchantId?: string | 'all';
  currency?: MerchantCurrency | 'all';
  cutoffMode?: 'local-my' | 'utc';
  includeLateCorrections?: boolean;
}

export interface CurrencyReconciliationSummary {
  currency: MerchantCurrency;
  rawRowsCount: number;
  dedupedRowsCount: number;
  grossRawOrdersMinor: number;
  duplicateExcludedMinor: number;
  cancelledExcludedMinor: number;
  settledGrossMinor: number;
  refundsMinor: number;
  lateAdjustmentMinor: number;
  netSettledMinor: number;
}

export interface LedgerReconciliationResult {
  byCurrency: CurrencyReconciliationSummary[];
  filteredEvents: MerchantLedgerEvent[];
  residualExplanation: string[];
}

export function formatMinorUnits(amountMinor: number, currency: MerchantCurrency): string {
  const sign = amountMinor < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(amountMinor));
  const major = Math.floor(abs / 100);
  const minor = abs % 100;
  return `${currency} ${sign}${major.toLocaleString('en-US')}.${String(minor).padStart(2, '0')}`;
}

export function reconcileMerchantLedger(
  events: readonly MerchantLedgerEvent[],
  filter: ReconciliationFilter = {},
): LedgerReconciliationResult {
  const cutoffMode = filter.cutoffMode ?? 'local-my';
  const includeLate = filter.includeLateCorrections ?? true;

  const matched = events.filter((ev) => {
    const bizDate = cutoffMode === 'local-my' ? ev.localBusinessDate : ev.utcBusinessDate;
    if (filter.date && filter.date !== 'all' && bizDate !== filter.date) {
      return false;
    }
    if (filter.merchantId && filter.merchantId !== 'all' && ev.merchantId !== filter.merchantId) {
      return false;
    }
    if (filter.currency && filter.currency !== 'all' && ev.currency !== filter.currency) {
      return false;
    }
    if (!includeLate && ev.isLateCorrection) {
      return false;
    }
    return true;
  });

  const byCurMap = new Map<MerchantCurrency, MerchantLedgerEvent[]>();
  for (const ev of matched) {
    const arr = byCurMap.get(ev.currency) ?? [];
    arr.push(ev);
    byCurMap.set(ev.currency, arr);
  }

  const currencies = Array.from(byCurMap.keys()).sort();
  const byCurrency: CurrencyReconciliationSummary[] = [];
  const residualExplanation: string[] = [];

  for (const currency of currencies) {
    const curEvents = byCurMap.get(currency) ?? [];
    const seenEventIds = new Set<string>();
    let grossRawOrdersMinor = 0;
    let duplicateExcludedMinor = 0;
    let cancelledExcludedMinor = 0;
    let settledGrossMinor = 0;
    let refundsMinor = 0;
    let lateAdjustmentMinor = 0;
    let dedupedRowsCount = 0;

    for (const ev of curEvents) {
      if (ev.eventType === 'ORDER') {
        grossRawOrdersMinor += ev.amountMinor;
      }
      if (seenEventIds.has(ev.eventId)) {
        if (ev.eventType === 'ORDER') {
          duplicateExcludedMinor += ev.amountMinor;
        }
        continue;
      }
      seenEventIds.add(ev.eventId);
      dedupedRowsCount += 1;

      if (ev.status === 'CANCELLED') {
        cancelledExcludedMinor += ev.amountMinor;
        continue;
      }
      if (ev.status !== 'SETTLED') {
        continue;
      }
      if (ev.eventType === 'ORDER') {
        settledGrossMinor += ev.amountMinor;
      } else if (ev.eventType === 'REFUND') {
        refundsMinor += ev.amountMinor;
      } else if (ev.eventType === 'LATE_ADJUSTMENT') {
        lateAdjustmentMinor += ev.amountMinor;
      }
    }

    const netSettledMinor = settledGrossMinor - refundsMinor + lateAdjustmentMinor;
    byCurrency.push({
      currency,
      rawRowsCount: curEvents.length,
      dedupedRowsCount,
      grossRawOrdersMinor,
      duplicateExcludedMinor,
      cancelledExcludedMinor,
      settledGrossMinor,
      refundsMinor,
      lateAdjustmentMinor,
      netSettledMinor,
    });

    residualExplanation.push(
      `${currency}: raw orders ${grossRawOrdersMinor} - duplicates ${duplicateExcludedMinor} - cancelled ${cancelledExcludedMinor} = settled ${settledGrossMinor}; minus refunds ${refundsMinor} + late adj ${lateAdjustmentMinor} = net ${netSettledMinor} minor units.`,
    );
  }

  return {
    byCurrency,
    filteredEvents: matched,
    residualExplanation,
  };
}
