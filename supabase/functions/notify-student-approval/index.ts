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
      studentEmail,
      studentName,
      studentUsername,
      studentPassword,
      parentEmail,
      parentName,
      parentPassword,
    } = await req.json();

    // Send email to student
    await sendMail({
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
    await sendMail({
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
