-- =====================================================================
-- Construction Material Stock & Reorder System
-- 0001 — core schema, helpers, views, RLS
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
do $$ begin
  create type public.po_status as enum ('pending', 'ordered', 'received', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.site_role as enum ('owner', 'editor', 'viewer');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- sites — one row per construction project / จัดเก็บสต๊อกแยกตามไซต์งาน
-- ---------------------------------------------------------------------
create table if not exists public.sites (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) > 0),
  location    text,
  code        text,
  is_active   boolean not null default true,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger sites_set_updated_at
  before update on public.sites
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- site_members — who may see/edit a site
-- ---------------------------------------------------------------------
create table if not exists public.site_members (
  site_id     uuid not null references public.sites (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.site_role not null default 'editor',
  created_at  timestamptz not null default now(),
  primary key (site_id, user_id)
);

create index if not exists site_members_user_idx on public.site_members (user_id);

-- Membership check used by every RLS policy.  SECURITY DEFINER so that the
-- policy on site_members itself does not recurse.
create or replace function public.is_site_member(p_site_id uuid)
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
  );
$$;

create or replace function public.can_edit_site(p_site_id uuid)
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
       and m.role in ('owner', 'editor')
  );
$$;

-- Creator of a site automatically becomes its owner.
create or replace function public.handle_new_site()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    insert into public.site_members (site_id, user_id, role)
    values (new.id, auth.uid(), 'owner')
    on conflict do nothing;

    insert into public.alert_settings (site_id)
    values (new.id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- suppliers
-- ---------------------------------------------------------------------
create table if not exists public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  site_id     uuid not null references public.sites (id) on delete cascade,
  name        text not null check (length(btrim(name)) > 0),
  contact     text,
  email       text,
  phone       text,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (site_id, name)
);

create index if not exists suppliers_site_idx on public.suppliers (site_id);

create trigger suppliers_set_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- materials
-- ---------------------------------------------------------------------
create table if not exists public.materials (
  id                  uuid primary key default gen_random_uuid(),
  site_id             uuid not null references public.sites (id) on delete cascade,
  code                text,
  name                text not null check (length(btrim(name)) > 0),
  unit                text not null default 'หน่วย',
  category            text,
  qty_on_hand         numeric(14, 3) not null default 0 check (qty_on_hand >= 0),
  reorder_point       numeric(14, 3) not null default 0 check (reorder_point >= 0),
  usage_rate_per_day  numeric(14, 3) not null default 0 check (usage_rate_per_day >= 0),
  unit_price          numeric(14, 2) not null default 0 check (unit_price >= 0),
  lead_time_days      integer not null default 7 check (lead_time_days >= 0),
  min_order_qty       numeric(14, 3) not null default 0 check (min_order_qty >= 0),
  supplier_id         uuid references public.suppliers (id) on delete set null,
  note                text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists materials_site_idx     on public.materials (site_id);
create index if not exists materials_supplier_idx on public.materials (supplier_id);
create unique index if not exists materials_site_name_uniq
  on public.materials (site_id, lower(btrim(name)));

create trigger materials_set_updated_at
  before update on public.materials
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- purchase_orders — ใบขอซื้อ / PO อย่างง่าย
-- ---------------------------------------------------------------------
create sequence if not exists public.po_number_seq;

create table if not exists public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  site_id       uuid not null references public.sites (id) on delete cascade,
  po_number     text not null default ('PO-' || to_char(now(), 'YYMM') || '-' ||
                     lpad(nextval('public.po_number_seq')::text, 5, '0')),
  material_id   uuid not null references public.materials (id) on delete cascade,
  supplier_id   uuid references public.suppliers (id) on delete set null,
  qty_ordered   numeric(14, 3) not null check (qty_ordered > 0),
  unit_price    numeric(14, 2) not null default 0 check (unit_price >= 0),
  status        public.po_status not null default 'pending',
  expected_date date,
  ordered_at    timestamptz,
  received_at   timestamptz,
  note          text,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (site_id, po_number)
);

create index if not exists po_site_idx     on public.purchase_orders (site_id, created_at desc);
create index if not exists po_material_idx on public.purchase_orders (material_id);
create index if not exists po_status_idx   on public.purchase_orders (site_id, status);

create trigger purchase_orders_set_updated_at
  before update on public.purchase_orders
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- usage_logs — ประวัติการเบิกใช้จริง (ใช้คำนวณ usage rate ย้อนหลัง)
-- ---------------------------------------------------------------------
create table if not exists public.usage_logs (
  id          uuid primary key default gen_random_uuid(),
  site_id     uuid not null references public.sites (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  qty_used    numeric(14, 3) not null check (qty_used >= 0),
  date        date not null default current_date,
  note        text,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists usage_logs_material_date_idx on public.usage_logs (material_id, date desc);
create index if not exists usage_logs_site_date_idx     on public.usage_logs (site_id, date desc);

-- ---------------------------------------------------------------------
-- alert_settings / alert_logs — ตั้งค่าแจ้งเตือนอีเมล
-- ---------------------------------------------------------------------
create table if not exists public.alert_settings (
  site_id           uuid primary key references public.sites (id) on delete cascade,
  enabled           boolean not null default false,
  recipient_emails  text[] not null default '{}',
  -- 'reorder_point' = แจ้งเมื่อคงเหลือ <= จุดสั่งซื้อ
  -- 'days'          = แจ้งเมื่อจำนวนวันที่จะหมด <= days_threshold
  trigger_mode      text not null default 'reorder_point'
                      check (trigger_mode in ('reorder_point', 'days', 'both')),
  days_threshold    integer not null default 7 check (days_threshold >= 0),
  cooldown_hours    integer not null default 24 check (cooldown_hours >= 0),
  last_sent_at      timestamptz,
  updated_at        timestamptz not null default now()
);

create trigger alert_settings_set_updated_at
  before update on public.alert_settings
  for each row execute function public.set_updated_at();

create table if not exists public.alert_logs (
  id              uuid primary key default gen_random_uuid(),
  site_id         uuid not null references public.sites (id) on delete cascade,
  sent_at         timestamptz not null default now(),
  recipients      text[] not null default '{}',
  material_count  integer not null default 0,
  status          text not null default 'sent',
  error           text,
  payload         jsonb
);

create index if not exists alert_logs_site_idx on public.alert_logs (site_id, sent_at desc);

-- site trigger must come after alert_settings exists
create trigger sites_after_insert
  after insert on public.sites
  for each row execute function public.handle_new_site();
