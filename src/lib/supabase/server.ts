import "server-only";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireSupabaseEnv } from "@/lib/env";

/**
 * Supabase client ฝั่งเซิร์ฟเวอร์ (Server Component / Server Action / Route Handler)
 * ใน Server Component การเขียนคุกกี้จะถูกละเว้น — middleware เป็นผู้ต่ออายุ session ให้
 */
export async function createClient() {
  // อ่านคุกกี้ก่อน เพื่อให้ Next ทำเครื่องหมายว่าเส้นทางนี้เป็น dynamic
  // ไม่เช่นนั้นตอน build จะพยายาม prerender แล้วไปสะดุดที่การตรวจ env
  const cookieStore = await cookies();
  const { url, anonKey } = requireSupabaseEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // เรียกจาก Server Component — ปล่อยผ่าน
        }
      },
    },
  });
}

/**
 * client ที่ใช้ service role — สำหรับงานเบื้องหลังเท่านั้น (ข้าม RLS)
 * ห้ามเรียกจากโค้ดที่รับ input จากผู้ใช้โดยตรงโดยไม่ตรวจสิทธิ์เอง
 */
export function createAdminClient() {
  const { url } = requireSupabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY");
  }
  return createServerClient(url, serviceKey, {
    cookies: { getAll: () => [], setAll: () => {} },
  });
}
