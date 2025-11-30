import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const webhookData = await req.json();
    console.log("Received webhook:", JSON.stringify(webhookData, null, 2));

    // Maileroo webhook payload structure:
    // {
    //   event: 'delivered' | 'opened' | 'bounced' | 'failed' | 'clicked',
    //   message_id: 'xxx',
    //   email: 'recipient@example.com',
    //   timestamp: '2024-01-01T00:00:00Z',
    //   ...other fields
    // }

    const { event, message_id, email, timestamp, ...eventData } = webhookData;

    if (!event || !message_id || !email) {
      console.error("Invalid webhook payload");
      return new Response(
        JSON.stringify({ error: "Invalid webhook payload" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        }
      );
    }

    // Find the email log by message_id
    const { data: emailLogs, error: findError } = await supabase
      .from("email_logs")
      .select("id, delivery_stats")
      .contains("maileroo_message_ids", [message_id]);

    if (findError || !emailLogs || emailLogs.length === 0) {
      console.error("Email log not found for message_id:", message_id);
      return new Response(
        JSON.stringify({ error: "Email log not found" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        }
      );
    }

    const emailLog = emailLogs[0];

    // Insert tracking event
    const { error: eventError } = await supabase
      .from("email_tracking_events")
      .insert({
        email_log_id: emailLog.id,
        recipient_email: email,
        event_type: event,
        maileroo_message_id: message_id,
        event_data: { timestamp, ...eventData },
      });

    if (eventError) {
      console.error("Error inserting tracking event:", eventError);
    }

    // Update delivery stats
    const stats = emailLog.delivery_stats || {
      sent: 0,
      delivered: 0,
      opened: 0,
      bounced: 0,
      failed: 0,
    };

    if (event === 'delivered') stats.delivered = (stats.delivered || 0) + 1;
    if (event === 'opened') stats.opened = (stats.opened || 0) + 1;
    if (event === 'bounced') stats.bounced = (stats.bounced || 0) + 1;
    if (event === 'failed') stats.failed = (stats.failed || 0) + 1;

    await supabase
      .from("email_logs")
      .update({ delivery_stats: stats })
      .eq("id", emailLog.id);

    console.log(`Updated stats for email log ${emailLog.id}:`, stats);

    return new Response(
      JSON.stringify({ success: true }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error("Error in email-webhook:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});