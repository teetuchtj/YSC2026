import { TriangleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSiteContext } from "@/lib/site";
import { fmtCurrency, fmtInt } from "@/lib/format";
import type { MaterialRow, PurchaseOrderRow } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ReorderPanel } from "@/components/purchase-orders/reorder-panel";
import { PoTable } from "@/components/purchase-orders/po-table";
import { StatTile } from "@/components/stat-tile";

export const metadata = { title: "ใบสั่งซื้อ" };

export default async function PurchaseOrdersPage() {
  const { site } = await getSiteContext();
  if (!site) return null;

  const supabase = await createClient();
  const [materialsRes, ordersRes] = await Promise.all([
    supabase.from("material_status").select("*").eq("site_id", site.id).order("name"),
    supabase
      .from("purchase_orders")
      .select("*, materials(name, unit), suppliers(name, email)")
      .eq("site_id", site.id)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const failure = materialsRes.error ?? ordersRes.error;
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

  const materials = (materialsRes.data ?? []) as MaterialRow[];
  const orders = (ordersRes.data ?? []) as PurchaseOrderRow[];

  const pending = orders.filter((po) => po.status === "pending");
  const ordered = orders.filter((po) => po.status === "ordered");
  const openValue = [...pending, ...ordered].reduce(
    (sum, po) => sum + Number(po.qty_ordered) * Number(po.unit_price),
    0
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-foreground sm:text-2xl">ใบสั่งซื้อ</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          ออกใบขอซื้อจากรายการที่ถึงจุดสั่งซื้อ และติดตามสถานะจนรับของ · {site.name}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="รออนุมัติ" value={fmtInt(pending.length)} tone={pending.length ? "low" : "default"} />
        <StatTile label="สั่งซื้อแล้ว" value={fmtInt(ordered.length)} />
        <StatTile label="รับของแล้ว" value={fmtInt(orders.filter((po) => po.status === "received").length)} tone="ok" />
        <StatTile label="มูลค่าที่ค้างอยู่" value={fmtCurrency(openValue)} sublabel="ใบที่ยังไม่รับของ" />
      </div>

      <ReorderPanel siteId={site.id} materials={materials} />

      <div>
        <h2 className="mb-3 text-base font-semibold text-foreground">ประวัติการสั่งซื้อ</h2>
        <PoTable siteId={site.id} orders={orders} />
      </div>
    </div>
  );
}
