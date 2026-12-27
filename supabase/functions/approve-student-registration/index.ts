import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// A refusal the administrator can act on, as opposed to an unexpected failure.
class ApprovalRefused extends Error {}

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Not authenticated");

    const { data: roleCheck } = await supabase.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });
    if (!roleCheck) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { registrationId } = await req.json();
    console.log("approve-student-registration: operation processed");

    const { data: registration, error: regError } = await supabaseAdmin
      .from("student_registrations")
      .select("*")
      .eq("id", registrationId)
      .single();

    if (regError || !registration) throw new Error("Registration not found");
    if (registration.approval_status !== "pending") {
      throw new ApprovalRefused("This registration has already been reviewed.");
    }
    if (!registration.student_email_verified || !registration.parent_email_verified) {
      throw new ApprovalRefused("Both the student and parent emails must be verified first. Send a verification reminder, then approve.");
    }

    const generatePassword = () => {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
      let password = "";
      for (let i = 0; i < 12; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return password;
    };

    const studentPassword = generatePassword();
    const parentPassword = generatePassword();

    // Approval only ever creates accounts. It never resets, renames or re-links
    // an existing one, because the applicant chose these email addresses.
    const createAuthUser = async (
      email: string,
      password: string,
      metadata: Record<string, unknown>,
    ): Promise<string> => {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: metadata,
      });
      if (error || !data?.user) {
        const code = (error as { code?: string } | null)?.code;
        if (code === "email_exists" || /already been registered|already exists/i.test(error?.message ?? "")) {
          throw new ApprovalRefused(`An account already exists for ${email}. Use a different email address.`);
        }
        throw new Error(`Failed to create account for ${email}: ${error?.message ?? "unknown error"}`);
      }
      return data.user.id;
    };

    const findAuthUserId = async (email: string): Promise<string | undefined> => {
      const wanted = email.trim().toLowerCase();
      const perPage = 200;
      for (let page = 1; ; page++) {
        const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
        if (error) throw new Error(`Failed to check existing accounts: ${error.message}`);
        const match = data.users.find((u) => u.email?.toLowerCase() === wanted);
        if (match) return match.id;
        if (data.users.length < perPage) return undefined;
      }
    };

    const studentFullName = `${registration.first_name} ${registration.last_name}`;
    const sameEmail =
      (registration.email ?? "").trim().toLowerCase() ===
      (registration.parent_email ?? "").trim().toLowerCase();

    if (await findAuthUserId(registration.email)) {
      throw new ApprovalRefused(`An account already exists for ${registration.email}. Use a different student email.`);
    }

    // A parent registering another child keeps their existing account and password.
    // Their verified inbox proves consent; staff and student accounts are never linked this way.
    const existingParentId = sameEmail ? undefined : await findAuthUserId(registration.parent_email);
    if (existingParentId) {
      const { data: roles, error: rolesError } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", existingParentId);
      if (rolesError) throw new Error("Unable to check the parent account");
      if (!roles?.length || roles.some(({ role }) => role !== "parent")) {
        throw new ApprovalRefused(`${registration.parent_email} belongs to an account that is not a parent account. Use a different parent email.`);
      }
    }

    const createdUserIds: string[] = [];
    let createdStudentId: string | undefined;

    try {
      const studentUserId = await createAuthUser(registration.email, studentPassword, {
        full_name: studentFullName,
        role: "student",
      });
      createdUserIds.push(studentUserId);

      let parentUserId = existingParentId;
      if (sameEmail) {
        // Same inbox for student and parent: one account holds both roles.
        parentUserId = studentUserId;
      } else if (!parentUserId) {
        parentUserId = await createAuthUser(registration.parent_email, parentPassword, {
          full_name: registration.parent_name,
          role: "parent",
        });
        createdUserIds.push(parentUserId);
      }

      const profileRows = [{ id: studentUserId, full_name: studentFullName }];
      if (!sameEmail && !existingParentId) {
        profileRows.push({ id: parentUserId!, full_name: registration.parent_name });
      }
      const { error: profileError } = await supabaseAdmin.from("profiles").upsert(profileRows, { onConflict: "id" });
      if (profileError) throw new Error(`Failed to create profiles: ${profileError.message}`);

      const { error: roleError } = await supabaseAdmin.from("user_roles").upsert(
        [
          { user_id: studentUserId, role: "student" },
          { user_id: parentUserId, role: "parent" },
        ],
        { onConflict: "user_id,role" },
      );
      if (roleError) throw new Error(`Failed to assign roles: ${roleError.message}`);

      const { data: student, error: studentError } = await supabaseAdmin
        .from("students")
        .insert({
          user_id: studentUserId,
          full_name: studentFullName,
          email: registration.email,
          phone: registration.phone_number,
          date_of_birth: registration.date_of_birth,
          grade: registration.grade,
          board: registration.board,
          blood_group: registration.blood_group,
          medical_conditions: registration.medical_conditions,
          special_requirements: registration.special_requirements,
          address: [
            registration.address_line1,
            registration.city,
            registration.state,
            registration.postal_code,
          ].filter(Boolean).join(", "),
        })
        .select("id")
        .single();
      if (studentError) throw new Error(`Failed to create student record: ${studentError.message}`);
      createdStudentId = student.id;

      const { error: parentError } = await supabaseAdmin.from("parents").insert({
        user_id: parentUserId,
        student_id: student.id,
        full_name: registration.parent_name,
        email: registration.parent_email,
        phone: registration.parent_phone,
      });
      if (parentError) throw new Error(`Failed to create parent record: ${parentError.message}`);

      if (registration.emergency_contact_name && registration.emergency_contact_number) {
        await supabaseAdmin.from("emergency_contacts").insert({
          student_id: student.id,
          name: registration.emergency_contact_name,
          phone: registration.emergency_contact_number,
          relationship: "Emergency Contact",
          is_primary: true,
        });
      }

      const { error: approvalError } = await supabaseAdmin
        .from("student_registrations")
        .update({
          approval_status: "approved",
          approved_by: user.id,
          approval_date: new Date().toISOString(),
        })
        .eq("id", registrationId);
      if (approvalError) throw new Error(`Failed to save approval: ${approvalError.message}`);

      // Fire-and-forget welcome email so a slow/failing mail provider doesn't
      // make the approval request appear to fail.
      supabaseAdmin.functions
        .invoke("notify-student-approval", {
          body: {
            registrationId,
            studentPassword,
            parentPassword: sameEmail || existingParentId ? null : parentPassword,
          },
        })
        .then(({ error }) => {
          if (error) console.error("approve-student-registration: operation failed");
        })
        .catch(() => console.error("approve-student-registration: operation failed"));

      return new Response(
        JSON.stringify({
          success: true,
          message: "Student approved and accounts created successfully",
          studentId: student.id,
          existingParentLinked: Boolean(existingParentId),
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    } catch (error) {
      console.error("approve-student-registration: operation failed");
      // Undo only what this run created.
      if (createdStudentId) {
        await supabaseAdmin.from("parents").delete().eq("student_id", createdStudentId);
        await supabaseAdmin.from("emergency_contacts").delete().eq("student_id", createdStudentId);
        await supabaseAdmin.from("students").delete().eq("id", createdStudentId);
      }
      for (const id of createdUserIds) {
        await supabaseAdmin.auth.admin.deleteUser(id).catch(() => {});
      }
      throw error;
    }
  } catch (error) {
    console.error("approve-student-registration: operation failed");
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: error instanceof ApprovalRefused ? 409 : 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
};

if (import.meta.main) serve(handler);
