import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildWorkbook, contentDisposition, type SheetColumn } from "@/lib/excel";
import { STATUS_LABEL } from "@/lib/domain";
import type { MaterialRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNS: SheetColumn[] = [
  { header: "รหัสวัสดุ", key: "code", width: 14 },
  { header: "ชื่อวัสดุ", key: "name", width: 34 },
  { header: "หมวดหมู่", key: "category", width: 16 },
  { header: "หน่วย", key: "unit", width: 10 },
  { header: "คงเหลือ", key: "qty_on_hand", width: 12, numFmt: "#,##0.00" },
  { header: "จุดสั่งซื้อ", key: "reorder_point", width: 12, numFmt: "#,##0.00" },
  { header: "ใช้ต่อวัน", key: "usage_rate_per_day", width: 12, numFmt: "#,##0.00" },
  { header: "จะหมดใน (วัน)", key: "days_to_stockout", width: 14, numFmt: "#,##0.0" },
  { header: "สถานะ", key: "status_label", width: 12 },
  { header: "แนะนำสั่ง", key: "suggested_order_qty", width: 12, numFmt: "#,##0.00" },
  { header: "สั่งค้างอยู่", key: "open_po_qty", width: 12, numFmt: "#,##0.00" },
  { header: "ราคา/หน่วย", key: "unit_price", width: 14, numFmt: "#,##0.00" },
  { header: "มูลค่าคงเหลือ", key: "stock_value", width: 16, numFmt: "#,##0.00" },
  { header: "ซัพพลายเออร์", key: "supplier_name", width: 24 },
  { header: "รอของ (วัน)", key: "lead_time_days", width: 12, numFmt: "#,##0" },
];

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });

  const url = new URL(request.url);
  const siteId = url.searchParams.get("site");
  const statusFilter = url.searchParams.get("status");
  if (!siteId) return NextResponse.json({ error: "ไม่ได้ระบุไซต์งาน" }, { status: 400 });

  const { data: site, error: siteError } = await supabase
    .from("sites")
    .select("name, location")
    .eq("id", siteId)
    .maybeSingle();

  if (siteError) return NextResponse.json({ error: siteError.message }, { status: 500 });
  if (!site) return NextResponse.json({ error: "ไม่พบไซต์งาน" }, { status: 404 });

  let query = supabase.from("material_status").select("*").eq("site_id", siteId).order("name");
  if (statusFilter && ["ok", "low", "critical"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = ((data ?? []) as MaterialRow[]).map((m) => ({
    ...m,
    status_label: STATUS_LABEL[m.status] ?? m.status,
    days_to_stockout: m.days_to_stockout ?? null,
  }));

  const stamp = new Date().toISOString().slice(0, 10);
  const buffer = await buildWorkbook([
    {
      name: "รายการวัสดุ",
      title: `รายการวัสดุ — ${site.name}${site.location ? ` (${site.location})` : ""} · ณ ${stamp}`,
      columns: COLUMNS,
      rows,
    },
  ]);

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": contentDisposition(`วัสดุ-${site.name}-${stamp}.xlsx`),
      "Cache-Control": "no-store",
    },
  });
}
