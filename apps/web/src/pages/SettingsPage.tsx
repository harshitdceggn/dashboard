import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { AlertTriggerMode, ErrorCategory, PAYMENT_METHODS } from '@payflow/shared';
import type { AlertSettings } from '@payflow/shared';
import { fetchAlertSettings, saveAlertSettings, sendTestAlert } from '../api/settings';

const ERROR_CATEGORY_LABELS: Record<string, string> = {
  [ErrorCategory.SYSTEM]: 'System errors (gateway timeouts, API failures - your team can act on these)',
  [ErrorCategory.USER]: 'User errors (insufficient cash, wrong PIN, declined card - routine, usually not actionable)',
};

const inputStyle = { width: '100%', padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: '0.25rem' };

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ['settings', 'alerts'], queryFn: fetchAlertSettings });

  const [enabled, setEnabled] = useState(true);
  const [triggerMode, setTriggerMode] = useState<AlertTriggerMode>(AlertTriggerMode.PER_TRANSACTION);
  const [threshold, setThreshold] = useState(15);
  const [rateWindowMinutes, setRateWindowMinutes] = useState(30);
  const [cooldownSeconds, setCooldownSeconds] = useState(60);
  const [errorCategories, setErrorCategories] = useState<string[]>([ErrorCategory.SYSTEM, ErrorCategory.USER]);
  const [paymentMethods, setPaymentMethods] = useState<string[]>([...PAYMENT_METHODS]);
  const [slackWebhook, setSlackWebhook] = useState('');
  const [emailRecipients, setEmailRecipients] = useState('');
  const [saved, setSaved] = useState(false);

  // Hydrate editable local state from the fetched settings once they
  // arrive. This is the standard "seed a controlled form from async
  // server data" pattern - inputs need local state to be editable, and
  // there isn't a natural `key` to remount by here.
  useEffect(() => {
    if (data) {
      setEnabled(data.enabled);
      setTriggerMode(data.triggerMode);
      setThreshold(data.failureRateThresholdPct);
      setRateWindowMinutes(data.rateThresholdWindowMinutes);
      setCooldownSeconds(data.cooldownSeconds);
      setErrorCategories(data.errorCategories);
      setPaymentMethods(data.paymentMethods);
      setSlackWebhook(data.slackWebhookUrl ?? '');
      setEmailRecipients(data.emailRecipients.join(', '));
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: (payload: AlertSettings) => saveAlertSettings(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings', 'alerts'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const testMutation = useMutation({ mutationFn: sendTestAlert });

  const toggleInList = (list: string[], setList: (v: string[]) => void, value: string) => {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const handleSave = () => {
    mutation.mutate({
      enabled,
      triggerMode,
      failureRateThresholdPct: threshold,
      rateThresholdWindowMinutes: rateWindowMinutes,
      cooldownSeconds,
      errorCategories: errorCategories as AlertSettings['errorCategories'],
      paymentMethods,
      slackWebhookUrl: slackWebhook,
      emailRecipients: emailRecipients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="card" style={{ maxWidth: '800px' }}>
        <div className="card-header">
          <div className="card-title">Alerting Configuration</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', fontWeight: 600 }}>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Enable failure alerts
          </label>

          <div style={{ opacity: enabled ? 1 : 0.5, pointerEvents: enabled ? 'auto' : 'none', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                When should we notify the team?
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <input
                    type="radio"
                    name="triggerMode"
                    checked={triggerMode === AlertTriggerMode.PER_TRANSACTION}
                    onChange={() => setTriggerMode(AlertTriggerMode.PER_TRANSACTION)}
                  />
                  Every matching failed transaction
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <input
                    type="radio"
                    name="triggerMode"
                    checked={triggerMode === AlertTriggerMode.RATE_THRESHOLD}
                    onChange={() => setTriggerMode(AlertTriggerMode.RATE_THRESHOLD)}
                  />
                  Only when the failure rate crosses a threshold
                </label>
              </div>
            </div>

            {triggerMode === AlertTriggerMode.RATE_THRESHOLD && (
              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                    Failure Rate Threshold (%)
                  </label>
                  <input type="number" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} style={inputStyle} />
                </div>
                <div style={{ flex: 1 }}>
                  <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                    Rolling Window (minutes)
                  </label>
                  <input
                    type="number"
                    value={rateWindowMinutes}
                    onChange={(e) => setRateWindowMinutes(Number(e.target.value))}
                    style={inputStyle}
                  />
                </div>
              </div>
            )}

            {triggerMode === AlertTriggerMode.PER_TRANSACTION && (
              <div>
                <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                  Cooldown Between Repeat Alerts (seconds)
                </label>
                <input
                  type="number"
                  value={cooldownSeconds}
                  onChange={(e) => setCooldownSeconds(Number(e.target.value))}
                  style={{ ...inputStyle, maxWidth: '200px' }}
                />
                <p className="text-muted" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                  Same employee + same failure reason won't alert again within this window.
                </p>
              </div>
            )}

            <div>
              <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                Notify for these types of failure
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {Object.values(ErrorCategory).map((cat) => (
                  <label key={cat} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <input
                      type="checkbox"
                      checked={errorCategories.includes(cat)}
                      onChange={() => toggleInList(errorCategories, setErrorCategories, cat)}
                    />
                    {ERROR_CATEGORY_LABELS[cat] ?? cat}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                Notify for these modes of collection
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem 1.25rem' }}>
                {PAYMENT_METHODS.map((method) => (
                  <label key={method} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <input
                      type="checkbox"
                      checked={paymentMethods.includes(method)}
                      onChange={() => toggleInList(paymentMethods, setPaymentMethods, method)}
                    />
                    {method}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                Slack Webhook URL
              </label>
              <input
                type="text"
                placeholder="https://hooks.slack.com/services/..."
                value={slackWebhook}
                onChange={(e) => setSlackWebhook(e.target.value)}
                style={inputStyle}
              />
            </div>

            <div>
              <label className="text-muted" style={{ display: 'block', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                Email Notification List
              </label>
              <input
                type="text"
                placeholder="ops@company.com, support@company.com"
                value={emailRecipients}
                onChange={(e) => setEmailRecipients(e.target.value)}
                style={inputStyle}
              />
              <p className="text-muted" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                No email provider is connected yet - recipients are saved and the alert pipeline runs end-to-end, but delivery
                is logged on the server instead of actually sent until an SMTP or email API provider is wired up.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={handleSave} disabled={mutation.isPending}>
              {mutation.isPending ? 'Saving…' : 'Save Configuration'}
            </button>
            <button
              className="btn btn-outline"
              onClick={() => testMutation.mutate()}
              disabled={testMutation.isPending || (!slackWebhook && !emailRecipients)}
            >
              {testMutation.isPending ? 'Sending…' : 'Send Test Alert'}
            </button>
            {saved && (
              <span className="text-success" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.875rem' }}>
                <CheckCircle2 size={16} /> Saved
              </span>
            )}
            {mutation.isError && <span className="text-danger" style={{ fontSize: '0.875rem' }}>Failed to save. Please retry.</span>}
            {testMutation.isSuccess && (
              <span className="text-success" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.875rem' }}>
                <CheckCircle2 size={16} />
                Test sent{testMutation.data.sent.some((s) => !s.ok) ? ' (one or more channels failed - check the webhook URL)' : ''}
              </span>
            )}
            {testMutation.isError && (
              <span className="text-danger" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.875rem' }}>
                <XCircle size={16} /> Add a Slack webhook or email recipient first
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
