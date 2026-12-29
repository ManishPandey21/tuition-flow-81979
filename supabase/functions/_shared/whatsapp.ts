import { decryptCredential, serviceClient } from './messagingSettings.ts';

/** The only file that knows how WhatsApp messages are sent. Never log a number, a message or a key here. */
const GRAPH = 'https://graph.facebook.com/v26.0';
const SITE = 'https://locuslearningcentre.com';
export const LANGUAGE = 'en';

const FOOTER = 'Reply STOP to end these messages';
const template = (name: string, before: string, after: string, example: string, path: string) => ({ name, before, after, example, path });

/** The message wordings that Meta approves, one for each alert type that may go to a phone. */
export const TEMPLATES: Record<string, ReturnType<typeof template>> = {
  absence: template('locus_attendance', 'Attendance update from Locus Learning Centre:', 'If this looks wrong, please contact the centre.', 'Asha Verma was marked absent in Class 10 Maths on 5 Jan 2027.', '/parent/attendance'),
  fee: template('locus_fee', 'Fee reminder from Locus Learning Centre:', 'You can see and pay this fee in the parent portal. If you have already paid, please ignore this message.', 'Fee due soon for Asha Verma. ₹1,500.00 for Monthly tuition is due on 5 Jan 2027.', '/parent/fees'),
  timetable: template('locus_class_change', 'Class timetable update from Locus Learning Centre:', 'The calendar in the parent portal has the latest class times.', 'Class 10 Maths has moved. The class on 5 Jan 2027 is now on 6 Jan 2027, 5:00 pm to 6:00 pm.', '/calendar'),
  result: template('locus_result', 'New result from Locus Learning Centre:', 'You can see the details in the parent portal.', 'Asha Verma got 18 out of 20 in Algebra test.', '/parent/performance'),
};

export const templateForMeta = (item: ReturnType<typeof template>) => ({
  name: item.name, language: LANGUAGE, category: 'UTILITY',
  components: [
    { type: 'BODY', text: `${item.before}\n\n{{1}}\n\n${item.after}`, example: { body_text: [[item.example]] } },
    { type: 'FOOTER', text: FOOTER },
    { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Open the portal', url: SITE + item.path }] },
  ],
});

export interface WhatsAppAccount { phoneNumberId: string; businessAccountId: string; accessToken: string }

export async function whatsAppAccount(client = serviceClient()): Promise<WhatsAppAccount | null> {
  const { data, error } = await client.from('whatsapp_settings').select('phone_number_id,business_account_id,encrypted_access_token').eq('id', true).maybeSingle();
  if (error) throw new Error('WhatsApp settings unavailable');
  return data && { phoneNumberId: data.phone_number_id, businessAccountId: data.business_account_id, accessToken: await decryptCredential(data.encrypted_access_token) };
}

/** Asks Meta for something. Never throws: a refusal comes back with Meta's error code. */
export async function askMeta(account: WhatsAppAccount, path: string, body?: unknown): Promise<{ ok: boolean; status: number; code: number | null; data: any }> {
  try {
    const response = await fetch(`${GRAPH}/${path}`, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${account.accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, code: data?.error?.code ?? null, data };
  } catch { return { ok: false, status: 0, code: null, data: null }; }
}

// Codes from Meta's list of WhatsApp errors.
const REASONS: Record<number, string> = {
  0: 'Meta no longer accepts the access token. Save a new one.', 190: 'The access token has expired. Save a new one.',
  10: 'The access token does not have permission to send messages.', 200: 'The access token does not have permission to send messages.',
  368: 'Meta has restricted this WhatsApp account.', 131031: 'Meta has locked this WhatsApp account.', 131042: 'Meta needs a working payment method for this WhatsApp account.',
  133010: 'The phone number is not registered with WhatsApp yet.',
  133005: 'That is not the PIN set for this number.', 133008: 'Too many wrong PINs. Wait before trying again.', 133009: 'The PIN was tried too quickly. Wait before trying again.',
  133016: 'This number was registered too often. Try again in three days.',
  131026: 'The number cannot receive WhatsApp messages.', 131050: 'The parent has blocked these messages in WhatsApp.',
  132001: 'Meta has not approved this message wording yet.', 132015: 'Meta has paused this message wording.', 132016: 'Meta has switched off this message wording.',
  131048: 'Meta is limiting messages from this number.', 130429: 'Too many messages were sent at once.', 131056: 'Too many messages went to one number.',
};
const ACCOUNT_WIDE = new Set([0, 10, 190, 200, 368, 131031, 131042, 133010]);
const HOPELESS = new Set([100, 131008, 131009, 131026, 131050, 132000, 132012, 132018]);

export const reasonFor = (code: number | null) => REASONS[code ?? -1] ?? (code === null ? 'Meta could not be reached.' : `Meta refused the request (code ${code}).`);

export type SendResult = { outcome: 'sent'; messageId: string } | { outcome: 'retry' | 'hold' | 'failed'; error: string };

/** Sends one alert. "hold" means that the account cannot send at all, so there is no point in trying the next one. */
export async function sendAlert(account: WhatsAppAccount, number: string, type: string, text: string): Promise<SendResult> {
  const item = TEMPLATES[type];
  if (!item) return { outcome: 'failed', error: 'This alert has no WhatsApp wording.' };
  const { ok, status, code, data } = await askMeta(account, `${account.phoneNumberId}/messages`, {
    messaging_product: 'whatsapp', to: number.replace(/\D/g, ''), type: 'template',
    // Meta refuses values with line breaks or long runs of spaces.
    template: { name: item.name, language: { code: LANGUAGE }, components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s+/g, ' ').trim().slice(0, 600) }] }] },
  });
  const messageId = data?.messages?.[0]?.id;
  if (ok && messageId) return { outcome: 'sent', messageId };
  const outcome = status === 401 || (code !== null && ACCOUNT_WIDE.has(code)) ? 'hold' : code !== null && HOPELESS.has(code) ? 'failed' : 'retry';
  return { outcome, error: reasonFor(status === 401 && code === null ? 190 : code) };
}
