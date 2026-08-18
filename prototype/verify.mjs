/* ---------------------------------------------------------------------------
   ตรวจว่า prototype ยังใช้งานได้จริง: เปิดด้วย Chromium แล้วไล่คลิกทุกฟีเจอร์
   (แก้ไขในตาราง, ตัวกรอง, เบิกใช้, ออกใบขอซื้อ, รับของ, นำเข้าไฟล์, สลับไซต์, โหมดมืด)

       node prototype/build.mjs
       npm install -D playwright && npx playwright install chromium
       node prototype/verify.mjs
   --------------------------------------------------------------------------- */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const FILE = "file://" + resolve(dirname(fileURLToPath(import.meta.url)), "standalone.html");
const OUT = process.env.OUT ?? "/tmp/proto-shots/flow"; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: "th-TH" });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/ERR_CONNECTION_RESET/.test(m.text())) errs.push("CONSOLE " + m.text()); });
await page.goto(FILE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(600);

const txt = async (sel) => (await page.locator(sel).first().textContent())?.replace(/\s+/g, " ").trim();
const ok = (label, cond, extra = "") => console.log(`${cond ? "✓" : "✗"} ${label}${extra ? " — " + extra : ""}`);

/* ---- 1. แก้ไขในตาราง: ลดจำนวนคงเหลือแล้วสถานะต้องเปลี่ยนเอง ---- */
await page.locator(`#nav [data-nav="materials"]`).click();
await page.waitForTimeout(300);
const row = page.locator('tr:has-text("เหล็กเส้นกลม RB9")');
const before = await row.locator("td").nth(7).textContent();
await row.locator('[data-edit="qty_on_hand"]').click();
await page.waitForTimeout(150);
await page.locator("[data-edit-input]").fill("100");
await page.keyboard.press("Enter");
await page.waitForTimeout(350);
const row2 = page.locator('tr:has-text("เหล็กเส้นกลม RB9")');
const after = await row2.locator("td").nth(7).textContent();
ok("แก้ไข inline แล้วสถานะคำนวณใหม่", before.includes("ปกติ") && after.includes("วิกฤต"), `${before.trim()} → ${after.trim()}`);
const days = await row2.locator("td").nth(6).textContent();
ok("จำนวนวันที่จะหมดคำนวณใหม่", days.includes("5 วัน"), days.trim());

/* ---- 2. ตัวกรอง + ค้นหา ---- */
await page.locator('[data-filter="matStatus"]').selectOption("critical");
await page.waitForTimeout(300);
const critCount = await page.locator("tbody tr").count();
ok("กรองเฉพาะวิกฤต", critCount === 5, critCount + " แถว");
await page.locator("#matSearch").fill("ปูน");
await page.waitForTimeout(350);
const searched = await page.locator("tbody tr").count();
ok("ค้นหาภาษาไทยร่วมกับตัวกรอง", searched === 2, searched + " แถว");
await page.locator('[data-act="clear-filters"]').click();
await page.waitForTimeout(300);

/* ---- 3. บันทึกการเบิกใช้ ---- */
await page.locator('tr:has-text("หินคลุก") [data-act="usage"]').click();
await page.waitForTimeout(250);
await page.locator("#uq").fill("12");
await page.locator('button[form="modalForm"]').click();
await page.waitForTimeout(350);
const rock = await txt('tr:has-text("หินคลุก")');
ok("บันทึกการเบิกแล้วตัดสต๊อก", rock.includes("30"), rock.slice(0, 60));

/* ---- 4. ออกใบขอซื้อ แล้วรับของ ---- */
await page.locator(`#nav [data-nav="orders"]`).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/orders.png`, fullPage: true });
const poBefore = await page.locator("tbody tr").count();
await page.locator('[data-act="reorder-all"]').click();
await page.waitForTimeout(300);
await page.locator('[data-act="po-create"]').click();
await page.waitForTimeout(400);
const poAfter = await page.locator("tbody tr").count();
ok("ออกใบขอซื้อหลายรายการพร้อมกัน", poAfter > poBefore, `${poBefore} → ${poAfter} ใบ`);

const firstPending = page.locator('tr:has(.badge:text-is("รออนุมัติ"))').first();
const poNo = (await firstPending.locator("td").first().textContent()).trim().split(/\s+/)[0];
const matName = (await firstPending.locator("td").nth(1).textContent()).trim();
await page.locator(`#nav [data-nav="materials"]`).click();
await page.waitForTimeout(300);
const qtyBefore = await txt(`tr:has-text("${matName}") td:nth-child(4)`);
await page.locator(`#nav [data-nav="orders"]`).click();
await page.waitForTimeout(300);
await page.locator(`tr:has-text("${poNo}") [data-to="received"]`).click();
await page.waitForTimeout(250);
await page.locator('button[form="modalForm"]').click();
await page.waitForTimeout(400);
const status = await txt(`tr:has-text("${poNo}") td:nth-child(8)`);
ok("รับของแล้วเปลี่ยนสถานะ", status.includes("รับของแล้ว"), status);
await page.locator(`#nav [data-nav="materials"]`).click();
await page.waitForTimeout(300);
const qtyAfter = await txt(`tr:has-text("${matName}") td:nth-child(4)`);
ok("รับของแล้วบวกยอดคงเหลือ", qtyBefore !== qtyAfter, `${qtyBefore} → ${qtyAfter}`);

/* ---- 5. นำเข้าไฟล์ตัวอย่างครบ 4 ขั้น ---- */
await page.locator(`#nav [data-nav="import"]`).click();
await page.waitForTimeout(300);
await page.locator('[data-act="sample-file"]').click();
await page.waitForTimeout(450);
const mapped = await txt("text=/อ่านได้ \\d+ รายการ/");
ok("จับคู่คอลัมน์อัตโนมัติ", mapped.includes("15"), mapped);
await page.screenshot({ path: `${OUT}/import-map.png`, fullPage: true });
const selects = await page.locator("[data-map]").evaluateAll((els) => els.filter((e) => e.value).length);
ok("เดาได้ครบทุกฟิลด์", selects === 11, selects + "/11");
await page.locator('[data-act="import-review"]').click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/import-review.png`, fullPage: true });
await page.locator('[data-act="import-commit"]').click();
await page.waitForTimeout(450);
const done = await txt(".card-body");
ok("นำเข้าเสร็จและสรุปผล", done.includes("นำเข้าข้อมูลเรียบร้อย"), done.slice(0, 70));

/* ---- 6. สลับไซต์งาน ---- */
await page.locator('[data-act="site-menu"]').click();
await page.waitForTimeout(200);
await page.locator('[data-site="site-2"]').click();
await page.waitForTimeout(450);
await page.locator(`#nav [data-nav="dashboard"]`).click();
await page.waitForTimeout(500);
const t2 = await txt(".page-sub");
ok("สลับไซต์งานแล้วข้อมูลเปลี่ยนตาม", t2.includes("คอนโดสุขุมวิท 71"), t2);
await page.screenshot({ path: `${OUT}/site2-dashboard.png`, fullPage: true });

/* ---- 7. โหมดมืด ---- */
await page.locator("#themeBtn").click();
await page.waitForTimeout(400);
const theme = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
ok("ปุ่มสลับโหมดมืดทำงาน", theme === "dark", String(theme));
await page.screenshot({ path: `${OUT}/dark.png`, fullPage: true });

console.log(errs.length ? "\nERRORS:\n" + [...new Set(errs)].join("\n") : "\n✓ ไม่พบ JS error ตลอดการทดสอบ");
await browser.close();
