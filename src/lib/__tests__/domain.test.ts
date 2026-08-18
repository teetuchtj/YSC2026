import { test } from "node:test";
import assert from "node:assert/strict";
import { daysToStockout, materialStatus, suggestedOrderQty, stockValue } from "../domain.ts";

test("daysToStockout: คงเหลือ / อัตราการใช้ต่อวัน", () => {
  assert.equal(daysToStockout(120, 15), 8);
  assert.equal(daysToStockout(0, 15), 0);
  assert.equal(daysToStockout(100, 3), 33.3);
  assert.equal(daysToStockout(100, 0), null, "ไม่มีการใช้งาน -> null ไม่ใช่ Infinity");
  assert.equal(daysToStockout(100, -1), null);
});

test("materialStatus: วิกฤตเมื่อถึง/ต่ำกว่าจุดสั่งซื้อ", () => {
  assert.equal(materialStatus({ qty_on_hand: 140, reorder_point: 200, usage_rate_per_day: 15 }), "critical");
  assert.equal(materialStatus({ qty_on_hand: 200, reorder_point: 200, usage_rate_per_day: 15 }), "critical");
  assert.equal(materialStatus({ qty_on_hand: 0, reorder_point: 0, usage_rate_per_day: 1 }), "critical");
});

test("materialStatus: ใกล้หมดเมื่อสูงกว่าจุดสั่งซื้อไม่เกิน 25%", () => {
  assert.equal(materialStatus({ qty_on_hand: 240, reorder_point: 200, usage_rate_per_day: 1 }), "low");
  assert.equal(materialStatus({ qty_on_hand: 251, reorder_point: 200, usage_rate_per_day: 0 }), "ok");
});

test("materialStatus: ใกล้หมดเมื่อของจะหมดก่อนของใหม่มาถึง", () => {
  // สูงกว่าจุดสั่งซื้อมาก แต่ใช้วันละ 100 -> หมดใน 5 วัน ขณะที่รอของ 7 วัน
  assert.equal(
    materialStatus({ qty_on_hand: 500, reorder_point: 10, usage_rate_per_day: 100, lead_time_days: 7 }),
    "low"
  );
  assert.equal(
    materialStatus({ qty_on_hand: 500, reorder_point: 10, usage_rate_per_day: 100, lead_time_days: 2 }),
    "ok"
  );
});

test("suggestedOrderQty: เติมถึงจุดสั่งซื้อ + ที่ใช้ระหว่างรอของ", () => {
  // เป้าหมาย 200 + 15*5 = 275, มีอยู่ 140 -> 135
  assert.equal(
    suggestedOrderQty({ qty_on_hand: 140, reorder_point: 200, usage_rate_per_day: 15, lead_time_days: 5 }),
    135
  );
});

test("suggestedOrderQty: หักจำนวนที่มี PO ค้างอยู่แล้ว", () => {
  assert.equal(
    suggestedOrderQty({
      qty_on_hand: 140, reorder_point: 200, usage_rate_per_day: 15,
      lead_time_days: 5, open_po_qty: 200,
    }),
    0,
    "สั่งไปแล้วพอ ไม่ควรแนะนำให้สั่งซ้ำ"
  );
});

test("suggestedOrderQty: ไม่ต่ำกว่าจำนวนสั่งขั้นต่ำ และไม่ติดลบ", () => {
  assert.equal(
    suggestedOrderQty({ qty_on_hand: 199, reorder_point: 200, usage_rate_per_day: 0, min_order_qty: 50 }),
    50
  );
  assert.equal(
    suggestedOrderQty({ qty_on_hand: 9999, reorder_point: 200, usage_rate_per_day: 1, min_order_qty: 50 }),
    0
  );
});

test("stockValue: ปัดทศนิยม 2 ตำแหน่ง", () => {
  assert.equal(stockValue(3, 0.1), 0.3);
  assert.equal(stockValue(140, 138), 19320);
});

import { parseRecipients, isValidEmail } from "../email-list.ts";

test("parseRecipients: รับได้ทั้งจุลภาค อัฒภาค และขึ้นบรรทัดใหม่", () => {
  assert.deepEqual(parseRecipients("a@x.com, b@x.com\nc@x.com; d@x.com"), [
    "a@x.com",
    "b@x.com",
    "c@x.com",
    "d@x.com",
  ]);
});

test("parseRecipients: ตัดค่าซ้ำและช่องว่างส่วนเกิน", () => {
  assert.deepEqual(parseRecipients("  a@x.com , a@x.com ,, \n"), ["a@x.com"]);
  assert.deepEqual(parseRecipients(""), []);
});

test("parseRecipients: บอกได้ว่าอีเมลไหนผิดรูปแบบ", () => {
  assert.throws(() => parseRecipients("a@x.com, ไม่ใช่อีเมล"), /ไม่ใช่อีเมล/);
  assert.throws(() => parseRecipients("nope"), /อีเมลไม่ถูกต้อง/);
});

test("isValidEmail", () => {
  assert.equal(isValidEmail("site@example.co.th"), true);
  assert.equal(isValidEmail("a@b"), false);
  assert.equal(isValidEmail(""), false);
});
