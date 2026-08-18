"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createMaterial, updateMaterial } from "@/app/actions/materials";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import type { MaterialRow, Supplier } from "@/lib/types";

export function MaterialFormModal({
  open,
  onClose,
  siteId,
  suppliers,
  material,
}: {
  open: boolean;
  onClose: () => void;
  siteId: string;
  suppliers: Supplier[];
  /** ไม่ส่งมา = โหมดเพิ่มใหม่ */
  material?: MaterialRow | null;
}) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const editing = Boolean(material);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setPending(true);
    const result = material
      ? await updateMaterial(material.id, formData)
      : await createMaterial(siteId, formData);
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(editing ? "บันทึกการแก้ไขแล้ว" : `เพิ่ม "${result.data.name}" แล้ว`);
    if (!editing) form.reset();
    onClose();
    router.refresh();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? "แก้ไขวัสดุ" : "เพิ่มวัสดุใหม่"}
      description={editing ? material?.name : "กรอกเฉพาะชื่อวัสดุก็บันทึกได้ ค่าอื่นเติมภายหลังได้"}
      className="sm:max-w-2xl"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ชื่อวัสดุ" htmlFor="m-name" className="sm:col-span-2">
            <Input
              id="m-name"
              name="name"
              required
              defaultValue={material?.name ?? ""}
              placeholder="เช่น ปูนซีเมนต์ปอร์ตแลนด์ ประเภท 1"
            />
          </Field>

          <Field label="รหัสวัสดุ" htmlFor="m-code">
            <Input id="m-code" name="code" defaultValue={material?.code ?? ""} />
          </Field>
          <Field label="หมวดหมู่" htmlFor="m-category">
            <Input
              id="m-category"
              name="category"
              defaultValue={material?.category ?? ""}
              placeholder="เช่น ปูน, เหล็ก"
            />
          </Field>

          <Field label="หน่วยนับ" htmlFor="m-unit">
            <Input id="m-unit" name="unit" defaultValue={material?.unit ?? ""} placeholder="ถุง" />
          </Field>
          <Field label="ซัพพลายเออร์" htmlFor="m-supplier">
            <Select id="m-supplier" name="supplier_id" defaultValue={material?.supplier_id ?? ""}>
              <option value="">— ไม่ระบุ —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="จำนวนคงเหลือ" htmlFor="m-qty">
            <Input
              id="m-qty"
              name="qty_on_hand"
              type="number"
              step="any"
              min="0"
              defaultValue={material?.qty_on_hand ?? 0}
            />
          </Field>
          <Field label="จุดสั่งซื้อ" htmlFor="m-reorder" hint="คงเหลือถึงระดับนี้แล้วต้องสั่งเพิ่ม">
            <Input
              id="m-reorder"
              name="reorder_point"
              type="number"
              step="any"
              min="0"
              defaultValue={material?.reorder_point ?? 0}
            />
          </Field>

          <Field label="อัตราการใช้ต่อวัน" htmlFor="m-usage" hint="ใช้คำนวณว่าของจะหมดในกี่วัน">
            <Input
              id="m-usage"
              name="usage_rate_per_day"
              type="number"
              step="any"
              min="0"
              defaultValue={material?.usage_rate_per_day ?? 0}
            />
          </Field>
          <Field label="ราคาต่อหน่วย (บาท)" htmlFor="m-price">
            <Input
              id="m-price"
              name="unit_price"
              type="number"
              step="any"
              min="0"
              defaultValue={material?.unit_price ?? 0}
            />
          </Field>

          <Field label="ระยะเวลารอของ (วัน)" htmlFor="m-lead" hint="ใช้คำนวณจำนวนที่แนะนำให้สั่ง">
            <Input
              id="m-lead"
              name="lead_time_days"
              type="number"
              step="1"
              min="0"
              defaultValue={material?.lead_time_days ?? 7}
            />
          </Field>
          <Field label="จำนวนสั่งขั้นต่ำ" htmlFor="m-moq">
            <Input
              id="m-moq"
              name="min_order_qty"
              type="number"
              step="any"
              min="0"
              defaultValue={material?.min_order_qty ?? 0}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            ยกเลิก
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "กำลังบันทึก…" : editing ? "บันทึกการแก้ไข" : "เพิ่มวัสดุ"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
