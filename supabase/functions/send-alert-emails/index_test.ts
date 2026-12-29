import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const ask = (headers: Record<string, string>) => handler(new Request('https://example.test', { method: 'POST', headers, body: '{}' }));
const alert = (id: string, address: string | null, title: string, link = '/parent/fees') => ({ id, address, person: 'Asha <b>', title, message: `About ${title}`, link });

Deno.test('only administrators and the timer can send alert emails', async () => {
  await withFakes(({ url }) => url.pathname === '/auth/v1/user' ? json({ id: 'parent' }) : json(false), async (sent) => {
    const response = await ask({ Authorization: 'Bearer parent-session' });
    assertEquals(response.status, 403); await response.text();
    assertEquals(sent.some(({ url }) => url.pathname.endsWith('/claim_alert_emails')), false);
  });
});

Deno.test('alerts for one address share an email, and a refused one is tried again later', async () => {
  await withFakes(({ url, body }) => {
    if (url.pathname.endsWith('/rpc/is_job_key')) return json(true);
    if (url.pathname.endsWith('/rpc/claim_alert_emails')) return json([alert('1', 'A@example.test', 'One'), alert('2', 'a@example.test', 'Two', 'https://elsewhere.test'), alert('3', 'b@example.test', 'Three'), alert('4', null, 'Four')]);
    if (url.pathname.endsWith('/rpc/finish_alert_emails')) return new Response(null, { status: 204 });
    if (url.pathname === '/rest/v1/email_delivery_settings') return json(null);
    if (url.hostname === 'smtp.maileroo.com') return body.to[0].address === 'b@example.test' ? json({}, 500) : json({ success: true });
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    const response = await ask({ 'x-job-key': 'timer' });
    assertEquals(await response.json(), { sent: 2, failed: 1, withoutAddress: 1 });
    const mails = sent.filter(({ url }) => url.hostname === 'smtp.maileroo.com');
    assertEquals(mails.map(({ body }) => body.subject), ['2 new alerts from Locus Learning Centre', 'Three']);
    assertStringIncludes(mails[0].body.html, 'Dear Asha &lt;b&gt;');
    assertEquals(mails[0].body.html.includes('elsewhere.test'), false);
    assertEquals(sent.find(({ url }) => url.pathname.endsWith('/finish_alert_emails'))!.body, { p_sent: ['1', '2'], p_retry: ['3'], p_no_address: ['4'] });
  }, { MAILEROO_API_KEY: 'test-only-mail' });
});
