# Active Sprint — v1.2 ปิดจ็อบแล้ว (UX/UI redesign)

> **สถานะ: v1.2 ปิดจ็อบ 2026-12-10** — merge เข้า `main` ครบ (PR redesign + PR #6 `fix-v1.2-polish`: LINE modal portal/scroll lock, ลบไอคอน Sparkles) · ลบ branch `feat/v1.1-scrollytelling`, `feat/v1.2-redesign`, `fix-v1.2-polish` ทั้ง local/remote แล้ว · ทำงานต่อให้แตก branch ใหม่จาก `main` · ห้าม push ขึ้น `main` โดยตรง
> อัปเดตล่าสุด: 2026-12-10

## Phase 4 — v1.2 UX/UI redesign (UI อย่างเดียว ไม่แตะสูตร/engine/supabase) ✅ เสร็จ/merge แล้ว
- [x] Tokens: ฟอนต์ Prompt ตัวเดียว, สี Oxygen Cobalt `#0057E7` (`brand-*` ใน `globals.css`), Mist Sky `#F0F7FF`, Eucalyptus `#0D9488` เฉพาะเส้นจำลองลดความเสี่ยง, พื้น `#FAFAF9`; สีระดับฝุ่น/ความเสี่ยง + เขียว LINE คงเดิม
- [x] หน้าแรก: Editorial Hero + Atmospheric Mesh เปลี่ยนโทนตามค่าฝุ่นวันนี้, Floating Pill search + ปุ่มลัด กรุงเทพฯ/เชียงใหม่/ขอนแก่น/ภูเก็ต (เลือกเขต/อำเภอกลางเมืองเป็นจุดอ้างอิง), หน้าเดียวกันก่อน/หลัง hydrate
- [x] Scrollytelling: ข้อความเกริ่นก่อนทุกบท (`LeadIn`), บท 1 เปรียบเทียบกับค่าเฉลี่ยประเทศ 25 / WHO 15 (`config/comparison.config.ts`) + ปุ่มเลื่อนลง
- [x] แบบประเมิน: ทีละข้อแบบ wizard, ข้อความตอบกลับทุกตัวเลือก (`data/question-reactions.ts`), คำถามย่อยแตกแขนงข้อ 6 / 11–12 / 15 (`data/question-branching.ts`; ล้างคำตอบข้อลูกเมื่อข้อแม่ซ่อน) — ไม่เพิ่มคำถามนอก 18 ข้อ (ผู้ใช้ยืนยันแล้ว)
- [x] ผลลัพธ์: Reveal 3 จังหวะ, น้องปอด SVG 4 อารมณ์ (`LungMascot.tsx`, เกณฑ์ใน `config/lung-mood.config.ts` [ENG-EST]), โปสเตอร์ 4:5 1080×1350 + สลับสกิน, Heatmap + Action Checklist + LINE
- [x] ลบ UI v1.0 ที่เข้าถึงไม่ได้: LandingPage, HealthProfileForm, LungSimulationView, ResultCardGenerator (commit แยก); สถานะ localStorage เก่าของ v1.0 ถูกนำกลับไปหน้าคำถาม
- [x] Perf: First Load JS หน้าแรก 207 → 177 kB (dynamic import แบบประเมิน/ผลลัพธ์), รายชื่อพื้นที่ 99 kB gz โหลดเมื่อเริ่มใช้ช่องค้นหาเท่านั้น
- [x] เทสต์ 83 ข้อ (เพิ่ม `lung-mood.test.ts`) + tsc + build ผ่าน
- [ ] โปสเตอร์ 4:5 ไม่อัปโหลดขึ้นเซิร์ฟเวอร์ (edge function `result-card` รับแค่ 1x1/9x16) — ถ้าต้องการ ต้องเพิ่ม ratio แบบ additive + deploy (ต้องผู้ใช้สั่ง)
- [x] ลบไฟล์กำพร้า `LungVisual`, `LineConnectCTA`, `ResetAssessmentButton` + ถอด `lottie-react`; test เดิมที่อ้าง LineConnectCTA ย้ายไปตรวจ `ResultV11.tsx` (assertion เดิม)
- [ ] ทดสอบมือถือจริง/LINE in-app browser/เน็ตช้า (Lighthouse), deploy Vercel หลัง merge
- [x] ข้อความเตือนสติปรับเป็น "ปอดอาจต้องทำงานหนักเกินจำเป็น" (ผู้ใช้สั่งให้ซอฟต์ลง); ยังควรให้ที่ปรึกษาการแพทย์ตรวจก่อนปล่อยจริง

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

## ค้างหลังปิด v1.2
- [ ] ทดสอบบนมือถือจริง/LINE in-app browser/เน็ตช้า (โดยเฉพาะ iPhone Safari กับการล็อกเลื่อนตอนเปิด LINE modal และดาวน์โหลด/แชร์โปสเตอร์)
- [ ] ให้ที่ปรึกษาการแพทย์ตรวจข้อความเตือนสติและคำเปรียบเทียบ
- [ ] โฟลเดอร์ว่าง `Downloads\podpai-v1.2` ลบไม่ได้ (ถูกโปรเซสล็อก) — ลบเองหลังรีสตาร์ตแอป

## Intro page ✅ merge แล้ว (PR #8, ลบ branch `feat-intro-page` แล้ว)
- เพิ่ม `IntroStory` เป็นด่านแรกก่อนหน้าค้นหาจังหวัด; จำด้วย sessionStorage `podpai_intro_seen`; ข้ามถ้ามีข้อมูลค้างหน้าคำถาม/ผลลัพธ์ (ยกเว้นเฟรมแรกก่อนกู้คืนสถานะที่ SSR แสดง Intro)
- ผู้ใช้ตัดสินแล้ว: คงพฤติกรรมปัจจุบัน (SSR แสดง Intro ก่อนกู้คืนสถานะ) ไม่เปลี่ยนเป็นหน้าว่าง
