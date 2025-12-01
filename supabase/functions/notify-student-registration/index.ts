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
    const { email, firstName, lastName } = await req.json();

    const emailResponse = await sendMail({
      to: [email],
      subject: "Registration Received - Pending Approval",
      html: `
        <h1>Registration Received</h1>
        <p>Dear ${firstName} ${lastName},</p>
        <p>Thank you for registering with our school management system.</p>
        <p>Your registration has been received and is currently pending approval from our administrators.</p>
        <p>You will receive another email once your registration has been reviewed.</p>
        <br>
        <p>Best regards,<br>School Administration</p>
      `,
    });

    console.log("Registration confirmation email sent:", emailResponse);

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error sending registration confirmation:", error);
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
