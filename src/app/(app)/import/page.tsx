import Link from "next/link";
import { Download } from "lucide-react";
import { getSiteContext } from "@/lib/site";
import { ImportWizard } from "@/components/import/import-wizard";
import { Button } from "@/components/ui/button";

export const metadata = { title: "นำเข้าข้อมูล" };

export default async function ImportPage() {
  const { site } = await getSiteContext();
  if (!site) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground sm:text-2xl">นำเข้าข้อมูลวัสดุ</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            อัปโหลดไฟล์ Excel หรือ CSV แล้วจับคู่คอลัมน์เอง — เข้าไซต์งาน {site.name}
          </p>
        </div>
        <Link href="/samples/material-template.csv" download>
          <Button variant="secondary" size="sm">
            <Download className="h-4 w-4" />
            ดาวน์โหลดไฟล์ตัวอย่าง
          </Button>
        </Link>
      </div>

      <ImportWizard siteId={site.id} siteName={site.name} />
    </div>
  );
}
