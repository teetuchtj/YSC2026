"use client";

import * as React from "react";
import { Printer } from "lucide-react";

/**
 * แถบเครื่องมือของหน้าพิมพ์ (ซ่อนตอนพิมพ์จริงด้วยคลาส no-print)
 *
 * การส่งออก PDF ใช้หน้าต่างพิมพ์ของเบราว์เซอร์ → "บันทึกเป็น PDF"
 * วิธีนี้แสดงผลภาษาไทยได้ถูกต้องครบทุกสระและวรรณยุกต์ เพราะใช้ตัวจัดวาง
 * ตัวอักษรของระบบ ไม่ต้องฝังฟอนต์ไทยลงในไฟล์ PDF เอง
 */
export function PrintTrigger() {
  React.useEffect(() => {
    // เปิดหน้าต่างพิมพ์ให้อัตโนมัติ หลังจากฟอนต์และตารางเรนเดอร์เสร็จ
    const timer = window.setTimeout(() => window.print(), 600);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
      <p className="text-[13px] text-muted-foreground">
        เลือกปลายทางเป็น <strong className="text-foreground">บันทึกเป็น PDF</strong>{" "}
        ในหน้าต่างพิมพ์ เพื่อบันทึกรายงานเป็นไฟล์ PDF
      </p>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
      >
        <Printer className="h-4 w-4" />
        พิมพ์ / บันทึก PDF
      </button>
    </div>
  );
}
