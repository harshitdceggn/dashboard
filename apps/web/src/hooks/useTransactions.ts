import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { TransactionFilters } from '@payflow/shared';
import { fetchAdoptionMtd, fetchAnalytics, fetchStats, fetchTransactions, fetchUserCollections } from '../api/transactions';

/**
 * Cursor-paginated, server-filtered transaction feed. The old prototype
 * loaded every transaction into a React state array and filtered/sliced it
 * client-side on every render - fine for a 21k-row demo, unusable once the
 * table represents real production volume. Here only one page (default 50
 * rows) is ever in memory per fetch; TanStack Query caches pages already
 * fetched and dedupes concurrent requests for the same filter set.
 */
export function useTransactionsQuery(filters: Partial<TransactionFilters>, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['transactions', filters],
    queryFn: ({ pageParam }) => fetchTransactions(filters, pageParam as string | undefined, 50),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor ?? undefined : undefined),
    enabled,
    staleTime: 15_000,
  });
}

export function useDashboardStats(filters: Partial<TransactionFilters>, enabled = true) {
  return useQuery({
    queryKey: ['transactions', 'stats', filters],
    queryFn: () => fetchStats(filters),
    enabled: enabled && !!filters.dateStart && !!filters.dateEnd,
    staleTime: 15_000,
    refetchInterval: 30_000, // KPIs stay reasonably fresh even without a live txn arriving
  });
}

export function useAnalyticsQuery(filters: Partial<TransactionFilters>, enabled = true) {
  return useQuery({
    queryKey: ['analytics', filters],
    queryFn: () => fetchAnalytics(filters),
    enabled: enabled && !!filters.dateStart && !!filters.dateEnd,
    staleTime: 30_000,
  });
}

/** MTD vs LMTD digital adoption comparison - deliberately keyed without
 * dateStart/dateEnd so changing the dashboard's date range filter doesn't
 * trigger a refetch of a metric that ignores that filter anyway. */
export function useAdoptionMtdQuery(filters: Partial<TransactionFilters>, enabled = true) {
  const keyFilters: Partial<TransactionFilters> = { ...filters };
  delete keyFilters.dateStart;
  delete keyFilters.dateEnd;
  return useQuery({
    queryKey: ['transactions', 'adoption-mtd', keyFilters],
    queryFn: () => fetchAdoptionMtd(filters),
    enabled,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
}

/** Collection-user (sales rep) breakdown: which modes of collection each
 * employee has adopted, and how much they've collected through each. */
export function useUserCollectionsQuery(filters: Partial<TransactionFilters>, sort: 'asc' | 'desc' = 'desc', enabled = true) {
  return useQuery({
    queryKey: ['users', 'collections', filters, sort],
    queryFn: () => fetchUserCollections(filters, sort),
    enabled: enabled && !!filters.dateStart && !!filters.dateEnd,
    staleTime: 30_000,
  });
}
