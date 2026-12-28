import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from './index.ts';

Deno.test('knowing another registration ID does not permit an admin alert', async () => {
  const original=globalThis.fetch; let requests=0;
  globalThis.fetch=(()=>{requests++;throw new Error('Unexpected request');}) as typeof fetch;
  try {
    const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({registrationId:'00000000-0000-4000-8000-000000000001'})}));
    assertEquals(response.status,403);await response.text();assertEquals(requests,0);
  } finally {globalThis.fetch=original;}
});

Deno.test('wrong submission permission cannot send an admin alert', async () => {
  const original=globalThis.fetch;
  const oldUrl=Deno.env.get('SUPABASE_URL'),oldKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  Deno.env.set('SUPABASE_URL','https://database.example.test');Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','test-only-key');
  let requests=0;
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    const url=new URL(new Request(input,init).url);
    assertEquals(url.searchParams.get('registration_access_token'),'eq.00000000-0000-4000-8000-000000000002');
    assertEquals(url.searchParams.get('admin_notified_at'),'is.null');
    requests++;return new Response(JSON.stringify(null),{headers:{'Content-Type':'application/json'}});
  }) as typeof fetch;
  try {
    const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({registrationId:'00000000-0000-4000-8000-000000000001',registrationAccessToken:'00000000-0000-4000-8000-000000000002'})}));
    assertEquals(response.status,403);await response.text();assertEquals(requests,1);
  } finally {globalThis.fetch=original;if(oldUrl)Deno.env.set('SUPABASE_URL',oldUrl);else Deno.env.delete('SUPABASE_URL');if(oldKey)Deno.env.set('SUPABASE_SERVICE_ROLE_KEY',oldKey);else Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');}
});