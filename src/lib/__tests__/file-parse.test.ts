import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
import { parseCsv, parseExcel, stripBom } from "../file-parse.ts";
import { applyMapping, autoDetectMapping } from "../import-mapping.ts";

test("stripBom: ตัด BOM ที่ Excel ใส่ไว้หน้าไฟล์ CSV ภาษาไทย", () => {
  assert.equal(stripBom("﻿ชื่อวัสดุ,หน่วย"), "ชื่อวัสดุ,หน่วย");
  assert.equal(stripBom("ชื่อวัสดุ,หน่วย"), "ชื่อวัสดุ,หน่วย");
});

test("parseCsv: อ่านไฟล์ตัวอย่างที่แถมมากับแอปได้ครบ", () => {
  const raw = readFileSync("public/samples/material-template.csv", "utf8");
  const result = parseCsv(stripBom(raw));

  assert.equal(result.headers[0], "รหัสวัสดุ", "BOM ต้องไม่ติดมากับหัวคอลัมน์แรก");
  assert.ok(result.headers.includes("ชื่อวัสดุ"));
  assert.equal(result.totalRows, 15);
  assert.equal(result.truncated, false);
  assert.equal(result.rows[0]["ชื่อวัสดุ"], "ปูนซีเมนต์ปอร์ตแลนด์ ประเภท 1");
});

test("ไฟล์ตัวอย่าง: auto-detect จับคู่ครบทุกคอลัมน์ แล้วแปลงค่าถูกต้อง", () => {
  const result = parseCsv(stripBom(readFileSync("public/samples/material-template.csv", "utf8")));
  const mapping = autoDetectMapping(result.headers);
  const mapped = applyMapping(result.rows, mapping);

  assert.equal(mapped.validCount, 15);
  assert.equal(mapped.issues.length, 0, "ไฟล์ตัวอย่างต้องไม่มี error/warning");

  const cement = mapped.rows.find((r) => r.name.startsWith("ปูนซีเมนต์ปอร์ตแลนด์"));
  assert.ok(cement);
  assert.equal(cement.unit, "ถุง");
  assert.equal(cement.qty_on_hand, 120);
  assert.equal(cement.reorder_point, 200);
  assert.equal(cement.usage_rate_per_day, 15);
  assert.equal(cement.unit_price, 135);
  assert.equal(cement.supplier_name, "ทีพีไอ โพลีน");
  assert.equal(cement.code, "MAT-001");
  assert.equal(cement.category, "ปูน");
  assert.equal(cement.lead_time_days, 5);
  assert.equal(cement.min_order_qty, 50);
});

test("parseCsv: ข้ามแถวว่าง และหัวคอลัมน์ซ้ำต้องไม่ทับข้อมูลกัน", () => {
  const result = parseCsv("ชื่อ,ชื่อ,จำนวน\nปูน,ก,10\n\n\nทราย,ข,20\n");

  assert.equal(result.headers.length, 3);
  assert.equal(new Set(result.headers).size, 3, "หัวคอลัมน์ต้องไม่ซ้ำกัน");
  assert.equal(result.rows.length, 2, "แถวว่างต้องถูกข้าม");

  // ทุกหัวคอลัมน์ต้องใช้ดึงค่าจากแถวได้จริง — ค่าของคอลัมน์ซ้ำต้องไม่หายไป
  const first = result.rows[0];
  assert.deepEqual(
    result.headers.map((h) => first[h]),
    ["ปูน", "ก", "10"]
  );
});

test("parseExcel: อ่าน .xlsx ที่มีข้อความไทย สูตร และเซลล์ว่าง", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("สต๊อก");
  sheet.addRow(["ชื่อวัสดุ", "หน่วย", "คงเหลือ", "ราคาต่อหน่วย", "มูลค่า"]);
  sheet.addRow(["ปูนซีเมนต์", "ถุง", 120, 135, { formula: "C2*D2", result: 16200 }]);
  sheet.addRow(["ทรายหยาบ", "คิว", 18, 520, { formula: "C3*D3", result: 9360 }]);
  sheet.addRow([null, null, null, null, null]);
  sheet.addRow(["อิฐมอญ", "ก้อน", 4200, 2.4, { formula: "C5*D5", result: 10080 }]);

  const buffer = await workbook.xlsx.writeBuffer();
  const result = await parseExcel(buffer as ArrayBuffer);

  assert.equal(result.sheetName, "สต๊อก");
  assert.deepEqual(result.headers, ["ชื่อวัสดุ", "หน่วย", "คงเหลือ", "ราคาต่อหน่วย", "มูลค่า"]);
  assert.equal(result.rows.length, 3, "แถวว่างต้องถูกข้าม");
  assert.equal(result.rows[0]["ชื่อวัสดุ"], "ปูนซีเมนต์");
  assert.equal(result.rows[0]["มูลค่า"], 16200, "เซลล์สูตรต้องคืนค่าผลลัพธ์ ไม่ใช่ตัวสูตร");
  assert.equal(result.rows[2]["คงเหลือ"], 4200);
});

test("parseExcel: หัวคอลัมน์ที่หายไปได้ชื่อแทน และ map ต่อได้", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  sheet.addRow(["Material Name", null, "Qty On Hand"]);
  sheet.addRow(["Cement", "x", 50]);

  const result = await parseExcel((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
  assert.deepEqual(result.headers, ["Material Name", "คอลัมน์ 2", "Qty On Hand"]);

  const mapped = applyMapping(result.rows, autoDetectMapping(result.headers));
  assert.equal(mapped.rows[0].name, "Cement");
  assert.equal(mapped.rows[0].qty_on_hand, 50);
});

test("parseExcel: rich text อ่านออกมาเป็นข้อความธรรมดา", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  sheet.addRow(["ชื่อวัสดุ", "หน่วย"]);
  sheet.addRow([
    { richText: [{ text: "เหล็ก" }, { text: "เส้นกลม" }] },
    "เส้น",
  ]);

  const result = await parseExcel((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
  assert.equal(result.rows[0]["ชื่อวัสดุ"], "เหล็กเส้นกลม");
});
