# AETHER TIMI / AETHER WEARS — Supabase & Paystack Runbook (Test Mode → Live Mode)

## Architecture Overview
- **Checkout Currency:** NGN (`₦`) only for all online Paystack transactions (computed in exact server-side NGN integers and kobo).
- **International Boundary:** International orders outside Africa (`delivery_zone = 'international'`) are blocked from online gateway payment and routed exclusively to **WhatsApp Concierge (`08139342375` / `aethertimi@gmail.com`)**.
- **Zero Exposed Secrets:** `PAYSTACK_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_KEY` live strictly inside **Supabase Edge Function Secrets** — never in frontend files or git.
- **Environment Isolation:** `paystack-initialize`, `paystack-verify`, and `paystack-webhook` enforce strict `test` vs `live` domain matching against `orders.environment` and the active `PAYSTACK_SECRET_KEY` prefix (`sk_test_` vs `sk_live_`). Studio Admin separates **Live Paid Revenue** from **Test Paid Revenue**.

---

## Step 1: Run All Database Migrations in Order (`001` → `005`)
In **Supabase Dashboard → SQL Editor → New query**, run each migration file in order (all 5 are idempotent and safe to re-run):
1. `supabase/migrations/001_orders_paystack.sql` — `orders` & `paystack_webhook_events`
2. `supabase/migrations/002_security_rls_settings_newsletter.sql` — `is_admin()`, `store_settings`, `newsletter_subscribers`, and RLS
3. `supabase/migrations/003_enable_products_rls_and_cleanup.sql` — `products` RLS & legacy policy cleanup
4. `supabase/migrations/004_restrictive_storage_promo_ratelimit.sql` — restrictive `product-images` storage policies, `has_paid_order()` (`AETHER10`), and `checkout_rate_limits`
5. `supabase/migrations/005_baseline_grants_and_bucket_limits.sql` — reproducible `products` baseline, 5 MB `jpeg/png/webp` storage bucket limits, explicit `service_role` / `anon` / `authenticated` table grants, and victim-email DoS protection in `check_checkout_rate_limit()`

## Step 2: Grant Admin Role & Disable Public Sign-Ups
1. In **Supabase Dashboard → Authentication → Sign In / Providers**:
   - Keep **Email** provider **Enabled** (so you can sign in to `admin.html`).
   - Turn **"Allow new users to sign up"** **OFF** (so strangers cannot register accounts).
2. Grant `app_metadata.role = "admin"` to your owner account in **SQL Editor**:
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
   where lower(email) = lower('aethertimi@gmail.com');
   ```
3. Run `supabase/queries/list_all_policies.sql` to audit active RLS policies if needed.

## Step 3: Configure Edge Function Secrets
In **Supabase Dashboard → Edge Functions → Secrets** (or via Supabase CLI):

```bash
# During development & QA (Test Mode ONLY):
supabase secrets set PAYSTACK_SECRET_KEY=sk_test_YOUR_PAYSTACK_TEST_SECRET_KEY

# Optional: if hosting on a custom domain in addition to GitHub Pages:
supabase secrets set ALLOWED_STOREFRONT_ORIGINS=https://yourdomain.com
```

## Step 4: Deploy All 3 Paystack Edge Functions
```bash
supabase functions deploy paystack-initialize --no-verify-jwt
supabase functions deploy paystack-verify --no-verify-jwt
supabase functions deploy paystack-webhook --no-verify-jwt
```

## Step 5: Configure Paystack Webhook
In **Paystack Dashboard → Settings → API Keys & Webhooks**, set the Webhook URL (Test Webhook for Test Mode; Live Webhook when going live) to:
```text
https://hppecblnxqimtlyarqva.supabase.co/functions/v1/paystack-webhook
```

---

## Pre-Live Cutover Checklist (Before Switching `sk_test_` → `sk_live_`)
1. **Replace Test Pricing in Studio Admin (`admin.html`):**
   - Delete or re-price any `$1` test products in **Catalog**.
   - Update **Delivery & Rates** (`rate_ngn`, `delivery_local_usd`, `delivery_africa_usd`, `free_delivery_threshold_usd`) to real production values and confirm the **Pre-Live Readiness Alert** banner in `admin.html` disappears.
2. **Swap Secret & Webhook to Live:**
   - Set `PAYSTACK_SECRET_KEY=sk_live_...` in Supabase Edge Function Secrets.
   - Set the **Live Webhook URL** in Paystack Dashboard to `https://hppecblnxqimtlyarqva.supabase.co/functions/v1/paystack-webhook`.
3. **Verify Mode Label Automatically Updates:**
   - The checkout confirmation box reads `mode` directly from `paystack-initialize` (showing `· Test Mode` only while `sk_test_` is active and hiding it automatically once `sk_live_` is active).
