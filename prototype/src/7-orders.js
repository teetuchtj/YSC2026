/* =============================================================================
   ใบสั่งซื้อ — รายการที่ต้องสั่ง + ประวัติการสั่งซื้อ
   ============================================================================= */
function pageOrders() {
  const rows = materialRows();
  const orders = poRows();
  const pending = orders.filter((p) => p.status === "pending");
  const ordered = orders.filter((p) => p.status === "ordered");
  const received = orders.filter((p) => p.status === "received");
  const openValue = [...pending, ...ordered].reduce((s, p) => s + p.qty_ordered * p.unit_price, 0);

  return head("ใบสั่งซื้อ",
    `ออกใบขอซื้อจากรายการที่ถึงจุดสั่งซื้อ และติดตามสถานะจนรับของ · ${esc(site().name)}`) + `
  <div class="tiles">
    ${tile("รออนุมัติ", fmtInt(pending.length), "ยังไม่ได้ส่งให้ซัพพลายเออร์", "clipboard", pending.length ? "t-low" : "")}
    ${tile("สั่งซื้อแล้ว", fmtInt(ordered.length), "กำลังรอของ", "send")}
    ${tile("รับของแล้ว", fmtInt(received.length), "บวกเข้าสต๊อกเรียบร้อย", "package", received.length ? "t-ok" : "")}
    ${tile("มูลค่าที่ค้างอยู่", fmtBaht(openValue), "ใบที่ยังไม่รับของ", "coins")}
  </div>
  ${reorderPanel(rows)}
  <div>
    <h2 class="card-title" style="margin-bottom:12px">ประวัติการสั่งซื้อ</h2>
    ${poList(orders)}
  </div>`;
}

function reorderPanel(rows) {
  const cands = rows.filter((m) => m.suggested_order_qty > 0);
  if (!cands.length) {
    return `<section class="card">
      ${cardHead("รายการที่ต้องสั่งซื้อ", "ระบบคำนวณจากจุดสั่งซื้อและอัตราการใช้")}
      ${emptyState("checkCircle", "สต๊อกเพียงพอทุกรายการ",
        "ยังไม่มีวัสดุที่ถึงจุดสั่งซื้อ หรือของที่สั่งค้างไว้ครอบคลุมความต้องการแล้ว")}
    </section>`;
  }

  const qtyOf = (m) => (ui.reorderQty[m.id] !== undefined ? ui.reorderQty[m.id] : String(m.suggested_order_qty));
  const total = cands.filter((m) => ui.reorderSel.has(m.id))
    .reduce((s, m) => s + (Number(qtyOf(m)) || 0) * m.unit_price, 0);
  const allSel = cands.every((m) => ui.reorderSel.has(m.id));

  return `<section class="card">
    ${cardHead("รายการที่ต้องสั่งซื้อ",
      `${cands.length} รายการ — จำนวนแนะนำคำนวณจากจุดสั่งซื้อ อัตราการใช้ และของที่สั่งค้างไว้`,
      `<button class="btn ghost sm" data-act="reorder-all">${allSel ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมด"}</button>`)}
    <ul>${cands.map((m) => {
      const on = ui.reorderSel.has(m.id);
      const q = Number(qtyOf(m)) || 0;
      return `<li style="padding:12px 16px;border-bottom:1px solid var(--line);${on ? "background:color-mix(in srgb,var(--surface-muted) 55%,transparent)" : ""}">
        <div style="display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 12px">
          <input type="checkbox" data-reorder="${m.id}" ${on ? "checked" : ""} style="margin-top:6px" aria-label="เลือก ${attr(m.name)} เพื่อสั่งซื้อ">
          <div style="min-width:0;flex:1 1 220px">
            <div class="row" style="gap:8px">
              <span class="trunc" style="max-width:100%;font-weight:500">${esc(m.name)}</span>${statusBadge(m.status)}
            </div>
            <div style="font-size:12px;color:var(--muted)">
              คงเหลือ ${fmtNum(m.qty_on_hand)} ${esc(m.unit)} · จุดสั่งซื้อ ${fmtNum(m.reorder_point)} ·
              หมดใน ${fmtDays(m.days_to_stockout)}${m.open_po_qty > 0 ? ` · สั่งค้าง ${fmtNum(m.open_po_qty)}` : ""}
            </div>
            <div style="font-size:12px;color:var(--muted)">
              ${esc(m.supplier_name || "ยังไม่ระบุซัพพลายเออร์")} · รอของ ${m.lead_time_days} วัน
            </div>
          </div>
          <div class="row" style="gap:8px;flex:0 0 auto">
            <input class="input num" type="number" step="any" min="0" style="width:110px;text-align:end"
              data-reorder-qty="${m.id}" value="${attr(qtyOf(m))}" aria-label="จำนวนที่จะสั่งของ ${attr(m.name)}">
            <span style="font-size:13px;color:var(--muted);white-space:nowrap;min-width:38px">${esc(m.unit)}</span>
            <span class="num" style="font-size:13px;color:var(--muted);min-width:92px;text-align:end">${fmtBaht(q * m.unit_price)}</span>
          </div>
        </div>
      </li>`;
    }).join("")}</ul>
    <div class="card-head" style="border-bottom:0;border-top:1px solid var(--line)">
      <span class="row">
        <label class="label" for="expDate">กำหนดรับของ</label>
        <input class="input" type="date" id="expDate" style="width:auto" value="${attr(ui.reorderDate)}">
      </span>
      <span class="row">
        <span style="font-size:13px;color:var(--muted)">เลือก ${ui.reorderSel.size} รายการ · รวม <b class="num" style="color:var(--ink)">${fmtBaht(total)}</b></span>
        <button class="btn" data-act="po-create" ${ui.reorderSel.size ? "" : "disabled"}>${icon("cart", 16)} ออกใบขอซื้อ</button>
      </span>
    </div>
    <p class="banner mute" style="margin:0;border-radius:0 0 var(--r-lg) var(--r-lg);border-top:1px solid var(--line)">
      ${icon("clipboard", 15)} ใบขอซื้อที่สร้างจะมีสถานะ "รออนุมัติ" และจะยังไม่บวกยอดคงเหลือจนกว่าจะกดรับของ
    </p>
  </section>`;
}

function poList(all) {
  const q = ui.poSearch.trim().toLowerCase();
  const rows = all.filter((p) => {
    if (ui.poStatus !== "all" && p.status !== ui.poStatus) return false;
    if (!q) return true;
    return [p.po_number, p.material?.name, p.supplier?.name].some((v) => (v || "").toLowerCase().includes(q));
  });
  const total = rows.reduce((s, p) => s + p.qty_ordered * p.unit_price, 0);

  const actions = (p) => {
    const open = p.status === "pending" || p.status === "ordered";
    return `<span class="row" style="gap:5px;justify-content:flex-end">
      ${p.status === "pending" ? `<button class="btn sec sm" data-act="po-status" data-id="${p.id}" data-to="ordered">${icon("send", 14)} สั่งซื้อแล้ว</button>` : ""}
      ${open ? `<button class="btn sm" data-act="po-status" data-id="${p.id}" data-to="received">${icon("package", 14)} รับของ</button>` : ""}
      ${open ? `<button class="icon-btn" data-act="po-status" data-id="${p.id}" data-to="cancelled" title="ยกเลิก" aria-label="ยกเลิกใบสั่งซื้อ ${attr(p.po_number)}">${icon("xCircle", 17)}</button>` : ""}
      ${p.status !== "received" ? `<button class="icon-btn danger" data-act="po-delete" data-id="${p.id}" title="ลบ" aria-label="ลบใบสั่งซื้อ ${attr(p.po_number)}">${icon("trash", 17)}</button>` : ""}
    </span>`;
  };

  return `
  <section class="card">
    <div class="toolbar">
      <span class="search">${icon("search", 16)}
        <input class="input" id="poSearch" value="${attr(ui.poSearch)}" placeholder="ค้นหาเลขที่ใบสั่งซื้อ หรือชื่อวัสดุ" aria-label="ค้นหาใบสั่งซื้อ">
      </span>
      <select class="select" data-filter="poStatus" style="width:auto" aria-label="กรองตามสถานะ">
        <option value="all">ทุกสถานะ</option>
        ${Object.keys(PO_LABEL).map((v) => opt(v, PO_LABEL[v], ui.poStatus)).join("")}
      </select>
      <span class="spacer"></span>
      <button class="btn sec sm" data-act="export" data-what="po">${icon("download", 15)} Excel</button>
      <button class="btn sec sm" data-act="print" data-what="po">${icon("printer", 15)} PDF</button>
    </div>
    <div class="meta">
      <span>แสดง <b class="num">${fmtInt(rows.length)}</b> จาก ${fmtInt(all.length)} ใบ</span>
      <span>มูลค่ารวม <b class="num">${fmtBaht(total)}</b></span>
    </div>
  </section>

  ${!rows.length ? `<div class="card" style="margin-top:16px">${emptyState("clipboard",
      all.length ? "ไม่พบใบสั่งซื้อที่ตรงกับตัวกรอง" : "ยังไม่มีใบสั่งซื้อ",
      all.length ? "ลองเปลี่ยนคำค้นหาหรือสถานะที่กรอง" : "เลือกวัสดุจากรายการที่ต้องสั่งซื้อด้านบน แล้วกดออกใบขอซื้อ")}</div>`
  : `
  <section class="card dtable" style="margin-top:16px;overflow:hidden">
    <div class="scroll">
      <table style="min-width:1080px">
        <thead><tr>
          <th>เลขที่</th><th>วัสดุ</th><th class="end">จำนวน</th><th class="end">ราคา/หน่วย</th>
          <th class="end">รวม</th><th>ซัพพลายเออร์</th><th>กำหนดรับ</th><th>สถานะ</th>
          <th class="pin end" style="width:225px">จัดการ</th>
        </tr></thead>
        <tbody>${rows.map((p) => `<tr>
          <td style="white-space:nowrap">
            <span class="num" style="font-weight:500">${esc(p.po_number)}</span>
            <span class="msub" style="display:block">${fmtDate(p.created_at)}</span>
          </td>
          <td><span class="trunc" style="max-width:210px">${esc(p.material?.name || "(วัสดุถูกลบแล้ว)")}</span></td>
          <td class="end num">${fmtNum(p.qty_ordered)} ${esc(p.material?.unit || "")}</td>
          <td class="end num" style="color:var(--muted)">${fmtNum(p.unit_price)}</td>
          <td class="end num">${fmtBaht(p.qty_ordered * p.unit_price)}</td>
          <td><span class="trunc" style="max-width:150px;color:var(--muted)">${esc(p.supplier?.name || "-")}</span></td>
          <td class="num" style="color:var(--muted)">${p.expected_date ? fmtDate(p.expected_date) : "-"}</td>
          <td style="white-space:nowrap">${poBadge(p.status)}
            ${p.received_at ? `<span class="msub" style="display:block">รับ ${fmtDate(p.received_at)}</span>` : ""}</td>
          <td class="pin">${actions(p)}</td>
        </tr>`).join("")}</tbody>
      </table>
    </div>
  </section>

  <div class="mcard" style="margin-top:16px">${rows.map((p) => `
    <article class="card" style="padding:14px">
      <div style="display:flex;gap:10px;align-items:flex-start">
        <div style="min-width:0;flex:1">
          <div class="num" style="font-weight:500">${esc(p.po_number)}</div>
          <div class="trunc" style="max-width:100%">${esc(p.material?.name || "(วัสดุถูกลบแล้ว)")}</div>
          <div style="font-size:12px;color:var(--muted)" class="num">
            ${fmtNum(p.qty_ordered)} ${esc(p.material?.unit || "")} · ${fmtBaht(p.qty_ordered * p.unit_price)}
          </div>
          <div style="font-size:12px;color:var(--muted)">
            ${esc(p.supplier?.name || "ไม่ระบุซัพพลายเออร์")}${p.expected_date ? ` · กำหนดรับ ${fmtDate(p.expected_date)}` : ""}
          </div>
        </div>${poBadge(p.status)}
      </div>
      <div style="margin-top:12px">${actions(p)}</div>
    </article>`).join("")}</div>`}`;
}

/* ---------- ตั้งค่า ---------- */
function pageSettings() {
  const s = site();
  const a = DB.alert_settings[siteId];
  const sups = suppliersOf();

  return head("ตั้งค่า", `การแจ้งเตือน ซัพพลายเออร์ และข้อมูลไซต์งาน · ${esc(s.name)}`) + `
  <section class="card">
    ${cardHead("แจ้งเตือนสั่งซื้อทางอีเมล", "ระบบตรวจสอบวันละครั้งและส่งสรุปวัสดุที่ถึงจุดสั่งซื้อให้ผู้รับที่กำหนด",
      `<button class="btn sec sm" data-act="alert-test" ${a.enabled ? "" : "disabled"}>${icon("send", 15)} ส่งทดสอบ</button>`)}
    <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
      <label class="radio-card" data-on="${a.enabled ? 1 : 0}" style="cursor:pointer">
        <input type="checkbox" data-alert="enabled" ${a.enabled ? "checked" : ""} style="margin-top:5px">
        <span>
          <span class="row" style="gap:7px;font-weight:500">${icon("bell", 16)} เปิดใช้งานการแจ้งเตือน</span>
          <span style="display:block;font-size:13px;color:var(--muted)">
            ในระบบจริงทำงานผ่าน Supabase Edge Function ที่ตั้งเวลาด้วย pg_cron และส่งอีเมลผ่าน Resend
          </span>
        </span>
      </label>

      <div class="field">
        <label class="label" for="recips">อีเมลผู้รับ</label>
        <textarea class="textarea" id="recips" dir="ltr" data-alert="recipient_emails"
          placeholder="purchasing@example.com">${esc(a.recipient_emails.join("\n"))}</textarea>
        <span class="hint">ใส่ได้หลายอีเมล คั่นด้วยจุลภาค เว้นบรรทัด หรืออัฒภาค</span>
      </div>

      <div class="grid-3">
        <div class="field"><label class="label" for="tmode">เงื่อนไขการแจ้ง</label>
          <select class="select" id="tmode" data-alert="trigger_mode">
            ${opt("reorder_point", "เมื่อถึงจุดสั่งซื้อ", a.trigger_mode)}
            ${opt("days", "เมื่อของจะหมดภายใน N วัน", a.trigger_mode)}
            ${opt("both", "อย่างใดอย่างหนึ่ง", a.trigger_mode)}
          </select></div>
        <div class="field"><label class="label" for="dthr">จำนวนวัน (N)</label>
          <input class="input num" type="number" min="0" step="1" id="dthr" data-alert="days_threshold"
            value="${a.days_threshold}" ${a.trigger_mode === "reorder_point" ? "disabled" : ""}></div>
        <div class="field"><label class="label" for="cdown">เว้นการแจ้งซ้ำ (ชม.)</label>
          <input class="input num" type="number" min="0" step="1" id="cdown" data-alert="cooldown_hours" value="${a.cooldown_hours}">
          <span class="hint">กันอีเมลซ้ำเรื่องเดิม</span></div>
      </div>

      <div class="row" style="justify-content:space-between">
        <span style="font-size:13px;color:var(--muted)">ส่งครั้งล่าสุด: ${a.last_sent_at ? fmtDate(a.last_sent_at) : "ยังไม่เคยส่ง"}</span>
        <button class="btn" data-act="alert-save">บันทึกการตั้งค่า</button>
      </div>
    </div>
  </section>

  <section class="card">
    ${cardHead("ซัพพลายเออร์", `${sups.length} ราย — ใช้จับคู่กับวัสดุและใบสั่งซื้อ`,
      `<button class="btn sm" data-act="supplier-new">${icon("plus", 15)} เพิ่ม</button>`)}
    ${sups.length ? `<ul class="list">${sups.map((sp) => `
      <li style="display:flex;gap:12px;align-items:flex-start">
        <span style="min-width:0;flex:1">
          <span class="trunc" style="max-width:100%;font-weight:500">${esc(sp.name)}</span>
          <span style="display:block;font-size:13px;color:var(--muted)" class="trunc">
            ${esc([sp.contact, sp.phone, sp.email].filter(Boolean).join(" · ") || "ยังไม่ได้ใส่ข้อมูลติดต่อ")}
          </span>
        </span>
        <span style="display:flex;gap:2px;flex:none">
          <button class="icon-btn" data-act="supplier-edit" data-id="${sp.id}" aria-label="แก้ไข ${attr(sp.name)}">${icon("pencil", 17)}</button>
          <button class="icon-btn danger" data-act="supplier-delete" data-id="${sp.id}" aria-label="ลบ ${attr(sp.name)}">${icon("trash", 17)}</button>
        </span>
      </li>`).join("")}</ul>`
      : emptyState("truck", "ยังไม่มีซัพพลายเออร์",
          "เพิ่มเองที่นี่ หรือระบบจะสร้างให้อัตโนมัติเมื่อนำเข้าไฟล์ที่มีคอลัมน์ซัพพลายเออร์")}
  </section>

  <section class="card">
    ${cardHead("ข้อมูลไซต์งาน", "ใช้แสดงในหัวรายงานและอีเมลแจ้งเตือน")}
    <div class="card-body">
      <div class="grid-3">
        <div class="field"><label class="label" for="sname">ชื่อไซต์งาน</label>
          <input class="input" id="sname" data-site-field="name" value="${attr(s.name)}"></div>
        <div class="field"><label class="label" for="sloc">สถานที่</label>
          <input class="input" id="sloc" data-site-field="location" value="${attr(s.location || "")}"></div>
        <div class="field"><label class="label" for="scode">รหัสโครงการ</label>
          <input class="input" id="scode" data-site-field="code" value="${attr(s.code || "")}"></div>
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:14px">
        <button class="btn" data-act="site-save">บันทึก</button>
      </div>
    </div>
  </section>`;
}
