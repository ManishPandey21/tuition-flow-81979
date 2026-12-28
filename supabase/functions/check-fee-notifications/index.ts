import { isPrivilegedCaller } from "../_shared/privilegedCaller.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface FeeNotification {
  student_fee_id: string;
  student_id: string;
  student_name: string;
  parent_email: string;
  parent_phone: string | null;
  fee_name: string;
  final_amount: number;
  assigned_date: string;
  notification_type: "due" | "overdue";
  payment_link: string | null;
}

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!(await isPrivilegedCaller(req))) return new Response(JSON.stringify({ error: "Administrator access required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase environment variables");
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log("Starting fee notification check...");

    // Calculate dates
    const today = new Date();
    const threeDaysFromNow = new Date(today);
    threeDaysFromNow.setDate(today.getDate() + 3);
    
    const todayStr = today.toISOString().split("T")[0];
    const threeDaysStr = threeDaysFromNow.toISOString().split("T")[0];

    console.log("Checking fees with due dates:", { today: todayStr, threeDays: threeDaysStr });

    // Query unpaid fees with their parent information
    const { data: fees, error: feesError } = await supabase
      .from("student_fees")
      .select(`
        id,
        student_id,
        final_amount,
        assigned_date,
        fee_structures!inner (
          name
        ),
        students!inner (
          full_name,
          parents!inner (
            email,
            phone
          )
        ),
        fee_payments (
          amount
        ),
        payment_links (
          short_url,
          status,
          expires_at
        )
      `)
      .not("students.parents.email", "is", null);

    if (feesError) {
      console.error("Error fetching unpaid fees:", feesError);
      throw feesError;
    }

    // A fee's balance is its final amount less the payments recorded against it.
    const unpaidFees = (fees ?? [])
      .map((fee) => ({ ...fee, balance: Math.round((Number(fee.final_amount) - (fee.fee_payments ?? []).reduce((sum: number, p: any) => sum + Number(p.amount), 0)) * 100) / 100 }))
      .filter((fee) => fee.balance > 0);

    console.log(`Found ${unpaidFees?.length || 0} unpaid fees`);

    if (!unpaidFees || unpaidFees.length === 0) {
      return new Response(
        JSON.stringify({ message: "No unpaid fees found", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const notifications: FeeNotification[] = [];

    for (const fee of unpaidFees) {
      // Calculate due date (30 days from assigned date)
      const assignedDate = new Date(fee.assigned_date);
      const dueDate = new Date(assignedDate);
      dueDate.setDate(assignedDate.getDate() + 30);
      const dueDateStr = dueDate.toISOString().split("T")[0];

      // Check if fee is due soon (within 3 days) or overdue
      const isDueSoon = dueDateStr <= threeDaysStr && dueDateStr >= todayStr;
      const isOverdue = dueDateStr < todayStr;

      if (!isDueSoon && !isOverdue) {
        continue;
      }

      // Check if notification was already sent in last 24 hours
      const oneDayAgo = new Date(today);
      oneDayAgo.setDate(today.getDate() - 1);

      const { data: recentNotifications } = await supabase
        .from("fee_notification_log")
        .select("id")
        .eq("student_fee_id", fee.id)
        .eq("notification_type", isOverdue ? "overdue" : "due")
        .gte("sent_at", oneDayAgo.toISOString())
        .limit(1);

      if (recentNotifications && recentNotifications.length > 0) {
        console.log(`Skipping notification for fee ${fee.id} - already sent recently`);
        continue;
      }

      // Get or create payment link
      let paymentLink = null;
      const activeLink = fee.payment_links?.find(
        (link: any) => link.status === "active" && 
        (!link.expires_at || new Date(link.expires_at) > today)
      );

      if (activeLink) {
        paymentLink = activeLink.short_url;
      } else {
        // Generate new payment link
        const linkExpiry = new Date(dueDate);
        linkExpiry.setDate(linkExpiry.getDate() + 30);

        const { data: linkData, error: linkError } = await supabase.functions.invoke(
          "create-payment-link",
          {
            body: {
              studentId: fee.student_id,
              studentFeeId: fee.id,
              description: `Payment for ${(fee.fee_structures as any)?.name || 'School Fee'}`,
              expiresAt: linkExpiry.toISOString(),
            },
          }
        );

        if (!linkError && linkData?.shortUrl) {
          paymentLink = linkData.shortUrl;
        }
      }

      const parent = (fee.students as any)?.parents?.[0];
      
      notifications.push({
        student_fee_id: fee.id,
        student_id: fee.student_id,
        student_name: (fee.students as any)?.full_name || 'Student',
        parent_email: parent?.email,
        parent_phone: parent?.phone,
        fee_name: (fee.fee_structures as any)?.name || 'School Fee',
        final_amount: fee.balance,
        assigned_date: fee.assigned_date,
        notification_type: isOverdue ? "overdue" : "due",
        payment_link: paymentLink,
      });
    }

    console.log(`Sending ${notifications.length} notifications`);

    // Send notifications
    const results = [];
    for (const notification of notifications) {
      try {
        const { data, error } = await supabase.functions.invoke(
          "send-fee-notifications",
          {
            body: {
              studentFeeId: notification.student_fee_id,
              parentEmail: notification.parent_email,
              studentName: notification.student_name,
              feeName: notification.fee_name,
              amount: notification.final_amount,
              dueDate: new Date(new Date(notification.assigned_date).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
              eventType: notification.notification_type,
              paymentLink: notification.payment_link ?? undefined,
            },
          }
        );

        if (error) {
          console.error(`Failed to send notification for fee ${notification.student_fee_id}:`, error);
          results.push({ fee_id: notification.student_fee_id, success: false, error: error.message });
        } else {
          console.log(`Successfully sent notification for fee ${notification.student_fee_id}`);
          results.push({ fee_id: notification.student_fee_id, success: true });
        }
      } catch (error: any) {
        console.error(`Error sending notification for fee ${notification.student_fee_id}:`, error);
        results.push({ fee_id: notification.student_fee_id, success: false, error: error.message });
      }
    }

    return new Response(
      JSON.stringify({
        message: "Fee notifications check completed",
        total_unpaid: unpaidFees.length,
        notifications_sent: results.filter(r => r.success).length,
        notifications_failed: results.filter(r => !r.success).length,
        results,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error("Error in check-fee-notifications:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
};

if (import.meta.main) serve(handler);
