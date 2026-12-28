import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const transactionId = '00000000-0000-4000-8000-000000000001';
const requestId = '00000000-0000-4000-8000-000000000002';
const ask = (body: Record<string, unknown>) => handler(new Request('https://example.test', { method: 'POST', headers: { Authorization: 'Bearer session' }, body: JSON.stringify({ transactionId, requestId, ...body }) }));

Deno.test('a refund is limited to what is left, sent once per form, and recorded with the fee balance', async () => {
  let admin = true;
  let recorded = json({ outcome: 'recorded' });
  await withFakes(({ url, body }) => {
    if (url.pathname === '/auth/v1/user') return json({ id: 'head' });
    if (url.pathname.endsWith('/rpc/has_role')) return json(admin);
    if (url.pathname.endsWith('/payment_transactions')) return json({ id: transactionId, status: 'successful', amount: 600, razorpay_payment_id: 'pay_1' });
    if (url.pathname.endsWith('/payment_refunds')) return json([{ amount: 100, status: 'processed' }, { amount: 300, status: 'failed' }]);
    if (url.hostname === 'api.razorpay.com') return json({ id: 'rfnd_1', amount: body.amount, status: 'pending' });
    if (url.pathname.endsWith('/rpc/record_online_refund')) return recorded;
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    const provider = () => sent.filter(({ url }) => url.hostname === 'api.razorpay.com');
    let response = await ask({ amount: 500.01, reason: 'other' });
    assertEquals(response.status, 400);
    assertStringIncludes((await response.json()).error, '₹500.00');
    admin = false;
    response = await ask({ amount: 1, reason: 'other' });
    assertEquals(response.status, 403); await response.text();
    assertEquals(provider().length, 0);

    admin = true;
    response = await ask({ amount: 500, reason: 'overpayment', notes: 'n'.repeat(900) });
    assertEquals([response.status, await response.json()], [200, { refundId: 'rfnd_1', status: 'pending', amount: 500 }]);
    assertEquals([provider()[0].body.amount, provider()[0].headers.get('X-Refund-Idempotency'), provider()[0].body.notes.notes.length], [50000, requestId, 250]);
    assertEquals(sent.at(-1)!.body, { p_refund_id: 'rfnd_1', p_payment_id: 'pay_1', p_amount_paise: 50000, p_status: 'pending', p_reason: 'overpayment', p_notes: 'n'.repeat(900), p_processed_by: 'head' });

    recorded = json({ message: 'down' }, 500);
    response = await ask({ amount: 1, reason: 'other' });
    assertEquals(response.status, 400);
    assertStringIncludes((await response.json()).error, 'Do not refund again');
  });
});
