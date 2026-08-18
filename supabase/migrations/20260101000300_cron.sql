-- =====================================================================
-- 0004 — ตั้งเวลาเรียก Edge Function "reorder-alerts" อัตโนมัติทุกวัน
--
-- ต้องรัน migration นี้ "หลัง" deploy edge function แล้ว และหลังจาก
-- บันทึกค่าใน Vault ตามด้านล่างเรียบร้อย  (Dashboard → SQL Editor)
--
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<service-role-key>',                'service_role_key');
--   select vault.create_secret('<ค่าเดียวกับ ALERT_CRON_SECRET>',    'alert_cron_secret');
--
-- ถ้าไม่ต้องการใช้ pg_cron สามารถใช้ Supabase Scheduled Functions แทนได้
-- =====================================================================

create extension if not exists pg_cron  with schema extensions;
create extension if not exists pg_net   with schema extensions;

create or replace function public.trigger_reorder_alerts()
returns bigint
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_url     text;
  v_key     text;
  v_secret  text;
  v_request bigint;
begin
  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_key    from vault.decrypted_secrets where name = 'service_role_key';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'alert_cron_secret';

  if v_url is null or v_key is null then
    raise exception 'ยังไม่ได้บันทึก project_url / service_role_key ใน Vault';
  end if;

  select net.http_post(
    url     := v_url || '/functions/v1/reorder-alerts',
    headers := jsonb_build_object(
                 'Content-Type',   'application/json',
                 'Authorization',  'Bearer ' || v_key,
                 'x-cron-secret',  coalesce(v_secret, '')
               ),
    body    := jsonb_build_object('source', 'pg_cron'),
    timeout_milliseconds := 20000
  ) into v_request;

  return v_request;
end;
$$;

revoke execute on function public.trigger_reorder_alerts() from public, anon, authenticated;

-- ทุกวันเวลา 08:00 น. เวลาไทย (= 01:00 UTC)
select cron.unschedule('reorder-alerts-daily')
 where exists (select 1 from cron.job where jobname = 'reorder-alerts-daily');

select cron.schedule(
  'reorder-alerts-daily',
  '0 1 * * *',
  $cron$ select public.trigger_reorder_alerts(); $cron$
);
