import { useMemo, useState } from 'react';
import {
  BarChart, Bar, PieChart, Pie, Cell, ComposedChart,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LineChart, Line,
} from 'recharts';
import { format, parseISO } from 'date-fns';
import type { TransactionFilters } from '@payflow/shared';
import { useAnalyticsQuery, useUserCollectionsQuery } from '../hooks/useTransactions';
import { formatAmount, formatCompactAmount } from '../utils/format';
import MethodBadge from '../components/MethodBadge';
import CollapsibleSection from '../components/CollapsibleSection';

const METHOD_ORDER = ['Airtel Pay', 'MTN Money', 'Flexi Pay', 'Cash'] as const;

const COLORS = {
  success: '#10b981',
  danger: '#ef4444',
  warning: '#f59e0b',
  info: '#3b82f6',
  'Airtel Pay': '#ef4444',
  'MTN Money': '#f59e0b',
  'Flexi Pay': '#3b82f6',
  Cash: '#14b8a6',
  USER: '#8b5cf6',
  SYSTEM: '#ec4899',
} as const;

const ERROR_TYPE_COLORS: Record<string, string> = {
  'System Errors': '#8b5cf6',
  'Airtel Pay': '#ef4444',
  'MTN Money': '#f59e0b',
  'Flexi Pay': '#3b82f6',
  Cash: '#14b8a6',
};

export default function AnalyticsPage({ filters }: { filters: TransactionFilters }) {
  const { data, isLoading } = useAnalyticsQuery(filters);

  const [employeeSearch, setEmployeeSearch] = useState('');
  const [userSort, setUserSort] = useState<'asc' | 'desc'>('desc');
  const [userModeFilter, setUserModeFilter] = useState('all');
  const userFilters = useMemo(
    () => ({
      ...filters,
      employeeId: employeeSearch || undefined,
      paymentMethod: userModeFilter !== 'all' ? userModeFilter : filters.paymentMethod,
    }),
    [filters, employeeSearch, userModeFilter]
  );
  const { data: userData, isFetching: usersFetching } = useUserCollectionsQuery(userFilters, userSort);

  const volumeTrendData = useMemo(
    () =>
      (data?.volumeTrend ?? []).map((p) => {
        const time = format(parseISO(p.bucket), filters.dateStart === filters.dateEnd ? 'HH:00' : 'MMM dd');
        const byMethod: Record<string, number> = {};
        for (const m of p.byMethod) byMethod[m.paymentMethod] = m.amountCollected;
        return { time, Total: p.total, Failed: p.failed, CollectedAmount: p.collectedAmount, currency: p.currency, ...byMethod };
      }),
    [data, filters.dateStart, filters.dateEnd]
  );

  const trendCurrency = data?.volumeTrend?.[0]?.currency ?? 'UGX';

  const paymentMethodSuccessData = useMemo(
    () =>
      (data?.paymentMethodBreakdown ?? []).map((b) => ({
        name: b.paymentMethod,
        Success: b.total > 0 ? (b.success / b.total) * 100 : 0,
        Fail: b.total > 0 ? (b.fail / b.total) * 100 : 0,
      })),
    [data]
  );

  const errorTypeData = useMemo(
    () => (data?.errorTypeBreakdown ?? []).map((d) => ({ ...d, color: ERROR_TYPE_COLORS[d.name] ?? '#94a3b8' })),
    [data]
  );
  const totalFailures = useMemo(() => errorTypeData.reduce((sum, d) => sum + d.value, 0), [errorTypeData]);

  const providerTrendData = useMemo(() => {
    const map: Record<string, Record<string, number | string>> = {};
    for (const p of data?.providerFailureTrend ?? []) {
      const day = format(parseISO(p.bucket), 'MMM dd');
      if (!map[day]) map[day] = { day };
      map[day][p.paymentMethod] = p.failRate;
    }
    return Object.values(map);
  }, [data]);

  if (isLoading && !data) {
    return <div className="text-muted">Loading analytics…</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>
      <section>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '1.25rem', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
          Collection Team (Sales Reps)
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="grid-cols-4">
            {(userData?.methodBifurcation ?? []).map((m) => (
              <div
                key={m.paymentMethod}
                className="card"
                style={{ padding: '1rem', borderLeft: `4px solid ${COLORS[m.paymentMethod as keyof typeof COLORS] ?? 'var(--info)'}` }}
              >
                <div className="card-title text-muted" style={{ fontSize: '0.875rem' }}>Users using {m.paymentMethod}</div>
                <div className="kpi-value" style={{ fontSize: '1.5rem' }}>{m.userCount.toLocaleString()}</div>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="mb-4">
              <div className="card-title">Payment Collected by Each User</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                Search, sort, or filter by mode of payment using the row below the column headers to drill into individual collection performance.
              </div>
            </div>
            <div className="table-wrapper table-wrapper-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Employee ID</th>
                    <th>Total Collected</th>
                    <th>Transactions</th>
                    <th>Modes Used</th>
                  </tr>
                  <tr className="column-filter-row">
                    <th>
                      <input
                        type="text"
                        className="column-filter-input"
                        placeholder="Search employee ID…"
                        value={employeeSearch}
                        onChange={(e) => setEmployeeSearch(e.target.value)}
                      />
                    </th>
                    <th>
                      <select
                        className="column-filter-input"
                        value={userSort}
                        onChange={(e) => setUserSort(e.target.value === 'asc' ? 'asc' : 'desc')}
                      >
                        <option value="desc">High → Low</option>
                        <option value="asc">Low → High</option>
                      </select>
                    </th>
                    <th></th>
                    <th>
                      <select
                        className="column-filter-input"
                        value={userModeFilter}
                        onChange={(e) => setUserModeFilter(e.target.value)}
                      >
                        <option value="all">All Modes</option>
                        {METHOD_ORDER.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(userData?.users ?? []).map((u) => (
                    <tr key={u.employeeId}>
                      <td style={{ fontWeight: 600 }}>{u.employeeId}</td>
                      <td className="text-success">{formatAmount(u.totalAmountCollected, u.currency)}</td>
                      <td>{u.transactionCount.toLocaleString()}</td>
                      <td>
                        {u.methods.map((m) => {
                          const detail = u.byMethod.find((b) => b.paymentMethod === m);
                          return (
                            <MethodBadge
                              key={m}
                              method={m}
                              color={COLORS[m as keyof typeof COLORS] ?? 'var(--text-muted)'}
                              amount={formatAmount(detail?.amountCollected ?? 0, u.currency)}
                              transactionCount={detail?.transactionCount ?? 0}
                            />
                          );
                        })}
                      </td>
                    </tr>
                  ))}
                  {!usersFetching && (userData?.users.length ?? 0) === 0 && (
                    <tr>
                      <td colSpan={4} className="text-muted">No collection users match the current filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {userData && userData.totalUsers > userData.users.length && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>
                Showing {userData.users.length} of {userData.totalUsers} users, sorted by amount collected ({userSort === 'desc' ? 'highest' : 'lowest'} first). Narrow the date range or search by employee ID to see more.
              </div>
            )}
          </div>
        </div>
      </section>

      <CollapsibleSection title="Overview & Volume">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="card" style={{ height: '400px' }}>
            <div className="mb-4">
              <div className="card-title">Collection Amount & Mode of Collection Trend</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                Stacked bars = amount collected by mode of collection · Lines = transaction volume & failures
              </div>
            </div>
            <ResponsiveContainer width="100%" height="85%">
              <ComposedChart data={volumeTrendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 12 }} />
                <YAxis yAxisId="amount" tick={{ fontSize: 12 }} tickFormatter={formatCompactAmount} />
                <YAxis yAxisId="count" orientation="right" tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value, name) => {
                    if (name === 'Total Volume' || name === 'Failed') return [Number(value).toLocaleString(), name];
                    return [formatAmount(Number(value), trendCurrency), name];
                  }}
                />
                <Legend />
                {METHOD_ORDER.map((m) => (
                  <Bar key={m} yAxisId="amount" dataKey={m} stackId="amount" fill={COLORS[m as keyof typeof COLORS]} />
                ))}
                <Line yAxisId="count" type="monotone" dataKey="Total" name="Total Volume" stroke={COLORS.info} strokeWidth={2} dot={{ r: 3 }} />
                <Line yAxisId="count" type="monotone" dataKey="Failed" stroke={COLORS.danger} strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="grid-cols-2">
            <div className="card" style={{ height: '350px' }}>
              <div className="card-title mb-4">Success/Fail Rate per Mode of Payment</div>
              <ResponsiveContainer width="100%" height="90%">
                <BarChart data={paymentMethodSuccessData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" unit="%" tick={{ fontSize: 12 }} />
                  <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => `${Number(val).toFixed(1)}%`} />
                  <Legend />
                  <Bar dataKey="Success" stackId="a" fill={COLORS.success} />
                  <Bar dataKey="Fail" stackId="a" fill={COLORS.danger} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card" style={{ height: '350px' }}>
              <div className="card-title mb-4">System vs Payment Method Failures</div>
              <ResponsiveContainer width="100%" height="90%">
                <PieChart>
                  <Pie
                    data={errorTypeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                    nameKey="name"
                    isAnimationActive={false}
                    stroke="none"
                  >
                    {errorTypeData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => {
                      const num = Number(value);
                      const pct = totalFailures > 0 ? ((num / totalFailures) * 100).toFixed(1) : '0.0';
                      return [`${num} (${pct}%)`, 'Failures'];
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', marginTop: '10px' }}
                    formatter={(value, entry) => {
                      const count = (entry.payload as { value?: number } | undefined)?.value || 0;
                      const pct = totalFailures > 0 ? ((count / totalFailures) * 100).toFixed(1) : '0.0';
                      return `${value} (${pct}%)`;
                    }}
                  />
                  <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle">
                    <tspan x="50%" dy="-6" style={{ fontSize: '18px', fontWeight: 'bold', fill: 'var(--text-main)' }}>
                      {totalFailures}
                    </tspan>
                    <tspan x="50%" dy="18" style={{ fontSize: '10px', fontWeight: 500, fill: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Total Fails
                    </tspan>
                  </text>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Payment Method Performance">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="card" style={{ height: '400px' }}>
            <div className="card-title mb-4">Failure Trend by Mode of Payment</div>
            <ResponsiveContainer width="100%" height="90%">
              <LineChart data={providerTrendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis unit="%" tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => `${Number(val).toFixed(1)}%`} />
                <Legend />
                <Line type="monotone" dataKey="Airtel Pay" stroke={COLORS['Airtel Pay']} strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="MTN Money" stroke={COLORS['MTN Money']} strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="Flexi Pay" stroke={COLORS['Flexi Pay']} strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="Cash" stroke={COLORS.Cash} strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ minHeight: '300px' }}>
            <div className="mb-4">
              <div className="card-title">Response Time by Mode of Payment</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                How long digital payments take to complete. Each column shows a time threshold — most transactions finish faster than the value shown. Cash has no processing time to measure, so it always shows "No data".
              </div>
            </div>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Mode of Payment</th>
                    <th>
                      <div>Typical speed</div>
                      <div className="th-subtitle">Half finish faster than this</div>
                    </th>
                    <th>
                      <div>9 in 10 finish within</div>
                      <div className="th-subtitle">Only 10% take longer</div>
                    </th>
                    <th>
                      <div>99 in 100 finish within</div>
                      <div className="th-subtitle">Only 1% take longer</div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.latencyPercentiles ?? []).map((row) => {
                    if (!row.sampleSize) return <tr key={row.paymentMethod}><td>{row.paymentMethod}</td><td colSpan={3}>No data</td></tr>;
                    return (
                      <tr key={row.paymentMethod}>
                        <td style={{ fontWeight: 600, color: COLORS[row.paymentMethod as keyof typeof COLORS] }}>{row.paymentMethod}</td>
                        <td>{row.p50} ms</td>
                        <td className={row.p90 && row.p90 > 1000 ? 'text-warning' : ''}>{row.p90} ms</td>
                        <td className={row.p99 && row.p99 > 3000 ? 'text-danger' : ''}>{row.p99} ms</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="Failure Deep Dive">
        <div className="grid-cols-2">
          <div className="card" style={{ height: '350px' }}>
            <div className="card-title mb-4">Top Error Codes by Volume</div>
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={data?.topErrorCodes ?? []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" />
                <YAxis dataKey="code" type="category" width={120} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--danger)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ height: '350px' }}>
            <div className="card-title mb-4">Failure Amount Distribution</div>
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={data?.amountDistribution ?? []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--info)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CollapsibleSection>
    </div>
  );
}
