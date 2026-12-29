import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@4.6.6';
import { encryptCredential, serviceClient } from '../_shared/messagingSettings.ts';
import { askMeta, LANGUAGE, reasonFor, sendAlert, templateForMeta, TEMPLATES, whatsAppAccount, type WhatsAppAccount } from '../_shared/whatsapp.ts';

const id = z.string().trim().regex(/^\d{5,25}$/);
const secret = z.string().trim().min(20).max(1000);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read') }),
  z.object({ action: z.literal('save'), phoneNumberId: id, businessAccountId: id, accessToken: secret.optional(), appSecret: secret.optional() }),
  z.object({ action: z.literal('check') }),
  z.object({ action: z.literal('register'), pin: z.string().regex(/^\d{6}$/) }),
  z.object({ action: z.literal('request-approval') }),
  z.object({ action: z.literal('send-test'), number: z.string().trim().regex(/^\+[1-9]\d{9,14}$/) }),
  z.object({ action: z.literal('activate'), on: z.boolean() }),
]);

/** What Meta says about the number and each message wording. */
const check = async (account: WhatsAppAccount) => {
  const number = await askMeta(account, `${account.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`);
  if (!number.ok) return { error: reasonFor(number.code) };
  const list = await askMeta(account, `${account.businessAccountId}/message_templates?fields=name,status,language,category&limit=200`);
  if (!list.ok) return { error: reasonFor(list.code) };
  const found = new Map<string, any>((list.data?.data ?? []).filter((item: any) => item.language === LANGUAGE).map((item: any) => [item.name, item]));
  return {
    number: number.data?.display_phone_number ?? '', name: number.data?.verified_name ?? '',
    wordings: Object.entries(TEMPLATES).map(([type, { name }]) => ({ type, status: String(found.get(name)?.status ?? 'MISSING'), category: String(found.get(name)?.category ?? '') })),
  };
};

export const handler = async (req: Request): Promise<Response> => {
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  try {
    const jwt = req.headers.get('Authorization')?.replace(/^Bearer /i, '');
    if (!jwt) return reply({ error: 'Unauthorized' }, 401);
    const client = serviceClient();
    const { data: { user }, error: authError } = await client.auth.getUser(jwt);
    if (authError || !user) return reply({ error: 'Unauthorized' }, 401);
    const { data: allowed, error: roleError } = await client.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    if (roleError || !allowed) return reply({ error: 'Administrator access required' }, 403);
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return reply({ error: 'Check the details and try again' }, 400);
    const body = parsed.data;

    const { data: saved, error: readError } = await client.from('whatsapp_settings').select('*').eq('id', true).maybeSingle();
    if (readError) throw readError;
    const log = (action: string, details: string) => client.from('audit_logs').insert({ action, performed_by: user.id, entity_type: 'settings', details });
    const turn = async (on: boolean) => {
      const { error } = await client.from('alert_settings').update({ phone_on: on }).eq('id', true);
      if (error) throw error;
    };

    if (body.action === 'read') {
      const [{ data: settings, error: settingsError }, { data: counts, error: countError }] = await Promise.all([
        client.from('alert_settings').select('phone_on').eq('id', true).single(), client.rpc('phone_alert_counts')]);
      if (settingsError || countError) throw settingsError ?? countError;
      return reply({
        on: settings.phone_on, saved: Boolean(saved), phoneNumberId: saved?.phone_number_id ?? '', businessAccountId: saved?.business_account_id ?? '',
        webhookUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/whatsapp-webhook`, verifyToken: saved?.verify_token ?? '', webhookConfirmed: Boolean(saved?.webhook_confirmed_at),
        lastError: saved?.last_error ?? null, lastErrorAt: saved?.last_error_at ?? null, counts: counts?.[0] ?? null,
      });
    }
    if (body.action === 'save') {
      if (!saved && (!body.accessToken || !body.appSecret)) return reply({ error: 'Add the access token and the app secret' }, 400);
      if (saved && saved.business_account_id !== body.businessAccountId && (!body.accessToken || !body.appSecret)) return reply({ error: 'Enter the access token and app secret of the new account' }, 400);
      // Sending stops until the new details have been checked.
      await turn(false);
      const { error } = await client.from('whatsapp_settings').upsert({
        id: true, phone_number_id: body.phoneNumberId, business_account_id: body.businessAccountId,
        encrypted_access_token: body.accessToken ? await encryptCredential(body.accessToken) : saved.encrypted_access_token,
        encrypted_app_secret: body.appSecret ? await encryptCredential(body.appSecret) : saved.encrypted_app_secret,
        verify_token: saved?.verify_token ?? crypto.randomUUID().replaceAll('-', ''),
        webhook_confirmed_at: body.appSecret ? null : saved?.webhook_confirmed_at ?? null, last_error: null, last_error_at: null, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      await log('update_whatsapp_settings', 'WhatsApp details saved securely; alerts switched off');
      return reply({ success: true });
    }
    if (body.action === 'activate' && !body.on) {
      await turn(false);
      await log('switch_whatsapp_alerts', 'WhatsApp alerts switched off');
      return reply({ success: true });
    }

    const account = saved && await whatsAppAccount(client);
    if (!account) return reply({ error: 'Save your WhatsApp details first' }, 400);
    if (body.action === 'register') {
      // Meta sends nothing from a number until this has been done once. The PIN is passed on and never saved.
      const registered = await askMeta(account, `${account.phoneNumberId}/register`, { messaging_product: 'whatsapp', pin: body.pin });
      if (!registered.ok) return reply({ error: reasonFor(registered.code) }, 400);
      await log('register_whatsapp_number', 'WhatsApp number registered with Meta');
      return reply({ success: true });
    }
    if (body.action === 'send-test') {
      const { data: claimed, error: claimError } = await client.rpc('claim_messaging_settings_test', { p_kind: 'whatsapp' });
      if (claimError) throw claimError;
      if (!claimed) return reply({ error: 'Wait one minute before sending another test' }, 429);
      const result = await sendAlert(account, body.number, 'absence', 'This is a test message. No student was marked absent.');
      if (result.outcome !== 'sent') return reply({ error: result.error }, 400);
      await log('test_whatsapp_settings', 'Test WhatsApp message accepted by Meta');
      return reply({ success: true });
    }

    const state = await check(account);
    if ('error' in state) return reply({ error: state.error }, 400);
    if (body.action === 'check') return reply(state);
    if (body.action === 'request-approval') {
      // Without this, Meta does not pass on delivery news or requests to stop.
      const subscribed = await askMeta(account, `${account.businessAccountId}/subscribed_apps`, {});
      if (!subscribed.ok) return reply({ error: reasonFor(subscribed.code) }, 400);
      for (const { type } of state.wordings.filter(({ status }) => status === 'MISSING')) {
        const asked = await askMeta(account, `${account.businessAccountId}/message_templates`, templateForMeta(TEMPLATES[type]));
        if (!asked.ok) return reply({ error: `Meta did not accept the ${type} wording. ${asked.data?.error?.error_user_msg ?? reasonFor(asked.code)}` }, 400);
      }
      await log('request_whatsapp_wordings', 'Message wordings sent to Meta for approval');
      return reply(await check(account));
    }
    if (state.wordings.some(({ status }) => status !== 'APPROVED')) return reply({ error: 'Meta has not approved every message wording yet' }, 400);
    if (!saved.webhook_confirmed_at) return reply({ error: 'Connect delivery news in Meta first, so that parents can reply STOP' }, 400);
    await turn(true);
    await log('switch_whatsapp_alerts', 'WhatsApp alerts switched on');
    return reply({ success: true });
  } catch {
    return reply({ error: 'Unable to complete the WhatsApp settings request. Please try again.' }, 500);
  }
};

if (import.meta.main) Deno.serve(handler);
