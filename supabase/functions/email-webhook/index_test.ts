import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { signHmac } from "../_shared/razorpay.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";

const secret = "test-only-webhook-secret";
const opened = JSON.stringify({ event_type: "opened", message_id: "m1", message_reference_id: "r1", event_data: { user_agent: "x" } });
const call = (body: string, signature?: string) =>
  handler(new Request("https://example.test", { method: "POST", headers: signature ? { "x-maileroo-signature": signature } : {}, body }));
const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test("delivery updates without a valid signature change nothing", options, async () => {
  await withFakes(() => json({}), async (sent) => {
    for (const signature of [undefined, "", "0".repeat(64), await signHmac("other", opened), await signHmac(secret, opened + " ")]) {
      const response = await call(opened, signature);
      assertEquals(response.status, 401);
      await response.text();
    }
    assertEquals(sent.length, 0);
  }, { MAILEROO_WEBHOOK_SECRET: secret });
});

Deno.test("nothing is accepted before the secret is set", options, async () => {
  await withFakes(() => json({}), async (sent) => {
    const response = await call(opened, await signHmac("", opened).catch(() => ""));
    assertEquals([response.status, sent.length], [500, 0]);
    await response.text();
  }, { MAILEROO_WEBHOOK_SECRET: "" });
});

Deno.test("a signed update is recorded against our own record of the send", options, async () => {
  await withFakes(({ method, url }) => {
    if (method === "GET" && url.pathname.endsWith("/email_tracking_events")) return json([{ email_log_id: "log", recipient_email: "family@example.test", maileroo_message_id: "r1" }]);
    if (method === "GET") return json({ delivery_stats: { sent: 3, opened: 1 } });
    return json(null, 201);
  }, async (sent) => {
    const response = await call(opened, await signHmac(secret, opened));
    assertEquals(response.status, 200);
    await response.text();
    const [event, stats] = sent.filter(({ method }) => method !== "GET").map(({ body }) => body);
    assertEquals([event.recipient_email, event.event_type], ["family@example.test", "opened"]);
    assertEquals(stats.delivery_stats, { sent: 3, opened: 2 });
  }, { MAILEROO_WEBHOOK_SECRET: secret });
});

Deno.test("signed updates we do not track are acknowledged", options, async () => {
  await withFakes(() => json({}), async (sent) => {
    const body = JSON.stringify({ event_type: "deferred", message_id: "m1" });
    const response = await call(body, await signHmac(secret, body));
    assertEquals([response.status, sent.length], [200, 0]);
    await response.text();
  }, { MAILEROO_WEBHOOK_SECRET: secret });
});
