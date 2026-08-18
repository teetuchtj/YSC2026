/* =============================================================================
   กราฟ — เขียน SVG เอง วัดความกว้างจริงของกล่องก่อนวาด ตัวอักษรจึงคมและ
   ขนาดคงที่ทุกหน้าจอ (ไม่ยืดตาม viewBox)
   ============================================================================= */
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();
const statusColor = (s) => css(s === "critical" ? "crit" : s === "low" ? "low" : "ok");

/** แท่งแนวนอน ปลายด้านค่ามน 4px ด้านฐานเหลี่ยม เพื่อยึดกับเส้นศูนย์ */
function barPath(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w, h / 2));
  if (w <= 0.5) return "";
  return `M${x},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h - rr} Q${x + w},${y + h} ${x + w - rr},${y + h} H${x} Z`;
}

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/* ---------- 1. ระดับสต๊อกเทียบจุดสั่งซื้อ ----------
   แกน X เป็น % ของจุดสั่งซื้อ ไม่ใช่จำนวนดิบ เพราะวัสดุแต่ละชนิดคนละหน่วยนับ
   (ถุง/เส้น/คิว/ก้อน) เอาจำนวนดิบมาวางแกนเดียวกันจะเทียบกันไม่ได้            */
function chartStockVsReorder(width, rows) {
  const data = rows
    .filter((m) => m.reorder_point > 0)
    .map((m) => ({ ...m, percent: Math.round((m.qty_on_hand / m.reorder_point) * 100) }))
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 12);

  if (!data.length) {
    return emptyChart("ยังไม่มีข้อมูลพอจะแสดงกราฟ", "กราฟนี้ต้องการวัสดุที่กำหนดจุดสั่งซื้อไว้มากกว่า 0");
  }

  const labelW = width < 520 ? 96 : 148;
  const padR = 52, padT = 26, padB = 30, rowH = 34;
  const h = padT + data.length * rowH + padB;
  const plotW = Math.max(width - labelW - padR, 60);
  const maxPct = Math.max(150, ...data.map((d) => d.percent));
  const x = (v) => labelW + (v / maxPct) * plotW;
  const ticks = [];
  for (let t = 0; t <= maxPct; t += 50) ticks.push(t);

  const grid = css("grid"), axis = css("axis"), muted = css("muted"), ink = css("ink");

  let s = `<svg width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" role="img" aria-label="ระดับสต๊อกเทียบจุดสั่งซื้อ">`;
  for (const t of ticks) {
    s += `<line x1="${x(t)}" y1="${padT - 6}" x2="${x(t)}" y2="${h - padB}" stroke="${grid}" stroke-width="1"/>`;
    s += `<text x="${x(t)}" y="${h - padB + 16}" fill="${muted}" font-size="11" text-anchor="middle">${t}%</text>`;
  }
  // เส้นอ้างอิงจุดสั่งซื้อ
  s += `<line x1="${x(100)}" y1="${padT - 12}" x2="${x(100)}" y2="${h - padB}" stroke="${axis}" stroke-width="1" stroke-dasharray="4 4"/>`;
  s += `<text x="${x(100)}" y="${padT - 16}" fill="${muted}" font-size="11" text-anchor="middle">จุดสั่งซื้อ</text>`;

  data.forEach((d, i) => {
    const y = padT + i * rowH + 6, bh = rowH - 14;
    const c = statusColor(d.status);
    const w = Math.max(x(d.percent) - labelW, 2);
    s += `<text x="${labelW - 10}" y="${y + bh / 2 + 4}" fill="${ink}" font-size="12" text-anchor="end">${esc(clip(d.name, width < 520 ? 13 : 20))}</text>`;
    s += `<path class="bar" d="${barPath(labelW, y, w, bh, 4)}" fill="${c}">`;
    s += `<title>${esc(d.name)}\nสถานะ: ${STATUS_LABEL[d.status]}\nคงเหลือ ${fmtNum(d.qty_on_hand)} ${esc(d.unit)} · จุดสั่งซื้อ ${fmtNum(d.reorder_point)}\nคิดเป็น ${d.percent}% · จะหมดใน ${fmtDays(d.days_to_stockout)}</title></path>`;
    s += `<text x="${labelW + w + 7}" y="${y + bh / 2 + 4}" fill="${muted}" font-size="11">${d.percent}%</text>`;
  });
  return s + "</svg>";
}

/* ---------- 2. แนวโน้มการใช้วัสดุย้อนหลัง ----------
   วัดเป็นมูลค่าที่เบิกใช้ (บาท) ต่อวัน เพราะจำนวนชิ้นข้ามหน่วยนับบวกกันไม่ได้ */
function chartUsageTrend(width, points) {
  if (!points.some((p) => p.entries > 0)) {
    return emptyChart("ยังไม่มีประวัติการเบิกใช้", "บันทึกการเบิกวัสดุจากหน้ารายการวัสดุ แล้วกราฟจะเริ่มแสดงผลที่นี่");
  }
  const padL = 66, padR = 12, padT = 14, padB = 28, h = 260;
  const plotW = Math.max(width - padL - padR, 60);
  const plotH = h - padT - padB;
  const max = Math.max(...points.map((p) => p.usage_value), 1);
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const x = (i) => padL + (i / Math.max(points.length - 1, 1)) * plotW;
  const y = (v) => padT + plotH - (v / top) * plotH;

  const grid = css("grid"), muted = css("muted"), series = css("series"), surface = css("surface");

  let s = `<svg width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" role="img" aria-label="แนวโน้มมูลค่าการใช้วัสดุรายวัน">`;
  s += `<defs><linearGradient id="gTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${series}" stop-opacity=".28"/><stop offset="100%" stop-color="${series}" stop-opacity=".02"/></linearGradient></defs>`;
  for (let v = 0; v <= top + 1e-6; v += step) {
    s += `<line x1="${padL}" y1="${y(v)}" x2="${padL + plotW}" y2="${y(v)}" stroke="${grid}" stroke-width="1"/>`;
    s += `<text x="${padL - 8}" y="${y(v) + 4}" fill="${muted}" font-size="11" text-anchor="end">${fmtCompact(v)}</text>`;
  }
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.usage_value).toFixed(1)}`).join("");
  s += `<path d="${line}L${x(points.length - 1)},${y(0)}L${padL},${y(0)}Z" fill="url(#gTrend)"/>`;
  s += `<path d="${line}" fill="none" stroke="${series}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;

  const every = Math.max(1, Math.ceil(points.length / (width < 520 ? 4 : 8)));
  const lastIdx = points.length - 1;
  // เว้นขีดที่อยู่ใกล้ขีดสุดท้ายเกินไป ป้ายวันที่จะได้ไม่ทับกัน
  const tickIdx = [];
  for (let k = 0; k <= lastIdx; k += every) if (lastIdx - k >= every * 0.7) tickIdx.push(k);
  tickIdx.push(lastIdx);
  for (const k of tickIdx) {
    const label = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short" }).format(new Date(points[k].date));
    s += `<text x="${x(k)}" y="${h - 8}" fill="${muted}" font-size="11" text-anchor="middle">${label}</text>`;
  }
  // จุดล่าสุดเน้นไว้ให้เห็นปลายเส้น
  s += `<circle cx="${x(lastIdx)}" cy="${y(points[lastIdx].usage_value)}" r="4.5" fill="${series}" stroke="${surface}" stroke-width="2"/>`;
  // แถบรับเมาส์รายวัน สำหรับ crosshair + tooltip
  points.forEach((p, i) => {
    const bw = plotW / Math.max(points.length - 1, 1);
    s += `<rect class="hit" x="${x(i) - bw / 2}" y="${padT}" width="${bw}" height="${plotH}" fill="transparent"
      data-tip="${attr(fmtDate(p.date) + " · มูลค่าที่เบิกใช้ " + fmtBaht(p.usage_value) + " · " + p.entries + " รายการ")}"
      data-cx="${x(i)}" data-cy="${y(p.usage_value)}"></rect>`;
  });
  s += `<line id="crosshair" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="${css("axis")}" stroke-width="1" stroke-dasharray="4 4" opacity="0"/>`;
  return s + "</svg>";
}

/* ---------- 3. มูลค่าสต๊อกตามหมวดหมู่ — ขนาดเดียว (บาท) เทียบกันตรง ๆ ได้ ---------- */
function chartValueByCategory(width, cats) {
  const data = cats.slice(0, 8);
  if (!data.length) return emptyChart("ยังไม่มีมูลค่าสต๊อก", "เพิ่มราคาต่อหน่วยให้วัสดุ เพื่อให้ระบบคำนวณมูลค่าได้");

  const labelW = width < 520 ? 92 : 118, padR = 68, padT = 10, padB = 28, rowH = 36;
  const h = padT + data.length * rowH + padB;
  const plotW = Math.max(width - labelW - padR, 60);
  const max = Math.max(...data.map((d) => d.stock_value), 1);
  const step = niceStep(max / 3);
  const top = Math.ceil(max / step) * step;
  const x = (v) => labelW + (v / top) * plotW;
  const grid = css("grid"), muted = css("muted"), ink = css("ink"), series = css("series");

  let s = `<svg width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" role="img" aria-label="มูลค่าสต๊อกตามหมวดหมู่">`;
  for (let v = 0; v <= top + 1e-6; v += step) {
    s += `<line x1="${x(v)}" y1="${padT}" x2="${x(v)}" y2="${h - padB}" stroke="${grid}" stroke-width="1"/>`;
    s += `<text x="${x(v)}" y="${h - padB + 16}" fill="${muted}" font-size="11" text-anchor="middle">${fmtCompact(v)}</text>`;
  }
  data.forEach((d, i) => {
    const y = padT + i * rowH + 7, bh = rowH - 16;
    const w = Math.max(x(d.stock_value) - labelW, 2);
    s += `<text x="${labelW - 10}" y="${y + bh / 2 + 4}" fill="${ink}" font-size="12" text-anchor="end">${esc(clip(d.category, width < 520 ? 11 : 15))}</text>`;
    s += `<path class="bar" d="${barPath(labelW, y, w, bh, 4)}" fill="${series}">`;
    s += `<title>${esc(d.category)}\nมูลค่าสต๊อก ${fmtBaht(d.stock_value)}\nวัสดุ ${fmtInt(d.material_count)} รายการ</title></path>`;
    s += `<text x="${labelW + w + 7}" y="${y + bh / 2 + 4}" fill="${muted}" font-size="11">${fmtCompact(d.stock_value)}</text>`;
  });
  return s + "</svg>";
}

function niceStep(raw) {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

const emptyChart = (title, desc) =>
  `<div class="empty"><span class="empty-title">${esc(title)}</span><span class="empty-desc">${esc(desc)}</span></div>`;

/** วาดกราฟทั้งหมดใหม่ตามความกว้างจริงของกล่อง */
function renderCharts() {
  for (const box of document.querySelectorAll("[data-chart]")) {
    const w = Math.max(Math.floor(box.clientWidth), 240);
    const rows = materialRows();
    let html = "";
    if (box.dataset.chart === "stock") html = chartStockVsReorder(w, rows);
    else if (box.dataset.chart === "trend") html = chartUsageTrend(w, usageTrend(30));
    else if (box.dataset.chart === "value") html = chartValueByCategory(w, valueByCategory(rows));
    box.innerHTML = html;
  }
}
