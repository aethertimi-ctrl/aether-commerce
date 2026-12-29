// Supabase Edge Function: paystack-initialize
// Authoritative server-side pricing, inventory validation, country/zone validation,
// callback_url origin allowlisting, spoof-resistant rate limiting, and Paystack NGN initialization.
// Required Secrets: PAYSTACK_SECRET_KEY (sk_test_... or sk_live_...), SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// Optional Secret: ALLOWED_STOREFRONT_ORIGINS (comma-separated origins, e.g. "https://aetherwears.com")

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const DEFAULT_STOREFRONT_URL = 'https://aethertimi-ctrl.github.io/aether-commerce/';

const AFRICAN_COUNTRIES_EXCL_NIGERIA = new Set([
  'algeria', 'angola', 'benin', 'botswana', 'burkina faso', 'burundi',
  'cabo verde', 'cape verde', 'cameroon', 'central african republic', 'chad',
  'comoros', 'congo', 'democratic republic of the congo', "cote d'ivoire",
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
const MAX_QTY_PER_LINE = 50;
const MAX_QTY_LIMITED_DROP = 5;

function jsonResponse(payload: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders }
  });
}

// Prefer Cloudflare-injected cf-connecting-ip; if falling back to x-forwarded-for,
// use the rightmost proxy-appended entry rather than client-spoofable leftmost entries.
function getClientIp(req: Request): string {
  const cfIp = req.headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const xff = req.headers.get('x-forwarded-for');
  if (xff && xff.trim()) {
    const parts = xff.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return 'unknown';
}

function generateReference(isTest: boolean): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const envPrefix = isTest ? 'TEST' : 'LIVE';
  return `AWT-${envPrefix}-${Date.now()}-${hex}`;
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

function validateCallbackUrl(rawUrl: unknown, isTestMode: boolean): { ok: true; url: string } | { ok: false; error: string } {
  if (rawUrl == null || String(rawUrl).trim() === '') {
    return { ok: true, url: DEFAULT_STOREFRONT_URL };
  }
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl).trim());
  } catch {
    return { ok: false, error: 'Invalid checkout callback URL.' };
  }

  const extraOrigins = (Deno.env.get('ALLOWED_STOREFRONT_ORIGINS') || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);

  const originLower = parsed.origin.toLowerCase();
  const isLocalDev = isTestMode && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (!isLocalDev && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Checkout callback URL must use HTTPS.' };
  }

  const isDefaultGithubPages =
    originLower === 'https://aethertimi-ctrl.github.io' &&
    (parsed.pathname === '/aether-commerce' || parsed.pathname.startsWith('/aether-commerce/'));

  const isExtraAllowed = extraOrigins.includes(originLower);

  if (!isDefaultGithubPages && !isExtraAllowed && !isLocalDev) {
    return { ok: false, error: 'Checkout callback URL origin is not allowlisted.' };
  }

  parsed.hash = '';
  return { ok: true, url: parsed.toString() };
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

    const isTestMode = paystackSecret.startsWith('sk_test_');
    const isLiveMode = paystackSecret.startsWith('sk_live_');
    if (!isTestMode && !isLiveMode) {
      return jsonResponse({ error: 'Invalid Paystack secret key prefix configured on server.' }, 500);
    }
    const currentEnv = isLiveMode ? 'live' : 'test';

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

    // 1. Validate callback_url against strict storefront origin allowlist
    const cbCheck = validateCallbackUrl(callback_url, isTestMode);
    if (!cbCheck.ok) {
      return jsonResponse({ error: cbCheck.error }, 400);
    }

    // 2. Validate required customer fields
    const cleanName = String(customer_name || '').trim().slice(0, 140);
    const cleanEmail = String(customer_email || '').trim().toLowerCase().slice(0, 200);
    const cleanPhone = String(customer_phone || '').trim().slice(0, 40);
    const cleanCountry = String(country || '').trim().slice(0, 80);
    const cleanCity = String(city || '').trim().slice(0, 100);
    const cleanAddress = String(address || '').trim().slice(0, 300);

    if (!cleanName || !cleanPhone || !cleanCountry || !cleanCity || !cleanAddress) {
      return jsonResponse({ error: 'Missing required customer or delivery details.' }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return jsonResponse({ error: 'A valid email address is required.' }, 400);
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return jsonResponse({ error: 'Cart must contain between 1 and 50 line items.' }, 400);
    }

    // 3. Validate country matches delivery zone & enforce International = WhatsApp only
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

    // 4. Validate each line item & aggregate duplicate (id, size, color) rows so qty caps cannot be bypassed
    const aggregatedMap = new Map<string, { id: string; size: string; color: string; qty: number }>();
    for (const raw of items) {
      const id = String(raw?.id || '').trim();
      const size = String(raw?.size || '').trim();
      const color = String(raw?.color || '').trim();
      const qty = Number(raw?.qty);
      if (!id || !size || !color) {
        return jsonResponse({ error: 'Each item must include id, size, and color.' }, 400);
      }
      if (!Number.isInteger(qty) || qty <= 0 || qty > MAX_QTY_PER_LINE) {
        return jsonResponse({ error: `Invalid quantity for product "${id}". Must be a positive whole number.` }, 400);
      }
      const key = `${id}::${size}::${color}`;
      const existing = aggregatedMap.get(key);
      const nextQty = (existing ? existing.qty : 0) + qty;
      if (nextQty > MAX_QTY_PER_LINE) {
        return jsonResponse({ error: `Invalid quantity for product "${id}" (maximum ${MAX_QTY_PER_LINE} units per piece).` }, 400);
      }
      aggregatedMap.set(key, { id, size, color, qty: nextQty });
    }
    const requestedItems = Array.from(aggregatedMap.values());

    const cleanPromo = promo_code ? String(promo_code).trim().toUpperCase() : null;
    if (cleanPromo && !(cleanPromo in PROMO_CODES)) {
      return jsonResponse({ error: `Invalid promo code: ${cleanPromo}` }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // 5. Load live products & store_settings from Supabase BEFORE consuming email rate-limit quota
    //    so invalid cart/promo spam cannot lock out a real buyer's email address.
    //    Select * on products so it works both before and after Migration 006 adds price_ngn & stock_qty.
    const uniqueIds = Array.from(new Set(requestedItems.map((i) => i.id)));
    const [prodRes, settingsRes] = await Promise.all([
      supabase.from('products').select('*').in('id', uniqueIds),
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

    // 6. Authoritatively validate inventory & compute NGN totals on the server
    let subtotalNgn = 0;
    const verifiedItems: Array<Record<string, unknown>> = [];

    for (const reqItem of requestedItems) {
      const dbProd = productMap.get(reqItem.id);
      if (!dbProd) {
        return jsonResponse({ error: `Unknown product ID: ${reqItem.id}` }, 400);
      }
      const availNorm = String(dbProd.availability || '').toLowerCase().replace(/_/g, '-');
      if (availNorm === 'sold-out') {
        return jsonResponse({ error: `"${dbProd.name}" is currently sold out.` }, 400);
      }
      if (dbProd.stock_qty != null) {
        const stockQty = Number(dbProd.stock_qty);
        if (Number.isFinite(stockQty) && stockQty <= 0) {
          return jsonResponse({ error: `"${dbProd.name}" is currently sold out.` }, 400);
        }
        if (Number.isFinite(stockQty) && reqItem.qty > stockQty) {
          return jsonResponse({ error: `Only ${stockQty} unit(s) of "${dbProd.name}" currently in stock.` }, 400);
        }
      }
      if (availNorm === 'limited' && reqItem.qty > MAX_QTY_LIMITED_DROP) {
        return jsonResponse({ error: `"${dbProd.name}" is a Limited Drop (maximum ${MAX_QTY_LIMITED_DROP} units per order).` }, 400);
      }
      const availSizes: string[] = Array.isArray(dbProd.available_sizes) ? dbProd.available_sizes : [];
      if (!availSizes.includes(reqItem.size)) {
        return jsonResponse({ error: `Size "${reqItem.size}" is unavailable for "${dbProd.name}".` }, 400);
      }
      const availColors: string[] = Array.isArray(dbProd.colors) ? dbProd.colors : [];
      if (availColors.length > 0 && !availColors.includes(reqItem.color)) {
        return jsonResponse({ error: `Colour "${reqItem.color}" is unavailable for "${dbProd.name}".` }, 400);
      }

      // Prefer native price_ngn when set (27-column NGN template); fall back to USD price * rateNgn
      const directPriceNgn = dbProd.price_ngn != null ? Number(dbProd.price_ngn) : NaN;
      let unitPriceNgn = 0;
      if (Number.isFinite(directPriceNgn) && directPriceNgn > 0) {
        unitPriceNgn = Math.round(directPriceNgn);
      } else {
        const unitPriceUsd = Number(dbProd.price);
        if (!Number.isFinite(unitPriceUsd) || unitPriceUsd <= 0) {
          return jsonResponse({ error: `Invalid server price for "${dbProd.name}".` }, 500);
        }
        unitPriceNgn = Math.round(unitPriceUsd * rateNgn);
      }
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

    // 7. Cross-instance rate limit (checked after cart & promo validation to prevent invalid-payload email lockout)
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
    const verifyToken = await computeAbandonToken(paystackSecret, reference);
    const amountKobo = totalNgn * 100;

    // 8. Store pending order with strictly server-calculated values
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

    // 9. Initialize Paystack transaction (NGN only, allowlisted callback_url)
    const paystackPayload: Record<string, unknown> = {
      email: cleanEmail,
      amount: amountKobo,
      currency: 'NGN',
      reference,
      callback_url: cbCheck.url,
      metadata: {
        merchant: 'Aether Timi / AETHER WEARS',
        environment: currentEnv,
        customer_name: cleanName,
        customer_phone: cleanPhone,
        delivery_zone: expectedZone,
        country: cleanCountry,
        item_count: verifiedItems.length
      }
    };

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
      verify_token: verifyToken,
      access_code: psData.data.access_code,
      authorization_url: psData.data.authorization_url,
      mode: currentEnv,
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
