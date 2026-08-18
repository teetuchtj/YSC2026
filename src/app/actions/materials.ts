"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Material } from "@/lib/types";
import {
  assertSiteAccess,
  fail,
  numberField,
  ok,
  optionalString,
  requiredString,
} from "./_helpers";

/** ฟิลด์ที่แก้ไขแบบ inline ได้จากตารางวัสดุ */
const EDITABLE_NUMERIC = [
  "qty_on_hand",
  "reorder_point",
  "usage_rate_per_day",
  "unit_price",
  "lead_time_days",
  "min_order_qty",
] as const;

const EDITABLE_TEXT = ["name", "unit", "code", "category", "note"] as const;

type NumericField = (typeof EDITABLE_NUMERIC)[number];
type TextField = (typeof EDITABLE_TEXT)[number];

export async function updateMaterialField(
  materialId: string,
  field: string,
  value: string
): Promise<ActionResult<Material>> {
  try {
    const supabase = await createClient();

    let patch: Record<string, unknown>;

    if ((EDITABLE_NUMERIC as readonly string[]).includes(field)) {
      const n = Number(String(value).replace(/,/g, "").trim());
      if (!Number.isFinite(n)) throw new Error("กรุณากรอกเป็นตัวเลข");
      if (n < 0) throw new Error("ค่าต้องไม่ติดลบ");
      patch = {
        [field as NumericField]: field === "lead_time_days" ? Math.round(n) : n,
      };
    } else if ((EDITABLE_TEXT as readonly string[]).includes(field)) {
      const s = String(value).trim();
      if ((field === "name" || field === "unit") && !s) {
        throw new Error(field === "name" ? "ชื่อวัสดุห้ามว่าง" : "หน่วยห้ามว่าง");
      }
      patch = { [field as TextField]: s === "" ? null : s };
    } else if (field === "supplier_id") {
      patch = { supplier_id: value === "" ? null : value };
    } else {
      throw new Error(`ไม่สามารถแก้ไขคอลัมน์ "${field}" ได้`);
    }

    const { data, error } = await supabase
      .from("materials")
      .update(patch)
      .eq("id", materialId)
      .select("*")
      .single();

    if (error) throw error;

    revalidatePath("/materials");
    revalidatePath("/");
    return ok(data as Material);
  } catch (e) {
    return fail(e);
  }
}

export async function createMaterial(
  siteId: string,
  formData: FormData
): Promise<ActionResult<Material>> {
  try {
    const supabase = await assertSiteAccess(siteId);
    const { data, error } = await supabase
      .from("materials")
      .insert({
        site_id: siteId,
        name: requiredString(formData.get("name"), "ชื่อวัสดุ"),
        unit: optionalString(formData.get("unit")) ?? "หน่วย",
        code: optionalString(formData.get("code")),
        category: optionalString(formData.get("category")),
        qty_on_hand: numberField(formData.get("qty_on_hand"), "จำนวนคงเหลือ", { fallback: 0 }),
        reorder_point: numberField(formData.get("reorder_point"), "จุดสั่งซื้อ", { fallback: 0 }),
        usage_rate_per_day: numberField(formData.get("usage_rate_per_day"), "อัตราการใช้ต่อวัน", {
          fallback: 0,
        }),
        unit_price: numberField(formData.get("unit_price"), "ราคาต่อหน่วย", { fallback: 0 }),
        lead_time_days: numberField(formData.get("lead_time_days"), "ระยะเวลารอของ", {
          fallback: 7,
        }),
        min_order_qty: numberField(formData.get("min_order_qty"), "จำนวนสั่งขั้นต่ำ", {
          fallback: 0,
        }),
        supplier_id: optionalString(formData.get("supplier_id")),
      })
      .select("*")
      .single();

    if (error) throw error;
    revalidatePath("/materials");
    revalidatePath("/");
    return ok(data as Material);
  } catch (e) {
    return fail(e);
  }
}

export async function updateMaterial(
  materialId: string,
  formData: FormData
): Promise<ActionResult<Material>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("materials")
      .update({
        name: requiredString(formData.get("name"), "ชื่อวัสดุ"),
        unit: optionalString(formData.get("unit")) ?? "หน่วย",
        code: optionalString(formData.get("code")),
        category: optionalString(formData.get("category")),
        qty_on_hand: numberField(formData.get("qty_on_hand"), "จำนวนคงเหลือ", { fallback: 0 }),
        reorder_point: numberField(formData.get("reorder_point"), "จุดสั่งซื้อ", { fallback: 0 }),
        usage_rate_per_day: numberField(formData.get("usage_rate_per_day"), "อัตราการใช้ต่อวัน", {
          fallback: 0,
        }),
        unit_price: numberField(formData.get("unit_price"), "ราคาต่อหน่วย", { fallback: 0 }),
        lead_time_days: numberField(formData.get("lead_time_days"), "ระยะเวลารอของ", {
          fallback: 7,
        }),
        min_order_qty: numberField(formData.get("min_order_qty"), "จำนวนสั่งขั้นต่ำ", {
          fallback: 0,
        }),
        supplier_id: optionalString(formData.get("supplier_id")),
      })
      .eq("id", materialId)
      .select("*")
      .single();

    if (error) throw error;
    revalidatePath("/materials");
    revalidatePath("/");
    return ok(data as Material);
  } catch (e) {
    return fail(e);
  }
}

export async function deleteMaterials(ids: string[]): Promise<ActionResult<number>> {
  try {
    if (ids.length === 0) return ok(0);
    const supabase = await createClient();
    const { error, count } = await supabase
      .from("materials")
      .delete({ count: "exact" })
      .in("id", ids);

    if (error) throw error;
    revalidatePath("/materials");
    revalidatePath("/");
    return ok(count ?? 0);
  } catch (e) {
    return fail(e);
  }
}

/** บันทึกการเบิกใช้ แล้วตัดสต๊อกในคำสั่งเดียว (RPC) */
export async function logUsage(
  materialId: string,
  qty: number,
  date: string,
  note?: string | null
): Promise<ActionResult> {
  try {
    if (!Number.isFinite(qty) || qty <= 0) throw new Error("จำนวนที่เบิกต้องมากกว่า 0");
    const supabase = await createClient();
    const { error } = await supabase.rpc("log_material_usage", {
      p_material_id: materialId,
      p_qty: qty,
      p_date: date,
      p_note: note ?? null,
    });
    if (error) throw error;
    revalidatePath("/materials");
    revalidatePath("/");
    return ok();
  } catch (e) {
    return fail(e);
  }
}

/** คำนวณอัตราการใช้ต่อวันใหม่จากประวัติการเบิกจริง */
export async function recalcUsageRates(
  siteId: string,
  windowDays = 30
): Promise<ActionResult<number>> {
  try {
    const supabase = await assertSiteAccess(siteId);
    const { data, error } = await supabase.rpc("recalc_usage_rates", {
      p_site_id: siteId,
      p_window_days: windowDays,
    });
    if (error) throw error;
    revalidatePath("/materials");
    revalidatePath("/");
    return ok((data as number) ?? 0);
  } catch (e) {
    return fail(e);
  }
}
