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

Deno.test("a confirmed payment that was never credited is credited once on retry", async () => {
 const originalFetch=globalThis.fetch;
 const keys=['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY']; const saved=keys.map(key=>Deno.env.get(key));
 Deno.env.set('SUPABASE_URL','https://database.example.test'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','test-only-key');
 const transaction={id:'00000000-0000-4000-8000-000000000001',student_id:'student',student_fee_id:'fee',amount:500,razorpay_order_id:'order_actual',razorpay_payment_id:'pay_valid',status:'successful'};
 const credits:Record<string,unknown>[]=[];
 const json=(data:unknown)=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
 globalThis.fetch=(async (input: RequestInfo | URL, init?:RequestInit) => {
  const url=new URL(input instanceof Request?input.url:String(input));
  if(url.pathname==='/rest/v1/payment_transactions') return json(transaction);
  if(url.pathname==='/rest/v1/fee_payments'){ if((init?.method||'GET')==='GET') return json(credits); credits.push(JSON.parse(String(init?.body))); return new Response(null,{status:201}); }
  throw new Error(`Unexpected test request: ${url.pathname}`);
 }) as typeof fetch;
 try {
  for(const _ of [1,2]){
   const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({transactionId:transaction.id,razorpayOrderId:'order_actual',razorpayPaymentId:'pay_valid',razorpaySignature:'signed_value'})}));
   assertEquals(response.status,200); await response.text();
  }
  assertEquals(credits.map(({id,amount,student_fee_id,transaction_id})=>({id,amount,student_fee_id,transaction_id})),[{id:transaction.id,amount:500,student_fee_id:'fee',transaction_id:'pay_valid'}]);
 } finally {
  globalThis.fetch=originalFetch;
  keys.forEach((key,i)=>saved[i]===undefined?Deno.env.delete(key):Deno.env.set(key,saved[i]!));
 }
});
