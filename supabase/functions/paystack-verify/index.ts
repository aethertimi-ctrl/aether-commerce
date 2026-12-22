// Supabase Edge Function: paystack-verify
// Verifies a Paystack transaction strictly server-side before updating order status.
// Required Supabase Secrets: PAYSTACK_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function mapPaystackStatus(psStatus: string): 'paid' | 'failed' | 'abandoned' | 'pending' {
  switch ((psStatus || '').toLowerCase()) {
    case 'success':
      return 'paid';
    case 'failed':
    case 'reversed':
      return 'failed';
    case 'abandoned':
      return 'abandoned';
    default:
      return 'pending';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!paystackSecret || !supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Server verification credentials are not configured.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { reference, client_abandoned } = await req.json();
    if (!reference || typeof reference !== 'string') {
      return new Response(JSON.stringify({ error: 'Transaction reference is required.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Fetch existing order
    const { data: order, error: fetchErr } = await supabase
      .from('orders')
      .select('*')
      .eq('reference', reference)
      .single();

    if (fetchErr || !order) {
      return new Response(JSON.stringify({ error: 'Order reference not found.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // 2. Verify transaction directly with Paystack API
    const psRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${paystackSecret}` }
      }
    );
    const psData = await psRes.json();

    if (!psRes.ok || !psData.status || !psData.data) {
      if (client_abandoned && order.payment_status === 'pending') {
        await supabase
          .from('orders')
          .update({ payment_status: 'abandoned', paystack_status: 'abandoned', updated_at: new Date().toISOString() })
          .eq('reference', reference);

        return new Response(
          JSON.stringify({
            reference,
            payment_status: 'abandoned',
            message: 'Payment was closed before completion.'
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          reference,
          payment_status: order.payment_status,
          message: psData.message || 'Could not verify transaction yet.'
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const tx = psData.data;
    let mappedStatus = mapPaystackStatus(tx.status);

    // Strict server-side integrity checks for NGN & amount
    if (mappedStatus === 'paid') {
      const currencyOk = (tx.currency || '').toUpperCase() === 'NGN';
      const amountOk = Number(tx.amount) >= Number(order.amount_kobo);
      if (!currencyOk || !amountOk) {
        mappedStatus = 'failed';
      }
    }

    // Never downgrade an already verified paid order
    const finalStatus = order.payment_status === 'paid' ? 'paid' : mappedStatus;

    const now = new Date().toISOString();
    await supabase
      .from('orders')
      .update({
        payment_status: finalStatus,
        paystack_status: tx.status || finalStatus,
        paystack_transaction_id: tx.id ? String(tx.id) : order.paystack_transaction_id,
        paystack_channel: tx.channel || order.paystack_channel,
        paid_at: finalStatus === 'paid' ? (tx.paid_at || now) : order.paid_at,
        verified_at: now,
        updated_at: now
      })
      .eq('reference', reference);

    return new Response(
      JSON.stringify({
        reference,
        payment_status: finalStatus,
        paystack_status: tx.status,
        currency: 'NGN',
        total_ngn: order.total_ngn,
        channel: tx.channel || null,
        gateway_response: tx.gateway_response || null,
        environment: order.environment
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Verification error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
