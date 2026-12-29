import { decryptCredential, serviceClient } from '../_shared/messagingSettings.ts';
import { signaturesMatch, signHmac } from '../_shared/razorpay.ts';
import { reasonFor } from '../_shared/whatsapp.ts';

const reply = (status: number, body: string) => new Response(body, { status, headers: { 'Content-Type': 'text/plain' } });
const STOP = /^\s*(stop|stop all|unsubscribe|cancel|end|band|बंद|बंद करो|रोकें)\s*[.!]*\s*$/i;

/**
 * Meta calls this with delivery news and with what parents write back. There is no signed-in caller, so the signature on the raw body is the only proof.
 * Replies are not stored; the only one acted on is a request to stop.
 */
export const handler = async (req: Request): Promise<Response> => {
  const client = serviceClient();
  const { data: settings, error } = await client.from('whatsapp_settings').select('verify_token,encrypted_app_secret,phone_number_id').eq('id', true).maybeSingle();
  if (error) return reply(500, 'Unavailable');
  if (!settings) return reply(404, 'Not set up');

  if (req.method === 'GET') {
    const query = new URL(req.url).searchParams;
    if (query.get('hub.mode') !== 'subscribe' || !signaturesMatch(settings.verify_token, query.get('hub.verify_token') ?? '')) return reply(403, 'Refused');
    const { error: saveError } = await client.from('whatsapp_settings').update({ webhook_confirmed_at: new Date().toISOString() }).eq('id', true);
    return saveError ? reply(500, 'Unavailable') : reply(200, query.get('hub.challenge') ?? '');
  }
  if (req.method !== 'POST') return reply(405, 'Method not allowed');

  const raw = await req.text();
  const expected = `sha256=${await signHmac(await decryptCredential(settings.encrypted_app_secret), raw)}`;
  if (!signaturesMatch(expected, req.headers.get('X-Hub-Signature-256') ?? '')) return reply(401, 'Invalid signature');

  let body: any;
  try { body = JSON.parse(raw); } catch { return reply(400, 'Invalid body'); }
  try {
    const values = (body?.entry ?? []).flatMap((entry: any) => entry?.changes ?? []).map((change: any) => change?.value)
      .filter((value: any) => value?.metadata?.phone_number_id === settings.phone_number_id);
    for (const value of values) {
      for (const { id, status, errors } of value.statuses ?? []) {
        if (!['delivered', 'read', 'failed'].includes(status)) continue;
        const { error: saveError } = await client.rpc('record_phone_delivery', { p_message_id: id, p_delivered: status !== 'failed', p_error: status === 'failed' ? reasonFor(errors?.[0]?.code ?? null) : null });
        if (saveError) throw saveError;
      }
      for (const message of value.messages ?? []) {
        if (!STOP.test(message?.text?.body ?? message?.button?.text ?? '') || !/^\d{10,15}$/.test(message.from ?? '')) continue;
        const { error: stopError } = await client.rpc('stop_phone_alerts', { p_number: `+${message.from}` });
        if (stopError) throw stopError;
      }
    }
    return reply(200, 'OK');
  } catch {
    // Meta tries again after a 5xx, and everything here can safely be repeated.
    console.error('WhatsApp news could not be saved');
    return reply(500, 'Try again');
  }
};

if (import.meta.main) Deno.serve(handler);
