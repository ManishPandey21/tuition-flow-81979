import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { escapeHtml, safeEmailUrl } from "../_shared/emailSafety.ts";
import { handler as rejection } from "../notify-student-rejection/index.ts";
import { handler as recurring } from "../process-recurring-payments/index.ts";
import { handler as fees } from "../send-fee-notifications/index.ts";
import { handler as checks } from "../check-fee-notifications/index.ts";
import { handler as adminNotice } from "../notify-admin-new-student/index.ts";
import { handler as registration } from "../notify-student-registration/index.ts";

Deno.test("selected notification and recurring handlers reject unauthenticated callers without sending", async () => {
 const originalFetch = globalThis.fetch;
 let calls=0;
 globalThis.fetch = (() => { calls++; throw new Error("Unexpected outbound effect"); }) as typeof fetch;
 try {
  for (const handler of [rejection, recurring, fees, checks]) {
   const response = await handler(new Request("https://example.test", {method:"POST", body: JSON.stringify({email:"attacker@example.test"})}));
   assertEquals(response.status,403); await response.text();
  }
  for (const handler of [adminNotice,registration]) {
   const response = await handler(new Request("https://example.test", {method:"POST", body:JSON.stringify({adminEmail:"attacker@example.test",email:"attacker@example.test"})}));
   assertEquals(response.status,403); await response.text();
  }
  assertEquals(calls,0);
 } finally { globalThis.fetch=originalFetch; }
});

Deno.test("email text and URL attributes are encoded", () => {
 assertEquals(escapeHtml('<a href="bad">'), '&lt;a href=&quot;bad&quot;&gt;');
 assertEquals(safeEmailUrl('https://example.test/?a=1&b=2'), 'https://example.test/?a=1&amp;b=2');
});
