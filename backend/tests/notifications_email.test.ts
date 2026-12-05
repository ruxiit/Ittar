process.env.ITTAR_TEST_MODE = '1';

import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import app from '../src/app.js';
import store, { resetStore } from '../src/data/store.js';
import { createNotification } from '../src/routes/presences.routes.js';

let server: Server;
let baseUrl = '';

async function api(path: string, options: RequestInit & { token?: string } = {}) {
  const { token, headers, ...rest } = options;
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string> | undefined),
  };
  if (token) h.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, { ...rest, headers: h });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json, raw: text };
}

async function loginPreset(preset: string): Promise<{ token: string; userId: string; email: string }> {
  const res = await api('/api/auth/demo-switch', {
    method: 'POST',
    body: JSON.stringify({ preset }),
  });
  assert.equal(res.status, 200, `demo-switch ${preset} failed`);
  const user = res.data.user as { id: string; email: string };
  return { token: String(res.data.token), userId: user.id, email: user.email };
}

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

beforeEach(() => {
  resetStore();
});

describe('Notification Email Delivery & Preferences', () => {
  it('supports per-user email preferences, severity filtering, auto-dispatch, on-demand send-email, and test-email', async () => {
    const a2 = await loginPreset('A2');
    const n1 = await loginPreset('N1');

    // 1) Default preferences for A2
    const prefRes = await api('/api/notifications/preferences', { token: a2.token });
    assert.equal(prefRes.status, 200);
    assert.equal((prefRes.data.preference as { email_enabled: boolean }).email_enabled, true);
    assert.equal((prefRes.data.preference as { min_severity: string }).min_severity, 'INFO');
    assert.equal(prefRes.data.email, a2.email);

    // 2) Creating a notification automatically dispatches an email when enabled
    const nInfo = await createNotification({
      destinataire_id: a2.userId,
      titre: 'Information pédagogique',
      message: 'Nouveau support disponible.',
      severite: 'INFO',
      type: 'SYSTEME',
    });
    assert.ok(
      store.sent_emails.some(
        (e) => e.notification_id === nInfo.id && e.recipient_email === a2.email
      )
    );

    // 3) Switching preference to URGENT skips WARNING and delivers URGENT
    const setUrgent = await api('/api/notifications/preferences', {
      method: 'PATCH',
      token: a2.token,
      body: JSON.stringify({ email_enabled: true, min_severity: 'URGENT' }),
    });
    assert.equal(setUrgent.status, 200);

    const nWarn = await createNotification({
      destinataire_id: a2.userId,
      titre: 'Rappel modéré',
      message: 'Message warning ignoré par filtre URGENT.',
      severite: 'WARNING',
    });
    assert.ok(!store.sent_emails.some((e) => e.notification_id === nWarn.id));

    const nUrgent = await createNotification({
      destinataire_id: a2.userId,
      titre: 'Alerte urgente',
      message: 'Salle en maintenance.',
      severite: 'URGENT',
    });
    assert.ok(store.sent_emails.some((e) => e.notification_id === nUrgent.id));

    // 4) Disabling email_enabled stops automatic emails, but on-demand send-email still works for owner
    const disableRes = await api('/api/notifications/preferences', {
      method: 'PATCH',
      token: a2.token,
      body: JSON.stringify({ email_enabled: false }),
    });
    assert.equal(disableRes.status, 200);

    const nUrgentMuted = await createNotification({
      destinataire_id: a2.userId,
      titre: 'Alerte sans auto-email',
      message: 'Doit être uniquement dans la cloche.',
      severite: 'URGENT',
    });
    assert.ok(!store.sent_emails.some((e) => e.notification_id === nUrgentMuted.id));

    // Other user (N1) cannot trigger send-email on A2's notification (403)
    const forbiddenSend = await api(`/api/notifications/${nUrgentMuted.id}/send-email`, {
      method: 'POST',
      token: n1.token,
    });
    assert.equal(forbiddenSend.status, 403);

    // Owner (A2) sends it on demand -> succeeds
    const manualSend = await api(`/api/notifications/${nUrgentMuted.id}/send-email`, {
      method: 'POST',
      token: a2.token,
    });
    assert.equal(manualSend.status, 200);
    assert.equal(manualSend.data.sent, true);
    assert.ok(store.sent_emails.some((e) => e.notification_id === nUrgentMuted.id));

    // 5) Test email endpoint & email logs endpoint
    const testRes = await api('/api/notifications/test-email', {
      method: 'POST',
      token: a2.token,
      body: JSON.stringify({}),
    });
    assert.equal(testRes.status, 200);
    assert.equal(testRes.data.sent, true);
    const testLog = testRes.data.emailLog as { html: string; text: string };
    assert.ok(testLog.html.includes('https://ittar-phi.vercel.app/portal'));
    assert.ok(testLog.text.includes('https://ittar-phi.vercel.app/portal'));

    const emailsList = await api('/api/notifications/emails', { token: a2.token });
    assert.equal(emailsList.status, 200);
    assert.ok((emailsList.data.emails as Array<unknown>).length >= 4);
  });
});
