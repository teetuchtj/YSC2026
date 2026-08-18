"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardList, ShoppingCart } from "lucide-react";
import { createPurchaseOrders, type NewPoLine } from "@/app/actions/purchase-orders";
import { fmtCurrency, fmtDays, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MaterialRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

/**
 * รายการที่ต้องสั่งซื้อพร้อมจำนวนแนะนำ — ปรับจำนวนได้ก่อนออกใบขอซื้อ
 * เลือกหลายรายการแล้วออกใบพร้อมกันได้ในครั้งเดียว
 */
export function ReorderPanel({
  siteId,
  materials,
}: {
  siteId: string;
  materials: MaterialRow[];
}) {
  const candidates = React.useMemo(
    () => materials.filter((m) => m.suggested_order_qty > 0),
    [materials]
  );

  const [selected, setSelected] = React.useState<Set<string>>(() => new Set());
  const [quantities, setQuantities] = React.useState<Record<string, string>>({});
  const [expectedDate, setExpectedDate] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const qtyFor = React.useCallback(
    (m: MaterialRow) => quantities[m.id] ?? String(m.suggested_order_qty),
    [quantities]
  );

  const totalValue = React.useMemo(
    () =>
      candidates
        .filter((m) => selected.has(m.id))
        .reduce((sum, m) => sum + (Number(qtyFor(m)) || 0) * Number(m.unit_price), 0),
    [candidates, selected, qtyFor]
  );

  async function submit() {
    const lines: NewPoLine[] = [];

    for (const m of candidates) {
      if (!selected.has(m.id)) continue;
      const qty = Number(qtyFor(m));
      if (!Number.isFinite(qty) || qty <= 0) {
        toast(`จำนวนที่สั่งของ "${m.name}" ไม่ถูกต้อง`, "error");
        return;
      }
      lines.push({
        material_id: m.id,
        qty_ordered: qty,
        expected_date: expectedDate || null,
      });
    }

    if (lines.length === 0) {
      toast("ยังไม่ได้เลือกวัสดุที่จะสั่งซื้อ", "error");
      return;
    }

    setBusy(true);
    const result = await createPurchaseOrders(siteId, lines);
    setBusy(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`สร้างใบขอซื้อ ${result.data} ใบแล้ว`);
    setSelected(new Set());
    setQuantities({});
    router.refresh();
  }

  if (candidates.length === 0) {
    return (
      <Card>
        <CardHeader title="รายการที่ต้องสั่งซื้อ" description="ระบบคำนวณจากจุดสั่งซื้อและอัตราการใช้" />
        <EmptyState
          icon={<CheckCircle2 className="h-10 w-10" />}
          title="สต๊อกเพียงพอทุกรายการ"
          description="ยังไม่มีวัสดุที่ถึงจุดสั่งซื้อ หรือของที่สั่งค้างไว้ครอบคลุมความต้องการแล้ว"
        />
      </Card>
    );
  }

  const allSelected = selected.size === candidates.length;

  return (
    <Card>
      <CardHeader
        title="รายการที่ต้องสั่งซื้อ"
        description={`${candidates.length} รายการ — จำนวนแนะนำคำนวณจากจุดสั่งซื้อ อัตราการใช้ และของที่สั่งค้างไว้`}
        action={
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setSelected(allSelected ? new Set() : new Set(candidates.map((m) => m.id)))
            }
          >
            {allSelected ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}
          </Button>
        }
      />

      <ul className="divide-y divide-border">
        {candidates.map((m) => {
          const isSelected = selected.has(m.id);
          const qty = Number(qtyFor(m)) || 0;
          return (
            <li
              key={m.id}
              className={cn("px-4 py-3 transition-colors", isSelected && "bg-surface-muted/50")}
            >
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={(e) => {
                    const next = new Set(selected);
                    if (e.target.checked) next.add(m.id);
                    else next.delete(m.id);
                    setSelected(next);
                  }}
                  className="mt-1"
                  aria-label={`เลือก ${m.name} เพื่อสั่งซื้อ`}
                />

                {/* basis ขั้นต่ำกันไม่ให้คอลัมน์ชื่อถูกบีบจนเหลือตัวอักษรเดียวบนจอแคบ
                    — เมื่อไม่พอ กลุ่มช่องจำนวนจะตกลงบรรทัดใหม่แทน */}
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-foreground">{m.name}</p>
                    <StatusBadge status={m.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    คงเหลือ {fmtNumber(m.qty_on_hand)} {m.unit} · จุดสั่งซื้อ{" "}
                    {fmtNumber(m.reorder_point)} · หมดใน {fmtDays(m.days_to_stockout)}
                    {m.open_po_qty > 0 ? ` · สั่งค้าง ${fmtNumber(m.open_po_qty)}` : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {m.supplier_name ?? "ยังไม่ระบุซัพพลายเออร์"} · รอของ {m.lead_time_days} วัน
                  </p>
                </div>

                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <div className="w-28 sm:w-32">
                    <label className="sr-only" htmlFor={`qty-${m.id}`}>
                      จำนวนที่จะสั่งของ {m.name}
                    </label>
                    <Input
                      id={`qty-${m.id}`}
                      type="number"
                      step="any"
                      min="0"
                      value={qtyFor(m)}
                      onChange={(e) => setQuantities({ ...quantities, [m.id]: e.target.value })}
                      onFocus={() => {
                        if (!selected.has(m.id)) setSelected(new Set(selected).add(m.id));
                      }}
                      className="text-right tabular"
                    />
                  </div>
                  <span className="w-12 shrink-0 whitespace-nowrap text-[13px] text-muted-foreground">
                    {m.unit}
                  </span>
                  <span className="ml-auto w-24 shrink-0 text-right text-[13px] text-muted-foreground tabular sm:ml-0">
                    {fmtCurrency(qty * Number(m.unit_price))}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="expected-date" className="text-[13px] text-muted-foreground">
            กำหนดรับของ
          </label>
          <Input
            id="expected-date"
            type="date"
            value={expectedDate}
            onChange={(e) => setExpectedDate(e.target.value)}
            className="w-auto"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] text-muted-foreground">
            เลือก {selected.size} รายการ · รวม{" "}
            <span className="font-medium text-foreground tabular">{fmtCurrency(totalValue)}</span>
          </span>
          <Button onClick={submit} disabled={busy || selected.size === 0}>
            <ShoppingCart className="h-4 w-4" />
            {busy ? "กำลังสร้าง…" : "ออกใบขอซื้อ"}
          </Button>
        </div>
      </div>

      <p className="flex items-start gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        <ClipboardList className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        ใบขอซื้อที่สร้างจะมีสถานะ &quot;รออนุมัติ&quot; และจะยังไม่บวกยอดคงเหลือจนกว่าจะกดรับของ
      </p>
    </Card>
  );
}
