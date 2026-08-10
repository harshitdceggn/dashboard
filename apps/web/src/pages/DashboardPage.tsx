import { Fragment, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { ChevronDown, ChevronUp, Download, RefreshCw } from 'lucide-react';
import { DIGITAL_PAYMENT_METHODS } from '@payflow/shared';
import type { AdoptionMtdResponse, DashboardMetrics, Transaction, TransactionFilters } from '@payflow/shared';
import { useAdoptionMtdQuery, useDashboardStats, useTransactionsQuery } from '../hooks/useTransactions';
import { exportUrl } from '../api/transactions';
import KpiInfoTooltip from '../components/KpiInfoTooltip';
import { formatAmount } from '../utils/format';

const PAYMENT_METHODS = ['Airtel Pay', 'MTN Money', 'Flexi Pay', 'Cash'];

function getTxnReason(t: Transaction): string {
  if (t.status === 'PENDING' && t.pendingReason) return t.pendingReason;
  if (t.status === 'FAILED' && t.responseMsg) return t.responseMsg;
  return '';
}

function getDeltaStr(curr: number, prev: number, inverted = false) {
  const diff = curr - prev;
  const isGood = inverted ? diff < 0 : diff > 0;
  const color = isGood ? 'delta-positive' : diff === 0 ? 'delta-neutral' : 'delta-negative';
  const sign = diff > 0 ? '↑' : diff < 0 ? '↓' : '';
  return (
    <div className={`kpi-delta ${color}`}>
      {sign} {Math.abs(diff).toFixed(1)} vs prev
    </div>
  );
}

function getDeltaAmountStr(curr: number, prev: number) {
  const diff = curr - prev;
  const color = diff > 0 ? 'delta-positive' : diff === 0 ? 'delta-neutral' : 'delta-negative';
  const sign = diff > 0 ? '↑' : diff < 0 ? '↓' : '';
  return (
    <div className={`kpi-delta ${color}`}>
      {sign} {Math.abs(diff).toLocaleString()} vs prev
    </div>
  );
}

function methodRows(metrics: DashboardMetrics | undefined, pick: (m: DashboardMetrics['byPaymentMethod'][number]) => string) {
  if (!metrics) return [];
  return metrics.byPaymentMethod.map((m) => ({ method: m.paymentMethod, value: pick(m) }));
}

function adoptionShareRows(adoptionMtd: AdoptionMtdResponse | undefined) {
  if (!adoptionMtd || adoptionMtd.mtdSampleSize === 0) return [];
  const digital = new Set<string>(DIGITAL_PAYMENT_METHODS);
  return adoptionMtd.mtdByPaymentMethod.map((m) => ({
    method: digital.has(m.paymentMethod) ? m.paymentMethod : `${m.paymentMethod} (non-digital)`,
    value: `${m.sharePct.toFixed(1)}% of MTD volume`,
  }));
}

function getMtdChangeStr(changePts: number) {
  const color = changePts > 0 ? 'delta-positive' : changePts === 0 ? 'delta-neutral' : 'delta-negative';
  const sign = changePts > 0 ? '↑' : changePts < 0 ? '↓' : '';
  return (
    <div className={`kpi-delta ${color}`}>
      {sign} {Math.abs(changePts).toFixed(1)} pts vs LMTD
    </div>
  );
}

interface DashboardPageProps {
  filters: TransactionFilters;
  setFilters: Dispatch<SetStateAction<TransactionFilters>>;
  liveNewCount: number;
  onLiveConsumed: () => void;
}

interface ColumnFilters {
  employeeId: string;
  outletErpId: string;
  txnId: string;
  paymentMethod: string;
  reason: string;
  status: string;
}

export default function DashboardPage({ filters, liveNewCount, onLiveConsumed }: DashboardPageProps) {
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>({
    employeeId: '',
    outletErpId: '',
    txnId: '',
    paymentMethod: 'all',
    reason: '',
    status: 'all',
  });

  const statsQuery = useDashboardStats(filters);
  const adoptionMtdQuery = useAdoptionMtdQuery(filters);

  const mergedFilters = useMemo(
    () => ({
      ...filters,
      paymentMethod: columnFilters.paymentMethod !== 'all' ? columnFilters.paymentMethod : filters.paymentMethod,
      status: columnFilters.status !== 'all' ? columnFilters.status : filters.status,
      employeeId: columnFilters.employeeId || undefined,
      outletErpId: columnFilters.outletErpId || undefined,
      txnId: columnFilters.txnId || undefined,
      reason: columnFilters.reason || undefined,
    }),
    [filters, columnFilters]
  );

  const listQuery = useTransactionsQuery(mergedFilters);

  // Any change to the effective query resets pagination back to page 0 -
  // continuing to page N of a now-different result set would show
  // confusing, unrelated rows.
  useEffect(() => {
    setPageIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(mergedFilters)]);

  const pages = listQuery.data?.pages ?? [];
  const currentPage = pages[pageIndex];
  const currentData = currentPage?.items ?? [];

  const handleColumnFilter = (key: keyof ColumnFilters, value: string) => {
    setColumnFilters((prev) => ({ ...prev, [key]: value }));
  };

  const goNext = async () => {
    if (pageIndex + 1 < pages.length) {
      setPageIndex((p) => p + 1);
      return;
    }
    if (listQuery.hasNextPage) {
      await listQuery.fetchNextPage();
      setPageIndex((p) => p + 1);
    }
  };
  const goPrev = () => setPageIndex((p) => Math.max(0, p - 1));

  const handleRefreshLive = () => {
    listQuery.refetch();
    statsQuery.refetch();
    onLiveConsumed();
    setPageIndex(0);
  };

  const metrics = statsQuery.data?.current;
  const prevMetrics = statsQuery.data?.previous;
  const adoptionMtd = adoptionMtdQuery.data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', height: '100%' }}>
      {liveNewCount > 0 && (
        <button
          onClick={handleRefreshLive}
          className="card"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            padding: '0.6rem',
            background: 'var(--info-bg)',
            color: 'var(--info)',
            border: 'none',
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: '0.875rem',
          }}
        >
          <RefreshCw size={14} /> {liveNewCount} new live transaction{liveNewCount !== 1 ? 's' : ''} — click to refresh
        </button>
      )}

      {/* Top KPIs */}
      <div className="grid-cols-4">
        <div className="card">
          <div className="card-title text-muted">
            Overall Failure Rate
            <KpiInfoTooltip title="Failure Rate by Mode of Payment" valueLabel="Fail Rate" rows={methodRows(metrics, (m) => `${m.failRate.toFixed(1)}%`)} />
          </div>
          <div className="kpi-value text-danger">{metrics ? metrics.failRate.toFixed(1) : '—'}%</div>
          {metrics && prevMetrics && getDeltaStr(metrics.failRate, prevMetrics.failRate, true)}
        </div>
        <div className="card">
          <div className="card-title text-muted">
            First-Attempt Success Rate
            <KpiInfoTooltip
              title="First-Attempt Success Rate by Mode of Payment"
              valueLabel="Rate"
              rows={methodRows(metrics, (m) => `${m.firstAttemptSuccessRate.toFixed(1)}%`)}
            />
          </div>
          <div className="kpi-value text-success">{metrics ? metrics.firstAttemptSuccessRate.toFixed(1) : '—'}%</div>
          {metrics && prevMetrics && getDeltaStr(metrics.firstAttemptSuccessRate, prevMetrics.firstAttemptSuccessRate, false)}
        </div>
        <div className="card">
          <div className="card-title text-muted">
            Adoption Rate
            <KpiInfoTooltip title="Share of Volume by Mode of Payment (MTD)" valueLabel="Share" rows={adoptionShareRows(adoptionMtd)} />
          </div>
          <div className="kpi-value text-info">{adoptionMtd ? adoptionMtd.mtdAdoptionRate.toFixed(1) : '—'}%</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
            MTD{adoptionMtd ? ` (${adoptionMtd.mtdLabel})` : ''}
          </div>
          {adoptionMtd && adoptionMtd.mtdSampleSize > 0 && adoptionMtd.lmtdSampleSize > 0 ? (
            <>
              {getMtdChangeStr(adoptionMtd.changePts)}
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                LMTD {adoptionMtd.lmtdAdoptionRate.toFixed(1)}% ({adoptionMtd.lmtdLabel})
              </div>
            </>
          ) : (
            adoptionMtd && <div className="kpi-delta delta-neutral">No LMTD data yet</div>
          )}
        </div>
        <div className="card">
          <div className="card-title text-muted">
            Total Amount Collected
            <KpiInfoTooltip
              title="Amount Collected by Mode of Payment"
              valueLabel="Amount"
              rows={methodRows(metrics, (m) => formatAmount(m.totalAmountCollected, m.currency))}
            />
          </div>
          <div className="kpi-value text-success" style={{ fontSize: '1.5rem' }}>
            {metrics ? formatAmount(metrics.totalAmountCollected, metrics.currency) : '—'}
          </div>
          {metrics && prevMetrics && getDeltaAmountStr(metrics.totalAmountCollected, prevMetrics.totalAmountCollected)}
        </div>
      </div>

      {/* Transaction Status KPIs */}
      <div className="grid-cols-4">
        <div className="card" style={{ padding: '1rem' }}>
          <div className="card-title text-muted" style={{ fontSize: '0.875rem' }}>
            Total Transactions
            <KpiInfoTooltip title="Total Transactions by Mode of Payment" valueLabel="Count" rows={methodRows(metrics, (m) => m.totalCount.toLocaleString())} />
          </div>
          <div className="kpi-value" style={{ fontSize: '1.5rem' }}>{(metrics?.totalCount ?? 0).toLocaleString()}</div>
        </div>
        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid var(--success)' }}>
          <div className="card-title text-muted" style={{ fontSize: '0.875rem' }}>
            Successful
            <KpiInfoTooltip title="Successful by Mode of Payment" valueLabel="Count" rows={methodRows(metrics, (m) => m.successCount.toLocaleString())} />
          </div>
          <div className="kpi-value text-success" style={{ fontSize: '1.5rem' }}>{(metrics?.successCount ?? 0).toLocaleString()}</div>
        </div>
        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid var(--danger)' }}>
          <div className="card-title text-muted" style={{ fontSize: '0.875rem' }}>
            Failed
            <KpiInfoTooltip title="Failed by Mode of Payment" valueLabel="Count" rows={methodRows(metrics, (m) => m.failedCount.toLocaleString())} />
          </div>
          <div className="kpi-value text-danger" style={{ fontSize: '1.5rem' }}>{(metrics?.failedCount ?? 0).toLocaleString()}</div>
        </div>
        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid var(--warning)' }}>
          <div className="card-title text-muted" style={{ fontSize: '0.875rem' }}>
            Pending
            <KpiInfoTooltip title="Pending by Mode of Payment" valueLabel="Count" rows={methodRows(metrics, (m) => m.pendingCount.toLocaleString())} />
          </div>
          <div className="kpi-value text-warning" style={{ fontSize: '1.5rem' }}>{(metrics?.pendingCount ?? 0).toLocaleString()}</div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '600px' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="text-muted" style={{ fontSize: '0.875rem' }}>
            {listQuery.isLoading ? 'Loading…' : `Page ${pageIndex + 1} · ${currentData.length} records shown`}
          </span>
          <a className="btn btn-outline" href={exportUrl(mergedFilters)} target="_blank" rel="noreferrer">
            <Download size={16} /> Export CSV
          </a>
        </div>

        <div className="table-wrapper" style={{ flex: 1, overflowY: 'auto' }}>
          <table>
            <thead style={{ position: 'sticky', top: 0, backgroundColor: 'var(--panel-bg)', zIndex: 10 }}>
              <tr>
                <th style={{ width: '40px' }}></th>
                <th>Employee ID</th>
                <th>Outlet ERP ID</th>
                <th>Mode of Payment</th>
                <th>Status</th>
                <th>Txn ID</th>
                <th>Amount</th>
                <th>Reason</th>
                <th>Timestamp</th>
              </tr>
              <tr className="column-filter-row">
                <th></th>
                <th>
                  <input type="text" className="column-filter-input" placeholder="Filter..." value={columnFilters.employeeId} onChange={(e) => handleColumnFilter('employeeId', e.target.value)} />
                </th>
                <th>
                  <input type="text" className="column-filter-input" placeholder="Filter..." value={columnFilters.outletErpId} onChange={(e) => handleColumnFilter('outletErpId', e.target.value)} />
                </th>
                <th>
                  <select className="column-filter-input" value={columnFilters.paymentMethod} onChange={(e) => handleColumnFilter('paymentMethod', e.target.value)}>
                    <option value="all">All Modes</option>
                    {PAYMENT_METHODS.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </th>
                <th>
                  <select className="column-filter-input" value={columnFilters.status} onChange={(e) => handleColumnFilter('status', e.target.value)}>
                    <option value="all">All</option>
                    <option value="SUCCESS">Success</option>
                    <option value="FAILED">Failed</option>
                    <option value="PENDING">Pending</option>
                  </select>
                </th>
                <th>
                  <input type="text" className="column-filter-input" placeholder="Filter..." value={columnFilters.txnId} onChange={(e) => handleColumnFilter('txnId', e.target.value)} />
                </th>
                <th></th>
                <th>
                  <input type="text" className="column-filter-input" placeholder="Filter..." value={columnFilters.reason} onChange={(e) => handleColumnFilter('reason', e.target.value)} />
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {currentData.map((t) => {
                const isExpanded = expandedRow === t.id;
                return (
                  <Fragment key={t.id}>
                    <tr style={{ backgroundColor: isExpanded ? 'var(--primary-light)' : 'transparent' }}>
                      <td>
                        <button
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                          onClick={() => setExpandedRow(isExpanded ? null : t.id)}
                        >
                          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>
                      </td>
                      <td>{t.employeeId}</td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{t.outletErpId || '—'}</td>
                      <td>{t.paymentMethod}</td>
                      <td>
                        <span className={`badge badge-${t.status === 'SUCCESS' ? 'success' : t.status === 'FAILED' ? 'danger' : 'warning'}`}>{t.status}</span>
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>{t.id}</td>
                      <td>{t.amount.toLocaleString()} {t.currency}</td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{getTxnReason(t) || '—'}</td>
                      <td>{new Date(t.timestamp).toLocaleString()}</td>
                    </tr>
                    {isExpanded && (
                      <tr>
                        <td colSpan={9} style={{ padding: 0 }}>
                          <div style={{ padding: '1rem 3rem', backgroundColor: '#1e293b', color: '#cbd5e1', fontSize: '0.8rem', fontFamily: 'monospace', overflowX: 'auto' }}>
                            <pre>{JSON.stringify(t, null, 2)}</pre>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!listQuery.isLoading && currentData.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '2rem' }} className="text-muted">
                    No transactions found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between mt-4" style={{ padding: '1rem 0 0', borderTop: '1px solid var(--border-color)' }}>
          <div className="text-muted" style={{ fontSize: '0.875rem' }}>
            Page {pageIndex + 1}
          </div>
          <div className="flex gap-2">
            <button className="btn btn-outline" disabled={pageIndex === 0} onClick={goPrev}>Previous</button>
            <button className="btn btn-outline" disabled={!listQuery.hasNextPage && pageIndex + 1 >= pages.length} onClick={goNext}>Next</button>
          </div>
        </div>
      </div>
    </div>
  );
}
