import type { MaterialStatus } from "@/lib/types";

/**
 * ตรรกะการคำนวณฝั่ง client — สะท้อน view `material_status` ใน Postgres
 * ใช้สำหรับพรีวิวตอนนำเข้าไฟล์ และแสดงผลทันทีหลังแก้ไข inline
 * โดยไม่ต้องรอ round-trip กลับไปที่ฐานข้อมูล
 */

export type StatusInput = {
  qty_on_hand: number;
  reorder_point: number;
  usage_rate_per_day: number;
  lead_time_days?: number;
};

/** จำนวนวันที่วัสดุจะหมด = คงเหลือ / อัตราการใช้ต่อวัน (null = ไม่มีการใช้งาน) */
export function daysToStockout(qtyOnHand: number, usageRatePerDay: number): number | null {
  if (!usageRatePerDay || usageRatePerDay <= 0) return null;
  return Math.round((qtyOnHand / usageRatePerDay) * 10) / 10;
}

export function materialStatus(m: StatusInput): MaterialStatus {
  const leadTime = Math.max(m.lead_time_days ?? 7, 1);
  if (m.qty_on_hand <= m.reorder_point) return "critical";
  if (m.reorder_point > 0 && m.qty_on_hand <= m.reorder_point * 1.25) return "low";
  const days = daysToStockout(m.qty_on_hand, m.usage_rate_per_day);
  if (days !== null && days <= leadTime) return "low";
  return "ok";
}

/**
 * จำนวนแนะนำให้สั่งซื้อ
 * เติมสต๊อกให้ถึงระดับปลอดภัย = จุดสั่งซื้อ + ปริมาณที่จะใช้ระหว่างรอของ
 * แล้วหักจำนวนที่มีใบสั่งซื้อค้างอยู่ และไม่ต่ำกว่าขั้นต่ำในการสั่ง
 */
export function suggestedOrderQty(m: {
  qty_on_hand: number;
  reorder_point: number;
  usage_rate_per_day: number;
  lead_time_days?: number;
  min_order_qty?: number;
  open_po_qty?: number;
}): number {
  const leadTime = m.lead_time_days ?? 7;
  const openPo = m.open_po_qty ?? 0;
  const target = m.reorder_point + m.usage_rate_per_day * leadTime;
  const available = m.qty_on_hand + openPo;
  if (available >= target) return 0;
  return Math.max(Math.ceil(target - available), m.min_order_qty ?? 0);
}

export function stockValue(qtyOnHand: number, unitPrice: number): number {
  return Math.round(qtyOnHand * unitPrice * 100) / 100;
}

export const STATUS_LABEL: Record<MaterialStatus, string> = {
  ok: "ปกติ",
  low: "ใกล้หมด",
  critical: "วิกฤต",
};

export const STATUS_ORDER: Record<MaterialStatus, number> = {
  critical: 0,
  low: 1,
  ok: 2,
};

export const PO_STATUS_LABEL = {
  pending: "รออนุมัติ",
  ordered: "สั่งซื้อแล้ว",
  received: "รับของแล้ว",
  cancelled: "ยกเลิก",
} as const;
