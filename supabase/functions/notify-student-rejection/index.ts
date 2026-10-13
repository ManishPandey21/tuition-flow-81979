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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, firstName, lastName, reason } = await req.json();

    const emailResponse = await sendMail({
      to: [email],
      subject: "Registration Update",
      html: `
        <h1>Registration Status Update</h1>
        <p>Dear ${escapeHtml(firstName)} ${escapeHtml(lastName)},</p>
        <p>Thank you for your interest in our school management system.</p>
        <p>After careful review, we regret to inform you that we are unable to approve your registration at this time.</p>
        ${reason ? `<p><strong>Reason:</strong> ${escapeHtml(reason)}</p>` : ""}
        <p>If you have any questions or would like to discuss this further, please contact our administration office.</p>
        <br>
        <p>Best regards,<br>School Administration</p>
      `,
    });

    console.log("Rejection email sent:", emailResponse);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error sending rejection email:", error);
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
