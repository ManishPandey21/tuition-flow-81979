import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const notificationSchema = z.object({
  studentFeeId: z.string().uuid(),
  parentEmail: z.string().email(),
  studentName: z.string(),
  feeName: z.string(),
  amount: z.number(),
  dueDate: z.string().nullable().optional(),
  eventType: z.enum(["due", "overdue", "paid", "reminder"]),
  paymentLink: z.string().url().optional(),
});

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(amount);
};

const formatDate = (value: string | null | undefined) => {
  if (!value) return "soon";
  try {
    return new Date(value).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch (_error) {
    return "soon";
  }
};

const formatDateTime = (value: string | null | undefined) => {
  if (!value) return "today";
  try {
    return new Date(value).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_error) {
    return "today";
  }
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const mailerooApiKey = Deno.env.get("MAILEROO_API_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase environment variables");
    }

    if (!mailerooApiKey) {
      console.warn("MAILEROO_API_KEY not configured");
      return new Response(
        JSON.stringify({
          skipped: true,
          reason: "MAILEROO_API_KEY not configured",
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const payload = notificationSchema.parse(await req.json());
    const {
      studentFeeId,
      parentEmail,
      studentName,
      feeName,
      amount,
      dueDate,
      eventType,
      paymentLink,
    } = payload;

    const senderEmail = Deno.env.get("MAILEROO_FROM_EMAIL") ||
      "Locus Learning Centre <no-reply@example.com>";

    let subject = "";
    let emailHtml = "";
    let emailText = "";

    const portalUrl = `${supabaseUrl.replace("/rest/v1", "")}/parent/fees`;
    const paymentButtonHtml = paymentLink
      ? `<div style="text-align: center; margin: 30px 0;">
          <a href="${paymentLink}" style="background-color: #2563eb; color: white; padding: 14px 32px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Pay Now</a>
        </div>`
      : "";

    if (eventType === "due" || eventType === "reminder") {
      subject = eventType === "reminder"
        ? `Reminder: Fee Payment Due for ${studentName}`
        : `Fee Payment Due: ${feeName} for ${studentName}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">Fee Payment ${
        eventType === "reminder" ? "Reminder" : "Due"
      }</h2>
          <p>Dear Parent,</p>
          <p>This is a ${
        eventType === "reminder" ? "friendly reminder" : "notification"
      } that the following fee is due for <strong>${studentName}</strong>:</p>
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Fee:</strong> ${feeName}</p>
            <p style="margin: 5px 0;"><strong>Amount:</strong> ${
        formatCurrency(amount)
      }</p>
            <p style="margin: 5px 0;"><strong>Due Date:</strong> ${
        formatDate(dueDate)
      }</p>
          </div>
          ${paymentButtonHtml}
          <p>Please ensure timely payment to avoid late fees.</p>
          <p>You can also view all fees and payment history in your parent portal:</p>
          <p style="text-align: center;">
            <a href="${portalUrl}" style="color: #2563eb;">View Fee Details</a>
          </p>
          <p>Thank you for your cooperation.</p>
        </div>
      `;
      emailText =
        `Fee Payment ${eventType === "reminder" ? "Reminder" : "Due"}\n\nDear Parent,\n\nThis is a ${
          eventType === "reminder" ? "friendly reminder" : "notification"
        } that the following fee is due for ${studentName}:\n\nFee: ${feeName}\nAmount: ${
          formatCurrency(amount)
        }\nDue Date: ${formatDate(dueDate)}\n\n${
          paymentLink ? `Pay online: ${paymentLink}\n\n` : ""
        }Please ensure timely payment to avoid late fees.\n\nView fee details: ${portalUrl}\n\nThank you for your cooperation.`;
    } else if (eventType === "overdue") {
      subject = `OVERDUE: Fee Payment Required for ${studentName}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #dc2626;">Fee Payment Overdue</h2>
          <p>Dear Parent,</p>
          <p>The following fee is <strong style="color: #dc2626;">OVERDUE</strong> for <strong>${studentName}</strong>:</p>
          <div style="background-color: #fee2e2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
            <p style="margin: 5px 0;"><strong>Fee:</strong> ${feeName}</p>
            <p style="margin: 5px 0;"><strong>Amount:</strong> ${
        formatCurrency(amount)
      }</p>
            <p style="margin: 5px 0;"><strong>Due Date:</strong> ${
        formatDate(dueDate)
      }</p>
            <p style="margin: 5px 0; color: #dc2626;"><strong>Status: OVERDUE</strong></p>
          </div>
          ${paymentButtonHtml}
          <p><strong>Late fees may apply.</strong> Please make payment immediately to avoid additional charges.</p>
          <p>You can also view all fees and payment history in your parent portal:</p>
          <p style="text-align: center;">
            <a href="${portalUrl}" style="color: #2563eb;">View Fee Details</a>
          </p>
          <p>If you have already made the payment, please disregard this notice.</p>
          <p>Thank you for your prompt attention.</p>
        </div>
      `;
      emailText =
        `Fee Payment Overdue\n\nDear Parent,\n\nThe following fee is OVERDUE for ${studentName}:\n\nFee: ${feeName}\nAmount: ${
          formatCurrency(amount)
        }\nDue Date: ${formatDate(dueDate)}\nStatus: OVERDUE\n\n${
          paymentLink ? `Pay online: ${paymentLink}\n\n` : ""
        }Late fees may apply. Please make payment immediately to avoid additional charges.\n\nView fee details: ${portalUrl}\n\nIf you have already made the payment, please disregard this notice.\n\nThank you for your prompt attention.`;
    } else if (eventType === "paid") {
      subject = `Payment Confirmation: ${feeName} for ${studentName}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #16a34a;">Payment Received</h2>
          <p>Dear Parent,</p>
          <p>We have successfully received the payment for <strong>${studentName}</strong>:</p>
          <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #16a34a;">
            <p style="margin: 5px 0;"><strong>Fee:</strong> ${feeName}</p>
            <p style="margin: 5px 0;"><strong>Amount Paid:</strong> ${
        formatCurrency(amount)
      }</p>
            <p style="margin: 5px 0;"><strong>Payment Date:</strong> ${
        formatDateTime(new Date().toISOString())
      }</p>
            <p style="margin: 5px 0; color: #16a34a;"><strong>Status: PAID</strong></p>
          </div>
          <p>Thank you for your timely payment.</p>
          <p>You can view your payment receipt in the parent portal:</p>
          <p style="text-align: center;">
            <a href="${portalUrl}" style="color: #2563eb;">View Payment History</a>
          </p>
        </div>
      `;
      emailText =
        `Payment Received\n\nDear Parent,\n\nWe have successfully received the payment for ${studentName}:\n\nFee: ${feeName}\nAmount Paid: ${
          formatCurrency(amount)
        }\nPayment Date: ${
          formatDateTime(new Date().toISOString())
        }\nStatus: PAID\n\nThank you for your timely payment.\n\nView payment history: ${portalUrl}`;
    }

    console.log("Sending email notification:", {
      to: parentEmail,
      subject,
      eventType,
    });

    const formData = new FormData();
    formData.append("from", senderEmail);
    formData.append("to", parentEmail);
    formData.append("subject", subject);
    formData.append("html", emailHtml);
    formData.append("text", emailText);

    const emailResponse = await fetch("https://smtp.maileroo.com/send", {
      method: "POST",
      headers: {
        "X-API-Key": mailerooApiKey,
      },
      body: formData,
    });

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      console.error("Failed to send email:", errorText);
      throw new Error(`Email delivery failed: ${errorText}`);
    }

    const emailData = await emailResponse.json();
    console.log("Email sent successfully:", emailData);

    // Log the notification to prevent spam
    const { error: logError } = await supabaseAdmin
      .from("fee_notification_log")
      .insert({
        student_fee_id: studentFeeId,
        parent_email: parentEmail,
        notification_type: eventType,
        payment_link: paymentLink || null,
      });

    if (logError) {
      console.error("Error logging notification:", logError);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Fee notification sent successfully",
        emailId: emailData?.id,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error("Error in send-fee-notifications:", error);
    const message = error instanceof z.ZodError
      ? `Validation error: ${error.errors.map((err) => err.message).join(", ")}`
      : error.message || "Unknown error";

    return new Response(
      JSON.stringify({ error: message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
