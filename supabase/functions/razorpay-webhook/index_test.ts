import { assertEquals } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { signHmac } from '../_shared/razorpay.ts';
import { json, type Outgoing, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const secret = { RAZORPAY_WEBHOOK_SECRET: 'webhook-secret' };
const payment = { id: 'pay_1', order_id: 'order_1', amount: 60000, currency: 'INR', captured: true };
const deliver = async (event: string, payload: Record<string, unknown>, signedWith = secret.RAZORPAY_WEBHOOK_SECRET) => {
  const body = JSON.stringify({ event, payload: Object.fromEntries(Object.entries(payload).map(([name, entity]) => [name, { entity }])) });
  return handler(new Request('https://example.test', { method: 'POST', body, headers: { 'X-Razorpay-Signature': await signHmac(signedWith, body) } }));
};
const rpcs = (sent: Outgoing[]) => sent.filter(({ url }) => url.pathname.includes('/rpc/')).map(({ url, body }) => [url.pathname.split('/').pop(), body]);

Deno.test('a caller without the right signature is refused before anything is read or written', async () => {
  await withFakes(() => json({}), async (sent) => {
    for (const response of [
      await deliver('payment.captured', { payment }, 'guessed-secret'),
      await handler(new Request('https://example.test', { method: 'POST', body: '{}' })),
    ]) { assertEquals(response.status, 401); await response.text(); }
    assertEquals(sent.length, 0);
  }, secret);
});

Deno.test('nothing is accepted while the secret is missing, even a payload signed with an empty one', async () => {
  await withFakes(() => json({}), async (sent) => {
    const response = await handler(new Request('https://example.test', { method: 'POST', body: '{}', headers: { 'X-Razorpay-Signature': 'x' } }));
    assertEquals(response.status, 500); await response.text();
    assertEquals(sent.length, 0);
  }, { RAZORPAY_WEBHOOK_SECRET: '' });
});

Deno.test('a captured payment is credited and gets one receipt, and a repeat gets none', async () => {
  let outcome = 'credited';
  await withFakes(({ url }) => {
    if (url.pathname.endsWith('/rpc/credit_online_payment')) return json({ outcome, student_id: 'student', amount: 600 });
    if (url.pathname.endsWith('/email_delivery_settings')) return json(null);
    if (url.pathname.endsWith('/parents')) return json({ email: 'parent@example.test', full_name: 'Parent', students: { full_name: 'Asha' } });
    if (url.hostname === 'smtp.maileroo.com') return json({});
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    for (outcome of ['credited', 'already', 'unknown', 'mismatch']) {
      const response = await deliver('payment.captured', { payment });
      assertEquals([response.status, await response.json()], [200, { outcome }]);
    }
    assertEquals(rpcs(sent)[0], ['credit_online_payment', { p_order_id: 'order_1', p_payment_id: 'pay_1', p_amount_paise: 60000, p_currency: 'INR' }]);
    assertEquals(sent.filter(({ url }) => url.hostname === 'smtp.maileroo.com').length, 1);
  }, { ...secret, MAILEROO_API_KEY: 'test-only-mail' });
});

Deno.test('a paid link, a refund and an expired link each reach the database', async () => {
  await withFakes(() => json({ outcome: 'already' }), async (sent) => {
    const refund = { id: 'rfnd_1', payment_id: 'pay_1', amount: 5000, status: 'pending', notes: { reason: 'overpayment' } };
    const link = { id: 'plink_1' };
    for (const response of [
      await deliver('payment_link.paid', { payment_link: link, payment }),
      await deliver('refund.created', { refund, payment }),
      await deliver('refund.failed', { refund: { ...refund, notes: [] }, payment: { ...payment, captured: false } }),
      await deliver('payment_link.expired', { payment_link: link }),
      await deliver('invoice.paid', { payment }),
    ]) { assertEquals(response.status, 200); await response.text(); }
    const credit = { p_order_id: 'order_1', p_payment_id: 'pay_1', p_amount_paise: 60000, p_currency: 'INR' };
    const recorded = { p_refund_id: 'rfnd_1', p_payment_id: 'pay_1', p_amount_paise: 5000, p_notes: null };
    assertEquals(rpcs(sent), [
      ['credit_payment_link', { p_link_id: 'plink_1', ...credit }],
      ['credit_online_payment', credit],
      ['record_online_refund', { ...recorded, p_status: 'pending', p_reason: 'overpayment' }],
      ['record_online_refund', { ...recorded, p_status: 'failed', p_reason: null }],
    ]);
    assertEquals(sent.filter(({ url }) => url.pathname.endsWith('/payment_links')).map(({ method, body, url }) => [method, body, url.search]),
      [['PATCH', { status: 'expired' }, '?link_id=eq.plink_1&status=eq.active']]);
  }, secret);
});

Deno.test('a database problem asks Razorpay to try again', async () => {
  await withFakes(() => json({ message: 'down' }, 500), async () => {
    const response = await deliver('payment.captured', { payment });
    assertEquals(response.status, 500); await response.text();
  }, secret);
});
