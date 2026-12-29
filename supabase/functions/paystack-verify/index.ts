// Supabase Edge Function: paystack-verify
// Verifies a Paystack transaction strictly server-side, enforces test/live domain isolation,
// requires a signed verify_token before marking client_abandoned, and checks all DB errors.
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

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeAbandonToken(secret: string, reference: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`aether-abandon:${reference}`));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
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

    const isLiveKey = paystackSecret.startsWith('sk_live_');
    const isTestKey = paystackSecret.startsWith('sk_test_');
    if (!isLiveKey && !isTestKey) {
      return jsonResponse({ error: 'Invalid Paystack secret key prefix configured on server.' }, 500);
    }
    const activeEnv = isLiveKey ? 'live' : 'test';

    const { reference, client_abandoned, verify_token } = await req.json();
    if (!reference || typeof reference !== 'string' || !REF_PATTERN.test(reference)) {
      return jsonResponse({ error: 'Invalid transaction reference format.' }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Fetch existing order
    const { data: order, error: fetchErr } = await supabase
      .from('orders')
      .select('reference, environment, amount_kobo, total_ngn, payment_status, paystack_transaction_id, paystack_channel, paid_at')
      .eq('reference', reference)
      .maybeSingle();

    if (fetchErr) {
      return jsonResponse({ error: `Database error fetching order: ${fetchErr.message}` }, 500);
    }
    if (!order) {
      return jsonResponse({ error: 'Order reference not found.' }, 404);
    }

    const orderEnv = String(order.environment || 'test').toLowerCase();
    if (orderEnv !== activeEnv) {
      return jsonResponse({ error: 'Order environment does not match active server payment mode.' }, 400);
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
      // Only allow client_abandoned mutation if caller presents the valid HMAC verify_token
      if (client_abandoned === true && order.payment_status === 'pending' && typeof verify_token === 'string') {
        const expectedToken = await computeAbandonToken(paystackSecret, reference);
        if (timingSafeEqual(verify_token.toLowerCase(), expectedToken.toLowerCase())) {
          const { error: abandErr } = await supabase
            .from('orders')
            .update({
              payment_status: 'abandoned',
              paystack_status: 'abandoned',
              updated_at: new Date().toISOString()
            })
            .eq('reference', reference)
            .eq('payment_status', 'pending');

          if (abandErr) {
            return jsonResponse({ error: `Could not update abandoned order: ${abandErr.message}` }, 500);
          }

          return jsonResponse({
            reference,
            payment_status: 'abandoned',
            environment: orderEnv,
            message: 'Payment was closed before completion.'
          }, 200);
        }
      }

      return jsonResponse({
        reference,
        payment_status: order.payment_status,
        environment: orderEnv,
        message: 'Could not verify transaction yet.'
      }, 200);
    }

    const tx = psData.data;
    let mappedStatus = mapPaystackStatus(tx.status);

    // 3. Strict server-side integrity checks: currency (NGN), amount (kobo), AND environment domain (test vs live)
    const txDomain = String(tx.domain || '').toLowerCase();
    const domainOk = txDomain === orderEnv && txDomain === activeEnv;
    if (!domainOk) {
      return jsonResponse({ error: 'Transaction domain mismatch between Paystack and order environment.' }, 400);
    }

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
      total_ngn: finalStatus === 'paid' ? order.total_ngn : undefined,
      channel: finalStatus === 'paid' ? (tx.channel || null) : null,
      environment: orderEnv
    }, 200);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Verification error.' }, 500);
  }
});
