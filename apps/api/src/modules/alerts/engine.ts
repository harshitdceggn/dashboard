import { AlertTriggerMode } from '@payflow/shared';
import { getAlertSettings } from '../../lib/alertSettingsStore.js';
import { transactionStore } from '../../lib/store.js';
import { logger } from '../../lib/logger.js';
import type { GeneratedTransaction } from '../../lib/transactionGenerator.js';
import { sendEmailAlert, sendSlackAlert } from './notifier.js';

// Per (employeeId + responseCode) cooldown - stops a single flapping
// outlet/device from flooding Slack/email with duplicate alerts.
const lastAlertAt = new Map<string, number>();

// Rate-threshold mode uses hysteresis: alert only on the transition from
// "below threshold" to "above threshold", not on every transaction while
// already above it - otherwise a sustained outage would send one alert per
// transaction instead of one alert for the whole incident.
let rateThresholdBreached = false;

function formatTxnMessage(txn: GeneratedTransaction): string {
  return (
    `:red_circle: Transaction failed - ${txn.paymentMethod} - ${txn.amount.toLocaleString()} ${txn.currency} - ` +
    `${txn.responseMsg} (${txn.errorCategory ?? 'UNKNOWN'}) - employee ${txn.employeeId}, ` +
    `outlet ${txn.outletErpId ?? 'n/a'}, ref ${txn.requestRef}`
  );
}

function dispatch(subject: string, message: string): void {
  const settings = getAlertSettings();
  if (settings.slackWebhookUrl) {
    void sendSlackAlert(settings.slackWebhookUrl, message);
  }
  if (settings.emailRecipients.length > 0) {
    sendEmailAlert(settings.emailRecipients, subject, message);
  }
}

function evaluatePerTransaction(txn: GeneratedTransaction): void {
  const settings = getAlertSettings();
  if (txn.status !== 'FAILED') return;
  if (!txn.errorCategory || !settings.errorCategories.includes(txn.errorCategory)) return;
  if (!settings.paymentMethods.includes(txn.paymentMethod)) return;

  const key = `${txn.employeeId}:${txn.responseCode}`;
  const now = Date.now();
  const last = lastAlertAt.get(key);
  if (last !== undefined && now - last < settings.cooldownSeconds * 1000) return;
  lastAlertAt.set(key, now);

  dispatch('PayFlow alert: transaction failed', formatTxnMessage(txn));
}

function evaluateRateThreshold(): void {
  const settings = getAlertSettings();
  const windowMs = settings.rateThresholdWindowMinutes * 60 * 1000;
  const cutoff = Date.now() - windowMs;

  // Scoped to the same payment methods/error categories the team chose in
  // Settings, so "failure rate" means what they configured it to mean, not
  // just the raw overall rate.
  const recent = transactionStore.getAll().filter(
    (t) => t.timestamp.getTime() >= cutoff && settings.paymentMethods.includes(t.paymentMethod)
  );
  if (recent.length === 0) return;

  const failed = recent.filter((t) => t.status === 'FAILED' && t.errorCategory && settings.errorCategories.includes(t.errorCategory));
  const rate = (failed.length / recent.length) * 100;

  if (rate >= settings.failureRateThresholdPct) {
    if (!rateThresholdBreached) {
      rateThresholdBreached = true;
      dispatch(
        'PayFlow alert: failure rate threshold exceeded',
        `:red_circle: Failure rate is ${rate.toFixed(1)}% over the last ${settings.rateThresholdWindowMinutes} min ` +
          `(threshold: ${settings.failureRateThresholdPct}%) - ${failed.length}/${recent.length} matching transactions failed.`
      );
    }
  } else {
    rateThresholdBreached = false;
  }
}

/**
 * Called for every new live transaction. Historical seed data does NOT go
 * through this - only transactions generated after boot ("live" events)
 * are eligible, so alerting doesn't fire thousands of times replaying
 * backfilled history.
 */
export function evaluateTransaction(txn: GeneratedTransaction): void {
  try {
    const settings = getAlertSettings();
    if (!settings.enabled) return;

    if (settings.triggerMode === AlertTriggerMode.PER_TRANSACTION) {
      evaluatePerTransaction(txn);
    } else {
      evaluateRateThreshold();
    }
  } catch (err) {
    logger.error({ err }, 'Alert evaluation failed');
  }
}
