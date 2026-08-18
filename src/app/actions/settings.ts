"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { assertSiteAccess, fail, numberField, ok } from "./_helpers";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseRecipients(raw: string): string[] {
  const emails = raw
    .split(/[,\n;]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const invalid = emails.filter((e) => !EMAIL_RE.test(e));
  if (invalid.length > 0) {
    throw new Error(`อีเมลไม่ถูกต้อง: ${invalid.join(", ")}`);
  }
  return [...new Set(emails)];
}

export async function updateAlertSettings(
  siteId: string,
  formData: FormData
): Promise<ActionResult> {
  try {
    const supabase = await assertSiteAccess(siteId);

    const triggerMode = String(formData.get("trigger_mode") ?? "reorder_point");
    if (!["reorder_point", "days", "both"].includes(triggerMode)) {
      throw new Error("เงื่อนไขการแจ้งเตือนไม่ถูกต้อง");
    }

    const { error } = await supabase.from("alert_settings").upsert(
      {
        site_id: siteId,
        enabled: formData.get("enabled") === "on",
        recipient_emails: parseRecipients(String(formData.get("recipient_emails") ?? "")),
        trigger_mode: triggerMode,
        days_threshold: numberField(formData.get("days_threshold"), "จำนวนวันแจ้งเตือน", {
          fallback: 7,
        }),
        cooldown_hours: numberField(formData.get("cooldown_hours"), "ระยะเว้นการแจ้งซ้ำ", {
          fallback: 24,
        }),
      },
      { onConflict: "site_id" }
    );

    if (error) throw error;
    revalidatePath("/settings");
    return ok();
  } catch (e) {
    return fail(e);
  }
}

/** ยิง Edge Function ทันทีเพื่อทดสอบการส่งอีเมล */
export async function sendTestAlert(siteId: string): Promise<ActionResult<string>> {
  try {
    const supabase = await assertSiteAccess(siteId);
    const { data, error } = await supabase.functions.invoke("reorder-alerts", {
      body: { site_id: siteId, force: true },
    });
    if (error) throw error;

    const result = data as { results?: Array<{ sent?: number; skipped?: string; error?: string }> };
    const first = result?.results?.[0];

    if (!first) return ok("ไม่มีไซต์งานที่เข้าเงื่อนไขการแจ้งเตือน (ตรวจว่าเปิดใช้งานแล้วหรือยัง)");
    if (first.error) throw new Error(first.error);
    if (first.skipped) return ok(`ไม่ได้ส่ง: ${first.skipped}`);
    return ok(`ส่งอีเมลแล้ว — วัสดุ ${first.sent} รายการ`);
  } catch (e) {
    return fail(e);
  }
}
