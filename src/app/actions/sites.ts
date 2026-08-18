"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { SITE_COOKIE } from "@/lib/site";
import type { ActionResult, Site } from "@/lib/types";
import { assertSiteAccess, fail, ok, optionalString, requiredString } from "./_helpers";

export async function selectSite(siteId: string): Promise<ActionResult> {
  try {
    await assertSiteAccess(siteId);
    const cookieStore = await cookies();
    cookieStore.set(SITE_COOKIE, siteId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    revalidatePath("/", "layout");
    return ok();
  } catch (e) {
    return fail(e);
  }
}

export async function createSite(formData: FormData): Promise<ActionResult<Site>> {
  try {
    const name = requiredString(formData.get("name"), "ชื่อไซต์งาน");
    const location = optionalString(formData.get("location"));
    const code = optionalString(formData.get("code"));

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("sites")
      .insert({ name, location, code })
      .select("id, name, location, code, is_active, created_at, updated_at")
      .single();

    if (error) throw error;

    const cookieStore = await cookies();
    cookieStore.set(SITE_COOKIE, data.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });

    revalidatePath("/", "layout");
    return ok(data as Site);
  } catch (e) {
    return fail(e);
  }
}

export async function updateSite(siteId: string, formData: FormData): Promise<ActionResult> {
  try {
    const supabase = await assertSiteAccess(siteId);
    const { error } = await supabase
      .from("sites")
      .update({
        name: requiredString(formData.get("name"), "ชื่อไซต์งาน"),
        location: optionalString(formData.get("location")),
        code: optionalString(formData.get("code")),
      })
      .eq("id", siteId);

    if (error) throw error;
    revalidatePath("/", "layout");
    return ok();
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSite(siteId: string): Promise<ActionResult> {
  try {
    const supabase = await assertSiteAccess(siteId);
    const { error } = await supabase.from("sites").delete().eq("id", siteId);
    if (error) throw error;

    const cookieStore = await cookies();
    cookieStore.delete(SITE_COOKIE);
    revalidatePath("/", "layout");
    return ok();
  } catch (e) {
    return fail(e);
  }
}
