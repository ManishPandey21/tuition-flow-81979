import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const {
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      transactionId,
    } = await req.json();

    console.log('Verifying payment:', { razorpayOrderId, razorpayPaymentId });

    // Verify signature
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET') ?? '';
    const body = razorpayOrderId + '|' + razorpayPaymentId;
    
    // Create HMAC using Web Crypto API
    const encoder = new TextEncoder();
    const keyData = encoder.encode(razorpayKeySecret);
    const messageData = encoder.encode(body);
    const key = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign('HMAC', key, messageData);
    const expectedSignature = Array.from(new Uint8Array(signature))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    if (expectedSignature !== razorpaySignature) {
      console.error('Signature verification failed');
      throw new Error('Invalid signature');
    }

    console.log('Signature verified successfully');

    // Update payment transaction
    const { data: transaction, error: updateError } = await supabaseClient
      .from('payment_transactions')
      .update({
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
        status: 'successful',
      })
      .eq('id', transactionId)
      .select('*, student_fees!inner(*)')
      .single();

    if (updateError) {
      console.error('Error updating transaction:', updateError);
      throw new Error(`Database error: ${updateError.message}`);
    }

    // Create fee payment record
    const { error: paymentError } = await supabaseClient
      .from('fee_payments')
      .insert({
        student_id: transaction.student_id,
        student_fee_id: transaction.student_fee_id,
        amount: transaction.amount,
        payment_method: 'razorpay',
        transaction_id: razorpayPaymentId,
        payment_date: new Date().toISOString(),
        notes: `Online payment via Razorpay - Order ID: ${razorpayOrderId}`,
      });

    if (paymentError) {
      console.error('Error creating fee payment:', paymentError);
      throw new Error(`Payment recording error: ${paymentError.message}`);
    }

    console.log('Payment verified and recorded successfully');

    return new Response(
      JSON.stringify({
        success: true,
        transactionId: transaction.id,
        paymentId: razorpayPaymentId,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in verify-razorpay-payment:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
