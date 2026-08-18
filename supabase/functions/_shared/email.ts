// ส่งอีเมลผ่าน Resend (https://resend.com) — ตั้งค่า RESEND_API_KEY ใน Edge Function secrets
export type SendEmailArgs = {
  to: string[];
  subject: string;
  html: string;
  from?: string;
};

export async function sendEmail({ to, subject, html, from }: SendEmailArgs): Promise<void> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    throw new Error("ยังไม่ได้ตั้งค่า RESEND_API_KEY สำหรับ Edge Function");
  }
  const sender = from ?? Deno.env.get("ALERT_FROM_EMAIL") ?? "Stock Alert <onboarding@resend.dev>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: sender, to, subject, html }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Resend ตอบกลับ ${res.status}: ${detail}`);
  }
}
