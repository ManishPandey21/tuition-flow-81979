import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { handler } from "./index.ts";

const env = { SUPABASE_URL: "https://database.example.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
const registration = {
  id: "00000000-0000-4000-8000-000000000001", approval_status: "pending",
  student_email_verified: true, parent_email_verified: true,
  first_name: "New", last_name: "Student", email: "new@example.test",
  parent_name: "Parent", parent_email: "parent@example.test",
};
type Account = { id: string; email: string; role: string };
type Call = { method: string; path: string; body: any };

// Runs one approval against an in-memory stand-in for the auth and database APIs.
const approve = async (overrides: Record<string, unknown> = {}, accounts: Account[] = [], failTable = "") => {
  const originalFetch = globalThis.fetch;
  const originalEnv = Object.fromEntries(Object.keys(env).map((key) => [key, Deno.env.get(key)]));
  for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
  const calls: Call[] = [];
  let created = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    const body = text ? JSON.parse(text) : undefined;
    const path = url.pathname;
    if (request.method !== "GET") calls.push({ method: request.method, path, body });
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    if (path === "/auth/v1/user") return json({ id: "admin", aud: "authenticated" });
    if (path.endsWith("/rpc/staff_can")) return json(true);
    if (path === "/auth/v1/admin/users" && request.method === "GET") return json({ users: accounts, aud: "authenticated" });
    if (path === "/auth/v1/admin/users") return json({ id: `00000000-0000-4000-9000-00000000000${++created}`, email: body.email });
    if (path === `/rest/v1/${failTable}`) return json({ message: "Simulated failure" }, 400);
    if (path === "/rest/v1/student_registrations" && request.method === "GET") return json({ ...registration, ...overrides });
    if (path === "/rest/v1/user_roles" && request.method === "GET") {
      return json(accounts.filter(({ id }) => url.searchParams.get("user_id") === `eq.${id}`).map(({ role }) => ({ role })));
    }
    if (path === "/rest/v1/students" && request.method === "POST") return json({ id: "student-record" }, 201);
    return json({});
  }) as typeof fetch;
  try {
    const response = await handler(new Request("https://example.test", {
      method: "POST", headers: { Authorization: "Bearer admin-session" }, body: JSON.stringify({ registrationId: registration.id }),
    }));
    const result = await response.json();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { status: response.status, result, changes: calls.filter(({ path }) => !path.endsWith("/rpc/staff_can")) };
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) value === undefined ? Deno.env.delete(key) : Deno.env.set(key, value);
  }
};
const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test("approval refuses unverified or reviewed registrations without changes", options, async () => {
  for (const overrides of [{ student_email_verified: false }, { parent_email_verified: false }, { approval_status: "approved" }, { approval_status: "rejected" }]) {
    const { status, changes } = await approve(overrides);
    assertEquals(status, 409);
    assertEquals(changes, []);
  }
});

Deno.test("approval never touches an existing account that uses the student email", options, async () => {
  for (const role of ["student", "teacher", "admin", "parent"]) {
    const { status, changes } = await approve({ email: "Victim@example.test" }, [{ id: "victim", email: "victim@example.test", role }]);
    assertEquals(status, 409);
    assertEquals(changes, []);
  }
});

Deno.test("approval refuses to link staff or student accounts as the parent", options, async () => {
  for (const role of ["student", "teacher", "admin"]) {
    const { status, changes } = await approve({}, [{ id: "existing", email: "parent@example.test", role }]);
    assertEquals(status, 409);
    assertEquals(changes, []);
  }
});

Deno.test("a second child is linked to the existing parent without resetting it", options, async () => {
  const { status, result, changes } = await approve({}, [{ id: "existing", email: "parent@example.test", role: "parent" }]);
  assertEquals(status, 200);
  assertEquals(result.existingParentLinked, true);
  assertEquals(changes.filter(({ path }) => path.startsWith("/auth/")).map(({ method, body }) => [method, body.email]), [["POST", "new@example.test"]]);
  assertEquals(changes.find(({ path }) => path === "/rest/v1/parents")?.body.user_id, "existing");
  assertEquals(changes.find(({ path }) => path.endsWith("/notify-student-approval"))?.body.parentPassword, null);
});

Deno.test("a new family gets two new accounts", options, async () => {
  const { status, changes } = await approve();
  assertEquals(status, 200);
  assertEquals(changes.filter(({ path }) => path === "/auth/v1/admin/users").map(({ body }) => body.email), ["new@example.test", "parent@example.test"]);
});

Deno.test("one shared email creates one account", options, async () => {
  const { status, changes } = await approve({ parent_email: "new@example.test" });
  assertEquals(status, 200);
  assertEquals(changes.filter(({ path }) => path === "/auth/v1/admin/users").length, 1);
});

Deno.test("a failure removes only what this approval created", options, async () => {
  const { status, changes } = await approve({}, [{ id: "existing", email: "parent@example.test", role: "parent" }], "parents");
  assertEquals(status, 500);
  const deleted = changes.filter(({ method }) => method === "DELETE").map(({ path }) => path);
  assert(deleted.includes("/rest/v1/students"));
  assert(deleted.includes("/auth/v1/admin/users/00000000-0000-4000-9000-000000000001"));
  assert(!deleted.some((path) => path.endsWith("/existing")));
});
