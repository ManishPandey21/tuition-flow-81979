import { isPrivilegedCaller } from "../_shared/privilegedCaller.ts";
import { escapeHtml, safeEmailUrl } from "../_shared/emailSafety.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "npm:zod@4.6.6";
import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const notificationSchema = z.object({
  studentFeeId: z.string().uuid(),
  eventType: z.enum(["due", "overdue", "paid", "reminder"]),
  // Legacy caller fields are ignored. Recipients, amounts and links come from the saved fee.
  paymentLink: z.string().url().optional(),
});

const deliverableAddress = (value: unknown) => {
  const address = String(value ?? "").trim();
  return address && !/@locuslearningcentre\.com$/i.test(address) ? address : "";
};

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

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!(await isPrivilegedCaller(req))) return new Response(JSON.stringify({ error: "Administrator access required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const { apiKey: mailerooApiKey, senderEmail: senderAddress, senderName } = await getEmailConfiguration();

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase environment variables");
    }

    if (!mailerooApiKey) {
      console.warn("send-fee-notifications: operation processed");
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
    const { studentFeeId, eventType } = payload;

    // Never trust a caller-supplied recipient or fee presentation. Resolve the complete
    // notification from the saved charge and its linked family records instead.
    const { data: fee, error: feeError } = await supabaseAdmin
      .from("student_fees")
      .select(`
        id,
        final_amount,
        due_date,
        fee_structures!inner ( name ),
        students!inner (
          full_name,
          parents ( full_name, email, notification_email )
        ),
        fee_payments ( amount ),
        payment_links ( short_url, status, expires_at )
      `)
      .eq("id", studentFeeId)
      .maybeSingle();
    if (feeError || !fee) throw new Error("Fee record not found");

    const student = (fee as any).students;
    const parents = Array.isArray(student?.parents) ? student.parents : [];
    const parent = parents.find((candidate: any) =>
      deliverableAddress(candidate?.notification_email) || deliverableAddress(candidate?.email)
    );
    const parentEmail = deliverableAddress(parent?.notification_email) || deliverableAddress(parent?.email);
    if (!parentEmail) throw new Error("No parent email address is saved for this fee");

    const studentName = student?.full_name || "Student";
    const feeStructure = Array.isArray((fee as any).fee_structures)
      ? (fee as any).fee_structures[0]
      : (fee as any).fee_structures;
    const feeName = feeStructure?.name || "School Fee";
    const total = Number((fee as any).final_amount ?? 0);
    const paid = ((fee as any).fee_payments ?? []).reduce((sum: number, payment: any) => sum + Number(payment.amount ?? 0), 0);
    const balance = Math.round((total - paid) * 100) / 100;
    const amount = eventType === "paid" ? total : balance;
    const dueDate = (fee as any).due_date;
    const activeLink = ((fee as any).payment_links ?? []).find((link: any) =>
      link.status === "active" && (!link.expires_at || new Date(link.expires_at) > new Date())
    );
    const paymentLink = activeLink?.short_url || undefined;

    const senderEmail = `${senderName} <${senderAddress}>`;

    let subject = "";
    let emailHtml = "";
    let emailText = "";

    const portalUrl = `${supabaseUrl.replace("/rest/v1", "")}/parent/fees`;
    const paymentButtonHtml = paymentLink
      ? `<div style="text-align: center; margin: 30px 0;">
          <a href="${safeEmailUrl(paymentLink)}" style="background-color: #2563eb; color: white; padding: 14px 32px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Pay Now</a>
        </div>`
      : "";

    if (eventType === "due" || eventType === "reminder") {
      subject = eventType === "reminder"
        ? `Reminder: Fee Payment Due for ${escapeHtml(studentName)}`
        : `Fee Payment Due: ${escapeHtml(feeName)} for ${escapeHtml(studentName)}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">Fee Payment ${
        eventType === "reminder" ? "Reminder" : "Due"
      }</h2>
          <p>Dear Parent,</p>
          <p>This is a ${
        eventType === "reminder" ? "friendly reminder" : "notification"
      } that the following fee is due for <strong>${escapeHtml(studentName)}</strong>:</p>
          <div style="background-color: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Fee:</strong> ${escapeHtml(feeName)}</p>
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
        } that the following fee is due for ${escapeHtml(studentName)}:\n\nFee: ${escapeHtml(feeName)}\nAmount: ${
          formatCurrency(amount)
        }\nDue Date: ${formatDate(dueDate)}\n\n${
          paymentLink ? `Pay online: ${safeEmailUrl(paymentLink)}\n\n` : ""
        }Please ensure timely payment to avoid late fees.\n\nView fee details: ${portalUrl}\n\nThank you for your cooperation.`;
    } else if (eventType === "overdue") {
      subject = `OVERDUE: Fee Payment Required for ${escapeHtml(studentName)}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #dc2626;">Fee Payment Overdue</h2>
          <p>Dear Parent,</p>
          <p>The following fee is <strong style="color: #dc2626;">OVERDUE</strong> for <strong>${escapeHtml(studentName)}</strong>:</p>
          <div style="background-color: #fee2e2; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #dc2626;">
            <p style="margin: 5px 0;"><strong>Fee:</strong> ${escapeHtml(feeName)}</p>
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
        `Fee Payment Overdue\n\nDear Parent,\n\nThe following fee is OVERDUE for ${escapeHtml(studentName)}:\n\nFee: ${escapeHtml(feeName)}\nAmount: ${
          formatCurrency(amount)
        }\nDue Date: ${formatDate(dueDate)}\nStatus: OVERDUE\n\n${
          paymentLink ? `Pay online: ${safeEmailUrl(paymentLink)}\n\n` : ""
        }Late fees may apply. Please make payment immediately to avoid additional charges.\n\nView fee details: ${portalUrl}\n\nIf you have already made the payment, please disregard this notice.\n\nThank you for your prompt attention.`;
    } else if (eventType === "paid") {
      subject = `Payment Confirmation: ${escapeHtml(feeName)} for ${escapeHtml(studentName)}`;
      emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #16a34a;">Payment Received</h2>
          <p>Dear Parent,</p>
          <p>We have successfully received the payment for <strong>${escapeHtml(studentName)}</strong>:</p>
          <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #16a34a;">
            <p style="margin: 5px 0;"><strong>Fee:</strong> ${escapeHtml(feeName)}</p>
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
        `Payment Received\n\nDear Parent,\n\nWe have successfully received the payment for ${escapeHtml(studentName)}:\n\nFee: ${escapeHtml(feeName)}\nAmount Paid: ${
          formatCurrency(amount)
        }\nPayment Date: ${
          formatDateTime(new Date().toISOString())
        }\nStatus: PAID\n\nThank you for your timely payment.\n\nView payment history: ${portalUrl}`;
    }

    console.log("send-fee-notifications: operation processed");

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
      throw new Error('Email provider rejected delivery. Check saved email settings.');
    }

    const emailData = await emailResponse.json();
    console.log("send-fee-notifications: operation processed");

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
      console.error("send-fee-notifications: operation failed");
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
    console.error("send-fee-notifications: operation failed");
    const message = error instanceof z.ZodError
      ? `Validation error: ${error.issues.map((err) => err.message).join(", ")}`
      : error.message || "Unknown error";

    return new Response(
      JSON.stringify({ error: message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
};

if (import.meta.main) serve(handler);
