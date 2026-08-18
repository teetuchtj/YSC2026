import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PO_STATUS_LABEL } from "@/lib/domain";
import { fmtCurrency, fmtDate, fmtInt, fmtNumber } from "@/lib/format";
import type { PoStatus, PurchaseOrderRow } from "@/lib/types";
import { PrintReportHeader } from "@/components/print-report-header";

export const dynamic = "force-dynamic";

export default async function PrintPurchaseOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ site?: string; status?: string }>;
}) {
  const params = await searchParams;
  if (!params.site) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: site } = await supabase
    .from("sites")
    .select("name, location")
    .eq("id", params.site)
    .maybeSingle();

  if (!site) notFound();

  let query = supabase
    .from("purchase_orders")
    .select("*, materials(name, unit), suppliers(name, email)")
    .eq("site_id", params.site)
    .order("created_at", { ascending: false });

  const statusFilter = params.status as PoStatus | undefined;
  if (statusFilter && ["pending", "ordered", "received", "cancelled"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data } = await query;
  const orders = (data ?? []) as PurchaseOrderRow[];
  const total = orders.reduce((sum, po) => sum + Number(po.qty_ordered) * Number(po.unit_price), 0);

  return (
    <div>
      <PrintReportHeader
        title="รายงานใบสั่งซื้อวัสดุ"
        siteName={site.name}
        location={site.location}
        meta={`${fmtInt(orders.length)} ใบ · มูลค่ารวม ${fmtCurrency(total)}`}
      />

      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-y border-border text-left">
            <th className="px-2 py-1.5 font-semibold">เลขที่</th>
            <th className="px-2 py-1.5 font-semibold">วันที่สร้าง</th>
            <th className="px-2 py-1.5 font-semibold">วัสดุ</th>
            <th className="px-2 py-1.5 text-right font-semibold">จำนวน</th>
            <th className="px-2 py-1.5 font-semibold">หน่วย</th>
            <th className="px-2 py-1.5 text-right font-semibold">ราคา/หน่วย</th>
            <th className="px-2 py-1.5 text-right font-semibold">รวม</th>
            <th className="px-2 py-1.5 font-semibold">ซัพพลายเออร์</th>
            <th className="px-2 py-1.5 font-semibold">กำหนดรับ</th>
            <th className="px-2 py-1.5 font-semibold">สถานะ</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((po) => (
            <tr key={po.id} className="border-b border-border">
              <td className="px-2 py-1 font-medium tabular">{po.po_number}</td>
              <td className="px-2 py-1 tabular">{fmtDate(po.created_at)}</td>
              <td className="px-2 py-1">{po.materials?.name ?? "-"}</td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(po.qty_ordered)}</td>
              <td className="px-2 py-1">{po.materials?.unit ?? "-"}</td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(po.unit_price)}</td>
              <td className="px-2 py-1 text-right tabular">
                {fmtNumber(Number(po.qty_ordered) * Number(po.unit_price))}
              </td>
              <td className="px-2 py-1 text-muted-foreground">{po.suppliers?.name ?? "-"}</td>
              <td className="px-2 py-1 tabular">
                {po.expected_date ? fmtDate(po.expected_date) : "-"}
              </td>
              <td className="px-2 py-1">{PO_STATUS_LABEL[po.status]}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-border font-semibold">
            <td className="px-2 py-1.5" colSpan={6}>
              รวมทั้งหมด {fmtInt(orders.length)} ใบ
            </td>
            <td className="px-2 py-1.5 text-right tabular">{fmtNumber(total)}</td>
            <td colSpan={3} />
          </tr>
        </tfoot>
      </table>

      <div className="mt-10 grid grid-cols-3 gap-8 text-[11px]">
        {["ผู้จัดทำ", "ผู้ตรวจสอบ", "ผู้อนุมัติ"].map((role) => (
          <div key={role}>
            <div className="h-12 border-b border-border" />
            <p className="mt-1 text-center text-muted-foreground">{role}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
