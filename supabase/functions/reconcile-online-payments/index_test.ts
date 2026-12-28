import { assertEquals } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

const ask = (token: string) => handler(new Request('https://example.test', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: '{}' }));

Deno.test('only administrators can run the check', async () => {
  await withFakes(({ url }) => url.pathname === '/auth/v1/user' ? json({ id: 'parent' }) : json(false), async (sent) => {
    const response = await ask('parent-session');
    assertEquals(response.status, 403); await response.text();
    assertEquals(sent.some(({ url }) => url.hostname === 'api.razorpay.com'), false);
  });
});

Deno.test('paid charges are credited in turn, and one that may be entered by hand already is only reported', async () => {
  const order = (id: string, fee: string, amount: number) => ({ razorpay_order_id: id, student_id: 'asha', student_fee_id: fee, amount, students: { full_name: 'Asha' } });
  const paid = (id: string, amount: number, amount_refunded = 0) => ({ id, order_id: `order_${id}`, amount, amount_refunded, currency: 'INR', captured: true });
  let owed = 600;
  await withFakes(({ url, method, body }) => {
    const path = url.pathname;
    if (path === '/rest/v1/payment_transactions') return json([order('order_paid', 'one', 600), order('order_twice', 'one', 600), order('order_left', 'one', 600), order('order_broken', 'one', 600), order('order_back', 'two', 50)]);
    if (path === '/rest/v1/payment_links' && method === 'GET') return json([{ link_id: 'plink_1', student_id: 'asha', student_fee_id: 'two', amount: 50, students: null }]);
    if (path === '/rest/v1/fee_payments') return json([]);
    if (path.endsWith('/rpc/recurring_fee_balance')) return json(body.p_fee_id === 'one' ? owed : 50);
    if (path.endsWith('/rpc/credit_online_payment')) { if (body.p_payment_id === 'pay_a') owed = 0; return json({ outcome: 'credited' }); }
    if (path.endsWith('/rpc/credit_payment_link')) return json({ outcome: 'credited' });
    if (path.endsWith('/rpc/record_online_refund')) return json({ outcome: 'recorded' });
    if (path === '/v1/orders/order_paid/payments') return json({ items: [{ id: 'pay_no', captured: false }, paid('pay_a', 60000)] });
    if (path === '/v1/orders/order_twice/payments') return json({ items: [paid('pay_b', 60000)] });
    if (path === '/v1/orders/order_left/payments') return json({ items: [] });
    if (path === '/v1/orders/order_broken/payments') return json({}, 500);
    if (path === '/v1/orders/order_back/payments') return json({ items: [paid('pay_c', 5000, 5000)] });
    if (path === '/v1/payments/pay_c/refunds') return json({ items: [{ id: 'rfnd_1', amount: 5000, status: 'processed' }] });
    if (path === '/v1/payment_links/plink_1') return json({ status: 'paid', payments: [{ payment_id: 'pay_d' }] });
    if (path === '/v1/payments/pay_d') return json(paid('pay_d', 5000));
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    const response = await ask('test-only-key');
    assertEquals(response.status, 200);
    const result = await response.json();
    assertEquals([result.checked, result.failed, result.more], [6, 1, false]);
    const outcomes = Object.fromEntries(result.findings.map((finding: any) => [finding.paymentId, finding.outcome]));
    // The first two were paid for the same fee: whichever is settled first is credited, and the other needs a person.
    assertEquals([outcomes.pay_a, outcomes.pay_b].sort(), ['credited', 'review']);
    assertEquals([outcomes.pay_c, outcomes.pay_d], ['credited', 'credited']);
    assertEquals(sent.filter(({ url }) => url.pathname.endsWith('/rpc/record_online_refund')).map(({ body }) => body),
      [{ p_refund_id: 'rfnd_1', p_payment_id: 'pay_c', p_amount_paise: 5000, p_status: 'processed' }]);
    assertEquals(sent.some(({ url }) => url.hostname === 'smtp.maileroo.com'), false);
  });
});
