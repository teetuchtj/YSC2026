/** สถานะวัสดุ: ปกติ / ใกล้หมด / วิกฤต */
export type MaterialStatus = "ok" | "low" | "critical";

export type PoStatus = "pending" | "ordered" | "received" | "cancelled";

export type SiteRole = "owner" | "editor" | "viewer";

export type Site = {
  id: string;
  name: string;
  location: string | null;
  code: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Supplier = {
  id: string;
  site_id: string;
  name: string;
  contact: string | null;
  email: string | null;
  phone: string | null;
  note: string | null;
  created_at: string;
};

export type Material = {
  id: string;
  site_id: string;
  code: string | null;
  name: string;
  unit: string;
  category: string | null;
  qty_on_hand: number;
  reorder_point: number;
  usage_rate_per_day: number;
  unit_price: number;
  lead_time_days: number;
  min_order_qty: number;
  supplier_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
};

/** แถวจาก view `material_status` — materials + ค่าที่คำนวณแล้วฝั่ง DB */
export type MaterialRow = Material & {
  supplier_name: string | null;
  supplier_email: string | null;
  days_to_stockout: number | null;
  stock_value: number;
  status: MaterialStatus;
  suggested_order_qty: number;
  open_po_qty: number;
  open_po_count: number;
  used_last_30d: number;
  observed_usage_rate_30d: number | null;
};

export type PurchaseOrder = {
  id: string;
  site_id: string;
  po_number: string;
  material_id: string;
  supplier_id: string | null;
  qty_ordered: number;
  unit_price: number;
  status: PoStatus;
  expected_date: string | null;
  ordered_at: string | null;
  received_at: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PurchaseOrderRow = PurchaseOrder & {
  materials: { name: string; unit: string } | null;
  suppliers: { name: string; email: string | null } | null;
};

export type UsageLog = {
  id: string;
  site_id: string;
  material_id: string;
  qty_used: number;
  date: string;
  note: string | null;
  created_at: string;
};

export type SiteSummary = {
  site_id: string;
  material_count: number;
  total_stock_value: number;
  critical_count: number;
  low_count: number;
  ok_count: number;
  reorder_count: number;
  suggested_order_value: number;
};

export type AlertSettings = {
  site_id: string;
  enabled: boolean;
  recipient_emails: string[];
  trigger_mode: "reorder_point" | "days" | "both";
  days_threshold: number;
  cooldown_hours: number;
  last_sent_at: string | null;
  updated_at: string;
};

export type AlertLog = {
  id: string;
  site_id: string;
  sent_at: string;
  recipients: string[];
  material_count: number;
  status: string;
  error: string | null;
};

/** ผลลัพธ์มาตรฐานของ server action */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };
