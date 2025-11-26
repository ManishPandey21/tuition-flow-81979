import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      registrationId,
      studentEmail,
      studentName,
      studentToken,
      parentEmail,
      parentName,
      parentToken,
    } = await req.json();

    const verifyUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/verify-email`;

    // Send verification email to student
    await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
      to: [studentEmail],
      subject: "Verify Your Email - Student Registration",
      html: `
        <h1>Email Verification Required</h1>
        <p>Dear ${studentName},</p>
        <p>Thank you for registering with our school management system.</p>
        <p>Please verify your email address by clicking the link below:</p>
        <a href="${verifyUrl}?token=${studentToken}&type=student&id=${registrationId}" style="display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 4px; margin: 16px 0;">
          Verify Email Address
        </a>
        <p>Or copy and paste this link in your browser:</p>
        <p style="word-break: break-all;">${verifyUrl}?token=${studentToken}&type=student&id=${registrationId}</p>
        <p><strong>Note:</strong> Both you and your parent/guardian need to verify email addresses before admin can review your registration.</p>
        <br>
        <p>Best regards,<br>School Administration</p>
      `,
    });

    // Send verification email to parent
    await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
      to: [parentEmail],
      subject: `Verify Your Email - ${studentName}'s Registration`,
      html: `
        <h1>Email Verification Required</h1>
        <p>Dear ${parentName},</p>
        <p>${studentName} has submitted a registration for our school management system.</p>
        <p>Please verify your email address by clicking the link below:</p>
        <a href="${verifyUrl}?token=${parentToken}&type=parent&id=${registrationId}" style="display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 4px; margin: 16px 0;">
          Verify Email Address
        </a>
        <p>Or copy and paste this link in your browser:</p>
        <p style="word-break: break-all;">${verifyUrl}?token=${parentToken}&type=parent&id=${registrationId}</p>
        <p><strong>Note:</strong> Both student and parent email addresses need to be verified before admin can review the registration.</p>
        <br>
        <p>Best regards,<br>School Administration</p>
      `,
    });

    console.log("Verification emails sent successfully");

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error sending verification emails:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});