import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { z } from "npm:zod@4.6.6";
import { generatePassword } from "./securePassword.ts";
import { brandedTemplate, sendMail } from "./welcomeEmail.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Role = "student" | "parent" | "teacher" | "staff";

/** A refusal the administrator can act on. Its message is shown on the form. */
export class RegistrationRefused extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

const client = (key: string, headers: Record<string, string> = {}) =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get(key)!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers },
  });

/** Accounts made during one registration, so a failure part-way can be undone without touching anyone else's. */
export class Accounts {
  readonly admin: ReturnType<typeof client>;
  private readonly created: string[] = [];

  /** The activity log records this work under the administrator who asked for it. */
  constructor(actingUser: string) {
    this.admin = client("SUPABASE_SERVICE_ROLE_KEY", { "x-acting-user": actingUser });
  }

  async find(email: string): Promise<string | undefined> {
    const wanted = email.trim().toLowerCase();
    const perPage = 200;
    for (let page = 1; ; page++) {
      const { data, error } = await this.admin.auth.admin.listUsers({ page, perPage });
      if (error) throw new Error("Existing accounts could not be checked");
      const match = data.users.find((user) => user.email?.toLowerCase() === wanted);
      if (match) return match.id;
      if (data.users.length < perPage) return undefined;
    }
  }

  async refuseIfTaken(email: string) {
    if (await this.find(email)) throw new RegistrationRefused(`An account already exists for ${email}. Use a different email address.`);
  }

  async create(email: string, fullName: string, roles: Role[]) {
    const password = generatePassword();
    const { data, error } = await this.admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName, role: roles[0] },
    });
    if (error || !data.user) {
      if (error?.code === "email_exists") throw new RegistrationRefused(`An account already exists for ${email}. Use a different email address.`);
      throw new Error(`The account for ${email} could not be created`);
    }
    this.created.push(data.user.id);
    await saved(this.admin.from("profiles").upsert({ id: data.user.id, full_name: fullName }, { onConflict: "id" }), "profile");
    await saved(this.admin.from("user_roles").upsert(roles.map((role) => ({ user_id: data.user!.id, role })), { onConflict: "user_id,role" }), "role");
    return { id: data.user.id, password };
  }

  async undo() {
    for (const id of this.created) await this.admin.auth.admin.deleteUser(id).catch(() => {});
  }
}

export const saved = async (change: PromiseLike<{ error: unknown }>, what: string) => {
  const { error } = await change;
  if (error) throw new Error(`The ${what} could not be saved`);
};

/** Sends the sign-in details. A mail failure is reported, not thrown, because the account itself is ready. */
export const sendWelcome = async (email: string, fullName: string, password: string, portal: string) => {
  try {
    await sendMail({
      to: { address: email, display_name: fullName },
      subject: "Welcome to Locus Learning Centre - Your Account is Ready",
      html: brandedTemplate({
        title: "Your Account is Ready",
        greeting: `Dear ${fullName},`,
        intro: `Your ${portal} account at Locus Learning Centre is ready. Use the details below to log in.`,
        username: email,
        password,
      }),
    });
    return true;
  } catch {
    console.error("staff registration: welcome email failed");
    return false;
  }
};

/** Runs an administrator-only registration and undoes its accounts if any step fails. */
export const registrationHandler = <T extends z.ZodType>(
  schema: T,
  register: (input: z.infer<T>, accounts: Accounts) => Promise<Record<string, unknown>>,
) => async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) return respond({ error: "You must be logged in" }, 401);
    const caller = client("SUPABASE_ANON_KEY", { Authorization: authorization });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return respond({ error: "You must be logged in" }, 401);
    const { data: isAdmin } = await caller.rpc("has_role", { _user_id: user.id, _role: "admin" });
    if (!isAdmin) return respond({ error: "Only an administrator can register people" }, 403);

    const input = schema.safeParse(await req.json().catch(() => null));
    if (!input.success) return respond({ error: `Check the form: ${input.error.issues.map((issue) => issue.message).join(", ")}` }, 400);

    const accounts = new Accounts(user.id);
    try {
      return respond({ success: true, ...await register(input.data, accounts) });
    } catch (error) {
      await accounts.undo();
      throw error;
    }
  } catch (error) {
    console.error("staff registration: operation failed");
    return respond(
      { error: error instanceof Error ? error.message : "The registration failed" },
      error instanceof RegistrationRefused ? error.status : 500,
    );
  }
};
