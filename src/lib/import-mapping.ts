/** แปลงค่าที่มาจากไฟล์ Excel/CSV เป็นตัวเลข รองรับ "1,234.50", "฿1,234", "1 234" */
export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return null;
  const cleaned = String(value)
    .replace(/[฿,\s]/g, "")
    .replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function toStringValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

/** ฟิลด์ปลายทางที่ผู้ใช้ต้อง map คอลัมน์จากไฟล์เข้ามา */
export const IMPORT_FIELDS = [
  { key: "name", label: "ชื่อวัสดุ", required: true, type: "text" },
  { key: "unit", label: "หน่วย", required: false, type: "text" },
  { key: "qty_on_hand", label: "จำนวนคงเหลือ", required: false, type: "number" },
  { key: "reorder_point", label: "จุดสั่งซื้อ (Reorder point)", required: false, type: "number" },
  { key: "usage_rate_per_day", label: "อัตราการใช้ต่อวัน", required: false, type: "number" },
  { key: "unit_price", label: "ราคาต่อหน่วย", required: false, type: "number" },
  { key: "supplier_name", label: "ซัพพลายเออร์", required: false, type: "text" },
  { key: "code", label: "รหัสวัสดุ", required: false, type: "text" },
  { key: "category", label: "หมวดหมู่", required: false, type: "text" },
  { key: "lead_time_days", label: "ระยะเวลารอของ (วัน)", required: false, type: "number" },
  { key: "min_order_qty", label: "จำนวนสั่งขั้นต่ำ", required: false, type: "number" },
] as const;

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]["key"];

/** column mapping: ฟิลด์ปลายทาง -> ชื่อหัวคอลัมน์ในไฟล์ (null = ไม่ใช้) */
export type ColumnMapping = Partial<Record<ImportFieldKey, string | null>>;

export type ImportRowInput = Record<string, unknown>;

export type MappedRow = {
  name: string;
  unit: string;
  qty_on_hand: number;
  reorder_point: number;
  usage_rate_per_day: number;
  unit_price: number;
  supplier_name: string | null;
  code: string | null;
  category: string | null;
  lead_time_days: number;
  min_order_qty: number;
};

export type RowIssue = {
  rowIndex: number;
  level: "error" | "warning";
  message: string;
};

export type MappedResult = {
  rows: MappedRow[];
  issues: RowIssue[];
  validCount: number;
};

/**
 * คำที่ใช้เดาว่าหัวคอลัมน์ในไฟล์ตรงกับฟิลด์ไหน (ไทย + อังกฤษ)
 * เรียงจากคำที่เจาะจงที่สุดไปหาคำกว้าง เพื่อไม่ให้ "ราคา" ไปชนกับ "ราคารวม"
 */
const ALIASES: Record<ImportFieldKey, string[]> = {
  name: ["ชื่อวัสดุ", "ชื่อสินค้า", "รายการวัสดุ", "รายการ", "วัสดุ", "ชื่อ", "materialname", "itemname", "material", "item", "name", "description"],
  unit: ["หน่วยนับ", "หน่วย", "uom", "unit"],
  qty_on_hand: ["จำนวนคงเหลือ", "คงเหลือ", "ยอดคงเหลือ", "สต๊อกคงเหลือ", "สต็อกคงเหลือ", "จำนวน", "qtyonhand", "onhand", "stockqty", "stock", "quantity", "qty", "balance"],
  reorder_point: ["จุดสั่งซื้อ", "จุดสั่งซ้ำ", "จุดสังซื้อ", "ระดับต่ำสุด", "ขั้นต่ำ", "reorderpoint", "reorderlevel", "minstock", "minimum", "rop", "min"],
  usage_rate_per_day: ["อัตราการใช้ต่อวัน", "อัตราการใช้", "การใช้ต่อวัน", "ใช้ต่อวัน", "ใช้เฉลี่ยต่อวัน", "usagerateperday", "usageperday", "dailyusage", "usagerate", "perday", "usage"],
  unit_price: ["ราคาต่อหน่วย", "ราคาหน่วย", "ราคาต่อหนวย", "ราคา", "มูลค่าต่อหน่วย", "unitprice", "priceperunit", "cost", "price"],
  supplier_name: ["ซัพพลายเออร์", "ผู้จำหน่าย", "ผู้ขาย", "ร้านค้า", "supplier", "vendor"],
  code: ["รหัสวัสดุ", "รหัสสินค้า", "รหัส", "materialcode", "itemcode", "sku", "code"],
  category: ["หมวดหมู่", "ประเภท", "กลุ่มวัสดุ", "category", "type", "group"],
  lead_time_days: ["ระยะเวลารอของ", "ระยะเวลาสั่งของ", "leadtimedays", "leadtime"],
  min_order_qty: ["จำนวนสั่งขั้นต่ำ", "สั่งขั้นต่ำ", "ขั้นต่ำการสั่ง", "minorderqty", "moq"],
};

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[\s_\-./()[\]{}:]/g, "")
    .replace(/[.,]/g, "")
    .trim();
}

/**
 * เดา mapping อัตโนมัติจากหัวคอลัมน์ในไฟล์
 * ให้คะแนน: ตรงเป๊ะ > ขึ้นต้นด้วย > มีคำนั้นอยู่ และคำที่ยาวกว่าชนะคำที่สั้นกว่า
 */
export function autoDetectMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));
  const mapping: ColumnMapping = {};
  const used = new Set<string>();

  for (const field of IMPORT_FIELDS) {
    const aliases = ALIASES[field.key];
    let best: { raw: string; score: number } | null = null;

    for (const { raw, norm } of normalized) {
      if (used.has(raw) || !norm) continue;
      for (let i = 0; i < aliases.length; i++) {
        const alias = normalizeHeader(aliases[i]);
        if (!alias) continue;
        let score = 0;
        if (norm === alias) score = 1000 + alias.length;
        else if (norm.startsWith(alias)) score = 500 + alias.length;
        else if (norm.includes(alias)) score = 200 + alias.length;
        else continue;
        // alias ที่อยู่ต้น ๆ ของรายการเจาะจงกว่า
        score -= i;
        if (!best || score > best.score) best = { raw, score };
      }
    }

    if (best) {
      mapping[field.key] = best.raw;
      used.add(best.raw);
    } else {
      mapping[field.key] = null;
    }
  }

  return mapping;
}

const num = (row: ImportRowInput, col: string | null | undefined, fallback: number): number => {
  if (!col) return fallback;
  const parsed = parseNumber(row[col]);
  return parsed === null ? fallback : parsed;
};

const text = (row: ImportRowInput, col: string | null | undefined): string => {
  if (!col) return "";
  return toStringValue(row[col]);
};

/** แปลงแถวดิบจากไฟล์ตาม mapping พร้อมตรวจความถูกต้อง */
export function applyMapping(rows: ImportRowInput[], mapping: ColumnMapping): MappedResult {
  const out: MappedRow[] = [];
  const issues: RowIssue[] = [];
  const seen = new Map<string, number>();

  rows.forEach((row, index) => {
    const rowNo = index + 2; // +1 ข้ามหัวตาราง, +1 ให้เริ่มนับที่ 1
    const name = text(row, mapping.name);

    if (!name) {
      // ข้ามแถวว่างเปล่าเงียบ ๆ ไม่ต้องรายงานเป็น error
      const hasAnyValue = Object.values(row).some((v) => toStringValue(v) !== "");
      if (hasAnyValue) {
        issues.push({ rowIndex: rowNo, level: "error", message: "ไม่มีชื่อวัสดุ — ข้ามแถวนี้" });
      }
      return;
    }

    const key = name.toLowerCase();
    const prev = seen.get(key);
    if (prev !== undefined) {
      issues.push({
        rowIndex: rowNo,
        level: "warning",
        message: `"${name}" ซ้ำกับแถวที่ ${prev} — ระบบจะใช้ข้อมูลแถวล่าสุด`,
      });
    }
    seen.set(key, rowNo);

    const qty = num(row, mapping.qty_on_hand, 0);
    const reorder = num(row, mapping.reorder_point, 0);
    const usage = num(row, mapping.usage_rate_per_day, 0);
    const price = num(row, mapping.unit_price, 0);

    const clamp = (v: number, label: string): number => {
      if (v < 0) {
        issues.push({
          rowIndex: rowNo,
          level: "warning",
          message: `${label}ติดลบ (${v}) — ปรับเป็น 0`,
        });
        return 0;
      }
      return v;
    };

    out.push({
      name,
      unit: text(row, mapping.unit) || "หน่วย",
      qty_on_hand: clamp(qty, "จำนวนคงเหลือ"),
      reorder_point: clamp(reorder, "จุดสั่งซื้อ"),
      usage_rate_per_day: clamp(usage, "อัตราการใช้ต่อวัน"),
      unit_price: clamp(price, "ราคาต่อหน่วย"),
      supplier_name: text(row, mapping.supplier_name) || null,
      code: text(row, mapping.code) || null,
      category: text(row, mapping.category) || null,
      lead_time_days: Math.max(Math.round(num(row, mapping.lead_time_days, 7)), 0),
      min_order_qty: clamp(num(row, mapping.min_order_qty, 0), "จำนวนสั่งขั้นต่ำ"),
    });
  });

  // แถวซ้ำ: เก็บเฉพาะรายการล่าสุดของแต่ละชื่อ
  const deduped = new Map<string, MappedRow>();
  for (const row of out) deduped.set(row.name.toLowerCase(), row);

  return {
    rows: [...deduped.values()],
    issues,
    validCount: deduped.size,
  };
}

export function missingRequiredFields(mapping: ColumnMapping): string[] {
  return IMPORT_FIELDS.filter((f) => f.required && !mapping[f.key]).map((f) => f.label);
}
