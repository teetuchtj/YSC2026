"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/types";
import type { MappedRow } from "@/lib/import-mapping";
import { assertSiteAccess, fail, ok } from "./_helpers";

export type ImportMode = "upsert" | "insert" | "replace";

export type ImportSummary = {
  inserted: number;
  updated: number;
  skipped: number;
  suppliers_created: number;
};

const MAX_ROWS = 5000;

/**
 * นำเข้าวัสดุทั้งไฟล์ในคำสั่งเดียวผ่าน RPC `import_materials`
 * (ทำงานในธุรกรรมเดียว — ถ้าล้มเหลวจะไม่มีข้อมูลค้างครึ่ง ๆ กลาง ๆ)
 */
export async function importMaterials(
  siteId: string,
  rows: MappedRow[],
  mode: ImportMode = "upsert"
): Promise<ActionResult<ImportSummary>> {
  try {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error("ไม่มีข้อมูลให้นำเข้า");
    }
    if (rows.length > MAX_ROWS) {
      throw new Error(`นำเข้าได้สูงสุด ${MAX_ROWS.toLocaleString("th-TH")} แถวต่อครั้ง`);
    }

    const supabase = await assertSiteAccess(siteId);

    // ทำความสะอาดอีกรอบฝั่งเซิร์ฟเวอร์ ไม่เชื่อข้อมูลที่ส่งมาจาก client
    const clean = rows
      .filter((r) => typeof r?.name === "string" && r.name.trim() !== "")
      .map((r) => ({
        name: String(r.name).trim().slice(0, 200),
        unit: (r.unit || "หน่วย").toString().trim().slice(0, 40),
        qty_on_hand: safeNumber(r.qty_on_hand),
        reorder_point: safeNumber(r.reorder_point),
        usage_rate_per_day: safeNumber(r.usage_rate_per_day),
        unit_price: safeNumber(r.unit_price),
        lead_time_days: Math.round(safeNumber(r.lead_time_days, 7)),
        min_order_qty: safeNumber(r.min_order_qty),
        supplier_name: r.supplier_name ? String(r.supplier_name).trim().slice(0, 120) : null,
        code: r.code ? String(r.code).trim().slice(0, 60) : null,
        category: r.category ? String(r.category).trim().slice(0, 60) : null,
      }));

    if (clean.length === 0) throw new Error("ไม่พบแถวที่มีชื่อวัสดุ");

    const { data, error } = await supabase.rpc("import_materials", {
      p_site_id: siteId,
      p_rows: clean,
      p_mode: mode,
    });

    if (error) throw error;

    revalidatePath("/materials");
    revalidatePath("/");
    revalidatePath("/settings");
    return ok(data as ImportSummary);
  } catch (e) {
    return fail(e);
  }
}

function safeNumber(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}
