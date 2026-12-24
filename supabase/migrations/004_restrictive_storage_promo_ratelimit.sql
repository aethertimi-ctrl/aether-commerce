-- ==========================================================================
-- AETHER WEARS — Migration 004: Restrictive Storage RLS, First-Order Promo
-- Check & Cross-Instance Checkout Rate Limiting
--
-- Run AFTER 001, 002, and 003 in the Supabase SQL Editor. Review before running.
-- Safe to re-run. Runs as a single transaction.
-- ==========================================================================

begin;

-- Ensure public.is_admin() exists (same definition as 002/003)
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

-- ==========================================================================
-- 1. RESTRICTIVE policies on storage.objects for product-images
--    Even if a broad permissive policy (e.g. INSERT WITH CHECK (true)) exists,
--    Postgres requires ALL restrictive policies to pass.
--    Other buckets (bucket_id <> 'product-images') pass untouched.
--    For UPDATE, both the old row (USING) and new row (WITH CHECK) are checked.
-- ==========================================================================
drop policy if exists "Restrict product images insert to admins" on storage.objects;
create policy "Restrict product images insert to admins"
  on storage.objects
  as restrictive
  for insert
  to public
  with check (bucket_id <> 'product-images' or public.is_admin());

drop policy if exists "Restrict product images update to admins" on storage.objects;
create policy "Restrict product images update to admins"
  on storage.objects
  as restrictive
  for update
  to public
  using (bucket_id <> 'product-images' or public.is_admin())
  with check (bucket_id <> 'product-images' or public.is_admin());

drop policy if exists "Restrict product images delete to admins" on storage.objects;
create policy "Restrict product images delete to admins"
  on storage.objects
  as restrictive
  for delete
  to public
  using (bucket_id <> 'product-images' or public.is_admin());

-- ==========================================================================
-- 2. First-order check for AETHER10 (case-insensitive email, same environment,
--    paid orders only — failed/abandoned/pending orders do NOT consume the code)
-- ==========================================================================
create index if not exists idx_orders_lower_email_env_status
  on public.orders (lower(customer_email), environment, payment_status);

create or replace function public.has_paid_order(p_email text, p_env text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orders
    where lower(customer_email) = lower(trim(coalesce(p_email, '')))
      and environment = p_env
      and payment_status = 'paid'
  );
$$;

revoke all on function public.has_paid_order(text, text) from public, anon, authenticated;
grant execute on function public.has_paid_order(text, text) to service_role;

-- ==========================================================================
-- 3. Cross-instance server-side checkout rate limiting (per IP and per email)
--    Default: 5 attempts per 10 minutes (600 seconds).
--    Table has RLS enabled with no client policies (service_role only).
-- ==========================================================================
create table if not exists public.checkout_rate_limits (
  id bigint generated always as identity primary key,
  limit_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_checkout_rate_limits_key_created
  on public.checkout_rate_limits (limit_key, created_at desc);

alter table public.checkout_rate_limits enable row level security;
revoke all on public.checkout_rate_limits from public, anon, authenticated;

create or replace function public.check_checkout_rate_limit(
  p_ip text,
  p_email text,
  p_max_attempts integer default 5,
  p_window_seconds integer default 600
)
returns table (
  allowed boolean,
  limited_by text,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now          timestamptz := now();
  v_window_start timestamptz := v_now - make_interval(secs => p_window_seconds);
  v_ip_key       text := null;
  v_email_key    text := null;
  v_keys         text[] := array[]::text[];
  v_k            text;
  v_count        integer;
  v_oldest       timestamptz;
  v_retry        integer;
begin
  if p_ip is not null and trim(p_ip) <> '' and lower(trim(p_ip)) <> 'unknown' then
    v_ip_key := 'ip:' || lower(trim(p_ip));
    v_keys := array_append(v_keys, v_ip_key);
  end if;

  if p_email is not null and trim(p_email) <> '' then
    v_email_key := 'email:' || lower(trim(p_email));
    v_keys := array_append(v_keys, v_email_key);
  end if;

  -- Lock keys in sorted order to stay atomic across concurrent Edge Function isolates
  for v_k in select unnest(v_keys) order by 1 loop
    perform pg_advisory_xact_lock(hashtext('aether_checkout_rl:' || v_k));
  end loop;

  -- Clean up expired rows for these keys
  delete from public.checkout_rate_limits
  where limit_key = any(v_keys)
    and created_at < v_window_start;

  -- Check IP limit
  if v_ip_key is not null then
    select count(*), min(created_at)
      into v_count, v_oldest
    from public.checkout_rate_limits
    where limit_key = v_ip_key
      and created_at >= v_window_start;

    if v_count >= p_max_attempts then
      v_retry := greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_seconds) - v_now)))::integer);
      return query select false, 'ip'::text, v_retry;
      return;
    end if;
  end if;

  -- Check Email limit
  if v_email_key is not null then
    select count(*), min(created_at)
      into v_count, v_oldest
    from public.checkout_rate_limits
    where limit_key = v_email_key
      and created_at >= v_window_start;

    if v_count >= p_max_attempts then
      v_retry := greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_seconds) - v_now)))::integer);
      return query select false, 'email'::text, v_retry;
      return;
    end if;
  end if;

  -- Record this attempt for each active key
  if v_ip_key is not null then
    insert into public.checkout_rate_limits (limit_key, created_at) values (v_ip_key, v_now);
  end if;
  if v_email_key is not null then
    insert into public.checkout_rate_limits (limit_key, created_at) values (v_email_key, v_now);
  end if;

  return query select true, null::text, 0;
end;
$$;

revoke all on function public.check_checkout_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_checkout_rate_limit(text, text, integer, integer) to service_role;

commit;
