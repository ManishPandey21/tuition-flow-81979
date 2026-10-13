import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";
import { getEmailConfiguration } from '../_shared/messagingSettings.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Input validation schema
const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1).max(100),
  razorpayPaymentId: z.string().min(1).max(100),
  razorpaySignature: z.string().min(1).max(200),
  transactionId: z.string().uuid()
});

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
      .select('id, student_id, razorpay_order_id, amount, currency, status, razorpay_payment_id')
      .eq('id', transactionId).single();
    if (savedError || !saved || saved.razorpay_order_id !== razorpayOrderId) throw new Error('Payment does not match transaction');
    if (saved.status === 'successful') {
      if (saved.razorpay_payment_id !== razorpayPaymentId) throw new Error('Payment does not match transaction');
      return new Response(JSON.stringify({ success: true, transactionId: saved.id, paymentId: razorpayPaymentId }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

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

    // Use constant-time comparison to prevent timing attacks
    if (expectedSignature.length !== razorpaySignature.length) {
      console.error('Signature verification failed: length mismatch');
      throw new Error('Invalid signature');
    }

    let matches = true;
    for (let i = 0; i < expectedSignature.length; i++) {
      if (expectedSignature[i] !== razorpaySignature[i]) {
        matches = false;
      }
    }

    if (!matches) {
      console.error('Signature verification failed');
      throw new Error('Invalid signature');
    }

    const provider = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
      headers: { Authorization: `Basic ${btoa(`${Deno.env.get('RAZORPAY_KEY_ID')}:${razorpayKeySecret}`)}` },
    });
    if (!provider.ok) { await provider.text(); throw new Error('Unable to verify payment with provider'); }
    const payment = await provider.json();
    if (payment.order_id !== saved.razorpay_order_id || payment.status !== 'captured' || payment.currency !== saved.currency || payment.amount !== Math.round(Number(saved.amount) * 100)) throw new Error('Payment is not captured or does not match the saved charge');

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
      .eq('razorpay_order_id', razorpayOrderId)
      .eq('status', 'pending')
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

    try {
      const { error: notificationError } = await supabaseClient.functions.invoke('send-fee-notifications', {
        body: {
          eventType: 'paid',
          studentId: transaction.student_id,
          payment: {
            amount: Number(transaction.amount ?? 0),
            method: 'Razorpay',
            reference: razorpayPaymentId,
            paidAt: new Date().toISOString(),
          },
        },
        headers: {
          'X-Service-Role': 'true',
        },
      });

      if (notificationError) {
        console.error('Failed to queue payment confirmation email', notificationError);
      }
      
      const { apiKey: mailerooApiKey, senderEmail, senderName } = await getEmailConfiguration();
      const mailerooFrom = `${senderName} <${senderEmail}>`;

      if (!mailerooApiKey) {
        console.warn('MAILEROO_API_KEY not configured; skipping payment confirmation email');
      } else {
        const { data: parentProfile, error: parentError } = await supabaseClient
          .from('parents')
          .select('email, full_name, students:students!parents_student_id_fkey(full_name)')
          .eq('student_id', transaction.student_id)
          .limit(1)
          .maybeSingle();

        if (parentError) {
          console.error('Failed to load parent profile for receipt email:', parentError);
        } else if (parentProfile?.email) {
          const parentName = parentProfile.full_name ?? 'Parent';
          const studentName = (parentProfile.students as any)?.full_name ?? 'your child';
          const paymentDate = new Date().toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          });

          const amount = new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
          }).format(transaction.amount ?? 0);

          const html = `
            <p>Hi ${parentName},</p>
            <p>We successfully received ${amount} for ${studentName} on ${paymentDate}.</p>
            <p><strong>Transaction ID:</strong> ${razorpayPaymentId}</p>
            <p>You can download a detailed receipt anytime from the Locus Learning Centre parent portal.</p>
            <p>Thank you,<br/>The Locus Learning Centre Team</p>
          `;

          const text = `Hi ${parentName},\n\nWe successfully received ${amount} for ${studentName} on ${paymentDate}.\nTransaction ID: ${razorpayPaymentId}.\nYou can download a detailed receipt anytime from the Locus Learning Centre parent portal.\n\nThank you,\nThe Locus Learning Centre Team`;

          const formData = new FormData();
          formData.append('from', mailerooFrom);
          formData.append('to', parentProfile.email);
          formData.append('subject', `Payment received for ${studentName}`);
          formData.append('html', html);
          formData.append('text', text);

          const emailResponse = await fetch('https://smtp.maileroo.com/send', {
            method: 'POST',
            headers: {
              'X-API-Key': mailerooApiKey,
            },
            body: formData,
          });

          if (!emailResponse.ok) {
            console.error('Email provider rejected payment confirmation delivery');
          }
        } else {
          console.warn('No parent email found for payment receipt notification');
        }
      }
    } catch (emailError) {
      console.error('Unexpected error sending payment confirmation email', emailError);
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
    const errorMessage = error instanceof z.ZodError 
      ? `Validation error: ${error.errors.map(e => e.message).join(', ')}`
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
