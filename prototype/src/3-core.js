/* =============================================================================
   Prototype ระบบจัดการสต๊อกวัสดุก่อสร้าง
   ทำงานในเบราว์เซอร์ล้วน ๆ ข้อมูลเก็บในหน่วยความจำ (รีเฟรชแล้วกลับค่าเริ่มต้น)
   สูตรคำนวณทั้งหมดตรงกับ view material_status ใน PostgreSQL ของแอปจริง
   ============================================================================= */
"use strict";

const DB = structuredClone(SEED);
let siteId = DB.sites[0].id;
let route = "dashboard";

/* ---------- สูตรคำนวณ (ตรงกับ src/lib/domain.ts) ---------- */
const daysToStockout = (qty, rate) =>
  !rate || rate <= 0 ? null : Math.round((qty / rate) * 10) / 10;

function materialStatus(m) {
  const lead = Math.max(m.lead_time_days ?? 7, 1);
  if (m.qty_on_hand <= m.reorder_point) return "critical";
  if (m.reorder_point > 0 && m.qty_on_hand <= m.reorder_point * 1.25) return "low";
  const d = daysToStockout(m.qty_on_hand, m.usage_rate_per_day);
  return d !== null && d <= lead ? "low" : "ok";
}

function suggestedOrderQty(m, openPo) {
  const target = m.reorder_point + m.usage_rate_per_day * (m.lead_time_days ?? 7);
  const available = m.qty_on_hand + (openPo || 0);
  if (available >= target) return 0;
  return Math.max(Math.ceil(target - available), m.min_order_qty || 0);
}

/* ---------- ตัวเลือกข้อมูล ---------- */
const site = () => DB.sites.find((s) => s.id === siteId);
const suppliersOf = () => DB.suppliers.filter((s) => s.site_id === siteId).sort(byName);
const byName = (a, b) => a.name.localeCompare(b.name, "th");

function openPoQty(materialId) {
  return DB.purchase_orders
    .filter((p) => p.material_id === materialId && (p.status === "pending" || p.status === "ordered"))
    .reduce((sum, p) => sum + p.qty_ordered, 0);
}

/** วัสดุของไซต์ปัจจุบัน พร้อมค่าที่คำนวณแล้ว — เทียบเท่า view material_status */
function materialRows() {
  return DB.materials
    .filter((m) => m.site_id === siteId)
    .map((m) => {
      const openPo = openPoQty(m.id);
      const supplier = DB.suppliers.find((s) => s.id === m.supplier_id);
      return {
        ...m,
        supplier_name: supplier ? supplier.name : null,
        open_po_qty: openPo,
        days_to_stockout: daysToStockout(m.qty_on_hand, m.usage_rate_per_day),
        stock_value: Math.round(m.qty_on_hand * m.unit_price * 100) / 100,
        status: materialStatus(m),
        suggested_order_qty: suggestedOrderQty(m, openPo),
      };
    });
}

function summary(rows) {
  return {
    material_count: rows.length,
    total_stock_value: rows.reduce((s, m) => s + m.stock_value, 0),
    critical_count: rows.filter((m) => m.status === "critical").length,
    low_count: rows.filter((m) => m.status === "low").length,
    ok_count: rows.filter((m) => m.status === "ok").length,
    reorder_count: rows.filter((m) => m.suggested_order_qty > 0).length,
    suggested_order_value: rows.reduce((s, m) => s + m.suggested_order_qty * m.unit_price, 0),
  };
}

function poRows() {
  return DB.purchase_orders
    .filter((p) => p.site_id === siteId)
    .map((p) => ({
      ...p,
      material: DB.materials.find((m) => m.id === p.material_id) || null,
      supplier: DB.suppliers.find((s) => s.id === p.supplier_id) || null,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** มูลค่าที่เบิกใช้ต่อวัน ย้อนหลัง N วัน — เทียบเท่า RPC usage_trend */
function usageTrend(days) {
  const price = new Map(DB.materials.map((m) => [m.id, m.unit_price]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const logs = DB.usage_logs.filter((l) => l.site_id === siteId && l.date === date);
    out.push({
      date,
      qty_used: logs.reduce((s, l) => s + l.qty_used, 0),
      usage_value: logs.reduce((s, l) => s + l.qty_used * (price.get(l.material_id) || 0), 0),
      entries: logs.length,
    });
  }
  return out;
}

/** มูลค่าสต๊อกแยกตามหมวดหมู่ — เทียบเท่า RPC stock_value_by_category */
function valueByCategory(rows) {
  const map = new Map();
  for (const m of rows) {
    const key = (m.category || "").trim() || "ไม่ระบุหมวดหมู่";
    const prev = map.get(key) || { category: key, stock_value: 0, material_count: 0 };
    prev.stock_value += m.stock_value;
    prev.material_count += 1;
    map.set(key, prev);
  }
  return [...map.values()].filter((c) => c.stock_value > 0).sort((a, b) => b.stock_value - a.stock_value);
}

/* ---------- การจัดรูปแบบ (ตรงกับ src/lib/format.ts) ---------- */
const nf = (d) => new Intl.NumberFormat("th-TH", { maximumFractionDigits: d });
const fmtNum = (v, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? "-" : nf(d).format(v));
const fmtInt = (v) => fmtNum(v, 0);
const bahtFmt = new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", maximumFractionDigits: 0 });
const fmtBaht = (v) => (v === null || v === undefined || Number.isNaN(v) ? "-" : bahtFmt.format(v));
function fmtCompact(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return "฿" + fmtNum(v / 1e6, 1) + " ล้าน";
  if (a >= 1e4) return "฿" + fmtNum(v / 1e3, 0) + " พัน";
  return bahtFmt.format(v);
}
const fmtDate = (v) =>
  !v ? "-" : new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" }).format(new Date(v));
const fmtDays = (d) => (d === null || d === undefined ? "ไม่มีการใช้งาน" : d <= 0 ? "หมดแล้ว" : fmtNum(d, 1) + " วัน");
const today = () => new Date().toISOString().slice(0, 10);

const STATUS_LABEL = { ok: "ปกติ", low: "ใกล้หมด", critical: "วิกฤต" };
const STATUS_CLASS = { ok: "ok", low: "low", critical: "crit" };
const STATUS_RANK = { critical: 0, low: 1, ok: 2 };
const PO_LABEL = { pending: "รออนุมัติ", ordered: "สั่งซื้อแล้ว", received: "รับของแล้ว", cancelled: "ยกเลิก" };
const PO_CLASS = { pending: "low", ordered: "info", received: "ok", cancelled: "mute" };

/* ---------- ตัวช่วยสร้าง HTML ---------- */
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const attr = (s) => esc(s);
const statusBadge = (s) => `<span class="badge ${STATUS_CLASS[s]}">${STATUS_LABEL[s]}</span>`;
const poBadge = (s) => `<span class="badge plain ${PO_CLASS[s]}">${PO_LABEL[s]}</span>`;

const ICON = {
  dashboard: '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>',
  upload: '<path d="M12 15V3M8 7l4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  boxes: '<path d="M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10"/>',
  clipboard: '<path d="M9 4h6v3H9zM8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 12h6M9 16h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 7.5l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
  coins: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12M8 11l4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  printer: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7M21 3v6h-6"/>',
  pencil: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 7H6"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  package: '<path d="m21 8-9-5-9 5 9 5zM3 8v8l9 5 9-5V8M12 13v8"/>',
  building: '<path d="M4 21V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v15M16 10h2a2 2 0 0 1 2 2v9M8 8h2M8 12h2M8 16h2M2 21h20"/>',
  chevron: '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M13.7 21a2 2 0 0 1-3.4 0"/>',
  truck: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17.5" cy="18" r="1.6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  sortNone: '<path d="M8 8l4-4 4 4M8 16l4 4 4-4"/>',
  sortUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  sortDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
};
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
