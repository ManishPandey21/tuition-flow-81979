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
      studentEmail,
      studentName,
      studentUsername,
      studentPassword,
      parentEmail,
      parentName,
      parentPassword,
    } = await req.json();

    // Send email to student
    await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
      to: [studentEmail],
      subject: "Registration Approved - Welcome!",
      html: `
        <h1>Registration Approved!</h1>
        <p>Dear ${studentName},</p>
        <p>Congratulations! Your registration has been approved.</p>
        <h2>Your Login Credentials</h2>
        <ul>
          <li><strong>Username/Email:</strong> ${studentUsername}</li>
          <li><strong>Password:</strong> ${studentPassword}</li>
        </ul>
        <p><strong>Important:</strong> Please change your password after your first login for security.</p>
        <p>You can now log in to the school management system and access your dashboard.</p>
        <br>
        <p>Best regards,<br>School Administration</p>
      `,
    });

    // Send email to parent
    await resend.emails.send({
      from: "School Management <onboarding@resend.dev>",
      to: [parentEmail],
      subject: `${studentName}'s Registration Approved - Parent Access`,
      html: `
        <h1>Student Registration Approved</h1>
        <p>Dear ${parentName},</p>
        <p>We are pleased to inform you that ${studentName}'s registration has been approved.</p>
        <h2>Your Parent Portal Login Credentials</h2>
        <ul>
          <li><strong>Username/Email:</strong> ${parentEmail}</li>
          <li><strong>Password:</strong> ${parentPassword}</li>
        </ul>
        <p><strong>Important:</strong> Please change your password after your first login for security.</p>
        <p>Through the parent portal, you can:</p>
        <ul>
          <li>Monitor your child's attendance and performance</li>
          <li>View and pay fees online</li>
          <li>Communicate with teachers</li>
          <li>Access important announcements</li>
        </ul>
        <br>
        <p>Best regards,<br>School Administration</p>
      `,
    });

    console.log("Approval emails sent successfully");

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error sending approval emails:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
