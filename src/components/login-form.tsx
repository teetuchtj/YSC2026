"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Mail, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";

type Mode = "password" | "magic" | "signup";

const TABS: Array<{ mode: Mode; label: string }> = [
  { mode: "password", label: "รหัสผ่าน" },
  { mode: "magic", label: "ลิงก์ทางอีเมล" },
  { mode: "signup", label: "สมัครใหม่" },
];

/** แปลงข้อความ error จาก Supabase Auth เป็นภาษาไทย */
function translateAuthError(message: string): string {
  if (/invalid login credentials/i.test(message)) return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
  if (/email not confirmed/i.test(message)) return "ยังไม่ได้ยืนยันอีเมล กรุณาตรวจกล่องจดหมาย";
  if (/user already registered/i.test(message)) return "อีเมลนี้สมัครไว้แล้ว กรุณาเข้าสู่ระบบ";
  if (/password should be at least/i.test(message)) return "รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร";
  if (/rate limit|too many/i.test(message)) return "ลองบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่";
  if (/signups not allowed|signup is disabled/i.test(message))
    return "โปรเจกต์นี้ปิดการสมัครสมาชิกใหม่ กรุณาติดต่อผู้ดูแลระบบ";
  return message;
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const [mode, setMode] = React.useState<Mode>("password");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const router = useRouter();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      const supabase = createClient();

      if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (error) throw error;
        setNotice(`ส่งลิงก์เข้าสู่ระบบไปที่ ${email} แล้ว กรุณาตรวจกล่องจดหมาย`);
        return;
      }

      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          },
        });
        if (error) throw error;
        if (data.session) {
          router.replace(nextPath);
          router.refresh();
          return;
        }
        setNotice(`สมัครสำเร็จ — ส่งอีเมลยืนยันไปที่ ${email} แล้ว`);
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.replace(nextPath);
      router.refresh();
    } catch (e) {
      const message = e instanceof Error ? e.message : "เข้าสู่ระบบไม่สำเร็จ";
      setError(translateAuthError(message));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="p-5">
      <div className="mb-5 flex gap-1 rounded-xl bg-surface-muted p-1">
        {TABS.map((tab) => (
          <button
            key={tab.mode}
            type="button"
            onClick={() => {
              setMode(tab.mode);
              setError(null);
              setNotice(null);
            }}
            className={cn(
              "flex-1 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
              mode === tab.mode
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="อีเมล" htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            dir="ltr"
          />
        </Field>

        {mode !== "magic" ? (
          <Field
            label="รหัสผ่าน"
            htmlFor="password"
            hint={mode === "signup" ? "อย่างน้อย 6 ตัวอักษร" : undefined}
          >
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder="••••••••"
              dir="ltr"
            />
          </Field>
        ) : null}

        {error ? (
          <p className="rounded-lg bg-critical-bg px-3 py-2 text-[13px] text-critical">{error}</p>
        ) : null}
        {notice ? (
          <p className="rounded-lg bg-ok-bg px-3 py-2 text-[13px] text-ok">{notice}</p>
        ) : null}

        <Button type="submit" className="w-full justify-center" disabled={pending}>
          {mode === "magic" ? (
            <Mail className="h-4 w-4" />
          ) : (
            <KeyRound className="h-4 w-4" />
          )}
          {pending
            ? "กำลังดำเนินการ…"
            : mode === "magic"
              ? "ส่งลิงก์เข้าสู่ระบบ"
              : mode === "signup"
                ? "สมัครสมาชิก"
                : "เข้าสู่ระบบ"}
        </Button>
      </form>
    </Card>
  );
}
