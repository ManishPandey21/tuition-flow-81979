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
      data: { user },
    } = await supabaseClient.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '');

    if (!user) {
      throw new Error('Unauthorized');
    }

    const { transactionId, amount, reason, notes } = await req.json();

    console.log('Processing refund:', { transactionId, amount });

    // Get transaction details
    const { data: transaction, error: txError } = await supabaseClient
      .from('payment_transactions')
      .select('*')
      .eq('id', transactionId)
      .single();

    if (txError || !transaction) {
      throw new Error('Transaction not found');
    }

    if (transaction.status !== 'successful') {
      throw new Error('Can only refund successful payments');
    }

    // Create refund on Razorpay
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');

    const refundData = {
      amount: Math.round(amount * 100), // Convert to paise
      speed: 'normal',
      notes: {
        reason: reason,
        notes: notes,
      },
    };

    const authHeader = `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`;
    
    const razorpayResponse = await fetch(
      `https://api.razorpay.com/v1/payments/${transaction.razorpay_payment_id}/refund`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': authHeader,
        },
        body: JSON.stringify(refundData),
      }
    );

    if (!razorpayResponse.ok) {
      const error = await razorpayResponse.text();
      console.error('Razorpay API error:', error);
      throw new Error(`Razorpay API error: ${error}`);
    }

    const refund = await razorpayResponse.json();
    console.log('Refund created:', refund.id);

    // Save refund to database
    const { data: savedRefund, error: dbError } = await supabaseClient
      .from('payment_refunds')
      .insert({
        payment_transaction_id: transactionId,
        razorpay_refund_id: refund.id,
        amount: amount,
        status: refund.status,
        reason: reason,
        notes: notes,
        processed_by: user.id,
        processed_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (dbError) {
      console.error('Database error:', dbError);
      throw new Error(`Database error: ${dbError.message}`);
    }

    return new Response(
      JSON.stringify({
        refundId: refund.id,
        status: refund.status,
        amount: refund.amount / 100,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in process-refund:', error);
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
