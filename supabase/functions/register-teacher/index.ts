import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { z } from "npm:zod@4.6.6";
import { RegistrationRefused, registrationHandler, saved, sendWelcome } from "../_shared/staffRegistration.ts";

const schema = z.object({
  email: z.string().trim().email().max(255),
  fullName: z.string().trim().min(1).max(100),
  teacherId: z.string().uuid(),
});

export const handler = registrationHandler(schema, async ({ email, fullName, teacherId }, accounts) => {
  const { data: teacher, error } = await accounts.admin.from("teachers").select("user_id").eq("id", teacherId).maybeSingle();
  if (error || !teacher) throw new RegistrationRefused("The teacher record was not found", 404);
  if (teacher.user_id) throw new RegistrationRefused("This teacher already has an account");
  await accounts.refuseIfTaken(email);

  const account = await accounts.create(email, fullName, ["teacher"]);
  await saved(accounts.admin.from("teachers").update({ user_id: account.id }).eq("id", teacherId), "teacher record");

  return { userId: account.id, emailed: await sendWelcome(email, fullName, account.password, "teacher") };
});

if (import.meta.main) serve(handler);
