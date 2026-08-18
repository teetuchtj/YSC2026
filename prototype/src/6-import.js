/* =============================================================================
   นำเข้าข้อมูล — อ่าน CSV และเดาการจับคู่คอลัมน์ในเบราว์เซอร์
   ตรรกะเดียวกับ src/lib/import-mapping.ts และ src/lib/file-parse.ts
   (แอปจริงรองรับ .xlsx ด้วย โดยแปลงฝั่งเซิร์ฟเวอร์ด้วย ExcelJS)
   ============================================================================= */
const IMPORT_FIELDS = [
  { key: "name", label: "ชื่อวัสดุ", required: true },
  { key: "unit", label: "หน่วย" },
  { key: "qty_on_hand", label: "จำนวนคงเหลือ" },
  { key: "reorder_point", label: "จุดสั่งซื้อ (Reorder point)" },
  { key: "usage_rate_per_day", label: "อัตราการใช้ต่อวัน" },
  { key: "unit_price", label: "ราคาต่อหน่วย" },
  { key: "supplier_name", label: "ซัพพลายเออร์" },
  { key: "code", label: "รหัสวัสดุ" },
  { key: "category", label: "หมวดหมู่" },
  { key: "lead_time_days", label: "ระยะเวลารอของ (วัน)" },
  { key: "min_order_qty", label: "จำนวนสั่งขั้นต่ำ" },
];

const ALIASES = {
  name: ["ชื่อวัสดุ","ชื่อสินค้า","รายการวัสดุ","รายการ","วัสดุ","ชื่อ","materialname","itemname","material","item","name","description"],
  unit: ["หน่วยนับ","หน่วย","uom","unit"],
  qty_on_hand: ["จำนวนคงเหลือ","คงเหลือ","ยอดคงเหลือ","สต๊อกคงเหลือ","สต็อกคงเหลือ","จำนวน","qtyonhand","onhand","stockqty","stock","quantity","qty","balance"],
  reorder_point: ["จุดสั่งซื้อ","จุดสั่งซ้ำ","ระดับต่ำสุด","ขั้นต่ำ","reorderpoint","reorderlevel","minstock","minimum","rop","min"],
  usage_rate_per_day: ["อัตราการใช้ต่อวัน","อัตราการใช้","การใช้ต่อวัน","ใช้ต่อวัน","ใช้เฉลี่ยต่อวัน","usagerateperday","usageperday","dailyusage","usagerate","perday","usage"],
  unit_price: ["ราคาต่อหน่วย","ราคาหน่วย","ราคา","มูลค่าต่อหน่วย","unitprice","priceperunit","cost","price"],
  supplier_name: ["ซัพพลายเออร์","ผู้จำหน่าย","ผู้ขาย","ร้านค้า","supplier","vendor"],
  code: ["รหัสวัสดุ","รหัสสินค้า","รหัส","materialcode","itemcode","sku","code"],
  category: ["หมวดหมู่","ประเภท","กลุ่มวัสดุ","category","type","group"],
  lead_time_days: ["ระยะเวลารอของ","ระยะเวลาสั่งของ","leadtimedays","leadtime"],
  min_order_qty: ["จำนวนสั่งขั้นต่ำ","สั่งขั้นต่ำ","ขั้นต่ำการสั่ง","minorderqty","moq"],
};

const normHeader = (h) => h.toLowerCase().replace(/[\s_\-./()[\]{}:]/g, "").replace(/[.,]/g, "").trim();

function autoDetectMapping(headers) {
  const norm = headers.map((h) => ({ raw: h, n: normHeader(h) }));
  const map = {};
  const used = new Set();
  for (const f of IMPORT_FIELDS) {
    let best = null;
    for (const { raw, n } of norm) {
      if (used.has(raw) || !n) continue;
      ALIASES[f.key].forEach((alias, i) => {
        const a = normHeader(alias);
        if (!a) return;
        let score = n === a ? 1000 + a.length : n.startsWith(a) ? 500 + a.length : n.includes(a) ? 200 + a.length : -1;
        if (score < 0) return;
        score -= i;
        if (!best || score > best.score) best = { raw, score };
      });
    }
    map[f.key] = best ? best.raw : null;
    if (best) used.add(best.raw);
  }
  return map;
}

function parseNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const c = String(v).replace(/[฿,\s]/g, "").replace(/[^0-9.\-]/g, "");
  if (c === "" || c === "-" || c === ".") return null;
  const n = Number(c);
  return Number.isFinite(n) ? n : null;
}

/** ตัวอ่าน CSV รองรับเครื่องหมายคำพูดและตัวคั่นในเซลล์ */
function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === ",") { row.push(cell); cell = ""; continue; }
    if (ch === "\r") continue;
    if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; continue; }
    cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }

  const raw = (rows.shift() || []).map((h) => h.trim());
  const seen = new Map();
  const headers = raw.map((h) => {
    const c = seen.get(h) ?? 0;
    seen.set(h, c + 1);
    return c === 0 ? h : `${h} (${c + 1})`;
  }).filter((h) => h !== "");

  const out = rows
    .filter((r) => r.some((c) => String(c).trim() !== ""))
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { headers, rows: out };
}

function applyMapping(rows, map) {
  const out = [], issues = [], seen = new Map();
  const txt = (r, c) => (c ? String(r[c] ?? "").trim() : "");
  const num = (r, c, d) => { const v = c ? parseNumber(r[c]) : null; return v === null ? d : v; };

  rows.forEach((r, i) => {
    const rowNo = i + 2;
    const name = txt(r, map.name);
    if (!name) {
      if (Object.values(r).some((v) => String(v ?? "").trim() !== ""))
        issues.push({ rowNo, level: "error", msg: "ไม่มีชื่อวัสดุ — ข้ามแถวนี้" });
      return;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) issues.push({ rowNo, level: "warning", msg: `"${name}" ซ้ำกับแถวที่ ${seen.get(key)} — ระบบจะใช้ข้อมูลแถวล่าสุด` });
    seen.set(key, rowNo);

    const clamp = (v, label) => {
      if (v < 0) { issues.push({ rowNo, level: "warning", msg: `${label}ติดลบ (${v}) — ปรับเป็น 0` }); return 0; }
      return v;
    };
    out.push({
      name,
      unit: txt(r, map.unit) || "หน่วย",
      qty_on_hand: clamp(num(r, map.qty_on_hand, 0), "จำนวนคงเหลือ"),
      reorder_point: clamp(num(r, map.reorder_point, 0), "จุดสั่งซื้อ"),
      usage_rate_per_day: clamp(num(r, map.usage_rate_per_day, 0), "อัตราการใช้ต่อวัน"),
      unit_price: clamp(num(r, map.unit_price, 0), "ราคาต่อหน่วย"),
      supplier_name: txt(r, map.supplier_name) || null,
      code: txt(r, map.code) || null,
      category: txt(r, map.category) || null,
      lead_time_days: Math.max(Math.round(num(r, map.lead_time_days, 7)), 0),
      min_order_qty: clamp(num(r, map.min_order_qty, 0), "จำนวนสั่งขั้นต่ำ"),
    });
  });

  const dedup = new Map();
  for (const r of out) dedup.set(r.name.toLowerCase(), r);
  return { rows: [...dedup.values()], issues };
}

const missingRequired = (map) => IMPORT_FIELDS.filter((f) => f.required && !map[f.key]).map((f) => f.label);

/* ---------- หน้าจอ ---------- */
const IMPORT_STEPS = [
  { id: "upload", label: "เลือกไฟล์" }, { id: "map", label: "จับคู่คอลัมน์" },
  { id: "review", label: "ตรวจสอบ" }, { id: "done", label: "เสร็จสิ้น" },
];
const IMPORT_MODES = [
  { v: "upsert", label: "อัปเดตและเพิ่มใหม่", desc: "วัสดุชื่อเดิมจะถูกอัปเดต ชื่อใหม่จะถูกเพิ่มเข้ามา (แนะนำ)" },
  { v: "insert", label: "เพิ่มเฉพาะรายการใหม่", desc: "ข้ามวัสดุที่มีชื่อซ้ำกับของเดิม ไม่แตะข้อมูลที่มีอยู่" },
  { v: "replace", label: "ล้างแล้วนำเข้าใหม่ทั้งหมด", desc: "ลบวัสดุเดิมทั้งหมดของไซต์งานนี้ก่อน แล้วนำเข้าจากไฟล์" },
];

function pageImport() {
  const im = ui.imp;
  const idx = IMPORT_STEPS.findIndex((s) => s.id === im.step);
  const steps = `<ol class="steps">${IMPORT_STEPS.map((s, i) => `
    <li class="step" data-state="${i < idx ? "done" : i === idx ? "active" : "todo"}">
      <span class="step-num">${i < idx ? icon("check", 13) : i + 1}</span>
      <span class="step-label">${s.label}</span>
    </li>${i < IMPORT_STEPS.length - 1 ? '<li class="step-line" aria-hidden="true"></li>' : ""}`).join("")}</ol>`;

  let body = "";
  if (im.step === "upload") body = importUpload();
  else if (im.step === "map") body = importMap();
  else if (im.step === "review") body = importReview();
  else body = importDone();

  return head("นำเข้าข้อมูลวัสดุ",
    `อัปโหลดไฟล์ CSV แล้วจับคู่คอลัมน์เอง — เข้าไซต์งาน ${esc(site().name)}`) + steps + body;
}

function importUpload() {
  return `
  <div class="dropzone" id="dropzone">
    <input type="file" id="fileInput" accept=".csv,text/csv" class="sr">
    <div style="display:flex;flex-direction:column;align-items:center;gap:12px">
      <span class="dz-icon">${icon("file", 24)}</span>
      <div>
        <p style="font-weight:500">ลากไฟล์มาวางที่นี่</p>
        <p style="font-size:13px;color:var(--muted);margin-top:2px">รองรับ .csv — แอปจริงรองรับ .xlsx และ .xlsm ด้วย</p>
      </div>
      <div class="row" style="justify-content:center">
        <button class="btn sec" data-act="pick-file">เลือกไฟล์จากเครื่อง</button>
        <button class="btn" data-act="sample-file">${icon("file", 16)} ลองด้วยไฟล์ตัวอย่าง</button>
      </div>
    </div>
  </div>
  <div class="card card-body">
    <p style="font-weight:500;font-size:13px">ไฟล์ควรมีอะไรบ้าง</p>
    <p style="font-size:13px;color:var(--muted);margin-top:4px">
      ต้องมีอย่างน้อย <b style="color:var(--ink)">ชื่อวัสดุ</b> ส่วนคอลัมน์อื่น (หน่วย จำนวนคงเหลือ จุดสั่งซื้อ
      อัตราการใช้ต่อวัน ราคาต่อหน่วย ซัพพลายเออร์) ใส่เท่าที่มีได้ ระบบจะเดาการจับคู่คอลัมน์ให้ก่อน
      แล้วคุณปรับเองได้ในขั้นถัดไป
    </p>
  </div>`;
}

function importMap() {
  const im = ui.imp;
  const mapped = applyMapping(im.rows, im.mapping);
  const missing = missingRequired(im.mapping);
  const used = new Set(Object.values(im.mapping).filter(Boolean));

  const sample = (h) => {
    if (!h) return "";
    for (const r of im.rows.slice(0, 8)) {
      const v = r[h];
      if (v !== undefined && String(v).trim() !== "") return String(v);
    }
    return "";
  };

  return `<section class="card">
    ${cardHead("จับคู่คอลัมน์", `ไฟล์ ${im.fileName} · ${fmtInt(im.rows.length)} แถว`,
      `<span style="font-size:13px;color:var(--muted)">อ่านได้ ${fmtInt(mapped.rows.length)} รายการ</span>`)}
    <div>
      ${IMPORT_FIELDS.map((f) => {
        const sel = im.mapping[f.key] || "";
        const ex = sample(sel);
        return `<div class="map-row">
          <span class="label">${f.label}${f.required ? ' <span class="req">*</span>' : ""}</span>
          <select class="select" data-map="${f.key}" aria-label="คอลัมน์สำหรับ${attr(f.label)}"
            ${f.required && !sel ? 'style="border-color:var(--crit)"' : ""}>
            <option value="">— ไม่ใช้ —</option>
            ${im.headers.map((h) => `<option value="${attr(h)}" ${h === sel ? "selected" : ""}>${esc(h)}${used.has(h) && h !== sel ? " (ใช้แล้ว)" : ""}</option>`).join("")}
          </select>
          <span style="font-size:13px;color:var(--muted);min-width:0">
            ${ex ? `ตัวอย่าง: <b style="color:var(--ink);font-weight:400">${esc(ex)}</b>` : sel ? "คอลัมน์นี้ว่างในแถวแรก ๆ" : ""}
          </span>
        </div>`;
      }).join("")}
    </div>
    <div class="card-head" style="border-bottom:0;border-top:1px solid var(--line)">
      <span style="font-size:13px;color:var(--muted)">${missing.length
        ? `<span style="color:var(--crit)">ยังไม่ได้จับคู่: ${esc(missing.join(", "))}</span>`
        : 'ฟิลด์ที่ไม่ได้จับคู่จะใช้ค่าเริ่มต้น (ตัวเลข = 0, หน่วย = "หน่วย")'}</span>
      <span class="row">
        <button class="btn sec" data-act="import-reset">${icon("arrowLeft", 16)} เลือกไฟล์ใหม่</button>
        <button class="btn" data-act="import-review" ${missing.length || !mapped.rows.length ? "disabled" : ""}>
          ตรวจสอบข้อมูล ${icon("arrowRight", 16)}</button>
      </span>
    </div>
  </section>`;
}

function importReview() {
  const im = ui.imp;
  const { rows, issues } = applyMapping(im.rows, im.mapping);
  const preview = rows.slice(0, 30);
  const total = rows.reduce((s, r) => s + r.qty_on_hand * r.unit_price, 0);

  return `
  <section class="card">
    ${cardHead("ตรวจสอบก่อนนำเข้า", `${im.fileName} → ไซต์งาน ${site().name}`,
      `<span style="text-align:end;display:block">
         <b class="num">${fmtInt(rows.length)} รายการ</b>
         <span style="display:block;font-size:12px;color:var(--muted)">มูลค่ารวม ${fmtBaht(total)}</span>
       </span>`)}
    <div class="scroll">
      <table style="min-width:860px">
        <thead><tr>
          <th>ชื่อวัสดุ</th><th>หน่วย</th><th class="end">คงเหลือ</th><th class="end">จุดสั่งซื้อ</th>
          <th class="end">ใช้/วัน</th><th class="end">ราคา/หน่วย</th><th>ซัพพลายเออร์</th><th>สถานะที่จะได้</th>
        </tr></thead>
        <tbody>${preview.map((r) => {
          const st = materialStatus(r);
          const d = daysToStockout(r.qty_on_hand, r.usage_rate_per_day);
          return `<tr>
            <td><span class="trunc" style="max-width:230px">${esc(r.name)}</span></td>
            <td style="color:var(--muted);white-space:nowrap">${esc(r.unit)}</td>
            <td class="end num">${fmtNum(r.qty_on_hand)}</td>
            <td class="end num">${fmtNum(r.reorder_point)}</td>
            <td class="end num">${fmtNum(r.usage_rate_per_day)}</td>
            <td class="end num">${fmtNum(r.unit_price)}</td>
            <td><span class="trunc" style="max-width:150px;color:var(--muted)">${esc(r.supplier_name || "-")}</span></td>
            <td><span class="row" style="gap:8px">${statusBadge(st)}
              ${d !== null ? `<span class="num" style="font-size:12px;color:var(--muted)">${fmtNum(d, 1)} วัน</span>` : ""}</span></td>
          </tr>`;
        }).join("")}</tbody>
      </table>
    </div>
    ${rows.length > preview.length
      ? `<p style="padding:12px 20px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)">
           แสดง ${preview.length} แถวแรกจากทั้งหมด ${fmtInt(rows.length)} แถว</p>` : ""}
  </section>

  ${issues.length ? `<section class="card">
    ${cardHead("ข้อสังเกตจากไฟล์", `พบปัญหา ${issues.filter((i) => i.level === "error").length} รายการ และคำเตือน ${issues.filter((i) => i.level === "warning").length} รายการ`)}
    <ul class="card-body" style="max-height:210px;overflow-y:auto;gap:6px;display:flex;flex-direction:column;font-size:13px">
      ${issues.slice(0, 50).map((i) => `<li style="display:flex;gap:8px;align-items:flex-start">
        <span style="margin-top:8px;width:6px;height:6px;border-radius:999px;flex:none;background:var(--${i.level === "error" ? "crit" : "low"})"></span>
        <span style="color:var(--muted)"><b style="color:var(--ink);font-weight:500">แถวที่ ${i.rowNo}:</b> ${esc(i.msg)}</span>
      </li>`).join("")}
    </ul>
  </section>` : ""}

  <section class="card">
    ${cardHead("วิธีนำเข้า", "เลือกว่าจะทำอย่างไรกับข้อมูลที่มีอยู่เดิม")}
    <div class="card-body" style="display:flex;flex-direction:column;gap:8px">
      ${IMPORT_MODES.map((m) => `
        <label class="radio-card" data-on="${ui.imp.mode === m.v ? 1 : 0}">
          <input type="radio" name="impmode" value="${m.v}" ${ui.imp.mode === m.v ? "checked" : ""} data-act="import-mode" style="margin-top:5px">
          <span><span style="display:block;font-weight:500">${m.label}</span>
                <span style="display:block;font-size:13px;color:var(--muted)">${m.desc}</span></span>
        </label>`).join("")}
      ${ui.imp.mode === "replace" ? `<p class="banner crit">${icon("alert", 16)}
        วัสดุเดิมทั้งหมดของไซต์งานนี้จะถูกลบ รวมถึงประวัติการเบิกใช้และใบสั่งซื้อที่ผูกอยู่</p>` : ""}
    </div>
  </section>

  <div class="row" style="justify-content:flex-end">
    <button class="btn sec" data-act="import-back">${icon("arrowLeft", 16)} กลับไปแก้การจับคู่</button>
    <button class="btn" data-act="import-commit" ${!rows.length ? "disabled" : ""}>นำเข้า ${fmtInt(rows.length)} รายการ</button>
  </div>`;
}

function importDone() {
  const s = ui.imp.summary || { inserted: 0, updated: 0, skipped: 0, suppliers: 0 };
  const stats = [["เพิ่มใหม่", s.inserted], ["อัปเดต", s.updated], ["ข้าม", s.skipped], ["ซัพพลายเออร์ใหม่", s.suppliers]];
  return `<section class="card card-body" style="align-items:center;text-align:center;display:flex;flex-direction:column;gap:16px;padding:28px 20px">
    <span style="width:48px;height:48px;border-radius:16px;display:grid;place-items:center;background:var(--ok-bg);color:var(--ok)">${icon("checkCircle", 24)}</span>
    <div>
      <p style="font-size:18px;font-weight:600">นำเข้าข้อมูลเรียบร้อย</p>
      <p style="color:var(--muted);margin-top:2px">ระบบคำนวณสถานะและจุดสั่งซื้อให้อัตโนมัติแล้ว</p>
    </div>
    <dl style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;width:100%;max-width:520px">
      ${stats.map(([l, v]) => `<div class="card" style="padding:10px;box-shadow:none">
        <dt style="font-size:11.5px;color:var(--muted)">${l}</dt>
        <dd class="num" style="font-size:20px;font-weight:600;margin-top:2px">${fmtInt(v)}</dd></div>`).join("")}
    </dl>
    <div class="row" style="justify-content:center">
      <button class="btn" data-nav="materials">ดูรายการวัสดุ ${icon("arrowRight", 16)}</button>
      <button class="btn sec" data-nav="dashboard">ไปที่แดชบอร์ด</button>
      <button class="btn ghost" data-act="import-reset">${icon("file", 16)} นำเข้าไฟล์อื่น</button>
    </div>
  </section>`;
}
