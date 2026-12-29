import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { z } from "npm:zod@4.6.6";
import { registrationHandler, saved, sendWelcome } from "../_shared/staffRegistration.ts";

const schema = z.object({
  email: z.string().trim().email().max(255),
  fullName: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(20).optional(),
  jobTitle: z.string().trim().min(1).max(60),
  permissions: z.array(z.enum(["fees", "students", "registrations", "attendance"])).min(1, "Choose at least one area"),
});

export const handler = registrationHandler(schema, async ({ email, fullName, phone, jobTitle, permissions }, accounts) => {
  await accounts.refuseIfTaken(email);
  const account = await accounts.create(email, fullName, ["staff"]);
  await saved(accounts.admin.from("staff_members").insert({
    user_id: account.id, full_name: fullName, email, phone: phone || null, job_title: jobTitle, permissions: [...new Set(permissions)],
  }), "staff account");
  return { userId: account.id, emailed: await sendWelcome(email, fullName, account.password, "staff") };
});

if (import.meta.main) serve(handler);
