import { TriangleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSiteContext } from "@/lib/site";
import { fmtDateTime } from "@/lib/format";
import type { AlertLog, AlertSettings, Supplier } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AlertSettingsForm } from "@/components/settings/alert-settings-form";
import { SuppliersPanel } from "@/components/settings/suppliers-panel";
import { SitePanel } from "@/components/settings/site-panel";

export const metadata = { title: "ตั้งค่า" };

export default async function SettingsPage() {
  const { site, sites } = await getSiteContext();
  if (!site) return null;

  const supabase = await createClient();
  const [settingsRes, suppliersRes, logsRes] = await Promise.all([
    supabase.from("alert_settings").select("*").eq("site_id", site.id).maybeSingle(),
    supabase.from("suppliers").select("*").eq("site_id", site.id).order("name"),
    supabase
      .from("alert_logs")
      .select("*")
      .eq("site_id", site.id)
      .order("sent_at", { ascending: false })
      .limit(10),
  ]);

  const failure = settingsRes.error ?? suppliersRes.error ?? logsRes.error;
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

  const logs = (logsRes.data ?? []) as AlertLog[];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-foreground sm:text-2xl">ตั้งค่า</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          การแจ้งเตือน ซัพพลายเออร์ และข้อมูลไซต์งาน · {site.name}
        </p>
      </div>

      <AlertSettingsForm
        siteId={site.id}
        settings={(settingsRes.data ?? null) as AlertSettings | null}
      />

      <Card>
        <CardHeader title="ประวัติการส่งแจ้งเตือน" description="10 ครั้งล่าสุด" />
        {logs.length === 0 ? (
          <EmptyState
            title="ยังไม่มีประวัติการส่ง"
            description="เมื่อระบบส่งอีเมลแจ้งเตือน รายการจะปรากฏที่นี่"
          />
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((log) => (
              <li key={log.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-5 py-3">
                <span className="text-[13px] text-foreground tabular">{fmtDateTime(log.sent_at)}</span>
                <span className="text-[13px] text-muted-foreground">
                  {log.status === "sent"
                    ? `ส่งสำเร็จ · วัสดุ ${log.material_count} รายการ`
                    : `ส่งไม่สำเร็จ: ${log.error ?? "ไม่ทราบสาเหตุ"}`}
                </span>
                <span className="ml-auto truncate text-xs text-muted-foreground" dir="ltr">
                  {log.recipients.join(", ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <SuppliersPanel siteId={site.id} suppliers={(suppliersRes.data ?? []) as Supplier[]} />

      <SitePanel site={site} siteCount={sites.length} />
    </div>
  );
}
