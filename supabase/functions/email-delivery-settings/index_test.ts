import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";

const options = { sanitizeOps: false, sanitizeResources: false };
const call = (recipient: string) => handler(new Request("https://example.test", {
  method: "POST",
  headers: { Authorization: "Bearer admin-token" },
  body: JSON.stringify({ action: "test", recipient }),
}));

Deno.test("email settings tests are limited to the signed-in administrator address", options, async () => {
  await withFakes(({ url }) => {
    if (url.pathname === "/auth/v1/user") return json({ id: "admin", email: "admin@example.test" });
    if (url.pathname === "/rest/v1/rpc/has_role") return json(true);
    if (url.pathname === "/rest/v1/email_delivery_settings") return json(null);
    if (url.pathname === "/rest/v1/rpc/claim_messaging_settings_test") return json(true);
    if (url.pathname === "/rest/v1/audit_logs") return json({});
    if (url.hostname === "smtp.maileroo.com") return json({ success: true });
    throw new Error("Unexpected request");
  }, async (sent) => {
    const rejected = await call("attacker@example.test");
    assertEquals(rejected.status, 400);
    assertEquals(sent.some(({ url }) => url.pathname.includes("claim_messaging_settings_test")), false);

    const accepted = await call("admin@example.test");
    assertEquals(accepted.status, 200);
    const delivery = sent.find(({ url }) => url.hostname === "smtp.maileroo.com");
    assertEquals(delivery?.body.to[0].address, "admin@example.test");
  }, { MAILEROO_API_KEY: "test-mail-key" });
});
