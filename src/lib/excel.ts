import "server-only";
import ExcelJS from "exceljs";

export type SheetColumn = {
  header: string;
  key: string;
  width?: number;
  /** รูปแบบตัวเลขแบบ Excel เช่น "#,##0.00" */
  numFmt?: string;
};

/**
 * สร้างไฟล์ .xlsx จากข้อมูลตาราง พร้อมจัดหัวตาราง/ตรึงแถวแรก/ตัวกรอง
 * ตั้งฟอนต์ที่มีสระวรรณยุกต์ไทยครบ เพื่อไม่ให้ตัวอักษรเพี้ยนใน Excel
 */
export async function buildWorkbook(
  sheets: Array<{
    name: string;
    columns: SheetColumn[];
    rows: Record<string, unknown>[];
    title?: string;
  }>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ระบบจัดการสต๊อกวัสดุก่อสร้าง";
  workbook.created = new Date();

  for (const sheetDef of sheets) {
    const sheet = workbook.addWorksheet(sheetDef.name, {
      views: [{ state: "frozen", ySplit: sheetDef.title ? 2 : 1 }],
      pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    if (sheetDef.title) {
      const titleRow = sheet.addRow([sheetDef.title]);
      titleRow.font = { name: "Tahoma", size: 14, bold: true };
      sheet.mergeCells(1, 1, 1, Math.max(sheetDef.columns.length, 1));
      titleRow.height = 24;
    }

    const headerRow = sheet.addRow(sheetDef.columns.map((c) => c.header));
    headerRow.font = { name: "Tahoma", bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    headerRow.height = 22;

    sheetDef.columns.forEach((col, i) => {
      const column = sheet.getColumn(i + 1);
      column.width = col.width ?? 16;
      if (col.numFmt) column.numFmt = col.numFmt;
    });

    for (const row of sheetDef.rows) {
      const added = sheet.addRow(sheetDef.columns.map((c) => row[c.key] ?? null));
      added.font = { name: "Tahoma", size: 11 };
      added.alignment = { vertical: "middle" };
    }

    const headerRowNumber = headerRow.number;
    sheet.autoFilter = {
      from: { row: headerRowNumber, column: 1 },
      to: { row: headerRowNumber, column: sheetDef.columns.length },
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/** ชื่อไฟล์ภาษาไทยต้องส่งเป็น filename* (RFC 5987) ไม่งั้นเบราว์เซอร์จะได้ชื่อเพี้ยน */
export function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
