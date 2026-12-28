import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "npm:zod@4.6.6";
import { sendPaymentReceipt } from '../_shared/paymentReceipt.ts';
import { razorpayAuthorization, signaturesMatch, signHmac } from '../_shared/razorpay.ts';



// Input validation schema
const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1).max(100),
  razorpayPaymentId: z.string().min(1).max(100),
  razorpaySignature: z.string().min(1).max(200),
  transactionId: z.string().uuid()
});

interface SavedTransaction { razorpay_order_id: string; amount: number; currency: string }

/** Credits the fee through the database, which does nothing if the webhook got there first. */
async function creditFee(client: any, saved: SavedTransaction, paymentId: string, signature?: string) {
  const { data, error } = await client.rpc('credit_online_payment', {
    p_order_id: saved.razorpay_order_id,
    p_payment_id: paymentId,
    p_amount_paise: Math.round(Number(saved.amount) * 100),
    p_currency: saved.currency,
    p_signature: signature ?? null,
  });
  if (error) throw new Error(`Payment recording error: ${error.message}`);
  if (data.outcome !== 'credited' && data.outcome !== 'already') throw new Error('Payment does not match transaction');
  return data as { outcome: 'credited' | 'already' };
}

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // Parse and validate input
    const rawBody = await req.json();
    const validatedData = verifyPaymentSchema.parse(rawBody);
    const {
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      transactionId,
    } = validatedData;

    console.log('Verifying payment:', { razorpayOrderId, razorpayPaymentId, transactionId });

    // Bind the signed provider order to the saved transaction before any write.
    const { data: saved, error: savedError } = await supabaseClient.from('payment_transactions')
      .select('id, student_id, student_fee_id, razorpay_order_id, amount, currency, status, razorpay_payment_id')
      .eq('id', transactionId).single();
    if (savedError || !saved || saved.razorpay_order_id !== razorpayOrderId) throw new Error('Payment does not match transaction');
    if (saved.status === 'successful') {
      if (saved.razorpay_payment_id !== razorpayPaymentId) throw new Error('Payment does not match transaction');
      // An earlier attempt may have stopped between confirming the payment and crediting the fee.
      await creditFee(supabaseClient, saved, razorpayPaymentId);
      return new Response(JSON.stringify({ success: true, transactionId: saved.id, paymentId: razorpayPaymentId }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const expectedSignature = await signHmac(Deno.env.get('RAZORPAY_KEY_SECRET') ?? '', `${razorpayOrderId}|${razorpayPaymentId}`);
    if (!signaturesMatch(expectedSignature, razorpaySignature)) {
      console.error('Signature verification failed');
      throw new Error('Invalid signature');
    }

    const provider = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
      headers: { Authorization: razorpayAuthorization() },
    });
    if (!provider.ok) { await provider.text(); throw new Error('Unable to verify payment with provider'); }
    const payment = await provider.json();
    if (payment.order_id !== saved.razorpay_order_id || payment.status !== 'captured' || payment.currency !== saved.currency || payment.amount !== Math.round(Number(saved.amount) * 100)) throw new Error('Payment is not captured or does not match the saved charge');

    console.log('Signature verified successfully');

    // The webhook may already have credited this payment and sent the receipt.
    const { outcome } = await creditFee(supabaseClient, saved, razorpayPaymentId, razorpaySignature);
    if (outcome === 'credited') await sendPaymentReceipt(supabaseClient, saved.student_id, Number(saved.amount), razorpayPaymentId);

    console.log('Payment verified and recorded successfully');

    return new Response(
      JSON.stringify({
        success: true,
        transactionId: saved.id,
        paymentId: razorpayPaymentId,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in verify-razorpay-payment:', error);
    const errorMessage = error instanceof z.ZodError 
      ? `Validation error: ${error.issues.map(e => e.message).join(', ')}`
      : error instanceof Error ? error.message : 'Unknown error';
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
};

if (import.meta.main) serve(handler);
