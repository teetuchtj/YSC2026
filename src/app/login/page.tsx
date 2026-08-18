import type { Metadata } from "next";
import { HardHat } from "lucide-react";
import { LoginForm } from "@/components/login-form";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; message?: string }>;
}) {
  const params = await searchParams;

  return (
    <ToastProvider>
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent text-white">
              <HardHat className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-xl font-semibold text-foreground">ระบบจัดการสต๊อกวัสดุก่อสร้าง</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                เข้าสู่ระบบเพื่อจัดการสต๊อกและใบสั่งซื้อของไซต์งาน
              </p>
            </div>
          </div>

          {params.message ? (
            <div className="mb-4 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted-foreground">
              {params.message}
            </div>
          ) : null}

          <LoginForm nextPath={params.next ?? "/"} />
        </div>
      </div>
    </ToastProvider>
  );
}
