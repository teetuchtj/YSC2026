"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownUp,
  ArrowDown,
  ArrowUp,
  Boxes,
  Download,
  MinusCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { deleteMaterials, recalcUsageRates, updateMaterialField } from "@/app/actions/materials";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/domain";
import { fmtCurrency, fmtDays, fmtInt, fmtNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MaterialRow, MaterialStatus, Supplier } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/field";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { EditableCell } from "./editable-cell";
import { MaterialFormModal } from "./material-form-modal";
import { LogUsageModal } from "./log-usage-modal";

type SortKey =
  | "name"
  | "qty_on_hand"
  | "reorder_point"
  | "usage_rate_per_day"
  | "days_to_stockout"
  | "stock_value"
  | "status";

const SORT_LABEL: Record<SortKey, string> = {
  name: "ชื่อวัสดุ",
  qty_on_hand: "คงเหลือ",
  reorder_point: "จุดสั่งซื้อ",
  usage_rate_per_day: "ใช้/วัน",
  days_to_stockout: "จะหมดใน",
  stock_value: "มูลค่า",
  status: "สถานะ",
};

export function MaterialsTable({
  siteId,
  materials,
  suppliers,
  initialStatus,
}: {
  siteId: string;
  materials: MaterialRow[];
  suppliers: Supplier[];
  initialStatus: MaterialStatus | "all";
}) {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<MaterialStatus | "all">(initialStatus);
  const [supplier, setSupplier] = React.useState("all");
  const [category, setCategory] = React.useState("all");
  const [sort, setSort] = React.useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "status",
    dir: "asc",
  });
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<MaterialRow | null>(null);
  const [usageFor, setUsageFor] = React.useState<MaterialRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const router = useRouter();
  const { toast } = useToast();

  const categories = React.useMemo(
    () => [...new Set(materials.map((m) => m.category).filter(Boolean))].sort() as string[],
    [materials]
  );

  const filtered = React.useMemo(() => {
    const needle = search.trim().toLowerCase();

    const rows = materials.filter((m) => {
      if (status !== "all" && m.status !== status) return false;
      if (supplier !== "all") {
        if (supplier === "none" ? m.supplier_id !== null : m.supplier_id !== supplier) return false;
      }
      if (category !== "all" && (m.category ?? "") !== category) return false;
      if (!needle) return true;
      return (
        m.name.toLowerCase().includes(needle) ||
        (m.code ?? "").toLowerCase().includes(needle) ||
        (m.supplier_name ?? "").toLowerCase().includes(needle) ||
        (m.category ?? "").toLowerCase().includes(needle)
      );
    });

    const factor = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sort.key === "name") return a.name.localeCompare(b.name, "th") * factor;
      if (sort.key === "status") {
        const diff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (diff !== 0) return diff * factor;
        return a.name.localeCompare(b.name, "th");
      }
      // ค่า null (ไม่มีการใช้งาน) ให้ไปท้ายเสมอ ไม่ว่าจะเรียงทางไหน
      const av = a[sort.key] as number | null;
      const bv = b[sort.key] as number | null;
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return (Number(av) - Number(bv)) * factor;
    });
  }, [materials, search, status, supplier, category, sort]);

  const filtersActive =
    search !== "" || status !== "all" || supplier !== "all" || category !== "all";

  const totals = React.useMemo(
    () => ({
      value: filtered.reduce((sum, m) => sum + Number(m.stock_value), 0),
      critical: filtered.filter((m) => m.status === "critical").length,
    }),
    [filtered]
  );

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" || key === "status" ? "asc" : "desc" }
    );
  }

  async function saveField(id: string, field: string, value: string): Promise<boolean> {
    const result = await updateMaterialField(id, field, value);
    if (!result.ok) {
      toast(result.error, "error");
      return false;
    }
    router.refresh();
    return true;
  }

  async function onDeleteSelected() {
    const ids = [...selected];
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `ลบวัสดุ ${ids.length} รายการ?\nประวัติการเบิกและใบสั่งซื้อที่ผูกกับวัสดุเหล่านี้จะถูกลบไปด้วย`
      )
    ) {
      return;
    }

    setBusy(true);
    const result = await deleteMaterials(ids);
    setBusy(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(`ลบแล้ว ${result.data} รายการ`);
    setSelected(new Set());
    router.refresh();
  }

  async function onRecalc() {
    setBusy(true);
    const result = await recalcUsageRates(siteId, 30);
    setBusy(false);

    if (!result.ok) {
      toast(result.error, "error");
      return;
    }
    toast(
      result.data > 0
        ? `อัปเดตอัตราการใช้ต่อวันจากประวัติจริง ${result.data} รายการ`
        : "ยังไม่มีประวัติการเบิกใช้ 30 วันล่าสุดให้คำนวณ",
      result.data > 0 ? "success" : "info"
    );
    router.refresh();
  }

  const exportUrl = `/api/export/materials?site=${siteId}${status !== "all" ? `&status=${status}` : ""}`;
  const allVisibleSelected = filtered.length > 0 && filtered.every((m) => selected.has(m.id));

  return (
    <div className="space-y-4">
      {/* แถบเครื่องมือ: ค้นหา + ตัวกรอง อยู่แถวเดียวเหนือตาราง */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ รหัส หรือซัพพลายเออร์"
              className="pl-9"
              aria-label="ค้นหาวัสดุ"
            />
          </div>

          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as MaterialStatus | "all")}
            aria-label="กรองตามสถานะ"
            className="w-auto"
          >
            <option value="all">ทุกสถานะ</option>
            <option value="critical">{STATUS_LABEL.critical}</option>
            <option value="low">{STATUS_LABEL.low}</option>
            <option value="ok">{STATUS_LABEL.ok}</option>
          </Select>

          <Select
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            aria-label="กรองตามซัพพลายเออร์"
            className="w-auto"
          >
            <option value="all">ทุกซัพพลายเออร์</option>
            <option value="none">ยังไม่ระบุ</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>

          {categories.length > 0 ? (
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="กรองตามหมวดหมู่"
              className="w-auto"
            >
              <option value="all">ทุกหมวดหมู่</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          ) : null}

          {filtersActive ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setStatus("all");
                setSupplier("all");
                setCategory("all");
              }}
            >
              <X className="h-4 w-4" />
              ล้างตัวกรอง
            </Button>
          ) : null}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onRecalc} disabled={busy}>
              <RefreshCw className={cn("h-4 w-4", busy && "animate-spin")} />
              คำนวณอัตราการใช้จริง
            </Button>
            <a href={exportUrl}>
              <Button variant="secondary" size="sm">
                <Download className="h-4 w-4" />
                Excel
              </Button>
            </a>
            <a href={`/print/materials?site=${siteId}`} target="_blank" rel="noopener">
              <Button variant="secondary" size="sm">
                <Printer className="h-4 w-4" />
                PDF
              </Button>
            </a>
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              เพิ่มวัสดุ
            </Button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 px-0.5 text-[13px] text-muted-foreground">
          <span>
            แสดง <span className="text-foreground tabular">{fmtInt(filtered.length)}</span> จาก{" "}
            {fmtInt(materials.length)} รายการ
          </span>
          <span>
            มูลค่ารวม <span className="text-foreground tabular">{fmtCurrency(totals.value)}</span>
          </span>
          {totals.critical > 0 ? (
            <span className="text-critical">วิกฤต {fmtInt(totals.critical)} รายการ</span>
          ) : null}
        </div>
      </Card>

      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface px-4 py-2.5">
          <span className="text-[13px] text-foreground">เลือกไว้ {selected.size} รายการ</span>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
            ยกเลิกการเลือก
          </Button>
          <Button variant="danger" size="sm" onClick={onDeleteSelected} disabled={busy}>
            <Trash2 className="h-4 w-4" />
            ลบที่เลือก
          </Button>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Boxes className="h-10 w-10" />}
            title={filtersActive ? "ไม่พบวัสดุที่ตรงกับตัวกรอง" : "ยังไม่มีวัสดุในไซต์งานนี้"}
            description={
              filtersActive
                ? "ลองล้างตัวกรองหรือเปลี่ยนคำค้นหา"
                : "นำเข้าจากไฟล์ Excel/CSV หรือเพิ่มทีละรายการก็ได้"
            }
            action={
              filtersActive ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    setStatus("all");
                    setSupplier("all");
                    setCategory("all");
                  }}
                >
                  ล้างตัวกรอง
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  เพิ่มวัสดุ
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* ตาราง — จอกลางขึ้นไป */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted/50 text-left text-xs text-muted-foreground">
                    <th className="w-10 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked ? new Set(filtered.map((m) => m.id)) : new Set()
                          )
                        }
                        aria-label="เลือกทั้งหมดที่แสดงอยู่"
                      />
                    </th>
                    <SortableTh sortKey="name" sort={sort} onSort={toggleSort} className="min-w-[220px]" />
                    <th className="px-3 py-2.5 font-medium">หน่วย</th>
                    <SortableTh sortKey="qty_on_hand" sort={sort} onSort={toggleSort} align="right" />
                    <SortableTh sortKey="reorder_point" sort={sort} onSort={toggleSort} align="right" />
                    <SortableTh sortKey="usage_rate_per_day" sort={sort} onSort={toggleSort} align="right" />
                    <SortableTh sortKey="days_to_stockout" sort={sort} onSort={toggleSort} align="right" />
                    <SortableTh sortKey="status" sort={sort} onSort={toggleSort} />
                    <th className="px-3 py-2.5 text-right font-medium">แนะนำสั่ง</th>
                    <th className="px-3 py-2.5 text-right font-medium">ราคา/หน่วย</th>
                    <SortableTh sortKey="stock_value" sort={sort} onSort={toggleSort} align="right" />
                    <th className="px-3 py-2.5 font-medium">ซัพพลายเออร์</th>
                    {/* ตรึงคอลัมน์จัดการไว้ขวาสุด ตารางกว้างเกินจอจึงต้องเลื่อนแนวนอน */}
                    <th className="sticky right-0 z-10 w-20 bg-surface-muted px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((m) => (
                    <tr
                      key={m.id}
                      className={cn(
                        "transition-colors hover:bg-surface-muted/40",
                        selected.has(m.id) && "bg-surface-muted/60"
                      )}
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selected.has(m.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(m.id);
                            else next.delete(m.id);
                            setSelected(next);
                          }}
                          aria-label={`เลือก ${m.name}`}
                        />
                      </td>

                      <td className="px-3 py-2">
                        <EditableCell
                          ariaLabel={`ชื่อวัสดุ ${m.name}`}
                          value={m.name}
                          display={
                            <span className="block">
                              <span className="block truncate font-medium text-foreground">
                                {m.name}
                              </span>
                              {m.code || m.category ? (
                                <span className="block truncate text-xs text-muted-foreground">
                                  {[m.code, m.category].filter(Boolean).join(" · ")}
                                </span>
                              ) : null}
                            </span>
                          }
                          onSave={(v) => saveField(m.id, "name", v)}
                        />
                      </td>

                      <td className="whitespace-nowrap px-3 py-2">
                        <EditableCell
                          ariaLabel={`หน่วยของ ${m.name}`}
                          value={m.unit}
                          display={<span className="text-muted-foreground">{m.unit}</span>}
                          onSave={(v) => saveField(m.id, "unit", v)}
                        />
                      </td>

                      <NumericCell
                        name={m.name}
                        label="จำนวนคงเหลือ"
                        field="qty_on_hand"
                        value={m.qty_on_hand}
                        onSave={saveField}
                        id={m.id}
                        strong
                      />
                      <NumericCell
                        name={m.name}
                        label="จุดสั่งซื้อ"
                        field="reorder_point"
                        value={m.reorder_point}
                        onSave={saveField}
                        id={m.id}
                      />
                      <NumericCell
                        name={m.name}
                        label="อัตราการใช้ต่อวัน"
                        field="usage_rate_per_day"
                        value={m.usage_rate_per_day}
                        onSave={saveField}
                        id={m.id}
                      />

                      <td className="px-3 py-2 text-right tabular">
                        <span
                          className={cn(
                            m.days_to_stockout !== null && m.days_to_stockout <= 3
                              ? "text-critical"
                              : "text-muted-foreground"
                          )}
                        >
                          {fmtDays(m.days_to_stockout)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2">
                        <StatusBadge status={m.status} />
                      </td>

                      <td className="px-3 py-2 text-right tabular">
                        {m.suggested_order_qty > 0 ? (
                          <span className="font-medium text-foreground">
                            {fmtNumber(m.suggested_order_qty)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                        {m.open_po_qty > 0 ? (
                          <span className="block text-[11px] text-muted-foreground">
                            สั่งค้าง {fmtNumber(m.open_po_qty)}
                          </span>
                        ) : null}
                      </td>

                      <NumericCell
                        name={m.name}
                        label="ราคาต่อหน่วย"
                        field="unit_price"
                        value={m.unit_price}
                        onSave={saveField}
                        id={m.id}
                      />

                      <td className="px-3 py-2 text-right tabular text-muted-foreground">
                        {fmtCurrency(m.stock_value)}
                      </td>

                      <td className="max-w-[170px] min-w-[130px] px-3 py-2">
                        <span className="block truncate text-muted-foreground">
                          {m.supplier_name ?? "-"}
                        </span>
                      </td>

                      <td className="sticky right-0 z-10 bg-surface px-3 py-2 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)]">
                        <div className="flex justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setUsageFor(m)}
                            className="rounded p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                            aria-label={`บันทึกการเบิก ${m.name}`}
                            title="บันทึกการเบิกใช้"
                          >
                            <MinusCircle className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(m);
                              setFormOpen(true);
                            }}
                            className="rounded p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                            aria-label={`แก้ไข ${m.name}`}
                            title="แก้ไขทั้งรายการ"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* การ์ด — มือถือ */}
          <div className="space-y-2.5 md:hidden">
            {filtered.map((m) => (
              <Card key={m.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{m.name}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[m.code, m.category, m.supplier_name].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </div>
                  <StatusBadge status={m.status} />
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                  <Stat label="คงเหลือ" value={`${fmtNumber(m.qty_on_hand)} ${m.unit}`} strong />
                  <Stat label="จุดสั่งซื้อ" value={`${fmtNumber(m.reorder_point)} ${m.unit}`} />
                  <Stat label="ใช้ต่อวัน" value={`${fmtNumber(m.usage_rate_per_day)} ${m.unit}`} />
                  <Stat label="จะหมดใน" value={fmtDays(m.days_to_stockout)} />
                  <Stat
                    label="แนะนำสั่ง"
                    value={
                      m.suggested_order_qty > 0 ? `${fmtNumber(m.suggested_order_qty)} ${m.unit}` : "-"
                    }
                  />
                  <Stat label="มูลค่า" value={fmtCurrency(m.stock_value)} />
                </dl>

                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setUsageFor(m)}>
                    <MinusCircle className="h-4 w-4" />
                    เบิกใช้
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditing(m);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                    แก้ไข
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <MaterialFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        siteId={siteId}
        suppliers={suppliers}
        material={editing}
      />
      <LogUsageModal material={usageFor} onClose={() => setUsageFor(null)} />
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("tabular", strong ? "font-medium text-foreground" : "text-foreground")}>
        {value}
      </dd>
    </div>
  );
}

function NumericCell({
  id,
  name,
  label,
  field,
  value,
  onSave,
  strong,
}: {
  id: string;
  name: string;
  label: string;
  field: string;
  value: number;
  onSave: (id: string, field: string, value: string) => Promise<boolean>;
  strong?: boolean;
}) {
  return (
    <td className="px-3 py-2 text-right">
      <EditableCell
        ariaLabel={`${label}ของ ${name}`}
        value={String(value)}
        type="number"
        align="right"
        display={
          <span className={cn("tabular", strong && "font-medium text-foreground")}>
            {fmtNumber(value)}
          </span>
        }
        onSave={(v) => onSave(id, field, v)}
      />
    </td>
  );
}

function SortableTh({
  sortKey,
  sort,
  onSort,
  align = "left",
  className,
}: {
  sortKey: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowDownUp : sort.dir === "asc" ? ArrowUp : ArrowDown;

  return (
    <th
      className={cn("px-3 py-2.5 font-medium", align === "right" && "text-right", className)}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 hover:text-foreground",
          active && "text-foreground",
          align === "right" && "flex-row-reverse"
        )}
      >
        {SORT_LABEL[sortKey]}
        <Icon className="h-3 w-3" />
      </button>
    </th>
  );
}
