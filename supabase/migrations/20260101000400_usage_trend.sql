-- =====================================================================
-- 0005 — แนวโน้มการใช้วัสดุย้อนหลัง (สำหรับกราฟบน Dashboard)
--
-- คืนค่าทุกวันในช่วงที่ขอ รวมวันที่ไม่มีการเบิก (qty = 0)
-- เพื่อให้เส้นกราฟไม่ขาดช่วง
--
-- มูลค่าการใช้ = จำนวนที่เบิก x ราคาต่อหน่วยปัจจุบัน  ทำให้รวมข้าม
-- วัสดุที่หน่วยนับต่างกัน (ถุง/เส้น/คิว) ได้อย่างมีความหมาย
-- =====================================================================
create or replace function public.usage_trend(
  p_site_id uuid,
  p_days integer default 30
)
returns table (
  date        date,
  qty_used    numeric,
  usage_value numeric,
  entries     integer
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    d.day::date                              as date,
    coalesce(sum(l.qty_used), 0)             as qty_used,
    coalesce(sum(l.qty_used * m.unit_price), 0) as usage_value,
    count(l.id)::int                         as entries
  from generate_series(
         current_date - (greatest(p_days, 1) - 1),
         current_date,
         interval '1 day'
       ) as d(day)
  left join public.usage_logs l
    on l.date = d.day::date
   and l.site_id = p_site_id
  left join public.materials m
    on m.id = l.material_id
  group by d.day
  order by d.day;
$$;

grant execute on function public.usage_trend(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------
-- มูลค่าสต๊อกแยกตามหมวดหมู่ (สำหรับกราฟสัดส่วนมูลค่า)
-- ---------------------------------------------------------------------
create or replace function public.stock_value_by_category(p_site_id uuid)
returns table (
  category       text,
  stock_value    numeric,
  material_count integer
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    coalesce(nullif(btrim(ms.category), ''), 'ไม่ระบุหมวดหมู่') as category,
    sum(ms.stock_value)                                        as stock_value,
    count(*)::int                                              as material_count
  from public.material_status ms
  where ms.site_id = p_site_id
  group by 1
  having sum(ms.stock_value) > 0
  order by 2 desc;
$$;

grant execute on function public.stock_value_by_category(uuid) to authenticated;
