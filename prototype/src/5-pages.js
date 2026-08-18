/* =============================================================================
   สถานะหน้าจอ + การเรนเดอร์แต่ละหน้า
   ============================================================================= */
const ui = {
  matSearch: "", matStatus: "all", matSupplier: "all", matCategory: "all",
  matSort: { key: "status", dir: "asc" }, matSel: new Set(),
  poSearch: "", poStatus: "all",
  imp: { step: "upload", fileName: "", headers: [], rows: [], mapping: {}, mode: "upsert", summary: null, busy: false },
  reorderSel: new Set(), reorderQty: {}, reorderDate: "",
  siteMenu: false, editing: null,
};

const NAV = [
  { id: "dashboard", label: "แดชบอร์ด", icon: "dashboard" },
  { id: "import", label: "นำเข้าข้อมูล", icon: "upload" },
  { id: "materials", label: "รายการวัสดุ", icon: "boxes" },
  { id: "orders", label: "ใบสั่งซื้อ", icon: "clipboard" },
  { id: "settings", label: "ตั้งค่า", icon: "settings" },
];

/* ---------- โครงหน้าจอ ---------- */
function renderShell() {
  const s = site();
  const reorderCount = materialRows().filter((m) => m.suggested_order_qty > 0).length;

  document.getElementById("nav").innerHTML = NAV.map((n) => `
    <button class="nav-item" data-nav="${n.id}" ${route === n.id ? 'aria-current="page"' : ""}>
      ${icon(n.icon)}<span>${n.label}</span>
      ${n.id === "orders" && reorderCount ? `<span class="nav-count num">${reorderCount}</span>` : ""}
    </button>`).join("");

  document.getElementById("siteSwitch").innerHTML = `
    <button class="tile" data-act="site-menu" style="padding:9px 11px;display:flex;align-items:center;gap:10px;box-shadow:none"
            aria-haspopup="listbox" aria-expanded="${ui.siteMenu}">
      <span class="brand-mark" style="width:32px;height:32px;border-radius:9px;background:var(--primary);color:var(--on-primary)">${icon("building", 16)}</span>
      <span style="min-width:0;flex:1;text-align:start">
        <span class="trunc" style="max-width:130px;font-weight:500;font-size:13.5px">${esc(s.name)}</span>
        <span class="trunc" style="max-width:130px;font-size:11.5px;color:var(--muted)">${esc(s.location || "ไม่ได้ระบุสถานที่")}</span>
      </span>
      <span style="color:var(--muted);flex:none">${icon("chevron", 15)}</span>
    </button>
    ${ui.siteMenu ? `
    <div role="listbox" class="card" style="margin-top:6px;padding:6px">
      ${DB.sites.map((x) => `
        <button class="nav-item" role="option" aria-selected="${x.id === siteId}" data-site="${x.id}" style="gap:8px">
          <span style="color:${x.id === siteId ? "var(--ink)" : "transparent"}">${icon("check", 15)}</span>
          <span style="min-width:0;text-align:start">
            <span class="trunc" style="max-width:150px;color:var(--ink)">${esc(x.name)}</span>
            <span class="trunc" style="max-width:150px;font-size:11.5px">${esc(x.location || "")}</span>
          </span>
        </button>`).join("")}
    </div>` : ""}`;

  document.getElementById("topTitle").textContent = s.name;
  const themeIcon = currentTheme() === "dark" ? icon("sun", 17) : icon("moon", 17);
  document.getElementById("themeBtn").innerHTML = themeIcon;
  document.getElementById("themeBtnM").innerHTML = themeIcon;
}

/* ---------- แดชบอร์ด ---------- */
function pageDashboard() {
  const rows = materialRows();
  const sum = summary(rows);
  const s = site();

  if (!rows.length) {
    return head("แดชบอร์ด", `${s.name}${s.location ? " · " + s.location : ""}`) + `
      <div class="card">${emptyState("boxes", "ยังไม่มีวัสดุในไซต์งานนี้",
        "เริ่มด้วยการนำเข้ารายการวัสดุจากไฟล์ Excel หรือ CSV ที่คุณใช้อยู่แล้ว",
        `<button class="btn" data-nav="import">นำเข้าข้อมูลวัสดุ ${icon("arrowRight", 16)}</button>`)}</div>`;
  }

  const needsOrder = rows
    .filter((m) => m.suggested_order_qty > 0)
    .sort((a, b) => (STATUS_RANK[a.status] - STATUS_RANK[b.status]) ||
      ((a.days_to_stockout ?? 1e9) - (b.days_to_stockout ?? 1e9)))
    .slice(0, 6);

  return head("แดชบอร์ด", `${s.name}${s.location ? " · " + s.location : ""}`,
      `<button class="btn sec sm" data-nav="import">${icon("upload", 16)} นำเข้าข้อมูล</button>`) + `

  <div class="tiles">
    ${tile("มูลค่าสต๊อกรวม", fmtBaht(sum.total_stock_value), `จากวัสดุ ${fmtInt(sum.material_count)} รายการ`, "coins")}
    ${tile("ต้องสั่งซื้อ", fmtInt(sum.reorder_count), `มูลค่าประมาณ ${fmtBaht(sum.suggested_order_value)}`, "clipboard",
      sum.reorder_count ? "t-low" : "", "orders")}
    ${tile("วัสดุวิกฤต", fmtInt(sum.critical_count), "ถึงหรือต่ำกว่าจุดสั่งซื้อ", "alert",
      sum.critical_count ? "t-crit" : "", "materials", "critical")}
    ${tile("ต้องเฝ้าระวัง", fmtInt(sum.critical_count + sum.low_count), `ปกติ ${fmtInt(sum.ok_count)} รายการ`, "boxes",
      sum.critical_count + sum.low_count ? "t-low" : "t-ok", "materials", "low")}
  </div>

  <div class="split">
    <section class="card">
      ${cardHead("ระดับสต๊อกเทียบจุดสั่งซื้อ", "แสดงเป็นเปอร์เซ็นต์ของจุดสั่งซื้อ เพื่อเทียบวัสดุที่ใช้หน่วยนับต่างกันได้")}
      <div class="chart-wrap"><div class="chart" data-chart="stock"></div>
        <div class="legend">
          ${["critical", "low", "ok"].map((st) =>
            `<span><span class="swatch" style="background:var(--${STATUS_CLASS[st]})"></span>${STATUS_LABEL[st]}</span>`).join("")}
        </div>
      </div>
    </section>

    <section class="card">
      ${cardHead("ต้องสั่งซื้อ", "เรียงตามความเร่งด่วน",
        `<button class="btn sec sm" data-nav="orders">ออกใบสั่งซื้อ</button>`)}
      ${needsOrder.length ? `<ul class="list">${needsOrder.map((m) => `
        <li style="display:flex;gap:12px;align-items:flex-start">
          <span style="min-width:0;flex:1">
            <span class="trunc" style="max-width:100%;font-weight:500">${esc(m.name)}</span>
            <span style="display:block;font-size:12px;color:var(--muted)">
              คงเหลือ ${fmtNum(m.qty_on_hand)} ${esc(m.unit)} · หมดใน ${fmtDays(m.days_to_stockout)}
            </span>
          </span>
          <span style="text-align:end;flex:none">
            ${statusBadge(m.status)}
            <span style="display:block;margin-top:3px;font-size:12px;color:var(--muted)" class="num">
              แนะนำสั่ง ${fmtNum(m.suggested_order_qty)} ${esc(m.unit)}
            </span>
          </span>
        </li>`).join("")}</ul>`
        : emptyState("checkCircle", "สต๊อกเพียงพอทุกรายการ", "ยังไม่มีวัสดุที่ถึงจุดสั่งซื้อ")}
    </section>
  </div>

  <div class="split">
    <section class="card">
      ${cardHead("แนวโน้มการใช้วัสดุ 30 วันย้อนหลัง", "วัดเป็นมูลค่าที่เบิกใช้ต่อวัน เพราะวัสดุแต่ละชนิดใช้หน่วยนับต่างกัน")}
      <div class="chart-wrap" style="position:relative"><div class="chart" data-chart="trend"></div></div>
    </section>
    <section class="card">
      ${cardHead("มูลค่าสต๊อกตามหมวดหมู่", "8 หมวดที่มีมูลค่าสูงสุด")}
      <div class="chart-wrap"><div class="chart" data-chart="value"></div></div>
    </section>
  </div>

  <section class="card">
    ${cardHead("สรุปสถานะทั้งหมด", "ข้อมูลเดียวกับกราฟด้านบนในรูปแบบตาราง",
      `<button class="btn sec sm" data-nav="materials">ดูรายการทั้งหมด</button>`)}
    <div class="scroll">
      <table>
        <thead><tr>
          <th>สถานะ</th><th class="end">จำนวนวัสดุ</th><th class="end">มูลค่าสต๊อก</th><th class="end">แนะนำสั่งซื้อ</th>
        </tr></thead>
        <tbody>
          ${["critical", "low", "ok"].map((st) => {
            const g = rows.filter((m) => m.status === st);
            const val = g.reduce((a, m) => a + m.stock_value, 0);
            const ord = g.reduce((a, m) => a + m.suggested_order_qty * m.unit_price, 0);
            return `<tr><td>${statusBadge(st)}</td>
              <td class="end num">${fmtInt(g.length)}</td>
              <td class="end num">${fmtBaht(val)}</td>
              <td class="end num">${ord > 0 ? fmtBaht(ord) : "-"}</td></tr>`;
          }).join("")}
          <tr style="font-weight:500">
            <td>รวมทั้งหมด</td>
            <td class="end num">${fmtInt(rows.length)}</td>
            <td class="end num">${fmtBaht(sum.total_stock_value)}</td>
            <td class="end num">${fmtBaht(sum.suggested_order_value)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>`;
}

/* ---------- รายการวัสดุ ---------- */
const MAT_COLS = [
  { key: "name", label: "ชื่อวัสดุ", sortable: true },
  { key: "unit", label: "หน่วย" },
  { key: "qty_on_hand", label: "คงเหลือ", sortable: true, end: true, edit: "number" },
  { key: "reorder_point", label: "จุดสั่งซื้อ", sortable: true, end: true, edit: "number" },
  { key: "usage_rate_per_day", label: "ใช้/วัน", sortable: true, end: true, edit: "number" },
  { key: "days_to_stockout", label: "จะหมดใน", sortable: true, end: true },
  { key: "status", label: "สถานะ", sortable: true },
  { key: "suggested_order_qty", label: "แนะนำสั่ง", end: true },
  { key: "unit_price", label: "ราคา/หน่วย", end: true, edit: "number" },
  { key: "stock_value", label: "มูลค่า", sortable: true, end: true },
  { key: "supplier_name", label: "ซัพพลายเออร์" },
];

function filteredMaterials() {
  const q = ui.matSearch.trim().toLowerCase();
  let rows = materialRows().filter((m) => {
    if (ui.matStatus !== "all" && m.status !== ui.matStatus) return false;
    if (ui.matSupplier !== "all") {
      if (ui.matSupplier === "none" ? m.supplier_id !== null : m.supplier_id !== ui.matSupplier) return false;
    }
    if (ui.matCategory !== "all" && (m.category || "") !== ui.matCategory) return false;
    if (!q) return true;
    return [m.name, m.code, m.supplier_name, m.category].some((v) => (v || "").toLowerCase().includes(q));
  });

  const { key, dir } = ui.matSort;
  const f = dir === "asc" ? 1 : -1;
  return rows.sort((a, b) => {
    if (key === "name") return a.name.localeCompare(b.name, "th") * f;
    if (key === "status") {
      const d = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      return d !== 0 ? d * f : a.name.localeCompare(b.name, "th");
    }
    const av = a[key], bv = b[key];
    if (av === null && bv === null) return 0;
    if (av === null) return 1;          // "ไม่มีการใช้งาน" ไปท้ายเสมอ
    if (bv === null) return -1;
    return (av - bv) * f;
  });
}

function pageMaterials() {
  const all = materialRows();
  const rows = filteredMaterials();
  const cats = [...new Set(all.map((m) => m.category).filter(Boolean))].sort();
  const sups = suppliersOf();
  const active = ui.matSearch || ui.matStatus !== "all" || ui.matSupplier !== "all" || ui.matCategory !== "all";
  const totalValue = rows.reduce((s, m) => s + m.stock_value, 0);
  const crit = rows.filter((m) => m.status === "critical").length;

  return head("รายการวัสดุ", `คลิกที่ตัวเลขหรือชื่อในตารางเพื่อแก้ไขได้ทันที · ${esc(site().name)}`) + `
  <section class="card">
    <div class="toolbar">
      <span class="search">${icon("search", 16)}
        <input class="input" id="matSearch" value="${attr(ui.matSearch)}" placeholder="ค้นหาชื่อ รหัส หรือซัพพลายเออร์" aria-label="ค้นหาวัสดุ">
      </span>
      <select class="select" data-filter="matStatus" style="width:auto" aria-label="กรองตามสถานะ">
        <option value="all">ทุกสถานะ</option>
        ${["critical", "low", "ok"].map((v) => opt(v, STATUS_LABEL[v], ui.matStatus)).join("")}
      </select>
      <select class="select" data-filter="matSupplier" style="width:auto" aria-label="กรองตามซัพพลายเออร์">
        <option value="all">ทุกซัพพลายเออร์</option>${opt("none", "ยังไม่ระบุ", ui.matSupplier)}
        ${sups.map((s) => opt(s.id, s.name, ui.matSupplier)).join("")}
      </select>
      ${cats.length ? `<select class="select" data-filter="matCategory" style="width:auto" aria-label="กรองตามหมวดหมู่">
        <option value="all">ทุกหมวดหมู่</option>${cats.map((c) => opt(c, c, ui.matCategory)).join("")}
      </select>` : ""}
      ${active ? `<button class="btn ghost sm" data-act="clear-filters">${icon("x", 15)} ล้างตัวกรอง</button>` : ""}
      <span class="spacer"></span>
      <button class="btn sec sm" data-act="recalc">${icon("refresh", 15)} คำนวณอัตราการใช้จริง</button>
      <button class="btn sec sm" data-act="export" data-what="materials">${icon("download", 15)} Excel</button>
      <button class="btn sec sm" data-act="print" data-what="materials">${icon("printer", 15)} PDF</button>
      <button class="btn sm" data-act="material-new">${icon("plus", 15)} เพิ่มวัสดุ</button>
    </div>
    <div class="meta">
      <span>แสดง <b class="num">${fmtInt(rows.length)}</b> จาก ${fmtInt(all.length)} รายการ</span>
      <span>มูลค่ารวม <b class="num">${fmtBaht(totalValue)}</b></span>
      ${crit ? `<span style="color:var(--crit)">วิกฤต ${fmtInt(crit)} รายการ</span>` : ""}
    </div>
  </section>

  ${ui.matSel.size ? `<div class="card row" style="padding:9px 14px">
    <span style="font-size:13px">เลือกไว้ ${ui.matSel.size} รายการ</span>
    <button class="btn ghost sm" data-act="sel-clear">ยกเลิกการเลือก</button>
    <button class="btn danger sm" data-act="sel-delete">${icon("trash", 15)} ลบที่เลือก</button>
  </div>` : ""}

  ${!rows.length ? `<div class="card">${emptyState("boxes",
      active ? "ไม่พบวัสดุที่ตรงกับตัวกรอง" : "ยังไม่มีวัสดุในไซต์งานนี้",
      active ? "ลองล้างตัวกรองหรือเปลี่ยนคำค้นหา" : "นำเข้าจากไฟล์ Excel/CSV หรือเพิ่มทีละรายการก็ได้",
      active ? `<button class="btn sec" data-act="clear-filters">ล้างตัวกรอง</button>`
             : `<button class="btn" data-act="material-new">${icon("plus", 16)} เพิ่มวัสดุ</button>`)}</div>`
  : `
  <section class="card dtable" style="overflow:hidden">
    <div class="scroll">
      <table style="min-width:1120px">
        <thead><tr>
          <th style="width:38px"><input type="checkbox" data-act="sel-all" ${rows.every((m) => ui.matSel.has(m.id)) ? "checked" : ""} aria-label="เลือกทั้งหมดที่แสดงอยู่"></th>
          ${MAT_COLS.map((c) => `<th class="${c.end ? "end" : ""}">${c.sortable ? sortBtn(c) : c.label}</th>`).join("")}
          <th class="pin" style="width:78px"></th>
        </tr></thead>
        <tbody>${rows.map(matRow).join("")}</tbody>
      </table>
    </div>
  </section>

  <div class="mcard">${rows.map(matCard).join("")}</div>`}`;
}

function sortBtn(c) {
  const on = ui.matSort.key === c.key;
  const ic = !on ? "sortNone" : ui.matSort.dir === "asc" ? "sortUp" : "sortDown";
  return `<button class="sort-btn" data-sort="${c.key}" data-active="${on ? 1 : 0}"
    aria-label="เรียงตาม${c.label}">${c.end ? icon(ic, 13) + c.label : c.label + icon(ic, 13)}</button>`;
}

function matRow(m) {
  const cell = (field, value, opts = {}) => {
    const editing = ui.editing && ui.editing.id === m.id && ui.editing.field === field;
    if (editing) {
      return `<input class="cell-input" data-edit-input="1" type="${opts.type || "text"}" step="any" min="0"
        value="${attr(value)}" aria-label="${attr(opts.aria || field)}">`;
    }
    return `<button class="cell-btn" data-edit="${field}" data-id="${m.id}"
      aria-label="แก้ไข${attr(opts.aria || field)}">${opts.display}</button>`;
  };

  return `<tr data-row="${m.id}">
    <td><input type="checkbox" data-sel="${m.id}" ${ui.matSel.has(m.id) ? "checked" : ""} aria-label="เลือก ${attr(m.name)}"></td>
    <td style="min-width:210px">${cell("name", m.name, {
      aria: "ชื่อวัสดุ " + m.name,
      display: `<span class="mname">${esc(m.name)}</span>${m.code || m.category
        ? `<span class="msub">${esc([m.code, m.category].filter(Boolean).join(" · "))}</span>` : ""}`,
    })}</td>
    <td style="white-space:nowrap">${cell("unit", m.unit, { aria: "หน่วยของ " + m.name, display: `<span style="color:var(--muted)">${esc(m.unit)}</span>` })}</td>
    <td class="end">${cell("qty_on_hand", m.qty_on_hand, { type: "number", aria: "จำนวนคงเหลือของ " + m.name, display: `<span class="num" style="font-weight:500">${fmtNum(m.qty_on_hand)}</span>` })}</td>
    <td class="end">${cell("reorder_point", m.reorder_point, { type: "number", aria: "จุดสั่งซื้อของ " + m.name, display: `<span class="num">${fmtNum(m.reorder_point)}</span>` })}</td>
    <td class="end">${cell("usage_rate_per_day", m.usage_rate_per_day, { type: "number", aria: "อัตราการใช้ต่อวันของ " + m.name, display: `<span class="num">${fmtNum(m.usage_rate_per_day)}</span>` })}</td>
    <td class="end num" style="color:${m.days_to_stockout !== null && m.days_to_stockout <= 3 ? "var(--crit)" : "var(--muted)"}">${fmtDays(m.days_to_stockout)}</td>
    <td style="white-space:nowrap">${statusBadge(m.status)}</td>
    <td class="end num">${m.suggested_order_qty > 0 ? `<span style="font-weight:500">${fmtNum(m.suggested_order_qty)}</span>` : `<span style="color:var(--muted)">-</span>`}
      ${m.open_po_qty > 0 ? `<span class="msub" style="display:block">สั่งค้าง ${fmtNum(m.open_po_qty)}</span>` : ""}</td>
    <td class="end">${cell("unit_price", m.unit_price, { type: "number", aria: "ราคาต่อหน่วยของ " + m.name, display: `<span class="num">${fmtNum(m.unit_price)}</span>` })}</td>
    <td class="end num" style="color:var(--muted)">${fmtBaht(m.stock_value)}</td>
    <td><span class="trunc" style="color:var(--muted)">${esc(m.supplier_name || "-")}</span></td>
    <td class="pin">
      <span style="display:flex;justify-content:flex-end;gap:2px">
        <button class="icon-btn" data-act="usage" data-id="${m.id}" title="บันทึกการเบิกใช้" aria-label="บันทึกการเบิก ${attr(m.name)}">${icon("minus", 17)}</button>
        <button class="icon-btn" data-act="material-edit" data-id="${m.id}" title="แก้ไขทั้งรายการ" aria-label="แก้ไข ${attr(m.name)}">${icon("pencil", 17)}</button>
      </span>
    </td>
  </tr>`;
}

function matCard(m) {
  const stat = (l, v, strong) =>
    `<div><dt style="font-size:11.5px;color:var(--muted)">${l}</dt><dd class="num" ${strong ? 'style="font-weight:500"' : ""}>${v}</dd></div>`;
  return `<article class="card" style="padding:14px">
    <div style="display:flex;gap:10px;align-items:flex-start">
      <div style="min-width:0;flex:1">
        <div class="trunc" style="max-width:100%;font-weight:500">${esc(m.name)}</div>
        <div class="trunc" style="max-width:100%;font-size:11.5px;color:var(--muted)">${esc([m.code, m.category, m.supplier_name].filter(Boolean).join(" · ") || "—")}</div>
      </div>${statusBadge(m.status)}
    </div>
    <dl style="display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;margin:12px 0 0">
      ${stat("คงเหลือ", fmtNum(m.qty_on_hand) + " " + esc(m.unit), true)}
      ${stat("จุดสั่งซื้อ", fmtNum(m.reorder_point) + " " + esc(m.unit))}
      ${stat("ใช้ต่อวัน", fmtNum(m.usage_rate_per_day) + " " + esc(m.unit))}
      ${stat("จะหมดใน", fmtDays(m.days_to_stockout))}
      ${stat("แนะนำสั่ง", m.suggested_order_qty > 0 ? fmtNum(m.suggested_order_qty) + " " + esc(m.unit) : "-")}
      ${stat("มูลค่า", fmtBaht(m.stock_value))}
    </dl>
    <div class="row" style="margin-top:12px">
      <button class="btn sec sm" data-act="usage" data-id="${m.id}">${icon("minus", 15)} เบิกใช้</button>
      <button class="btn sec sm" data-act="material-edit" data-id="${m.id}">${icon("pencil", 15)} แก้ไข</button>
    </div>
  </article>`;
}

/* ---------- ตัวช่วยสร้างบล็อกซ้ำ ๆ ---------- */
const head = (title, sub, action = "") =>
  `<div class="page-head"><div><h1 class="page-title">${esc(title)}</h1>
   ${sub ? `<p class="page-sub">${sub}</p>` : ""}</div>${action}</div>`;

const cardHead = (title, desc, action = "") =>
  `<div class="card-head"><div><h2 class="card-title">${esc(title)}</h2>
   ${desc ? `<p class="card-desc">${esc(desc)}</p>` : ""}</div>${action}</div>`;

const opt = (v, label, cur) => `<option value="${attr(v)}" ${cur === v ? "selected" : ""}>${esc(label)}</option>`;

function tile(label, value, sub, ic, tone = "", nav = "", filter = "") {
  const inner = `<span class="tile-label">${esc(label)} ${icon(ic, 16)}</span>
    <span class="tile-value ${tone}">${value}</span>
    <span class="tile-sub">${esc(sub)}</span>`;
  return nav
    ? `<button class="tile" data-nav="${nav}" ${filter ? `data-status="${filter}"` : ""}>${inner}</button>`
    : `<div class="tile">${inner}</div>`;
}

const emptyState = (ic, title, desc, action = "") =>
  `<div class="empty"><span class="empty-icon">${icon(ic, 38)}</span>
   <span class="empty-title">${esc(title)}</span>
   ${desc ? `<span class="empty-desc">${esc(desc)}</span>` : ""}${action}</div>`;
