-- =====================================================================
-- 0003 — Row Level Security
--   ทุกตารางเข้าถึงได้เฉพาะสมาชิกของไซต์งานนั้น (site_members)
-- =====================================================================

create or replace function public.is_site_owner(p_site_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.site_members m
     where m.site_id = p_site_id
       and m.user_id = auth.uid()
       and m.role = 'owner'
  );
$$;

alter table public.sites            enable row level security;
alter table public.site_members     enable row level security;
alter table public.suppliers        enable row level security;
alter table public.materials        enable row level security;
alter table public.purchase_orders  enable row level security;
alter table public.usage_logs       enable row level security;
alter table public.alert_settings   enable row level security;
alter table public.alert_logs       enable row level security;

-- ---------------------------------------------------------------------
-- sites
-- ---------------------------------------------------------------------
drop policy if exists sites_select on public.sites;
create policy sites_select on public.sites
  for select to authenticated
  using (public.is_site_member(id));

drop policy if exists sites_insert on public.sites;
create policy sites_insert on public.sites
  for insert to authenticated
  with check (auth.uid() is not null);

drop policy if exists sites_update on public.sites;
create policy sites_update on public.sites
  for update to authenticated
  using (public.can_edit_site(id))
  with check (public.can_edit_site(id));

drop policy if exists sites_delete on public.sites;
create policy sites_delete on public.sites
  for delete to authenticated
  using (public.is_site_owner(id));

-- ---------------------------------------------------------------------
-- site_members
-- ---------------------------------------------------------------------
drop policy if exists site_members_select on public.site_members;
create policy site_members_select on public.site_members
  for select to authenticated
  using (public.is_site_member(site_id));

drop policy if exists site_members_write on public.site_members;
create policy site_members_write on public.site_members
  for all to authenticated
  using (public.is_site_owner(site_id))
  with check (public.is_site_owner(site_id));

-- ---------------------------------------------------------------------
-- generic site-scoped tables
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['suppliers', 'materials', 'purchase_orders', 'usage_logs', 'alert_settings']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_site_member(site_id))',
      t || '_select', t);

    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (public.can_edit_site(site_id)) with check (public.can_edit_site(site_id))',
      t || '_write', t);
  end loop;
end $$;

-- alert_logs เป็นข้อมูลที่ระบบเขียน (service role) — ผู้ใช้อ่านได้อย่างเดียว
drop policy if exists alert_logs_select on public.alert_logs;
create policy alert_logs_select on public.alert_logs
  for select to authenticated
  using (public.is_site_member(site_id));

-- ---------------------------------------------------------------------
-- grants
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.sites, public.site_members, public.suppliers, public.materials,
  public.purchase_orders, public.usage_logs, public.alert_settings
  to authenticated;
grant select on public.alert_logs, public.material_status, public.site_summary to authenticated;
grant usage on sequence public.po_number_seq to authenticated;

grant execute on function public.is_site_member(uuid)              to authenticated;
grant execute on function public.can_edit_site(uuid)               to authenticated;
grant execute on function public.is_site_owner(uuid)               to authenticated;
grant execute on function public.receive_purchase_order(uuid, numeric) to authenticated;
grant execute on function public.log_material_usage(uuid, numeric, date, text) to authenticated;
grant execute on function public.recalc_usage_rates(uuid, integer) to authenticated;
grant execute on function public.import_materials(uuid, jsonb, text) to authenticated;
grant execute on function public.reorder_candidates(uuid)          to authenticated;
