import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { isPrivilegedCaller } from "../_shared/privilegedCaller.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";



export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (!(await isPrivilegedCaller(req))) return new Response(JSON.stringify({ error: "Administrator access required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    console.log('Processing recurring payments...');

    // Get all active recurring payments that are due today or overdue
    const today = new Date().toISOString().split('T')[0];
    const { data: duePayments, error: fetchError } = await supabaseClient
      .from('recurring_payments')
      .select(`
        *,
        students!inner(id, user_id, email, phone),
        student_fees!inner(id, total_amount, final_amount)
      `)
      .eq('is_active', true)
      .lte('next_payment_date', today);

    if (fetchError) {
      console.error('Error fetching due payments:', fetchError);
      throw fetchError;
    }

    console.log(`Found ${duePayments?.length || 0} payments due for processing`);

    const results = [];

    for (const payment of duePayments || []) {
      try {
        console.log(`Processing payment for student ${payment.student_id}`);
        const { data: balance, error: balanceError } = await supabaseClient.rpc('recurring_fee_balance', { p_fee_id: payment.student_fee_id, p_student_id: payment.student_id });
        const amountPaise = Math.round(Number(balance) * 100);
        if (balanceError || balance === null || !Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 1000000000) throw new Error('No valid unpaid balance for this student fee');
        const amount = amountPaise / 100;

        // Create Razorpay order
        const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
        const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');

        const orderData = {
          amount: amountPaise,
          currency: 'INR',
          receipt: `recurring_${payment.id}_${Date.now()}`,
          notes: {
            student_id: payment.student_id,
            student_fee_id: payment.student_fee_id,
            recurring_payment_id: payment.id,
            type: 'recurring',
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
          throw new Error(`Razorpay API error: ${await razorpayResponse.text()}`);
        }

        const order = await razorpayResponse.json();
        if (typeof order.id !== 'string' || order.amount !== amountPaise || order.currency !== 'INR') throw new Error('Payment provider returned a mismatched order');

        // Create payment transaction record
        const { error: transactionError } = await supabaseClient
          .from('payment_transactions')
          .insert({
            student_id: payment.student_id,
            student_fee_id: payment.student_fee_id,
            razorpay_order_id: order.id,
            amount,
            currency: 'INR',
            status: 'pending',
            email: payment.students.email,
            contact: payment.students.phone,
            notes: { recurring_payment_id: payment.id, type: 'recurring' },
          });

        if (transactionError) {
          console.error('Transaction creation error:', transactionError);
          throw transactionError;
        }

        // Calculate next payment date based on frequency
        const nextDate = new Date(payment.next_payment_date);
        switch (payment.frequency) {
          case 'monthly':
            nextDate.setMonth(nextDate.getMonth() + 1);
            break;
          case 'quarterly':
            nextDate.setMonth(nextDate.getMonth() + 3);
            break;
          case 'yearly':
            nextDate.setFullYear(nextDate.getFullYear() + 1);
            break;
        }

        // Update next payment date
        const { error: updateError } = await supabaseClient
          .from('recurring_payments')
          .update({
            next_payment_date: nextDate.toISOString().split('T')[0],
          })
          .eq('id', payment.id);

        if (updateError) {
          console.error('Update error:', updateError);
          throw updateError;
        }

        // Send notification
        await supabaseClient
          .from('notifications')
          .insert({
            user_id: payment.students.user_id,
            type: 'payment_reminder',
            title: 'Recurring Payment Processed',
            message: `A recurring payment of ₹${amount} has been scheduled. Please complete the payment.`,
            metadata: {
              payment_id: payment.id,
              order_id: order.id,
              amount,
            },
          });

        results.push({
          success: true,
          payment_id: payment.id,
          order_id: order.id,
        });

        console.log(`Successfully processed payment ${payment.id}`);
      } catch (error) {
        console.error(`Error processing payment ${payment.id}:`, error);
        results.push({
          success: false,
          payment_id: payment.id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return new Response(
      JSON.stringify({
        processed: results.length,
        results,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in process-recurring-payments:', error);
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
};

if (import.meta.main) serve(handler);
