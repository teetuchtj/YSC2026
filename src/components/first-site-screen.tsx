"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { HardHat, LogOut } from "lucide-react";
import { createSite } from "@/app/actions/sites";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

export function FirstSiteScreen({ email }: { email: string | null }) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const { toast } = useToast();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    const result = await createSite(new FormData(event.currentTarget));
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-white">
            <HardHat className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-foreground">เริ่มต้นด้วยไซต์งานแรก</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              สต๊อกวัสดุจะถูกแยกเก็บตามไซต์งาน เพิ่มไซต์อื่นเพิ่มเติมได้ภายหลัง
            </p>
          </div>
        </div>

        <Card className="p-5">
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="ชื่อไซต์งาน" htmlFor="first-site-name">
              <Input
                id="first-site-name"
                name="name"
                required
                autoFocus
                placeholder="เช่น โครงการบ้านสวนพระราม 2"
              />
            </Field>
            <Field label="สถานที่" htmlFor="first-site-location">
              <Input id="first-site-location" name="location" placeholder="เช่น สมุทรปราการ" />
            </Field>
            <Button type="submit" className="w-full justify-center" disabled={pending}>
              {pending ? "กำลังสร้าง…" : "สร้างไซต์งาน"}
            </Button>
          </form>
        </Card>

        <div className="mt-4 flex items-center justify-center gap-3 text-xs text-muted-foreground">
          <span className="truncate">{email}</span>
          <form action="/auth/signout" method="post">
            <button type="submit" className="flex items-center gap-1 hover:text-foreground">
              <LogOut className="h-3.5 w-3.5" />
              ออกจากระบบ
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
