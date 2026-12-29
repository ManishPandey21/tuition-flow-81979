import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { isPrivilegedCaller } from "../_shared/privilegedCaller.ts";
import { escapeHtml, safeEmailUrl } from "../_shared/emailSafety.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@4.6.6";

import { getEmailConfiguration } from '../_shared/messagingSettings.ts';



interface EmailPayload {
  from: {
    address: string;
    display_name: string;
  };
  to: Array<{
    address: string;
    display_name: string;
  }>;
  subject: string;
  html: string;
}

const sendMail = async (payload: EmailPayload) => {
  const { apiKey: mailerooApiKey, senderEmail, senderName } = await getEmailConfiguration();
  if (!mailerooApiKey) {
    throw new Error("MAILEROO_API_KEY not configured");
  }

  console.log("send-email-verification: operation processed");

  const response = await fetch("https://smtp.maileroo.com/api/v2/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${mailerooApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...payload, from: { address: senderEmail, display_name: senderName } }),
  });

  if (!response.ok) {
    throw new Error('Email provider rejected delivery. Check saved email settings.');
  }

  const result = await response.json();
  console.log("send-email-verification: operation processed");
  return result;
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let releaseClaim: (() => Promise<void>) | undefined;
  let emailSent = false;
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Server configuration error");
    }

    const parsed = z.object({ registrationId: z.string().uuid(), registrationAccessToken: z.string().uuid().optional(), sendToStudent: z.boolean().default(true), sendToParent: z.boolean().default(true), isReminder: z.boolean().default(false) }).safeParse(await req.json());
    if (!parsed.success) return new Response(JSON.stringify({ error: "Invalid registration request" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const { registrationId, registrationAccessToken, sendToStudent, sendToParent, isReminder } = parsed.data;
    if (typeof registrationId !== "string" || !/^[0-9a-f-]{36}$/i.test(registrationId)) {
      return new Response(
        JSON.stringify({ error: "Invalid registrationId" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const administrator = await isPrivilegedCaller(req, 'registrations');
    if (!administrator && !registrationAccessToken) return new Response(JSON.stringify({ error: "Registration permission required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    // Applicants can trigger one send for their own new registration. Claiming it in a
    // single update stops repeat calls; only administrators can send reminders.
    const fields = "email, first_name, last_name, parent_email, parent_name, student_verification_token, parent_verification_token";
    const registrations = adminClient.from("student_registrations");
    const recordSend = (sentAt: string | null) => registrations.update({ verification_sent_at: sentAt }).eq("id", registrationId);
    const { data: registration, error: regError } = await (administrator
      ? registrations.select(fields).eq("id", registrationId).eq("approval_status", "pending")
      : recordSend(new Date().toISOString()).eq("approval_status", "pending").is("verification_sent_at", null)
        .eq("registration_access_token", registrationAccessToken!).select(fields)).maybeSingle();
    if (regError && regError.code !== "PGRST116") throw new Error("Unable to load registration");
    if (!registration) {
      return new Response(
        JSON.stringify({ error: "Verification emails were already sent, or this registration is not pending" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    // Links expire a week after this time, so a reminder restarts it once an email has gone out.
    const afterSend = async () => { if (administrator) await recordSend(new Date().toISOString()); };
    if (!administrator) releaseClaim = async () => { await recordSend(null); };

    // Recipients and codes come from the saved record, never from the request.
    const studentEmail = registration.email;
    const studentName = `${registration.first_name} ${registration.last_name}`.trim();
    const studentToken = registration.student_verification_token;
    const parentEmail = registration.parent_email;
    const parentName = registration.parent_name;
    const parentToken = registration.parent_verification_token;
    const includeStudent = !administrator || sendToStudent;
    const includeParent = !administrator || sendToParent;

    console.log("send-email-verification: operation processed");

    const verifyUrl = `${supabaseUrl}/functions/v1/verify-email`;
    const { senderEmail } = await getEmailConfiguration();
    const emailSubjectPrefix = administrator && isReminder ? "Reminder: " : "";

    // Send verification email to student
    if (includeStudent && studentEmail && studentToken) {
      console.log("send-email-verification: operation processed");
      await sendMail({
        from: {
          address: senderEmail,
          display_name: "Locus Learning Center",
        },
        to: [{
          address: studentEmail,
          display_name: studentName || "Student",
        }],
        subject: `${emailSubjectPrefix}Verify Your Email - Student Registration`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: #333;">Email Verification Required</h1>
            <p>Dear ${escapeHtml(studentName || "Student")},</p>
            <p>${isReminder ? "This is a reminder to verify your email address." : "Thank you for registering with our school management system."}</p>
            <p>Please verify your email address by clicking the button below. The link works for 7 days:</p>
            <div style="text-align: center; margin: 24px 0;">
              <a href="${verifyUrl}?token=${escapeHtml(studentToken)}&type=student&id=${escapeHtml(registrationId)}" 
                 style="display: inline-block; padding: 14px 28px; background-color: #007bff; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                Verify Email Address
              </a>
            </div>
            <p style="color: #666; font-size: 14px;">Or copy and paste this link in your browser:</p>
            <p style="word-break: break-all; font-size: 12px; color: #888;">${verifyUrl}?token=${escapeHtml(studentToken)}&type=student&id=${escapeHtml(registrationId)}</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
            <p style="color: #666; font-size: 14px;"><strong>Note:</strong> Both you and your parent/guardian need to verify email addresses before admin can review your registration.</p>
            <br>
            <p>Best regards,<br>School Administration</p>
          </div>
        `,
      });
      if (!emailSent) await afterSend();
      emailSent = true;
      console.log("send-email-verification: operation processed");
    }

    // Send verification email to parent
    if (includeParent && parentEmail && parentToken) {
      console.log("send-email-verification: operation processed");
      await sendMail({
        from: {
          address: senderEmail,
          display_name: "Locus Learning Center",
        },
        to: [{
          address: parentEmail,
          display_name: parentName || "Parent/Guardian",
        }],
        subject: `${emailSubjectPrefix}Verify Your Email - ${escapeHtml(studentName || "Student")}'s Registration`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: #333;">Email Verification Required</h1>
            <p>Dear ${escapeHtml(parentName || "Parent/Guardian")},</p>
            <p>${isReminder ? "This is a reminder to verify your email address." : `${escapeHtml(studentName || "A student")} has submitted a registration for our school management system.`}</p>
            <p>Please verify your email address by clicking the button below. The link works for 7 days:</p>
            <div style="text-align: center; margin: 24px 0;">
              <a href="${verifyUrl}?token=${escapeHtml(parentToken)}&type=parent&id=${escapeHtml(registrationId)}" 
                 style="display: inline-block; padding: 14px 28px; background-color: #007bff; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                Verify Email Address
              </a>
            </div>
            <p style="color: #666; font-size: 14px;">Or copy and paste this link in your browser:</p>
            <p style="word-break: break-all; font-size: 12px; color: #888;">${verifyUrl}?token=${escapeHtml(parentToken)}&type=parent&id=${escapeHtml(registrationId)}</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
            <p style="color: #666; font-size: 14px;"><strong>Note:</strong> Both student and parent email addresses need to be verified before admin can review the registration.</p>
            <br>
            <p>Best regards,<br>School Administration</p>
          </div>
        `,
      });
      if (!emailSent) await afterSend();
      console.log("send-email-verification: operation processed");
    }

    console.log("send-email-verification: operation processed");

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-email-verification: operation failed");
    // Let the applicant retry when nothing was sent. After a partial send only an administrator can send
    // again; otherwise an undeliverable parent address would allow endless emails to the student address.
    if (!emailSent) await releaseClaim?.().catch(() => {});
    return new Response(
      JSON.stringify({ error: "Failed to send verification emails" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
};

if (import.meta.main) serve(handler);
