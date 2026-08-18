# ui-preview — เครื่องมือสำหรับ dev เท่านั้น

ใช้เปิดดูทุกหน้าของแอปพร้อมข้อมูลจริง โดยไม่ต้องมีโปรเจกต์ Supabase
ไม่ได้เป็นส่วนหนึ่งของแอปที่ deploy ขึ้น production

- `stub-supabase.mjs` — จำลอง Supabase REST/Auth API เท่าที่แอปเรียกใช้ โดยคืนข้อมูลจาก `fixtures/`
- `fixtures/` — ผลลัพธ์ที่ dump มาจาก PostgreSQL จริงหลังรัน migration ทั้งหมด
  (จึงเป็นข้อมูลที่ผ่านสูตรใน view `material_status` มาแล้วจริง ๆ)
- `screenshot.mjs` — เปิดทุกหน้าด้วย Chromium ทั้งจอคอมและมือถือ โหมดสว่างและมืด
  จับภาพหน้าจอ และรายงาน error ในคอนโซลหรือ HTTP 5xx ที่พบ

## วิธีใช้

```bash
node scripts/ui-preview/stub-supabase.mjs &

cat > .env.local <<'ENV'
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54331
NEXT_PUBLIC_SUPABASE_ANON_KEY=stub-anon-key
ENV

npm run build && npx next start -p 3000 &
npm install -D playwright
node scripts/ui-preview/screenshot.mjs      # ภาพออกที่ /tmp/ui-preview
```

ใช้กับ production build (`next start`) ไม่ใช่ `next dev` — ในบางสภาพแวดล้อม
dev server จะเสิร์ฟ chunk ภายในไม่สำเร็จ ทำให้ hydration ล้มและกราฟไม่ถูกวาด
