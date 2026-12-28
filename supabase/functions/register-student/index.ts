import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { z } from "npm:zod@4.6.6";
import { RegistrationRefused, registrationHandler, saved, sendWelcome } from "../_shared/staffRegistration.ts";

const schema = z.object({
  studentEmail: z.string().trim().email().max(255),
  studentFullName: z.string().trim().min(1).max(100),
  studentId: z.string().uuid(),
  parentEmail: z.string().trim().email().max(255),
  parentFullName: z.string().trim().min(1).max(100),
});

export const handler = registrationHandler(schema, async (input, accounts) => {
  const { studentEmail, studentFullName, studentId, parentEmail, parentFullName } = input;
  const { admin } = accounts;

  const { data: student, error: studentError } = await admin
    .from("students").select("user_id, parents(id, email, user_id)").eq("id", studentId).maybeSingle();
  if (studentError || !student) throw new RegistrationRefused("The student record was not found", 404);
  if (student.user_id) throw new RegistrationRefused("This student already has an account");
  await accounts.refuseIfTaken(studentEmail);

  // A parent of another student keeps their account and password. Other accounts are never linked as a parent.
  const sameEmail = studentEmail.toLowerCase() === parentEmail.toLowerCase();
  const existingParentId = sameEmail ? undefined : await accounts.find(parentEmail);
  if (existingParentId) {
    const { data: roles, error } = await admin.from("user_roles").select("role").eq("user_id", existingParentId);
    if (error) throw new Error("The parent account could not be checked");
    if (!roles.length || roles.some(({ role }) => role !== "parent")) {
      throw new RegistrationRefused(`${parentEmail} belongs to an account that is not a parent account. Use a different parent email.`);
    }
  }

  const studentAccount = await accounts.create(studentEmail, studentFullName, sameEmail ? ["student", "parent"] : ["student"]);
  const newParent = sameEmail || existingParentId ? undefined : await accounts.create(parentEmail, parentFullName, ["parent"]);
  const parentUserId = newParent?.id ?? existingParentId ?? studentAccount.id;

  // The form has already saved the parent's details; link that row instead of adding a second one.
  const parentRow = student.parents.find((parent) => !parent.user_id && parent.email?.trim().toLowerCase() === parentEmail.toLowerCase());
  await saved(parentRow
    ? admin.from("parents").update({ user_id: parentUserId }).eq("id", parentRow.id)
    : admin.from("parents").insert({ student_id: studentId, user_id: parentUserId, full_name: parentFullName, email: parentEmail }), "parent record");
  await saved(admin.from("students").update({ user_id: studentAccount.id }).eq("id", studentId), "student record");

  return {
    studentUserId: studentAccount.id,
    parentUserId,
    studentEmailed: await sendWelcome(studentEmail, studentFullName, studentAccount.password, sameEmail ? "student and parent" : "student"),
    // null means no new parent account was needed.
    parentEmailed: newParent ? await sendWelcome(parentEmail, parentFullName, newParent.password, "parent") : null,
  };
});

if (import.meta.main) serve(handler);
