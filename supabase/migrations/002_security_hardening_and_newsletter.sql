-- ==========================================================================
-- AETHER WEARS — Migration 002: Security Hardening, Admin-Only RLS & Newsletter
-- DO NOT run automatically; review and execute in Supabase SQL Editor.
-- ==========================================================================

-- 1. Non-spoofable Admin Role Check
-- Reads app_metadata.role from JWT. End-users CANNOT edit raw_app_meta_data.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
$$;

-- Assign admin role to your owner account (replace with your real admin email):
-- update auth.users
-- set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
-- where email = 'YOUR_ADMIN_EMAIL@example.com';

-- ==========================================================================
-- 2. Harden public.orders & public.paystack_webhook_events (Admin-Only Read)
-- ==========================================================================
drop policy if exists "Authenticated read orders" on public.orders;
drop policy if exists "Admin read orders" on public.orders;
create policy "Admin read orders"
  on public.orders for select to authenticated
  using (public.is_admin());

drop policy if exists "Authenticated read webhook events" on public.paystack_webhook_events;
drop policy if exists "Admin read webhook events" on public.paystack_webhook_events;
create policy "Admin read webhook events"
  on public.paystack_webhook_events for select to authenticated
  using (public.is_admin());

-- ==========================================================================
-- 3. Harden public.products (Public Read, Admin-Only Write)
-- ==========================================================================
drop policy if exists "Authenticated insert products" on public.products;
drop policy if exists "Authenticated update products" on public.products;
drop policy if exists "Authenticated delete products" on public.products;
drop policy if exists "Admin insert products" on public.products;
drop policy if exists "Admin update products" on public.products;
drop policy if exists "Admin delete products" on public.products;

create policy "Admin insert products"
  on public.products for insert to authenticated
  with check (public.is_admin());

create policy "Admin update products"
  on public.products for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "Admin delete products"
  on public.products for delete to authenticated
  using (public.is_admin());

-- ==========================================================================
-- 4. Ensure & Harden public.store_settings (Public Read, Admin-Only Write)
-- ==========================================================================
create table if not exists public.store_settings (
  id text primary key default 'default',
  delivery_local_usd numeric not null default 6,
  delivery_africa_usd numeric not null default 18,
  delivery_intl_usd numeric not null default 35,
  free_delivery_threshold_usd numeric not null default 250,
  rate_ngn numeric not null default 1600,
  rate_gbp numeric not null default 0.79,
  whatsapp_number text not null default '2348139342375',
  updated_at timestamptz not null default now()
);

alter table public.store_settings enable row level security;

drop policy if exists "Public read store_settings" on public.store_settings;
drop policy if exists "Authenticated upsert store_settings" on public.store_settings;
drop policy if exists "Admin insert store_settings" on public.store_settings;
drop policy if exists "Admin update store_settings" on public.store_settings;
drop policy if exists "Admin delete store_settings" on public.store_settings;

create policy "Public read store_settings"
  on public.store_settings for select using (true);

create policy "Admin insert store_settings"
  on public.store_settings for insert to authenticated
  with check (public.is_admin());

create policy "Admin update store_settings"
  on public.store_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "Admin delete store_settings"
  on public.store_settings for delete to authenticated
  using (public.is_admin());

grant select on public.store_settings to anon, authenticated;
grant insert, update, delete on public.store_settings to authenticated;

-- ==========================================================================
-- 5. Harden storage.objects for product-images Bucket (Public Read, Admin-Only Write)
-- ==========================================================================
drop policy if exists "Authenticated upload product images" on storage.objects;
drop policy if exists "Authenticated delete product images" on storage.objects;
drop policy if exists "Admin upload product images" on storage.objects;
drop policy if exists "Admin update product images" on storage.objects;
drop policy if exists "Admin delete product images" on storage.objects;

create policy "Admin upload product images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

create policy "Admin update product images"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

create policy "Admin delete product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- ==========================================================================
-- 6. Newsletter Subscribers Table (Public Insert-Only, Admin-Only Read)
-- ==========================================================================
create table if not exists public.newsletter_subscribers (
  email text primary key check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  created_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

drop policy if exists "Public insert newsletter" on public.newsletter_subscribers;
drop policy if exists "Admin read newsletter" on public.newsletter_subscribers;

create policy "Public insert newsletter"
  on public.newsletter_subscribers for insert to anon, authenticated
  with check (true);

create policy "Admin read newsletter"
  on public.newsletter_subscribers for select to authenticated
  using (public.is_admin());

grant insert on public.newsletter_subscribers to anon, authenticated;
grant select on public.newsletter_subscribers to authenticated;
