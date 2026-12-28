import { assertEquals, assertMatch } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from "./index.ts";

Deno.test("photo upload checks actual bytes and size before any storage write", async () => {
  const original = globalThis.fetch;
  let writes = 0;
  globalThis.fetch = (() => { writes++; throw new Error("Unexpected write"); }) as typeof fetch;
  try {
    for (const body of [new TextEncoder().encode('<script>not an image</script>'), new Uint8Array(5 * 1024 * 1024 + 1)]) {
      const response = await handler(new Request("https://example.test", { method: "POST", headers: { "Content-Type": "image/png" }, body }));
      assertEquals(response.status, 400); await response.text();
    }
    assertEquals(writes, 0);
  } finally { globalThis.fetch = original; }
});

Deno.test("valid image is uploaded to a private server-selected path without issuing a token", async () => {
  const original = globalThis.fetch;
  const oldUrl = Deno.env.get('SUPABASE_URL'); const oldKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  Deno.env.set('SUPABASE_URL', 'https://database.example.test'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-only-key');
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8ioAAAAASUVORK5CYII='), c => c.charCodeAt(0));
  let writes=0, allowed=true;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input,init);
    if (new URL(request.url).pathname === '/rest/v1/rpc/claim_registration_attempt') {
      assertEquals(await request.json(), { p_kind: 'photo', p_address: '203.0.113.5' });
      return new Response(String(allowed), { headers: { 'Content-Type': 'application/json' } });
    }
    assertMatch(new URL(request.url).pathname, /^\/storage\/v1\/object\/profile-photos\/student-self\/[0-9a-f-]+\/[0-9a-f-]+\.png$/);
    writes++; await request.arrayBuffer();
    return new Response(JSON.stringify({ Key: 'saved' }), { headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    const response = await handler(new Request('https://example.test', { method:'POST', headers:{'Content-Type':'image/png','cf-connecting-ip':'203.0.113.5','x-forwarded-for':'198.51.100.1'}, body:png }));
    assertEquals(response.status,200); const data=await response.json();
    assertEquals(writes,1); assertEquals(data.token,undefined);
    assertMatch(data.path,new RegExp(`^student-self/${data.registrationId}/`));
    allowed=false;
    const refused = await handler(new Request('https://example.test', { method:'POST', headers:{'Content-Type':'image/png','cf-connecting-ip':'203.0.113.5'}, body:png }));
    assertEquals(refused.status,429); await refused.text(); assertEquals(writes,1);
  } finally {
    globalThis.fetch=original;
    if(oldUrl) Deno.env.set('SUPABASE_URL',oldUrl); else Deno.env.delete('SUPABASE_URL');
    if(oldKey) Deno.env.set('SUPABASE_SERVICE_ROLE_KEY',oldKey); else Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
  }
});