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
    const { adminEmail, studentName, studentEmail, grade, board } = await req.json();

    const emailResponse = await sendMail({
      to: [adminEmail],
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
});
