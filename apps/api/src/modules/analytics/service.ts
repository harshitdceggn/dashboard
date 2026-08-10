import { PAYMENT_METHODS, type TransactionFilters } from '@payflow/shared';
import { getFilteredRaw } from '../transactions/service.js';
import type { GeneratedTransaction } from '../../lib/transactionGenerator.js';

// Date filters (dateStart/dateEnd) are parsed as UTC day boundaries
// (T00:00:00.000Z / T23:59:59.999Z), so bucketing must also use UTC -
// date-fns' `format()` uses the server's local timezone, which can push a
// timestamp into the "next day" bucket relative to the UTC filter cutoff
// depending on server TZ. Bucket keys are returned as full UTC ISO
// instants (with a `Z` suffix) so the frontend's `parseISO` can't
// misinterpret them as local time either - it converts to the viewer's
// local time for display, which is fine as long as the underlying instant
// is unambiguous.
function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10) + 'T00:00:00.000Z';
}
function utcHourKey(date: Date): string {
  return date.toISOString().slice(0, 13) + ':00:00.000Z';
}

interface VolumeTrendAcc {
  total: number;
  failed: number;
  collectedAmount: number;
  currency: string;
  byMethod: Map<string, number>;
}

export function getVolumeTrend(filters: Partial<TransactionFilters>, bucketByHour: boolean) {
  const rows = getFilteredRaw(filters);
  const bucketKey = bucketByHour ? utcHourKey : utcDayKey;
  const map = new Map<string, VolumeTrendAcc>();

  for (const t of rows) {
    const key = bucketKey(t.timestamp);
    let entry = map.get(key);
    if (!entry) {
      entry = { total: 0, failed: 0, collectedAmount: 0, currency: t.currency, byMethod: new Map() };
      map.set(key, entry);
    }
    entry.total++;
    if (t.status === 'FAILED') entry.failed++;
    if (t.status === 'SUCCESS') {
      // Only successful transactions represent money actually collected -
      // same convention as every other "collected" figure on the dashboard.
      entry.collectedAmount += t.amount;
      entry.currency = t.currency;
      entry.byMethod.set(t.paymentMethod, (entry.byMethod.get(t.paymentMethod) ?? 0) + t.amount);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, v]) => ({
      bucket,
      total: v.total,
      failed: v.failed,
      collectedAmount: v.collectedAmount,
      currency: v.currency,
      byMethod: PAYMENT_METHODS.map((paymentMethod) => ({
        paymentMethod,
        amountCollected: v.byMethod.get(paymentMethod) ?? 0,
      })),
    }));
}

export function getPaymentMethodBreakdown(filters: Partial<TransactionFilters>) {
  const rows = getFilteredRaw(filters);
  return PAYMENT_METHODS.map((paymentMethod) => {
    const methodTxns = rows.filter((t) => t.paymentMethod === paymentMethod);
    const success = methodTxns.filter((t) => t.status === 'SUCCESS').length;
    return { paymentMethod, total: methodTxns.length, success, fail: methodTxns.length - success };
  });
}

export function getTopErrorCodes(filters: Partial<TransactionFilters>) {
  const rows = getFilteredRaw(filters).filter((t) => t.status === 'FAILED');
  const map = new Map<string, number>();
  for (const t of rows) map.set(t.responseCode, (map.get(t.responseCode) ?? 0) + 1);
  return Array.from(map.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
}

export function getAmountDistribution(filters: Partial<TransactionFilters>) {
  const rows = getFilteredRaw(filters).filter((t) => t.status === 'FAILED');
  const bins = { '0-5K': 0, '5K-15K': 0, '15K-50K': 0, '50K-150K': 0, '150K+': 0 };
  for (const t of rows) {
    if (t.amount <= 5000) bins['0-5K']++;
    else if (t.amount <= 15000) bins['5K-15K']++;
    else if (t.amount <= 50000) bins['15K-50K']++;
    else if (t.amount <= 150000) bins['50K-150K']++;
    else bins['150K+']++;
  }
  return Object.entries(bins).map(([range, count]) => ({ range, count }));
}

export function getProviderFailureTrend(filters: Partial<TransactionFilters>) {
  const rows = getFilteredRaw(filters);
  const map = new Map<string, Map<string, { total: number; failed: number }>>();

  for (const t of rows) {
    const day = utcDayKey(t.timestamp);
    if (!map.has(day)) map.set(day, new Map());
    const dayMap = map.get(day)!;
    const entry = dayMap.get(t.paymentMethod) ?? { total: 0, failed: 0 };
    entry.total++;
    if (t.status === 'FAILED') entry.failed++;
    dayMap.set(t.paymentMethod, entry);
  }

  const result: { bucket: string; paymentMethod: string; failRate: number }[] = [];
  for (const [day, dayMap] of Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    for (const paymentMethod of PAYMENT_METHODS) {
      const entry = dayMap.get(paymentMethod);
      result.push({ bucket: day, paymentMethod, failRate: entry && entry.total > 0 ? (entry.failed / entry.total) * 100 : 0 });
    }
  }
  return result;
}

export function getLatencyPercentiles(filters: Partial<TransactionFilters>) {
  const rows = getFilteredRaw(filters);
  return PAYMENT_METHODS.map((paymentMethod) => {
    // Cash never has a latencyMs (see transactionGenerator.ts) so it will
    // correctly come back with sampleSize 0 / "no data" here - there's no
    // processing time to measure for a payment handed over in person.
    const lats = rows
      .filter((t): t is GeneratedTransaction & { latencyMs: number } => t.paymentMethod === paymentMethod && t.latencyMs != null)
      .map((t) => t.latencyMs)
      .sort((a, b) => a - b);

    if (lats.length === 0) return { paymentMethod, p50: null, p90: null, p99: null, sampleSize: 0 };

    const percentile = (p: number) => lats[Math.min(Math.floor(lats.length * p), lats.length - 1)];
    return { paymentMethod, p50: percentile(0.5), p90: percentile(0.9), p99: percentile(0.99), sampleSize: lats.length };
  });
}

export function getErrorTypeBreakdown(filters: Partial<TransactionFilters>) {
  const rows = getFilteredRaw(filters);
  const systemErrors = rows.filter((t) => t.errorCategory === 'SYSTEM').length;
  const items = [
    { name: 'System Errors', value: systemErrors },
    ...PAYMENT_METHODS.map((paymentMethod) => ({
      name: paymentMethod,
      value: rows.filter((t) => t.status === 'FAILED' && t.paymentMethod === paymentMethod).length,
    })),
  ];
  // Colors are a presentation concern - the frontend owns the name->color map.
  return items.filter((d) => d.value > 0);
}
