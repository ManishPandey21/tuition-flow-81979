import { assertEquals } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { encryptCredential } from '../_shared/messagingSettings.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { TEMPLATES } from '../_shared/whatsapp.ts';
import { handler } from './index.ts';

const KEYS = { PHONE_SETTINGS_ENCRYPTION_KEY: 'test-only-encryption' };
const ask = (body: unknown) => handler(new Request('https://example.test', { method: 'POST', headers: { Authorization: 'Bearer session' }, body: JSON.stringify(body) }));
const run = (setup: { admin?: boolean; confirmed?: boolean; approved?: string[] }, work: (sent: any[]) => Promise<void>) => withFakes(async ({ url, method }) => {
  if (url.pathname === '/auth/v1/user') return json({ id: 'head' });
  if (url.pathname.endsWith('/rpc/has_role')) return json(setup.admin ?? true);
  if (url.pathname === '/rest/v1/whatsapp_settings' && method === 'GET') return json({
    phone_number_id: '11111', business_account_id: '22222', verify_token: 'v', encrypted_access_token: await encryptCredential('test-only-token'), encrypted_app_secret: 'x', webhook_confirmed_at: setup.confirmed ? '2027-01-01' : null });
  if (url.hostname === 'graph.facebook.com') {
    if (url.pathname.endsWith('/message_templates') && method === 'GET') return json({ data: (setup.approved ?? []).map((name) => ({ name, language: 'en', status: 'APPROVED', category: 'UTILITY' })) });
    return json({ success: true, display_phone_number: '+91 1' });
  }
  return new Response(null, { status: 204 });
}, work, KEYS);
const switchedOn = (sent: any[]) => sent.some(({ url, body }) => url.pathname === '/rest/v1/alert_settings' && body.phone_on === true);
const all = Object.values(TEMPLATES).map(({ name }) => name);

Deno.test('only an administrator may open the settings', () => run({ admin: false }, async (sent) => {
  assertEquals((await ask({ action: 'activate', on: true })).status, 403);
  assertEquals(switchedOn(sent), false);
}));

Deno.test('alerts cannot be switched on before the wordings are approved and STOP works', async () => {
  await run({ confirmed: true, approved: all.slice(1) }, async (sent) => { assertEquals((await ask({ action: 'activate', on: true })).status, 400); assertEquals(switchedOn(sent), false); });
  await run({ approved: all }, async (sent) => { assertEquals((await ask({ action: 'activate', on: true })).status, 400); assertEquals(switchedOn(sent), false); });
  await run({ confirmed: true, approved: all }, async (sent) => { assertEquals((await ask({ action: 'activate', on: true })).status, 200); assertEquals(switchedOn(sent), true); });
});

Deno.test('saving switches alerts off first and stores the keys encrypted', () => run({}, async (sent) => {
  const response = await ask({ action: 'save', phoneNumberId: '33333', businessAccountId: '22222', accessToken: 'a-new-token-that-is-long' });
  assertEquals(await response.json(), { success: true });
  const writes = sent.filter(({ url, method }) => method !== 'GET' && ['/rest/v1/alert_settings', '/rest/v1/whatsapp_settings'].includes(url.pathname));
  assertEquals(writes[0].body, { phone_on: false });
  assertEquals(JSON.stringify(writes[1].body).includes('a-new-token'), false);
}));

Deno.test('only the missing wordings are sent to Meta', () => run({ approved: all.slice(0, 3) }, async (sent) => {
  assertEquals((await ask({ action: 'request-approval' })).status, 200);
  const asked = sent.filter(({ url, method }) => url.pathname.endsWith('/message_templates') && method === 'POST').map(({ body }) => [body.name, body.category]);
  assertEquals(asked, [[all[3], 'UTILITY']]);
}));

Deno.test('a number is registered with a six-digit PIN that is not logged', () => run({}, async (sent) => {
  assertEquals((await ask({ action: 'register', pin: '12345' })).status, 400);
  assertEquals((await ask({ action: 'register', pin: '123456' })).status, 200);
  const asked = sent.filter(({ url }) => url.hostname === 'graph.facebook.com');
  assertEquals(asked.map(({ url, body }) => [url.pathname.endsWith('/11111/register'), body]), [[true, { messaging_product: 'whatsapp', pin: '123456' }]]);
  assertEquals(sent.some(({ url, body }) => url.pathname.startsWith('/rest/') && JSON.stringify(body).includes('123456')), false);
}));
