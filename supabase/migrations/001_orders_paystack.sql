-- ==========================================================================
-- AETHER WEARS (Aether Timi) — Paystack NGN Orders & Webhook Idempotency
-- Run once in Supabase SQL Editor
-- ==========================================================================

-- 1. Orders table (authoritative server-verified order & payment state)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  environment text not null default 'test' check (environment in ('test', 'live')),
  currency text not null default 'NGN' check (currency = 'NGN'),
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  delivery_zone text not null check (delivery_zone in ('local', 'africa', 'international')),
  country text not null,
  city text not null,
  address text not null,
  items jsonb not null default '[]'::jsonb,
  promo_code text,
  subtotal_ngn integer not null,
  discount_ngn integer not null default 0,
  delivery_ngn integer not null default 0,
  total_ngn integer not null,
  amount_kobo integer not null,
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'abandoned')),
  paystack_status text,
  paystack_transaction_id text,
  paystack_channel text,
  paid_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_reference on public.orders (reference);
create index if not exists idx_orders_status on public.orders (payment_status);

alter table public.orders enable row level security;

-- Only authenticated admin can read orders; writes happen strictly via Edge Functions (service_role)
create policy "Authenticated read orders"
  on public.orders for select to authenticated using (true);

grant select on public.orders to authenticated;

-- 2. Webhook events log for duplicate-event protection (idempotency)
create table if not exists public.paystack_webhook_events (
  event_key text primary key,
  event_type text not null,
  reference text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);

alter table public.paystack_webhook_events enable row level security;

create policy "Authenticated read webhook events"
  on public.paystack_webhook_events for select to authenticated using (true);

grant select on public.paystack_webhook_events to authenticated;
