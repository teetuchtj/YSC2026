import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { STATUS_LABEL } from "@/lib/domain";
import { fmtCurrency, fmtDays, fmtInt, fmtNumber } from "@/lib/format";
import type { MaterialRow, MaterialStatus } from "@/lib/types";
import { PrintReportHeader } from "@/components/print-report-header";

export const dynamic = "force-dynamic";

export default async function PrintMaterialsPage({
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
    .from("material_status")
    .select("*")
    .eq("site_id", params.site)
    .order("name");

  const statusFilter = params.status as MaterialStatus | undefined;
  if (statusFilter && ["ok", "low", "critical"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data } = await query;
  const materials = (data ?? []) as MaterialRow[];
  const totalValue = materials.reduce((sum, m) => sum + Number(m.stock_value), 0);
  const criticalCount = materials.filter((m) => m.status === "critical").length;

  return (
    <div>
      <PrintReportHeader
        title="รายงานสต๊อกวัสดุก่อสร้าง"
        siteName={site.name}
        location={site.location}
        meta={`${fmtInt(materials.length)} รายการ · มูลค่ารวม ${fmtCurrency(totalValue)}`}
      />

      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-y border-border text-left">
            <th className="px-2 py-1.5 font-semibold">รหัส</th>
            <th className="px-2 py-1.5 font-semibold">ชื่อวัสดุ</th>
            <th className="px-2 py-1.5 font-semibold">หน่วย</th>
            <th className="px-2 py-1.5 text-right font-semibold">คงเหลือ</th>
            <th className="px-2 py-1.5 text-right font-semibold">จุดสั่งซื้อ</th>
            <th className="px-2 py-1.5 text-right font-semibold">ใช้/วัน</th>
            <th className="px-2 py-1.5 text-right font-semibold">จะหมดใน</th>
            <th className="px-2 py-1.5 font-semibold">สถานะ</th>
            <th className="px-2 py-1.5 text-right font-semibold">แนะนำสั่ง</th>
            <th className="px-2 py-1.5 text-right font-semibold">ราคา/หน่วย</th>
            <th className="px-2 py-1.5 text-right font-semibold">มูลค่า</th>
            <th className="px-2 py-1.5 font-semibold">ซัพพลายเออร์</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((m) => (
            <tr key={m.id} className="border-b border-border">
              <td className="px-2 py-1 text-muted-foreground">{m.code ?? "-"}</td>
              <td className="px-2 py-1 font-medium">{m.name}</td>
              <td className="px-2 py-1">{m.unit}</td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(m.qty_on_hand)}</td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(m.reorder_point)}</td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(m.usage_rate_per_day)}</td>
              <td className="px-2 py-1 text-right tabular">{fmtDays(m.days_to_stockout)}</td>
              <td className="px-2 py-1">{STATUS_LABEL[m.status]}</td>
              <td className="px-2 py-1 text-right tabular">
                {m.suggested_order_qty > 0 ? fmtNumber(m.suggested_order_qty) : "-"}
              </td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(m.unit_price)}</td>
              <td className="px-2 py-1 text-right tabular">{fmtNumber(m.stock_value)}</td>
              <td className="px-2 py-1 text-muted-foreground">{m.supplier_name ?? "-"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-border font-semibold">
            <td className="px-2 py-1.5" colSpan={10}>
              รวมทั้งหมด {fmtInt(materials.length)} รายการ (วิกฤต {fmtInt(criticalCount)} รายการ)
            </td>
            <td className="px-2 py-1.5 text-right tabular">{fmtNumber(totalValue)}</td>
            <td />
          </tr>
        </tfoot>
      </table>

      <p className="mt-4 text-[10px] text-muted-foreground">
        สถานะคำนวณจากจุดสั่งซื้อ: วิกฤต = คงเหลือถึงหรือต่ำกว่าจุดสั่งซื้อ,
        ใกล้หมด = สูงกว่าจุดสั่งซื้อไม่เกิน 25% หรือของจะหมดก่อนของใหม่มาถึง,
        ปกติ = นอกเหนือจากนั้น
      </p>
    </div>
  );
}
