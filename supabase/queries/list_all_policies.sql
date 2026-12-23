-- ==========================================================================
-- AETHER WEARS — Policy Audit (read-only; changes nothing)
-- Run in the Supabase SQL Editor. Lists EVERY row-level security policy in
-- the public and storage schemas, with a recommendation and a ready-made
-- DROP statement for anything that should be removed.
-- ==========================================================================

-- A. Every policy in public + storage
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual        as using_expression,
  with_check  as with_check_expression,
  case
    -- Storage: writes to product-images must require is_admin()
    when schemaname = 'storage'
      and cmd <> 'SELECT'
      and (coalesce(qual, '') ilike '%product-images%' or coalesce(with_check, '') ilike '%product-images%')
      and coalesce(qual, '') || coalesce(with_check, '') not ilike '%is_admin%'
      then 'REMOVE: non-admin write to product-images'
    -- Storage: a write policy with no bucket filter also allows writes to product-images
    when schemaname = 'storage'
      and tablename = 'objects'
      and cmd <> 'SELECT'
      and coalesce(qual, '') not ilike '%bucket_id%'
      and coalesce(with_check, '') not ilike '%bucket_id%'
      then 'REVIEW: write policy not limited to a bucket (also covers product-images)'
    -- Public: product/settings writes must require is_admin()
    when schemaname = 'public'
      and tablename in ('products', 'store_settings')
      and cmd <> 'SELECT'
      and coalesce(qual, '') || coalesce(with_check, '') not ilike '%is_admin%'
      then 'REMOVE: non-admin write'
    -- Public: private data must only be readable by admins
    when schemaname = 'public'
      and tablename in ('orders', 'paystack_webhook_events', 'newsletter_subscribers')
      and cmd in ('SELECT', 'ALL')
      and coalesce(qual, '') not ilike '%is_admin%'
      then 'REMOVE: non-admin read of private data'
    -- Public: nobody but the Edge Functions (service_role) should write orders/events
    when schemaname = 'public'
      and tablename in ('orders', 'paystack_webhook_events')
      and cmd <> 'SELECT'
      then 'REMOVE: client write to server-only table'
    else 'OK'
  end as recommendation,
  format('drop policy %I on %I.%I;', policyname, schemaname, tablename) as drop_statement
from pg_policies
where schemaname in ('public', 'storage')
order by
  case when schemaname = 'public' then 0 else 1 end,
  tablename,
  policyname;

-- B. Which public tables have RLS switched on (every row should say true)
-- select c.relname as table_name, c.relrowsecurity as rls_enabled
-- from pg_class c
-- join pg_namespace n on n.oid = c.relnamespace
-- where n.nspname = 'public' and c.relkind = 'r'
-- order by c.relname;
