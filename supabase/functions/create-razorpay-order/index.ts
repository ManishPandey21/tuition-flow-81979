import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "npm:zod@4.6.6";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const createOrderSchema = z.object({
  studentId: z.string().uuid(),
  studentFeeId: z.string().uuid(),
  email: z.string().email().max(255),
  contact: z.string().regex(/^\+?[1-9]\d{9,14}$/)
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

    // Check authentication
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) throw new Error('Unauthorized: You must be logged in');
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);
    if (authError || !user) {
      throw new Error('Unauthorized: You must be logged in');
    }

    // Parse and validate input
    const rawBody = await req.json();
    const validatedData = createOrderSchema.parse(rawBody);
    const { studentId, studentFeeId, email, contact } = validatedData;

    // The caller must be the student, one of the student's linked parents, or an administrator.
    const { data: student, error: studentError } = await supabaseClient
      .from('students')
      .select('user_id')
      .eq('id', studentId)
      .single();

    if (studentError || !student) {
      throw new Error('Student not found');
    }

    if (student.user_id !== user.id) {
      const [{ data: isAdmin }, { data: isParent }] = await Promise.all([
        supabaseClient.rpc('has_role', { _user_id: user.id, _role: 'admin' }),
        supabaseClient.rpc('parent_has_access_to_student', { _user_id: user.id, _student_id: studentId }),
      ]);
      if (isAdmin !== true && isParent !== true) {
        console.error('Unauthorized payment attempt:', { userId: user.id, studentId });
        throw new Error('Unauthorized: You can only pay fees for your own account or your children');
      }
    }

    // Derive pricing from the student's saved charge, never from the request.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data: fee, error: feeError } = await admin
      .from('student_fees')
      .select('id, student_id, final_amount')
      .eq('id', studentFeeId)
      .eq('student_id', studentId)
      .maybeSingle();
    if (feeError || !fee) throw new Error('Selected fee does not belong to this student');
    const { data: payments, error: paymentsError } = await admin
      .from('fee_payments')
      .select('amount')
      .eq('student_fee_id', fee.id);
    if (paymentsError || !payments) throw new Error('Unable to calculate unpaid balance');
    const toPaise = (value: unknown) => {
      const amount = Number(value);
      const paise = Math.round(amount * 100);
      if (!Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(paise)) {
        throw new Error('Invalid saved fee amount');
      }
      return paise;
    };
    const amountPaise = toPaise(fee.final_amount) - payments.reduce((sum, payment) => sum + toPaise(payment.amount), 0);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 1000000000) {
      throw new Error('Fee is already settled or has an invalid unpaid balance');
    }
    const amount = amountPaise / 100;

    // Create Razorpay order
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');

    const orderData = {
      amount: amountPaise,
      currency: 'INR',
      receipt: `receipt_${Date.now()}`,
      notes: {
        student_id: studentId,
        student_fee_id: studentFeeId,
      },
    };

    const authHeader = `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`;
    
    const razorpayResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader,
      },
      body: JSON.stringify(orderData),
    });

    if (!razorpayResponse.ok) {
      const error = await razorpayResponse.text();
      console.error('Razorpay API error:', error);
      throw new Error(`Razorpay API error: ${error}`);
    }

    const order = await razorpayResponse.json();
    if (order.amount !== amountPaise || order.currency !== 'INR' || typeof order.id !== 'string') {
      throw new Error('Payment provider returned an unexpected order');
    }
    console.log('Razorpay order created:', order.id, 'by user:', user.id);

    // Create payment transaction record
    const { data: transaction, error: dbError } = await admin
      .from('payment_transactions')
      .insert({
        student_id: studentId,
        student_fee_id: studentFeeId,
        razorpay_order_id: order.id,
        amount: amount,
        currency: 'INR',
        status: 'pending',
        email: email,
        contact: contact,
      })
      .select()
      .single();

    if (dbError) {
      console.error('Database error:', dbError);
      throw new Error(`Database error: ${dbError.message}`);
    }

    return new Response(
      JSON.stringify({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        transactionId: transaction.id,
        // Public half of the key pair: checkout needs it, and it must match the key that made the order.
        keyId: razorpayKeyId,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in create-razorpay-order:', error);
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
