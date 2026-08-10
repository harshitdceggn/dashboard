import type { AlertSettings } from '@payflow/shared';
import { apiFetch } from './client';

export async function fetchAlertSettings(): Promise<AlertSettings> {
  return apiFetch<AlertSettings>('/settings/alerts');
}

export async function saveAlertSettings(settings: AlertSettings): Promise<AlertSettings> {
  return apiFetch<AlertSettings>('/settings/alerts', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function sendTestAlert(): Promise<{ sent: { channel: string; ok: boolean }[] }> {
  return apiFetch('/settings/alerts/test', { method: 'POST' });
}
