/**
 * Cryptographic helpers สำหรับ LINE Messaging API & PDPA
 * - ตรวจ X-Line-Signature ด้วย HMAC-SHA256 แบบ constant-time
 * - เข้ารหัส line_user_id ด้วย AES-GCM และแฮชด้วย SHA-256 เพื่อไม่เก็บ plain text ใน DB
 */

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyLineSignature(
  rawBody: string,
  signatureHeader: string | null,
  channelSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !channelSecret) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(channelSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const sigBuffer = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(rawBody),
  );
  const expectedBase64 = btoa(
    String.fromCharCode(...new Uint8Array(sigBuffer)),
  );

  return timingSafeEqual(signatureHeader.trim(), expectedBase64);
}

export async function hashLineUserId(
  lineUserId: string,
  salt: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(`${salt}:${lineUserId}`),
  );
  return toHex(new Uint8Array(digest));
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(secret),
  );
  return crypto.subtle.importKey(
    'raw',
    keyHash,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptLineUserId(
  lineUserId: string,
  secret: string,
): Promise<string> {
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(lineUserId);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded,
  );
  const cipherBytes = new Uint8Array(cipherBuffer);
  const combined = new Uint8Array(iv.length + cipherBytes.length);
  combined.set(iv, 0);
  combined.set(cipherBytes, iv.length);
  // คืนค่าเป็น PostgreSQL bytea hex string (\x...)
  return `\\x${toHex(combined)}`;
}

export async function decryptLineUserId(
  byteaHex: string,
  secret: string,
): Promise<string> {
  const cleanHex = byteaHex.startsWith('\\x')
    ? byteaHex.slice(2)
    : byteaHex;
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16);
  }
  const iv = bytes.slice(0, 12);
  const cipherBytes = bytes.slice(12);
  const key = await deriveAesKey(secret);
  const plainBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    cipherBytes,
  );
  return new TextDecoder().decode(plainBuffer);
}
