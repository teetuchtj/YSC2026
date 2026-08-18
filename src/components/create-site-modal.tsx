"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createSite } from "@/app/actions/sites";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

export function CreateSiteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const { toast } = useToast();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    const result = await createSite(new FormData(form));
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`สร้างไซต์งาน "${result.data.name}" แล้ว`);
    form.reset();
    onClose();
    router.refresh();
  }

  return (
    <Modal open={open} onClose={onClose} title="เพิ่มไซต์งานใหม่" description="แต่ละไซต์งานมีสต๊อกวัสดุแยกจากกัน">
      <form id="create-site-form" onSubmit={onSubmit} className="space-y-4">
        <Field label="ชื่อไซต์งาน" htmlFor="site-name">
          <Input id="site-name" name="name" required placeholder="เช่น โครงการบ้านสวนพระราม 2" />
        </Field>
        <Field label="สถานที่" htmlFor="site-location">
          <Input id="site-location" name="location" placeholder="เช่น สมุทรปราการ" />
        </Field>
        <Field label="รหัสโครงการ" htmlFor="site-code" hint="ไม่บังคับ ใช้อ้างอิงภายในองค์กร">
          <Input id="site-code" name="code" placeholder="เช่น PRJ-2026-01" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            ยกเลิก
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "กำลังสร้าง…" : "สร้างไซต์งาน"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
