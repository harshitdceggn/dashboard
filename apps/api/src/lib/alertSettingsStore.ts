import { AlertTriggerMode, ErrorCategory, PAYMENT_METHODS, type AlertSettings } from '@payflow/shared';

/**
 * No auth/multi-tenancy in this build, so there is one global alert config
 * held in memory (not per-user). If real accounts are introduced later,
 * key this by user/org id and move it into whatever store backs that.
 *
 * Lives in lib/ (not modules/settings/) so both the settings routes and
 * the alert engine can read/write it without importing across modules.
 */
let currentSettings: AlertSettings = {
  enabled: true,
  triggerMode: AlertTriggerMode.PER_TRANSACTION,
  failureRateThresholdPct: 15,
  rateThresholdWindowMinutes: 30,
  errorCategories: [ErrorCategory.SYSTEM, ErrorCategory.USER],
  paymentMethods: [...PAYMENT_METHODS],
  cooldownSeconds: 60,
  slackWebhookUrl: '',
  emailRecipients: [],
};

export function getAlertSettings(): AlertSettings {
  return currentSettings;
}

export function setAlertSettings(next: AlertSettings): void {
  currentSettings = next;
}
