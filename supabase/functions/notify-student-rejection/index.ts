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
    const { email, firstName, lastName, reason } = await req.json();

    const emailResponse = await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
      to: [email],
      subject: "Registration Update",
      html: `
        <h1>Registration Status Update</h1>
        <p>Dear ${firstName} ${lastName},</p>
        <p>Thank you for your interest in our school management system.</p>
        <p>After careful review, we regret to inform you that we are unable to approve your registration at this time.</p>
        ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ""}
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
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
