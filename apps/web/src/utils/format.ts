/** Formats an amount as "UGX 1,234" (ISO code, not the "USh" symbol) - shared
 * by every KPI/table that displays a collected amount. */
export function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-UG', {
      style: 'currency',
      currency,
      currencyDisplay: 'code',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

/** Compact form for chart axis ticks - "1.2M" instead of "1,234,567". */
export function formatCompactAmount(amount: number): string {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(amount);
}
