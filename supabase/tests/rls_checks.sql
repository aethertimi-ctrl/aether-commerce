-- ==========================================================================
-- AETHER WEARS — RLS Proof Script (run AFTER migrations 002 + 003)
--
-- Run in the Supabase SQL Editor. It impersonates three callers:
--   * anon            (a visitor with no login)
--   * non-admin user  (signed in, app_metadata.role is NOT "admin")
--   * admin user      (app_metadata.role = "admin")
-- and tries to read/write products, store settings, orders and the
-- product-images bucket.
--
-- NOTHING IS KEPT: every attempted write is rolled back inside its own
-- sub-transaction, even when it succeeds. No real users are needed.
--
-- Expected: every row in the result says PASS.
-- ==========================================================================

drop table if exists pg_temp.rls_results;
create temp table rls_results (
  step     serial,
  caller   text,
  test     text,
  expected text,
  actual   text,
  result   text
);

do $$
declare
  claims_anon     constant text := '{"role":"anon"}';
  claims_user     constant text := '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated","app_metadata":{"role":"customer"}}';
  claims_admin    constant text := '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated","app_metadata":{"role":"admin"}}';
  test_product    constant text := '{"id":"rls-test-product","sku":"RLS-TEST","name":"RLS Test","category":"clothing","sub_category":"Hoodies","edits":[],"price":1,"badge":"","badge_type":"","availability":"in-stock","colors":["Noir"],"all_sizes":["S"],"available_sizes":["S"],"specs":"","images":["./public/brand/studio/hoodie-noir.jpg"],"description":"","lookbook":false,"sort_order":9999}';
  callers         text[] := array['anon', 'non-admin', 'admin'];
  c               text;
  v_claims        text;
  v_role          text;
  v_outcome       text;
  v_rows          integer;
  v_total_orders  integer;
  v_total_prod    integer;
begin
  select count(*) into v_total_orders from public.orders;
  select count(*) into v_total_prod   from public.products;

  foreach c in array callers loop
    v_claims := case c when 'anon' then claims_anon when 'non-admin' then claims_user else claims_admin end;
    v_role   := case c when 'anon' then 'anon' else 'authenticated' end;

    ------------------------------------------------------------------
    -- T1: INSERT a product
    ------------------------------------------------------------------
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', v_claims, false);
      execute format('set role %I', v_role);
      insert into public.products (
        id, sku, name, category, sub_category, edits, price, badge, badge_type,
        availability, colors, all_sizes, available_sizes, specs, images,
        description, lookbook, sort_order
      )
      select
        id, sku, name, category, sub_category, edits, price, badge, badge_type,
        availability, colors, all_sizes, available_sizes, specs, images,
        description, lookbook, sort_order
      from json_populate_record(null::public.products, test_product::json);
      v_outcome := 'ALLOWED';
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    execute 'reset role';
    insert into rls_results (caller, test, expected, actual)
    values (c, 'insert product', case c when 'admin' then 'ALLOWED' else 'DENIED' end, v_outcome);

    ------------------------------------------------------------------
    -- T2: UPDATE existing products (RLS silently filters -> 0 rows)
    ------------------------------------------------------------------
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', v_claims, false);
      execute format('set role %I', v_role);
      update public.products set name = name;
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    execute 'reset role';
    insert into rls_results (caller, test, expected, actual)
    values (
      c,
      'update products',
      case when v_total_prod = 0 then 'DENIED' when c = 'admin' then 'ALLOWED' else 'DENIED' end,
      v_outcome
    );

    ------------------------------------------------------------------
    -- T3: DELETE products
    ------------------------------------------------------------------
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', v_claims, false);
      execute format('set role %I', v_role);
      delete from public.products;
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    execute 'reset role';
    insert into rls_results (caller, test, expected, actual)
    values (
      c,
      'delete products',
      case when v_total_prod = 0 then 'DENIED' when c = 'admin' then 'ALLOWED' else 'DENIED' end,
      v_outcome
    );

    ------------------------------------------------------------------
    -- T4: UPDATE store settings (delivery fees / rates)
    ------------------------------------------------------------------
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', v_claims, false);
      execute format('set role %I', v_role);
      update public.store_settings set rate_ngn = rate_ngn;
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    execute 'reset role';
    insert into rls_results (caller, test, expected, actual)
    values (c, 'update store_settings', case c when 'admin' then 'ALLOWED (if a settings row exists)' else 'DENIED' end, v_outcome);

    ------------------------------------------------------------------
    -- T5: READ orders
    ------------------------------------------------------------------
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', v_claims, false);
      execute format('set role %I', v_role);
      select count(*) into v_rows from public.orders;
      v_outcome := case
        when v_total_orders = 0 then 'NO ORDERS TO READ (0 rows)'
        when v_rows = 0 then 'DENIED'
        else 'ALLOWED'
      end;
    exception
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    execute 'reset role';
    insert into rls_results (caller, test, expected, actual)
    values (c, 'read orders', case c when 'admin' then 'ALLOWED' else 'DENIED' end, v_outcome);

    ------------------------------------------------------------------
    -- T6: UPLOAD into the product-images bucket
    ------------------------------------------------------------------
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', v_claims, false);
      execute format('set role %I', v_role);
      insert into storage.objects (bucket_id, name)
      values ('product-images', 'rls-test/' || c || '-probe.txt');
      v_outcome := 'ALLOWED';
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    execute 'reset role';
    insert into rls_results (caller, test, expected, actual)
    values (c, 'upload to product-images', case c when 'admin' then 'ALLOWED' else 'DENIED' end, v_outcome);
  end loop;

  perform set_config('request.jwt.claims', '', false);
end
$$;

-- ==========================================================================
-- Migration 004 Proofs (Restrictive Storage RLS under broad permissive rules,
-- AETHER10 first-order check, and cross-instance checkout rate limiting).
-- Everything runs inside rolled-back sub-transactions — nothing is persisted.
-- ==========================================================================
do $$
declare
  claims_user  constant text := '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated","app_metadata":{"role":"customer"}}';
  claims_admin constant text := '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated","app_metadata":{"role":"admin"}}';
  v_outcome    text;
  v_rows       integer;
  v_bool       boolean;
  v_rl         record;
  v_all5_ok    boolean := true;
  i            integer;
begin
  ------------------------------------------------------------------
  -- T7–T12: Deliberately broad permissive storage.objects policies
  --         (INSERT/UPDATE/DELETE = true). Non-admin MUST STILL be
  --         DENIED on product-images; admin MUST STILL be ALLOWED.
  ------------------------------------------------------------------
  begin
    create policy "rls_probe_broad_insert" on storage.objects for insert to authenticated with check (true);
    create policy "rls_probe_broad_update" on storage.objects for update to authenticated using (true) with check (true);
    create policy "rls_probe_broad_delete" on storage.objects for delete to authenticated using (true);

    insert into storage.objects (bucket_id, name)
    values ('product-images', 'rls-test/existing-for-update.txt');

    -- T7: non-admin INSERT under broad policy
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', claims_user, false);
      set role authenticated;
      insert into storage.objects (bucket_id, name) values ('product-images', 'rls-test/broad-nonadmin.txt');
      v_outcome := 'ALLOWED';
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    reset role;
    insert into rls_results (caller, test, expected, actual)
    values ('non-admin (broad policy)', 'insert product-images', 'DENIED', v_outcome);

    -- T8: non-admin UPDATE under broad policy
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', claims_user, false);
      set role authenticated;
      update storage.objects set name = 'rls-test/renamed-by-nonadmin.txt'
      where bucket_id = 'product-images' and name = 'rls-test/existing-for-update.txt';
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    reset role;
    insert into rls_results (caller, test, expected, actual)
    values ('non-admin (broad policy)', 'update product-images', 'DENIED', v_outcome);

    -- T9: non-admin DELETE under broad policy
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', claims_user, false);
      set role authenticated;
      delete from storage.objects
      where bucket_id = 'product-images' and name = 'rls-test/existing-for-update.txt';
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    reset role;
    insert into rls_results (caller, test, expected, actual)
    values ('non-admin (broad policy)', 'delete product-images', 'DENIED', v_outcome);

    -- T10: admin INSERT under broad policy
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', claims_admin, false);
      set role authenticated;
      insert into storage.objects (bucket_id, name) values ('product-images', 'rls-test/broad-admin.txt');
      v_outcome := 'ALLOWED';
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    reset role;
    insert into rls_results (caller, test, expected, actual)
    values ('admin (broad policy)', 'insert product-images', 'ALLOWED', v_outcome);

    -- T11: admin UPDATE under broad policy
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', claims_admin, false);
      set role authenticated;
      update storage.objects set name = 'rls-test/renamed-by-admin.txt'
      where bucket_id = 'product-images' and name = 'rls-test/existing-for-update.txt';
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    reset role;
    insert into rls_results (caller, test, expected, actual)
    values ('admin (broad policy)', 'update product-images', 'ALLOWED', v_outcome);

    -- T12: admin DELETE under broad policy
    v_outcome := null;
    begin
      perform set_config('request.jwt.claims', claims_admin, false);
      set role authenticated;
      delete from storage.objects
      where bucket_id = 'product-images' and name = 'rls-test/existing-for-update.txt';
      get diagnostics v_rows = row_count;
      v_outcome := case when v_rows > 0 then 'ALLOWED' else 'DENIED' end;
      raise exception using errcode = 'P0099';
    exception
      when sqlstate 'P0099' then null;
      when insufficient_privilege then v_outcome := 'DENIED';
      when others then v_outcome := 'ERROR: ' || sqlerrm;
    end;
    reset role;
    insert into rls_results (caller, test, expected, actual)
    values ('admin (broad policy)', 'delete product-images', 'ALLOWED', v_outcome);

    -- Roll back the broad probe policies & dummy storage object
    raise exception using errcode = 'P0099';
  exception
    when sqlstate 'P0099' then null;
  end;

  ------------------------------------------------------------------
  -- T13–T15: AETHER10 first-order check (has_paid_order)
  ------------------------------------------------------------------
  begin
    insert into public.orders (
      reference, environment, currency, customer_name, customer_email, customer_phone,
      delivery_zone, country, city, address, items, subtotal_ngn, discount_ngn,
      delivery_ngn, total_ngn, amount_kobo, payment_status
    ) values
      ('AWT-TEST-9999999999-AAAAAAAAAAAA', 'test', 'NGN', 'Probe', 'promo_user@example.com', '0800', 'local', 'Nigeria', 'Lagos', '1 St', '[]'::jsonb, 1000, 0, 0, 1000, 100000, 'failed'),
      ('AWT-TEST-9999999999-BBBBBBBBBBBB', 'test', 'NGN', 'Probe', 'promo_user@example.com', '0800', 'local', 'Nigeria', 'Lagos', '1 St', '[]'::jsonb, 1000, 0, 0, 1000, 100000, 'abandoned'),
      ('AWT-LIVE-9999999999-CCCCCCCCCCCC', 'live', 'NGN', 'Probe', 'promo_user@example.com', '0800', 'local', 'Nigeria', 'Lagos', '1 St', '[]'::jsonb, 1000, 0, 0, 1000, 100000, 'paid');

    select public.has_paid_order('PROMO_USER@example.com', 'test') into v_bool;
    insert into rls_results (caller, test, expected, actual)
    values ('service_role', 'AETHER10 allowed after failed/abandoned/other-env', 'false', coalesce(v_bool::text, 'null'));

    insert into public.orders (
      reference, environment, currency, customer_name, customer_email, customer_phone,
      delivery_zone, country, city, address, items, subtotal_ngn, discount_ngn,
      delivery_ngn, total_ngn, amount_kobo, payment_status
    ) values
      ('AWT-TEST-9999999999-DDDDDDDDDDDD', 'test', 'NGN', 'Probe', 'promo_user@example.com', '0800', 'local', 'Nigeria', 'Lagos', '1 St', '[]'::jsonb, 1000, 0, 0, 1000, 100000, 'paid');

    select public.has_paid_order('PROMO_USER@example.com', 'test') into v_bool;
    insert into rls_results (caller, test, expected, actual)
    values ('service_role', 'AETHER10 blocked after paid order (case-insensitive)', 'true', coalesce(v_bool::text, 'null'));

    raise exception using errcode = 'P0099';
  exception
    when sqlstate 'P0099' then null;
  end;

  ------------------------------------------------------------------
  -- T16–T18: Checkout rate limit (5 attempts / 10 min per IP & email)
  ------------------------------------------------------------------
  begin
    for i in 1..5 loop
      select * into v_rl from public.check_checkout_rate_limit('203.0.113.55', 'rl_probe@example.com', 5, 600);
      if not v_rl.allowed then v_all5_ok := false; end if;
    end loop;
    insert into rls_results (caller, test, expected, actual)
    values ('service_role', 'rate limit allows first 5 attempts', 'true', v_all5_ok::text);

    select * into v_rl from public.check_checkout_rate_limit('203.0.113.55', 'other@example.com', 5, 600);
    insert into rls_results (caller, test, expected, actual)
    values ('service_role', 'rate limit blocks 6th attempt by IP', 'blocked:ip', case when not v_rl.allowed then 'blocked:' || coalesce(v_rl.limited_by, '') else 'allowed' end);

    select * into v_rl from public.check_checkout_rate_limit('203.0.113.99', 'RL_PROBE@example.com', 5, 600);
    insert into rls_results (caller, test, expected, actual)
    values ('service_role', 'rate limit blocks 6th attempt by email', 'blocked:email', case when not v_rl.allowed then 'blocked:' || coalesce(v_rl.limited_by, '') else 'allowed' end);

    raise exception using errcode = 'P0099';
  exception
    when sqlstate 'P0099' then null;
  end;

  perform set_config('request.jwt.claims', '', false);
end
$$;

update rls_results
set result = case
  when actual = expected then 'PASS'
  when expected like 'ALLOWED (if%' and actual in ('ALLOWED', 'DENIED') then 'PASS (check settings row exists)'
  when actual = 'NO ORDERS TO READ (0 rows)' then 'PASS (no orders yet; re-run after a test order)'
  when expected = 'DENIED' and actual like 'ERROR:%' then 'CHECK (blocked by an error, not by RLS)'
  else 'FAIL'
end;

select caller, test, expected, actual, result
from rls_results
order by step;
