import { test } from "node:test";
import assert from "node:assert/strict";
import { autoDetectMapping, applyMapping, missingRequiredFields } from "../import-mapping.ts";

test("autoDetectMapping: หัวตารางภาษาไทย", () => {
  const m = autoDetectMapping([
    "ชื่อวัสดุ", "หน่วย", "จำนวนคงเหลือ", "จุดสั่งซื้อ", "อัตราการใช้ต่อวัน", "ราคาต่อหน่วย", "ซัพพลายเออร์",
  ]);
  assert.equal(m.name, "ชื่อวัสดุ");
  assert.equal(m.unit, "หน่วย");
  assert.equal(m.qty_on_hand, "จำนวนคงเหลือ");
  assert.equal(m.reorder_point, "จุดสั่งซื้อ");
  assert.equal(m.usage_rate_per_day, "อัตราการใช้ต่อวัน");
  assert.equal(m.unit_price, "ราคาต่อหน่วย");
  assert.equal(m.supplier_name, "ซัพพลายเออร์");
});

test("autoDetectMapping: หัวตารางภาษาอังกฤษและมีช่องว่าง/ตัวพิมพ์ใหญ่", () => {
  const m = autoDetectMapping([
    "Material Name", "UOM", "Qty On Hand", "Reorder Point", "Daily Usage", "Unit Price", "Vendor",
  ]);
  assert.equal(m.name, "Material Name");
  assert.equal(m.unit, "UOM");
  assert.equal(m.qty_on_hand, "Qty On Hand");
  assert.equal(m.reorder_point, "Reorder Point");
  assert.equal(m.usage_rate_per_day, "Daily Usage");
  assert.equal(m.unit_price, "Unit Price");
  assert.equal(m.supplier_name, "Vendor");
});

test("autoDetectMapping: ไม่จับคอลัมน์เดียวไปสองฟิลด์", () => {
  const m = autoDetectMapping(["ชื่อวัสดุ", "จำนวนคงเหลือ", "จุดสั่งซื้อ"]);
  const used = [m.name, m.qty_on_hand, m.reorder_point].filter(Boolean);
  assert.equal(new Set(used).size, used.length);
});

test("autoDetectMapping: คอลัมน์ที่ไม่รู้จักได้ null", () => {
  const m = autoDetectMapping(["Foo", "Bar"]);
  assert.equal(m.qty_on_hand, null);
  assert.deepEqual(missingRequiredFields(m), ["ชื่อวัสดุ"]);
});

test("applyMapping: แปลงตัวเลขที่มีคอมมา/สัญลักษณ์เงิน", () => {
  const { rows } = applyMapping(
    [{ ชื่อ: "ปูน", คงเหลือ: "1,250.50", ราคา: "฿135.00" }],
    { name: "ชื่อ", qty_on_hand: "คงเหลือ", unit_price: "ราคา" }
  );
  assert.equal(rows[0].qty_on_hand, 1250.5);
  assert.equal(rows[0].unit_price, 135);
  assert.equal(rows[0].unit, "หน่วย", "ไม่ได้ map หน่วย -> ใช้ค่าเริ่มต้น");
});

test("applyMapping: ข้ามแถวว่าง และรายงานแถวที่ไม่มีชื่อวัสดุ", () => {
  const { rows, issues } = applyMapping(
    [
      { ชื่อ: "ปูน", คงเหลือ: 10 },
      { ชื่อ: "", คงเหลือ: "" },
      { ชื่อ: "", คงเหลือ: 99 },
    ],
    { name: "ชื่อ", qty_on_hand: "คงเหลือ" }
  );
  assert.equal(rows.length, 1);
  assert.equal(issues.filter((i) => i.level === "error").length, 1, "แถวว่างสนิทไม่ควรนับเป็น error");
});

test("applyMapping: ชื่อซ้ำ -> เก็บแถวล่าสุด พร้อมเตือน", () => {
  const { rows, issues } = applyMapping(
    [
      { ชื่อ: "ปูน", คงเหลือ: 10 },
      { ชื่อ: "ปูน", คงเหลือ: 40 },
    ],
    { name: "ชื่อ", qty_on_hand: "คงเหลือ" }
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].qty_on_hand, 40);
  assert.equal(issues.filter((i) => i.level === "warning").length, 1);
});

test("applyMapping: ค่าติดลบถูกปรับเป็น 0 พร้อมเตือน", () => {
  const { rows, issues } = applyMapping(
    [{ ชื่อ: "ปูน", คงเหลือ: -5 }],
    { name: "ชื่อ", qty_on_hand: "คงเหลือ" }
  );
  assert.equal(rows[0].qty_on_hand, 0);
  assert.equal(issues.length, 1);
});
