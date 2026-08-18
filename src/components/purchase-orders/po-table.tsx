"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardList,
  Download,
  PackageCheck,
  Printer,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  deletePurchaseOrder,
  setPurchaseOrderStatus,
} from "@/app/actions/purchase-orders";
import { PO_STATUS_LABEL } from "@/lib/domain";
import { fmtCurrency, fmtDate, fmtInt, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PoStatus, PurchaseOrderRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { PoStatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";

const STATUS_OPTIONS: Array<PoStatus | "all"> = ["all", "pending", "ordered", "received", "cancelled"];

export function PoTable({
  siteId,
  orders,
}: {
  siteId: string;
  orders: PurchaseOrderRow[];
}) {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<PoStatus | "all">("all");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const router = useRouter();
  const { toast } = useToast();

  const filtered = React.useMemo(() => {
    const needle = search.trim().toLowerCase();
    return orders.filter((po) => {
      if (status !== "all" && po.status !== status) return false;
      if (!needle) return true;
      return (
        po.po_number.toLowerCase().includes(needle) ||
        (po.materials?.name ?? "").toLowerCase().includes(needle) ||
        (po.suppliers?.name ?? "").toLowerCase().includes(needle)
      );
    });
  }, [orders, search, status]);

  const totals = React.useMemo(
    () => filtered.reduce((sum, po) => sum + Number(po.qty_ordered) * Number(po.unit_price), 0),
    [filtered]
  );

  async function changeStatus(po: PurchaseOrderRow, next: PoStatus) {
    if (next === "received") {
      const confirmed = window.confirm(
        `รับของเข้าคลัง?\n${po.materials?.name ?? ""} จำนวน ${fmtNumber(po.qty_ordered)} ${po.materials?.unit ?? ""}\n\nยอดคงเหลือของวัสดุจะถูกบวกเพิ่มทันที`
      );
      if (!confirmed) return;
    }
    if (next === "cancelled" && !window.confirm(`ยกเลิกใบสั่งซื้อ ${po.po_number}?`)) return;

    setBusyId(po.id);
    const result = await setPurchaseOrderStatus(po.id, next);
    setBusyId(null);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(
      next === "received"
        ? `รับของเข้าคลังแล้ว — เพิ่มสต๊อก ${fmtNumber(po.qty_ordered)} ${po.materials?.unit ?? ""}`
        : `เปลี่ยนสถานะเป็น "${PO_STATUS_LABEL[next]}" แล้ว`
    );
    router.refresh();
  }

  async function remove(po: PurchaseOrderRow) {
    if (!window.confirm(`ลบใบสั่งซื้อ ${po.po_number}? การลบนี้ย้อนกลับไม่ได้`)) return;

    setBusyId(po.id);
    const result = await deletePurchaseOrder(po.id);
    setBusyId(null);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast("ลบใบสั่งซื้อแล้ว");
    router.refresh();
  }

  const exportUrl = `/api/export/purchase-orders?site=${siteId}${status !== "all" ? `&status=${status}` : ""}`;

  return (
    <div className="space-y-4">
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่ใบสั่งซื้อ หรือชื่อวัสดุ"
              className="pl-9"
              aria-label="ค้นหาใบสั่งซื้อ"
            />
          </div>

          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as PoStatus | "all")}
            aria-label="กรองตามสถานะ"
            className="w-auto"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option === "all" ? "ทุกสถานะ" : PO_STATUS_LABEL[option]}
              </option>
            ))}
          </Select>

          <div className="ml-auto flex items-center gap-2">
            <a href={exportUrl}>
              <Button variant="secondary" size="sm">
                <Download className="h-4 w-4" />
                Excel
              </Button>
            </a>
            <a href={`/print/purchase-orders?site=${siteId}`} target="_blank" rel="noopener">
              <Button variant="secondary" size="sm">
                <Printer className="h-4 w-4" />
                PDF
              </Button>
            </a>
          </div>
        </div>

        <p className="mt-2.5 px-0.5 text-[13px] text-muted-foreground">
          แสดง <span className="text-foreground tabular">{fmtInt(filtered.length)}</span> จาก{" "}
          {fmtInt(orders.length)} ใบ · มูลค่ารวม{" "}
          <span className="text-foreground tabular">{fmtCurrency(totals)}</span>
        </p>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardList className="h-10 w-10" />}
            title={orders.length === 0 ? "ยังไม่มีใบสั่งซื้อ" : "ไม่พบใบสั่งซื้อที่ตรงกับตัวกรอง"}
            description={
              orders.length === 0
                ? "เลือกวัสดุจากรายการที่ต้องสั่งซื้อด้านบน แล้วกดออกใบขอซื้อ"
                : "ลองเปลี่ยนคำค้นหาหรือสถานะที่กรอง"
            }
          />
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/50 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">เลขที่</th>
                    <th className="px-4 py-2.5 font-medium">วัสดุ</th>
                    <th className="px-4 py-2.5 text-right font-medium">จำนวน</th>
                    <th className="px-4 py-2.5 text-right font-medium">ราคา/หน่วย</th>
                    <th className="px-4 py-2.5 text-right font-medium">รวม</th>
                    <th className="px-4 py-2.5 font-medium">ซัพพลายเออร์</th>
                    <th className="px-4 py-2.5 font-medium">กำหนดรับ</th>
                    <th className="px-4 py-2.5 font-medium">สถานะ</th>
                    {/* ตรึงคอลัมน์จัดการไว้ขวาสุด ตารางกว้างเกินจอจึงต้องเลื่อนแนวนอน */}
                    <th className="sticky right-0 z-10 w-[230px] bg-surface-muted px-4 py-2.5 text-right font-medium">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((po) => (
                    <tr key={po.id} className="hover:bg-surface-muted/40">
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span className="font-medium text-foreground tabular">{po.po_number}</span>
                        <span className="block text-xs text-muted-foreground">
                          {fmtDate(po.created_at)}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-4 py-2.5">
                        <span className="block truncate text-foreground">
                          {po.materials?.name ?? "(วัสดุถูกลบแล้ว)"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular">
                        {fmtNumber(po.qty_ordered)} {po.materials?.unit ?? ""}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular text-muted-foreground">
                        {fmtNumber(po.unit_price)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular">
                        {fmtCurrency(Number(po.qty_ordered) * Number(po.unit_price))}
                      </td>
                      <td className="max-w-[170px] min-w-[130px] px-4 py-2.5">
                        <span className="block truncate text-muted-foreground">
                          {po.suppliers?.name ?? "-"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                        {po.expected_date ? fmtDate(po.expected_date) : "-"}
                      </td>
                      <td className="px-4 py-2.5">
                        <PoStatusBadge status={po.status} />
                        {po.received_at ? (
                          <span className="block text-xs text-muted-foreground">
                            รับ {fmtDate(po.received_at)}
                          </span>
                        ) : null}
                      </td>
                      <td className="sticky right-0 z-10 w-[230px] bg-surface px-4 py-2.5 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)]">
                        <PoActions
                          po={po}
                          busy={busyId === po.id}
                          onChangeStatus={changeStatus}
                          onRemove={remove}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-2.5 md:hidden">
            {filtered.map((po) => (
              <Card key={po.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground tabular">{po.po_number}</p>
                    <p className="mt-0.5 truncate text-sm text-foreground">
                      {po.materials?.name ?? "(วัสดุถูกลบแล้ว)"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {fmtNumber(po.qty_ordered)} {po.materials?.unit ?? ""} ·{" "}
                      {fmtCurrency(Number(po.qty_ordered) * Number(po.unit_price))}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {po.suppliers?.name ?? "ไม่ระบุซัพพลายเออร์"}
                      {po.expected_date ? ` · กำหนดรับ ${fmtDate(po.expected_date)}` : ""}
                    </p>
                  </div>
                  <PoStatusBadge status={po.status} />
                </div>
                <div className="mt-3">
                  <PoActions
                    po={po}
                    busy={busyId === po.id}
                    onChangeStatus={changeStatus}
                    onRemove={remove}
                  />
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PoActions({
  po,
  busy,
  onChangeStatus,
  onRemove,
}: {
  po: PurchaseOrderRow;
  busy: boolean;
  onChangeStatus: (po: PurchaseOrderRow, next: PoStatus) => void;
  onRemove: (po: PurchaseOrderRow) => void;
}) {
  const open = po.status === "pending" || po.status === "ordered";

  return (
    <div className={cn("flex flex-wrap items-center justify-end gap-1.5", busy && "opacity-50")}>
      {po.status === "pending" ? (
        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => onChangeStatus(po, "ordered")}
        >
          <Send className="h-3.5 w-3.5" />
          สั่งซื้อแล้ว
        </Button>
      ) : null}

      {open ? (
        <Button size="sm" disabled={busy} onClick={() => onChangeStatus(po, "received")}>
          <PackageCheck className="h-3.5 w-3.5" />
          รับของ
        </Button>
      ) : null}

      {open ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onChangeStatus(po, "cancelled")}
          className="rounded p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          aria-label={`ยกเลิกใบสั่งซื้อ ${po.po_number}`}
          title="ยกเลิก"
        >
          <XCircle className="h-4 w-4" />
        </button>
      ) : null}

      {po.status !== "received" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onRemove(po)}
          className="rounded p-1.5 text-muted-foreground hover:bg-critical-bg hover:text-critical"
          aria-label={`ลบใบสั่งซื้อ ${po.po_number}`}
          title="ลบ"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
