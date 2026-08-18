/* =============================================================================
   การเรนเดอร์ ธีม ข้อความแจ้งเตือน กล่องโต้ตอบ และเหตุการณ์ทั้งหมด
   ============================================================================= */
const $ = (sel, root = document) => root.querySelector(sel);
const pageEl = () => document.getElementById("page");

function currentTheme() {
  const stamped = document.documentElement.getAttribute("data-theme");
  if (stamped) return stamped;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function render(keepScroll) {
  const y = keepScroll ? window.scrollY : 0;
  const views = { dashboard: pageDashboard, import: pageImport, materials: pageMaterials, orders: pageOrders, settings: pageSettings };
  pageEl().innerHTML = (views[route] || pageDashboard)();
  renderShell();
  renderCharts();
  window.scrollTo(0, y);
  const focus = pageEl().querySelector("[data-edit-input]");
  if (focus) { focus.focus(); focus.select(); }
}

function go(next) {
  route = next;
  ui.matSel.clear();
  ui.editing = null;
  document.getElementById("sidebar").dataset.open = "";
  document.getElementById("menuBtn").setAttribute("aria-expanded", "false");
  render();
}

/* ---------- ข้อความแจ้งเตือน ---------- */
function toast(msg, kind = "ok") {
  const box = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.innerHTML = `${icon(kind === "err" ? "alert" : kind === "ok" ? "checkCircle" : "file", 17)}<span>${esc(msg)}</span>`;
  box.appendChild(el);
  setTimeout(() => el.remove(), kind === "err" ? 6500 : 4000);
}

/* ---------- กล่องโต้ตอบ ---------- */
let modalOnSubmit = null;
function openModal({ title, desc, body, submitLabel, onSubmit, wide, danger }) {
  modalOnSubmit = onSubmit;
  document.getElementById("overlay").innerHTML = `
    <div class="backdrop" data-act="modal-close"></div>
    <div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${attr(title)}">
      <div class="modal-head">
        <div><h2 class="card-title">${esc(title)}</h2>${desc ? `<p class="card-desc">${esc(desc)}</p>` : ""}</div>
        <button class="icon-btn" data-act="modal-close" aria-label="ปิด">${icon("x", 17)}</button>
      </div>
      <form id="modalForm" class="modal-body">${body}</form>
      <div class="modal-foot">
        <button class="btn sec" data-act="modal-close">ยกเลิก</button>
        <button class="btn ${danger ? "danger" : ""}" form="modalForm" type="submit">${esc(submitLabel)}</button>
      </div>
    </div>`;
  document.body.style.overflow = "hidden";
  const first = $("#modalForm [autofocus], #modalForm input, #modalForm select");
  if (first) first.focus();
}
function closeModal() {
  document.getElementById("overlay").innerHTML = "";
  document.body.style.overflow = "";
  modalOnSubmit = null;
}

/* ---------- ฟอร์มในกล่องโต้ตอบ ---------- */
const numField = (id, label, value, hint) => `
  <div class="field"><label class="label" for="${id}">${label}</label>
    <input class="input num" id="${id}" name="${id}" type="number" step="any" min="0" value="${attr(value)}">
    ${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;

function materialModal(m) {
  const sups = suppliersOf();
  openModal({
    title: m ? "แก้ไขวัสดุ" : "เพิ่มวัสดุใหม่",
    desc: m ? m.name : "กรอกเฉพาะชื่อวัสดุก็บันทึกได้ ค่าอื่นเติมภายหลังได้",
    wide: true,
    submitLabel: m ? "บันทึกการแก้ไข" : "เพิ่มวัสดุ",
    body: `
      <div class="field"><label class="label" for="f_name">ชื่อวัสดุ</label>
        <input class="input" id="f_name" name="name" required autofocus value="${attr(m?.name || "")}"
               placeholder="เช่น ปูนซีเมนต์ปอร์ตแลนด์ ประเภท 1"></div>
      <div class="grid-2">
        <div class="field"><label class="label" for="f_code">รหัสวัสดุ</label>
          <input class="input" id="f_code" name="code" value="${attr(m?.code || "")}"></div>
        <div class="field"><label class="label" for="f_cat">หมวดหมู่</label>
          <input class="input" id="f_cat" name="category" value="${attr(m?.category || "")}" placeholder="เช่น ปูน, เหล็ก"></div>
        <div class="field"><label class="label" for="f_unit">หน่วยนับ</label>
          <input class="input" id="f_unit" name="unit" value="${attr(m?.unit || "")}" placeholder="ถุง"></div>
        <div class="field"><label class="label" for="f_sup">ซัพพลายเออร์</label>
          <select class="select" id="f_sup" name="supplier_id">
            <option value="">— ไม่ระบุ —</option>
            ${sups.map((s) => `<option value="${s.id}" ${m?.supplier_id === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
          </select></div>
        ${numField("qty_on_hand", "จำนวนคงเหลือ", m?.qty_on_hand ?? 0)}
        ${numField("reorder_point", "จุดสั่งซื้อ", m?.reorder_point ?? 0, "คงเหลือถึงระดับนี้แล้วต้องสั่งเพิ่ม")}
        ${numField("usage_rate_per_day", "อัตราการใช้ต่อวัน", m?.usage_rate_per_day ?? 0, "ใช้คำนวณว่าของจะหมดในกี่วัน")}
        ${numField("unit_price", "ราคาต่อหน่วย (บาท)", m?.unit_price ?? 0)}
        ${numField("lead_time_days", "ระยะเวลารอของ (วัน)", m?.lead_time_days ?? 7, "ใช้คำนวณจำนวนที่แนะนำให้สั่ง")}
        ${numField("min_order_qty", "จำนวนสั่งขั้นต่ำ", m?.min_order_qty ?? 0)}
      </div>`,
    onSubmit(f) {
      const name = f.name.value.trim();
      if (!name) return "กรุณากรอกชื่อวัสดุ";
      const dup = DB.materials.find((x) => x.site_id === siteId && x.id !== m?.id && x.name.toLowerCase() === name.toLowerCase());
      if (dup) return "มีวัสดุชื่อนี้อยู่แล้วในไซต์งานนี้";
      const patch = {
        name, code: f.code.value.trim() || null, category: f.category.value.trim() || null,
        unit: f.unit.value.trim() || "หน่วย", supplier_id: f.supplier_id.value || null,
        qty_on_hand: +f.qty_on_hand.value || 0, reorder_point: +f.reorder_point.value || 0,
        usage_rate_per_day: +f.usage_rate_per_day.value || 0, unit_price: +f.unit_price.value || 0,
        lead_time_days: Math.round(+f.lead_time_days.value) || 0, min_order_qty: +f.min_order_qty.value || 0,
      };
      if (m) Object.assign(DB.materials.find((x) => x.id === m.id), patch);
      else DB.materials.push({ id: "mat-" + Date.now(), site_id: siteId, ...patch });
      toast(m ? "บันทึกการแก้ไขแล้ว" : `เพิ่ม "${name}" แล้ว`);
    },
  });
}

function usageModal(m) {
  openModal({
    title: "บันทึกการเบิกใช้", desc: m.name, submitLabel: "บันทึกการเบิก",
    body: `
      <p class="banner mute">คงเหลือปัจจุบัน <b class="num" style="color:var(--ink)">${fmtNum(m.qty_on_hand)} ${esc(m.unit)}</b></p>
      <div class="field"><label class="label" for="uq">จำนวนที่เบิก (${esc(m.unit)})</label>
        <input class="input num" id="uq" name="qty" type="number" step="any" min="0.001" max="${m.qty_on_hand}" required autofocus></div>
      <div class="field"><label class="label" for="ud">วันที่เบิก</label>
        <input class="input" id="ud" name="date" type="date" value="${today()}" max="${today()}"></div>
      <div class="field"><label class="label" for="un">หมายเหตุ</label>
        <input class="input" id="un" name="note" placeholder="เช่น งานเทพื้นชั้น 2"></div>`,
    onSubmit(f) {
      const qty = +f.qty.value;
      if (!(qty > 0)) return "จำนวนที่เบิกต้องมากกว่า 0";
      if (qty > m.qty_on_hand) return `เบิกได้ไม่เกินจำนวนคงเหลือ (${fmtNum(m.qty_on_hand)} ${m.unit})`;
      const mat = DB.materials.find((x) => x.id === m.id);
      mat.qty_on_hand = Math.max(mat.qty_on_hand - qty, 0);
      DB.usage_logs.push({ site_id: siteId, material_id: m.id, qty_used: qty, date: f.date.value || today() });
      toast(`บันทึกการเบิก ${fmtNum(qty)} ${m.unit} แล้ว`);
    },
  });
}

function supplierModal(sp) {
  openModal({
    title: sp ? "แก้ไขซัพพลายเออร์" : "เพิ่มซัพพลายเออร์", submitLabel: "บันทึก",
    body: `
      <div class="field"><label class="label" for="sp_n">ชื่อ</label>
        <input class="input" id="sp_n" name="name" required autofocus value="${attr(sp?.name || "")}"></div>
      <div class="field"><label class="label" for="sp_c">ผู้ติดต่อ</label>
        <input class="input" id="sp_c" name="contact" value="${attr(sp?.contact || "")}"></div>
      <div class="field"><label class="label" for="sp_e">อีเมล</label>
        <input class="input" id="sp_e" name="email" type="email" dir="ltr" value="${attr(sp?.email || "")}"></div>
      <div class="field"><label class="label" for="sp_p">โทรศัพท์</label>
        <input class="input" id="sp_p" name="phone" dir="ltr" value="${attr(sp?.phone || "")}"></div>`,
    onSubmit(f) {
      const name = f.name.value.trim();
      if (!name) return "กรุณากรอกชื่อซัพพลายเออร์";
      const patch = { name, contact: f.contact.value.trim() || null, email: f.email.value.trim() || null, phone: f.phone.value.trim() || null };
      if (sp) Object.assign(DB.suppliers.find((x) => x.id === sp.id), patch);
      else DB.suppliers.push({ id: "sup-" + Date.now(), site_id: siteId, ...patch });
      toast(sp ? "บันทึกการแก้ไขแล้ว" : "เพิ่มซัพพลายเออร์แล้ว");
    },
  });
}

function confirmModal(title, desc, submitLabel, onOk) {
  openModal({ title, desc, submitLabel, danger: true, body: `<p style="color:var(--muted)">การกระทำนี้ย้อนกลับไม่ได้</p>`,
    onSubmit() { onOk(); } });
}

/* ---------- นำเข้าไฟล์ ---------- */
function loadCsvText(text, fileName) {
  const parsed = parseCsv(text);
  if (!parsed.headers.length) return toast("ไม่พบหัวตารางในไฟล์", "err");
  if (!parsed.rows.length) return toast("ไม่พบข้อมูลในไฟล์ (มีแต่หัวตาราง)", "err");
  ui.imp = { step: "map", fileName, headers: parsed.headers, rows: parsed.rows,
             mapping: autoDetectMapping(parsed.headers), mode: "upsert", summary: null };
  render();
}

function handleFile(file) {
  if (!file) return;
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
    return toast("prototype นี้อ่านได้เฉพาะ .csv — แอปจริงแปลง .xlsx ให้ฝั่งเซิร์ฟเวอร์ด้วย ExcelJS", "err");
  }
  if (!name.endsWith(".csv") && !name.endsWith(".txt") && file.type !== "text/csv") {
    return toast("รองรับเฉพาะไฟล์ .csv", "err");
  }
  const reader = new FileReader();
  reader.onload = () => loadCsvText(String(reader.result), file.name);
  reader.onerror = () => toast("อ่านไฟล์ไม่สำเร็จ", "err");
  reader.readAsText(file, "utf-8");
}

function commitImport() {
  const { rows } = applyMapping(ui.imp.rows, ui.imp.mapping);
  const mode = ui.imp.mode;
  let inserted = 0, updated = 0, skipped = 0, newSups = 0;

  if (mode === "replace") {
    const ids = new Set(DB.materials.filter((m) => m.site_id === siteId).map((m) => m.id));
    DB.materials = DB.materials.filter((m) => !ids.has(m.id));
    DB.purchase_orders = DB.purchase_orders.filter((p) => !ids.has(p.material_id));
    DB.usage_logs = DB.usage_logs.filter((l) => !ids.has(l.material_id));
  }

  for (const r of rows) {
    let supplierId = null;
    if (r.supplier_name) {
      let sp = DB.suppliers.find((s) => s.site_id === siteId && s.name === r.supplier_name);
      if (!sp) {
        sp = { id: "sup-" + Date.now() + "-" + newSups, site_id: siteId, name: r.supplier_name, contact: null, email: null, phone: null };
        DB.suppliers.push(sp);
        newSups++;
      }
      supplierId = sp.id;
    }
    const existing = DB.materials.find((m) => m.site_id === siteId && m.name.toLowerCase() === r.name.toLowerCase());
    if (existing) {
      if (mode === "insert") { skipped++; continue; }
      Object.assign(existing, {
        unit: r.unit, qty_on_hand: r.qty_on_hand, reorder_point: r.reorder_point,
        usage_rate_per_day: r.usage_rate_per_day, unit_price: r.unit_price,
        lead_time_days: r.lead_time_days, min_order_qty: r.min_order_qty,
        code: r.code ?? existing.code, category: r.category ?? existing.category,
        supplier_id: supplierId ?? existing.supplier_id,
      });
      updated++;
    } else {
      DB.materials.push({
        id: "mat-" + Date.now() + "-" + inserted, site_id: siteId, name: r.name, code: r.code,
        category: r.category, unit: r.unit, qty_on_hand: r.qty_on_hand, reorder_point: r.reorder_point,
        usage_rate_per_day: r.usage_rate_per_day, unit_price: r.unit_price,
        lead_time_days: r.lead_time_days, min_order_qty: r.min_order_qty, supplier_id: supplierId,
      });
      inserted++;
    }
  }
  ui.imp.summary = { inserted, updated, skipped, suppliers: newSups };
  ui.imp.step = "done";
  render();
}

/* ---------- แก้ไขในตาราง ---------- */
function commitEdit(input) {
  const e = ui.editing;
  if (!e) return;
  const m = DB.materials.find((x) => x.id === e.id);
  ui.editing = null;
  if (!m) return render(true);

  const raw = input.value.trim();
  if (e.field === "name" || e.field === "unit") {
    if (!raw) { toast(e.field === "name" ? "ชื่อวัสดุห้ามว่าง" : "หน่วยห้ามว่าง", "err"); return render(true); }
    m[e.field] = raw;
  } else {
    const n = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(n)) { toast("กรุณากรอกเป็นตัวเลข", "err"); return render(true); }
    if (n < 0) { toast("ค่าต้องไม่ติดลบ", "err"); return render(true); }
    m[e.field] = e.field === "lead_time_days" ? Math.round(n) : n;
  }
  render(true);
}

/* ---------- เหตุการณ์ ---------- */
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-act], [data-nav], [data-site], [data-sort], [data-edit]");

  // ปิดเมนูเลือกไซต์เมื่อคลิกที่อื่น
  if (ui.siteMenu && !ev.target.closest("#siteSwitch")) { ui.siteMenu = false; renderShell(); }
  if (!t) return;

  if (t.dataset.nav) {
    if (t.dataset.status) { ui.matStatus = t.dataset.status; }
    return go(t.dataset.nav);
  }
  if (t.dataset.site) { siteId = t.dataset.site; ui.siteMenu = false; ui.matSel.clear(); ui.reorderSel.clear(); ui.reorderQty = {}; return render(); }
  if (t.dataset.sort) {
    const k = t.dataset.sort;
    ui.matSort = ui.matSort.key === k
      ? { key: k, dir: ui.matSort.dir === "asc" ? "desc" : "asc" }
      : { key: k, dir: k === "name" || k === "status" ? "asc" : "desc" };
    return render(true);
  }
  if (t.dataset.edit) { ui.editing = { id: t.dataset.id, field: t.dataset.edit }; return render(true); }

  const act = t.dataset.act;
  const id = t.dataset.id;
  const mat = () => materialRows().find((m) => m.id === id);

  switch (act) {
    case "theme": {
      const next = currentTheme() === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      renderShell(); renderCharts();
      break;
    }
    case "site-menu": ui.siteMenu = !ui.siteMenu; renderShell(); break;
    case "modal-close": closeModal(); break;

    case "clear-filters":
      ui.matSearch = ""; ui.matStatus = "all"; ui.matSupplier = "all"; ui.matCategory = "all"; render(); break;
    case "sel-clear": ui.matSel.clear(); render(true); break;
    case "sel-delete": {
      const ids = [...ui.matSel];
      confirmModal(`ลบวัสดุ ${ids.length} รายการ?`,
        "ประวัติการเบิกและใบสั่งซื้อที่ผูกกับวัสดุเหล่านี้จะถูกลบไปด้วย", "ลบทั้งหมด", () => {
          const set = new Set(ids);
          DB.materials = DB.materials.filter((m) => !set.has(m.id));
          DB.purchase_orders = DB.purchase_orders.filter((p) => !set.has(p.material_id));
          DB.usage_logs = DB.usage_logs.filter((l) => !set.has(l.material_id));
          ui.matSel.clear();
          toast(`ลบแล้ว ${ids.length} รายการ`);
        });
      break;
    }
    case "material-new": materialModal(null); break;
    case "material-edit": materialModal(DB.materials.find((m) => m.id === id)); break;
    case "usage": usageModal(mat()); break;

    case "recalc": {
      let n = 0;
      const from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      for (const m of DB.materials.filter((x) => x.site_id === siteId)) {
        const used = DB.usage_logs.filter((l) => l.material_id === m.id && l.date >= from)
          .reduce((s, l) => s + l.qty_used, 0);
        if (used <= 0) continue;
        const rate = Math.round((used / 30) * 1000) / 1000;
        if (rate !== m.usage_rate_per_day) { m.usage_rate_per_day = rate; n++; }
      }
      toast(n ? `อัปเดตอัตราการใช้ต่อวันจากประวัติจริง ${n} รายการ` : "ยังไม่มีประวัติการเบิกใช้ 30 วันล่าสุดให้คำนวณ", n ? "ok" : "info");
      render(true);
      break;
    }
    case "export":
      toast(`ใน prototype ยังไม่ส่งออกไฟล์จริง — แอปจริงดาวน์โหลด .xlsx ${t.dataset.what === "po" ? "ของใบสั่งซื้อ" : "ของรายการวัสดุ"} พร้อมหัวตารางภาษาไทย`, "info");
      break;
    case "print":
      toast("แอปจริงเปิดหน้ารายงานสำหรับพิมพ์ แล้วเลือก \"บันทึกเป็น PDF\" ในหน้าต่างพิมพ์", "info");
      break;

    case "pick-file": document.getElementById("fileInput").click(); break;
    case "sample-file": loadCsvText(SAMPLE_CSV, "material-template.csv"); break;
    case "import-reset": ui.imp = { step: "upload", fileName: "", headers: [], rows: [], mapping: {}, mode: "upsert", summary: null }; render(); break;
    case "import-review": ui.imp.step = "review"; render(); break;
    case "import-back": ui.imp.step = "map"; render(); break;
    case "import-commit": commitImport(); break;

    case "reorder-all": {
      const cands = materialRows().filter((m) => m.suggested_order_qty > 0);
      if (cands.every((m) => ui.reorderSel.has(m.id))) ui.reorderSel.clear();
      else cands.forEach((m) => ui.reorderSel.add(m.id));
      render(true);
      break;
    }
    case "po-create": {
      const cands = materialRows().filter((m) => m.suggested_order_qty > 0 && ui.reorderSel.has(m.id));
      let seq = DB.purchase_orders.length + 1;
      const stamp = new Date();
      const prefix = "PO-" + String(stamp.getFullYear() % 100).padStart(2, "0") + String(stamp.getMonth() + 1).padStart(2, "0") + "-";
      for (const m of cands) {
        const q = Number(ui.reorderQty[m.id] !== undefined ? ui.reorderQty[m.id] : m.suggested_order_qty);
        if (!(q > 0)) { toast(`จำนวนที่สั่งของ "${m.name}" ไม่ถูกต้อง`, "err"); return; }
        DB.purchase_orders.push({
          id: "po-" + Date.now() + "-" + seq, site_id: siteId,
          po_number: prefix + String(90000 + seq++).slice(1),
          material_id: m.id, supplier_id: m.supplier_id, qty_ordered: q, unit_price: m.unit_price,
          status: "pending", expected_date: ui.reorderDate || null, received_at: null, note: null,
          created_at: new Date().toISOString(),
        });
      }
      toast(`สร้างใบขอซื้อ ${cands.length} ใบแล้ว`);
      ui.reorderSel.clear(); ui.reorderQty = {};
      render(true);
      break;
    }
    case "po-status": {
      const po = DB.purchase_orders.find((p) => p.id === id);
      const to = t.dataset.to;
      const m = DB.materials.find((x) => x.id === po.material_id);
      if (to === "received") {
        confirmModal("รับของเข้าคลัง?",
          `${m ? m.name : ""} จำนวน ${fmtNum(po.qty_ordered)} ${m ? m.unit : ""} — ยอดคงเหลือจะถูกบวกเพิ่มทันที`,
          "รับของ", () => {
            if (m) m.qty_on_hand += po.qty_ordered;
            po.status = "received";
            po.received_at = new Date().toISOString();
            toast(`รับของเข้าคลังแล้ว — เพิ่มสต๊อก ${fmtNum(po.qty_ordered)} ${m ? m.unit : ""}`);
          });
      } else if (to === "cancelled") {
        confirmModal(`ยกเลิกใบสั่งซื้อ ${po.po_number}?`, "รายการนี้จะไม่ถูกนับเป็นของที่สั่งค้างอีกต่อไป", "ยกเลิกใบสั่งซื้อ", () => {
          po.status = "cancelled";
          toast("ยกเลิกใบสั่งซื้อแล้ว");
        });
      } else {
        po.status = to;
        toast(`เปลี่ยนสถานะเป็น "${PO_LABEL[to]}" แล้ว`);
        render(true);
      }
      break;
    }
    case "po-delete": {
      const po = DB.purchase_orders.find((p) => p.id === id);
      confirmModal(`ลบใบสั่งซื้อ ${po.po_number}?`, "", "ลบใบสั่งซื้อ", () => {
        DB.purchase_orders = DB.purchase_orders.filter((p) => p.id !== id);
        toast("ลบใบสั่งซื้อแล้ว");
      });
      break;
    }

    case "supplier-new": supplierModal(null); break;
    case "supplier-edit": supplierModal(DB.suppliers.find((s) => s.id === id)); break;
    case "supplier-delete": {
      const sp = DB.suppliers.find((s) => s.id === id);
      confirmModal(`ลบ "${sp.name}"?`, "วัสดุที่ผูกกับซัพพลายเออร์รายนี้จะถูกตั้งเป็น \"ไม่ระบุ\"", "ลบ", () => {
        DB.suppliers = DB.suppliers.filter((s) => s.id !== id);
        DB.materials.forEach((m) => { if (m.supplier_id === id) m.supplier_id = null; });
        toast("ลบซัพพลายเออร์แล้ว");
      });
      break;
    }
    case "alert-save": {
      const a = DB.alert_settings[siteId];
      const raw = $("#recips").value;
      const emails = raw.split(/[,\n;]/).map((s) => s.trim()).filter(Boolean);
      const bad = emails.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
      if (bad.length) return toast(`อีเมลไม่ถูกต้อง: ${bad.join(", ")}`, "err");
      a.recipient_emails = [...new Set(emails)];
      a.trigger_mode = $("#tmode").value;
      a.days_threshold = Math.max(0, Math.round(+$("#dthr").value || 0));
      a.cooldown_hours = Math.max(0, Math.round(+$("#cdown").value || 0));
      toast("บันทึกการตั้งค่าแจ้งเตือนแล้ว");
      render(true);
      break;
    }
    case "alert-test": {
      const a = DB.alert_settings[siteId];
      if (!a.recipient_emails.length) return toast("ยังไม่ได้ใส่อีเมลผู้รับ", "err");
      const n = materialRows().filter((m) => m.status !== "ok").length;
      a.last_sent_at = new Date().toISOString();
      toast(`prototype: จำลองการส่งถึง ${a.recipient_emails.length} อีเมล — วัสดุ ${n} รายการ`, "info");
      render(true);
      break;
    }
    case "site-save": {
      const s = site();
      const name = $("#sname").value.trim();
      if (!name) return toast("กรุณากรอกชื่อไซต์งาน", "err");
      s.name = name;
      s.location = $("#sloc").value.trim() || null;
      s.code = $("#scode").value.trim() || null;
      toast("บันทึกข้อมูลไซต์งานแล้ว");
      render(true);
      break;
    }
  }
});

/* การพิมพ์ในช่องค้นหา / ตัวกรอง / จำนวนที่จะสั่ง */
document.addEventListener("input", (ev) => {
  const el = ev.target;
  if (el.id === "matSearch") { ui.matSearch = el.value; return rerenderKeepFocus(el); }
  if (el.id === "poSearch") { ui.poSearch = el.value; return rerenderKeepFocus(el); }
  if (el.dataset.reorderQty) { ui.reorderQty[el.dataset.reorderQty] = el.value; return rerenderKeepFocus(el); }
});

document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (el.dataset.filter) { ui[el.dataset.filter] = el.value; return render(true); }
  if (el.dataset.map) { ui.imp.mapping[el.dataset.map] = el.value || null; return render(true); }
  if (el.dataset.act === "import-mode") { ui.imp.mode = el.value; return render(true); }
  if (el.dataset.sel) { el.checked ? ui.matSel.add(el.dataset.sel) : ui.matSel.delete(el.dataset.sel); return render(true); }
  if (el.dataset.act === "sel-all") {
    const rows = filteredMaterials();
    el.checked ? rows.forEach((m) => ui.matSel.add(m.id)) : ui.matSel.clear();
    return render(true);
  }
  if (el.dataset.reorder) { el.checked ? ui.reorderSel.add(el.dataset.reorder) : ui.reorderSel.delete(el.dataset.reorder); return render(true); }
  if (el.id === "expDate") { ui.reorderDate = el.value; return render(true); }
  if (el.dataset.alert === "enabled") {
    DB.alert_settings[siteId].enabled = el.checked;
    toast(el.checked ? "เปิดการแจ้งเตือนแล้ว" : "ปิดการแจ้งเตือนแล้ว", "info");
    return render(true);
  }
  if (el.dataset.alert === "trigger_mode") { DB.alert_settings[siteId].trigger_mode = el.value; return render(true); }
  if (el.id === "fileInput") { handleFile(el.files[0]); el.value = ""; }
});

/** ช่องค้นหาจะถูกวาดใหม่ทุกครั้ง — คืนโฟกัสและตำแหน่งเคอร์เซอร์ให้ผู้ใช้พิมพ์ต่อได้ */
function rerenderKeepFocus(el) {
  const sel = el.id ? "#" + el.id : `[data-reorder-qty="${el.dataset.reorderQty}"]`;
  const pos = el.selectionStart;
  render(true);
  const next = pageEl().querySelector(sel);
  if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
}

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    if (document.getElementById("overlay").innerHTML) return closeModal();
    if (ui.editing) { ui.editing = null; return render(true); }
  }
  if (ev.target.dataset?.editInput && ev.key === "Enter") { ev.preventDefault(); commitEdit(ev.target); }
});

document.addEventListener("focusout", (ev) => {
  if (ev.target.dataset?.editInput && ui.editing) commitEdit(ev.target);
});

document.addEventListener("submit", (ev) => {
  if (ev.target.id !== "modalForm") return;
  ev.preventDefault();
  const err = modalOnSubmit ? modalOnSubmit(ev.target.elements) : null;
  if (err) return toast(err, "err");
  closeModal();
  render(true);
});

/* ลากไฟล์มาวาง */
let dragDepth = 0;
document.addEventListener("dragenter", (ev) => {
  const dz = document.getElementById("dropzone");
  if (!dz) return;
  ev.preventDefault(); dragDepth++; dz.dataset.drag = "1";
});
document.addEventListener("dragleave", (ev) => {
  const dz = document.getElementById("dropzone");
  if (!dz) return;
  ev.preventDefault(); if (--dragDepth <= 0) dz.dataset.drag = "";
});
document.addEventListener("dragover", (ev) => { if (document.getElementById("dropzone")) ev.preventDefault(); });
document.addEventListener("drop", (ev) => {
  const dz = document.getElementById("dropzone");
  if (!dz) return;
  ev.preventDefault(); dragDepth = 0; dz.dataset.drag = "";
  handleFile(ev.dataTransfer.files?.[0]);
});

/* เมนูบนมือถือ */
document.getElementById("menuBtn").addEventListener("click", () => {
  const sb = document.getElementById("sidebar");
  const open = sb.dataset.open !== "1";
  sb.dataset.open = open ? "1" : "";
  document.getElementById("menuBtn").setAttribute("aria-expanded", String(open));
});

/* crosshair + tooltip ของกราฟแนวโน้ม */
const tip = document.createElement("div");
tip.style.cssText = "position:fixed;z-index:70;pointer-events:none;display:none;padding:7px 11px;border-radius:10px;" +
  "border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:12.5px;box-shadow:var(--shadow-lg);white-space:nowrap";
document.body.appendChild(tip);
document.addEventListener("mousemove", (ev) => {
  const hit = ev.target.closest?.(".hit");
  const cross = document.getElementById("crosshair");
  if (!hit) { tip.style.display = "none"; if (cross) cross.setAttribute("opacity", "0"); return; }
  tip.textContent = hit.dataset.tip;
  tip.style.display = "block";
  const w = tip.offsetWidth;
  tip.style.left = Math.min(Math.max(ev.clientX - w / 2, 8), innerWidth - w - 8) + "px";
  tip.style.top = (ev.clientY - tip.offsetHeight - 12) + "px";
  if (cross) { cross.setAttribute("x1", hit.dataset.cx); cross.setAttribute("x2", hit.dataset.cx); cross.setAttribute("opacity", "1"); }
});

/* วาดกราฟใหม่เมื่อขนาดหน้าจอเปลี่ยน */
let rt;
addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(renderCharts, 140); });
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { renderShell(); renderCharts(); });

render();
