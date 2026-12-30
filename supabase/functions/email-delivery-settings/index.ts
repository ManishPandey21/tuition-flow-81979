import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4.6.6';
import { encryptCredential, getEmailConfiguration, serviceClient } from '../_shared/messagingSettings.ts';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read') }),
  z.object({ action: z.literal('test'), recipient: z.string().trim().email().max(254) }),
  z.object({ action: z.literal('save'), senderEmail: z.string().trim().email().max(254), senderName: z.string().trim().min(1).max(100).regex(/^[^<>\r\n]+$/), apiKey: z.string().trim().min(1).max(4096).optional() }),
]);

export const handler = async (req: Request): Promise<Response> => {
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  try {
    const jwt = req.headers.get('Authorization')?.replace(/^Bearer /i, '');
    if (!jwt) return reply({ error: 'Unauthorized' }, 401);
    const admin = serviceClient();
    const { data: { user }, error: authError } = await admin.auth.getUser(jwt);
    if (authError || !user) return reply({ error: 'Unauthorized' }, 401);
    const { data: allowed, error: roleError } = await admin.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    if (roleError || !allowed) return reply({ error: 'Administrator access required' }, 403);
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return reply({ error: 'Check your email settings' }, 400);
    const body = parsed.data;
    const { data: settings, error: readError } = await admin.from('email_delivery_settings').select('sender_email,sender_name,encrypted_api_key').eq('id', true).maybeSingle();
    if (readError) throw readError;
    if (body.action === 'read') return reply({ senderEmail: settings?.sender_email || Deno.env.get('MAILEROO_SENDER_EMAIL') || 'admin@locuslearningcentre.com', senderName: settings?.sender_name || 'Locus Learning Centre', accountEmail: user.email || '', keyConfigured: Boolean(settings?.encrypted_api_key || Deno.env.get('MAILEROO_API_KEY')), source: settings?.encrypted_api_key ? 'admin' : Deno.env.get('MAILEROO_API_KEY') ? 'existing' : 'none' });
    if (body.action === 'save') {
      if (!body.apiKey && !settings?.encrypted_api_key && !Deno.env.get('MAILEROO_API_KEY')) return reply({ error: 'Enter a Maileroo API key before saving' }, 400);
      const encrypted = body.apiKey ? await encryptCredential(body.apiKey) : settings?.encrypted_api_key;
      const { error } = await admin.from('email_delivery_settings').upsert({ id: true, sender_email: body.senderEmail, sender_name: body.senderName, ...(encrypted ? { encrypted_api_key: encrypted } : {}), updated_at: new Date().toISOString() });
      if (error) throw error;
      await admin.from('audit_logs').insert({ action: 'update_email_delivery_settings', performed_by: user.id, entity_type: 'settings', details: 'Email delivery configuration saved securely' });
      return reply({ success: true });
    }
    const accountEmail = user.email?.trim().toLowerCase();
    if (!accountEmail) return reply({ error: 'Your signed-in account has no email address' }, 400);
    if (body.recipient.trim().toLowerCase() !== accountEmail) return reply({ error: 'Test emails can only be sent to your signed-in account email' }, 400);
    // Persist a cooldown before contacting the provider; no credentials or responses enter logs.
    const { data: claimed, error: claimError } = await admin.rpc('claim_messaging_settings_test', { p_kind: 'email' });
    if (claimError) throw claimError;
    if (!claimed) return reply({ error: 'Wait one minute before sending another test email' }, 429);
    const config = await getEmailConfiguration();
    if (!config.apiKey) return reply({ error: 'Save your Maileroo API key first' }, 400);
    const response = await fetch('https://smtp.maileroo.com/api/v2/emails', { method: 'POST', signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: { address: config.senderEmail, display_name: config.senderName }, to: [{ address: accountEmail }], subject: 'Locus Learning Centre — email settings test', html: '<p>Your email delivery settings are connected successfully.</p>' }) });
    if (!response.ok) return reply({ error: 'Maileroo rejected the test. Check the API key and verified sender in Maileroo.' }, 400);
    await admin.from('audit_logs').insert({ action: 'test_email_delivery_settings', performed_by: user.id, entity_type: 'settings', details: 'Test email accepted by provider' });
    return reply({ success: true });
  } catch {
    return reply({ error: 'Unable to complete the email settings request. Please try again.' }, 500);
  }
};

if (import.meta.main) Deno.serve(handler);