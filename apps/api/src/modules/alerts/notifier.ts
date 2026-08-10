import { logger } from '../../lib/logger.js';

/** Posts a message to a Slack incoming webhook. This is real - a webhook
 * URL alone is enough to deliver, no extra credentials needed - so once a
 * valid URL is saved in Settings, alerts show up in Slack immediately.
 * Returns whether delivery succeeded, so callers (like the test-alert
 * endpoint) can report an honest result instead of assuming success. */
export async function sendSlackAlert(webhookUrl: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      logger.warn({ status: res.status }, 'Slack alert webhook returned a non-2xx response');
      return false;
    }
    return true;
  } catch (err) {
    logger.error({ err }, 'Failed to send Slack alert');
    return false;
  }
}

/**
 * *** Email integration seam ***
 * No email provider (SMTP host or an API like SendGrid/Resend/SES) is
 * configured in this build, so this logs what WOULD be sent instead of
 * actually sending it - the rest of the alert pipeline (trigger logic,
 * scoping, cooldown) is fully wired and testable today. To go live, swap
 * the body of this function for a real provider call; nothing else in the
 * alert engine or Settings UI needs to change.
 */
export function sendEmailAlert(recipients: string[], subject: string, body: string): void {
  logger.info({ recipients, subject, body }, '[EMAIL STUB] Would send alert email - no email provider configured yet');
}
