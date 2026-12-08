import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  decryptLineUserId,
  encryptLineUserId,
  hashLineUserId,
  verifyLineSignature,
} from '../../supabase/functions/_shared/line-crypto.ts';
import {
  buildDailyPm25FlexMessage,
  buildStaticQaReply,
  detectQaIntent,
  getPm25TierForLine,
} from '../../supabase/functions/_shared/line-messages.ts';

describe('LINE Flex Message & Hybrid Q&A Flow', () => {
  it('maps PM2.5 values to the 4-tier color system from color-risk-levels.md', () => {
    assert.equal(getPm25TierForLine(12).primary, '#10B981');
    assert.equal(getPm25TierForLine(30).primary, '#F59E0B');
    assert.equal(getPm25TierForLine(55).primary, '#F97316');
    assert.equal(getPm25TierForLine(90).primary, '#EF4444');
  });

  it('builds Daily Flex Message with 3-day forecast and medical disclaimer', () => {
    const flex = buildDailyPm25FlexMessage({
      areaName: 'เขตประเวศ, กรุงเทพฯ',
      todayPm25: 42.5,
      forecast: {
        days: [
          { date: '2026-12-08', pm25_avg: 42.5, pm25_max: 50 },
          { date: '2026-12-09', pm25_avg: 48.0, pm25_max: 55 },
          { date: '2026-12-10', pm25_avg: 52.0, pm25_max: 60 },
        ],
        peak_pm25_avg: 52.0,
        peak_pm25_max: 60,
        peak_date: '2026-12-10',
        trend: 'rising',
        advance_alert_recommended: true,
        alert_threshold_ugm3: 37.5,
        cache_hit: false,
      },
    });

    assert.equal(flex.type, 'flex');
    assert.ok(flex.altText?.includes('เขตประเวศ'));
    const serialized = JSON.stringify(flex.contents);
    assert.match(serialized, /ไม่ใช่วินิจฉัย|ไม่ใช่การวินิจฉัยทางการแพทย์/);
    assert.match(serialized, /2026-12-10/);
    assert.ok((flex.quickReply?.items.length ?? 0) >= 3);
  });

  it('detects red-flag emergency symptoms and responds with 1669 warning', () => {
    const intent = detectQaIntent('ตอนนี้แน่นหน้าอก หายใจไม่ออกเลย');
    assert.equal(intent, 'red_flag_emergency');

    const reply = buildStaticQaReply(intent);
    assert.equal(reply.type, 'text');
    assert.match(reply.text ?? '', /1669/);
    assert.doesNotMatch(reply.text ?? '', /แม่นยำ 100%/);
    assert.ok((reply.quickReply?.items.length ?? 0) >= 3);
  });

  it('routes check_pm25, protection_tips, and unlink intents accurately', () => {
    assert.equal(detectQaIntent('เช็คค่าฝุ่นวันนี้'), 'check_pm25');
    assert.equal(detectQaIntent('วิธีป้องกันฝุ่น PM2.5'), 'protection_tips');
    assert.equal(detectQaIntent('ยกเลิกการแจ้งเตือน'), 'unlink');
  });
});

describe('LINE Crypto (Signature Verification & PDPA Encryption)', () => {
  it('verifies HMAC-SHA256 X-Line-Signature correctly', async () => {
    const secret = 'test-channel-secret';
    const rawBody = JSON.stringify({ events: [] });

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sig = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(rawBody),
    );
    const sigBase64 = btoa(String.fromCharCode(...new Uint8Array(sig)));

    assert.equal(await verifyLineSignature(rawBody, sigBase64, secret), true);
    assert.equal(
      await verifyLineSignature(rawBody, 'invalid-sig', secret),
      false,
    );
  });

  it('encrypts, decrypts, and hashes line_user_id without storing plain text', async () => {
    const lineUserId = 'U1234567890abcdef';
    const key = 'super-secret-aes-key';
    const encrypted = await encryptLineUserId(lineUserId, key);
    assert.ok(encrypted.startsWith('\\x'));
    assert.equal(encrypted.includes(lineUserId), false);

    const decrypted = await decryptLineUserId(encrypted, key);
    assert.equal(decrypted, lineUserId);

    const hash1 = await hashLineUserId(lineUserId, 'salt-1');
    const hash2 = await hashLineUserId(lineUserId, 'salt-1');
    assert.equal(hash1, hash2);
    assert.notEqual(hash1, lineUserId);
  });
});
