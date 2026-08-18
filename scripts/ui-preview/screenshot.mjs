/**
 * เปิดทุกหน้าของแอปด้วยเบราว์เซอร์จริง จับภาพหน้าจอ และรายงาน error ที่เกิดขึ้น
 * ใช้คู่กับ stub-supabase.mjs (dev เท่านั้น)
 *
 *   node scripts/ui-preview/stub-supabase.mjs &
 *   npm run dev &
 *   node scripts/ui-preview/screenshot.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { demoSession } from "./stub-supabase.mjs";

const BASE = process.env.PREVIEW_BASE ?? "http://127.0.0.1:3000";
const OUT = process.env.PREVIEW_OUT ?? "/tmp/ui-preview";
const EXECUTABLE = process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";

const PAGES = [
  { path: "/", name: "dashboard" },
  { path: "/materials", name: "materials" },
  { path: "/purchase-orders", name: "purchase-orders" },
  { path: "/import", name: "import" },
  { path: "/settings", name: "settings" },
  { path: "/print/materials?site=aaaaaaaa-0000-4000-8000-000000000001", name: "print-materials" },
];

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
];

/** คุกกี้เซสชันในรูปแบบที่ @supabase/ssr อ่านได้ (base64url ของ JSON) */
function sessionCookie() {
  const json = JSON.stringify(demoSession());
  const b64 = Buffer.from(json, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return {
    name: "sb-127-auth-token",
    value: `base64-${b64}`,
    domain: "127.0.0.1",
    path: "/",
    httpOnly: false,
    secure: false,
    sameSite: "Lax",
  };
}

const problems = [];

const browser = await chromium.launch({ executablePath: EXECUTABLE });

for (const viewport of VIEWPORTS) {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      locale: "th-TH",
      timezoneId: "Asia/Bangkok",
      colorScheme: theme,
    });
    await context.addCookies([sessionCookie()]);

    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") problems.push(`[console] ${page.url()} :: ${msg.text()}`);
    });
    page.on("pageerror", (err) => problems.push(`[pageerror] ${page.url()} :: ${err.message}`));
    page.on("response", (res) => {
      if (res.status() >= 500) problems.push(`[http ${res.status()}] ${res.url()}`);
    });

    for (const target of PAGES) {
      // หน้าพิมพ์เปิดหน้าต่าง print เอง — ปิดไว้ระหว่างจับภาพ
      await page.addInitScript(() => {
        window.print = () => {};
      });

      const dir = `${OUT}/${viewport.name}-${theme}`;
      mkdirSync(dir, { recursive: true });

      const response = await page.goto(`${BASE}${target.path}`, {
        waitUntil: "networkidle",
        timeout: 45000,
      });
      if (!response || response.status() >= 400) {
        problems.push(`[nav ${response?.status()}] ${target.path}`);
      }
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${dir}/${target.name}.png`, fullPage: true });
      console.log(`✓ ${viewport.name}/${theme}/${target.name} — ${page.url()}`);
    }

    await context.close();
  }
}

await browser.close();

if (problems.length > 0) {
  console.log(`\n⚠ พบปัญหา ${problems.length} รายการ:`);
  for (const p of [...new Set(problems)]) console.log("  " + p);
  process.exitCode = 1;
} else {
  console.log("\n✓ ไม่พบ error ในคอนโซลหรือ HTTP 5xx");
}
