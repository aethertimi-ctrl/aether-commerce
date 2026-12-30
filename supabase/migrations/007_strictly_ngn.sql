-- ==========================================================================
-- AETHER WEARS — Migration 007: Strictly Naira (NGN) Schema
-- Adds native NGN columns to public.store_settings and enforces price_ngn
-- on public.products. Removes reliance on USD/GBP conversion columns.
-- Safe to re-run (idempotent). Run in Supabase Dashboard -> SQL Editor.
-- ==========================================================================

begin;

-- 1. Add native NGN delivery & threshold columns to public.store_settings
alter table public.store_settings
  add column if not exists delivery_local_ngn bigint not null default 6000,
  add column if not exists delivery_africa_ngn bigint not null default 28000,
  add column if not exists delivery_intl_ngn bigint not null default 55000,
  add column if not exists free_delivery_threshold_ngn bigint not null default 300000;

-- 2. Backfill from legacy *_usd columns ONLY if values look sane (guards against 1,600x errors)
update public.store_settings
set
  delivery_local_ngn = case
    when delivery_local_usd is null or delivery_local_usd <= 0 then 6000
    when delivery_local_usd > 100 then round(delivery_local_usd)::bigint
    else round(delivery_local_usd * coalesce(nullif(rate_ngn, 0), 1600))::bigint
  end,
  delivery_africa_ngn = case
    when delivery_africa_usd is null or delivery_africa_usd <= 0 then 28000
    when delivery_africa_usd > 300 then round(delivery_africa_usd)::bigint
    else round(delivery_africa_usd * coalesce(nullif(rate_ngn, 0), 1600))::bigint
  end,
  delivery_intl_ngn = case
    when delivery_intl_usd is null or delivery_intl_usd <= 0 then 55000
    when delivery_intl_usd > 500 then round(delivery_intl_usd)::bigint
    else round(delivery_intl_usd * coalesce(nullif(rate_ngn, 0), 1600))::bigint
  end,
  free_delivery_threshold_ngn = 300000
where id = 'default';

-- 3. Backfill any products missing price_ngn, then enforce non-null positive NGN pricing
update public.products
set price_ngn = greatest(1, round(price * coalesce((select nullif(rate_ngn, 0) from public.store_settings where id = 'default'), 1600))::bigint)
where price_ngn is null
  and price is not null
  and price > 0;

-- 4. Sanity checks on new NGN columns
alter table public.store_settings drop constraint if exists store_settings_ngn_check;
alter table public.store_settings
  add constraint store_settings_ngn_check
  check (
    delivery_local_ngn >= 0
    and delivery_africa_ngn >= 0
    and delivery_intl_ngn >= 0
    and free_delivery_threshold_ngn >= 0
  );

-- 5. OPTIONAL CLEANUP (Uncomment & run AFTER deploying the updated NGN-only frontend + Edge Function):
-- alter table public.store_settings
--   drop column if exists delivery_local_usd,
--   drop column if exists delivery_africa_usd,
--   drop column if exists delivery_intl_usd,
--   drop column if exists free_delivery_threshold_usd,
--   drop column if exists rate_ngn,
--   drop column if exists rate_gbp;
-- alter table public.products
--   drop column if exists price;

commit;
