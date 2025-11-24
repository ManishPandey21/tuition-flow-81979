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
    const { email, firstName, lastName } = await req.json();

    const emailResponse = await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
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
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
