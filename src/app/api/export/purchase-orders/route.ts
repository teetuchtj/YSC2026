import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildWorkbook, contentDisposition, type SheetColumn } from "@/lib/excel";
import { PO_STATUS_LABEL } from "@/lib/domain";
import type { PurchaseOrderRow } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLUMNS: SheetColumn[] = [
  { header: "เลขที่ใบสั่งซื้อ", key: "po_number", width: 18 },
  { header: "วันที่สร้าง", key: "created_date", width: 14 },
  { header: "วัสดุ", key: "material_name", width: 32 },
  { header: "หน่วย", key: "unit", width: 10 },
  { header: "จำนวนที่สั่ง", key: "qty_ordered", width: 14, numFmt: "#,##0.00" },
  { header: "ราคา/หน่วย", key: "unit_price", width: 14, numFmt: "#,##0.00" },
  { header: "มูลค่ารวม", key: "total", width: 16, numFmt: "#,##0.00" },
  { header: "ซัพพลายเออร์", key: "supplier_name", width: 24 },
  { header: "สถานะ", key: "status_label", width: 14 },
  { header: "กำหนดรับของ", key: "expected_date", width: 14 },
  { header: "วันที่รับของ", key: "received_date", width: 14 },
  { header: "หมายเหตุ", key: "note", width: 30 },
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
    .select("name")
    .eq("id", siteId)
    .maybeSingle();

  if (siteError) return NextResponse.json({ error: siteError.message }, { status: 500 });
  if (!site) return NextResponse.json({ error: "ไม่พบไซต์งาน" }, { status: 404 });

  let query = supabase
    .from("purchase_orders")
    .select("*, materials(name, unit), suppliers(name, email)")
    .eq("site_id", siteId)
    .order("created_at", { ascending: false });

  if (statusFilter && ["pending", "ordered", "received", "cancelled"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = ((data ?? []) as PurchaseOrderRow[]).map((po) => ({
    po_number: po.po_number,
    created_date: po.created_at.slice(0, 10),
    material_name: po.materials?.name ?? "-",
    unit: po.materials?.unit ?? "",
    qty_ordered: po.qty_ordered,
    unit_price: po.unit_price,
    total: Math.round(po.qty_ordered * po.unit_price * 100) / 100,
    supplier_name: po.suppliers?.name ?? "-",
    status_label: PO_STATUS_LABEL[po.status] ?? po.status,
    expected_date: po.expected_date ?? "",
    received_date: po.received_at ? po.received_at.slice(0, 10) : "",
    note: po.note ?? "",
  }));

  const stamp = new Date().toISOString().slice(0, 10);
  const buffer = await buildWorkbook([
    {
      name: "ใบสั่งซื้อ",
      title: `ประวัติการสั่งซื้อ — ${site.name} · ณ ${stamp}`,
      columns: COLUMNS,
      rows,
    },
  ]);

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": contentDisposition(`ใบสั่งซื้อ-${site.name}-${stamp}.xlsx`),
      "Cache-Control": "no-store",
    },
  });
}
