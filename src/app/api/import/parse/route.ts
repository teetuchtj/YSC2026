import { NextResponse } from "next/server";
import Papa from "papaparse";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_ROWS = 5000;

export type ParseResponse = {
  headers: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
  truncated: boolean;
  sheetName?: string;
};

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
      ? parseCsv(await readTextWithBom(file))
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

/** ไฟล์ CSV ที่ export จาก Excel ภาษาไทยมักมี BOM นำหน้า ต้องตัดทิ้งก่อน */
async function readTextWithBom(file: File): Promise<string> {
  const text = await file.text();
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function parseCsv(text: string): ParseResponse {
  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    dynamicTyping: false,
    transformHeader: (h) => h.trim(),
  });

  const criticalError = parsed.errors.find((e) => e.type === "Delimiter");
  if (criticalError) {
    throw new Error("ไม่สามารถระบุตัวคั่นคอลัมน์ในไฟล์ CSV ได้");
  }

  const headers = dedupeHeaders((parsed.meta.fields ?? []).filter((h) => h && h.trim() !== ""));
  const allRows = parsed.data.filter((row) =>
    Object.values(row).some((v) => v !== null && v !== undefined && String(v).trim() !== "")
  );

  return {
    headers,
    rows: allRows.slice(0, MAX_ROWS),
    totalRows: allRows.length,
    truncated: allRows.length > MAX_ROWS,
  };
}

async function parseExcel(buffer: ArrayBuffer): Promise<ParseResponse> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheet = workbook.worksheets.find((ws) => ws.rowCount > 1) ?? workbook.worksheets[0];
  if (!sheet) throw new Error("ไม่พบชีตในไฟล์ Excel");

  const headerRow = sheet.getRow(1);
  const rawHeaders: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    rawHeaders[col - 1] = cellText(cell.value) || "";
  });

  // ตัดคอลัมน์ท้ายที่ไม่มีหัวตารางออก
  while (rawHeaders.length > 0 && !rawHeaders[rawHeaders.length - 1]) rawHeaders.pop();
  const headers = dedupeHeaders(rawHeaders.map((h, i) => h || `คอลัมน์ ${i + 1}`));

  const rows: Record<string, unknown>[] = [];
  let totalRows = 0;

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;

    const record: Record<string, unknown> = {};
    let hasValue = false;

    headers.forEach((header, index) => {
      const value = cellValue(row.getCell(index + 1).value);
      record[header] = value;
      if (value !== null && value !== "" && value !== undefined) hasValue = true;
    });

    if (!hasValue) return;
    totalRows += 1;
    if (rows.length < MAX_ROWS) rows.push(record);
  });

  return {
    headers,
    rows,
    totalRows,
    truncated: totalRows > MAX_ROWS,
    sheetName: sheet.name,
  };
}

/** หัวคอลัมน์ซ้ำจะทำให้ข้อมูลทับกัน — เติมลำดับต่อท้าย */
function dedupeHeaders(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((h) => {
    const base = h.trim();
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

function cellText(value: ExcelJS.CellValue): string {
  const v = cellValue(value);
  return v === null || v === undefined ? "" : String(v).trim();
}

/** คลี่ค่าจากเซลล์ Excel ให้เป็น string | number | null */
function cellValue(value: ExcelJS.CellValue): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString().slice(0, 10);

  if (typeof value === "object") {
    // สูตร: ใช้ผลลัพธ์ที่คำนวณไว้แล้ว
    if ("result" in value) return cellValue((value as { result: ExcelJS.CellValue }).result);
    // rich text
    if ("richText" in value) {
      return (value as { richText: Array<{ text: string }> }).richText
        .map((t) => t.text)
        .join("")
        .trim();
    }
    if ("text" in value) return String((value as { text: unknown }).text).trim();
    if ("error" in value) return null;
  }

  return String(value).trim();
}
