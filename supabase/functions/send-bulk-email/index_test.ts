import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from "./index.ts";

const userId = "00000000-0000-4000-8000-000000000001";
const payload = {
  recipientType: "single",
  recipientAudience: "students",
  recipientFilter: { type: "single", studentId: userId },
  recipients: [{ email: "attacker@example.test", name: "Forged", type: "student" }],
  subject: "Test notice",
  body: "<p>Test notice</p>",
};

const respond = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json" },
});

Deno.test({
  name: "bulk emails require an administrator and deliver only to resolved school records",
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    const originalFetch = globalThis.fetch;
    const envNames = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "MAILEROO_API_KEY"];
    const originals = envNames.map(name => Deno.env.get(name));
    Deno.env.set("SUPABASE_URL", "https://database.example.test");
    Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-service-key");
    Deno.env.set("MAILEROO_API_KEY", "test-mail-key");
    try {
      for (const scenario of ["missing", "malformed", "invalid", "student", "parent", "teacher", "role-error", "admin"]) {
        const paths: string[] = [];
        let deliveredTo = "";
        globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(input instanceof Request ? input.url : String(input));
          paths.push(url.pathname);
          if (url.pathname === "/auth/v1/user") {
            if (scenario === "invalid") return respond({ message: "Invalid token" }, 401);
            return respond({ id: userId, user_metadata: { role: "admin" } });
          }
          if (url.pathname === "/rest/v1/rpc/has_role") {
            assertEquals(JSON.parse(String(init?.body)), { _user_id: userId, _role: "admin" });
            if (scenario === "role-error") return respond({ message: "Unavailable" }, 500);
            return respond(scenario === "admin");
          }
          if (scenario !== "admin") throw new Error("Unauthorized caller reached a side effect");
          if (url.pathname === "/rest/v1/students") return respond([{ id: userId, full_name: "Saved Student", email: "saved@example.test", notification_email: null, grade: "10", board: "CBSE" }]);
          if (url.pathname === "/rest/v1/email_delivery_settings") return respond(null);
          if (url.pathname === "/rest/v1/email_logs" && init?.method === "POST") return respond({ id: userId });
          if (url.pathname === "/rest/v1/email_logs") return respond({});
          if (url.pathname === "/rest/v1/email_tracking_events") return respond([]);
          if (url.hostname === "smtp.maileroo.com") {
            deliveredTo = JSON.parse(String(init?.body)).to[0].address;
            return respond({ success: true, message_id: "test-message" });
          }
          throw new Error(`Unexpected request: ${url.pathname}`);
        }) as typeof fetch;

        const authorization = scenario === "missing" ? undefined
          : scenario === "malformed" ? "Basic test" : `Bearer test-${scenario}`;
        const response = await handler(new Request("https://example.test", {
          method: "POST",
          headers: authorization ? { Authorization: authorization } : {},
          body: JSON.stringify(payload),
        }));
        assertEquals(response.headers.get("Access-Control-Allow-Origin"), "*");
        if (scenario === "admin") {
          assertEquals(response.status, 200);
          const result = await response.json();
          assertEquals(result.sent, 1);
          assertEquals(deliveredTo, "saved@example.test");
          assertEquals(paths.filter(path => path === "/api/v2/emails").length, 1);
        } else {
          const unauthenticated = ["missing", "malformed", "invalid"].includes(scenario);
          assertEquals(response.status, unauthenticated ? 401 : 403);
          assertEquals(paths, scenario === "missing" || scenario === "malformed" ? []
            : scenario === "invalid" ? ["/auth/v1/user"]
            : ["/auth/v1/user", "/rest/v1/rpc/has_role"]);
        }
      }
    } finally {
      globalThis.fetch = originalFetch;
      envNames.forEach((name, i) => {
        if (originals[i] === undefined) Deno.env.delete(name);
        else Deno.env.set(name, originals[i]!);
      });
    }
  },
});
