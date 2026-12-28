import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { serviceClient } from "../_shared/messagingSettings.ts";
import { signaturesMatch, signHmac } from "../_shared/razorpay.ts";

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Maileroo event names and the names used in our logs. Other events are acknowledged and ignored.
const EVENTS: Record<string, string> = { delivered: "delivered", opened: "opened", clicked: "clicked", failed: "failed", rejected: "failed" };

/**
 * Maileroo reports here what happened to bulk emails. Anyone can call this address, so the
 * signature on the raw body is checked before anything else is read.
 */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  const secret = Deno.env.get("MAILEROO_WEBHOOK_SECRET");
  if (!secret) {
    console.error("MAILEROO_WEBHOOK_SECRET is not configured");
    return reply(500, { error: "Webhook is not configured" });
  }
  const body = await req.text();
  if (!signaturesMatch(await signHmac(secret, body), req.headers.get("x-maileroo-signature") ?? "")) {
    return reply(401, { error: "Invalid signature" });
  }

  try {
    const payload = JSON.parse(body);
    const eventType = Object.hasOwn(EVENTS, payload.event_type) ? EVENTS[payload.event_type] : undefined;
    const messageIds = [payload.message_reference_id, payload.message_id].filter((id) => typeof id === "string" && id);
    if (!eventType || !messageIds.length) return reply(200, { ignored: true });

    const supabase = serviceClient();
    // Opened and clicked events carry no address, so the recipient comes from our own record of the send.
    const { data: sent, error: findError } = await supabase
      .from("email_tracking_events")
      .select("email_log_id, recipient_email, maileroo_message_id")
      .eq("event_type", "sent")
      .in("maileroo_message_id", messageIds)
      .limit(1)
      .maybeSingle();
    if (findError) throw findError;
    // Single emails, such as receipts, are not logged.
    if (!sent) return reply(200, { ignored: true });

    const { error: eventError } = await supabase.from("email_tracking_events").insert({
      email_log_id: sent.email_log_id,
      recipient_email: sent.recipient_email,
      event_type: eventType,
      maileroo_message_id: sent.maileroo_message_id,
      event_data: payload.event_data ?? {},
    });
    if (eventError) throw eventError;

    const { data: log, error: logError } = await supabase.from("email_logs").select("delivery_stats").eq("id", sent.email_log_id).single();
    if (logError) throw logError;
    const stats = log.delivery_stats ?? {};
    const { error: updateError } = await supabase.from("email_logs")
      .update({ delivery_stats: { ...stats, [eventType]: (stats[eventType] ?? 0) + 1 } })
      .eq("id", sent.email_log_id);
    if (updateError) throw updateError;
    return reply(200, { success: true });
  } catch {
    console.error("email-webhook: operation failed");
    return reply(500, { error: "Unable to record the event" });
  }
};

if (import.meta.main) serve(handler);
