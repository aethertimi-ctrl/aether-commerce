// Supabase Edge Function: paystack-webhook
// Verifies x-paystack-signature (HMAC-SHA512), enforces test/live domain isolation,
// updates the order FIRST (checking all DB errors so Paystack retries on transient failure),
// and records the event as processed ONLY after the order update succeeds.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacSha512Hex(secret: string, rawBody: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!paystackSecret || !supabaseUrl || !serviceRoleKey) {
      return new Response('Webhook server not configured', { status: 500 });
    }

    const isLiveKey = paystackSecret.startsWith('sk_live_');
    const isTestKey = paystackSecret.startsWith('sk_test_');
    if (!isLiveKey && !isTestKey) {
      return new Response('Invalid secret key prefix', { status: 500 });
    }
    const activeEnv = isLiveKey ? 'live' : 'test';

    const rawBody = await req.text();
    const signature = req.headers.get('x-paystack-signature') || '';
    const expectedSig = await computeHmacSha512Hex(paystackSecret, rawBody);

    if (!signature || !timingSafeEqual(signature.toLowerCase(), expectedSig.toLowerCase())) {
      return new Response('Invalid signature', { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const eventType: string = payload.event || '';
    const data = payload.data || {};
    const reference: string = data.reference || '';
    const txId: string = data.id ? String(data.id) : 'none';
    const eventDomain: string = String(data.domain || '').toLowerCase();

    if (!reference) {
      return new Response(JSON.stringify({ received: true, ignored: 'no reference' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const eventKey = `${eventType}:${reference}:${txId}`;

    // 1. Check if this exact event was already successfully processed
    const { data: existingEvent, error: checkErr } = await supabase
      .from('paystack_webhook_events')
      .select('event_key')
      .eq('event_key', eventKey)
      .maybeSingle();

    if (checkErr) {
      return new Response(JSON.stringify({ error: `Event check failed: ${checkErr.message}` }), { status: 500 });
    }
    if (existingEvent) {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 2. Fetch matching order including environment (return 500 on DB error so Paystack retries)
    const { data: order, error: orderErr } = await supabase
      .from('orders')
      .select('reference, environment, amount_kobo, payment_status')
      .eq('reference', reference)
      .maybeSingle();

    if (orderErr) {
      return new Response(JSON.stringify({ error: `Order lookup failed: ${orderErr.message}` }), { status: 500 });
    }
    if (!order) {
      return new Response(JSON.stringify({ received: true, ignored: 'unknown order' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 3. Enforce strict test/live environment isolation between webhook payload, order, and active server key
    const orderEnv = String(order.environment || 'test').toLowerCase();
    if (orderEnv !== activeEnv || (eventDomain && eventDomain !== orderEnv)) {
      return new Response(
        JSON.stringify({ received: true, ignored: 'environment_mismatch', order_env: orderEnv, event_domain: eventDomain }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 4. Apply authoritative status update FIRST and check for errors
    const now = new Date().toISOString();
    let nextStatus: 'paid' | 'failed' | 'abandoned' | null = null;

    if (eventType === 'charge.success') {
      const currencyOk = (data.currency || '').toUpperCase() === 'NGN';
      const amountOk = Number(data.amount) >= Number(order.amount_kobo);
      const domainOk = eventDomain === orderEnv;
      nextStatus = currencyOk && amountOk && domainOk ? 'paid' : 'failed';
    } else if (eventType === 'charge.failed') {
      nextStatus = 'failed';
    } else if (eventType === 'charge.abandoned') {
      nextStatus = 'abandoned';
    }

    if (nextStatus && order.payment_status !== 'paid') {
      const { error: updateErr } = await supabase
        .from('orders')
        .update({
          payment_status: nextStatus,
          paystack_status: data.status || nextStatus,
          paystack_transaction_id: txId !== 'none' ? txId : null,
          paystack_channel: data.channel || null,
          paid_at: nextStatus === 'paid' ? (data.paid_at || now) : null,
          verified_at: now,
          updated_at: now
        })
        .eq('reference', reference)
        .neq('payment_status', 'paid');

      if (updateErr) {
        return new Response(JSON.stringify({ error: `Order update failed: ${updateErr.message}` }), { status: 500 });
      }
    }

    // 5. Mark event processed ONLY AFTER order update succeeded
    const { error: recordErr } = await supabase.from('paystack_webhook_events').insert({
      event_key: eventKey,
      event_type: eventType,
      reference,
      payload
    });

    if (recordErr && recordErr.code !== '23505') {
      return new Response(JSON.stringify({ error: `Could not record webhook event: ${recordErr.message}` }), { status: 500 });
    }

    return new Response(JSON.stringify({ received: true, reference, status: nextStatus || order.payment_status }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Webhook processing failed' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
