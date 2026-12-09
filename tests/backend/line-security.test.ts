import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  timingSafeEqual,
  verifyLineSignature,
} from '../../supabase/functions/_shared/line-crypto.ts';
import {
  ALERT_THRESHOLD_BY_RISK_LEVEL,
  resolveDefaultAlertThreshold,
} from '../../src/config/alert-thresholds.config.ts';

const ROOT = process.cwd();
const readText = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const SECRET = 'test-channel-secret';
const BODY = JSON.stringify({ events: [{ type: 'message', message: { type: 'text', text: 'LINK:ABCD2345' } }] });
const validSignature = createHmac('sha256', SECRET).update(BODY).digest('base64');

describe('LINE Webhook signature (X-Line-Signature, HMAC-SHA256)', () => {
  it('accepts a correct signature', async () => {
    assert.equal(await verifyLineSignature(BODY, validSignature, SECRET), true);
  });

  it('rejects missing signature header', async () => {
    assert.equal(await verifyLineSignature(BODY, null, SECRET), false);
    assert.equal(await verifyLineSignature(BODY, '', SECRET), false);
  });

  it('rejects signature made with another secret', async () => {
    const forged = createHmac('sha256', 'attacker').update(BODY).digest('base64');
    assert.equal(await verifyLineSignature(BODY, forged, SECRET), false);
  });

  it('rejects when body is tampered after signing', async () => {
    assert.equal(
      await verifyLineSignature(BODY.replace('ABCD2345', 'ZZZZ9999'), validSignature, SECRET),
      false,
    );
  });

  it('rejects when channel secret is empty', async () => {
    assert.equal(await verifyLineSignature(BODY, validSignature, ''), false);
  });

  it('verifies signature before parsing JSON or touching the database', () => {
    const src = readText('supabase/functions/line-webhook/index.ts');
    const verifyIdx = src.indexOf('verifyLineSignature(');
    const rejectIdx = src.indexOf('if (!isValid)');
    const parseIdx = src.indexOf('JSON.parse(rawBody)');
    const dbIdx = src.indexOf('getSupabaseAdmin()');
    assert.ok(verifyIdx > 0 && rejectIdx > verifyIdx, 'must verify then reject invalid');
    assert.ok(parseIdx > rejectIdx, 'JSON.parse must happen after signature check');
    assert.ok(dbIdx > rejectIdx, 'DB access must happen after signature check');
    assert.match(src, /req\.headers\.get\('x-line-signature'\)/);
    assert.match(src, /await req\.text\(\)/, 'must verify against the raw body text');
  });
});

describe('daily-line-notify CRON_SECRET guard', () => {
  it('checks CRON_SECRET (Bearer, constant-time) before any DB access or LINE push', () => {
    const src = readText('supabase/functions/daily-line-notify/index.ts');
    const secretIdx = src.indexOf("Deno.env.get('CRON_SECRET')");
    const compareIdx = src.indexOf('timingSafeEqual(authToken, cronSecret)');
    const dbIdx = src.indexOf('getSupabaseAdmin()');
    const pushIdx = src.indexOf('pushLineMessage(', src.indexOf('Deno.serve'));
    assert.ok(secretIdx > 0 && compareIdx > secretIdx);
    assert.ok(dbIdx > compareIdx, 'DB access must happen after CRON_SECRET check');
    assert.ok(pushIdx > compareIdx, 'LINE push must happen after CRON_SECRET check');
    assert.match(src, /if \(!cronSecret \|\| !authToken \|\|/, 'missing secret must fail closed');
  });

  it('timingSafeEqual compares strings correctly', () => {
    assert.equal(timingSafeEqual('abc', 'abc'), true);
    assert.equal(timingSafeEqual('abc', 'abd'), false);
    assert.equal(timingSafeEqual('abc', 'abcd'), false);
  });
});

describe('alert_pm25_threshold default bound to risk_level', () => {
  it('maps risk levels to thresholds from config', () => {
    assert.equal(resolveDefaultAlertThreshold('low'), 37.5);
    assert.equal(resolveDefaultAlertThreshold('moderate'), 37.5);
    assert.equal(resolveDefaultAlertThreshold('high'), 25);
    assert.equal(resolveDefaultAlertThreshold('critical'), 25);
    assert.equal(resolveDefaultAlertThreshold(null), 37.5);
    assert.equal(resolveDefaultAlertThreshold(undefined), 37.5);
    for (const level of ['low', 'moderate', 'high', 'critical'] as const) {
      assert.equal(resolveDefaultAlertThreshold(level), ALERT_THRESHOLD_BY_RISK_LEVEL[level]);
    }
  });

  it('frontend and backend both use the shared config (no duplicated mapping)', () => {
    const cta = readText('src/components/LineConnectCTA.tsx');
    const validation = readText('supabase/functions/_shared/validation.ts');
    const lineLink = readText('supabase/functions/line-link/index.ts');
    assert.match(cta, /from '@\/config\/alert-thresholds\.config'/);
    assert.match(validation, /src\/config\/alert-thresholds\.config\.ts/);
    assert.match(lineLink, /resolveDefaultAlertThreshold\(resolvedRiskLevel\)/);
    assert.match(lineLink, /from\('risk_results'\)/, 'falls back to the latest saved risk_level');
  });
});
