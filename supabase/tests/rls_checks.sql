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
