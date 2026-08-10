/**
 * PII masking utilities. Raw customer MSISDNs must never be persisted
 * unmasked or sent to the frontend - mask at the point of ingestion so
 * there's no code path that can accidentally leak an unmasked number.
 */
export function maskPhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return '***';
  const prefix = digits.slice(0, 3);
  const suffix = digits.slice(-3);
  return `${prefix}***${suffix}`;
}
