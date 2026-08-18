import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** ปลายทางของลิงก์ยืนยันอีเมล / magic link */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";
  // กัน open redirect: รับเฉพาะ path ภายในแอป
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (!code) {
    return NextResponse.redirect(
      `${origin}/login?message=${encodeURIComponent("ลิงก์ไม่ถูกต้องหรือหมดอายุแล้ว")}`
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      `${origin}/login?message=${encodeURIComponent("ยืนยันตัวตนไม่สำเร็จ: " + error.message)}`
    );
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}
