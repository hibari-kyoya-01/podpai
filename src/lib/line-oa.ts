/**
 * LINE Official Account (LINE OA) helpers ฝั่ง client
 *
 * ใช้ NEXT_PUBLIC_LINE_BOT_ID (รูปแบบ @xxxxxxx) เป็นหลัก
 * และรองรับ NEXT_PUBLIC_LINE_OA_BASIC_ID (ชื่อเดิม) เพื่อความเข้ากันได้ย้อนหลัง
 *
 * ลิงก์เพิ่มเพื่อน https://line.me/R/ti/p/@xxxx เปิดแอป LINE บนมือถือได้ตรง
 * และบนคอมพิวเตอร์ให้สแกน QR Code ด้วยมือถือแทน (ไม่ต้องล็อกอิน LINE บนเว็บ)
 */

const PLACEHOLDER_IDS = new Set([
  '@your_line_oa_id',
  '@your_oa',
  '@xxxxxxx',
  '@xxxxxxxx',
]);

export function normalizeLineBotId(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const withAt = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
  // LINE Basic ID: @ ตามด้วย a-z 0-9 . _ - (ความยาวโดยทั่วไป 4-20 ตัวอักษร)
  if (!/^@[a-z0-9._-]{3,20}$/i.test(withAt)) return null;
  if (PLACEHOLDER_IDS.has(withAt.toLowerCase())) return null;
  return withAt;
}

export function getLineBotId(): string | null {
  return normalizeLineBotId(
    process.env.NEXT_PUBLIC_LINE_BOT_ID ||
      process.env.NEXT_PUBLIC_LINE_OA_BASIC_ID,
  );
}

/** ลิงก์เพิ่มเพื่อน LINE OA: https://line.me/R/ti/p/@xxxx */
export function buildLineAddFriendUrl(botId: string): string {
  return `https://line.me/R/ti/p/${botId}`;
}

/** ลิงก์เปิดแชทพร้อมพิมพ์ข้อความ LINK:XXXX ไว้ให้ (ใช้ได้ดีบนมือถือที่ติดตั้ง LINE) */
export function buildLineOaMessageUrl(botId: string, text: string): string {
  return `https://line.me/R/oaMessage/${encodeURIComponent(botId)}/?${encodeURIComponent(text)}`;
}

export function getLineAddFriendUrl(): string | null {
  const id = getLineBotId();
  return id ? buildLineAddFriendUrl(id) : null;
}
