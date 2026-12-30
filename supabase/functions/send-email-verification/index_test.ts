import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from "./index.ts";
import { json, withFakes } from "../_shared/testing.ts";

const id = "00000000-0000-4000-8000-000000000001";
const access = "00000000-0000-4000-8000-000000000002";
const saved = {
  email: "student@example.test", first_name: "New", last_name: "Student", parent_email: "parent@example.test", parent_name: "Parent",
  student_verification_token: "student-code", parent_verification_token: "parent-code",
};
const env = { SUPABASE_URL: "https://database.example.test", SUPABASE_SERVICE_ROLE_KEY: "service", MAILEROO_API_KEY: "mail" };

const send = async (authorization: string, body: unknown, alreadySent = false, mailWorks: boolean | string = true) => {
  const originalFetch = globalThis.fetch;
  const originalEnv = Object.fromEntries(Object.keys(env).map((key) => [key, Deno.env.get(key)]));
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  const recipients: string[] = [];
  const updates: any[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    if (url.hostname === "smtp.maileroo.com") {
      const address = (await request.json()).to[0].address;
      recipients.push(address);
      return json({}, mailWorks === true || mailWorks === address ? 200 : 500);
    }
    if (url.pathname === "/auth/v1/user") return json({ message: "Invalid session" }, 401);
    if (url.pathname === "/rest/v1/student_registrations") {
      if (request.method !== "GET") updates.push(await request.json());
      if (url.searchParams.has("registration_access_token") && url.searchParams.get("registration_access_token") !== `eq.${access}`) return json(null);
      const unmatched = alreadySent && url.searchParams.get("verification_sent_at") === "is.null";
      return unmatched
        ? json({ code: "PGRST116", details: "The result contains 0 rows", message: "No rows" }, 406)
        : json(saved);
    }
    return json([]);
  }) as typeof fetch;
  try {
    const response = await handler(new Request("https://example.test", { method: "POST", headers: { Authorization: authorization }, body: JSON.stringify(body) }));
    await response.text();
    return { status: response.status, recipients, updates };
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
  }
};
const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test("applicants reach only the saved addresses", options, async () => {
  const { status, recipients } = await send("Bearer anon", { registrationId: id, registrationAccessToken: access, studentEmail: "attacker@example.test", parentEmail: "attacker@example.test", sendToParent: false });
  assertEquals(status, 200);
  assertEquals(recipients, ["student@example.test", "parent@example.test"]);
});

Deno.test("applicants cannot send twice, administrators can remind", options, async () => {
  const repeat = await send("Bearer anon", { registrationId: id, registrationAccessToken: access }, true);
  assertEquals([repeat.status, repeat.recipients], [409, []]);
  const reminder = await send("Bearer service", { registrationId: id, sendToStudent: false, isReminder: true }, true);
  assertEquals([reminder.status, reminder.recipients], [200, ["parent@example.test"]]);
});

Deno.test("a provider failure lets the applicant retry", options, async () => {
  const { status, updates } = await send("Bearer anon", { registrationId: id, registrationAccessToken: access }, false, false);
  assertEquals(status, 500);
  assertEquals(updates.at(-1), { verification_sent_at: null });
});

Deno.test("knowing a registration ID alone cannot trigger verification", options, async () => {
  const missing = await send("Bearer anon", { registrationId: id });
  assertEquals([missing.status, missing.recipients, missing.updates], [403, [], []]);
  const wrong = await send("Bearer anon", { registrationId: id, registrationAccessToken: id });
  assertEquals([wrong.status, wrong.recipients], [409, []]);
});

Deno.test("a partial send cannot be repeated by the applicant", options, async () => {
  const { status, recipients, updates } = await send("Bearer anon", { registrationId: id, registrationAccessToken: access }, false, "student@example.test");
  assertEquals([status, recipients], [500, ["student@example.test", "parent@example.test"]]);
  assertEquals(updates.length, 1);
});

Deno.test("a reminder restarts the link's lifetime only when an email went out", options, async () => {
  const sent = await send("Bearer service", { registrationId: id, isReminder: true }, true);
  assertEquals([sent.status, sent.updates.length, typeof sent.updates[0].verification_sent_at], [200, 1, "string"]);
  const failed = await send("Bearer service", { registrationId: id, isReminder: true }, true, false);
  assertEquals([failed.status, failed.updates], [500, []]);
});


const capabilityRegistrationId = "00000000-0000-4000-8000-000000000030";
const capabilityToken = "00000000-0000-4000-8000-000000000031";

Deno.test("public verification requests require the registration capability", options, async () => {
  await withFakes(() => json({}), async (sent) => {
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({ registrationId: capabilityRegistrationId }),
    }));
    assertEquals(response.status, 403);
    assertEquals(sent.length, 0);
  });
});

Deno.test("a wrong registration capability cannot trigger verification mail", options, async () => {
  await withFakes(({ url, method }) => {
    if (url.pathname === "/rest/v1/student_registrations" && method === "PATCH") return json(null);
    throw new Error("Unexpected request");
  }, async (sent) => {
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      body: JSON.stringify({ registrationId: capabilityRegistrationId, registrationAccessToken: capabilityToken }),
    }));
    assertEquals(response.status, 409);
    assertEquals(sent.some(({ url }) => url.hostname === "smtp.maileroo.com"), false);
  });
});
