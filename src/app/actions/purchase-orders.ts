"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, PoStatus, PurchaseOrder } from "@/lib/types";
import { assertSiteAccess, fail, numberField, ok, optionalString } from "./_helpers";

export type NewPoLine = {
  material_id: string;
  qty_ordered: number;
  unit_price?: number;
  supplier_id?: string | null;
  expected_date?: string | null;
  note?: string | null;
};

/** สร้างใบขอซื้อทีละหลายรายการ (ใช้จากหน้าแจ้งเตือนสั่งซื้อ) */
export async function createPurchaseOrders(
  siteId: string,
  lines: NewPoLine[]
): Promise<ActionResult<number>> {
  try {
    if (lines.length === 0) throw new Error("ยังไม่ได้เลือกวัสดุที่จะสั่งซื้อ");

    const supabase = await assertSiteAccess(siteId);

    // ดึงราคาและซัพพลายเออร์ล่าสุดจากฐานข้อมูล ไม่เชื่อค่าที่ส่งมาจากฝั่ง client
    const materialIds = [...new Set(lines.map((l) => l.material_id))];
    const { data: materials, error: matError } = await supabase
      .from("materials")
      .select("id, unit_price, supplier_id")
      .eq("site_id", siteId)
      .in("id", materialIds);

    if (matError) throw matError;

    const byId = new Map((materials ?? []).map((m) => [m.id, m]));
    const missing = materialIds.filter((id) => !byId.has(id));
    if (missing.length > 0) throw new Error("มีวัสดุบางรายการที่ไม่อยู่ในไซต์งานนี้");

    const rows = lines.map((line) => {
      const qty = Number(line.qty_ordered);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error("จำนวนที่สั่งต้องมากกว่า 0");
      }
      const material = byId.get(line.material_id)!;
      return {
        site_id: siteId,
        material_id: line.material_id,
        supplier_id: line.supplier_id ?? material.supplier_id,
        qty_ordered: qty,
        unit_price: line.unit_price ?? material.unit_price,
        expected_date: line.expected_date || null,
        note: line.note || null,
        status: "pending" as PoStatus,
      };
    });

    const { error, count } = await supabase
      .from("purchase_orders")
      .insert(rows, { count: "exact" });

    if (error) throw error;

    revalidatePath("/purchase-orders");
    revalidatePath("/");
    revalidatePath("/materials");
    return ok(count ?? rows.length);
  } catch (e) {
    return fail(e);
  }
}

export async function createPurchaseOrder(
  siteId: string,
  formData: FormData
): Promise<ActionResult<number>> {
  const materialId = String(formData.get("material_id") ?? "");
  if (!materialId) return fail(new Error("กรุณาเลือกวัสดุ"));

  try {
    return await createPurchaseOrders(siteId, [
      {
        material_id: materialId,
        qty_ordered: numberField(formData.get("qty_ordered"), "จำนวนที่สั่ง", { min: 0.001 }),
        expected_date: optionalString(formData.get("expected_date")),
        note: optionalString(formData.get("note")),
        supplier_id: optionalString(formData.get("supplier_id")),
      },
    ]);
  } catch (e) {
    return fail(e);
  }
}

/**
 * เปลี่ยนสถานะใบสั่งซื้อ
 * การ "รับของ" ทำผ่าน RPC เพื่อให้บวกยอดคงเหลือในธุรกรรมเดียวกัน
 */
export async function setPurchaseOrderStatus(
  poId: string,
  status: PoStatus
): Promise<ActionResult<PurchaseOrder | undefined>> {
  try {
    const supabase = await createClient();

    if (status === "received") {
      const { data, error } = await supabase.rpc("receive_purchase_order", { p_po_id: poId });
      if (error) throw error;
      revalidatePath("/purchase-orders");
      revalidatePath("/materials");
      revalidatePath("/");
      return ok(data as PurchaseOrder);
    }

    const patch: Record<string, unknown> = { status };
    if (status === "ordered") patch.ordered_at = new Date().toISOString();

    const { data, error } = await supabase
      .from("purchase_orders")
      .update(patch)
      .eq("id", poId)
      .select("*")
      .single();

    if (error) throw error;
    revalidatePath("/purchase-orders");
    revalidatePath("/");
    return ok(data as PurchaseOrder);
  } catch (e) {
    return fail(e);
  }
}

export async function updatePurchaseOrder(
  poId: string,
  patch: { qty_ordered?: number; expected_date?: string | null; note?: string | null }
): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const update: Record<string, unknown> = {};

    if (patch.qty_ordered !== undefined) {
      if (!Number.isFinite(patch.qty_ordered) || patch.qty_ordered <= 0) {
        throw new Error("จำนวนที่สั่งต้องมากกว่า 0");
      }
      update.qty_ordered = patch.qty_ordered;
    }
    if (patch.expected_date !== undefined) update.expected_date = patch.expected_date || null;
    if (patch.note !== undefined) update.note = patch.note || null;

    const { error } = await supabase.from("purchase_orders").update(update).eq("id", poId);
    if (error) throw error;

    revalidatePath("/purchase-orders");
    return ok();
  } catch (e) {
    return fail(e);
  }
}

export async function deletePurchaseOrder(poId: string): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("purchase_orders").delete().eq("id", poId);
    if (error) throw error;
    revalidatePath("/purchase-orders");
    revalidatePath("/");
    return ok();
  } catch (e) {
    return fail(e);
  }
}
