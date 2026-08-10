import { PAYMENT_METHODS } from '@payflow/shared';
import type { PaymentMethodUserCount, TransactionFilters, UserCollectionSummary, UserCollectionsResponse, UserMethodBreakdown } from '@payflow/shared';
import { getFilteredRaw } from '../transactions/service.js';

// Table results are capped so the response stays small even when the
// filtered date range covers most of the ~900-employeeId space this fake
// generator can produce. `totalUsers` in the response tells the UI how
// many exist beyond the cap.
const USER_LIST_CAP = 100;

interface MethodAcc {
  amountCollected: number;
  transactionCount: number;
}

interface UserAcc {
  totalAmountCollected: number;
  currency: string;
  transactionCount: number;
  successCount: number;
  byMethod: Map<string, MethodAcc>;
}

/**
 * Collection-user (sales rep) analysis: which modes of collection each
 * employeeId has adopted, and how much they've collected through each.
 */
export function computeUserCollections(
  filters: Partial<TransactionFilters>,
  sort: 'asc' | 'desc' = 'desc'
): UserCollectionsResponse {
  // Method bifurcation intentionally ignores the paymentMethod filter -
  // that's the dimension being broken down, so forcing it to 'all' means
  // "how many users use Cash" doesn't collapse to a trivial 100% once
  // someone has already filtered the page down to Cash.
  const bifurcationRows = getFilteredRaw({ ...filters, paymentMethod: 'all' });
  const usersByMethod = new Map<string, Set<string>>();
  for (const m of PAYMENT_METHODS) usersByMethod.set(m, new Set());
  for (const t of bifurcationRows) {
    const set = usersByMethod.get(t.paymentMethod);
    if (set) set.add(t.employeeId);
  }
  const methodBifurcation: PaymentMethodUserCount[] = PAYMENT_METHODS.map((method) => ({
    paymentMethod: method,
    userCount: usersByMethod.get(method)?.size ?? 0,
  }));

  // Per-user summary respects every active filter, including
  // paymentMethod - selecting a mode of collection drills each user's row
  // down to just that mode's performance, per requirement #6.
  const rows = getFilteredRaw(filters);
  const byUser = new Map<string, UserAcc>();

  for (const t of rows) {
    let acc = byUser.get(t.employeeId);
    if (!acc) {
      acc = { totalAmountCollected: 0, currency: t.currency, transactionCount: 0, successCount: 0, byMethod: new Map() };
      byUser.set(t.employeeId, acc);
    }
    acc.transactionCount++;

    let methodAcc = acc.byMethod.get(t.paymentMethod);
    if (!methodAcc) {
      methodAcc = { amountCollected: 0, transactionCount: 0 };
      acc.byMethod.set(t.paymentMethod, methodAcc);
    }
    methodAcc.transactionCount++;

    if (t.status === 'SUCCESS') {
      // Only successful transactions represent money actually collected -
      // same convention as the dashboard's Total Amount Collected KPI.
      acc.successCount++;
      acc.totalAmountCollected += t.amount;
      acc.currency = t.currency;
      methodAcc.amountCollected += t.amount;
    }
  }

  const allUsers: UserCollectionSummary[] = Array.from(byUser.entries()).map(([employeeId, acc]) => {
    const byMethod: UserMethodBreakdown[] = Array.from(acc.byMethod.entries()).map(([paymentMethod, m]) => ({
      paymentMethod,
      amountCollected: m.amountCollected,
      transactionCount: m.transactionCount,
    }));
    return {
      employeeId,
      totalAmountCollected: acc.totalAmountCollected,
      currency: acc.currency,
      transactionCount: acc.transactionCount,
      successCount: acc.successCount,
      methods: byMethod.map((m) => m.paymentMethod).sort(),
      byMethod,
    };
  });

  allUsers.sort((a, b) => (sort === 'asc' ? a.totalAmountCollected - b.totalAmountCollected : b.totalAmountCollected - a.totalAmountCollected));

  return {
    methodBifurcation,
    users: allUsers.slice(0, USER_LIST_CAP),
    totalUsers: allUsers.length,
  };
}
