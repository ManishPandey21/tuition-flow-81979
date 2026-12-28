import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { serviceClient } from '../_shared/messagingSettings.ts';
import { isPrivilegedCaller } from '../_shared/privilegedCaller.ts';
import { razorpayGet } from '../_shared/razorpay.ts';

const DAYS = 180;
const LIMIT = 300;
const AT_ONCE = 8;

interface Charge { student_id: string; student_fee_id: string; amount: number; students: { full_name: string } | null }
interface Finding { student: string; amount: number; paymentId: string; outcome: 'credited' | 'review' }

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/**
 * Asks Razorpay about every unfinished checkout and open payment link, and credits the ones that were paid.
 * A payment larger than what is still owed may have been entered by hand already, so it is reported and not credited.
 */
export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (!(await isPrivilegedCaller(req))) return reply(403, { error: 'Administrator access required' });

  try {
    const client = serviceClient();
    const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();
    const [orders, links] = await Promise.all([
      client.from('payment_transactions').select('razorpay_order_id, student_id, student_fee_id, amount, students(full_name)')
        .eq('status', 'pending').not('razorpay_order_id', 'is', null).gte('created_at', since).order('created_at', { ascending: false }).limit(LIMIT),
      client.from('payment_links').select('link_id, student_id, student_fee_id, amount, students(full_name)')
        .eq('status', 'active').gte('created_at', since).order('created_at', { ascending: false }).limit(LIMIT),
    ]);
    if (orders.error || links.error) throw new Error('Unable to load unfinished payments');

    const rpc = async (name: string, args: Record<string, unknown>) => {
      const { data, error } = await client.rpc(name, args);
      if (error) throw new Error(error.message);
      return data;
    };
    const findings: Finding[] = [];
    let failed = 0;

    const settleOne = async (charge: Charge, payment: any, credit: () => Promise<any>) => {
      const finding = { student: charge.students?.full_name ?? 'Unknown student', amount: payment.amount / 100, paymentId: payment.id };
      const { data: known, error: knownError } = await client.from('fee_payments').select('id').eq('transaction_id', payment.id).limit(1);
      if (knownError) throw new Error(knownError.message);
      if (!known.length) {
        const owed = await rpc('recurring_fee_balance', { p_fee_id: charge.student_fee_id, p_student_id: charge.student_id });
        if (payment.amount - (payment.amount_refunded ?? 0) > Math.round(Number(owed) * 100)) {
          findings.push({ ...finding, outcome: 'review' });
          return;
        }
      }
      const { outcome } = await credit();
      if (outcome === 'mismatch') findings.push({ ...finding, outcome: 'review' });
      if (outcome === 'credited') findings.push({ ...finding, outcome });
      if ((outcome === 'credited' || outcome === 'already') && payment.amount_refunded > 0) {
        const refunds = await razorpayGet(`payments/${encodeURIComponent(payment.id)}/refunds`);
        for (const refund of refunds.items ?? []) {
          await rpc('record_online_refund', { p_refund_id: refund.id, p_payment_id: payment.id, p_amount_paise: refund.amount, p_status: refund.status });
        }
      }
    };

    // Two unfinished checkouts can belong to one fee, so each must see the balance the one before it left.
    let queue: Promise<unknown> = Promise.resolve();
    const settle = (...args: Parameters<typeof settleOne>) => {
      const turn = queue.then(() => settleOne(...args));
      queue = turn.catch(() => undefined);
      return turn;
    };

    const jobs = [
      ...(orders.data as any[]).map((order) => async () => {
        const payments = await razorpayGet(`orders/${encodeURIComponent(order.razorpay_order_id)}/payments`);
        const payment = (payments.items ?? []).find((item: any) => item.captured === true);
        if (!payment) return;
        await settle(order, payment, () => rpc('credit_online_payment', {
          p_order_id: order.razorpay_order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_currency: payment.currency,
        }));
      }),
      ...(links.data as any[]).map((link) => async () => {
        const found = await razorpayGet(`payment_links/${encodeURIComponent(link.link_id)}`);
        if (found.status === 'expired' || found.status === 'cancelled') {
          const { error } = await client.from('payment_links').update({ status: found.status }).eq('link_id', link.link_id).eq('status', 'active');
          if (error) throw new Error(error.message);
          return;
        }
        const paymentId = found.status === 'paid' && [found.payments].flat().find((item: any) => item?.payment_id)?.payment_id;
        if (!paymentId) return;
        const payment = await razorpayGet(`payments/${encodeURIComponent(paymentId)}`);
        if (payment.captured !== true) return;
        await settle(link, payment, () => rpc('credit_payment_link', {
          p_link_id: link.link_id, p_order_id: payment.order_id, p_payment_id: payment.id, p_amount_paise: payment.amount, p_currency: payment.currency,
        }));
      }),
    ];
    const checked = jobs.length;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        try { await job(); } catch (error) { failed++; console.error('reconcile-online-payments: one payment could not be checked', error); }
      }
    }));

    return reply(200, { checked, failed, more: orders.data.length === LIMIT || links.data.length === LIMIT, days: DAYS, findings });
  } catch (error) {
    console.error('Error in reconcile-online-payments:', error);
    return reply(500, { error: 'The check could not run. Please try again' });
  }
};

if (import.meta.main) Deno.serve(handler);
