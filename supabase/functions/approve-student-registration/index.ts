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
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    const supabase = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    // Verify admin role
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

    // Get registration data
    const { data: registration, error: regError } = await supabaseAdmin
      .from("student_registrations")
      .select("*")
      .eq("id", registrationId)
      .single();

    if (regError || !registration) {
      throw new Error("Registration not found");
    }

    // Generate secure random password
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

    // Create student user account
    const { data: studentUser, error: studentUserError } = await supabaseAdmin.auth.admin.createUser({
      email: registration.email,
      password: studentPassword,
      email_confirm: true,
      user_metadata: {
        full_name: `${registration.first_name} ${registration.last_name}`,
        role: "student",
      },
    });

    if (studentUserError) {
      console.error("Error creating student user:", studentUserError);
      throw new Error(`Failed to create student account: ${studentUserError.message}`);
    }

    console.log("Created student user:", studentUser.user.id);

    // Create parent user account
    const { data: parentUser, error: parentUserError } = await supabaseAdmin.auth.admin.createUser({
      email: registration.parent_email,
      password: parentPassword,
      email_confirm: true,
      user_metadata: {
        full_name: registration.parent_name,
        role: "parent",
      },
    });

    if (parentUserError) {
      console.error("Error creating parent user:", parentUserError);
      // Rollback student user
      await supabaseAdmin.auth.admin.deleteUser(studentUser.user.id);
      throw new Error(`Failed to create parent account: ${parentUserError.message}`);
    }

    console.log("Created parent user:", parentUser.user.id);

    try {
      // Create profiles
      await supabaseAdmin.from("profiles").insert([
        { id: studentUser.user.id, full_name: `${registration.first_name} ${registration.last_name}` },
        { id: parentUser.user.id, full_name: registration.parent_name },
      ]);

      // Assign roles
      await supabaseAdmin.from("user_roles").insert([
        { user_id: studentUser.user.id, role: "student" },
        { user_id: parentUser.user.id, role: "parent" },
      ]);

      // Create student record
      const { data: studentRecord, error: studentError } = await supabaseAdmin
        .from("students")
        .insert({
          user_id: studentUser.user.id,
          full_name: `${registration.first_name} ${registration.last_name}`,
          email: registration.email,
          phone: registration.phone_number,
          date_of_birth: registration.date_of_birth,
          grade: registration.grade,
          board: registration.board,
          blood_group: registration.blood_group,
          medical_conditions: registration.medical_conditions,
          address: `${registration.address_line1}, ${registration.city}, ${registration.state}, ${registration.postal_code}`,
        })
        .select()
        .single();

      if (studentError) {
        throw new Error(`Failed to create student record: ${studentError.message}`);
      }

      console.log("Created student record:", studentRecord.id);

      // Create parent record
      await supabaseAdmin.from("parents").insert({
        user_id: parentUser.user.id,
        student_id: studentRecord.id,
        full_name: registration.parent_name,
        email: registration.parent_email,
        phone: registration.parent_phone,
      });

      // Create emergency contact if provided
      if (registration.emergency_contact_name && registration.emergency_contact_number) {
        await supabaseAdmin.from("emergency_contacts").insert({
          student_id: studentRecord.id,
          name: registration.emergency_contact_name,
          phone: registration.emergency_contact_number,
          relationship: "Emergency Contact",
          is_primary: true,
        });
      }

      // Update registration status
      await supabaseAdmin
        .from("student_registrations")
        .update({
          approval_status: "approved",
          approved_by: user.id,
          approval_date: new Date().toISOString(),
        })
        .eq("id", registrationId);

      // Send approval email with credentials
      await supabaseAdmin.functions.invoke("notify-student-approval", {
        body: {
          studentEmail: registration.email,
          studentName: `${registration.first_name} ${registration.last_name}`,
          studentUsername: registration.email,
          studentPassword,
          parentEmail: registration.parent_email,
          parentName: registration.parent_name,
          parentPassword,
        },
      });

      return new Response(
        JSON.stringify({
          success: true,
          message: "Student approved and accounts created successfully",
          studentId: studentRecord.id,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    } catch (error) {
      console.error("Error in account setup:", error);
      // Rollback users
      await supabaseAdmin.auth.admin.deleteUser(studentUser.user.id);
      await supabaseAdmin.auth.admin.deleteUser(parentUser.user.id);
      throw error;
    }
  } catch (error) {
    console.error("Error in approve-student-registration:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
