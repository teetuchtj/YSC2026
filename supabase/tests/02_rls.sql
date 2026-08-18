\set ON_ERROR_STOP on
insert into auth.users (id, email) values
  ('22222222-2222-2222-2222-222222222222','user2@example.com'),
  ('33333333-3333-3333-3333-333333333333','user3@example.com')
  on conflict do nothing;

-- ---- user2 creates a site ----
begin;
  set local role authenticated;
  set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
  insert into public.sites (name, location) values ('ไซต์ A ของ user2','ชลบุรี');
  select 'trigger' as check, count(*) as members from public.site_members
    where user_id = '22222222-2222-2222-2222-222222222222';
  select 'alert_settings auto' as check, count(*) from public.alert_settings;
  select 'user2 sees sites' as check, count(*) from public.sites;
  insert into public.materials (site_id, name, unit, qty_on_hand, reorder_point, usage_rate_per_day, unit_price)
    select id, 'ปูน user2', 'ถุง', 10, 50, 2, 100 from public.sites where name = 'ไซต์ A ของ user2';
commit;

-- ---- user3 must NOT see user2's site ----
begin;
  set local role authenticated;
  set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
  select 'user3 sees sites' as check, count(*) from public.sites;
  select 'user3 sees materials' as check, count(*) from public.materials;
  select 'user3 sees material_status' as check, count(*) from public.material_status;
  select 'user3 sees POs' as check, count(*) from public.purchase_orders;
commit;

-- ---- user3 cannot write into user2's site ----
begin;
  set local role authenticated;
  set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
  savepoint sp;
  do $$
  declare v_site uuid;
  begin
    select id into v_site from public.sites where name = 'ไซต์ A ของ user2';
    if v_site is null then
      -- invisible under RLS, which is itself the proof
      raise notice 'PASS: user3 cannot even see the site row';
      return;
    end if;
    insert into public.materials (site_id, name) values (v_site, 'แอบเพิ่ม');
    raise exception 'FAIL: user3 managed to insert';
  exception when insufficient_privilege then
    raise notice 'PASS: insert blocked by RLS';
  end $$;
rollback;

-- ---- viewer role can read but not write ----
begin;
  set local role postgres;
  insert into public.site_members (site_id, user_id, role)
    select id, '33333333-3333-3333-3333-333333333333', 'viewer'
      from public.sites where name = 'ไซต์ A ของ user2';
commit;

begin;
  set local role authenticated;
  set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
  select 'viewer sees materials' as check, count(*) from public.materials;
  savepoint sp2;
  do $$
  declare v_site uuid;
  begin
    select id into v_site from public.sites where name = 'ไซต์ A ของ user2';
    insert into public.materials (site_id, name) values (v_site, 'viewer พยายามเขียน');
    raise exception 'FAIL: viewer managed to insert';
  exception when insufficient_privilege then
    raise notice 'PASS: viewer write blocked by RLS';
  end $$;
rollback;
