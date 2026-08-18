const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * แปลงข้อความรายชื่ออีเมล (คั่นด้วย , ; หรือขึ้นบรรทัดใหม่) เป็นอาเรย์
 * ตัดค่าซ้ำออก และโยน error พร้อมบอกว่าอีเมลไหนผิดรูปแบบ
 */
export function parseRecipients(raw: string): string[] {
  const emails = raw
    .split(/[,\n;]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const invalid = emails.filter((e) => !EMAIL_RE.test(e));
  if (invalid.length > 0) {
    throw new Error(`อีเมลไม่ถูกต้อง: ${invalid.join(", ")}`);
  }
  return [...new Set(emails)];
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}
