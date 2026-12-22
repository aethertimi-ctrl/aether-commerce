# AETHER TIMI / AETHER WEARS — Paystack NGN Integration Guide (Test Mode → Live Mode)

## Architecture Overview
- **Currency:** NGN (`₦`) only for all Paystack transactions (amounts converted to kobo server-side).
- **International Boundary:** International orders (`delivery_zone = 'international'`) are blocked on Paystack and routed exclusively to **WhatsApp Concierge (`08139342375`)** until an international settlement account is activated.
- **Zero Exposed Secrets:** `PAYSTACK_SECRET_KEY` is stored exclusively as a **Supabase Edge Function Secret**—never in `index.html`, `app.js`, `supabase-config.js`, or git.
- **Server-Side Authority:** Every order starts as `pending` in `public.orders`, is verified via Paystack's `/transaction/verify/:reference` API and HMAC-SHA512 webhooks (`paystack-webhook`), and is protected against duplicate webhook deliveries via `public.paystack_webhook_events`.

---

## Step 1: Run the Orders & Webhook SQL Migration
1. Open your Supabase Dashboard → **SQL Editor → New query**.
2. Paste the contents of [`supabase/migrations/001_orders_paystack.sql`](./supabase/migrations/001_orders_paystack.sql) and click **Run**.

## Step 2: Set Your Paystack Test Secret Key in Supabase Secrets
In your terminal (with Supabase CLI logged in) or in **Supabase Dashboard → Edge Functions → Secrets**:

```bash
supabase secrets set PAYSTACK_SECRET_KEY=sk_test_YOUR_PAYSTACK_TEST_SECRET_KEY
```

*(Supabase automatically provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions.)*

## Step 3: Deploy the 3 Edge Functions
```bash
supabase functions deploy paystack-initialize --no-verify-jwt
supabase functions deploy paystack-verify --no-verify-jwt
supabase functions deploy paystack-webhook --no-verify-jwt
```

## Step 4: Configure Your Paystack Test Webhook
1. Open your **Paystack Dashboard (Test Mode)** → **Settings → API Keys & Webhooks**.
2. Set **Test Webhook URL** to:
   ```text
   https://hppecblnxqimtlyarqva.supabase.co/functions/v1/paystack-webhook
   ```
3. Save changes.

---

## Step 5: Paystack Test Mode QA Checklist
Use Paystack's official Test Mode checkout simulator on desktop and mobile:
1. **Successful Payment:** Select **Local Express**, fill details + email, click **Pay in NGN — Paystack (Test Mode)**, choose **Success** card → confirm `paystack-verify` returns `paid`, cart clears, and `public.orders` updates to `payment_status = 'paid'`.
2. **Declined Payment:** Choose **Declined / Insufficient Funds** test card → confirm red **Payment Declined** banner, bag remains intact, and `orders.payment_status = 'failed'`.
3. **Incomplete / Abandoned Payment:** Open Paystack popup and close it (`X`) without paying → confirm **Payment Incomplete** banner, bag remains intact, and `orders.payment_status = 'abandoned'`.
4. **Duplicate Webhook Protection:** In Paystack Dashboard → **Transactions → Resend Webhook** for the same event → confirm `paystack-webhook` returns `200 OK { "duplicate": true }` and does not double-process.
5. **International WhatsApp-Only Rule:** Select **International Express** → confirm the Paystack button hides and only **Send Order on WhatsApp (`08139342375`)** is shown.

---

## Switching from Test Mode to Live Mode (After Paystack Business Activation)
When Paystack approves your Starter Business for live payments:
1. Replace the Supabase secret with your Live Secret Key:
   ```bash
   supabase secrets set PAYSTACK_SECRET_KEY=sk_live_YOUR_PAYSTACK_LIVE_SECRET_KEY
   ```
2. Set the **Live Webhook URL** in Paystack Dashboard to the same endpoint:
   `https://hppecblnxqimtlyarqva.supabase.co/functions/v1/paystack-webhook`
3. Update the button label in `index.html` / `app.js` from `(Test Mode)` to remove the test tag. No other code rewrite is required.
