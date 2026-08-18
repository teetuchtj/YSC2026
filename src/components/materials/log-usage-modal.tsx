"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { logUsage } from "@/app/actions/materials";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { fmtNumber } from "@/lib/format";
import type { MaterialRow } from "@/lib/types";

/** บันทึกการเบิกใช้ — ตัดสต๊อกและเก็บประวัติเพื่อคำนวณอัตราการใช้จริง */
export function LogUsageModal({
  material,
  onClose,
}: {
  material: MaterialRow | null;
  onClose: () => void;
}) {
  const [pending, setPending] = React.useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const today = new Date().toISOString().slice(0, 10);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!material) return;

    const formData = new FormData(event.currentTarget);
    const qty = Number(formData.get("qty"));
    const date = String(formData.get("date") ?? today);
    const note = String(formData.get("note") ?? "");

    if (qty > material.qty_on_hand) {
      toast(
        `เบิกได้ไม่เกินจำนวนคงเหลือ (${fmtNumber(material.qty_on_hand)} ${material.unit})`,
        "error"
      );
      return;
    }

    setPending(true);
    const result = await logUsage(material.id, qty, date, note || null);
    setPending(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`บันทึกการเบิก ${fmtNumber(qty)} ${material.unit} แล้ว`);
    onClose();
    router.refresh();
  }

  return (
    <Modal
      open={Boolean(material)}
      onClose={onClose}
      title="บันทึกการเบิกใช้"
      description={material?.name}
    >
      {material ? (
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="rounded-xl bg-surface-muted px-3 py-2.5 text-[13px] text-muted-foreground">
            คงเหลือปัจจุบัน{" "}
            <span className="font-medium text-foreground tabular">
              {fmtNumber(material.qty_on_hand)} {material.unit}
            </span>
          </p>

          <Field label={`จำนวนที่เบิก (${material.unit})`} htmlFor="usage-qty">
            <Input
              id="usage-qty"
              name="qty"
              type="number"
              step="any"
              min="0.001"
              max={material.qty_on_hand}
              required
              autoFocus
            />
          </Field>

          <Field label="วันที่เบิก" htmlFor="usage-date">
            <Input id="usage-date" name="date" type="date" defaultValue={today} max={today} />
          </Field>

          <Field label="หมายเหตุ" htmlFor="usage-note">
            <Input id="usage-note" name="note" placeholder="เช่น งานเทพื้นชั้น 2" />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
              ยกเลิก
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "กำลังบันทึก…" : "บันทึกการเบิก"}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
