"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Supplier } from "@/lib/types";
import { assertSiteAccess, fail, ok, optionalString, requiredString } from "./_helpers";

function emailField(value: FormDataEntryValue | null): string | null {
  const email = optionalString(value);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`อีเมล "${email}" ไม่ถูกต้อง`);
  }
  return email;
}

export async function createSupplier(
  siteId: string,
  formData: FormData
): Promise<ActionResult<Supplier>> {
  try {
    const supabase = await assertSiteAccess(siteId);
    const { data, error } = await supabase
      .from("suppliers")
      .insert({
        site_id: siteId,
        name: requiredString(formData.get("name"), "ชื่อซัพพลายเออร์"),
        contact: optionalString(formData.get("contact")),
        email: emailField(formData.get("email")),
        phone: optionalString(formData.get("phone")),
      })
      .select("*")
      .single();

    if (error) throw error;
    revalidatePath("/settings");
    revalidatePath("/materials");
    return ok(data as Supplier);
  } catch (e) {
    return fail(e);
  }
}

export async function updateSupplier(
  supplierId: string,
  formData: FormData
): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("suppliers")
      .update({
        name: requiredString(formData.get("name"), "ชื่อซัพพลายเออร์"),
        contact: optionalString(formData.get("contact")),
        email: emailField(formData.get("email")),
        phone: optionalString(formData.get("phone")),
      })
      .eq("id", supplierId);

    if (error) throw error;
    revalidatePath("/settings");
    revalidatePath("/materials");
    return ok();
  } catch (e) {
    return fail(e);
  }
}

export async function deleteSupplier(supplierId: string): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("suppliers").delete().eq("id", supplierId);
    if (error) throw error;
    revalidatePath("/settings");
    revalidatePath("/materials");
    return ok();
  } catch (e) {
    return fail(e);
  }
}
