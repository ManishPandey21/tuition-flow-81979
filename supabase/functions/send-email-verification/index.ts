import { escapeHtml, safeEmailUrl } from "../_shared/emailSafety.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

  try {
    // Validate the registration exists and tokens match before sending emails
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Server configuration error");
    }

    const {
      registrationId,
      studentEmail,
      studentName,
      studentToken,
      parentEmail,
      parentName,
      parentToken,
      sendToStudent = true,
      sendToParent = true,
      isReminder = false,
    } = await req.json();

    // Input validation
    if (!registrationId || typeof registrationId !== "string") {
      return new Response(
        JSON.stringify({ error: "Invalid registrationId" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (studentEmail && !emailRegex.test(studentEmail)) {
      return new Response(
        JSON.stringify({ error: "Invalid student email format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (parentEmail && !emailRegex.test(parentEmail)) {
      return new Response(
        JSON.stringify({ error: "Invalid parent email format" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify registration exists and tokens match using service role
    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: registration, error: regError } = await adminClient
      .from("student_registrations")
      .select("id, email, student_verification_token, parent_verification_token, parent_email")
      .eq("id", registrationId)
      .single();

    if (regError || !registration) {
      console.error("send-email-verification: operation failed");
      return new Response(
        JSON.stringify({ error: "Registration not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify tokens match the registration record
    if (sendToStudent && studentToken && registration.student_verification_token !== studentToken) {
      return new Response(
        JSON.stringify({ error: "Invalid student verification token" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (sendToParent && parentToken && registration.parent_verification_token !== parentToken) {
      return new Response(
        JSON.stringify({ error: "Invalid parent verification token" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify email addresses match the registration
    if (sendToStudent && studentEmail && registration.email !== studentEmail) {
      return new Response(
        JSON.stringify({ error: "Student email does not match registration" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (sendToParent && parentEmail && registration.parent_email !== parentEmail) {
      return new Response(
        JSON.stringify({ error: "Parent email does not match registration" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("send-email-verification: operation processed");

    const verifyUrl = `${supabaseUrl}/functions/v1/verify-email`;
    const { senderEmail } = await getEmailConfiguration();
    const emailSubjectPrefix = isReminder ? "Reminder: " : "";

    // Send verification email to student
    if (sendToStudent && studentEmail && studentToken) {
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
            <p>Please verify your email address by clicking the button below:</p>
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
      console.log("send-email-verification: operation processed");
    }

    // Send verification email to parent
    if (sendToParent && parentEmail && parentToken) {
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
            <p>Please verify your email address by clicking the button below:</p>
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
      console.log("send-email-verification: operation processed");
    }

    console.log("send-email-verification: operation processed");

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("send-email-verification: operation failed");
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
