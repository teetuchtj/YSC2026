/* ---------------------------------------------------------------------------
   รวมไฟล์ใน prototype/src เป็น prototype/index.html ไฟล์เดียวที่เปิดได้เลย
       node prototype/build.mjs
   --------------------------------------------------------------------------- */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "src");
const read = (f) => readFileSync(join(SRC, f), "utf8");

// ไฟล์ตัวอย่างชุดเดียวกับที่แอปจริงแจกให้ผู้ใช้ดาวน์โหลด
const sample = readFileSync(join(HERE, "..", "public", "samples", "material-template.csv"), "utf8").replace(/^﻿/, "");

const html = [
  read("1-head.html"),
  read("2-body.html"),
  "<script>",
  "const SEED = " + read("data.json").trim() + ";",
  "const SAMPLE_CSV = " + JSON.stringify(sample) + ";",
  read("3-core.js"),
  read("4-charts.js"),
  read("5-pages.js"),
  read("6-import.js"),
  read("7-orders.js"),
  read("8-app.js"),
  "</script>",
].join("\n");

writeFileSync(join(HERE, "index.html"), html);

// เอกสารเต็มสำหรับเปิดจากเครื่องโดยตรง (ตอนเผยแพร่เป็น Artifact ระบบจะครอบ
// <!doctype html><head>…</head><body> ให้เอง จึงไม่ต้องใส่มาในไฟล์หลัก)
const standalone =
  '<!doctype html>\n<html lang="th">\n<head>\n<meta charset="utf-8">\n' +
  '<meta name="viewport" content="width=device-width,initial-scale=1">\n</head>\n<body>\n' +
  html + "\n</body>\n</html>\n";
writeFileSync(join(HERE, "standalone.html"), standalone);

console.log("สร้าง prototype/index.html แล้ว —", Buffer.byteLength(html).toLocaleString("th-TH"), "ไบต์");
