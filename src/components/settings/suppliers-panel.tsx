"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2, Truck } from "lucide-react";
import { createSupplier, deleteSupplier, updateSupplier } from "@/app/actions/suppliers";
import type { Supplier } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

export function SuppliersPanel({
  siteId,
  suppliers,
}: {
  siteId: string;
  suppliers: Supplier[];
}) {
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Supplier | null>(null);
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const { toast } = useToast();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPending(true);
    const result = editing
      ? await updateSupplier(editing.id, formData)
      : await createSupplier(siteId, formData);
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(editing ? "บันทึกการแก้ไขแล้ว" : "เพิ่มซัพพลายเออร์แล้ว");
    setOpen(false);
    setEditing(null);
    router.refresh();
  }

  async function remove(supplier: Supplier) {
    if (
      !window.confirm(
        `ลบ "${supplier.name}"?\nวัสดุที่ผูกกับซัพพลายเออร์รายนี้จะถูกตั้งเป็น "ไม่ระบุ"`
      )
    ) {
      return;
    }
    const result = await deleteSupplier(supplier.id);
    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast("ลบซัพพลายเออร์แล้ว");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader
        title="ซัพพลายเออร์"
        description={`${suppliers.length} ราย — ใช้จับคู่กับวัสดุและใบสั่งซื้อ`}
        action={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            เพิ่ม
          </Button>
        }
      />

      {suppliers.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-9 w-9" />}
          title="ยังไม่มีซัพพลายเออร์"
          description="เพิ่มเองที่นี่ หรือระบบจะสร้างให้อัตโนมัติเมื่อนำเข้าไฟล์ที่มีคอลัมน์ซัพพลายเออร์"
        />
      ) : (
        <ul className="divide-y divide-border">
          {suppliers.map((supplier) => (
            <li key={supplier.id} className="flex items-start gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{supplier.name}</p>
                <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                  {[supplier.contact, supplier.phone, supplier.email].filter(Boolean).join(" · ") ||
                    "ยังไม่ได้ใส่ข้อมูลติดต่อ"}
                </p>
              </div>
              <div className="flex shrink-0 gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(supplier);
                    setOpen(true);
                  }}
                  className="rounded p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                  aria-label={`แก้ไข ${supplier.name}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(supplier)}
                  className="rounded p-1.5 text-muted-foreground hover:bg-critical-bg hover:text-critical"
                  aria-label={`ลบ ${supplier.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        title={editing ? "แก้ไขซัพพลายเออร์" : "เพิ่มซัพพลายเออร์"}
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="ชื่อ" htmlFor="s-name">
            <Input id="s-name" name="name" required defaultValue={editing?.name ?? ""} />
          </Field>
          <Field label="ผู้ติดต่อ" htmlFor="s-contact">
            <Input id="s-contact" name="contact" defaultValue={editing?.contact ?? ""} />
          </Field>
          <Field label="อีเมล" htmlFor="s-email">
            <Input
              id="s-email"
              name="email"
              type="email"
              dir="ltr"
              defaultValue={editing?.email ?? ""}
            />
          </Field>
          <Field label="โทรศัพท์" htmlFor="s-phone">
            <Input id="s-phone" name="phone" dir="ltr" defaultValue={editing?.phone ?? ""} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setEditing(null);
              }}
              disabled={pending}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "กำลังบันทึก…" : "บันทึก"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
