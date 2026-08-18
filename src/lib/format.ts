const numberFmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });
const currencyFmt = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  maximumFractionDigits: 0,
});
const currencyFmt2 = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function fmtNumber(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  return new Intl.NumberFormat("th-TH", { maximumFractionDigits: digits }).format(v);
}

export function fmtInt(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  return intFmt.format(v);
}

export function fmtCurrency(v: number | null | undefined, decimals = false): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  return (decimals ? currencyFmt2 : currencyFmt).format(v);
}

/** ย่อจำนวนเงินสำหรับการ์ดสรุป/แกนกราฟ: 1.2 ล้าน, 45.0 พัน */
export function fmtCompactCurrency(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `฿${numberFmt.format(v / 1_000_000)} ล้าน`;
  if (abs >= 10_000) return `฿${numberFmt.format(v / 1_000)} พัน`;
  return currencyFmt.format(v);
}

export function fmtDate(v: string | Date | null | undefined): string {
  if (!v) return "-";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function fmtDateTime(v: string | Date | null | undefined): string {
  if (!v) return "-";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** "3.5 วัน" / "หมดแล้ว" / "ไม่มีการใช้งาน" */
export function fmtDays(days: number | null | undefined): string {
  if (days === null || days === undefined) return "ไม่มีการใช้งาน";
  if (days <= 0) return "หมดแล้ว";
  return `${fmtNumber(days, 1)} วัน`;
}

/** yyyy-mm-dd สำหรับ <input type="date"> */
export function toDateInput(v: string | Date | null | undefined): string {
  if (!v) return "";
  const d = typeof v === "string" ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
