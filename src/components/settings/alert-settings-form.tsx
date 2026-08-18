"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BellRing, Send } from "lucide-react";
import { sendTestAlert, updateAlertSettings } from "@/app/actions/settings";
import { fmtDateTime } from "@/lib/format";
import type { AlertSettings } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

export function AlertSettingsForm({
  siteId,
  settings,
}: {
  siteId: string;
  settings: AlertSettings | null;
}) {
  const [pending, setPending] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [enabled, setEnabled] = React.useState(settings?.enabled ?? false);
  const [mode, setMode] = React.useState(settings?.trigger_mode ?? "reorder_point");
  const router = useRouter();
  const { toast } = useToast();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    const result = await updateAlertSettings(siteId, new FormData(event.currentTarget));
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast("บันทึกการตั้งค่าแจ้งเตือนแล้ว");
    router.refresh();
  }

  async function onTest() {
    setTesting(true);
    const result = await sendTestAlert(siteId);
    setTesting(false);
    toast(result.ok ? result.data : result.error, result.ok ? "success" : "error");
    if (result.ok) router.refresh();
  }

  return (
    <Card>
      <CardHeader
        title="แจ้งเตือนสั่งซื้อทางอีเมล"
        description="ระบบตรวจสอบวันละครั้งและส่งสรุปวัสดุที่ถึงจุดสั่งซื้อให้ผู้รับที่กำหนด"
        action={
          <Button variant="secondary" size="sm" onClick={onTest} disabled={testing || !enabled}>
            <Send className="h-4 w-4" />
            {testing ? "กำลังส่ง…" : "ส่งทดสอบ"}
          </Button>
        }
      />

      <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
          <input
            type="checkbox"
            name="enabled"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="mt-1"
          />
          <span>
            <span className="flex items-center gap-2 text-sm font-medium text-foreground">
              <BellRing className="h-4 w-4" />
              เปิดใช้งานการแจ้งเตือน
            </span>
            <span className="mt-0.5 block text-[13px] text-muted-foreground">
              ต้อง deploy Edge Function `reorder-alerts` และตั้งค่า RESEND_API_KEY ก่อนจึงจะส่งได้จริง
            </span>
          </span>
        </label>

        <Field
          label="อีเมลผู้รับ"
          htmlFor="recipients"
          hint="ใส่ได้หลายอีเมล คั่นด้วยจุลภาค เว้นบรรทัด หรืออัฒภาค"
        >
          <Textarea
            id="recipients"
            name="recipient_emails"
            defaultValue={(settings?.recipient_emails ?? []).join("\n")}
            placeholder={"purchasing@example.com\nsite-manager@example.com"}
            dir="ltr"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="เงื่อนไขการแจ้ง" htmlFor="trigger-mode">
            <Select
              id="trigger-mode"
              name="trigger_mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as AlertSettings["trigger_mode"])}
            >
              <option value="reorder_point">เมื่อถึงจุดสั่งซื้อ</option>
              <option value="days">เมื่อของจะหมดภายใน N วัน</option>
              <option value="both">อย่างใดอย่างหนึ่ง</option>
            </Select>
          </Field>

          <Field
            label="จำนวนวัน (N)"
            htmlFor="days-threshold"
            hint={mode === "reorder_point" ? "ใช้เมื่อเลือกเงื่อนไขแบบวัน" : undefined}
          >
            <Input
              id="days-threshold"
              name="days_threshold"
              type="number"
              min="0"
              step="1"
              defaultValue={settings?.days_threshold ?? 7}
              disabled={mode === "reorder_point"}
            />
          </Field>

          <Field label="เว้นการแจ้งซ้ำ (ชม.)" htmlFor="cooldown" hint="กันอีเมลซ้ำเรื่องเดิม">
            <Input
              id="cooldown"
              name="cooldown_hours"
              type="number"
              min="0"
              step="1"
              defaultValue={settings?.cooldown_hours ?? 24}
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[13px] text-muted-foreground">
            ส่งครั้งล่าสุด: {settings?.last_sent_at ? fmtDateTime(settings.last_sent_at) : "ยังไม่เคยส่ง"}
          </p>
          <Button type="submit" disabled={pending}>
            {pending ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
