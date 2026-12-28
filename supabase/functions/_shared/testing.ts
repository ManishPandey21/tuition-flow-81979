/** Test helpers: stand-ins for the environment and for every outside request. */
export const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

export interface Outgoing { method: string; url: URL; headers: Headers; body: any }

export async function withFakes(answer: (request: Outgoing) => Response | Promise<Response>, run: (sent: Outgoing[]) => Promise<void>, extra: Record<string, string> = {}) {
  const env: Record<string, string> = {
    SUPABASE_URL: 'https://database.example.test', SUPABASE_SERVICE_ROLE_KEY: 'test-only-key', SUPABASE_ANON_KEY: 'test-only-anon',
    RAZORPAY_KEY_ID: 'test-only-id', RAZORPAY_KEY_SECRET: 'test-only-secret', ...extra,
  };
  const before = Object.keys(env).map((key) => [key, Deno.env.get(key)] as const);
  const originalFetch = globalThis.fetch;
  const sent: Outgoing[] = [];
  Object.entries(env).forEach(([key, value]) => Deno.env.set(key, value));
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const text = await request.text();
    const outgoing = { method: request.method, url: new URL(request.url), headers: request.headers, body: text.startsWith('{') ? JSON.parse(text) : text };
    sent.push(outgoing);
    return answer(outgoing);
  }) as typeof fetch;
  try {
    await run(sent);
  } finally {
    globalThis.fetch = originalFetch;
    before.forEach(([key, value]) => value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value));
  }
}
