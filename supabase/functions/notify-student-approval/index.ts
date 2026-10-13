import { escapeHtml, safeEmailUrl } from "../_shared/emailSafety.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

import { getEmailConfiguration } from '../_shared/messagingSettings.ts';
const loginUrl = "https://locuslearningcentre.com/auth";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface EmailPayload {
  to: { address: string; display_name: string };
  subject: string;
  html: string;
}

const sendMail = async ({ to, subject, html }: EmailPayload) => {
  const { apiKey: mailerooApiKey, senderEmail, senderName } = await getEmailConfiguration();
  if (!mailerooApiKey) {
    throw new Error("MAILEROO_API_KEY not configured");
  }

  console.log("notify-student-approval: operation processed");

  const response = await fetch("https://smtp.maileroo.com/api/v2/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${mailerooApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: { address: senderEmail, display_name: senderName },
      to: [to],
      subject,
      html,
    }),
  });

  if (!response.ok) {
    throw new Error('Email provider rejected delivery. Check saved email settings.');
  }

  const result = await response.json();
  console.log("notify-student-approval: operation processed");
  return result;
};

const brandedTemplate = (opts: {
  title: string;
  greeting: string;
  intro: string;
  username: string;
  password: string;
  bullets?: string[];
}) => `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; color: #222;">
    <div style="background: #1e3a8a; color: #ffffff; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
      <h1 style="margin: 0; font-size: 22px;">${escapeHtml(opts.title)}</h1>
      <p style="margin: 6px 0 0; opacity: 0.9;">Locus Learning Centre</p>
    </div>
    <div style="padding: 24px; border: 1px solid #eee; border-top: none; border-radius: 0 0 8px 8px;">
      <p>${escapeHtml(opts.greeting)}</p>
      <p>${escapeHtml(opts.intro)}</p>
      <div style="background: #f3f4f6; border-left: 4px solid #1e3a8a; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <p style="margin: 0 0 8px;"><strong>Username / Email:</strong> ${escapeHtml(opts.username)}</p>
        <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background:#fff;padding:2px 6px;border-radius:4px;">${escapeHtml(opts.password)}</code></p>
      </div>
      <div style="text-align: center; margin: 24px 0;">
        <a href="${loginUrl}" style="display: inline-block; padding: 12px 24px; background: #1e3a8a; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold;">
          Log in to your portal
        </a>
      </div>
      <p style="color:#b91c1c;"><strong>Important:</strong> For your security, please change your password immediately after your first login.</p>
      ${opts.bullets ? `<ul style="color:#444;">${opts.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : ""}
      <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
      <p style="font-size:12px;color:#888;">If you did not expect this email, please contact the school administration.</p>
      <p style="margin-top:16px;">Best regards,<br>School Administration<br>Locus Learning Centre</p>
    </div>
  </div>
`;

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const respond = (error: string, status: number) => new Response(JSON.stringify({ error }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  // Only the privileged approval/resend functions may supply generated passwords.
  // Never accept an anon key, a user JWT, or an unverified role claim here.
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey || req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
    return respond("Unauthorized", 401);
  }
  if (req.method !== "POST") return respond("Method not allowed", 405);

  try {
    const {
      registrationId,
      studentPassword,
      parentPassword,
    } = await req.json();

    if (typeof registrationId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(registrationId)) {
      return respond("A valid registration is required", 400);
    }
    for (const password of [studentPassword, parentPassword]) {
      if (password != null && (typeof password !== "string" || password.length < 1 || password.length > 256)) {
        return respond("Invalid account credentials", 400);
      }
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: registration, error: registrationError } = await admin
      .from("student_registrations")
      .select("email, first_name, last_name, parent_email, parent_name, approval_status")
      .eq("id", registrationId)
      .maybeSingle();
    if (registrationError) return respond("Unable to verify registration", 500);
    if (!registration || registration.approval_status !== "approved") {
      return respond("An approved registration is required", 403);
    }

    // Destinations and identity come from the approved record, not the request.
    const studentEmail = registration.email;
    const studentName = `${registration.first_name} ${registration.last_name}`.trim();
    const studentUsername = registration.email;
    const parentEmail = registration.parent_email;
    const parentName = registration.parent_name;

    console.log("notify-student-approval: operation processed");

    // Welcome email to student with credentials
    if (studentEmail && studentPassword) {
      await sendMail({
        to: { address: studentEmail, display_name: studentName || "Student" },
        subject: "Welcome to Locus Learning Centre - Your Account is Ready",
        html: brandedTemplate({
          title: "Welcome! Your Registration is Approved",
          greeting: `Dear ${studentName || "Student"},`,
          intro:
            "Congratulations! Your registration has been approved and your student account is now active. Use the credentials below to log in to your student portal.",
          username: studentUsername || studentEmail,
          password: studentPassword,
          bullets: [
            "View your classes, assignments and tests",
            "Track your attendance and performance",
            "Receive announcements from your teachers",
          ],
        }),
      });
    }

    // Welcome email to parent with credentials
    if (parentEmail && parentPassword) {
      await sendMail({
        to: { address: parentEmail, display_name: parentName || "Parent/Guardian" },
        subject: `${studentName || "Your child"}'s Registration Approved - Parent Portal Access`,
        html: brandedTemplate({
          title: "Parent Portal Access Granted",
          greeting: `Dear ${parentName || "Parent/Guardian"},`,
          intro: `We are pleased to inform you that ${studentName || "your child"}'s registration has been approved. You can now access the parent portal using the credentials below.`,
          username: parentEmail,
          password: parentPassword,
          bullets: [
            "Monitor your child's attendance and performance",
            "View and pay fees online",
            "Communicate with teachers",
            "Access important announcements",
          ],
        }),
      });
    }

    console.log("notify-student-approval: operation processed");

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("notify-student-approval: operation failed");
    const errorMessage = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
};

if (import.meta.main) serve(handler);
