import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  ClipboardList,
  Coins,
  ArrowRight,
  TriangleAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSiteContext } from "@/lib/site";
import { fmtCurrency, fmtDays, fmtInt, fmtNumber } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/domain";
import type { MaterialRow, SiteSummary } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/card";
import { StatTile } from "@/components/stat-tile";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { StockVsReorderChart } from "@/components/charts/stock-vs-reorder-chart";
import { UsageTrendChart, type UsagePoint } from "@/components/charts/usage-trend-chart";
import { StockValueChart, type CategoryValue } from "@/components/charts/stock-value-chart";

export const metadata = { title: "แดชบอร์ด" };

const TREND_DAYS = 30;

export default async function DashboardPage() {
  const { site } = await getSiteContext();
  if (!site) return null;

  const supabase = await createClient();

  const [summaryRes, materialsRes, trendRes, categoryRes] = await Promise.all([
    supabase.from("site_summary").select("*").eq("site_id", site.id).maybeSingle(),
    supabase.from("material_status").select("*").eq("site_id", site.id).order("name"),
    supabase.rpc("usage_trend", { p_site_id: site.id, p_days: TREND_DAYS }),
    supabase.rpc("stock_value_by_category", { p_site_id: site.id }),
  ]);

  const failure =
    summaryRes.error ?? materialsRes.error ?? trendRes.error ?? categoryRes.error ?? null;

  if (failure) {
    return (
      <Card>
        <EmptyState
          icon={<TriangleAlert className="h-8 w-8" />}
          title="โหลดข้อมูลไม่สำเร็จ"
          description={failure.message}
        />
      </Card>
    );
  }

  const summary = (summaryRes.data ?? null) as SiteSummary | null;
  const materials = (materialsRes.data ?? []) as MaterialRow[];
  const trend = (trendRes.data ?? []) as UsagePoint[];
  const categories = (categoryRes.data ?? []) as CategoryValue[];

  const needsOrder = materials
    .filter((m) => m.suggested_order_qty > 0)
    .sort((a, b) => {
      const rank = (m: MaterialRow) => (m.status === "critical" ? 0 : m.status === "low" ? 1 : 2);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return (a.days_to_stockout ?? Infinity) - (b.days_to_stockout ?? Infinity);
    })
    .slice(0, 8);

  if (materials.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeading site={site.name} location={site.location} />
        <Card>
          <EmptyState
            icon={<Boxes className="h-10 w-10" />}
            title="ยังไม่มีวัสดุในไซต์งานนี้"
            description="เริ่มต้นด้วยการนำเข้ารายการวัสดุจากไฟล์ Excel หรือ CSV ที่คุณใช้อยู่แล้ว"
            action={
              <Link href="/import">
                <Button>
                  นำเข้าข้อมูลวัสดุ
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  const criticalTotal = (summary?.critical_count ?? 0) + (summary?.low_count ?? 0);

  return (
    <div className="space-y-6">
      <PageHeading site={site.name} location={site.location} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="มูลค่าสต๊อกรวม"
          value={fmtCurrency(summary?.total_stock_value ?? 0)}
          sublabel={`จากวัสดุ ${fmtInt(summary?.material_count ?? 0)} รายการ`}
          icon={<Coins className="h-4 w-4" />}
        />
        <StatTile
          label="ต้องสั่งซื้อ"
          value={fmtInt(summary?.reorder_count ?? 0)}
          sublabel={`มูลค่าประมาณ ${fmtCurrency(summary?.suggested_order_value ?? 0)}`}
          icon={<ClipboardList className="h-4 w-4" />}
          tone={(summary?.reorder_count ?? 0) > 0 ? "low" : "default"}
          href="/purchase-orders"
        />
        <StatTile
          label="วัสดุวิกฤต"
          value={fmtInt(summary?.critical_count ?? 0)}
          sublabel="ถึงหรือต่ำกว่าจุดสั่งซื้อ"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={(summary?.critical_count ?? 0) > 0 ? "critical" : "default"}
          href="/materials?status=critical"
        />
        <StatTile
          label="ต้องเฝ้าระวัง"
          value={fmtInt(criticalTotal)}
          sublabel={`ปกติ ${fmtInt(summary?.ok_count ?? 0)} รายการ`}
          icon={<Boxes className="h-4 w-4" />}
          tone={criticalTotal > 0 ? "low" : "ok"}
          href="/materials?status=low"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title="ระดับสต๊อกเทียบจุดสั่งซื้อ"
            description="แสดงเป็นเปอร์เซ็นต์ของจุดสั่งซื้อ เพื่อเทียบวัสดุที่ใช้หน่วยนับต่างกันได้"
          />
          <div className="p-2 sm:p-4">
            <StockVsReorderChart materials={materials} />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="ต้องสั่งซื้อ"
            description="เรียงตามความเร่งด่วน"
            action={
              <Link href="/purchase-orders">
                <Button size="sm" variant="secondary">
                  ออกใบสั่งซื้อ
                </Button>
              </Link>
            }
          />
          {needsOrder.length === 0 ? (
            <EmptyState title="สต๊อกเพียงพอทุกรายการ" description="ยังไม่มีวัสดุที่ถึงจุดสั่งซื้อ" />
          ) : (
            <ul className="divide-y divide-border">
              {needsOrder.map((m) => (
                <li key={m.id} className="flex items-start gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{m.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      คงเหลือ {fmtNumber(m.qty_on_hand)} {m.unit} · หมดใน {fmtDays(m.days_to_stockout)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge status={m.status} />
                    <p className="mt-1 text-xs text-muted-foreground tabular">
                      แนะนำสั่ง {fmtNumber(m.suggested_order_qty)} {m.unit}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader
            title={`แนวโน้มการใช้วัสดุ ${TREND_DAYS} วันย้อนหลัง`}
            description="วัดเป็นมูลค่าที่เบิกใช้ต่อวัน เพราะวัสดุแต่ละชนิดใช้หน่วยนับต่างกัน"
          />
          <div className="p-2 sm:p-4">
            <UsageTrendChart data={trend} />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="มูลค่าสต๊อกตามหมวดหมู่" description="8 หมวดที่มีมูลค่าสูงสุด" />
          <div className="p-2 sm:p-4">
            <StockValueChart data={categories} />
          </div>
        </Card>
      </div>

      {/* ตารางสรุปแทนกราฟ สำหรับผู้ที่แยกสีไม่ได้หรือใช้โปรแกรมอ่านหน้าจอ */}
      <Card>
        <CardHeader
          title="สรุปสถานะทั้งหมด"
          description="ข้อมูลเดียวกับกราฟด้านบนในรูปแบบตาราง"
          action={
            <Link href="/materials">
              <Button size="sm" variant="secondary">
                ดูรายการทั้งหมด
              </Button>
            </Link>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">สถานะ</th>
                <th className="px-5 py-2.5 text-right font-medium">จำนวนวัสดุ</th>
                <th className="px-5 py-2.5 text-right font-medium">มูลค่าสต๊อก</th>
                <th className="px-5 py-2.5 text-right font-medium">แนะนำสั่งซื้อ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(["critical", "low", "ok"] as const).map((status) => {
                const rows = materials.filter((m) => m.status === status);
                const value = rows.reduce((sum, m) => sum + Number(m.stock_value), 0);
                const orderValue = rows.reduce(
                  (sum, m) => sum + Number(m.suggested_order_qty) * Number(m.unit_price),
                  0
                );
                return (
                  <tr key={status}>
                    <td className="px-5 py-2.5">
                      <StatusBadge status={status} />
                    </td>
                    <td className="px-5 py-2.5 text-right tabular">{fmtInt(rows.length)}</td>
                    <td className="px-5 py-2.5 text-right tabular">{fmtCurrency(value)}</td>
                    <td className="px-5 py-2.5 text-right tabular">
                      {orderValue > 0 ? fmtCurrency(orderValue) : "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-medium">
                <td className="px-5 py-2.5">รวมทั้งหมด</td>
                <td className="px-5 py-2.5 text-right tabular">{fmtInt(materials.length)}</td>
                <td className="px-5 py-2.5 text-right tabular">
                  {fmtCurrency(summary?.total_stock_value ?? 0)}
                </td>
                <td className="px-5 py-2.5 text-right tabular">
                  {fmtCurrency(summary?.suggested_order_value ?? 0)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="sr-only">
          สรุปสถานะวัสดุ: {STATUS_LABEL.critical} {summary?.critical_count ?? 0} รายการ,{" "}
          {STATUS_LABEL.low} {summary?.low_count ?? 0} รายการ, {STATUS_LABEL.ok}{" "}
          {summary?.ok_count ?? 0} รายการ
        </p>
      </Card>
    </div>
  );
}

function PageHeading({ site, location }: { site: string; location: string | null }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-foreground sm:text-2xl">แดชบอร์ด</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {site}
          {location ? ` · ${location}` : ""}
        </p>
      </div>
      <Link href="/import">
        <Button variant="secondary" size="sm">
          นำเข้าข้อมูล
        </Button>
      </Link>
    </div>
  );
}
