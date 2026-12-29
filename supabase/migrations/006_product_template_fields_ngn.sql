-- ==========================================================================
-- AETHER WEARS — Migration 006: Align public.products With 27-Column NGN
-- Merchandising Template (price_ngn, compare_at_price_ngn, vat_included,
-- stock_qty, size_system, material, care_instructions, country_of_origin,
-- return_policy, and Clothing/Footwear categories)
--
-- Safe to re-run (idempotent). Run in Supabase Dashboard -> SQL Editor.
-- ==========================================================================

begin;

-- 1. Add new NGN merchandising & garment specification columns to public.products
alter table public.products
  add column if not exists price_ngn bigint,
  add column if not exists compare_at_price_ngn bigint,
  add column if not exists vat_included boolean not null default true,
  add column if not exists stock_qty integer,
  add column if not exists size_system text not null default 'Alpha',
  add column if not exists material text not null default '',
  add column if not exists care_instructions text not null default '',
  add column if not exists country_of_origin text not null default '',
  add column if not exists return_policy text not null default '';

-- 2. Backfill price_ngn on any existing USD-priced rows that do not have price_ngn yet
do $$
declare
  v_rate numeric := 1600;
begin
  if to_regclass('public.store_settings') is not null then
    select coalesce(nullif(rate_ngn, 0), 1600)
      into v_rate
    from public.store_settings
    where id = 'default'
    limit 1;
    v_rate := coalesce(v_rate, 1600);
  end if;

  update public.products
  set price_ngn = greatest(1, round(price * v_rate)::bigint)
  where price_ngn is null
    and price is not null
    and price > 0;
end $$;

-- 3. Backfill sensible size_system defaults on legacy rows
update public.products
set size_system = case
  when lower(category) in ('sneakers', 'footwear') and exists (
    select 1 from unnest(all_sizes) as sz where sz ilike 'UK %'
  ) then 'UK'
  when lower(category) in ('sneakers', 'footwear') then 'EU'
  else 'Alpha'
end
where size_system is null or trim(size_system) = '';

-- 4. Relax category & availability check constraints (if present) so both
--    'footwear'/'sneakers' and 'in_stock'/'in-stock'/'sold_out'/'sold-out' work cleanly
alter table public.products drop constraint if exists products_category_check;
alter table public.products
  add constraint products_category_check
  check (lower(category) in ('clothing', 'footwear', 'sneakers'));

alter table public.products drop constraint if exists products_availability_check;
alter table public.products
  add constraint products_availability_check
  check (lower(availability) in ('in-stock', 'in_stock', 'limited', 'sold-out', 'sold_out'));

-- 5. Sanity constraints on new numeric columns
alter table public.products drop constraint if exists products_price_ngn_check;
alter table public.products
  add constraint products_price_ngn_check
  check (price_ngn is null or price_ngn > 0);

alter table public.products drop constraint if exists products_compare_at_price_ngn_check;
alter table public.products
  add constraint products_compare_at_price_ngn_check
  check (compare_at_price_ngn is null or compare_at_price_ngn > 0);

alter table public.products drop constraint if exists products_stock_qty_check;
alter table public.products
  add constraint products_stock_qty_check
  check (stock_qty is null or stock_qty >= 0);

-- 6. Ensure table permissions remain granted for anon, authenticated, and service_role
grant select on public.products to anon, authenticated, service_role;
grant insert, update, delete on public.products to authenticated, service_role;

commit;
