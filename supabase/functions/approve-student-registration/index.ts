import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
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
    console.log("Processing registration:", registrationId);

    const { data: registration, error: regError } = await supabaseAdmin
      .from("student_registrations")
      .select("*")
      .eq("id", registrationId)
      .single();

    if (regError || !registration) throw new Error("Registration not found");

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

    // Idempotent get-or-create for auth users. Handles cases where the email
    // was already verified during signup or a previous approval attempt
    // partially succeeded.
    const getOrCreateAuthUser = async (
      email: string,
      password: string,
      metadata: Record<string, unknown>,
    ): Promise<{ id: string; created: boolean }> => {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: metadata,
      });

      if (!createErr && created?.user) {
        return { id: created.user.id, created: true };
      }

      const code = (createErr as { code?: string } | null)?.code;
      const msg = createErr?.message ?? "";
      const isEmailExists = code === "email_exists" || /already been registered|already exists/i.test(msg);
      if (!isEmailExists) {
        throw new Error(`Failed to create account for ${email}: ${msg}`);
      }

      console.log(`Auth user already exists for ${email}, reusing.`);

      let existingId: string | undefined;
      for (let page = 1; page <= 20 && !existingId; page++) {
        const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage: 200,
        });
        if (listErr) throw new Error(`Failed to list users: ${listErr.message}`);
        existingId = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
        if (!list.users.length || list.users.length < 200) break;
      }
      if (!existingId) {
        throw new Error(`Email ${email} exists but user lookup failed`);
      }

      await supabaseAdmin.auth.admin.updateUserById(existingId, {
        password,
        email_confirm: true,
        user_metadata: metadata,
      });

      return { id: existingId, created: false };
    };

    const studentFullName = `${registration.first_name} ${registration.last_name}`;
    const sameEmail =
      (registration.email ?? "").trim().toLowerCase() ===
      (registration.parent_email ?? "").trim().toLowerCase();

    const studentAuth = await getOrCreateAuthUser(registration.email, studentPassword, {
      full_name: studentFullName,
      role: "student",
    });
    console.log("Student auth:", studentAuth.id, "created:", studentAuth.created);

    let parentAuth: { id: string; created: boolean };
    let effectiveParentPassword = parentPassword;
    if (sameEmail) {
      // Same inbox for student & parent: reuse the same auth user and
      // password so the credentials in the welcome email actually work.
      parentAuth = { id: studentAuth.id, created: false };
      effectiveParentPassword = studentPassword;
      console.log("Parent email matches student email; reusing single auth account.");
    } else {
      try {
        parentAuth = await getOrCreateAuthUser(registration.parent_email, parentPassword, {
          full_name: registration.parent_name,
          role: "parent",
        });
      } catch (err) {
        if (studentAuth.created) await supabaseAdmin.auth.admin.deleteUser(studentAuth.id);
        throw err;
      }
      console.log("Parent auth:", parentAuth.id, "created:", parentAuth.created);
    }

    try {
      // Profiles (upsert in case they exist)
      const profileRows = sameEmail
        ? [{ id: studentAuth.id, full_name: studentFullName }]
        : [
            { id: studentAuth.id, full_name: studentFullName },
            { id: parentAuth.id, full_name: registration.parent_name },
          ];
      await supabaseAdmin.from("profiles").upsert(profileRows, { onConflict: "id" });

      // Roles — assign both student & parent roles when the auth account is shared
      await supabaseAdmin.from("user_roles").upsert(
        [
          { user_id: studentAuth.id, role: "student" },
          { user_id: parentAuth.id, role: "parent" },
        ],
        { onConflict: "user_id,role" },
      );

      // Student record (reuse if already exists for this user)
      let studentRecord: { id: string } | null = null;
      const { data: existingStudent } = await supabaseAdmin
        .from("students")
        .select("id")
        .eq("user_id", studentAuth.id)
        .maybeSingle();

      if (existingStudent) {
        studentRecord = existingStudent;
      } else {
        const { data: inserted, error: studentError } = await supabaseAdmin
          .from("students")
          .insert({
            user_id: studentAuth.id,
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
          .select()
          .single();
        if (studentError) throw new Error(`Failed to create student record: ${studentError.message}`);
        studentRecord = inserted;
      }

      console.log("Student record:", studentRecord!.id);

      // Parent record (reuse if exists)
      const { data: existingParent } = await supabaseAdmin
        .from("parents")
        .select("id")
        .eq("user_id", parentAuth.id)
        .eq("student_id", studentRecord!.id)
        .maybeSingle();

      if (!existingParent) {
        await supabaseAdmin.from("parents").insert({
          user_id: parentAuth.id,
          student_id: studentRecord!.id,
          full_name: registration.parent_name,
          email: registration.parent_email,
          phone: registration.parent_phone,
        });
      }

      if (registration.emergency_contact_name && registration.emergency_contact_number) {
        const { data: existingEC } = await supabaseAdmin
          .from("emergency_contacts")
          .select("id")
          .eq("student_id", studentRecord!.id)
          .eq("phone", registration.emergency_contact_number)
          .maybeSingle();
        if (!existingEC) {
          await supabaseAdmin.from("emergency_contacts").insert({
            student_id: studentRecord!.id,
            name: registration.emergency_contact_name,
            phone: registration.emergency_contact_number,
            relationship: "Emergency Contact",
            is_primary: true,
          });
        }
      }

      await supabaseAdmin
        .from("student_registrations")
        .update({
          approval_status: "approved",
          approved_by: user.id,
          approval_date: new Date().toISOString(),
        })
        .eq("id", registrationId);

      // Fire-and-forget welcome email so a slow/failing mail provider doesn't
      // make the approval request appear to fail.
      supabaseAdmin.functions
        .invoke("notify-student-approval", {
          body: {
            studentEmail: registration.email,
            studentName: studentFullName,
            studentUsername: registration.email,
            studentPassword,
            parentEmail: sameEmail ? null : registration.parent_email,
            parentName: registration.parent_name,
            parentPassword: sameEmail ? null : effectiveParentPassword,
          },
        })
        .then(({ error }) => {
          if (error) console.error("notify-student-approval failed:", error);
        })
        .catch((e) => console.error("notify-student-approval threw:", e));

      return new Response(
        JSON.stringify({
          success: true,
          message: "Student approved and accounts created successfully",
          studentId: studentRecord!.id,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    } catch (error) {
      console.error("Error in account setup:", error);
      // Only roll back auth users we created in this run.
      if (studentAuth.created) {
        await supabaseAdmin.auth.admin.deleteUser(studentAuth.id).catch(() => {});
      }
      if (parentAuth.created) {
        await supabaseAdmin.auth.admin.deleteUser(parentAuth.id).catch(() => {});
      }
      throw error;
    }
  } catch (error) {
    console.error("Error in approve-student-registration:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
