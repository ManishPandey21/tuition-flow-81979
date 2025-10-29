import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const processRefundSchema = z.object({
  transactionId: z.string().uuid(),
  amount: z.number().positive().max(10000000),
  reason: z.string().max(500).optional(),
  notes: z.string().max(1000).optional()
});

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    const {
      data: { user },
    } = await supabaseClient.auth.getUser();

    if (!user) {
      throw new Error('Unauthorized');
    }

    // Verify admin access
    const { data: isAdmin, error: roleError } = await supabaseClient.rpc('has_role', {
      _user_id: user.id,
      _role: 'admin'
    });

    if (roleError || !isAdmin) {
      console.error('Authorization failed - not admin:', user.id);
      throw new Error('Unauthorized: Admin access required for refunds');
    }

    // Parse and validate input
    const rawBody = await req.json();
    const validatedData = processRefundSchema.parse(rawBody);
    const { transactionId, amount, reason, notes } = validatedData;

    console.log('Processing refund:', { transactionId, amount, adminId: user.id });

    // Use service role key for database operations
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    // Get transaction details
    const { data: transaction, error: txError } = await supabaseAdmin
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

    if (amount > transaction.amount) {
      throw new Error('Refund amount cannot exceed transaction amount');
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
        processed_by: user.id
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
    console.log('Refund created:', refund.id, 'by admin:', user.id);

    // Save refund to database
    const { data: savedRefund, error: dbError } = await supabaseAdmin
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
    const errorMessage = error instanceof z.ZodError 
      ? `Validation error: ${error.errors.map(e => e.message).join(', ')}`
      : error instanceof Error ? error.message : 'Unknown error';
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: error instanceof Error && error.message.includes('Unauthorized') ? 403 : 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
