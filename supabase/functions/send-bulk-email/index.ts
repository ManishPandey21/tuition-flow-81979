import sanitizeHtml from "npm:sanitize-html@2.18.0";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface EmailRecipient {
  email: string;
  name: string;
  type: 'parent' | 'student';
}

interface SendBulkEmailRequest {
  recipientType: 'single' | 'class' | 'grade' | 'board' | 'all';
  recipientFilter: any;
  recipients: EmailRecipient[];
  subject: string;
  body: string;
  cc?: string[];
  bcc?: string[];
  attachments?: Array<{
    name: string;
    url: string;
    type: 'storage' | 'direct';
    content?: string; // base64 content for direct attachments
  }>;
  template?: string;
}

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("send-bulk-email: operation processed");
    
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    // Get user from auth header
    const authHeader = req.headers.get("Authorization");
    console.log("send-bulk-email: operation processed");
    
    if (!authHeader) {
      console.error("send-bulk-email: operation failed");
      return new Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) {
      return new Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Bulk communications are an administrator action. Never trust portal
    // selection, request fields, or user-editable metadata for this permission.
    const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });
    if (roleError || isAdmin !== true) {
      return new Response(JSON.stringify({ error: "Administrator access required" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    
    console.log("send-bulk-email: operation processed");

    const {
      recipientType,
      recipientFilter,
      recipients,
      subject,
      body: rawBody,
      cc,
      bcc,
      attachments,
      template,
    }: SendBulkEmailRequest = await req.json();

    const body = sanitizeHtml(typeof rawBody === "string" ? rawBody : "", {
      allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img"]),
      allowedAttributes: { ...sanitizeHtml.defaults.allowedAttributes, img: ["src", "alt", "width", "height"], "*": ["style"] },
      allowedSchemes: ["https", "http", "mailto"],
      allowedSchemesByTag: { img: ["https"] },
      allowProtocolRelative: false,
      allowedStyles: { "*": { "color": [/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgb\([0-9, .]+\))$/], "text-align": [/^(left|right|center|justify)$/], "font-weight": [/^(bold|normal|[1-9]00)$/] } },
    });

    // Validate required fields
    if (!subject?.trim()) {
      throw new Error("Subject is required");
    }
    if (!body?.trim()) {
      throw new Error("Email body is required");
    }
    if (!recipients || recipients.length === 0) {
      throw new Error("At least one recipient is required");
    }

    console.log("send-bulk-email: operation processed");

    // Create email log entry
    const { data: emailLog, error: logError } = await supabase
      .from("email_logs")
      .insert({
        sent_by: user.id,
        recipient_type: recipientType,
        recipient_filter: recipientFilter,
        subject,
        body,
        recipients,
        total_recipients: recipients.length,
        cc: cc || [],
        bcc: bcc || [],
        attachments: attachments || [],
        template: template || null,
        status: "sending",
      })
      .select()
      .single();

    if (logError) {
      console.error("send-bulk-email: operation failed");
      throw new Error("Failed to create email log");
    }

    console.log("send-bulk-email: operation processed");

    // Send emails via Maileroo v2 API
    const { apiKey: mailerooApiKey, senderEmail: mailerooSenderEmail, senderName } = await getEmailConfiguration();
    if (!mailerooApiKey) {
      throw new Error("MAILEROO_API_KEY not configured");
    }

    if (!mailerooSenderEmail) {
      throw new Error("MAILEROO_SENDER_EMAIL not configured");
    }

    console.log("send-bulk-email: operation processed");
    console.log("send-bulk-email: operation processed");
    const messageIds: string[] = [];
    const trackingEvents: any[] = [];
    let sentCount = 0;
    let failedCount = 0;

    // Send emails in batches to avoid overwhelming the API
    const batchSize = 10;
    for (let i = 0; i < recipients.length; i += batchSize) {
      const batch = recipients.slice(i, i + batchSize);
      
      const promises = batch.map(async (recipient) => {
        try {
          console.log("send-bulk-email: operation processed");

          // Build Maileroo v2 API JSON payload
          const emailPayload: {
            from: { address: string; display_name: string };
            to: Array<{ address: string; display_name: string }>;
            subject: string;
            html: string;
            cc?: Array<{ address: string; display_name?: string }>;
            bcc?: Array<{ address: string; display_name?: string }>;
          } = {
            from: {
              address: mailerooSenderEmail,
              display_name: senderName
            },
            to: [{
              address: recipient.email,
              display_name: recipient.name || recipient.email
            }],
            subject: subject.trim(),
            html: body.trim()
          };

          // Add CC recipients if provided
          if (cc && cc.length > 0) {
            emailPayload.cc = cc.map(email => ({ address: email }));
          }

          // Add BCC recipients if provided
          if (bcc && bcc.length > 0) {
            emailPayload.bcc = bcc.map(email => ({ address: email }));
          }

          console.log("send-bulk-email: operation processed");

          // Send email using Maileroo v2 API with Bearer token
          const response = await fetch("https://smtp.maileroo.com/api/v2/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${mailerooApiKey}`,
            },
            body: JSON.stringify(emailPayload),
          });

          const responseText = await response.text();
          console.log("send-bulk-email: operation processed");

          let result: any;
          try {
            result = JSON.parse(responseText);
          } catch {
            result = { message: responseText };
          }

          if (response.ok && result.success !== false) {
            sentCount++;
            const messageId = result.message_id || result.data?.message_id || `msg_${Date.now()}_${i}`;
            messageIds.push(messageId);
            
            // Log sent event
            trackingEvents.push({
              email_log_id: emailLog.id,
              recipient_email: recipient.email,
              event_type: 'sent',
              maileroo_message_id: messageId,
              event_data: result,
            });
            
            console.log("send-bulk-email: operation processed");
          } else {
            console.error("send-bulk-email: operation failed");
            failedCount++;
            
            // Log failed event
            trackingEvents.push({
              email_log_id: emailLog.id,
              recipient_email: recipient.email,
              event_type: 'failed',
              event_data: { error: result.message || responseText, status: response.status },
            });
          }
        } catch (error) {
          console.error("send-bulk-email: operation failed");
          failedCount++;
          
          trackingEvents.push({
            email_log_id: emailLog.id,
            recipient_email: recipient.email,
            event_type: 'failed',
            event_data: { error: String(error) },
          });
        }
      });

      await Promise.all(promises);
    }

    // Insert tracking events
    if (trackingEvents.length > 0) {
      await supabase.from("email_tracking_events").insert(trackingEvents);
    }

    // Update email log with results
    const finalStatus = failedCount === recipients.length ? 'failed' 
      : failedCount > 0 ? 'partially_sent' 
      : 'sent';

    await supabase
      .from("email_logs")
      .update({
        status: finalStatus,
        maileroo_message_ids: messageIds,
        delivery_stats: {
          sent: sentCount,
          delivered: 0,
          opened: 0,
          bounced: 0,
          failed: failedCount,
        },
        error_message: failedCount > 0 ? `${failedCount} emails failed to send` : null,
      })
      .eq("id", emailLog.id);

    console.log("send-bulk-email: operation processed");

    return new Response(
      JSON.stringify({
        success: true,
        emailLogId: emailLog.id,
        sent: sentCount,
        failed: failedCount,
        status: finalStatus,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error("send-bulk-email: operation failed");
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
