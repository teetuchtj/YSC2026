\set ON_ERROR_STOP on
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111','a@example.com')
  on conflict do nothing;
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.sites (name, location) values ('โครงการบ้านสวนพระราม 2','สมุทรปราการ');
select 'site+member+alert_settings' as step,
       (select count(*) from public.sites) as sites,
       (select count(*) from public.site_members) as members,
       (select count(*) from public.alert_settings) as settings;

\gset
select id as sid from public.sites limit 1 \gset

select 'import' as step, public.import_materials(:'sid'::uuid, $json$[
  {"name":"ปูนซีเมนต์ปอร์ตแลนด์","unit":"ถุง","qty_on_hand":120,"reorder_point":200,"usage_rate_per_day":15,"unit_price":135,"supplier_name":"ทีพีไอ โพลีน","lead_time_days":5,"min_order_qty":50},
  {"name":"เหล็กเส้นกลม RB9","unit":"เส้น","qty_on_hand":800,"reorder_point":300,"usage_rate_per_day":20,"unit_price":98.5,"supplier_name":"ทาทา สตีล"},
  {"name":"ทรายหยาบ","unit":"คิว","qty_on_hand":18,"reorder_point":15,"usage_rate_per_day":2.5,"unit_price":520,"supplier_name":"ทีพีไอ โพลีน"},
  {"name":"อิฐมอญ","unit":"ก้อน","qty_on_hand":0,"reorder_point":5000,"usage_rate_per_day":400,"unit_price":2.4},
  {"name":"ปูนซีเมนต์ปอร์ตแลนด์","unit":"ถุง","qty_on_hand":140,"reorder_point":200,"usage_rate_per_day":15,"unit_price":138,"supplier_name":"ทีพีไอ โพลีน"}
]$json$::jsonb, 'upsert') as result;

select name, unit, qty_on_hand, reorder_point, status, days_to_stockout, suggested_order_qty, stock_value, supplier_name
  from public.material_status order by name;

select * from public.site_summary;

-- PO flow
select id as mid from public.materials where name = 'ปูนซีเมนต์ปอร์ตแลนด์' \gset
insert into public.purchase_orders (site_id, material_id, qty_ordered, unit_price, expected_date)
  values (:'sid'::uuid, :'mid'::uuid, 200, 138, current_date + 5);
select po_number, status, qty_ordered from public.purchase_orders;
select 'open po reflected' as step, name, qty_on_hand, open_po_qty, suggested_order_qty
  from public.material_status where id = :'mid'::uuid;

select 'receive' as step, (public.receive_purchase_order((select id from public.purchase_orders limit 1))).status;
select 'after receive' as step, name, qty_on_hand, open_po_qty, status from public.material_status where id = :'mid'::uuid;

-- usage logs + recalc
select public.log_material_usage(:'mid'::uuid, 12, current_date - 1) is not null as logged;
insert into public.usage_logs (site_id, material_id, qty_used, date)
  select :'sid'::uuid, :'mid'::uuid, 18, current_date - g from generate_series(2,10) g;
select 'recalc' as step, public.recalc_usage_rates(:'sid'::uuid, 30) as updated;
select name, usage_rate_per_day, observed_usage_rate_30d, used_last_30d, days_to_stockout
  from public.material_status where id = :'mid'::uuid;

select 'reorder_candidates' as step, name, status, suggested_order_qty from public.reorder_candidates(:'sid'::uuid);
