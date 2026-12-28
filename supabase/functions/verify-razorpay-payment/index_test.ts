import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { signHmac } from "../_shared/razorpay.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";

Deno.test("payment verification rejects a signed order attached to a different transaction without writes", async () => {
 const originalFetch=globalThis.fetch;
 const oldUrl=Deno.env.get('SUPABASE_URL'); const oldKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 Deno.env.set('SUPABASE_URL','https://database.example.test'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','test-only-key');
 const methods:string[]=[];
 globalThis.fetch=(async (_input: RequestInfo | URL, init?:RequestInit) => {
  methods.push(init?.method || 'GET');
  return new Response(JSON.stringify({id:'00000000-0000-4000-8000-000000000001',razorpay_order_id:'order_actual',status:'pending'}),{headers:{'Content-Type':'application/json'}});
 }) as typeof fetch;
 try {
  const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({transactionId:'00000000-0000-4000-8000-000000000001',razorpayOrderId:'order_other',razorpayPaymentId:'pay_valid',razorpaySignature:'signed_value'})}));
  assertEquals(response.status,400); await response.text(); assertEquals(methods,['GET']);
 } finally {
  globalThis.fetch=originalFetch;
  if(oldUrl) Deno.env.set('SUPABASE_URL',oldUrl); else Deno.env.delete('SUPABASE_URL');
  if(oldKey) Deno.env.set('SUPABASE_SERVICE_ROLE_KEY',oldKey); else Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
 }
});

const transactionId = '00000000-0000-4000-8000-000000000001';
const paidOrder = { id: transactionId, student_id: 'student', student_fee_id: 'fee', amount: 500, currency: 'INR', razorpay_order_id: 'order_actual' };
const confirm = (razorpaySignature: string) => handler(new Request('https://example.test', { method: 'POST', body: JSON.stringify({ transactionId, razorpayOrderId: 'order_actual', razorpayPaymentId: 'pay_valid', razorpaySignature }) }));
const credit = { p_order_id: 'order_actual', p_payment_id: 'pay_valid', p_amount_paise: 50000, p_currency: 'INR' };

Deno.test('a confirmed payment that was never credited is credited on retry', async () => {
  await withFakes(({ url }) => {
    if (url.pathname.endsWith('/payment_transactions')) return json({ ...paidOrder, status: 'successful', razorpay_payment_id: 'pay_valid' });
    if (url.pathname.endsWith('/rpc/credit_online_payment')) return json({ outcome: 'credited' });
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    const response = await confirm('signed_value');
    assertEquals(response.status, 200); await response.text();
    assertEquals(sent.at(-1)!.body, { ...credit, p_signature: null });
  });
});

Deno.test('the payer sees success and no second receipt when the webhook was first, and a forged signature credits nothing', async () => {
  await withFakes(({ url }) => {
    if (url.pathname.endsWith('/payment_transactions')) return json({ ...paidOrder, status: 'pending', razorpay_payment_id: null });
    if (url.hostname === 'api.razorpay.com') return json({ order_id: 'order_actual', status: 'captured', currency: 'INR', amount: 50000 });
    if (url.pathname.endsWith('/rpc/credit_online_payment')) return json({ outcome: 'already' });
    throw new Error(`Unexpected test request: ${url}`);
  }, async (sent) => {
    let response = await confirm('0'.repeat(64));
    assertEquals([response.status, sent.length], [400, 1]); await response.text();
    const signature = await signHmac('test-only-secret', 'order_actual|pay_valid');
    response = await confirm(signature);
    assertEquals([response.status, await response.json()], [200, { success: true, transactionId, paymentId: 'pay_valid' }]);
    assertEquals(sent.at(-1)!.body, { ...credit, p_signature: signature });
  });
});
