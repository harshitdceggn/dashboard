import type { AdoptionMtdResponse, AnalyticsResponse, DashboardStatsResponse, PaginatedResponse, Transaction, TransactionFilters, UserCollectionsResponse } from '@payflow/shared';
import { apiFetch, apiUrl } from './client';

function toQueryString(filters: Partial<TransactionFilters>, extra: Record<string, string | undefined> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.toString();
}

export async function fetchTransactions(
  filters: Partial<TransactionFilters>,
  cursor: string | undefined,
  limit = 50
): Promise<PaginatedResponse<Transaction>> {
  const qs = toQueryString(filters, { cursor, limit: String(limit) });
  return apiFetch<PaginatedResponse<Transaction>>(`/transactions?${qs}`);
}

export async function fetchStats(filters: Partial<TransactionFilters>): Promise<DashboardStatsResponse> {
  const qs = toQueryString(filters);
  return apiFetch<DashboardStatsResponse>(`/transactions/stats?${qs}`);
}

export async function fetchAnalytics(filters: Partial<TransactionFilters>): Promise<AnalyticsResponse> {
  const qs = toQueryString(filters);
  return apiFetch<AnalyticsResponse>(`/analytics?${qs}`);
}

export async function fetchAdoptionMtd(filters: Partial<TransactionFilters>): Promise<AdoptionMtdResponse> {
  // dateStart/dateEnd are intentionally stripped before sending - the
  // backend always computes MTD/LMTD from the current date, not the
  // dashboard's date filter, so including them would just cause pointless
  // refetches whenever the unrelated date filter changes.
  const nonDateFilters: Partial<TransactionFilters> = { ...filters };
  delete nonDateFilters.dateStart;
  delete nonDateFilters.dateEnd;
  const qs = toQueryString(nonDateFilters);
  return apiFetch<AdoptionMtdResponse>(`/transactions/adoption-mtd?${qs}`);
}

export async function fetchUserCollections(
  filters: Partial<TransactionFilters>,
  sort: 'asc' | 'desc' = 'desc'
): Promise<UserCollectionsResponse> {
  const qs = toQueryString(filters, { sort });
  return apiFetch<UserCollectionsResponse>(`/users/collections?${qs}`);
}

export function exportUrl(filters: Partial<TransactionFilters>): string {
  const qs = toQueryString(filters);
  return apiUrl(`/transactions/export?${qs}`);
}
