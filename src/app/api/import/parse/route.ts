import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MAX_ROWS, parseCsv, parseExcel, stripBom, type ParseResponse } from "@/lib/file-parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * แปลงไฟล์ Excel/CSV เป็น JSON — ทำฝั่งเซิร์ฟเวอร์เพื่อไม่ต้องส่ง
 * ตัวอ่านไฟล์ Excel (หลายร้อย KB) ไปให้เบราว์เซอร์โหลด
 */
export async function POST(request: Request) {
  // ต้องเข้าสู่ระบบก่อน
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อน" }, { status: 401 });
  }

  let file: File | null = null;
  try {
    const formData = await request.formData();
    const value = formData.get("file");
    if (value instanceof File) file = value;
  } catch {
    return NextResponse.json({ error: "อ่านไฟล์ที่อัปโหลดไม่ได้" }, { status: 400 });
  }

  if (!file) {
    return NextResponse.json({ error: "ไม่พบไฟล์" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "ไฟล์ว่างเปล่า" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: `ไฟล์ใหญ่เกินไป (สูงสุด ${MAX_BYTES / 1024 / 1024} MB)` },
      { status: 413 }
    );
  }

  const name = file.name.toLowerCase();
  const isCsv = name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv";
  const isExcel = name.endsWith(".xlsx") || name.endsWith(".xlsm");

  if (!isCsv && !isExcel) {
    return NextResponse.json(
      { error: "รองรับเฉพาะไฟล์ .csv, .xlsx และ .xlsm (ไฟล์ .xls รุ่นเก่าให้บันทึกเป็น .xlsx ก่อน)" },
      { status: 415 }
    );
  }

  try {
    const result = isCsv
      ? parseCsv(stripBom(await file.text()))
      : await parseExcel(await file.arrayBuffer());

    if (result.headers.length === 0) {
      return NextResponse.json({ error: "ไม่พบหัวตารางในไฟล์" }, { status: 422 });
    }
    if (result.rows.length === 0) {
      return NextResponse.json({ error: "ไม่พบข้อมูลในไฟล์ (มีแต่หัวตาราง)" }, { status: 422 });
    }

    return NextResponse.json(result satisfies ParseResponse);
  } catch (e) {
    const message = e instanceof Error ? e.message : "อ่านไฟล์ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

