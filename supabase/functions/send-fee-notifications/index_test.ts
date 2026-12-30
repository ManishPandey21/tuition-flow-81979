import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";

const feeId = "00000000-0000-4000-8000-000000000020";
const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test("fee notices derive the recipient and charge from saved records", options, async () => {
  await withFakes(({ url, method }) => {
    if (url.pathname === "/auth/v1/user") return json({ id: "admin" });
    if (url.pathname === "/rest/v1/rpc/has_role") return json(true);
    if (url.pathname === "/rest/v1/email_delivery_settings") return json(null);
    if (url.pathname === "/rest/v1/student_fees" && method === "GET") return json({
      id: feeId,
      final_amount: 5000,
      due_date: "2026-12-31",
      fee_structures: { name: "Mathematics" },
      students: { full_name: "Saved Student", parents: [{ full_name: "Saved Parent", email: "saved-parent@example.test", notification_email: null }] },
      fee_payments: [{ amount: 1000 }],
      payment_links: [{ short_url: "https://pay.example.test/saved", status: "active", expires_at: null }],
    });
    if (url.pathname === "/rest/v1/fee_notification_log") return json({});
    if (url.hostname === "smtp.maileroo.com") return json({ id: "message" });
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  }, async (sent) => {
    const response = await handler(new Request("https://example.test", {
      method: "POST",
      headers: { Authorization: "Bearer admin-token" },
      body: JSON.stringify({
        studentFeeId: feeId,
        parentEmail: "attacker@example.test",
        studentName: "Forged",
        feeName: "Forged",
        amount: 1,
        eventType: "due",
        paymentLink: "https://attacker.example.test",
      }),
    }));
    assertEquals(response.status, 200);
    const delivery = sent.find(({ url }) => url.hostname === "smtp.maileroo.com");
    assertEquals(String(delivery?.body).includes("saved-parent@example.test"), true);
    assertEquals(String(delivery?.body).includes("attacker@example.test"), false);
    const log = sent.find(({ url }) => url.pathname === "/rest/v1/fee_notification_log");
    assertEquals(log?.body.parent_email, "saved-parent@example.test");
  }, { MAILEROO_API_KEY: "test-mail-key" });
});
