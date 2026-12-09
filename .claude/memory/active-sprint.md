# Active Sprint — v1.1

> Branch: `feat/v1.1-scrollytelling` · ห้าม push ขึ้น `main` · อัปเดตไฟล์นี้ด้วย `/handover`
> อัปเดตล่าสุด: 2026-12-09

## Phase 1 — Hardening ✅ DONE (commit `a67d041`)
- [x] Security audit: `line-webhook` X-Line-Signature HMAC-SHA256 บน raw body, `daily-line-notify` CRON_SECRET timingSafeEqual fail-closed (`tests/backend/line-security.test.ts`)
- [x] Contract test `risk-engine.ts` ≡ `local-calculator.ts` 100% + random sweep 500 profiles (`tests/backend/risk-contract.test.ts`)
- [x] Bug 1: `alert_pm25_threshold` default ผูกกับ risk_level (`src/config/alert-thresholds.config.ts`)
- [x] Bug 2: F5 แล้วข้อมูลหาย → Zustand persist localStorage TTL 24 ชม. + ปุ่ม Reset
- [x] Bug 3: ค้นหาพื้นที่ได้แค่บางจังหวัด → combobox 77 จังหวัด/ตำบล/รหัสไปรษณีย์ + GPS
- [x] LINE OA `@695dwznj` ใน `.env.local` + Supabase secret `LINE_OA_BASIC_ID`
- [x] Deploy Edge Functions แล้ว + smoke test (webhook bad sig → 401, cron ไม่มี auth → 401)
- [x] git rm `supabase/.temp`, README อัปเดต

## Phase 2 — แบบสอบถาม 18 ข้อ + สูตร v1.1 ⏳ ยังไม่เริ่ม
- [ ] รับ spec คำถาม 18 ข้อ (2 รอบ) จากผู้ใช้ — **blocked: ยังไม่มีเอกสาร**
- [ ] รับค่า RR + citation — **blocked: ห้ามเดา**
- [ ] Migration แบบ additive (field ใหม่ nullable / ตารางใหม่) — ห้ามแตะ schema v1.0
- [ ] `risk-model-v1.1.config.ts` แยกป้าย WHO vs ENG-EST
- [ ] Engine v1.1 ทั้ง server + client + contract test ใหม่ (v0.1.0 ต้องยังผ่าน)
- [ ] `formula_version` = v1.1.x

## Phase 3 — Scrollytelling UI ⏳ ยังไม่เริ่ม
- [ ] โครง scrollytelling (Framer Motion) แทน flow หน้าผลลัพธ์
- [ ] กราฟสะสมถึงอายุ 78 ปี
- [ ] Heatmap 365 วัน
- [ ] Disclaimer ทุก section ที่มีผลลัพธ์
- [ ] ทดสอบมือถือเน็ตช้า (bundle size, lazy load)

## Notes / Blockers
- Air4Thai: ยังไม่ตรวจเงื่อนไขเชิงพาณิชย์
- ยังไม่มีที่ปรึกษาการแพทย์
- Dev server เคยรันที่พอร์ต 3123–3126 ระหว่างทดสอบ
