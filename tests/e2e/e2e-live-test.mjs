/**
 * Live End-to-End Integration Test (ยิงเข้า Supabase Edge Functions จริง)
 * รันด้วย: npm run test:e2e
 * อ่านค่าจาก environment variables หรือ .env.local (ไม่ hardcode keys)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const BASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!BASE_URL || !ANON_KEY) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in env / .env.local',
  );
  process.exit(1);
}

const baseHeaders = {
  'Content-Type': 'application/json',
  apikey: ANON_KEY,
  Authorization: `Bearer ${ANON_KEY}`,
};

const SAMPLE_PNG_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function callFn(fnPath, method, sessionId, body) {
  const headers = { ...baseHeaders };
  if (sessionId) headers['x-session-id'] = sessionId;
  const res = await fetch(`${BASE_URL}/functions/v1/${fnPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function run() {
  let sessionId = null;

  try {
    // 1. POST /sessions
    const sRes = await callFn('sessions', 'POST');
    assert.equal(sRes.status, 201);
    assert.equal(sRes.json.success, true);
    sessionId = sRes.json.data.session_id;
    assert.ok(sessionId);
    console.log('1. POST /sessions -> 201 OK');

    // 2. POST /health-profile
    const hpRes = await callFn('health-profile', 'POST', sessionId, {
      consent_given: true,
      consent_version: 'v1',
      skip_health_data: false,
      profile: {
        age: 30,
        gender: 'prefer_not_to_say',
        chronic_conditions: ['none'],
        smoking_status: 'never',
        outdoor_hours: '1_to_3h',
        protection_methods: ['n95_mask'],
      },
    });
    assert.equal(hpRes.status, 200);
    assert.equal(hpRes.json.success, true);
    console.log('2. POST /health-profile -> 200 OK');

    // 3. GET /air-quality
    const aqRes = await callFn('air-quality?lat=13.7563&lng=100.5018', 'GET');
    assert.equal(aqRes.status, 200);
    assert.equal(aqRes.json.success, true);
    console.log('3. GET /air-quality -> 200 OK');

    // 4. POST /calculate-risk
    const calcRes = await callFn('calculate-risk', 'POST', sessionId, {
      location: {
        lat: 13.7563,
        lng: 100.5018,
        label: 'primary',
        district_name: 'เขตปทุมวัน',
        province_name: 'กรุงเทพมหานคร',
      },
      use_saved_profile: true,
    });
    assert.equal(calcRes.status, 200);
    assert.equal(calcRes.json.success, true);
    const riskResultId = calcRes.json.data.risk_result_id;
    assert.ok(riskResultId);
    console.log('4. POST /calculate-risk -> 200 OK');

    // 5. POST /result-card + verify signed_url
    const cardRes = await callFn('result-card', 'POST', sessionId, {
      risk_result_id: riskResultId,
      ratio: '1x1',
      image_base64: SAMPLE_PNG_BASE64,
    });
    assert.equal(cardRes.status, 201);
    assert.equal(cardRes.json.success, true);
    const storagePath = cardRes.json.data.storage_path;
    assert.equal(storagePath.includes(sessionId), false);
    const imgFetch = await fetch(cardRes.json.data.signed_url);
    assert.equal(imgFetch.status, 200);
    console.log('5. POST /result-card & signed_url -> 201/200 OK');

    // 6. POST /line-link
    const linkRes = await callFn('line-link', 'POST', sessionId, {
      alert_pm25_threshold: 37.5,
    });
    assert.equal(linkRes.status, 201);
    assert.equal(linkRes.json.success, true);
    assert.ok(linkRes.json.data.link_code);
    console.log('6. POST /line-link -> 201 OK');

    // 7. Verify line-webhook rejects unsigned request with 401
    const webhookProbe = await fetch(`${BASE_URL}/functions/v1/line-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: [] }),
    });
    assert.equal(webhookProbe.status, 401);
    console.log('7. POST /line-webhook (unsigned) -> 401 OK');
  } finally {
    if (sessionId) {
      const delRes = await callFn('sessions', 'DELETE', sessionId);
      console.log('8. DELETE /sessions cleanup ->', delRes.status);
    }
  }
}

run().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
