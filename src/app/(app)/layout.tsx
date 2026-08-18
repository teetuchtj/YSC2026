import { redirect } from "next/navigation";
import { getSiteContext } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import { ToastProvider } from "@/components/ui/toast";
import { FirstSiteScreen } from "@/components/first-site-screen";

// ข้อมูลทั้งหมดขึ้นกับผู้ใช้และไซต์งานที่เลือก จึงเรนเดอร์ตอนมีคำขอเสมอ
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { sites, site } = await getSiteContext();

  // ผู้ใช้ใหม่ยังไม่มีไซต์งาน — ให้สร้างอันแรกก่อน
  if (!site) {
    return (
      <ToastProvider>
        <FirstSiteScreen email={user.email ?? null} />
      </ToastProvider>
    );
  }

  const { data: summary } = await supabase
    .from("site_summary")
    .select("reorder_count")
    .eq("site_id", site.id)
    .maybeSingle();

  return (
    <ToastProvider>
      <AppShell
        sites={sites}
        site={site}
        email={user.email ?? null}
        reorderCount={summary?.reorder_count ?? 0}
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}
