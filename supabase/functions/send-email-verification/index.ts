import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const mailerooApiKey = Deno.env.get("MAILEROO_API_KEY");
const senderEmail = Deno.env.get("MAILEROO_SENDER_EMAIL") ?? "notifications@locuslearningcentre.com";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface EmailPayload {
  from: {
    address: string;
    display_name: string;
  };
  to: Array<{
    address: string;
    display_name: string;
  }>;
  subject: string;
  html: string;
}

const sendMail = async (payload: EmailPayload) => {
  if (!mailerooApiKey) {
    throw new Error("MAILEROO_API_KEY not configured");
  }

  console.log("Sending email via Maileroo v2 API to:", payload.to.map(t => t.address).join(", "));

  const response = await fetch("https://smtp.maileroo.com/api/v2/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${mailerooApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Maileroo error response:", errorText);
    throw new Error(`Maileroo error: ${errorText}`);
  }

  const result = await response.json();
  console.log("Maileroo send success:", result);
  return result;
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
      sendToStudent = true,
      sendToParent = true,
      isReminder = false,
    } = await req.json();

    console.log("send-email-verification: Processing request", {
      registrationId,
      studentEmail,
      parentEmail,
      sendToStudent,
      sendToParent,
      isReminder,
    });

    const verifyUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/verify-email`;
    const emailSubjectPrefix = isReminder ? "Reminder: " : "";

    // Send verification email to student
    if (sendToStudent && studentEmail && studentToken) {
      console.log("Sending verification email to student:", studentEmail);
      await sendMail({
        from: {
          address: senderEmail,
          display_name: "Locus Learning Center",
        },
        to: [{
          address: studentEmail,
          display_name: studentName || "Student",
        }],
        subject: `${emailSubjectPrefix}Verify Your Email - Student Registration`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: #333;">Email Verification Required</h1>
            <p>Dear ${studentName || "Student"},</p>
            <p>${isReminder ? "This is a reminder to verify your email address." : "Thank you for registering with our school management system."}</p>
            <p>Please verify your email address by clicking the button below:</p>
            <div style="text-align: center; margin: 24px 0;">
              <a href="${verifyUrl}?token=${studentToken}&type=student&id=${registrationId}" 
                 style="display: inline-block; padding: 14px 28px; background-color: #007bff; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                Verify Email Address
              </a>
            </div>
            <p style="color: #666; font-size: 14px;">Or copy and paste this link in your browser:</p>
            <p style="word-break: break-all; font-size: 12px; color: #888;">${verifyUrl}?token=${studentToken}&type=student&id=${registrationId}</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
            <p style="color: #666; font-size: 14px;"><strong>Note:</strong> Both you and your parent/guardian need to verify email addresses before admin can review your registration.</p>
            <br>
            <p>Best regards,<br>School Administration</p>
          </div>
        `,
      });
      console.log("Student verification email sent successfully");
    }

    // Send verification email to parent
    if (sendToParent && parentEmail && parentToken) {
      console.log("Sending verification email to parent:", parentEmail);
      await sendMail({
        from: {
          address: senderEmail,
          display_name: "Locus Learning Center",
        },
        to: [{
          address: parentEmail,
          display_name: parentName || "Parent/Guardian",
        }],
        subject: `${emailSubjectPrefix}Verify Your Email - ${studentName || "Student"}'s Registration`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: #333;">Email Verification Required</h1>
            <p>Dear ${parentName || "Parent/Guardian"},</p>
            <p>${isReminder ? "This is a reminder to verify your email address." : `${studentName || "A student"} has submitted a registration for our school management system.`}</p>
            <p>Please verify your email address by clicking the button below:</p>
            <div style="text-align: center; margin: 24px 0;">
              <a href="${verifyUrl}?token=${parentToken}&type=parent&id=${registrationId}" 
                 style="display: inline-block; padding: 14px 28px; background-color: #007bff; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">
                Verify Email Address
              </a>
            </div>
            <p style="color: #666; font-size: 14px;">Or copy and paste this link in your browser:</p>
            <p style="word-break: break-all; font-size: 12px; color: #888;">${verifyUrl}?token=${parentToken}&type=parent&id=${registrationId}</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
            <p style="color: #666; font-size: 14px;"><strong>Note:</strong> Both student and parent email addresses need to be verified before admin can review the registration.</p>
            <br>
            <p>Best regards,<br>School Administration</p>
          </div>
        `,
      });
      console.log("Parent verification email sent successfully");
    }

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
