import Papa from "papaparse";
import ExcelJS from "exceljs";

export const MAX_ROWS = 5000;

export type ParseResponse = {
  headers: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
  truncated: boolean;
  sheetName?: string;
};

/** ไฟล์ CSV ที่ export จาก Excel ภาษาไทยมักมี BOM นำหน้า ต้องตัดทิ้งก่อน */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseCsv(text: string): ParseResponse {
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

export async function parseExcel(buffer: ArrayBuffer): Promise<ParseResponse> {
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
