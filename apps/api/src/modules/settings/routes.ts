import type { FastifyInstance } from 'fastify';
import { alertSettingsSchema } from '@payflow/shared';
import { getAlertSettings, setAlertSettings } from '../../lib/alertSettingsStore.js';
import { sendEmailAlert, sendSlackAlert } from '../alerts/notifier.js';

export async function settingsRoutes(app: FastifyInstance) {
  app.get('/settings/alerts', async (_request, reply) => {
    return reply.send(getAlertSettings());
  });

  app.put('/settings/alerts', async (request, reply) => {
    const parsed = alertSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid alert settings', details: parsed.error.flatten() } });
    }
    setAlertSettings(parsed.data);
    return reply.send(parsed.data);
  });

  // Fires a sample alert through whatever channels are currently
  // configured, so the team can confirm their Slack webhook (and see what
  // the email stub would send) without waiting for a real failure.
  app.post('/settings/alerts/test', async (_request, reply) => {
    const settings = getAlertSettings();
    const message = ':large_blue_circle: This is a test alert from PayFlow - if you can see this, notifications are configured correctly.';

    if (!settings.slackWebhookUrl && settings.emailRecipients.length === 0) {
      return reply.code(400).send({
        error: { code: 'NO_CHANNELS_CONFIGURED', message: 'Add a Slack webhook URL or at least one email recipient before sending a test alert.' },
      });
    }

    const results: { channel: string; ok: boolean }[] = [];
    if (settings.slackWebhookUrl) {
      const ok = await sendSlackAlert(settings.slackWebhookUrl, message);
      results.push({ channel: 'slack', ok });
    }
    if (settings.emailRecipients.length > 0) {
      sendEmailAlert(settings.emailRecipients, 'PayFlow test alert', message);
      results.push({ channel: 'email', ok: true });
    }

    return reply.send({ sent: results });
  });
}
