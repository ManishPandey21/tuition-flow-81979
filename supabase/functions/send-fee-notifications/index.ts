import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const notificationSchema = z.discriminatedUnion("eventType", [
  z.object({
    eventType: z.enum(["due", "overdue"]),
    studentId: z.string().uuid(),
    fees: z
      .array(
        z.object({
          id: z.string().uuid(),
          name: z.string().min(1).max(255),
          dueDate: z.string().datetime().optional().or(z.null()),
          amount: z.number().nonnegative(),
          balance: z.number().nonnegative(),
        })
      )
      .min(1),
  }),
  z.object({
    eventType: z.literal("paid"),
    studentId: z.string().uuid(),
    payment: z.object({
      amount: z.number().nonnegative(),
      method: z.string().min(1).optional(),
      reference: z.string().optional(),
      paidAt: z.string().datetime().optional(),
      feeName: z.string().optional(),
    }),
  }),
]);
const notificationSchema = z.object({
  eventType: z.enum(["due", "overdue"]),
  studentId: z.string().uuid(),
  fees: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1).max(255),
        dueDate: z.string().datetime().optional().or(z.null()),
        amount: z.number().nonnegative(),
        balance: z.number().nonnegative(),
      })
    )
    .min(1),
});

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount);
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
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const authHeader = req.headers.get("Authorization") ?? "";
    const isServiceRequest =
      req.headers.get("x-service-role") === "true" || authHeader === `Bearer ${supabaseServiceKey}`;

    const supabaseClient = createClient(
      supabaseUrl,
      isServiceRequest ? supabaseServiceKey || supabaseAnonKey : supabaseAnonKey,
      {
        global: {
          headers: !isServiceRequest && authHeader ? { Authorization: authHeader } : {},
        },
      }
    );

    let userId: string | null = null;

    if (!isServiceRequest) {
      const {
        data: { user },
        error: authError,
      } = await supabaseClient.auth.getUser();

      if (authError || !user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      userId = user.id;
    }

    const payload = notificationSchema.parse(await req.json());
    const { eventType, studentId } = payload;

    let parentQuery = supabaseClient
      .from("parents")
      .select("email, full_name, user_id, students:students!parents_student_id_fkey(full_name)")
      .eq("student_id", studentId);

    if (userId) {
      parentQuery = parentQuery.eq("user_id", userId);
    }

    const { data: parentProfile, error: parentError } = await parentQuery.limit(1).maybeSingle();

    const supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseClient.auth.getUser();

    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = notificationSchema.parse(await req.json());
    const { eventType, studentId, fees } = payload;

    const { data: parentProfile, error: parentError } = await supabaseClient
      .from("parents")
      .select("email, full_name, students:students!parents_student_id_fkey(full_name)")
      .eq("student_id", studentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (parentError) {
      throw new Error(`Unable to load parent profile: ${parentError.message}`);
    }

    if (!parentProfile || !parentProfile.email) {
      throw new Error("No parent email on file for notifications");
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const resendFrom = Deno.env.get("RESEND_FROM_EMAIL") ?? "EduManage <no-reply@example.com>";

    if (!resendApiKey) {
      console.warn("RESEND_API_KEY not configured; skipping fee notification email");
      return new Response(JSON.stringify({ skipped: true, reason: "RESEND_API_KEY not configured" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parentName = parentProfile.full_name ?? "Parent";
    const studentName = parentProfile.students?.full_name ?? "your child";

    let html = "";
    let text = "";

    if (eventType === "paid") {
      const payment = payload.payment;
      const amount = formatCurrency(payment.amount || 0);
      const paymentDate = formatDateTime(payment.paidAt);
      const method = payment.method ?? "online payment";
      const referenceLine = payment.reference
        ? `<p><strong>Reference:</strong> ${payment.reference}</p>`
        : "";
      const feeLine = payment.feeName
        ? `<p><strong>Fee:</strong> ${payment.feeName}</p>`
        : "";

      html = `
        <p>Hi ${parentName},</p>
        <p>We successfully received ${amount} for ${studentName} on ${paymentDate} via ${method}.</p>
        ${feeLine}
        ${referenceLine}
        <p>You can download a detailed receipt anytime from the EduManage parent portal.</p>
        <p>Thank you,<br/>The EduManage Team</p>
      `;

      text = `Hi ${parentName},\n\nWe successfully received ${amount} for ${studentName} on ${paymentDate} via ${method}.` +
        (payment.feeName ? `\nFee: ${payment.feeName}` : "") +
        (payment.reference ? `\nReference: ${payment.reference}` : "") +
        `\n\nYou can download a detailed receipt anytime from the EduManage parent portal.\n\nThank you,\nThe EduManage Team`;
    } else {
      const fees = payload.fees;
      const feeItems = fees
        .map((fee) => {
          const amount = formatCurrency(fee.balance || fee.amount || 0);
          return `<li><strong>${fee.name}</strong> – due ${formatDate(fee.dueDate)} – outstanding ${amount}</li>`;
        })
        .join("");

      const intro =
        eventType === "due"
          ? `This is a friendly reminder that the following fees are due soon for ${studentName}.`
          : `The following fees for ${studentName} are now overdue. Please complete payment as soon as possible.`;

      html = `
        <p>Hi ${parentName},</p>
        <p>${intro}</p>
        <ul>${feeItems}</ul>
        <p>You can review details and pay securely from the EduManage parent portal.</p>
        <p>Thank you,<br/>The EduManage Team</p>
      `;

      text = `Hi ${parentName},\n\n${intro}\n\n${fees
        .map((fee) => `• ${fee.name} – due ${formatDate(fee.dueDate)} – outstanding ${formatCurrency(fee.balance || fee.amount || 0)}`)
        .join("\n")}\n\nYou can review details and pay securely from the EduManage parent portal.\n\nThank you,\nThe EduManage Team`;
    }
    const feeItems = fees
      .map((fee) => {
        const amount = formatCurrency(fee.balance || fee.amount || 0);
        return `<li><strong>${fee.name}</strong> – due ${formatDate(fee.dueDate)} – outstanding ${amount}</li>`;
      })
      .join("");

    const intro =
      eventType === "due"
        ? `This is a friendly reminder that the following fees are due soon for ${studentName}.`
        : `The following fees for ${studentName} are now overdue. Please complete payment as soon as possible.`;

    const html = `
      <p>Hi ${parentName},</p>
      <p>${intro}</p>
      <ul>${feeItems}</ul>
      <p>You can review details and pay securely from the EduManage parent portal.</p>
      <p>Thank you,<br/>The EduManage Team</p>
    `;

    const text = `Hi ${parentName},\n\n${intro}\n\n${fees
      .map((fee) => `• ${fee.name} – due ${formatDate(fee.dueDate)} – outstanding ${formatCurrency(fee.balance || fee.amount || 0)}`)
      .join("\n")}\n\nYou can review details and pay securely from the EduManage parent portal.\n\nThank you,\nThe EduManage Team`;

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: resendFrom,
        to: parentProfile.email,
        subject:
          eventType === "due"
            ? `Fee reminder for ${studentName}`
            : eventType === "overdue"
            ? `Overdue fee notice for ${studentName}`
            : `Payment received for ${studentName}`,
            : `Overdue fee notice for ${studentName}`,
        html,
        text,
      }),
    });

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      console.error("Failed to send fee notification email", errorText);
      throw new Error(`Email delivery failed: ${errorText}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in send-fee-notifications:", error);
    const message = error instanceof z.ZodError
      ? `Validation error: ${error.errors.map((err) => err.message).join(", ")}`
      : error instanceof Error
      ? error.message
      : "Unknown error";

    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
