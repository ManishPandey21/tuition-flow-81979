import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { escapeHtml } from '../_shared/emailSafety.ts';
import { serviceClient } from '../_shared/messagingSettings.ts';
import { isPrivilegedCaller } from '../_shared/privilegedCaller.ts';
import { sendMail } from '../_shared/welcomeEmail.ts';

const SITE = 'https://locuslearningcentre.com';

interface Alert { id: string; address: string | null; person: string | null; title: string; message: string; link: string | null }

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const page = (alerts: Alert[]) => `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#0d224a;">
    <h1 style="font-size:20px;">Locus Learning Centre</h1>
    <p>Dear ${escapeHtml(alerts[0].person || 'member')},</p>
    ${alerts.map(({ title, message, link }) => `
      <div style="border-left:4px solid #0d224a;padding:4px 16px;margin:20px 0;">
        <p style="margin:0 0 6px;font-weight:bold;">${escapeHtml(title)}</p>
        <p style="margin:0 0 6px;">${escapeHtml(message)}</p>
        ${link?.startsWith('/') ? `<a href="${escapeHtml(SITE + link)}" style="color:#0d224a;">Open in the portal</a>` : ''}
      </div>`).join('')}
    <p style="font-size:12px;color:#4a5670;">You can choose which alerts reach you by email on the <a href="${SITE}/notifications" style="color:#4a5670;">Alerts page</a>.</p>
  </div>`;

/** Sends the alert emails that are due. Alerts for one address that are due together share one email. */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (!(await isPrivilegedCaller(req))) return reply(403, { error: 'Administrator access required' });

  const client = serviceClient();
  const { data, error } = await client.rpc('claim_alert_emails');
  if (error) return reply(500, { error: 'The alert emails could not be loaded' });

  const inboxes = new Map<string, Alert[]>();
  const nowhere: string[] = [];
  for (const alert of data as Alert[]) {
    if (!alert.address) { nowhere.push(alert.id); continue; }
    const address = alert.address.toLowerCase();
    inboxes.set(address, [...(inboxes.get(address) ?? []), alert]);
  }

  const sent: string[] = [];
  const retry: string[] = [];
  for (const [address, alerts] of inboxes) {
    const ids = alerts.map(({ id }) => id);
    try {
      await sendMail({
        to: { address, display_name: alerts[0].person || address },
        subject: (alerts.length === 1 ? alerts[0].title : `${alerts.length} new alerts from Locus Learning Centre`).slice(0, 250),
        html: page(alerts),
      });
      sent.push(...ids);
    } catch { retry.push(...ids); }
  }
  const { error: saveError } = await client.rpc('finish_alert_emails', { p_sent: sent, p_retry: retry, p_no_address: nowhere });
  if (saveError) console.error('Sent alert emails could not be recorded');
  return reply(saveError ? 500 : 200, { sent: sent.length, failed: retry.length, withoutAddress: nowhere.length });
};

if (import.meta.main) Deno.serve(handler);
