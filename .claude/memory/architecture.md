# Architecture — ปอดภัย (podpai) v1.1

> อัปเดตล่าสุด: 2026-12-09 · ยึดตามโค้ดจริงใน repo (ไม่ใช่แผน)

## ภาพรวม
```
Browser (Next.js 15 App Router + React 19 + Tailwind v4 + Zustand 5 + Framer Motion)
   │  typed API client (src/lib/api-client.ts)
   ▼
Supabase Edge Functions (Deno, Zod npm:zod@3.24.2)
   │
   ├── Postgres (RLS เปิดทุกตาราง)
   ├── Storage (Result Cards)
   └── External: Open-Meteo (หลัก) · Air4Thai (fallback, ยังไม่ตรวจสิทธิ์เชิงพาณิชย์) · LINE Messaging API
```

## Supabase
- Project ref: `dlyfltijfgpsxfwedsmh`
- Deploy: `npx.cmd supabase functions deploy <name> --remote=dlyfltijfgpsxfwedsmh --use-api --yes`
  (ใน agent mode ต้องมี `--yes`; deploy production เฉพาะเมื่อผู้ใช้สั่งเท่านั้น)
- Secrets ที่ตั้งแล้ว: `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `CRON_SECRET`, `LINE_OA_BASIC_ID=@695dwznj`
- Schema ต้นฉบับ: `docs/outputs/schema.sql` · migrations: `supabase/migrations/`

### ตาราง 7 ตาราง (v1.0 — ห้ามแก้แบบ breaking)
| ตาราง | หน้าที่ | หมายเหตุ |
|---|---|---|
| `user_sessions` | session anonymous | หมดอายุ 30 วัน |
| `health_profiles` | อายุ/โรคประจำตัว/สูบบุหรี่/การป้องกัน | ทุก field สุขภาพ optional, ห้าม log plain text |
| `locations` | lat/lng + ชื่อพื้นที่ | CHECK bounds ประเทศไทย |
| `air_quality_cache` | cache PM2.5 ย้อนหลัง | cache-first ก่อนเรียก Open-Meteo |
| `risk_results` | ผลคำนวณ | มี `formula_version` |
| `line_links` | จับคู่ LINE ↔ session | code หมดอายุ 15 นาที, เก็บ hash + encrypted user id, `alert_pm25_threshold` |
| `notification_logs` | log การส่ง push | ไม่มีข้อมูลสุขภาพ |

ฟังก์ชัน DB: `cleanup_expired_data()` (pg_cron cleanup ยัง comment ไว้ที่ `0 20 * * *`)

### Edge Functions 8 ตัว (`supabase/functions/`)
| Function | Method หลัก | verify_jwt |
|---|---|---|
| `sessions` | POST/GET/DELETE | default |
| `health-profile` | PUT/GET | default |
| `air-quality` | GET | default |
| `calculate-risk` | POST | default |
| `result-card` | POST | default |
| `line-link` | POST (ออก LINK code) | default |
| `line-webhook` | POST จาก LINE | **false** — ตรวจ `X-Line-Signature` HMAC-SHA256 บน raw body ก่อน JSON.parse/DB |
| `daily-line-notify` | cron 07:00 | **false** — `Authorization: Bearer CRON_SECRET` + timingSafeEqual, fail-closed |

Shared: `supabase/functions/_shared/` (validation.ts, risk-engine.ts, logger, line helpers) — import config จาก `src/config/*.config.ts` ได้ (bundle ตอน deploy ผ่าน)

## Frontend หลัก (`src/`)
- `components/LungSimulatorApp.tsx` — rehydrate store แล้วค่อย render
- Flow: `LandingPage` → `HealthProfileForm` → `LungSimulationView` → `ResultCardGenerator` → `LineConnectCTA`
- `store/useLungSimulatorStore.ts` — Zustand `persist` key `podpai_assessment_state`, TTL 24 ชม., `skipHydration`, `resetAssessment()`
- `lib/local-calculator.ts` — คำนวณฝั่ง client (offline/preview) ต้องตรงกับ `_shared/risk-engine.ts` 100% (contract test)
- `lib/thai-location-search.ts` + `public/data/thai-locations.json` — 77 จังหวัด/อำเภอ/ตำบล/รหัสไปรษณีย์ (MIT, spicydog)
- `lib/line-oa.ts` + `components/LineAddFriend.tsx` — `https://line.me/R/ti/p/${LINE_BOT_ID}` + QR

## Config (แยกจาก logic — "draft รอตรวจ")
- `src/config/risk-weights.config.ts` — weights v0.1.0-draft (ดู scientific-model.md)
- `src/config/risk-levels.config.ts` — สี/ระดับ 4 ระดับ
- `src/config/alert-thresholds.config.ts` — threshold แจ้งเตือนผูกกับ risk_level

## LINE OA
- Basic ID: `@695dwznj` (NEXT_PUBLIC_LINE_BOT_ID ใน `.env.local`; `.env.example` เป็น placeholder)
- Flow: ผล → `line-link` ออก `LINK:XXXXXXXX` → ผู้ใช้ add friend + ส่งรหัส → `line-webhook` จับคู่ → `line_links`
- ใช้ LINE Messaging API เท่านั้น (LINE Notify ปิดบริการแล้ว)

## Env
ดู `docs/outputs/env-vars.md` · ห้าม commit `.env.local`
