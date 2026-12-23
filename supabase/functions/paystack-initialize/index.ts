// Supabase Edge Function: paystack-initialize
// Authoritative server-side pricing, inventory validation, country/zone validation,
// and Paystack NGN initialization. Never trusts browser-supplied prices or totals.
// Required Secrets: PAYSTACK_SECRET_KEY (sk_test_...), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const AFRICAN_COUNTRIES_EXCL_NIGERIA = new Set([
  'algeria', 'angola', 'benin', 'botswana', 'burkina faso', 'burundi',
  'cabo verde', 'cape verde', 'cameroon', 'central african republic', 'chad',
  'comoros', 'congo', 'democratic republic of the congo', 'cote d\'ivoire',
  'ivory coast', 'djibouti', 'egypt', 'equatorial guinea', 'eritrea',
  'eswatini', 'ethiopia', 'gabon', 'gambia', 'ghana', 'guinea',
  'guinea-bissau', 'kenya', 'lesotho', 'liberia', 'libya', 'madagascar',
  'malawi', 'mali', 'mauritania', 'mauritius', 'morocco', 'mozambique',
  'namibia', 'niger', 'rwanda', 'sao tome and principe', 'senegal',
  'seychelles', 'sierra leone', 'somalia', 'south africa', 'south sudan',
  'sudan', 'tanzania', 'togo', 'tunisia', 'uganda', 'zambia', 'zimbabwe'
]);

const PROMO_CODES: Record<string, number> = {
  AETHER10: 0.1
};

const RATE_LIMIT_MAX_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_SECONDS = 600; // 10 minutes

function jsonResponse(payload: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders }
  });
}

function getClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const xff = req.headers.get('x-forwarded-for');
  if (xff && xff.trim()) return xff.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp && realIp.trim()) return realIp.trim();
  return 'unknown';
}

function generateReference(isTest: boolean): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const envPrefix = isTest ? 'TEST' : 'LIVE';
  return `AWT-${envPrefix}-${Date.now()}-${hex}`;
}

function expectedZoneForCountry(countryRaw: string): 'local' | 'africa' | 'international' {
  const norm = countryRaw.trim().toLowerCase();
  if (norm === 'nigeria') return 'local';
  if (AFRICAN_COUNTRIES_EXCL_NIGERIA.has(norm)) return 'africa';
  return 'international';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

  try {
    const paystackSecret = Deno.env.get('PAYSTACK_SECRET_KEY');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!paystackSecret || !supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Server payment credentials are not configured.' }, 500);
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
      callback_url
    } = body;

    // 1. Validate required customer fields
    const cleanName = String(customer_name || '').trim();
    const cleanEmail = String(customer_email || '').trim().toLowerCase();
    const cleanPhone = String(customer_phone || '').trim();
    const cleanCountry = String(country || '').trim();
    const cleanCity = String(city || '').trim();
    const cleanAddress = String(address || '').trim();

    if (!cleanName || !cleanPhone || !cleanCountry || !cleanCity || !cleanAddress) {
      return jsonResponse({ error: 'Missing required customer or delivery details.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return jsonResponse({ error: 'A valid email address is required.' }, 400);
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return jsonResponse({ error: 'Cart must contain between 1 and 50 line items.' }, 400);
    }

    // 2. Validate country matches delivery zone & enforce International = WhatsApp only
    const expectedZone = expectedZoneForCountry(cleanCountry);
    if (expectedZone === 'international' || delivery_zone === 'international') {
      return jsonResponse({
        error: 'International orders are currently valid only via WhatsApp Concierge (08139342375).'
      }, 400);
    }
    if (delivery_zone !== expectedZone) {
      return jsonResponse({
        error: `Delivery zone "${delivery_zone}" does not match country "${cleanCountry}". Expected "${expectedZone}".`
      }, 400);
    }

    // 3. Validate each line item shape & positive integer quantity
    const requestedItems: Array<{ id: string; size: string; color: string; qty: number }> = [];
    for (const raw of items) {
      const id = String(raw?.id || '').trim();
      const size = String(raw?.size || '').trim();
      const color = String(raw?.color || '').trim();
      const qty = Number(raw?.qty);
      if (!id || !size || !color) {
        return jsonResponse({ error: 'Each item must include id, size, and color.' }, 400);
      }
      if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
        return jsonResponse({ error: `Invalid quantity for product "${id}". Must be a positive whole number.` }, 400);
      }
      requestedItems.push({ id, size, color, qty });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 3b. Cross-instance rate limit (per IP and per email: 5 attempts / 10 minutes)
    const clientIp = getClientIp(req);
    const { data: rlData, error: rlErr } = await supabase.rpc('check_checkout_rate_limit', {
      p_ip: clientIp,
      p_email: cleanEmail,
      p_max_attempts: RATE_LIMIT_MAX_ATTEMPTS,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS
    });
    if (rlErr) {
      return jsonResponse({ error: `Rate limit check failed: ${rlErr.message}` }, 500);
    }
    const rlRow = Array.isArray(rlData) ? rlData[0] : rlData;
    if (rlRow && rlRow.allowed === false) {
      const retrySec = Number(rlRow.retry_after_seconds) || RATE_LIMIT_WINDOW_SECONDS;
      const waitMins = Math.max(1, Math.ceil(retrySec / 60));
      return jsonResponse(
        {
          error: `Too many checkout attempts. Please wait about ${waitMins} minute${waitMins === 1 ? '' : 's'} and try again.`,
          retry_after_seconds: retrySec
        },
        429,
        { 'Retry-After': String(retrySec) }
      );
    }

    // 4. Load live products & store_settings from Supabase
    const uniqueIds = Array.from(new Set(requestedItems.map((i) => i.id)));
    const [prodRes, settingsRes] = await Promise.all([
      supabase.from('products').select('id, sku, name, price, availability, colors, available_sizes').in('id', uniqueIds),
      supabase.from('store_settings').select('*').eq('id', 'default').maybeSingle()
    ]);

    if (prodRes.error) {
      return jsonResponse({ error: `Could not load products: ${prodRes.error.message}` }, 500);
    }
    if (settingsRes.error) {
      return jsonResponse({ error: `Could not load store settings: ${settingsRes.error.message}` }, 500);
    }

    const productMap = new Map((prodRes.data || []).map((p) => [p.id, p]));
    const s = settingsRes.data || {};
    const rateNgn = Number(s.rate_ngn ?? 1600);
    const feeLocalUsd = Number(s.delivery_local_usd ?? 6);
    const feeAfricaUsd = Number(s.delivery_africa_usd ?? 18);
    const freeThresholdUsd = Number(s.free_delivery_threshold_usd ?? 250); // 0 = disabled

    if (!Number.isFinite(rateNgn) || rateNgn <= 0) {
      return jsonResponse({ error: 'Invalid server exchange rate configuration.' }, 500);
    }

    // 5. Authoritatively validate inventory & compute NGN totals on the server
    let subtotalNgn = 0;
    const verifiedItems: Array<Record<string, unknown>> = [];

    for (const reqItem of requestedItems) {
      const dbProd = productMap.get(reqItem.id);
      if (!dbProd) {
        return jsonResponse({ error: `Unknown product ID: ${reqItem.id}` }, 400);
      }
      if (dbProd.availability === 'sold-out') {
        return jsonResponse({ error: `"${dbProd.name}" is currently sold out.` }, 400);
      }
      const availSizes: string[] = Array.isArray(dbProd.available_sizes) ? dbProd.available_sizes : [];
      if (!availSizes.includes(reqItem.size)) {
        return jsonResponse({ error: `Size "${reqItem.size}" is unavailable for "${dbProd.name}".` }, 400);
      }
      const availColors: string[] = Array.isArray(dbProd.colors) ? dbProd.colors : [];
      if (availColors.length > 0 && !availColors.includes(reqItem.color)) {
        return jsonResponse({ error: `Colour "${reqItem.color}" is unavailable for "${dbProd.name}".` }, 400);
      }

      const unitPriceUsd = Number(dbProd.price);
      if (!Number.isFinite(unitPriceUsd) || unitPriceUsd <= 0) {
        return jsonResponse({ error: `Invalid server price for "${dbProd.name}".` }, 500);
      }

      const unitPriceNgn = Math.round(unitPriceUsd * rateNgn);
      const lineTotalNgn = unitPriceNgn * reqItem.qty;
      subtotalNgn += lineTotalNgn;

      verifiedItems.push({
        id: dbProd.id,
        sku: dbProd.sku,
        name: dbProd.name,
        size: reqItem.size,
        color: reqItem.color,
        qty: reqItem.qty,
        unit_price_ngn: unitPriceNgn,
        line_total_ngn: lineTotalNgn
      });
    }

    const isTestMode = paystackSecret.startsWith('sk_test_');
    const currentEnv = isTestMode ? 'test' : 'live';

    const cleanPromo = promo_code ? String(promo_code).trim().toUpperCase() : null;
    if (cleanPromo && !(cleanPromo in PROMO_CODES)) {
      return jsonResponse({ error: `Invalid promo code: ${cleanPromo}` }, 400);
    }

    // Enforce first-order-only rule for AETHER10 (case-insensitive email, same env, paid orders only)
    if (cleanPromo === 'AETHER10') {
      const { data: alreadyOrdered, error: promoErr } = await supabase.rpc('has_paid_order', {
        p_email: cleanEmail,
        p_env: currentEnv
      });
      if (promoErr) {
        return jsonResponse({ error: `Could not verify promo eligibility: ${promoErr.message}` }, 500);
      }
      if (alreadyOrdered === true) {
        return jsonResponse(
          { error: 'AETHER10 is valid for your first order only. This email already has a completed order.' },
          400
        );
      }
    }

    const discountRate = cleanPromo ? PROMO_CODES[cleanPromo] : 0;
    const discountNgn = Math.round(subtotalNgn * discountRate);
    const discountedSubtotalNgn = Math.max(0, subtotalNgn - discountNgn);

    const freeThresholdNgn = freeThresholdUsd > 0 ? Math.round(freeThresholdUsd * rateNgn) : 0;
    const isFreeDelivery = freeThresholdNgn > 0 && discountedSubtotalNgn >= freeThresholdNgn;
    const zoneFeeUsd = expectedZone === 'local' ? feeLocalUsd : feeAfricaUsd;
    const deliveryNgn = isFreeDelivery ? 0 : Math.round(zoneFeeUsd * rateNgn);

    const totalNgn = discountedSubtotalNgn + deliveryNgn;
    if (totalNgn <= 0) {
      return jsonResponse({ error: 'Calculated order total must be greater than zero.' }, 400);
    }

    const reference = generateReference(isTestMode);
    const amountKobo = totalNgn * 100;

    // 6. Store pending order with strictly server-calculated values
    const { error: insertError } = await supabase.from('orders').insert({
      reference,
      environment: currentEnv,
      currency: 'NGN',
      customer_name: cleanName,
      customer_email: cleanEmail,
      customer_phone: cleanPhone,
      delivery_zone: expectedZone,
      country: cleanCountry,
      city: cleanCity,
      address: cleanAddress,
      items: verifiedItems,
      promo_code: cleanPromo,
      subtotal_ngn: subtotalNgn,
      discount_ngn: discountNgn,
      delivery_ngn: deliveryNgn,
      total_ngn: totalNgn,
      amount_kobo: amountKobo,
      payment_status: 'pending'
    });

    if (insertError) {
      return jsonResponse({ error: `Could not create pending order: ${insertError.message}` }, 500);
    }

    // 7. Initialize Paystack transaction (NGN only)
    const paystackPayload: Record<string, unknown> = {
      email: cleanEmail,
      amount: amountKobo,
      currency: 'NGN',
      reference,
      metadata: {
        merchant: 'Aether Timi / AETHER WEARS',
        customer_name: cleanName,
        customer_phone: cleanPhone,
        delivery_zone: expectedZone,
        country: cleanCountry,
        item_count: verifiedItems.length
      }
    };
    if (callback_url && typeof callback_url === 'string' && /^https?:\/\//i.test(callback_url)) {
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

      return jsonResponse({ error: psData.message || 'Paystack initialization failed.' }, 502);
    }

    return jsonResponse({
      reference,
      access_code: psData.data.access_code,
      authorization_url: psData.data.authorization_url,
      mode: isTestMode ? 'test' : 'live',
      currency: 'NGN',
      subtotal_ngn: subtotalNgn,
      discount_ngn: discountNgn,
      delivery_ngn: deliveryNgn,
      total_ngn: totalNgn,
      delivery_zone: expectedZone,
      items: verifiedItems
    }, 200);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected server error.' }, 500);
  }
});
