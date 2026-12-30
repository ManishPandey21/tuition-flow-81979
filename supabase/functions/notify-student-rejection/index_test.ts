import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";

const registrationId = "00000000-0000-4000-8000-000000000010";
const request = () => new Request("https://example.test", {
  method: "POST",
  headers: { Authorization: "Bearer admin-token" },
  body: JSON.stringify({ registrationId }),
});
const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test("rejection notices are not sent for unverified or already-claimed registrations", options, async () => {
  await withFakes(({ url, method }) => {
    if (url.pathname === "/auth/v1/user") return json({ id: "admin" });
    if (url.pathname === "/rest/v1/rpc/staff_member_can") return json(true);
    if (url.pathname === "/rest/v1/student_registrations" && method === "PATCH") return json(null);
    throw new Error("Unexpected request");
  }, async (sent) => {
    const response = await handler(request());
    assertEquals(response.status, 409);
    assertEquals(sent.some(({ url }) => url.hostname === "smtp.maileroo.com"), false);
  });
});

Deno.test("rejection notices use the saved verified address and claim delivery once", options, async () => {
  await withFakes(({ url, method }) => {
    if (url.pathname === "/auth/v1/user") return json({ id: "admin" });
    if (url.pathname === "/rest/v1/rpc/staff_member_can") return json(true);
    if (url.pathname === "/rest/v1/student_registrations" && method === "PATCH") return json({ email: "verified@example.test", first_name: "Saved", last_name: "Student", rejection_reason: null });
    if (url.pathname === "/rest/v1/email_delivery_settings") return json(null);
    if (url.hostname === "smtp.maileroo.com") return json({ id: "message" });
    throw new Error("Unexpected request");
  }, async (sent) => {
    const response = await handler(request());
    assertEquals(response.status, 200);
    const delivery = sent.find(({ url }) => url.hostname === "smtp.maileroo.com");
    assertEquals(String(delivery?.body).includes("verified@example.test"), true);
    assertEquals(String(delivery?.body).includes("attacker@example.test"), false);
  }, { MAILEROO_API_KEY: "test-mail-key" });
});
