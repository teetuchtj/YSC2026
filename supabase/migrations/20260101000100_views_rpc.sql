-- =====================================================================
-- 0002 — derived view + business logic (RPC)
-- =====================================================================

-- ---------------------------------------------------------------------
-- material_status
--   จำนวนวันที่จะหมด = คงเหลือ / อัตราการใช้ต่อวัน
--   สถานะ  ok = ปกติ, low = ใกล้หมด, critical = วิกฤต (ถึง/ต่ำกว่าจุดสั่งซื้อ)
--   security_invoker => RLS ของตารางต้นทางยังคงถูกบังคับใช้
-- ---------------------------------------------------------------------
create or replace view public.material_status
with (security_invoker = true) as
select
  m.id,
  m.site_id,
  m.code,
  m.name,
  m.unit,
  m.category,
  m.qty_on_hand,
  m.reorder_point,
  m.usage_rate_per_day,
  m.unit_price,
  m.lead_time_days,
  m.min_order_qty,
  m.supplier_id,
  m.note,
  m.created_at,
  m.updated_at,
  s.name  as supplier_name,
  s.email as supplier_email,

  case
    when m.usage_rate_per_day > 0
      then round(m.qty_on_hand / m.usage_rate_per_day, 1)
    else null
  end as days_to_stockout,

  round(m.qty_on_hand * m.unit_price, 2) as stock_value,

  case
    when m.qty_on_hand <= m.reorder_point then 'critical'
    when m.reorder_point > 0 and m.qty_on_hand <= m.reorder_point * 1.25 then 'low'
    when m.usage_rate_per_day > 0
         and (m.qty_on_hand / m.usage_rate_per_day) <= greatest(m.lead_time_days, 1) then 'low'
    else 'ok'
  end as status,

  -- จำนวนแนะนำให้สั่ง: เติมให้ถึงระดับปลอดภัย (จุดสั่งซื้อ + ใช้ระหว่างรอของ)
  -- หักจำนวนที่มี PO ค้างอยู่แล้ว และไม่ต่ำกว่าขั้นต่ำการสั่ง
  case
    when m.qty_on_hand + coalesce(po.open_qty, 0)
         >= m.reorder_point + m.usage_rate_per_day * m.lead_time_days then 0
    else greatest(
      ceil(
        (m.reorder_point + m.usage_rate_per_day * m.lead_time_days)
        - m.qty_on_hand - coalesce(po.open_qty, 0)
      ),
      m.min_order_qty
    )
  end as suggested_order_qty,

  coalesce(po.open_qty, 0)  as open_po_qty,
  coalesce(po.open_count, 0) as open_po_count,
  coalesce(u.used_30d, 0)   as used_last_30d,
  case
    when coalesce(u.used_30d, 0) > 0 then round(u.used_30d / 30.0, 3)
    else null
  end as observed_usage_rate_30d
from public.materials m
left join public.suppliers s on s.id = m.supplier_id
left join lateral (
  select sum(p.qty_ordered) as open_qty, count(*) as open_count
    from public.purchase_orders p
   where p.material_id = m.id
     and p.status in ('pending', 'ordered')
) po on true
left join lateral (
  select sum(l.qty_used) as used_30d
    from public.usage_logs l
   where l.material_id = m.id
     and l.date >= current_date - 30
) u on true;

-- ---------------------------------------------------------------------
-- site_summary — ตัวเลขสรุปสำหรับ Dashboard
-- ---------------------------------------------------------------------
create or replace view public.site_summary
with (security_invoker = true) as
select
  ms.site_id,
  count(*)::int                                              as material_count,
  coalesce(sum(ms.stock_value), 0)                           as total_stock_value,
  count(*) filter (where ms.status = 'critical')::int        as critical_count,
  count(*) filter (where ms.status = 'low')::int             as low_count,
  count(*) filter (where ms.status = 'ok')::int              as ok_count,
  count(*) filter (where ms.suggested_order_qty > 0)::int    as reorder_count,
  coalesce(sum(ms.suggested_order_qty * ms.unit_price), 0)   as suggested_order_value
from public.material_status ms
group by ms.site_id;

-- ---------------------------------------------------------------------
-- receive_purchase_order — รับของเข้าคลัง แล้วบวกยอดคงเหลือ
-- ---------------------------------------------------------------------
create or replace function public.receive_purchase_order(
  p_po_id uuid,
  p_qty_received numeric default null
)
returns public.purchase_orders
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_po  public.purchase_orders;
  v_qty numeric;
begin
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then
    raise exception 'ไม่พบใบสั่งซื้อ (%)', p_po_id using errcode = 'no_data_found';
  end if;
  if v_po.status = 'received' then
    raise exception 'ใบสั่งซื้อนี้รับของเรียบร้อยแล้ว' using errcode = 'check_violation';
  end if;
  if v_po.status = 'cancelled' then
    raise exception 'ใบสั่งซื้อนี้ถูกยกเลิกแล้ว' using errcode = 'check_violation';
  end if;

  v_qty := coalesce(p_qty_received, v_po.qty_ordered);
  if v_qty <= 0 then
    raise exception 'จำนวนที่รับต้องมากกว่า 0' using errcode = 'check_violation';
  end if;

  update public.materials
     set qty_on_hand = qty_on_hand + v_qty
   where id = v_po.material_id;

  update public.purchase_orders
     set status      = 'received',
         qty_ordered = v_qty,
         received_at = now(),
         ordered_at  = coalesce(ordered_at, now())
   where id = p_po_id
  returning * into v_po;

  return v_po;
end;
$$;

-- ---------------------------------------------------------------------
-- log_material_usage — บันทึกการเบิกใช้ แล้วตัดสต๊อก
-- ---------------------------------------------------------------------
create or replace function public.log_material_usage(
  p_material_id uuid,
  p_qty numeric,
  p_date date default current_date,
  p_note text default null
)
returns public.usage_logs
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_material public.materials;
  v_log      public.usage_logs;
begin
  select * into v_material from public.materials where id = p_material_id for update;
  if not found then
    raise exception 'ไม่พบวัสดุ (%)', p_material_id using errcode = 'no_data_found';
  end if;
  if p_qty <= 0 then
    raise exception 'จำนวนที่เบิกต้องมากกว่า 0' using errcode = 'check_violation';
  end if;

  insert into public.usage_logs (site_id, material_id, qty_used, date, note, created_by)
  values (v_material.site_id, p_material_id, p_qty, coalesce(p_date, current_date), p_note, auth.uid())
  returning * into v_log;

  update public.materials
     set qty_on_hand = greatest(qty_on_hand - p_qty, 0)
   where id = p_material_id;

  return v_log;
end;
$$;

-- ---------------------------------------------------------------------
-- recalc_usage_rates — คำนวณอัตราการใช้ต่อวันจากประวัติจริง
-- ---------------------------------------------------------------------
create or replace function public.recalc_usage_rates(
  p_site_id uuid,
  p_window_days integer default 30
)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_updated integer;
begin
  if p_window_days <= 0 then
    raise exception 'ช่วงเวลาต้องมากกว่า 0 วัน' using errcode = 'check_violation';
  end if;

  with agg as (
    select l.material_id,
           round(sum(l.qty_used) / p_window_days::numeric, 3) as rate
      from public.usage_logs l
     where l.site_id = p_site_id
       and l.date >= current_date - p_window_days
     group by l.material_id
  )
  update public.materials m
     set usage_rate_per_day = agg.rate
    from agg
   where m.id = agg.material_id
     and m.site_id = p_site_id
     and m.usage_rate_per_day is distinct from agg.rate;

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

-- ---------------------------------------------------------------------
-- import_materials — นำเข้าจำนวนมากในคำสั่งเดียว (upsert ตามชื่อวัสดุ)
--   p_rows : jsonb array ของ { name, unit, qty_on_hand, reorder_point,
--            usage_rate_per_day, unit_price, supplier_name, code, category,
--            lead_time_days, min_order_qty }
--   p_mode : 'upsert' (อัปเดตของเดิม + เพิ่มใหม่) | 'insert' (ข้ามชื่อซ้ำ)
--            | 'replace' (ลบวัสดุเดิมทั้งไซต์ก่อน)
-- ---------------------------------------------------------------------
create or replace function public.import_materials(
  p_site_id uuid,
  p_rows jsonb,
  p_mode text default 'upsert'
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_inserted integer := 0;
  v_updated  integer := 0;
  v_skipped  integer := 0;
  v_suppliers integer := 0;
begin
  if p_mode not in ('upsert', 'insert', 'replace') then
    raise exception 'โหมดนำเข้าไม่ถูกต้อง: %', p_mode using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'ข้อมูลนำเข้าต้องเป็น array' using errcode = 'check_violation';
  end if;

  drop table if exists _import_rows;
  create temp table _import_rows on commit drop as
  select
    btrim(r ->> 'name')                                as name,
    nullif(btrim(coalesce(r ->> 'code', '')), '')      as code,
    nullif(btrim(coalesce(r ->> 'category', '')), '')  as category,
    coalesce(nullif(btrim(coalesce(r ->> 'unit', '')), ''), 'หน่วย') as unit,
    coalesce((r ->> 'qty_on_hand')::numeric, 0)        as qty_on_hand,
    coalesce((r ->> 'reorder_point')::numeric, 0)      as reorder_point,
    coalesce((r ->> 'usage_rate_per_day')::numeric, 0) as usage_rate_per_day,
    coalesce((r ->> 'unit_price')::numeric, 0)         as unit_price,
    coalesce((r ->> 'lead_time_days')::integer, 7)     as lead_time_days,
    coalesce((r ->> 'min_order_qty')::numeric, 0)      as min_order_qty,
    nullif(btrim(coalesce(r ->> 'supplier_name', '')), '') as supplier_name
  from jsonb_array_elements(p_rows) as r
  where length(btrim(coalesce(r ->> 'name', ''))) > 0;

  -- de-duplicate ภายในไฟล์เดียวกัน (เก็บแถวสุดท้าย)
  delete from _import_rows a
   using _import_rows b
   where lower(a.name) = lower(b.name)
     and a.ctid < b.ctid;

  if p_mode = 'replace' then
    delete from public.materials where site_id = p_site_id;
  end if;

  -- สร้างซัพพลายเออร์ที่ยังไม่มีในระบบ
  with new_suppliers as (
    insert into public.suppliers (site_id, name)
    select distinct p_site_id, i.supplier_name
      from _import_rows i
     where i.supplier_name is not null
    on conflict (site_id, name) do nothing
    returning 1
  )
  select count(*)::int into v_suppliers from new_suppliers;

  with upserted as (
    insert into public.materials as m (
      site_id, name, code, category, unit, qty_on_hand, reorder_point,
      usage_rate_per_day, unit_price, lead_time_days, min_order_qty, supplier_id
    )
    select
      p_site_id, i.name, i.code, i.category, i.unit, i.qty_on_hand, i.reorder_point,
      i.usage_rate_per_day, i.unit_price, i.lead_time_days, i.min_order_qty,
      s.id
    from _import_rows i
    left join public.suppliers s
      on s.site_id = p_site_id and s.name = i.supplier_name
    on conflict (site_id, lower(btrim(name))) do update
      set code               = coalesce(excluded.code, m.code),
          category           = coalesce(excluded.category, m.category),
          unit               = excluded.unit,
          qty_on_hand        = excluded.qty_on_hand,
          reorder_point      = excluded.reorder_point,
          usage_rate_per_day = excluded.usage_rate_per_day,
          unit_price         = excluded.unit_price,
          lead_time_days     = excluded.lead_time_days,
          min_order_qty      = excluded.min_order_qty,
          supplier_id        = coalesce(excluded.supplier_id, m.supplier_id)
      where p_mode = 'upsert' or p_mode = 'replace'
    returning (xmax = 0) as is_insert
  )
  select
    count(*) filter (where is_insert)     ::int,
    count(*) filter (where not is_insert) ::int
    into v_inserted, v_updated
  from upserted;

  select count(*)::int - (v_inserted + v_updated) into v_skipped from _import_rows;

  return jsonb_build_object(
    'inserted', v_inserted,
    'updated',  v_updated,
    'skipped',  greatest(v_skipped, 0),
    'suppliers_created', v_suppliers
  );
end;
$$;

-- ---------------------------------------------------------------------
-- reorder_candidates — รายการที่ต้องสั่งซื้อของไซต์หนึ่ง
-- ---------------------------------------------------------------------
create or replace function public.reorder_candidates(p_site_id uuid)
returns table (
  material_id         uuid,
  name                text,
  unit                text,
  qty_on_hand         numeric,
  reorder_point       numeric,
  days_to_stockout    numeric,
  suggested_order_qty numeric,
  status              text,
  supplier_name       text,
  supplier_email      text
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select ms.id, ms.name, ms.unit, ms.qty_on_hand, ms.reorder_point,
         ms.days_to_stockout, ms.suggested_order_qty, ms.status,
         ms.supplier_name, ms.supplier_email
    from public.material_status ms
   where ms.site_id = p_site_id
     and ms.status in ('critical', 'low')
   order by
     case ms.status when 'critical' then 0 else 1 end,
     ms.days_to_stockout nulls last,
     ms.name;
$$;
