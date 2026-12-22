// Supabase Edge Function: paystack-initialize
// Creates a pending NGN order in Supabase and initializes a Paystack transaction server-side.
// Required Supabase Secrets: PAYSTACK_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function generateReference(isTest: boolean): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const envPrefix = isTest ? 'TEST' : 'LIVE';
  return `AWT-${envPrefix}-${Date.now()}-${hex}`;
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
        JSON.stringify({ error: 'Server payment credentials are not configured.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const {
      customer_name,
      customer_email,
      customer_phone,
      delivery_zone,
      country,
      city,
      address,
      items,
      promo_code,
      subtotal_ngn,
      discount_ngn,
      delivery_ngn,
      total_ngn,
      callback_url
    } = body;

    if (delivery_zone === 'international') {
      return new Response(
        JSON.stringify({
          error: 'International orders are currently processed via WhatsApp Concierge (08139342375) only.'
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (
      !customer_name ||
      !customer_email ||
      !customer_phone ||
      !country ||
      !city ||
      !address ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return new Response(JSON.stringify({ error: 'Missing required customer or cart details.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const totalNgnInt = Math.round(Number(total_ngn));
    if (!Number.isFinite(totalNgnInt) || totalNgnInt <= 0) {
      return new Response(JSON.stringify({ error: 'Invalid NGN order total.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const isTestMode = paystackSecret.startsWith('sk_test_');
    const reference = generateReference(isTestMode);
    const amountKobo = totalNgnInt * 100;

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 1. Persist pending order BEFORE initializing Paystack
    const { error: insertError } = await supabase.from('orders').insert({
      reference,
      environment: isTestMode ? 'test' : 'live',
      currency: 'NGN',
      customer_name: String(customer_name).trim(),
      customer_email: String(customer_email).trim().toLowerCase(),
      customer_phone: String(customer_phone).trim(),
      delivery_zone,
      country: String(country).trim(),
      city: String(city).trim(),
      address: String(address).trim(),
      items,
      promo_code: promo_code || null,
      subtotal_ngn: Math.round(Number(subtotal_ngn) || totalNgnInt),
      discount_ngn: Math.round(Number(discount_ngn) || 0),
      delivery_ngn: Math.round(Number(delivery_ngn) || 0),
      total_ngn: totalNgnInt,
      amount_kobo: amountKobo,
      payment_status: 'pending'
    });

    if (insertError) {
      return new Response(JSON.stringify({ error: `Could not create pending order: ${insertError.message}` }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    // 2. Initialize Paystack transaction (NGN only)
    const paystackPayload: Record<string, unknown> = {
      email: String(customer_email).trim().toLowerCase(),
      amount: amountKobo,
      currency: 'NGN',
      reference,
      metadata: {
        merchant: 'Aether Timi / AETHER WEARS',
        customer_name: String(customer_name).trim(),
        customer_phone: String(customer_phone).trim(),
        delivery_zone,
        item_count: items.length
      }
    };

    if (callback_url) {
      paystackPayload.callback_url = callback_url;
    }

    const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(paystackPayload)
    });

    const psData = await psRes.json();

    if (!psRes.ok || !psData.status || !psData.data?.access_code) {
      await supabase
        .from('orders')
        .update({ payment_status: 'failed', paystack_status: 'init_failed', updated_at: new Date().toISOString() })
        .eq('reference', reference);

      return new Response(
        JSON.stringify({ error: psData.message || 'Paystack initialization failed.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        reference,
        access_code: psData.data.access_code,
        authorization_url: psData.data.authorization_url,
        mode: isTestMode ? 'test' : 'live',
        currency: 'NGN',
        amount_ngn: totalNgnInt
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
