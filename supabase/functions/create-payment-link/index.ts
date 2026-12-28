import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "npm:zod@4.6.6";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const createLinkSchema = z.object({
  studentId: z.string().uuid(),
  studentFeeId: z.string().uuid(),
  description: z.string().max(500).nullish(),
  expiresAt: z.string().datetime({ offset: true }).nullish()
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

    // Parse and validate input
    const rawBody = await req.json();
    const validatedData = createLinkSchema.parse(rawBody);
    const { studentId, studentFeeId, description, expiresAt } = validatedData;


    // Razorpay refuses links that expire in under 15 minutes; the extra minute covers the time the request takes.
    if (expiresAt && new Date(expiresAt).getTime() < Date.now() + 16 * 60 * 1000) {
      throw new Error('The link must stay open for at least 15 minutes');
    }

    // Verify admin access
    const { data: isAdmin } = await supabaseClient.rpc('has_role', {
      _user_id: user.id,
      _role: 'admin'
    });

    if (!isAdmin) {
      throw new Error('Unauthorized: Admin access required');
    }

    const { data: fee, error: feeError } = await supabaseClient.from('student_fees')
      .select('final_amount').eq('id', studentFeeId).eq('student_id', studentId).single();
    const { data: payments, error: paymentsError } = await supabaseClient.from('fee_payments')
      .select('amount').eq('student_fee_id', studentFeeId);
    if (feeError || paymentsError || !fee || !payments) throw new Error('Unable to verify fee balance');
    const amountPaise = Math.round(Number(fee.final_amount) * 100) - payments.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw new Error('Fee is already settled or invalid');
    const amount = amountPaise / 100;

    // Create Razorpay payment link
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');

    const linkData = {
      amount: amountPaise,
      currency: 'INR',
      description: description || 'Fee Payment',
      accept_partial: false,
      expire_by: expiresAt ? Math.floor(new Date(expiresAt).getTime() / 1000) : undefined,
      // Razorpay allows 40 characters; the notes carry the student and fee.
      reference_id: crypto.randomUUID(),
      notes: {
        student_id: studentId,
        student_fee_id: studentFeeId,
      },
    };

    const authHeader = `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`;
    
    const razorpayResponse = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader,
      },
      body: JSON.stringify(linkData),
    });

    if (!razorpayResponse.ok) {
      const error = await razorpayResponse.text();
      console.error('Razorpay API error:', error);
      throw new Error(`Razorpay API error: ${error}`);
    }

    const link = await razorpayResponse.json();
    if (link.amount !== amountPaise || link.currency !== "INR") throw new Error("Unexpected provider amount");
    console.log('Payment link created:', link.id, 'by admin:', user.id);

    // Save payment link to database
    const { data: savedLink, error: dbError } = await supabaseClient
      .from('payment_links')
      .insert({
        student_id: studentId,
        student_fee_id: studentFeeId,
        link_id: link.id,
        short_url: link.short_url,
        amount: amount,
        currency: 'INR',
        description: description,
        status: 'active',
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select()
      .single();

    if (dbError) {
      console.error('Database error:', dbError);
      throw new Error(`Database error: ${dbError.message}`);
    }

    return new Response(
      JSON.stringify({
        linkId: link.id,
        shortUrl: link.short_url,
        amount: link.amount,
        expiresAt: link.expire_by,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in create-payment-link:', error);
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
