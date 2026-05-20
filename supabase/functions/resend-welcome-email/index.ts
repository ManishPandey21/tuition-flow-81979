import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const generatePassword = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let password = "";
  for (let i = 0; i < 12; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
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

    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { registrationId } = await req.json();
    if (!registrationId) throw new Error("registrationId required");

    const { data: registration, error: regError } = await supabaseAdmin
      .from("student_registrations")
      .select("*")
      .eq("id", registrationId)
      .single();

    if (regError || !registration) throw new Error("Registration not found");
    if (registration.approval_status !== "approved") {
      throw new Error("Registration is not approved");
    }

    // Lookup auth users by email and reset passwords
    const { data: studentLookup } = await supabaseAdmin
      .from("students")
      .select("user_id")
      .eq("email", registration.email)
      .maybeSingle();

    const { data: parentLookup } = await supabaseAdmin
      .from("parents")
      .select("user_id")
      .eq("email", registration.parent_email)
      .maybeSingle();

    const studentPassword = generatePassword();
    const parentPassword = generatePassword();

    if (studentLookup?.user_id) {
      await supabaseAdmin.auth.admin.updateUserById(studentLookup.user_id, {
        password: studentPassword,
      });
    }
    if (parentLookup?.user_id) {
      await supabaseAdmin.auth.admin.updateUserById(parentLookup.user_id, {
        password: parentPassword,
      });
    }

    await supabaseAdmin.functions.invoke("notify-student-approval", {
      body: {
        studentEmail: registration.email,
        studentName: `${registration.first_name} ${registration.last_name}`,
        studentUsername: registration.email,
        studentPassword: studentLookup?.user_id ? studentPassword : undefined,
        parentEmail: registration.parent_email,
        parentName: registration.parent_name,
        parentPassword: parentLookup?.user_id ? parentPassword : undefined,
      },
    });

    // Audit log
    await supabaseAdmin.from("audit_logs").insert({
      action: "resend_welcome_email",
      performed_by: user.id,
      entity_id: registrationId,
      entity_type: "student_registration",
      details: `Resent welcome email to ${registration.email}${parentLookup?.user_id ? ` and parent ${registration.parent_email}` : ""}`,
    });

    return new Response(
      JSON.stringify({
        success: true,
        studentReset: !!studentLookup?.user_id,
        parentReset: !!parentLookup?.user_id,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("resend-welcome-email error:", error);
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
