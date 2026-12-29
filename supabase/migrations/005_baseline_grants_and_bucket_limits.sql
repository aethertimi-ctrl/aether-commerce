-- ==========================================================================
-- AETHER WEARS — Migration 005: Reproducible Baseline Schema, Explicit Role
-- Grants, Storage Bucket MIME/Size Limits & Hardened Checkout Rate Limiter
--
-- Safe to run on BOTH an existing live project (after 001–004) AND a brand-new
-- staging/test project (creates public.products and product-images if missing).
-- Runs as a single idempotent transaction.
-- ==========================================================================

begin;

-- ==========================================================================
-- 1. Ensure public.products exists for fresh / staging / disaster-recovery DBs
-- ==========================================================================
create table if not exists public.products (
  id text primary key,
  sku text not null,
  name text not null,
  category text not null check (category in ('clothing', 'sneakers')),
  sub_category text not null,
  edits text[] not null default '{}'::text[],
  price numeric(10, 2) not null check (price > 0),
  badge text not null default '',
  badge_type text not null default '',
  availability text not null default 'in-stock' check (availability in ('in-stock', 'limited', 'sold-out')),
  colors text[] not null default array['Noir']::text[],
  all_sizes text[] not null default '{}'::text[],
  available_sizes text[] not null default '{}'::text[],
  specs text not null default '',
  images text[] not null default '{}'::text[],
  description text not null default '',
  lookbook boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists sort_order integer default 0;
alter table public.products enable row level security;

-- ==========================================================================
-- 2. Enforce Storage Bucket ('product-images') 5 MB limit & safe image MIME types
--    Blocks SVG/HTML/script uploads and accidental oversized RAW files at DB level.
-- ==========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- ==========================================================================
-- 3. Explicit Schema & Table Grants (prevents "permission denied for table ..."
--    for Edge Functions running as service_role while keeping anon locked down)
-- ==========================================================================
grant usage on schema public to anon, authenticated, service_role;

-- Public catalogue & store settings: readable by everyone; writable by admins (via RLS) & service_role
grant select on public.products to anon, authenticated, service_role;
grant insert, update, delete on public.products to authenticated, service_role;

do $$
begin
  if to_regclass('public.store_settings') is not null then
    execute 'grant select on public.store_settings to anon, authenticated, service_role';
    execute 'grant insert, update, delete on public.store_settings to authenticated, service_role';
  end if;

  if to_regclass('public.newsletter_subscribers') is not null then
    execute 'revoke all on public.newsletter_subscribers from anon';
    execute 'grant insert on public.newsletter_subscribers to anon, authenticated';
    execute 'grant select on public.newsletter_subscribers to authenticated';
    execute 'grant all privileges on public.newsletter_subscribers to service_role';
  end if;

  if to_regclass('public.orders') is not null then
    execute 'revoke all on public.orders from anon';
    execute 'grant select on public.orders to authenticated';
    execute 'grant all privileges on public.orders to service_role';
  end if;

  if to_regclass('public.paystack_webhook_events') is not null then
    execute 'revoke all on public.paystack_webhook_events from anon';
    execute 'grant select on public.paystack_webhook_events to authenticated';
    execute 'grant all privileges on public.paystack_webhook_events to service_role';
  end if;

  if to_regclass('public.checkout_rate_limits') is not null then
    execute 'revoke all on public.checkout_rate_limits from anon, authenticated';
    execute 'grant all privileges on public.checkout_rate_limits to service_role';
  end if;
end $$;

grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- ==========================================================================
-- 4. Hardened Checkout Rate Limiter (DoS-resistant against victim email lockout
--    + automatic global cleanup of expired rows)
--    - Per IP: p_max_attempts (default 5) per window (10 mins)
--    - Per (IP + Email): p_max_attempts (default 5) per window
--    - Global per Email across distinct IPs: max(p_max_attempts * 3, 15) per window
--      so a single attacker IP hits the IP block long before locking out a real
--      customer's email address, while still bounding distributed email floods.
-- ==========================================================================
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
  v_clean_ip     text := lower(trim(coalesce(p_ip, '')));
  v_clean_email  text := lower(trim(coalesce(p_email, '')));
  v_ip_key       text := null;
  v_pair_key     text := null;
  v_email_key    text := null;
  v_email_cap    integer := greatest(p_max_attempts * 3, 15);
  v_keys         text[] := array[]::text[];
  v_k            text;
  v_count        integer;
  v_oldest       timestamptz;
  v_retry        integer;
begin
  if v_clean_ip <> '' and v_clean_ip <> 'unknown' then
    v_ip_key := 'ip:' || v_clean_ip;
    v_keys := array_append(v_keys, v_ip_key);
  end if;

  if v_clean_ip <> '' and v_clean_ip <> 'unknown' and v_clean_email <> '' then
    v_pair_key := 'ip_email:' || v_clean_ip || ':' || v_clean_email;
    v_keys := array_append(v_keys, v_pair_key);
  end if;

  if v_clean_email <> '' then
    v_email_key := 'email:' || v_clean_email;
    v_keys := array_append(v_keys, v_email_key);
  end if;

  for v_k in select unnest(v_keys) order by 1 loop
    perform pg_advisory_xact_lock(hashtext('aether_checkout_rl:' || v_k));
  end loop;

  -- Global expired-row cleanup keeps checkout_rate_limits compact without pg_cron
  delete from public.checkout_rate_limits
  where created_at < v_window_start;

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

  if v_pair_key is not null then
    select count(*), min(created_at)
      into v_count, v_oldest
    from public.checkout_rate_limits
    where limit_key = v_pair_key
      and created_at >= v_window_start;

    if v_count >= p_max_attempts then
      v_retry := greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_seconds) - v_now)))::integer);
      return query select false, 'ip_email'::text, v_retry;
      return;
    end if;
  end if;

  if v_email_key is not null then
    select count(*), min(created_at)
      into v_count, v_oldest
    from public.checkout_rate_limits
    where limit_key = v_email_key
      and created_at >= v_window_start;

    if v_count >= v_email_cap then
      v_retry := greatest(1, ceil(extract(epoch from (v_oldest + make_interval(secs => p_window_seconds) - v_now)))::integer);
      return query select false, 'email'::text, v_retry;
      return;
    end if;
  end if;

  if v_ip_key is not null then
    insert into public.checkout_rate_limits (limit_key, created_at) values (v_ip_key, v_now);
  end if;
  if v_pair_key is not null then
    insert into public.checkout_rate_limits (limit_key, created_at) values (v_pair_key, v_now);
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
