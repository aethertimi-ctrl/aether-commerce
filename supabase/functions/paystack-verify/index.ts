// Supabase Edge Function: paystack-verify
// Verifies a Paystack transaction strictly server-side and checks all DB errors.
// Required Secrets: PAYSTACK_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const REF_PATTERN = /^AWT-(TEST|LIVE)-\d{10,16}-[A-F0-9]{12}$/;

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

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
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!paystackSecret || !supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Server verification credentials are not configured.' }, 500);
    }

    const { reference, client_abandoned } = await req.json();
    if (!reference || typeof reference !== 'string' || !REF_PATTERN.test(reference)) {
      return jsonResponse({ error: 'Invalid transaction reference format.' }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Fetch existing order
    const { data: order, error: fetchErr } = await supabase
      .from('orders')
      .select('*')
      .eq('reference', reference)
      .maybeSingle();

    if (fetchErr) {
      return jsonResponse({ error: `Database error fetching order: ${fetchErr.message}` }, 500);
    }
    if (!order) {
      return jsonResponse({ error: 'Order reference not found.' }, 404);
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
        const { error: abandErr } = await supabase
          .from('orders')
          .update({
            payment_status: 'abandoned',
            paystack_status: 'abandoned',
            updated_at: new Date().toISOString()
          })
          .eq('reference', reference);

        if (abandErr) {
          return jsonResponse({ error: `Could not update abandoned order: ${abandErr.message}` }, 500);
        }

        return jsonResponse({
          reference,
          payment_status: 'abandoned',
          message: 'Payment was closed before completion.'
        }, 200);
      }

      return jsonResponse({
        reference,
        payment_status: order.payment_status,
        message: psData.message || 'Could not verify transaction yet.'
      }, 200);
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
    const { error: updateErr } = await supabase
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

    if (updateErr) {
      return jsonResponse({ error: `Database error updating order: ${updateErr.message}` }, 500);
    }

    return jsonResponse({
      reference,
      payment_status: finalStatus,
      paystack_status: tx.status,
      currency: 'NGN',
      total_ngn: order.total_ngn,
      channel: tx.channel || null,
      gateway_response: tx.gateway_response || null,
      environment: order.environment
    }, 200);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Verification error.' }, 500);
  }
});
