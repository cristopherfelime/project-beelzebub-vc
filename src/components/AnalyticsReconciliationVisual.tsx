import { useMemo, useState } from 'react';
import {
  formatMinorUnits,
  reconcileMerchantLedger,
  SYNTHETIC_MERCHANT_LEDGER,
  type MerchantCurrency,
} from '../engines/analyticsReconciliationEngine';

export function AnalyticsReconciliationVisual() {
  const [dateFilter, setDateFilter] = useState<'all' | '2026-05-01' | '2026-05-02'>('2026-05-01');
  const [merchantFilter, setMerchantFilter] = useState<'all' | 'm-kuala' | 'm-marina'>('all');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | MerchantCurrency>('all');
  const [cutoffMode, setCutoffMode] = useState<'local-my' | 'utc'>('local-my');
  const [includeLate, setIncludeLate] = useState<boolean>(true);

  const result = useMemo(
    () =>
      reconcileMerchantLedger(SYNTHETIC_MERCHANT_LEDGER, {
        date: dateFilter,
        merchantId: merchantFilter,
        currency: currencyFilter,
        cutoffMode,
        includeLateCorrections: includeLate,
      }),
    [dateFilter, merchantFilter, currencyFilter, cutoffMode, includeLate],
  );

  const handleReset = () => {
    setDateFilter('2026-05-01');
    setMerchantFilter('all');
    setCurrencyFilter('all');
    setCutoffMode('local-my');
    setIncludeLate(true);
  };

  return (
    <div className="panel stack" aria-label="Offline multi-currency merchant reconciliation dashboard">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">Merchant Payments Reconciliation Dashboard (Offline)</h3>
          <p className="panel-subtitle">
            Freshness: 2026-05-02T04:00:00Z · Exact integer minor units · Currencies strictly isolated (never summed across MYR + SGD).
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleReset}>
          Reset Filters
        </button>
      </div>

      <div className="row-wrap">
        <label style={{ fontSize: 12.5 }}>
          Business Date{' '}
          <select
            className="input"
            aria-label="Filter by business date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | '2026-05-01' | '2026-05-02')}
          >
            <option value="all">All dates</option>
            <option value="2026-05-01">2026-05-01</option>
            <option value="2026-05-02">2026-05-02</option>
          </select>
        </label>
        <label style={{ fontSize: 12.5 }}>
          Merchant{' '}
          <select
            className="input"
            aria-label="Filter by merchant"
            value={merchantFilter}
            onChange={(e) => setMerchantFilter(e.target.value as 'all' | 'm-kuala' | 'm-marina')}
          >
            <option value="all">All merchants</option>
            <option value="m-kuala">Kuala Coffee Roasters (MYR)</option>
            <option value="m-marina">Marina Tea House (SGD)</option>
          </select>
        </label>
        <label style={{ fontSize: 12.5 }}>
          Currency{' '}
          <select
            className="input"
            aria-label="Filter by currency"
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as 'all' | MerchantCurrency)}
          >
            <option value="all">All (isolated per currency)</option>
            <option value="MYR">MYR only</option>
            <option value="SGD">SGD only</option>
          </select>
        </label>
        <label style={{ fontSize: 12.5 }}>
          Cutoff Timezone{' '}
          <select
            className="input"
            aria-label="Reporting timezone cutoff"
            value={cutoffMode}
            onChange={(e) => setCutoffMode(e.target.value as 'local-my' | 'utc')}
          >
            <option value="local-my">Finance: Asia/Kuala_Lumpur (+08:00)</option>
            <option value="utc">Product: UTC (+00:00)</option>
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
          <input
            type="checkbox"
            checked={includeLate}
            onChange={(e) => setIncludeLate(e.target.checked)}
          />
          <span>Include late adjustments</span>
        </label>
      </div>

      {result.byCurrency.length === 0 ? (
        <div className="callout callout-warn" role="status">
          <strong>Empty State:</strong> 0 ledger events match the selected filters (date={dateFilter},
          merchant={merchantFilter}, currency={currencyFilter}). No monetary totals fabricated.
        </div>
      ) : (
        <div className="grid-2">
          {result.byCurrency.map((summary) => {
            const maxBar = Math.max(1, summary.grossRawOrdersMinor, summary.settledGrossMinor, Math.abs(summary.netSettledMinor));
            const bars = [
              { label: 'Gross Raw Orders', minor: summary.grossRawOrdersMinor, tone: 'var(--warn)' },
              { label: 'Settled Gross', minor: summary.settledGrossMinor, tone: 'var(--accent)' },
              { label: 'Net Settled', minor: summary.netSettledMinor, tone: 'var(--ok)' },
            ];
            return (
              <article key={summary.currency} className="git-action-group stack" style={{ gap: 8 }}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>{summary.currency} Reconciliation Waterfall</strong>
                  <span className="badge badge-ok mono">
                    Net: {formatMinorUnits(summary.netSettledMinor, summary.currency)} ({summary.netSettledMinor} minor)
                  </span>
                </div>
                <div className="stack" style={{ gap: 6 }}>
                  {bars.map((bar) => (
                    <div key={bar.label}>
                      <div className="row-wrap" style={{ justifyContent: 'space-between', fontSize: 12 }}>
                        <span>{bar.label}</span>
                        <span className="mono">{formatMinorUnits(bar.minor, summary.currency)} ({bar.minor})</span>
                      </div>
                      <div
                        style={{
                          height: 10,
                          background: 'var(--bg-code)',
                          borderRadius: 4,
                          overflow: 'hidden',
                        }}
                        aria-hidden="true"
                      >
                        <div
                          style={{
                            width: `${Math.max(2, Math.round((Math.abs(bar.minor) / maxBar) * 100))}%`,
                            height: '100%',
                            background: bar.tone,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Duplicates excluded: <code className="mono">{summary.duplicateExcludedMinor}</code> ·
                  Cancelled excluded: <code className="mono">{summary.cancelledExcludedMinor}</code> ·
                  Refunds: <code className="mono">-{summary.refundsMinor}</code> ·
                  Late adj: <code className="mono">{summary.lateAdjustmentMinor}</code>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {result.residualExplanation.length > 0 && (
        <div className="callout" aria-live="polite" style={{ fontSize: 12.5 }}>
          <strong>Control Total Audit (Residual Unexplained = 0):</strong>
          <ul className="lesson-bullets" style={{ marginTop: 4, marginBottom: 0 }}>
            {result.residualExplanation.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {result.filteredEvents.length > 0 && (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Event ID</th>
                <th>Merchant</th>
                <th>Currency</th>
                <th>Type</th>
                <th>Status</th>
                <th>Minor Units</th>
                <th>Local Date (+08)</th>
                <th>UTC Date</th>
              </tr>
            </thead>
            <tbody>
              {result.filteredEvents.map((ev, idx) => (
                <tr key={`${ev.eventId}-${idx}`}>
                  <td className="mono" style={{ fontSize: 12 }}>{ev.eventId}</td>
                  <td>{ev.merchantName}</td>
                  <td className="mono">{ev.currency}</td>
                  <td>{ev.eventType}</td>
                  <td>{ev.status}</td>
                  <td className="mono">{ev.amountMinor}</td>
                  <td className="mono">{ev.localBusinessDate}</td>
                  <td className="mono">{ev.utcBusinessDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
