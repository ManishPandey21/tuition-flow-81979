import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from './index.ts';

Deno.test('recurring checkout ignores a forged stored amount and uses the saved unpaid balance', async () => {
  const original=globalThis.fetch;
  const env={SUPABASE_URL:'https://database.example.test',SUPABASE_SERVICE_ROLE_KEY:'test-only-key',RAZORPAY_KEY_ID:'test-only-id',RAZORPAY_KEY_SECRET:'test-only-secret'};
  const before=Object.fromEntries(Object.keys(env).map(k=>[k,Deno.env.get(k)]));
  for(const [k,v] of Object.entries(env)) Deno.env.set(k,v);
  const amounts:number[]=[];
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    const request=new Request(input,init),url=new URL(request.url);
    const json=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
    if(url.pathname==='/rest/v1/recurring_payments' && request.method==='GET') return json([{id:'recurring',student_id:'student',student_fee_id:'fee',amount:1,frequency:'monthly',next_payment_date:'2026-12-01',students:{user_id:'user',email:'student@example.test',phone:'+919999999999'}}]);
    if(url.pathname.endsWith('/rpc/recurring_fee_balance')) return json(6000);
    if(url.hostname==='api.razorpay.com'){amounts.push((await request.json()).amount);return json({id:'order_verified',amount:600000,currency:'INR'});}
    if(url.pathname==='/rest/v1/payment_transactions') amounts.push((await request.json()).amount);
    return json({});
  }) as typeof fetch;
  try {
    const response=await handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test-only-key'}}));
    assertEquals(response.status,200);const result=await response.json();
    assertEquals(result.results[0].success,true);assertEquals(amounts,[600000,6000]);
  } finally {globalThis.fetch=original;for(const[k,v] of Object.entries(before)) v===undefined?Deno.env.delete(k):Deno.env.set(k,v);}
});