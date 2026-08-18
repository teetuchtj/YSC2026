import "server-only";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { Site } from "@/lib/types";

export const SITE_COOKIE = "ysc_site_id";

export type SiteContext = {
  sites: Site[];
  site: Site | null;
};

/**
 * รายชื่อไซต์งานที่ผู้ใช้เข้าถึงได้ + ไซต์ที่กำลังเลือกอยู่
 * ไซต์ที่เลือกเก็บไว้ในคุกกี้ ถ้าคุกกี้ชี้ไปไซต์ที่ไม่มีสิทธิ์แล้วจะถอยไปใช้ไซต์แรก
 */
export async function getSiteContext(): Promise<SiteContext> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sites")
    .select("id, name, location, code, is_active, created_at, updated_at")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  const sites = (data ?? []) as Site[];
  if (sites.length === 0) return { sites, site: null };

  const cookieStore = await cookies();
  const selectedId = cookieStore.get(SITE_COOKIE)?.value;
  const site = sites.find((s) => s.id === selectedId) ?? sites[0];

  return { sites, site };
}

export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
