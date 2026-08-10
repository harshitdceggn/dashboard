import { DIGITAL_PAYMENT_METHODS, PAYMENT_METHODS } from '@payflow/shared';
import { transactionStore } from '../../lib/store.js';
import type { GeneratedTransaction } from '../../lib/transactionGenerator.js';
import type { AdoptionMtdResponse, PaymentMethodMetrics, Transaction, TransactionFilters } from '@payflow/shared';

export function toDto(t: GeneratedTransaction): Transaction {
  return {
    id: t.id,
    timestamp: t.timestamp.toISOString(),
    companyId: t.companyId,
    distributorId: t.distributorId,
    paymentMethod: t.paymentMethod,
    amount: t.amount,
    currency: t.currency,
    customerPhone: t.customerPhone,
    outletErpId: t.outletErpId,
    employeeId: t.employeeId,
    region: t.region,
    requestRef: t.requestRef,
    responseCode: t.responseCode,
    responseMsg: t.responseMsg,
    status: t.status,
    latencyMs: t.latencyMs,
    retryAttempts: t.retryAttempts,
    errorCategory: t.errorCategory,
    pendingReason: t.pendingReason,
  };
}

/** Same filter semantics FilterBar/DashboardView expect, applied in JS
 * against the in-memory store. Shared by list, count, and stats so "what
 * the user sees" and "what gets counted" never drift apart. */
export function matchesFilters(t: GeneratedTransaction, filters: Partial<TransactionFilters>): boolean {
  if (filters.dateStart && t.timestamp < new Date(`${filters.dateStart}T00:00:00.000Z`)) return false;
  if (filters.dateEnd && t.timestamp > new Date(`${filters.dateEnd}T23:59:59.999Z`)) return false;
  if (filters.company && filters.company !== 'all' && t.companyId !== filters.company) return false;
  if (filters.distributor && filters.distributor !== 'all' && t.distributorId !== filters.distributor) return false;
  if (filters.paymentMethod && filters.paymentMethod !== 'all' && t.paymentMethod !== filters.paymentMethod) return false;
  if (filters.status && filters.status !== 'all' && t.status !== filters.status) return false;
  if (filters.region && filters.region !== 'all' && t.region !== filters.region) return false;
  if (filters.employeeId && !t.employeeId.toLowerCase().includes(filters.employeeId.toLowerCase())) return false;
  if (filters.outletErpId && !(t.outletErpId ?? '').toLowerCase().includes(filters.outletErpId.toLowerCase())) return false;
  if (filters.txnId && !t.id.toLowerCase().includes(filters.txnId.toLowerCase())) return false;
  if (filters.reason) {
    const q = filters.reason.toLowerCase();
    const match = (t.responseMsg ?? '').toLowerCase().includes(q) || (t.pendingReason ?? '').toLowerCase().includes(q);
    if (!match) return false;
  }
  return true;
}

interface CursorPayload {
  timestamp: string;
  id: string;
}

function encodeCursor(t: GeneratedTransaction): string {
  const payload: CursorPayload = { timestamp: t.timestamp.toISOString(), id: t.id };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

function decodeCursor(cursor: string): CursorPayload | null {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

/** Keyset-style pagination over the in-memory (already newest-first)
 * array. Kept cursor-shaped (rather than page-number/offset) so the API
 * contract doesn't have to change if this store is ever swapped for a
 * real one backed by your company's dashboard data. */
export function listTransactions(filters: Partial<TransactionFilters>, cursor: string | undefined, limit: number) {
  let filtered = transactionStore.getAll().filter((t) => matchesFilters(t, filters));

  const decoded = cursor ? decodeCursor(cursor) : null;
  if (decoded) {
    const cursorTime = new Date(decoded.timestamp).getTime();
    filtered = filtered.filter((t) => {
      const tt = t.timestamp.getTime();
      if (tt !== cursorTime) return tt < cursorTime;
      return t.id < decoded.id;
    });
  }

  const page = filtered.slice(0, limit);
  const hasMore = filtered.length > limit;
  return {
    items: page.map(toDto),
    nextCursor: hasMore ? encodeCursor(page[page.length - 1]) : null,
    hasMore,
  };
}

export function getFilteredRaw(filters: Partial<TransactionFilters>): GeneratedTransaction[] {
  return transactionStore.getAll().filter((t) => matchesFilters(t, filters));
}

interface MethodAccumulator {
  totalCount: number;
  successCount: number;
  failedCount: number;
  pendingCount: number;
  firstAttemptSuccess: number;
  totalAmountCollected: number;
  currency: string;
}

function emptyAccumulator(): MethodAccumulator {
  return { totalCount: 0, successCount: 0, failedCount: 0, pendingCount: 0, firstAttemptSuccess: 0, totalAmountCollected: 0, currency: 'UGX' };
}

export function computeMetrics(filters: Partial<TransactionFilters>) {
  const filtered = getFilteredRaw(filters);
  const total = filtered.length;
  // "Adoption rate" = share of transactions moving through a digital
  // payment provider rather than cash-in-hand - only meaningful now that
  // cash is tracked as its own payment method alongside the digital ones.
  const digitalMethods = new Set<string>(DIGITAL_PAYMENT_METHODS);
  const threeMinAgo = Date.now() - 3 * 60 * 1000;

  let successCount = 0;
  let failedCount = 0;
  let pendingCount = 0;
  let firstAttemptSuccess = 0;
  let digitalAdopters = 0;
  let pendingStuck = 0;
  let totalAmountCollected = 0;
  let currency = 'UGX';

  // Every headline KPI is also broken down per payment method - this is
  // what powers the (i) hover breakdown on each KPI card, so a number like
  // "Total Amount Collected" can always be traced back to Cash vs Airtel
  // Pay vs MTN Money vs Flexi Pay. Initialized for every known method so
  // the UI always shows all four rows, even ones with zero activity.
  const byMethod = new Map<string, MethodAccumulator>();
  for (const m of PAYMENT_METHODS) byMethod.set(m, emptyAccumulator());

  for (const t of filtered) {
    // Defensive: if real integration data ever includes a payment method
    // outside the known set, still track it rather than dropping it.
    let acc = byMethod.get(t.paymentMethod);
    if (!acc) {
      acc = emptyAccumulator();
      byMethod.set(t.paymentMethod, acc);
    }
    acc.totalCount++;

    if (t.status === 'SUCCESS') {
      successCount++;
      acc.successCount++;
      if (t.retryAttempts === 0) {
        firstAttemptSuccess++;
        acc.firstAttemptSuccess++;
      }
      // Only successful transactions represent money actually collected -
      // this is summed across every mode of collection (cash + all
      // digital providers) so it reflects true total revenue, not volume.
      totalAmountCollected += t.amount;
      acc.totalAmountCollected += t.amount;
      currency = t.currency;
      acc.currency = t.currency;
    } else if (t.status === 'FAILED') {
      failedCount++;
      acc.failedCount++;
    } else if (t.status === 'PENDING') {
      pendingCount++;
      acc.pendingCount++;
      if (t.timestamp.getTime() < threeMinAgo) pendingStuck++;
    }
    if (digitalMethods.has(t.paymentMethod)) digitalAdopters++;
  }

  const byPaymentMethod: PaymentMethodMetrics[] = PAYMENT_METHODS.map((method) => {
    const acc = byMethod.get(method) ?? emptyAccumulator();
    return {
      paymentMethod: method,
      totalCount: acc.totalCount,
      successCount: acc.successCount,
      failedCount: acc.failedCount,
      pendingCount: acc.pendingCount,
      failRate: acc.totalCount > 0 ? (acc.failedCount / acc.totalCount) * 100 : 0,
      firstAttemptSuccessRate: acc.totalCount > 0 ? (acc.firstAttemptSuccess / acc.totalCount) * 100 : 0,
      totalAmountCollected: acc.totalAmountCollected,
      currency: acc.currency,
    };
  });

  return {
    totalCount: total,
    successCount,
    failedCount,
    pendingCount,
    failRate: total > 0 ? (failedCount / total) * 100 : 0,
    firstAttemptSuccessRate: total > 0 ? (firstAttemptSuccess / total) * 100 : 0,
    adoptionRate: total > 0 ? (digitalAdopters / total) * 100 : 0,
    pendingStuck,
    totalAmountCollected,
    currency,
    byPaymentMethod,
  };
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatRangeLabel(startStr: string, endStr: string): string {
  const [year, month, startDay] = startStr.split('-').map(Number);
  const endDay = Number(endStr.split('-')[2]);
  return `${MONTH_ABBR[month - 1]} ${startDay}–${endDay}, ${year}`;
}

/**
 * Month-to-Date vs Last-Month-to-Date digital adoption comparison. Always
 * computed against the actual current UTC date - independent of whatever
 * date range filter is active elsewhere on the dashboard - so "adoption is
 * up/down this month" has a stable, unambiguous meaning. Other filters
 * (company, distributor, region, etc.) still apply, matching how every
 * other KPI on the dashboard responds to the filter bar.
 */
export function computeAdoptionMtd(filters: Partial<TransactionFilters>): AdoptionMtdResponse {
  const digitalMethods = new Set<string>(DIGITAL_PAYMENT_METHODS);
  const now = new Date();

  const mtdStart = `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-01`;
  const mtdEnd = now.toISOString().slice(0, 10);

  let prevYear = now.getUTCFullYear();
  let prevMonth = now.getUTCMonth() - 1;
  if (prevMonth < 0) {
    prevMonth = 11;
    prevYear -= 1;
  }
  // Day 0 of "next" month = last calendar day of prevMonth.
  const daysInPrevMonth = new Date(Date.UTC(prevYear, prevMonth + 1, 0)).getUTCDate();
  // Clamp so e.g. "MTD through Mar 31" compares against "Feb 1-28", not a
  // nonexistent Feb 31.
  const lmtdEndDay = Math.min(now.getUTCDate(), daysInPrevMonth);
  const lmtdStart = `${prevYear}-${pad2(prevMonth + 1)}-01`;
  const lmtdEnd = `${prevYear}-${pad2(prevMonth + 1)}-${pad2(lmtdEndDay)}`;

  const adoptionRateFor = (dateStart: string, dateEnd: string) => {
    const rows = getFilteredRaw({ ...filters, dateStart, dateEnd });
    const total = rows.length;
    const digital = rows.filter((t) => digitalMethods.has(t.paymentMethod)).length;
    return { rate: total > 0 ? (digital / total) * 100 : 0, total };
  };

  const mtd = adoptionRateFor(mtdStart, mtdEnd);
  const lmtd = adoptionRateFor(lmtdStart, lmtdEnd);

  const mtdRows = getFilteredRaw({ ...filters, dateStart: mtdStart, dateEnd: mtdEnd });
  const mtdByMethod = new Map<string, number>();
  for (const m of PAYMENT_METHODS) mtdByMethod.set(m, 0);
  for (const t of mtdRows) mtdByMethod.set(t.paymentMethod, (mtdByMethod.get(t.paymentMethod) ?? 0) + 1);
  const mtdByPaymentMethod = PAYMENT_METHODS.map((method) => {
    const count = mtdByMethod.get(method) ?? 0;
    return { paymentMethod: method, totalCount: count, sharePct: mtd.total > 0 ? (count / mtd.total) * 100 : 0 };
  });

  return {
    mtdAdoptionRate: mtd.rate,
    lmtdAdoptionRate: lmtd.rate,
    changePts: mtd.rate - lmtd.rate,
    mtdLabel: formatRangeLabel(mtdStart, mtdEnd),
    lmtdLabel: formatRangeLabel(lmtdStart, lmtdEnd),
    mtdSampleSize: mtd.total,
    lmtdSampleSize: lmtd.total,
    mtdByPaymentMethod,
  };
}
