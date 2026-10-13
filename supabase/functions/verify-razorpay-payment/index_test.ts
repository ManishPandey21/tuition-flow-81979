import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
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
