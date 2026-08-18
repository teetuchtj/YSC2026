"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Building2, Trash2 } from "lucide-react";
import { deleteSite, updateSite } from "@/app/actions/sites";
import type { Site } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

export function SitePanel({ site, siteCount }: { site: Site; siteCount: number }) {
  const [pending, setPending] = React.useState(false);
  const [confirmText, setConfirmText] = React.useState("");
  const router = useRouter();
  const { toast } = useToast();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    const result = await updateSite(site.id, new FormData(event.currentTarget));
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast("บันทึกข้อมูลไซต์งานแล้ว");
    router.refresh();
  }

  async function onDelete() {
    setPending(true);
    const result = await deleteSite(site.id);
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`ลบไซต์งาน "${site.name}" แล้ว`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="ข้อมูลไซต์งาน"
          description="ใช้แสดงในหัวรายงานและอีเมลแจ้งเตือน"
        />
        <form onSubmit={onSubmit} className="space-y-4 px-5 py-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="ชื่อไซต์งาน" htmlFor="site-name">
              <Input id="site-name" name="name" required defaultValue={site.name} />
            </Field>
            <Field label="สถานที่" htmlFor="site-location">
              <Input id="site-location" name="location" defaultValue={site.location ?? ""} />
            </Field>
            <Field label="รหัสโครงการ" htmlFor="site-code">
              <Input id="site-code" name="code" defaultValue={site.code ?? ""} />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? "กำลังบันทึก…" : "บันทึก"}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="border-critical/30">
        <CardHeader
          title="ลบไซต์งานนี้"
          description="วัสดุ ใบสั่งซื้อ ประวัติการเบิก และการตั้งค่าทั้งหมดของไซต์นี้จะถูกลบถาวร"
        />
        <div className="space-y-3 px-5 py-4">
          {siteCount <= 1 ? (
            <p className="flex items-start gap-2 rounded-xl bg-surface-muted px-3 py-2.5 text-[13px] text-muted-foreground">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0" />
              ต้องมีไซต์งานอย่างน้อยหนึ่งแห่ง — สร้างไซต์ใหม่ก่อนจึงจะลบไซต์นี้ได้
            </p>
          ) : (
            <>
              <Field
                label={`พิมพ์ "${site.name}" เพื่อยืนยัน`}
                htmlFor="confirm-delete"
              >
                <Input
                  id="confirm-delete"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder={site.name}
                />
              </Field>
              <div className="flex justify-end">
                <Button
                  variant="danger"
                  onClick={onDelete}
                  disabled={pending || confirmText.trim() !== site.name}
                >
                  <Trash2 className="h-4 w-4" />
                  ลบไซต์งานถาวร
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
