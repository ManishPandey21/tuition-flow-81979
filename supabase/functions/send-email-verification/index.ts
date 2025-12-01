import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
const mailerooApiKey = Deno.env.get("MAILEROO_API_KEY");
const senderEmail = Deno.env.get("MAILEROO_FROM_EMAIL")
  ?? "School Management <notifications@maileroo.com>";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const sendMail = async (payload: {
  to: string[];
  subject: string;
  html: string;
}) => {
  if (!mailerooApiKey) {
    throw new Error("MAILEROO_API_KEY not configured");
  }

  const formData = new FormData();
  formData.append("from", senderEmail);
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
    const errorText = await response.text();
    throw new Error(`Maileroo error: ${errorText}`);
  }

  return response.json();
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
    await sendMail({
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
    await sendMail({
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