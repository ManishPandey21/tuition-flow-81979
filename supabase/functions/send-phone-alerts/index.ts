import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { serviceClient } from '../_shared/messagingSettings.ts';
import { isPrivilegedCaller } from '../_shared/privilegedCaller.ts';
import { sendAlert, type SendResult, whatsAppAccount } from '../_shared/whatsapp.ts';

interface PhoneAlert { id: string; number: string; type: string; body: string }

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Sends the WhatsApp alerts that are due. Each result is saved at once, so a run that stops halfway repeats one message at most. */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (!(await isPrivilegedCaller(req))) return reply(403, { error: 'Administrator access required' });

  const client = serviceClient();
  const account = await whatsAppAccount(client).catch(() => null);
  if (!account) return reply(200, { sent: 0, waiting: 'WhatsApp is not set up' });
  const { data, error } = await client.rpc('claim_phone_alerts');
  if (error) return reply(500, { error: 'The WhatsApp alerts could not be loaded' });

  const counts = { sent: 0, retry: 0, hold: 0, failed: 0 };
  let stopped: SendResult | null = null;
  for (const alert of data as PhoneAlert[]) {
    const result: SendResult = stopped ?? await sendAlert(account, alert.number, alert.type, alert.body);
    if (result.outcome === 'hold') stopped = result;
    counts[result.outcome]++;
    const { error: saveError } = await client.rpc('finish_phone_alert', {
      p_id: alert.id, p_outcome: result.outcome, p_message_id: result.outcome === 'sent' ? result.messageId : null, p_error: result.outcome === 'sent' ? null : result.error,
    });
    if (saveError) { console.error('A WhatsApp alert could not be recorded'); return reply(500, { error: 'The results could not be saved', ...counts }); }
  }
  return reply(200, counts);
};

if (import.meta.main) Deno.serve(handler);
