import { assert, assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { json, withFakes } from "../_shared/testing.ts";
import { handler } from "./index.ts";
import { handler as teacherHandler } from "../register-teacher/index.ts";
import { handler as staffHandler } from "../register-staff/index.ts";

const studentId = "00000000-0000-4000-8000-000000000001";
const input = { studentEmail: "asha@example.test", studentFullName: "Asha", studentId, parentEmail: "Mum@example.test", parentFullName: "Mum" };
type Setup = { admin?: boolean; accounts?: { id: string; email: string; role: string }[]; fail?: string; mailFails?: boolean };

const register = async ({ admin = true, accounts = [], fail, mailFails }: Setup = {}, run = handler, body: unknown = input) => {
  let outcome: any;
  let made = 0;
  await withFakes(({ method, url, body: sent }) => {
    const path = url.pathname;
    if (path === "/auth/v1/user") return json({ id: "admin", aud: "authenticated" });
    if (path.endsWith("/rpc/has_role")) return json(admin);
    if (path === "/auth/v1/admin/users" && method === "GET") return json({ users: accounts, aud: "authenticated" });
    if (path === "/auth/v1/admin/users") return json({ id: `00000000-0000-4000-9000-00000000000${++made}`, email: sent.email });
    if (url.host === "smtp.maileroo.com") return mailFails ? json({}, 500) : json({ success: true });
    if (method === "PATCH" && path === `/rest/v1/${fail}`) return json({ message: "Simulated failure" }, 400);
    if (method === "GET" && path === "/rest/v1/students") return json({ user_id: null, parents: [{ id: "form-row", email: "mum@example.test", user_id: null }] });
    if (method === "GET" && path === "/rest/v1/teachers") return json({ user_id: null });
    if (method === "GET" && path === "/rest/v1/email_delivery_settings") return json(null);
    if (method === "GET" && path === "/rest/v1/user_roles") return json(accounts.map(({ role }) => ({ role })));
    return json({});
  }, async (sent) => {
    const response = await run(new Request("https://example.test", { method: "POST", headers: { Authorization: "Bearer session" }, body: JSON.stringify(body) }));
    outcome = { status: response.status, result: await response.json(), sent: sent.filter(({ url }) => !url.pathname.endsWith("/rpc/has_role")) };
  }, { MAILEROO_API_KEY: "test-only-mail" });
  return {
    ...outcome,
    calls: (method: string, path: string) => outcome.sent.filter((call: any) => call.method === method && call.url.pathname === path),
    mails: outcome.sent.filter((call: any) => call.url.host === "smtp.maileroo.com"),
  };
};
const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test("a new student and parent each get their own password by email, and the parent row is reused", options, async () => {
  const { status, result, calls, mails } = await register();
  assertEquals(status, 200);
  assertEquals([result.studentEmailed, result.parentEmailed], [true, true]);
  const passwords = calls("POST", "/auth/v1/admin/users").map(({ body }: any) => body.password);
  assertEquals(new Set(passwords).size, 2);
  passwords.forEach((password: string, index: number) => assert(mails[index].body.html.includes(password.replace(/&/g, "&amp;"))));
  assertEquals(calls("POST", "/rest/v1/parents").length, 0);
  assertEquals(calls("PATCH", "/rest/v1/parents")[0].url.searchParams.get("id"), "eq.form-row");
  assertEquals(JSON.stringify(result).includes(passwords[0]), false);
});

Deno.test("a second child is linked to the existing parent account", options, async () => {
  const { result, calls, mails } = await register({ accounts: [{ id: "mum", email: "mum@example.test", role: "parent" }] });
  assertEquals([result.parentUserId, result.parentEmailed], ["mum", null]);
  assertEquals(calls("POST", "/auth/v1/admin/users").length, 1);
  assertEquals(mails.length, 1);
});

Deno.test("staff accounts and used emails are refused before anything is created", options, async () => {
  for (const account of [{ id: "x", email: "mum@example.test", role: "teacher" }, { id: "x", email: "asha@example.test", role: "student" }]) {
    const { status, calls } = await register({ accounts: [account] });
    assertEquals(status, 409);
    assertEquals(calls("POST", "/auth/v1/admin/users").length, 0);
  }
});

Deno.test("a failure part-way removes only the accounts just created", options, async () => {
  const { status, sent } = await register({ fail: "students", accounts: [{ id: "mum", email: "mum@example.test", role: "parent" }] });
  assertEquals(status, 500);
  assertEquals(sent.filter((call: any) => call.method === "DELETE").map((call: any) => call.url.pathname), ["/auth/v1/admin/users/00000000-0000-4000-9000-000000000001"]);
});

Deno.test("a mail failure is reported while the accounts stay", options, async () => {
  const { status, result, sent } = await register({ mailFails: true });
  assertEquals([status, result.studentEmailed, result.parentEmailed], [200, false, false]);
  assertEquals(sent.some((call: any) => call.method === "DELETE"), false);
});

Deno.test("only an administrator can register people", options, async () => {
  for (const run of [handler, teacherHandler, staffHandler]) {
    const { status, calls } = await register({ admin: false }, run);
    assertEquals(status, 403);
    assertEquals(calls("POST", "/auth/v1/admin/users").length, 0);
  }
});

Deno.test("a new teacher gets a password by email", options, async () => {
  const { status, result, mails, calls } = await register({}, teacherHandler, { email: "tara@example.test", fullName: "Tara", teacherId: studentId });
  assertEquals([status, result.emailed, mails.length], [200, true, 1]);
  assertEquals(calls("PATCH", "/rest/v1/teachers")[0].body.user_id, "00000000-0000-4000-9000-000000000001");
});

const devi = { email: "devi@example.test", fullName: "Devi", jobTitle: "Front desk", permissions: ["fees", "students"] };

Deno.test("a new staff account has only the staff role and the chosen areas", options, async () => {
  const { status, result, mails, calls } = await register({}, staffHandler, devi);
  assertEquals([status, result.emailed, mails.length], [200, true, 1]);
  assertEquals(calls("POST", "/rest/v1/user_roles")[0].body.map?.(({ role }: any) => role) ?? JSON.parse(calls("POST", "/rest/v1/user_roles")[0].body).map(({ role }: any) => role), ["staff"]);
  const [saved] = calls("POST", "/rest/v1/staff_members");
  assertEquals([saved.body.permissions, saved.body.job_title], [["fees", "students"], "Front desk"]);
  assertEquals(saved.headers.get("x-acting-user"), "admin");
});

Deno.test("staff accounts need a known area and an unused email", options, async () => {
  for (const permissions of [[], ["everything"]]) assertEquals((await register({}, staffHandler, { ...devi, permissions })).status, 400);
  assertEquals((await register({ accounts: [{ id: "x", email: devi.email, role: "parent" }] }, staffHandler, devi)).status, 409);
});
