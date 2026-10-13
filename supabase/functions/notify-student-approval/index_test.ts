import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from "./index.ts";

Deno.test("approval emails reject public and user callers before any outbound request", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-server-only-key");
  let calls = 0;
  globalThis.fetch = (() => { calls++; throw new Error("Unexpected outbound request"); }) as typeof fetch;
  try {
    for (const authorization of [undefined, "Bearer anon-key", "Bearer user-session", "Bearer forged-admin"]) {
      const response = await handler(new Request("https://example.test", {
        method: "POST",
        headers: authorization ? { Authorization: authorization } : {},
        body: JSON.stringify({ studentEmail: "attacker@example.test", studentPassword: "fake-password" }),
      }));
      assertEquals(response.status, 401);
    }
    assertEquals(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey) Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", originalKey);
    else Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
  }
});

Deno.test("trusted approval caller must reference an approved registration", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const originalUrl = Deno.env.get("SUPABASE_URL");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-server-only-key");
  Deno.env.set("SUPABASE_URL", "https://database.example.test");
  const paths: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    paths.push(url.pathname);
    return new Response(JSON.stringify({ approval_status: "pending", email: "family@example.test" }), {
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  try {
    const headers = { Authorization: "Bearer test-server-only-key" };
    const invalid = await handler(new Request("https://example.test", {
      method: "POST", headers, body: JSON.stringify({ studentEmail: "attacker@example.test" }),
    }));
    assertEquals(invalid.status, 400);
    assertEquals(paths.length, 0);
    const pending = await handler(new Request("https://example.test", {
      method: "POST", headers,
      body: JSON.stringify({ registrationId: "00000000-0000-4000-8000-000000000001", studentPassword: "generated-password" }),
    }));
    assertEquals(pending.status, 403);
    assertEquals(paths, ["/rest/v1/student_registrations"]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey) Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", originalKey);
    else Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
    if (originalUrl) Deno.env.set("SUPABASE_URL", originalUrl);
    else Deno.env.delete("SUPABASE_URL");
  }
});