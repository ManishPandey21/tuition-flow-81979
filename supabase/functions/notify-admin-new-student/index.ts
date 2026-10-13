import { createClient } from "npm:@supabase/supabase-js@2";
import { escapeHtml, safeEmailUrl } from "../_shared/emailSafety.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const sendMail = async (payload: {
  to: string[];
  subject: string;
  html: string;
}) => {
  const { apiKey: mailerooApiKey, senderEmail, senderName } = await getEmailConfiguration();
  if (!mailerooApiKey) {
    throw new Error("MAILEROO_API_KEY not configured");
  }

  const formData = new FormData();
  formData.append("from", `${senderName} <${senderEmail}>`);
  formData.append("to", payload.to.join(", "));
  formData.append("subject", payload.subject);
  formData.append("html", payload.html);

  const response = await fetch("https://smtp.maileroo.com/send", {
    method: "POST",
    headers: {
      "X-API-Key": mailerooApiKey,
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Email provider rejected delivery. Check saved email settings.');
  }

  return response.json();
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { registrationId, studentToken } = await req.json();
    if (typeof registrationId !== "string" || !/^[0-9a-f-]{36}$/i.test(registrationId) || typeof studentToken !== "string" || !studentToken) return new Response(JSON.stringify({ error: "Registration permission required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: registration, error } = await admin.from("student_registrations").select("email,first_name,last_name,grade,board,student_verification_token,approval_status").eq("id", registrationId).single();
    if (error || !registration || registration.student_verification_token !== studentToken || registration.approval_status !== "pending") return new Response(JSON.stringify({ error: "Registration permission required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const { email, first_name: firstName, last_name: lastName, grade, board } = registration;
    const studentName = `${firstName} ${lastName}`;
    const studentEmail = email;


    const { data: roles, error: rolesError } = await admin.from("user_roles").select("user_id").eq("role", "admin");
    if (rolesError) throw new Error("Unable to load administrators");
    const recipients: string[] = [];
    for (const role of roles || []) {
      const { data: { user } } = await admin.auth.admin.getUserById(role.user_id);
      if (user?.email) recipients.push(user.email);
    }
    if (!recipients.length) throw new Error("No administrator notification address configured");
    const emailResponse = await sendMail({
      to: recipients,
      subject: "New Student Registration - Pending Approval",
      html: `
        <h1>New Student Registration</h1>
        <p>A new student has registered and is awaiting approval:</p>
        <ul>
          <li><strong>Name:</strong> ${escapeHtml(studentName)}</li>
          <li><strong>Email:</strong> ${escapeHtml(studentEmail)}</li>
          <li><strong>Grade:</strong> ${escapeHtml(grade)}</li>
          <li><strong>Board:</strong> ${escapeHtml(board)}</li>
        </ul>
        <p>Please review and approve or reject this registration in the admin panel.</p>
        <br>
        <p>School Management System</p>
      `,
    });

    console.log("Admin notification email sent:", emailResponse);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error sending admin notification:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
};

if (import.meta.main) serve(handler);
