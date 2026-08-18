import "server-only";

import type { ActionResult } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";

/** ข้อความ error จาก Postgres ให้อ่านรู้เรื่องสำหรับผู้ใช้ */
export function friendlyError(error: unknown): string {
  const raw =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message: unknown }).message)
      : String(error);

  if (/duplicate key|already exists|unique constraint/i.test(raw)) {
    return "มีข้อมูลชื่อนี้อยู่แล้ว กรุณาใช้ชื่ออื่น";
  }
  if (/violates row-level security|insufficient_privilege|permission denied/i.test(raw)) {
    return "คุณไม่มีสิทธิ์แก้ไขข้อมูลของไซต์งานนี้";
  }
  if (/JWT|not authenticated|invalid claim/i.test(raw)) {
    return "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่";
  }
  if (/foreign key/i.test(raw)) {
    return "ไม่สามารถลบได้ เพราะมีข้อมูลอื่นอ้างอิงอยู่";
  }
  return raw;
}

export function fail(error: unknown): ActionResult<never> {
  return { ok: false, error: friendlyError(error) };
}

export function ok(): ActionResult<undefined>;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

/** ตรวจว่าผู้ใช้เป็นสมาชิกของไซต์นี้จริง ก่อนดำเนินการใด ๆ */
export async function assertSiteAccess(siteId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sites")
    .select("id")
    .eq("id", siteId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("ไม่พบไซต์งาน หรือคุณไม่มีสิทธิ์เข้าถึง");
  return supabase;
}

export function requiredString(value: FormDataEntryValue | null, label: string): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (!s) throw new Error(`กรุณากรอก${label}`);
  return s;
}

export function optionalString(value: FormDataEntryValue | null): string | null {
  const s = typeof value === "string" ? value.trim() : "";
  return s === "" ? null : s;
}

export function numberField(
  value: FormDataEntryValue | null,
  label: string,
  { min = 0, fallback }: { min?: number; fallback?: number } = {}
): number {
  const s = typeof value === "string" ? value.trim() : "";
  if (s === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`กรุณากรอก${label}`);
  }
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n)) throw new Error(`${label}ต้องเป็นตัวเลข`);
  if (n < min) throw new Error(`${label}ต้องไม่น้อยกว่า ${min}`);
  return n;
}
