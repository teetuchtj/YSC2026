// =====================================================================
// reorder-alerts — Supabase Edge Function
//
// ตรวจสอบวัสดุทุกไซต์งานที่เปิดการแจ้งเตือน แล้วส่งอีเมลสรุปรายการ
// ที่ถึงจุดสั่งซื้อ  เรียกใช้ผ่าน cron (pg_cron + pg_net) หรือ
// Supabase Scheduled Functions
//
//   supabase functions deploy reorder-alerts
//   supabase secrets set RESEND_API_KEY=... ALERT_FROM_EMAIL="Stock <no-reply@example.com>"
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { sendEmail } from "../_shared/email.ts";

type ReorderRow = {
  material_id: string;
  name: string;
  unit: string;
  qty_on_hand: number;
  reorder_point: number;
  days_to_stockout: number | null;
  suggested_order_qty: number;
  status: "critical" | "low";
  supplier_name: string | null;
  supplier_email: string | null;
};

type AlertSetting = {
  site_id: string;
  enabled: boolean;
  recipient_emails: string[];
  trigger_mode: "reorder_point" | "days" | "both";
  days_threshold: number;
  cooldown_hours: number;
  last_sent_at: string | null;
  sites: { name: string; location: string | null } | null;
};

const num = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined
    ? "-"
    : new Intl.NumberFormat("th-TH", { maximumFractionDigits: digits }).format(v);

function keep(row: ReorderRow, setting: AlertSetting): boolean {
  const byPoint = row.qty_on_hand <= row.reorder_point;
  const byDays =
    row.days_to_stockout !== null && row.days_to_stockout <= setting.days_threshold;
  switch (setting.trigger_mode) {
    case "reorder_point":
      return byPoint;
    case "days":
      return byDays;
    default:
      return byPoint || byDays;
  }
}

function buildHtml(siteName: string, siteLocation: string | null, rows: ReorderRow[], appUrl: string) {
  const body = rows
    .map((r) => {
      const badge =
        r.status === "critical"
          ? '<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:9999px;font-size:12px">วิกฤต</span>'
          : '<span style="background:#fef3c7;color:#b45309;padding:2px 8px;border-radius:9999px;font-size:12px">ใกล้หมด</span>';
      return `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb">
          <div style="font-weight:600;color:#111827">${escapeHtml(r.name)}</div>
          <div style="color:#6b7280;font-size:12px">${escapeHtml(r.supplier_name ?? "ยังไม่ระบุซัพพลายเออร์")}</div>
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap">
          ${num(r.qty_on_hand)} ${escapeHtml(r.unit)}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap">
          ${num(r.reorder_point)}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap">
          ${r.days_to_stockout === null ? "-" : `${num(r.days_to_stockout, 1)} วัน`}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap;font-weight:600">
          ${num(r.suggested_order_qty)} ${escapeHtml(r.unit)}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:center">${badge}</td>
      </tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="th"><body style="margin:0;background:#f3f4f6;font-family:'Noto Sans Thai',Tahoma,sans-serif">
  <div style="max-width:720px;margin:0 auto;padding:24px">
    <div style="background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px">
        <div style="font-size:18px;font-weight:700">แจ้งเตือนสั่งซื้อวัสดุ</div>
        <div style="font-size:13px;opacity:.8;margin-top:4px">
          ${escapeHtml(siteName)}${siteLocation ? " · " + escapeHtml(siteLocation) : ""}
        </div>
      </div>
      <div style="padding:20px 24px">
        <p style="margin:0 0 16px;color:#374151;font-size:14px">
          พบวัสดุ <strong>${rows.length}</strong> รายการที่ถึงจุดสั่งซื้อหรือใกล้หมด กรุณาตรวจสอบและออกใบสั่งซื้อ
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="background:#f9fafb;color:#6b7280;text-align:left">
              <th style="padding:8px 12px">วัสดุ</th>
              <th style="padding:8px 12px;text-align:right">คงเหลือ</th>
              <th style="padding:8px 12px;text-align:right">จุดสั่งซื้อ</th>
              <th style="padding:8px 12px;text-align:right">จะหมดใน</th>
              <th style="padding:8px 12px;text-align:right">แนะนำสั่ง</th>
              <th style="padding:8px 12px;text-align:center">สถานะ</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
        ${
          appUrl
            ? `<p style="margin:24px 0 0">
                 <a href="${appUrl}/purchase-orders" style="background:#0f172a;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:14px;display:inline-block">
                   เปิดระบบเพื่อสั่งซื้อ
                 </a>
               </p>`
            : ""
        }
      </div>
    </div>
    <p style="color:#9ca3af;font-size:12px;text-align:center;margin-top:16px">
      อีเมลนี้ส่งอัตโนมัติจากระบบจัดการสต๊อกวัสดุก่อสร้าง
    </p>
  </div>
</body></html>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json({ error: "ไม่พบค่า SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY" }, 500);
  }

  // ป้องกันการเรียกจากภายนอก: ต้องส่ง header x-cron-secret ให้ตรงกับ ALERT_CRON_SECRET
  const cronSecret = Deno.env.get("ALERT_CRON_SECRET");
  if (cronSecret && req.headers.get("x-cron-secret") !== cronSecret) {
    return json({ error: "unauthorized" }, 401);
  }

  const appUrl = Deno.env.get("APP_URL") ?? "";
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: { site_id?: string; force?: boolean } = {};
  try {
    if (req.method === "POST") body = await req.json();
  } catch {
    body = {};
  }

  let query = admin
    .from("alert_settings")
    .select("site_id, enabled, recipient_emails, trigger_mode, days_threshold, cooldown_hours, last_sent_at, sites(name, location)")
    .eq("enabled", true);
  if (body.site_id) query = query.eq("site_id", body.site_id);

  const { data: settings, error } = await query;
  if (error) return json({ error: error.message }, 500);

  const results: unknown[] = [];

  for (const raw of (settings ?? []) as unknown as AlertSetting[]) {
    const setting = raw;
    const site = Array.isArray(setting.sites) ? setting.sites[0] : setting.sites;

    if (!setting.recipient_emails?.length) {
      results.push({ site_id: setting.site_id, skipped: "ไม่มีผู้รับอีเมล" });
      continue;
    }

    if (!body.force && setting.last_sent_at && setting.cooldown_hours > 0) {
      const elapsedH = (Date.now() - new Date(setting.last_sent_at).getTime()) / 3_600_000;
      if (elapsedH < setting.cooldown_hours) {
        results.push({ site_id: setting.site_id, skipped: "อยู่ในช่วง cooldown" });
        continue;
      }
    }

    const { data: candidates, error: rpcError } = await admin.rpc("reorder_candidates", {
      p_site_id: setting.site_id,
    });
    if (rpcError) {
      results.push({ site_id: setting.site_id, error: rpcError.message });
      continue;
    }

    const rows = ((candidates ?? []) as ReorderRow[]).filter((r) => keep(r, setting));
    if (rows.length === 0) {
      results.push({ site_id: setting.site_id, skipped: "ไม่มีรายการที่ต้องแจ้งเตือน" });
      continue;
    }

    const siteName = site?.name ?? "ไซต์งาน";
    const subject = `[แจ้งเตือนสั่งซื้อ] ${siteName} — วัสดุ ${rows.length} รายการถึงจุดสั่งซื้อ`;

    try {
      await sendEmail({
        to: setting.recipient_emails,
        subject,
        html: buildHtml(siteName, site?.location ?? null, rows, appUrl),
      });

      await admin
        .from("alert_settings")
        .update({ last_sent_at: new Date().toISOString() })
        .eq("site_id", setting.site_id);

      await admin.from("alert_logs").insert({
        site_id: setting.site_id,
        recipients: setting.recipient_emails,
        material_count: rows.length,
        status: "sent",
        payload: rows,
      });

      results.push({ site_id: setting.site_id, sent: rows.length });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await admin.from("alert_logs").insert({
        site_id: setting.site_id,
        recipients: setting.recipient_emails,
        material_count: rows.length,
        status: "failed",
        error: message,
      });
      results.push({ site_id: setting.site_id, error: message });
    }
  }

  return json({ ok: true, processed: results.length, results });
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
