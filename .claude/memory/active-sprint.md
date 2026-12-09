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

## Phase 2 — สูตร v1.1 + คำถาม 18 ข้อ (S1) ✅ DONE (commit `d2db2c2`)
- [x] spec ครบใน `scientific-model.md` (คำถาม 18 ข้อ, RR 1.08/10 µg/m³ CI 1.06–1.095, feedbackCopy ข้อ 7)
- [x] `src/config/risk-model-v1.1.config.ts` แยกหมวด A (WHO/วิจัย) / หมวด B (ENG-EST)
- [x] `src/lib/exposure-model.ts`: effMultiplier, relativeRisk, curveTo78, countDailyBands (+ tests)
- [x] ผู้ใช้ยืนยัน 2026-12-09: β = ln(1.08)/10 ต่อ µg/m³ หาร 10 ครั้งเดียว
- [x] `/air-quality` เพิ่ม `air_quality.daily_series` (additive) — deploy production แล้ว 2026-12-09, ทดสอบได้ 1,095 วัน
- [ ] ยังไม่ได้ใช้ v1.1 ฝั่ง server (`calculate-risk` ยังเป็น v0.1.0) — ต้องทำใน S4 พร้อม bump formula_version + contract test
- [ ] Migration เก็บคำตอบ 18 ข้อ (additive) — S4

## Phase 3 — UI flow ใหม่
- [x] S2 Landing + Scrollytelling 3 บท (`ExploreExperience.tsx`, `Pm25CalendarHeatmap.tsx`, `CumulativeBurdenChart.tsx`) — ทดสอบ desktop/mobile กับข้อมูลจริงแล้ว
- [x] S3 คำถาม 18 ข้อ + Live Simulator (`QuestionsSimulator.tsx`, `data/questionnaire-v1.1.ts`): split view desktop / แถบ RR ลอยบนมือถือ, Toggle → เส้นจำลองทับ, feedbackCopy ข้อ 7, auto-save localStorage
- [x] บันทึกผล + Result Card v1.1 + LINE box (`ResultV11.tsx`) — ทดสอบ end-to-end กับ production ได้รหัส LINK แล้ว
- [x] Server v1.1: `calculateRiskV11` ใน `_shared/risk-engine.ts` ≡ `calculateLocalRiskV11` ใน `local-calculator.ts` (contract test 500 ชุดคำตอบ); risk_level/alert threshold ยังมาจาก v0.1.0 เพื่อให้ daily-line-notify เดิมทำงาน
- [x] Migration additive `supabase/migrations/20261209_v1_1_answers_and_rr.sql` รันบน production แล้ว 2026-12-09 (health_profiles.profile_version/answers_v1_1, risk_results.effective_multiplier/rr_*/heatmap_summary/curve_summary)
- [x] Deploy health-profile, calculate-risk, result-card แล้ว + ทดสอบบันทึกจริง (session 4b98f85c… = ข้อมูลทดสอบ)
- [x] ค้นหาพื้นที่: จังหวัด/อำเภอเมือง > อำเภออื่น > ตำบล (test เชียงใหม่)
- [x] S5: deploy Vercel (PR #2 merged 2026-12-09) + ผู้ใช้ทดสอบ LINE in-app browser ผ่าน
- [x] ปุ่มแชร์การ์ด (Web Share API, fallback คัดลอกลิงก์)
- [x] S5 เน็ตช้า: หน้าแรกโหลดรวม ~355KB (JS 200KB, ฟอนต์ 141KB) → ตัดฟอนต์ Noto Sans Thai ที่ซ้ำออก; รายชื่อพื้นที่ 102KB (gzip) โหลดเมื่อเริ่มค้นหาเท่านั้น
- [x] Disclaimer ครบทุก section ผลลัพธ์ (บท 1–3, Simulator, Result Card)
- [ ] S5 ทดสอบ LINE in-app browser / เน็ตช้า + deploy Vercel

## Notes / Blockers
- Air4Thai: ยังไม่ตรวจเงื่อนไขเชิงพาณิชย์
- ยังไม่มีที่ปรึกษาการแพทย์
- Dev server เคยรันที่พอร์ต 3123–3126 ระหว่างทดสอบ
