import { serviceClient } from '../_shared/messagingSettings.ts';
import { sendPaymentReceipt } from '../_shared/paymentReceipt.ts';
import { signaturesMatch, signHmac } from '../_shared/razorpay.ts';

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const LINK_STATUS: Record<string, string> = { 'payment_link.expired': 'expired', 'payment_link.cancelled': 'cancelled' };

/** Razorpay stops waiting after a few seconds, so mail goes out after the reply where the platform allows it. */
const afterReply = async (work: Promise<void>) => {
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work);
  else await work;
};

const call = async (client: any, name: string, args: Record<string, unknown>) => {
  const { data, error } = await client.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
};

/**
 * Razorpay calls this when money moves, so payments count even if the payer's browser never reported back.
 * The signature is the only proof of who is calling. Events can repeat and arrive out of order; the database functions allow for both.
 * A 5xx reply makes Razorpay try again, so it is used only for problems that a retry can fix.
 */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' });
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) {
    console.error('RAZORPAY_WEBHOOK_SECRET is not configured');
    return reply(500, { error: 'Webhook is not configured' });
  }

  const body = await req.text();
  if (!signaturesMatch(await signHmac(secret, body), req.headers.get('X-Razorpay-Signature') ?? '')) return reply(401, { error: 'Invalid signature' });

  try {
    const { event, payload } = JSON.parse(body);
    const payment = payload?.payment?.entity;
    const link = payload?.payment_link?.entity;
    const refund = payload?.refund?.entity;
    const client = serviceClient();
    let result: any = { outcome: 'ignored' };

    if (event === 'payment.captured' && payment?.order_id) {
      result = await call(client, 'credit_online_payment', {
        p_order_id: payment.order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_currency: payment.currency,
      });
    } else if (event === 'payment_link.paid' && link?.id && payment?.order_id) {
      result = await call(client, 'credit_payment_link', {
        p_link_id: link.id, p_order_id: payment.order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_currency: payment.currency,
      });
    } else if (LINK_STATUS[event] && link?.id) {
      const { error } = await client.from('payment_links').update({ status: LINK_STATUS[event] }).eq('link_id', link.id).eq('status', 'active');
      if (error) throw new Error(error.message);
      result = { outcome: 'updated' };
    } else if (['refund.created', 'refund.processed', 'refund.failed'].includes(event) && refund?.id) {
      // The refund can overtake the news of its own payment. Razorpay also refunds payments it never captured; those were never credited.
      if (payment?.captured === true && payment.order_id) {
        await call(client, 'credit_online_payment', {
          p_order_id: payment.order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_currency: payment.currency,
        });
      }
      result = await call(client, 'record_online_refund', {
        p_refund_id: refund.id, p_payment_id: refund.payment_id, p_amount_paise: refund.amount,
        p_status: event === 'refund.created' ? refund.status : event.slice('refund.'.length),
        p_reason: refund.notes?.reason ?? null, p_notes: refund.notes?.notes ?? null,
      });
    }

    if (result.outcome === 'mismatch') console.error('Needs a person: Razorpay does not match the saved record', { event, payment: payment?.id, refund: refund?.id });
    else console.log('razorpay-webhook:', event, result.outcome);
    if (result.outcome === 'credited') await afterReply(sendPaymentReceipt(client, result.student_id, Number(result.amount), payment.id));
    return reply(200, { outcome: result.outcome });
  } catch (error) {
    console.error('Error in razorpay-webhook:', error);
    return reply(500, { error: 'Not recorded' });
  }
};

if (import.meta.main) Deno.serve(handler);
