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

    const { studentId, studentFeeId, amount, description, expiresAt } = await req.json();

    console.log('Creating payment link:', { studentId, studentFeeId, amount });

    // Create Razorpay payment link
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');

    const linkData = {
      amount: Math.round(amount * 100), // Convert to paise
      currency: 'INR',
      description: description || 'Fee Payment',
      accept_partial: false,
      expire_by: expiresAt ? Math.floor(new Date(expiresAt).getTime() / 1000) : undefined,
      reference_id: `${studentId}_${studentFeeId}_${Date.now()}`,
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
    console.log('Payment link created:', link.id);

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
