import { TriangleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSiteContext } from "@/lib/site";
import type { MaterialRow, MaterialStatus, Supplier } from "@/lib/types";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MaterialsTable } from "@/components/materials/materials-table";

export const metadata = { title: "รายการวัสดุ" };

const STATUSES: MaterialStatus[] = ["ok", "low", "critical"];

export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { site } = await getSiteContext();
  if (!site) return null;

  const params = await searchParams;
  const initialStatus = STATUSES.includes(params.status as MaterialStatus)
    ? (params.status as MaterialStatus)
    : "all";

  const supabase = await createClient();
  const [materialsRes, suppliersRes] = await Promise.all([
    supabase.from("material_status").select("*").eq("site_id", site.id).order("name"),
    supabase.from("suppliers").select("*").eq("site_id", site.id).order("name"),
  ]);

  const failure = materialsRes.error ?? suppliersRes.error;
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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-foreground sm:text-2xl">รายการวัสดุ</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          คลิกที่ตัวเลขหรือชื่อในตารางเพื่อแก้ไขได้ทันที · {site.name}
        </p>
      </div>

      <MaterialsTable
        siteId={site.id}
        materials={(materialsRes.data ?? []) as MaterialRow[]}
        suppliers={(suppliersRes.data ?? []) as Supplier[]}
        initialStatus={initialStatus}
      />
    </div>
  );
}
