import { randomUUID } from 'node:crypto';
import { maskPhoneNumber } from './masking.js';

/**
 * Fake transaction generator - covers digital payment providers and cash.
 *
 * *** This is the integration seam for your company's real dashboard data. ***
 * Right now this is the ONLY place data is produced - both the in-memory
 * store's initial seed and the live feed simulator call this. When you're
 * ready to pull real data from your company's existing dashboard/API,
 * replace the call sites of `generateTransaction` / `generateHistoricalBatch`
 * (in `lib/store.ts` and `modules/live/simulator.ts`) with calls to that
 * API instead, mapping its response into the same shape returned here
 * (`GeneratedTransaction`, which matches the shared `Transaction` type in
 * `packages/shared`). Nothing else in the API or frontend needs to change.
 */

const PAYMENT_METHODS = [
  { method: 'Airtel Pay', weight: 27 },
  { method: 'MTN Money', weight: 27 },
  { method: 'Flexi Pay', weight: 24 },
  { method: 'Cash', weight: 22 },
];

const REGIONS = ['North Region', 'South Region', 'East Region', 'West Region', 'Central'];
const CURRENCY = 'UGX';
const COMPANIES = ['comp-101', 'comp-205', 'comp-312'];
const DISTRIBUTORS = ['dist-001', 'dist-002', 'dist-003', 'dist-004', 'dist-005'];

// Digital rails can pend on a callback; cash cannot - it's settled the
// moment it changes hands, so it only ever succeeds or fails outright.
const DIGITAL_STATUSES = [
  { status: 'SUCCESS' as const, weight: 80 },
  { status: 'FAILED' as const, weight: 15 },
  { status: 'PENDING' as const, weight: 5 },
];
const CASH_STATUSES = [
  { status: 'SUCCESS' as const, weight: 95 },
  { status: 'FAILED' as const, weight: 5 },
];

// System-category errors (timeouts, provider API failures) don't apply to
// cash - there's no network call to fail. Cash failures are always a
// human/USER-category reason.
const DIGITAL_ERROR_CODES = [
  { code: 'INSUFFICIENT_FUNDS', msg: 'Customer has insufficient balance', category: 'USER' as const, weight: 40 },
  { code: 'INVALID_PIN', msg: 'Incorrect PIN entered', category: 'USER' as const, weight: 20 },
  { code: 'LIMIT_EXCEEDED', msg: 'Daily transaction limit exceeded', category: 'USER' as const, weight: 15 },
  { code: 'TIMEOUT', msg: 'Bank API timeout', category: 'SYSTEM' as const, weight: 15 },
  { code: 'API_ERROR', msg: 'Internal server error at provider', category: 'SYSTEM' as const, weight: 8 },
  { code: 'NETWORK_UNREACHABLE', msg: 'Unable to reach provider network', category: 'SYSTEM' as const, weight: 2 },
];
const CASH_ERROR_CODES = [
  { code: 'INSUFFICIENT_CASH_TENDERED', msg: 'Customer did not tender enough cash', category: 'USER' as const, weight: 50 },
  { code: 'CHANGE_UNAVAILABLE', msg: 'Outlet unable to provide correct change', category: 'USER' as const, weight: 30 },
  { code: 'TRANSACTION_CANCELLED', msg: 'Cancelled by customer before completion', category: 'USER' as const, weight: 20 },
];

function weightedPick<T extends { weight: number }>(arr: T[]): T {
  const total = arr.reduce((acc, item) => acc + item.weight, 0);
  let random = Math.random() * total;
  for (const item of arr) {
    if (random < item.weight) return item;
    random -= item.weight;
  }
  return arr[0];
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateRawPhoneNumber(): string {
  const prefix = pick(['077', '078', '075', '070', '079']);
  const body = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}${body}`;
}

function generateEmployeeId(): string {
  return `EMP-${Math.floor(100 + Math.random() * 900)}`;
}

function generateOutletErpId(): string {
  return `OUT-ERP-${Math.floor(10000 + Math.random() * 90000)}`;
}

export interface GeneratedTransaction {
  id: string;
  timestamp: Date;
  companyId: string;
  distributorId: string;
  paymentMethod: string;
  amount: number;
  currency: string;
  customerPhone: string;
  outletErpId: string;
  employeeId: string;
  region: string;
  requestRef: string;
  responseCode: string;
  responseMsg: string;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  latencyMs: number | null;
  retryAttempts: number;
  errorCategory: 'USER' | 'SYSTEM' | null;
  pendingReason: string | null;
}

export function generateTransaction(timestamp: Date): GeneratedTransaction {
  const paymentMethod = weightedPick(PAYMENT_METHODS).method;
  const isCash = paymentMethod === 'Cash';
  const statusObj = weightedPick(isCash ? CASH_STATUSES : DIGITAL_STATUSES);

  // Cash has no processing latency to speak of - it's handed over in
  // person, not routed through a provider API.
  let latencyMs: number | null = isCash ? null : Math.floor(Math.random() * 800) + 200;
  let responseCode = '00';
  let responseMsg = 'Approved';
  let errorCategory: 'USER' | 'SYSTEM' | null = null;
  let retryAttempts = 0;
  let pendingReason: string | null = null;

  if (statusObj.status === 'FAILED') {
    const err = weightedPick(isCash ? CASH_ERROR_CODES : DIGITAL_ERROR_CODES);
    responseCode = err.code;
    responseMsg = err.msg;
    errorCategory = err.category;
    if (!isCash && err.category === 'SYSTEM' && latencyMs !== null) {
      latencyMs += Math.floor(Math.random() * 5000);
    }
  } else if (statusObj.status === 'PENDING') {
    // Only reachable for digital rails - see CASH_STATUSES above.
    responseCode = '99';
    responseMsg = 'Transaction Pending Callback';
    latencyMs = null;
    pendingReason = pick(['Awaiting Bank Callback', 'Provider Processing Delay', 'Network Timeout']);
  }

  // Retries are a digital-rail concept (resubmitting a failed API call);
  // cash has nothing to retry.
  if (!isCash && statusObj.status === 'SUCCESS' && Math.random() > 0.95) {
    retryAttempts = Math.floor(Math.random() * 3) + 1;
  }

  const baseAmount = Math.floor(Math.random() * 50000) + 1000;
  let amount = baseAmount;
  if (statusObj.status === 'FAILED' && Math.random() > 0.7) {
    amount = amount * (Math.floor(Math.random() * 10) + 2);
  }

  return {
    id: randomUUID(),
    timestamp,
    companyId: pick(COMPANIES),
    distributorId: pick(DISTRIBUTORS),
    paymentMethod,
    amount,
    currency: CURRENCY,
    customerPhone: maskPhoneNumber(generateRawPhoneNumber()),
    outletErpId: generateOutletErpId(),
    employeeId: generateEmployeeId(),
    region: pick(REGIONS),
    requestRef: `REQ-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1_000_000)}`,
    responseCode,
    responseMsg,
    status: statusObj.status,
    latencyMs,
    retryAttempts,
    errorCategory,
    pendingReason,
  };
}

/**
 * @param daysBack       how many days of history to generate, total
 * @param txnsPerDay     volume/day for the most recent `taperAfterDays` days
 * @param taper          optional lighter volume for days older than
 *                       `taperAfterDays` - lets the seed reach far enough
 *                       back to cover month-over-month comparisons (MTD vs
 *                       LMTD needs up to ~62 days) without the total row
 *                       count blowing past the store's cap.
 */
export function generateHistoricalBatch(
  daysBack: number,
  txnsPerDay: number,
  taper?: { afterDays: number; txnsPerDay: number }
): GeneratedTransaction[] {
  const data: GeneratedTransaction[] = [];
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  for (let d = daysBack; d >= 0; d--) {
    const dayStart = now - d * dayMs;
    // Today's window must not extend past the actual current moment -
    // otherwise seeded "historical" data can land later than live
    // transactions generated right after boot, breaking the store's
    // newest-first ordering (and therefore cursor pagination).
    const dayEnd = d === 0 ? now : dayStart + dayMs;
    const baseVolume = taper && d > taper.afterDays ? taper.txnsPerDay : txnsPerDay;
    const dayTxnCount = Math.floor(baseVolume * (0.8 + Math.random() * 0.4));
    for (let i = 0; i < dayTxnCount; i++) {
      const txTime = dayStart + Math.random() * (dayEnd - dayStart);
      data.push(generateTransaction(new Date(txTime)));
    }
  }

  return data.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}
