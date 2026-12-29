import { assertEquals } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { encryptCredential } from '../_shared/messagingSettings.ts';
import { signHmac } from '../_shared/razorpay.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const KEYS = { PHONE_SETTINGS_ENCRYPTION_KEY: 'test-only-encryption' };
const APP_SECRET = 'test-only-app-secret-000';
const run = (work: (sent: any[]) => Promise<void>) => withFakes(async ({ url, method }) => {
  if (url.pathname === '/rest/v1/whatsapp_settings' && method === 'GET') return json({ verify_token: 'verify-me', phone_number_id: '111', encrypted_app_secret: await encryptCredential(APP_SECRET) });
  return new Response(null, { status: 204 });
}, work, KEYS);
const news = async (value: unknown, secret = APP_SECRET) => {
  const body = JSON.stringify({ entry: [{ changes: [{ value }] }] });
  return handler(new Request('https://example.test', { method: 'POST', body, headers: { 'X-Hub-Signature-256': `sha256=${await signHmac(secret, body)}` } }));
};
const ours = { phone_number_id: '111' };

Deno.test('Meta can confirm the address only with the saved token', () => run(async (sent) => {
  const visit = (token: string) => handler(new Request(`https://example.test/?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=42`));
  assertEquals((await visit('wrong')).status, 403);
  assertEquals(sent.some(({ method }) => method === 'PATCH'), false);
  assertEquals(await (await visit('verify-me')).text(), '42');
  assertEquals(sent.some(({ method }) => method === 'PATCH'), true);
}));

Deno.test('a wrong signature changes nothing', () => run(async (sent) => {
  assertEquals((await news({ metadata: ours, messages: [{ from: '919876500002', text: { body: 'STOP' } }] }, 'someone-else')).status, 401);
  assertEquals(sent.some(({ url }) => url.pathname.includes('/rpc/')), false);
}));

Deno.test('delivery news is saved and only a request to stop is acted on', () => run(async (sent) => {
  const response = await news({ metadata: ours, statuses: [{ id: 'a', status: 'sent' }, { id: 'b', status: 'read' }, { id: 'c', status: 'failed', errors: [{ code: 131026 }] }],
    messages: [{ from: '919876500002', text: { body: ' Stop. ' } }, { from: '919876500003', text: { body: 'Please stop by the office' } }] });
  assertEquals(response.status, 200);
  const calls = sent.filter(({ url }) => url.pathname.includes('/rpc/')).map(({ url, body }) => [url.pathname.split('/').pop(), body]);
  assertEquals(calls, [
    ['record_phone_delivery', { p_message_id: 'b', p_delivered: true, p_error: null }],
    ['record_phone_delivery', { p_message_id: 'c', p_delivered: false, p_error: 'The number cannot receive WhatsApp messages.' }],
    ['stop_phone_alerts', { p_number: '+919876500002' }],
  ]);
}));

Deno.test('news about another number is ignored', () => run(async (sent) => {
  assertEquals((await news({ metadata: { phone_number_id: '222' }, messages: [{ from: '919876500002', text: { body: 'STOP' } }] })).status, 200);
  assertEquals(sent.some(({ url }) => url.pathname.includes('/rpc/')), false);
}));
