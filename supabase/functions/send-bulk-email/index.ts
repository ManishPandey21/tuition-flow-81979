import sanitizeHtml from "npm:sanitize-html@2.18.2";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { z } from "npm:zod@4.6.6";
import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const emailAddress = z.string().trim().email().max(254);
const filterSchema = z.object({
  type: z.enum(['single', 'class', 'grade', 'board', 'all']),
  parentId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
  grade: z.string().trim().min(1).max(50).optional(),
  board: z.string().trim().min(1).max(50).optional(),
}).passthrough();
const requestSchema = z.object({
  recipientFilter: filterSchema,
  recipientAudience: z.enum(['parents', 'students']).optional(),
  // Kept only so older browsers can identify the audience during deployment.
  // Email addresses in this array are never used for delivery.
  recipients: z.array(z.object({ type: z.enum(['parent', 'student']) }).passthrough()).max(5000).optional(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().min(1).max(200000),
  cc: z.array(emailAddress).max(50).optional(),
  bcc: z.array(emailAddress).max(50).optional(),
  attachments: z.array(z.object({
    name: z.string().max(200),
    url: z.string().max(2000),
    type: z.enum(['storage', 'direct']),
    content: z.string().max(7000000).optional(),
  })).max(3).optional(),
  template: z.string().max(50).optional(),
}).passthrough();

type Audience = 'parents' | 'students';
type RecipientFilter = z.infer<typeof filterSchema>;
type ResolvedRecipient = { email: string; name: string; type: 'parent' | 'student' };

const resolveRecipients = async (supabase: any, audience: Audience, filter: RecipientFilter): Promise<ResolvedRecipient[]> => {
  if (filter.type === 'class') throw new Error('Class targeting is not available');
  if (filter.type === 'grade' && !filter.grade) throw new Error('Select a grade');
  if (filter.type === 'board' && !filter.board) throw new Error('Select a board');
  if (filter.type === 'single' && audience === 'parents' && !filter.parentId && !filter.studentId) throw new Error('Select a parent');
  if (filter.type === 'single' && audience === 'students' && !filter.studentId) throw new Error('Select a student');

  let query;
  if (audience === 'parents') {
    query = supabase.from('parents').select('id,full_name,email,notification_email,student_id,students!inner(id,grade,board)');
    if (filter.type === 'single') {
      query = filter.parentId ? query.eq('id', filter.parentId) : query.eq('student_id', filter.studentId);
    } else if (filter.type === 'grade') {
      query = query.eq('students.grade', filter.grade);
    } else if (filter.type === 'board') {
      query = query.eq('students.board', filter.board);
    }
  } else {
    query = supabase.from('students').select('id,full_name,email,notification_email,grade,board');
    if (filter.type === 'single') query = query.eq('id', filter.studentId);
    else if (filter.type === 'grade') query = query.eq('grade', filter.grade);
    else if (filter.type === 'board') query = query.eq('board', filter.board);
  }

  const { data, error } = await query;
  if (error) throw new Error('Unable to resolve school recipients');
  const seen = new Set<string>();
  const resolved: ResolvedRecipient[] = [];
  for (const row of data ?? []) {
    const email = String(row.notification_email || row.email || '').trim();
    const key = email.toLowerCase();
    if (!emailAddress.safeParse(email).success || seen.has(key)) continue;
    seen.add(key);
    resolved.push({ email, name: row.full_name || email, type: audience === 'parents' ? 'parent' : 'student' });
  }
  return resolved;
};

// CC/BCC remain available for saved school contacts, but cannot be arbitrary
// addresses supplied only in the request body.
const assertKnownCopyAddresses = async (supabase: any, cc: string[] = [], bcc: string[] = []) => {
  const requested = [...cc, ...bcc].map(address => address.trim().toLowerCase());
  if (!requested.length) return;
  const [parents, students] = await Promise.all([
    supabase.from('parents').select('email,notification_email'),
    supabase.from('students').select('email,notification_email'),
  ]);
  if (parents.error || students.error) throw new Error('Unable to verify copy recipients');
  const known = new Set<string>();
  for (const row of [...(parents.data ?? []), ...(students.data ?? [])]) {
    for (const value of [row.email, row.notification_email]) {
      const address = String(value || '').trim().toLowerCase();
      if (address) known.add(address);
    }
  }
  if (requested.some(address => !known.has(address))) throw new Error('CC and BCC recipients must be saved school contacts');
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const token = authHeader.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { data: isAdmin, error: roleError } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    if (roleError || isAdmin !== true) return new Response(JSON.stringify({ error: 'Administrator access required' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) return new Response(JSON.stringify({ error: 'Check the email recipients and message' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const input = parsed.data;
    const audience: Audience = input.recipientAudience ?? (input.recipients?.[0]?.type === 'parent' ? 'parents' : 'students');
    const recipients = await resolveRecipients(supabase, audience, input.recipientFilter);
    if (!recipients.length) throw new Error('At least one saved school recipient is required');
    await assertKnownCopyAddresses(supabase, input.cc, input.bcc);

    const body = sanitizeHtml(input.body, {
      allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
      allowedAttributes: { ...sanitizeHtml.defaults.allowedAttributes, img: ['src', 'alt', 'width', 'height'], '*': ['style'] },
      allowedSchemes: ['https', 'http', 'mailto'],
      allowedSchemesByTag: { img: ['https'] },
      allowProtocolRelative: false,
      allowedStyles: { '*': { color: [/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgb\([0-9, .]+\))$/], 'text-align': [/^(left|right|center|justify)$/], 'font-weight': [/^(bold|normal|[1-9]00)$/] } },
    });
    if (!body.trim()) throw new Error('Email body is required');

    const { data: emailLog, error: logError } = await supabase.from('email_logs').insert({
      sent_by: user.id,
      recipient_type: input.recipientFilter.type,
      recipient_filter: input.recipientFilter,
      subject: input.subject.trim(),
      body,
      recipients,
      total_recipients: recipients.length,
      cc: input.cc || [],
      bcc: input.bcc || [],
      attachments: input.attachments || [],
      template: input.template || null,
      status: 'sending',
    }).select().single();
    if (logError) throw new Error('Failed to create email log');

    const { apiKey: mailerooApiKey, senderEmail: mailerooSenderEmail, senderName } = await getEmailConfiguration();
    if (!mailerooApiKey) throw new Error('MAILEROO_API_KEY not configured');
    if (!mailerooSenderEmail) throw new Error('MAILEROO_SENDER_EMAIL not configured');

    const messageIds: string[] = [];
    const trackingEvents: any[] = [];
    let sentCount = 0;
    let failedCount = 0;
    const batchSize = 10;
    for (let i = 0; i < recipients.length; i += batchSize) {
      const batch = recipients.slice(i, i + batchSize);
      const promises = batch.map(async (recipient) => {
        try {
          const emailPayload: {
            from: { address: string; display_name: string };
            to: Array<{ address: string; display_name: string }>;
            subject: string;
            html: string;
            cc?: Array<{ address: string; display_name?: string }>;
            bcc?: Array<{ address: string; display_name?: string }>;
          } = {
            from: { address: mailerooSenderEmail, display_name: senderName },
            to: [{ address: recipient.email, display_name: recipient.name || recipient.email }],
            subject: input.subject.trim(),
            html: body.trim(),
          };
          if (input.cc?.length) emailPayload.cc = input.cc.map(email => ({ address: email }));
          if (input.bcc?.length) emailPayload.bcc = input.bcc.map(email => ({ address: email }));

          const response = await fetch('https://smtp.maileroo.com/api/v2/emails', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mailerooApiKey}` },
            body: JSON.stringify(emailPayload),
          });
          const responseText = await response.text();
          let result: any;
          try { result = JSON.parse(responseText); } catch { result = { message: responseText }; }
          if (response.ok && result.success !== false) {
            sentCount++;
            const messageId = result.message_id || result.data?.message_id || `msg_${Date.now()}_${i}`;
            messageIds.push(messageId);
            trackingEvents.push({ email_log_id: emailLog.id, recipient_email: recipient.email, event_type: 'sent', maileroo_message_id: messageId, event_data: result });
          } else {
            failedCount++;
            trackingEvents.push({ email_log_id: emailLog.id, recipient_email: recipient.email, event_type: 'failed', event_data: { error: result.message || responseText, status: response.status } });
          }
        } catch (error) {
          failedCount++;
          trackingEvents.push({ email_log_id: emailLog.id, recipient_email: recipient.email, event_type: 'failed', event_data: { error: String(error) } });
        }
      });
      await Promise.all(promises);
    }

    if (trackingEvents.length) await supabase.from('email_tracking_events').insert(trackingEvents);
    const finalStatus = failedCount === recipients.length ? 'failed' : failedCount > 0 ? 'partially_sent' : 'sent';
    await supabase.from('email_logs').update({
      status: finalStatus,
      maileroo_message_ids: messageIds,
      delivery_stats: { sent: sentCount, delivered: 0, opened: 0, bounced: 0, failed: failedCount },
      error_message: failedCount > 0 ? `${failedCount} emails failed to send` : null,
    }).eq('id', emailLog.id);

    return new Response(JSON.stringify({ success: true, emailLogId: emailLog.id, sent: sentCount, failed: failedCount, status: finalStatus }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200,
    });
  } catch (error: any) {
    console.error('send-bulk-email: operation failed');
    return new Response(JSON.stringify({ error: error?.message || 'Unable to send the email' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    });
  }
};

if (import.meta.main) serve(handler);
