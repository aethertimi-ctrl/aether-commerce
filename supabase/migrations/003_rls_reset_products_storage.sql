-- ==========================================================================
-- AETHER WEARS — Migration 003: Full RLS Reset (Products, Settings, Orders,
-- Webhook Events, Newsletter) & product-images Storage Write Lockdown
--
-- Run AFTER 001 and 002, in the Supabase SQL Editor. Review before running.
--
-- Why: Migration 002 only dropped policies with specific names and never
-- enabled RLS on public.products. Postgres OR-combines permissive policies,
-- so any surviving older "allow authenticated" rule would still let any
-- signed-in user write. This migration enables RLS and removes EVERY policy
-- on the store's own tables (whatever its name), then recreates the
-- canonical admin-only set.
--
-- Safe to re-run. Runs as one transaction: if any statement fails, nothing
-- is changed.
-- ==========================================================================

begin;

-- 0. Admin check (same definition as 002; recreated so 003 is self-contained)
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

-- 1. Enable RLS on every store table
alter table public.products                enable row level security;
alter table public.store_settings          enable row level security;
alter table public.orders                  enable row level security;
alter table public.paystack_webhook_events enable row level security;
alter table public.newsletter_subscribers  enable row level security;

-- 2. Drop EVERY existing policy on those tables, regardless of name
do $$
declare
  r record;
begin
  for r in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'products',
        'store_settings',
        'orders',
        'paystack_webhook_events',
        'newsletter_subscribers'
      )
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end
$$;

-- 3. public.products — public read, admin-only write
create policy "Public read products"
  on public.products for select to anon, authenticated
  using (true);

create policy "Admin insert products"
  on public.products for insert to authenticated
  with check (public.is_admin());

create policy "Admin update products"
  on public.products for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "Admin delete products"
  on public.products for delete to authenticated
  using (public.is_admin());

-- 4. public.store_settings — public read, admin-only write
create policy "Public read store_settings"
  on public.store_settings for select to anon, authenticated
  using (true);

create policy "Admin insert store_settings"
  on public.store_settings for insert to authenticated
  with check (public.is_admin());

create policy "Admin update store_settings"
  on public.store_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "Admin delete store_settings"
  on public.store_settings for delete to authenticated
  using (public.is_admin());

-- 5. public.orders — admin read only (writes happen via Edge Functions using service_role)
create policy "Admin read orders"
  on public.orders for select to authenticated
  using (public.is_admin());

-- 6. public.paystack_webhook_events — admin read only (writes via service_role)
create policy "Admin read webhook events"
  on public.paystack_webhook_events for select to authenticated
  using (public.is_admin());

-- 7. public.newsletter_subscribers — anyone may subscribe, only admins may read
create policy "Public insert newsletter"
  on public.newsletter_subscribers for insert to anon, authenticated
  with check (true);

create policy "Admin read newsletter"
  on public.newsletter_subscribers for select to authenticated
  using (public.is_admin());

-- 8. Table privileges (defence in depth; RLS still applies on top)
--    TRUNCATE is not covered by RLS, so remove it from client roles entirely.
revoke insert, update, delete, truncate on public.products                from anon;
revoke insert, update, delete, truncate on public.store_settings          from anon;
revoke all                              on public.orders                  from anon;
revoke all                              on public.paystack_webhook_events from anon;
revoke select, update, delete, truncate on public.newsletter_subscribers  from anon;

revoke truncate on public.products                from authenticated;
revoke truncate on public.store_settings          from authenticated;
revoke insert, update, delete, truncate on public.orders                  from authenticated;
revoke insert, update, delete, truncate on public.paystack_webhook_events from authenticated;
revoke update, delete, truncate         on public.newsletter_subscribers  from authenticated;

grant select on public.products       to anon, authenticated;
grant select on public.store_settings to anon, authenticated;
grant insert, update, delete on public.products       to authenticated;
grant insert, update, delete on public.store_settings to authenticated;
grant select on public.orders                  to authenticated;
grant select on public.paystack_webhook_events to authenticated;
grant insert on public.newsletter_subscribers  to anon, authenticated;
grant select on public.newsletter_subscribers  to authenticated;

-- 9. storage.objects — remove EVERY write policy that targets product-images
--    (whatever its name), then recreate the admin-only set.
--    Public image URLs (/object/public/product-images/...) keep working because
--    the bucket is public; reads are not affected by these policies.
do $$
declare
  r record;
begin
  for r in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
      and (
        coalesce(qual, '') ilike '%product-images%'
        or coalesce(with_check, '') ilike '%product-images%'
      )
  loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end
$$;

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

commit;

-- 10. After running, review every remaining policy with:
--     supabase/queries/list_all_policies.sql
--     and prove the rules work with:
--     supabase/tests/rls_checks.sql (read-only; rolls everything back)
