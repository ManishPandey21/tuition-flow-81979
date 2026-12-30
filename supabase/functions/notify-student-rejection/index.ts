import { createClient } from "npm:@supabase/supabase-js@2";
import { isPrivilegedCaller } from "../_shared/privilegedCaller.ts";
import { escapeHtml } from "../_shared/emailSafety.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { z } from "npm:zod@4.6.6";
import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const requestSchema = z.object({ registrationId: z.string().uuid() });

const sendMail = async (payload: { to: string[]; subject: string; html: string }) => {
  const { apiKey: mailerooApiKey, senderEmail, senderName } = await getEmailConfiguration();
  if (!mailerooApiKey) throw new Error("MAILEROO_API_KEY not configured");

  const formData = new FormData();
  formData.append("from", `${senderName} <${senderEmail}>`);
  formData.append("to", payload.to.join(", "));
  formData.append("subject", payload.subject);
  formData.append("html", payload.html);

  const response = await fetch("https://smtp.maileroo.com/send", {
    method: "POST",
    headers: { "X-API-Key": mailerooApiKey },
    body: formData,
  });
  if (!response.ok) throw new Error('Email provider rejected delivery. Check saved email settings.');
  return response.json();
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (!(await isPrivilegedCaller(req, 'registrations'))) {
    return new Response(JSON.stringify({ error: "Administrator access required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  try {
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) return new Response(JSON.stringify({ error: "Invalid registration" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const registrationId = parsed.data.registrationId;
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const claimedAt = new Date().toISOString();

    // Claim one delivery atomically. The verified-address requirement means an
    // administrator cannot edit an arbitrary address and then use this endpoint to mail it.
    const { data: registration, error } = await admin
      .from("student_registrations")
      .update({ rejection_email_sent_at: claimedAt })
      .eq("id", registrationId)
      .eq("approval_status", "rejected")
      .eq("student_email_verified", true)
      .is("rejection_email_sent_at", null)
      .select("email,first_name,last_name,rejection_reason")
      .maybeSingle();
    if (error) throw error;
    if (!registration) {
      return new Response(JSON.stringify({ error: "Rejection email was already sent, or the student email is not verified" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    try {
      await sendMail({
        to: [registration.email],
        subject: "Registration Update",
        html: `
          <h1>Registration Status Update</h1>
          <p>Dear ${escapeHtml(registration.first_name)} ${escapeHtml(registration.last_name || "")},</p>
          <p>Thank you for your interest in our school management system.</p>
          <p>After careful review, we regret to inform you that we are unable to approve your registration at this time.</p>
          ${registration.rejection_reason ? `<p><strong>Reason:</strong> ${escapeHtml(registration.rejection_reason)}</p>` : ""}
          <p>If you have any questions or would like to discuss this further, please contact our administration office.</p>
          <br>
          <p>Best regards,<br>School Administration</p>
        `,
      });
    } catch (error) {
      // A provider failure may be retried; a successful delivery cannot be repeated.
      await admin.from("student_registrations").update({ rejection_email_sent_at: null }).eq("id", registrationId).eq("rejection_email_sent_at", claimedAt);
      throw error;
    }

    return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch {
    console.error("notify-student-rejection: operation failed");
    return new Response(JSON.stringify({ error: "Unable to send the rejection email" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
};

if (import.meta.main) serve(handler);
