import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "npm:zod@4.6.6";
import { razorpayAuthorization } from "../_shared/razorpay.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const processRefundSchema = z.object({
  transactionId: z.string().uuid(),
  amount: z.number().positive().max(10000000),
  reason: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
  // One id per opened refund form, so that a retry after a lost reply cannot refund twice.
  requestId: z.string().uuid().optional()
});

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    );

    // Pass the token: without a stored session, getUser() on its own reports nobody signed in.
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) throw new Error('Unauthorized');
    const { data: { user } } = await supabaseClient.auth.getUser(token);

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
    const { transactionId, amount, reason, notes, requestId } = validatedData;

    console.log('Processing refund:', { transactionId, amount, adminId: user.id });

    // Use service role key for database operations
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { 'x-acting-user': user.id } } },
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

    if (!transaction.razorpay_payment_id) {
      throw new Error('This payment has no Razorpay payment ID, so it cannot be refunded here');
    }

    const amountPaise = Math.round(amount * 100);
    const { data: earlier, error: earlierError } = await supabaseAdmin
      .from('payment_refunds')
      .select('amount, status')
      .eq('payment_transaction_id', transactionId);
    if (earlierError || !earlier) throw new Error('Unable to check earlier refunds');
    const refundablePaise = Math.round(Number(transaction.amount) * 100)
      - earlier.filter((refund) => refund.status !== 'failed').reduce((sum, refund) => sum + Math.round(Number(refund.amount) * 100), 0);
    if (amountPaise > refundablePaise) {
      throw new Error(`Only ₹${(Math.max(0, refundablePaise) / 100).toFixed(2)} of this payment can still be refunded`);
    }

    // Create refund on Razorpay
    const refundData = {
      amount: amountPaise,
      speed: 'normal',
      notes: {
        reason: reason,
        notes: notes?.slice(0, 250), // Razorpay allows 256 characters
        processed_by: user.id
      },
    };

    const razorpayResponse = await fetch(
      `https://api.razorpay.com/v1/payments/${transaction.razorpay_payment_id}/refund`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': razorpayAuthorization(),
          ...(requestId ? { 'X-Refund-Idempotency': requestId } : {}),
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

    // Records the refund and lowers the paid amount together. The webhook does the same, so whichever is first wins.
    const { data: recorded, error: dbError } = await supabaseAdmin.rpc('record_online_refund', {
      p_refund_id: refund.id,
      p_payment_id: transaction.razorpay_payment_id,
      p_amount_paise: refund.amount,
      p_status: refund.status,
      p_reason: reason ?? null,
      p_notes: notes ?? null,
      p_processed_by: user.id,
    });

    if (dbError || !['recorded', 'already'].includes(recorded?.outcome)) {
      console.error('Refund was made but not recorded:', refund.id, dbError ?? recorded);
      throw new Error(`Razorpay accepted refund ${refund.id}, but the fee balance was not updated. Do not refund again; check the refund in Razorpay`);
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
      ? `Validation error: ${error.issues.map(e => e.message).join(', ')}`
      : error instanceof Error ? error.message : 'Unknown error';
    
    return new Response(
      JSON.stringify({ error: errorMessage }),
      {
        status: error instanceof Error && error.message.includes('Unauthorized') ? 403 : 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
};

if (import.meta.main) serve(handler);
