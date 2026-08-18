/**
 * Stub ของ Supabase API สำหรับตรวจหน้าตา UI ในเครื่อง (dev เท่านั้น)
 *
 * ไม่ใช่ส่วนหนึ่งของแอป — ใช้ตอบ endpoint เท่าที่แอปเรียกจริง โดยคืนข้อมูล
 * ที่ dump มาจาก PostgreSQL จริง (โฟลเดอร์ fixtures) เพื่อให้เปิดดูทุกหน้าได้
 * โดยไม่ต้องมีโปรเจกต์ Supabase
 *
 *   node scripts/ui-preview/stub-supabase.mjs [port]
 */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const PORT = Number(process.argv[2] ?? 54331);
const SITE_ID = "aaaaaaaa-0000-4000-8000-000000000001";

export const DEMO_USER = {
  id: "99999999-9999-9999-9999-999999999999",
  aud: "authenticated",
  role: "authenticated",
  email: "demo@example.com",
  email_confirmed_at: "2026-01-01T00:00:00Z",
  phone: "",
  confirmed_at: "2026-01-01T00:00:00Z",
  last_sign_in_at: "2026-01-01T00:00:00Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  identities: [],
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  is_anonymous: false,
};

export function demoSession() {
  return {
    access_token: "stub-access-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "stub-refresh-token",
    user: DEMO_USER,
  };
}

const cache = new Map();
function fixture(name) {
  if (cache.has(name)) return cache.get(name);
  const path = join(DIR, `${name}.json`);
  const data = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
  cache.set(name, data);
  return data;
}

/** ตัวกรองแบบ PostgREST เท่าที่แอปใช้: eq / in / order / limit */
function applyQuery(rows, params) {
  let out = [...rows];

  for (const [key, raw] of params) {
    if (["select", "order", "limit", "offset", "apikey"].includes(key)) continue;
    const [op, ...rest] = raw.split(".");
    const value = rest.join(".");
    if (op === "eq") out = out.filter((r) => String(r[key]) === value);
    else if (op === "in") {
      const set = new Set(value.replace(/^\(|\)$/g, "").split(","));
      out = out.filter((r) => set.has(String(r[key])));
    }
  }

  const order = params.get("order");
  if (order) {
    const [column, direction = "asc"] = order.split(".");
    out.sort((a, b) => {
      const av = a[column];
      const bv = b[column];
      if (av === bv) return 0;
      const cmp = typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av ?? "").localeCompare(String(bv ?? ""), "th");
      return direction.startsWith("desc") ? -cmp : cmp;
    });
  }

  const limit = params.get("limit");
  if (limit) out = out.slice(0, Number(limit));

  return out;
}

function send(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Expose-Headers": "content-range",
    ...extraHeaders,
  });
  res.end(payload);
}

const RPC = {
  usage_trend: () => fixture("usage_trend"),
  stock_value_by_category: () => fixture("stock_value_by_category"),
  reorder_candidates: () =>
    fixture("material_status")
      .filter((m) => m.status !== "ok")
      .map((m) => ({
        material_id: m.id,
        name: m.name,
        unit: m.unit,
        qty_on_hand: m.qty_on_hand,
        reorder_point: m.reorder_point,
        days_to_stockout: m.days_to_stockout,
        suggested_order_qty: m.suggested_order_qty,
        status: m.status,
        supplier_name: m.supplier_name,
        supplier_email: m.supplier_email,
      })),
  recalc_usage_rates: () => 0,
  import_materials: () => ({ inserted: 0, updated: 0, skipped: 0, suppliers_created: 0 }),
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") return send(res, 204, {});

  // ---- Auth ----
  if (path === "/auth/v1/user") return send(res, 200, DEMO_USER);
  if (path.startsWith("/auth/v1/token")) return send(res, 200, demoSession());
  if (path === "/auth/v1/logout") return send(res, 204, {});

  // ---- RPC ----
  if (path.startsWith("/rest/v1/rpc/")) {
    const name = path.replace("/rest/v1/rpc/", "");
    const handler = RPC[name];
    if (!handler) return send(res, 404, { message: `stub: ไม่รู้จัก rpc ${name}` });
    return send(res, 200, handler());
  }

  // ---- REST ----
  if (path.startsWith("/rest/v1/")) {
    const table = path.replace("/rest/v1/", "");
    const rows = applyQuery(fixture(table), url.searchParams);

    // .single() / .maybeSingle() ขอเป็น object เดี่ยว
    const accept = req.headers.accept ?? "";
    if (accept.includes("pgrst.object")) {
      if (rows.length === 0) {
        return send(res, 406, {
          code: "PGRST116",
          message: "JSON object requested, multiple (or no) rows returned",
        });
      }
      return send(res, 200, rows[0]);
    }
    return send(res, 200, rows, { "Content-Range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
  }

  // ---- Edge functions ----
  if (path.startsWith("/functions/v1/")) {
    return send(res, 200, { ok: true, processed: 1, results: [{ site_id: SITE_ID, sent: 7 }] });
  }

  send(res, 404, { message: `stub: ไม่รองรับเส้นทาง ${path}` });
});

// เริ่มฟังพอร์ตเฉพาะเมื่อรันไฟล์นี้โดยตรง — สคริปต์อื่น import มาใช้ DEMO_USER ได้
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`stub Supabase พร้อมใช้งานที่ http://127.0.0.1:${PORT}`);
  });
}
