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
    const { adminEmail, studentName, studentEmail, grade, board } = await req.json();

    const emailResponse = await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
      to: [adminEmail],
      subject: "New Student Registration - Pending Approval",
      html: `
        <h1>New Student Registration</h1>
        <p>A new student has registered and is awaiting approval:</p>
        <ul>
          <li><strong>Name:</strong> ${studentName}</li>
          <li><strong>Email:</strong> ${studentEmail}</li>
          <li><strong>Grade:</strong> ${grade}</li>
          <li><strong>Board:</strong> ${board}</li>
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
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
