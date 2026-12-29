import { assertEquals } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { encryptCredential } from '../_shared/messagingSettings.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const KEYS = { PHONE_SETTINGS_ENCRYPTION_KEY: 'test-only-encryption' };
const ask = (headers: Record<string, string>) => handler(new Request('https://example.test', { method: 'POST', headers, body: '{}' }));
const alert = (id: string, number: string, body = 'Kid was marked absent.') => ({ id, number, type: 'absence', body });
const run = (alerts: unknown[], meta: (to: string) => Response, work: (sent: any[]) => Promise<void>) => withFakes(async ({ url, body }) => {
  if (url.pathname.endsWith('/rpc/is_job_key')) return json(true);
  if (url.pathname === '/rest/v1/whatsapp_settings') return json({ phone_number_id: '111', business_account_id: '222', encrypted_access_token: await encryptCredential('test-only-token') });
  if (url.pathname.endsWith('/rpc/claim_phone_alerts')) return json(alerts);
  if (url.pathname.endsWith('/rpc/finish_phone_alert')) return new Response(null, { status: 204 });
  if (url.hostname === 'graph.facebook.com') return meta(body.to);
  throw new Error(`Unexpected test request: ${url}`);
}, work, KEYS);
const results = (sent: any[]) => sent.filter(({ url }) => url.pathname.endsWith('/finish_phone_alert')).map(({ body }) => [body.p_id, body.p_outcome, body.p_message_id]);

Deno.test('only administrators and the timer can send WhatsApp alerts', async () => {
  await withFakes(({ url }) => url.pathname === '/auth/v1/user' ? json({ id: 'parent' }) : json(false), async (sent) => {
    assertEquals((await ask({ Authorization: 'Bearer parent-session' })).status, 403);
    assertEquals(sent.some(({ url }) => url.pathname.endsWith('/claim_phone_alerts')), false);
  }, KEYS);
});

Deno.test('each alert is sent with its approved wording, and each result is saved', () => run(
  [alert('1', '+919876500001', 'Kid was\n marked   absent.'), alert('2', '+919876500002'), alert('3', '+919876500003')],
  (to) => to.endsWith('1') ? json({ messages: [{ id: 'wamid.1' }] }) : to.endsWith('2') ? json({ error: { code: 131026 } }, 400) : json({ error: { code: 131016 } }, 503),
  async (sent) => {
    assertEquals(await (await ask({ 'x-job-key': 'timer' })).json(), { sent: 1, retry: 1, hold: 0, failed: 1 });
    const first = sent.find(({ url }) => url.hostname === 'graph.facebook.com')!;
    assertEquals(first.url.pathname.endsWith('/111/messages'), true);
    assertEquals(first.body.to, '919876500001');
    assertEquals(first.body.template, { name: 'locus_attendance', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'Kid was marked absent.' }] }] });
    assertEquals(results(sent), [['1', 'sent', 'wamid.1'], ['2', 'failed', null], ['3', 'retry', null]]);
  }));

Deno.test('an expired token stops the run and keeps every alert waiting', () => run(
  [alert('1', '+919876500001'), alert('2', '+919876500002')], () => json({ error: { code: 190 } }, 401),
  async (sent) => {
    await (await ask({ 'x-job-key': 'timer' })).text();
    assertEquals(sent.filter(({ url }) => url.hostname === 'graph.facebook.com').length, 1);
    assertEquals(results(sent), [['1', 'hold', null], ['2', 'hold', null]]);
  }));
