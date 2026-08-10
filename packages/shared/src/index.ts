import { z } from 'zod';

/**
 * Shared contract between apps/api and apps/web.
 * Keeping this in one package means a field rename or type change
 * on the backend fails the frontend typecheck immediately instead of
 * blowing up silently in production - important for a financial dashboard.
 */

// ---------------------------------------------------------------------------
// Domain enums
// ---------------------------------------------------------------------------

export const TransactionStatus = {
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
  PENDING: 'PENDING',
} as const;
export type TransactionStatus = (typeof TransactionStatus)[keyof typeof TransactionStatus];

export const ErrorCategory = {
  USER: 'USER',
  SYSTEM: 'SYSTEM',
} as const;
export type ErrorCategory = (typeof ErrorCategory)[keyof typeof ErrorCategory];

// Digital payment providers plus cash-in-hand. "Bank" stopped being an
// accurate name once cash payments were added to the dashboard - this is
// the mode a payment moved through, not necessarily a bank.
export const PAYMENT_METHODS = ['Airtel Pay', 'MTN Money', 'Flexi Pay', 'Cash'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

// The subset of payment methods that go through a digital provider - used
// for the "adoption rate" metric (digital adoption vs. cash).
export const DIGITAL_PAYMENT_METHODS = PAYMENT_METHODS.filter((m) => m !== 'Cash');

// ---------------------------------------------------------------------------
// Transaction
// ---------------------------------------------------------------------------

export const transactionSchema = z.object({
  id: z.string(),
  timestamp: z.string().datetime(),
  companyId: z.string(),
  distributorId: z.string(),
  paymentMethod: z.string(),
  amount: z.number(),
  currency: z.string(),
  customerPhone: z.string(), // pre-masked server-side, never raw PII over the wire
  outletErpId: z.string().nullable(),
  employeeId: z.string(),
  region: z.string(),
  requestRef: z.string(),
  responseCode: z.string(),
  responseMsg: z.string(),
  status: z.nativeEnum(TransactionStatus),
  latencyMs: z.number().nullable(),
  retryAttempts: z.number(),
  errorCategory: z.nativeEnum(ErrorCategory).nullable(),
  pendingReason: z.string().nullable(),
});
export type Transaction = z.infer<typeof transactionSchema>;

// ---------------------------------------------------------------------------
// Filters (query params shared by REST list + WS subscribe)
// ---------------------------------------------------------------------------

export const transactionFiltersSchema = z.object({
  dateStart: z.string(), // yyyy-MM-dd
  dateEnd: z.string(),
  company: z.string().default('all'),
  distributor: z.string().default('all'),
  paymentMethod: z.string().default('all'),
  status: z.string().default('all'),
  errorCode: z.string().default('all'),
  agent: z.string().default('all'),
  region: z.string().default('all'),
  employeeId: z.string().optional(),
  outletErpId: z.string().optional(),
  txnId: z.string().optional(),
  reason: z.string().optional(),
});
export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

// ---------------------------------------------------------------------------
// Pagination (cursor-based - required at scale, offset pagination dies
// past a few hundred thousand rows because OFFSET forces a full scan)
// ---------------------------------------------------------------------------

export const paginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

// ---------------------------------------------------------------------------
// Stats (computed server/DB-side, never by shipping the full dataset down)
// ---------------------------------------------------------------------------

// Per-payment-method slice of the same figures in DashboardMetrics - powers
// the "hover the (i) icon" breakdown on each KPI card so a headline number
// can always be traced back to which payment methods drove it.
export interface PaymentMethodMetrics {
  paymentMethod: string;
  totalCount: number;
  successCount: number;
  failedCount: number;
  pendingCount: number;
  failRate: number;
  firstAttemptSuccessRate: number;
  totalAmountCollected: number;
  currency: string;
}

export interface DashboardMetrics {
  failRate: number;
  firstAttemptSuccessRate: number;
  pendingStuck: number;
  adoptionRate: number;
  totalCount: number;
  successCount: number;
  failedCount: number;
  pendingCount: number;
  // Sum of amounts across successful transactions only (money that
  // actually moved), across every mode of collection - cash and digital
  // alike. Failed/pending transactions never collected anything, so they
  // don't count toward this figure.
  totalAmountCollected: number;
  currency: string;
  byPaymentMethod: PaymentMethodMetrics[];
}

export interface DashboardStatsResponse {
  current: DashboardMetrics;
  previous: DashboardMetrics;
}

// Month-to-Date vs Last-Month-to-Date digital adoption comparison - lets
// users see whether digital payment adoption is trending up or down
// against the equivalent point in the previous month, independent of
// whatever date range is selected elsewhere on the dashboard.
export interface AdoptionMtdResponse {
  mtdAdoptionRate: number;
  lmtdAdoptionRate: number;
  changePts: number;
  mtdLabel: string;
  lmtdLabel: string;
  mtdSampleSize: number;
  lmtdSampleSize: number;
  // MTD volume share per payment method - powers the (i) breakdown on the
  // Adoption Rate card, kept consistent with the MTD window the headline
  // number is drawn from (rather than whatever date range is selected
  // elsewhere on the dashboard).
  mtdByPaymentMethod: { paymentMethod: string; totalCount: number; sharePct: number }[];
}

// ---------------------------------------------------------------------------
// Collection users (sales reps) - who's collecting, through which modes,
// and how much.
// ---------------------------------------------------------------------------

// How many distinct users (employeeId) have handled at least one
// transaction through each payment method - answers "how many of our reps
// have adopted Cash vs Airtel Pay vs ...".
export interface PaymentMethodUserCount {
  paymentMethod: string;
  userCount: number;
}

export interface UserMethodBreakdown {
  paymentMethod: string;
  amountCollected: number;
  transactionCount: number;
}

export interface UserCollectionSummary {
  employeeId: string;
  totalAmountCollected: number;
  currency: string;
  transactionCount: number;
  successCount: number;
  // Distinct modes of collection this user has used - the "mode of
  // collection used by each user" bifurcation.
  methods: string[];
  byMethod: UserMethodBreakdown[];
}

export interface UserCollectionsResponse {
  methodBifurcation: PaymentMethodUserCount[];
  users: UserCollectionSummary[];
  // Total distinct users matching the filters - `users` may be capped to
  // the top performers by amount collected, this says how many exist in
  // total so the UI can say "showing top 100 of 412".
  totalUsers: number;
}

export interface VolumeTrendPointByMethod {
  paymentMethod: string;
  amountCollected: number;
}

export interface VolumeTrendPoint {
  bucket: string;
  total: number;
  failed: number;
  // Sum of amounts across successful transactions in this bucket, and the
  // same split out per payment method - lets the volume trend chart show
  // money collected (and which mode it came through) over time, not just
  // transaction counts.
  collectedAmount: number;
  currency: string;
  byMethod: VolumeTrendPointByMethod[];
}

export interface PaymentMethodBreakdownPoint {
  paymentMethod: string;
  success: number;
  fail: number;
  total: number;
}

export interface ErrorCodeCount {
  code: string;
  count: number;
}

export interface LatencyPercentiles {
  paymentMethod: string;
  p50: number | null;
  p90: number | null;
  p99: number | null;
  sampleSize: number;
}

export interface AnalyticsResponse {
  volumeTrend: VolumeTrendPoint[];
  paymentMethodBreakdown: PaymentMethodBreakdownPoint[];
  topErrorCodes: ErrorCodeCount[];
  amountDistribution: { range: string; count: number }[];
  providerFailureTrend: { bucket: string; paymentMethod: string; failRate: number }[];
  latencyPercentiles: LatencyPercentiles[];
  errorTypeBreakdown: { name: string; value: number }[];
}

// ---------------------------------------------------------------------------
// Alert settings
// ---------------------------------------------------------------------------

// PER_TRANSACTION: notify as soon as a single matching transaction fails.
// RATE_THRESHOLD: notify only when the failure rate over a rolling window
// crosses failureRateThresholdPct (one alert per incident, not one per
// transaction - see the hysteresis logic in the alert engine).
export const AlertTriggerMode = {
  PER_TRANSACTION: 'PER_TRANSACTION',
  RATE_THRESHOLD: 'RATE_THRESHOLD',
} as const;
export type AlertTriggerMode = (typeof AlertTriggerMode)[keyof typeof AlertTriggerMode];

export const alertSettingsSchema = z.object({
  // Master switch - lets the team turn alerting off entirely without
  // clearing out their Slack/email configuration.
  enabled: z.boolean().default(true),
  triggerMode: z.nativeEnum(AlertTriggerMode).default(AlertTriggerMode.PER_TRANSACTION),
  failureRateThresholdPct: z.number().min(0).max(100),
  rateThresholdWindowMinutes: z.number().int().min(1).max(1440).default(30),
  // Which kinds of failure should page the team - e.g. skip routine
  // USER-caused failures (insufficient cash, wrong PIN) and only alert on
  // SYSTEM-category failures the team can actually act on.
  errorCategories: z.array(z.nativeEnum(ErrorCategory)).default([ErrorCategory.SYSTEM, ErrorCategory.USER]),
  // Which modes of collection should be monitored.
  paymentMethods: z.array(z.string()).default([...PAYMENT_METHODS]),
  // Minimum gap between two alerts for the same employee+error combo, so a
  // single flapping outlet/device doesn't flood Slack/email with repeats.
  cooldownSeconds: z.number().int().min(0).max(3600).default(60),
  slackWebhookUrl: z.string().url().optional().or(z.literal('')),
  emailRecipients: z.array(z.string().email()).default([]),
});
export type AlertSettings = z.infer<typeof alertSettingsSchema>;

// ---------------------------------------------------------------------------
// WebSocket live feed protocol
// ---------------------------------------------------------------------------

export type LiveFeedServerMessage =
  | { type: 'transaction'; payload: Transaction }
  | { type: 'heartbeat'; payload: { serverTime: string } }
  | { type: 'error'; payload: { message: string } };

export type LiveFeedClientMessage =
  | { type: 'subscribe'; payload: { paymentMethod?: string; companyId?: string } }
  | { type: 'ping' };

// ---------------------------------------------------------------------------
// API error envelope
// ---------------------------------------------------------------------------

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
