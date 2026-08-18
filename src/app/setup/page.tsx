import type { Metadata } from "next";
import { HardHat, Terminal } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "ตั้งค่าเริ่มต้น" };

const ENV_TEMPLATE = `NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>   # ไม่บังคับ`;

const STEPS = [
  {
    title: "สร้างโปรเจกต์ Supabase",
    body: "เข้า supabase.com → New project แล้วจดค่า Project URL กับ anon key จากหน้า Project Settings → API",
  },
  {
    title: "ติดตั้ง schema",
    body: "รัน `supabase link --project-ref <ref>` แล้ว `supabase db push` เพื่อสร้างตาราง view และ RLS ทั้งหมดจากโฟลเดอร์ supabase/migrations",
  },
  {
    title: "ใส่ค่าในไฟล์ .env.local",
    body: "สร้างไฟล์ .env.local ที่รากโปรเจกต์ ตามตัวอย่างด้านล่าง แล้วรีสตาร์ท dev server",
  },
  {
    title: "เปิดใช้แจ้งเตือนอีเมล (ไม่บังคับ)",
    body: "deploy edge function ด้วย `supabase functions deploy reorder-alerts` แล้วตั้ง RESEND_API_KEY ใน secrets",
  },
];

export default function SetupPage() {
  // ตั้งค่าครบแล้วก็ไม่ต้องแสดงหน้านี้
  if (isSupabaseConfigured()) redirect("/");

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="mb-8 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent text-white">
          <HardHat className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-semibold text-foreground">ยังไม่ได้เชื่อมต่อ Supabase</h1>
          <p className="text-sm text-muted-foreground">
            ทำ 3 ขั้นตอนนี้ให้เสร็จก่อน แล้วแอปจะพร้อมใช้งาน
          </p>
        </div>
      </div>

      <ol className="space-y-4">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="flex gap-3 rounded-2xl border border-border bg-surface p-4"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-muted text-[13px] font-semibold text-foreground tabular">
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="font-medium text-foreground">{step.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-surface">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-[13px] font-medium text-muted-foreground">
          <Terminal className="h-4 w-4" />
          .env.local
        </div>
        <pre className="overflow-x-auto px-4 py-3 text-[12px] leading-relaxed text-foreground" dir="ltr">
          <code>{ENV_TEMPLATE}</code>
        </pre>
      </div>

      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        รายละเอียดทั้งหมดอยู่ในไฟล์ <code className="rounded bg-surface-muted px-1.5 py-0.5">README.md</code>
      </p>
    </div>
  );
}
