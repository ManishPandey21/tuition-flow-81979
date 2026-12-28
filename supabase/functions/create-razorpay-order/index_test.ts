import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from "./index.ts";

Deno.test("online orders derive the full balance and reject mismatched or settled fees", async () => {
  const originalFetch = globalThis.fetch;
  const keys = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"];
  const saved = keys.map((key) => Deno.env.get(key));
  keys.forEach((key) => Deno.env.set(key, key === "SUPABASE_URL" ? "https://database.example.test" : "test-key"));
  const studentId = "00000000-0000-4000-8000-000000000001";
  const feeId = "00000000-0000-4000-8000-000000000002";
  const userId = "00000000-0000-4000-8000-000000000003";
  let mode = "unpaid";
  let caller = "student";
  let providerAmount = 0;
  let transactionAmount = 0;
  let outboundOrders = 0;
  const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === "/auth/v1/user") return json({ id: userId });
    if (url.pathname === "/rest/v1/students") return json({ user_id: caller === "student" ? userId : "someone-else" });
    if (url.pathname === "/rest/v1/rpc/has_role") return json(false);
    if (url.pathname === "/rest/v1/rpc/parent_has_access_to_student") return json(caller === "parent");
    if (url.pathname === "/rest/v1/student_fees") {
      assertEquals(url.searchParams.get("student_id"), `eq.${studentId}`);
      return json(mode === "mismatch" ? null : { id: feeId, student_id: studentId, final_amount: "6000.25" });
    }
    if (url.pathname === "/rest/v1/fee_payments") {
      if (mode === "error") return new Response(JSON.stringify({ message: "read failed" }), { status: 500 });
      return json([{ amount: mode === "settled" ? "6000.25" : "1000.10" }]);
    }
    if (url.hostname === "api.razorpay.com") {
      outboundOrders++;
      const body = JSON.parse(String(init?.body));
      providerAmount = body.amount;
      return json({ id: "order_test", amount: body.amount, currency: "INR" });
    }
    if (url.pathname === "/rest/v1/payment_transactions") {
      const body = JSON.parse(String(init?.body));
      transactionAmount = body.amount;
      return json({ id: "transaction_test" });
    }
    throw new Error(`Unexpected test request: ${url.pathname}`);
  }) as typeof fetch;
  try {
    for (const clientAmount of [1, 9999999, undefined]) {
      const response = await handler(new Request("https://example.test", {
        method: "POST", headers: { Authorization: "Bearer test-session" },
        body: JSON.stringify({ studentId, studentFeeId: feeId, amount: clientAmount, email: "test@example.test", contact: "919999999999" }),
      }));
      assertEquals(response.status, 200);
      assertEquals(providerAmount, 500015);
      assertEquals(transactionAmount, 5000.15);
    }
    assertEquals(outboundOrders, 3);
    for (const [who, status] of [["parent", 200], ["stranger", 403]] as const) {
      caller = who;
      const response = await handler(new Request("https://example.test", {
        method: "POST", headers: { Authorization: "Bearer test-session" },
        body: JSON.stringify({ studentId, studentFeeId: feeId, email: "test@example.test", contact: "919999999999" }),
      }));
      assertEquals(response.status, status, who);
      const body = await response.json();
      if (status === 200) assertEquals(body, { orderId: "order_test", amount: 500015, currency: "INR", transactionId: "transaction_test", keyId: "test-key" });
    }
    assertEquals(outboundOrders, 4);
    caller = "student";
    for (const failure of ["mismatch", "settled", "error"]) {
      mode = failure;
      const response = await handler(new Request("https://example.test", {
        method: "POST", headers: { Authorization: "Bearer test-session" },
        body: JSON.stringify({ studentId, studentFeeId: feeId, amount: 1, email: "test@example.test", contact: "919999999999" }),
      }));
      assertEquals(response.status, 400);
      assertEquals(outboundOrders, 4);
    }
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => saved[i] === undefined ? Deno.env.delete(key) : Deno.env.set(key, saved[i]!));
  }
});