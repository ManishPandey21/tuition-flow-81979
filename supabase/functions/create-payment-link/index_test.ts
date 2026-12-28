import { assertEquals } from 'https://deno.land/std@0.190.0/testing/asserts.ts';
import { json, withFakes } from '../_shared/testing.ts';
import { handler } from './index.ts';

Deno.test('a payment link charges the unpaid balance and stays within Razorpay limits', async () => {
  await withFakes(({ url, body }) => {
    if (url.pathname === '/auth/v1/user') return json({ id: 'head' });
    if (url.pathname.endsWith('/rpc/has_role')) return json(true);
    if (url.pathname.endsWith('/student_fees')) return json({ final_amount: 1000 });
    if (url.pathname.endsWith('/fee_payments')) return json([{ amount: 600 }, { amount: -100 }]);
    if (url.hostname === 'api.razorpay.com') return json({ id: 'plink_1', short_url: 'https://rzp.example.test/1', amount: body.amount, currency: 'INR' });
    if (url.pathname.endsWith('/payment_links')) return json({ id: 'saved' });
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    const ask = (expiresAt: string | null) => handler(new Request('https://example.test', {
      method: 'POST', headers: { Authorization: 'Bearer session' },
      body: JSON.stringify({ studentId: '00000000-0000-4000-8000-000000000001', studentFeeId: '00000000-0000-4000-8000-000000000002', description: 'Fee', expiresAt }),
    }));
    for (const [expiresAt, status] of [[null, 200], [new Date(Date.now() + 864e5).toISOString(), 200], [new Date(Date.now() + 6e5).toISOString(), 400]] as const) {
      const response = await ask(expiresAt);
      assertEquals(response.status, status); await response.text();
    }
    const links = sent.filter(({ url }) => url.hostname === 'api.razorpay.com').map(({ body }) => body);
    assertEquals(links.map((link) => [link.amount, link.reference_id.length <= 40]), [[50000, true], [50000, true]]);
    assertEquals(new Set(links.map((link) => link.reference_id)).size, 2);
  });
});
