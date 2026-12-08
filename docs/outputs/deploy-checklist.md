# Security, Performance & Production Deploy Checklist — ปอดภัย (Lung Simulator)

> **อ้างอิง:** `CLAUDE.md`, `docs/prompts/05-test-deploy.md`, `docs/outputs/env-vars.md`

---

## 1. Edge Case & Automated Test Verification

รันชุดทดสอบทั้งหมดได้ด้วยคำสั่ง:
```bash
node --test tests/backend/*.test.ts
```

- [x] **ปฏิเสธ Location Permission:** `LandingPage` มี modal ค้นหา/เลือกจังหวัด-เขตทั่วประเทศ (`THAI_LOCATIONS` ครอบคลุมทุกภูมิภาค) และพิกัดทั้งหมดอยู่ในขอบเขตประเทศไทย (`lat: 5.5–20.5`, `lng: 97.3–105.7`)
- [x] **พิกัดนอกประเทศไทย / กลางทะเล:** `validation.ts` ปฏิเสธด้วย `400 LOCATION_OUT_OF_THAILAND` และ `fetchAir4ThaiNearest` คืน `null` เมื่อไม่มีสถานีภายใน 150 กม. (คืน `503 AIR_QUALITY_UNAVAILABLE` อย่างปลอดภัย)
- [x] **Open-Meteo / Air4Thai ช้าหรือล่ม:** มี timeout (`AbortController`), retry exponential backoff, fallback ไปยัง stale cache และ Air4Thai รวมถึง graceful degradation เมื่อ `forecast_days=3` ล่ม
- [x] **ข้อมูลฝุ่นย้อนหลังไม่ครบ 2–3 ปี:** `calculateLungRisk` ใช้ `actual_data_days` จริงในการคำนวณ `equivalent_cigarettes` และติด flag `is_partial_history: true`
- [x] **ข้อมูลสุขภาพไม่ครบ (Optional):** ทุกฟิลด์ใน `health_profiles` เป็น nullable และ `calculateLungRisk` ใช้ค่ากลาง/default (`age = 30`, `outdoor_hours = '1_to_3h'`, `smoking_status = 'never'`)
- [x] **เปิดเว็บซ้ำถี่ๆ / Traffic Spike:** มี `isSubmitting` guard ฝั่ง UI, Risk Score Caching 2 ชม. ใน `calculate-risk`, และ coordinate rounding cache (`air_quality_cache`)
- [x] **LINE Webhook Code หมดอายุ/ใช้ซ้ำ:** `line-webhook` ตรวจ `status === 'pending'` และ `code_expires_at` พร้อมตอบกลับภาษาไทยที่ชัดเจน
- [x] **In-App Browser (IG/FB/LINE):** `ResultCardGenerator` ตรวจ `isRestrictedInAppBrowser()` แสดงคำแนะนำแคปหน้าจอ/เปิดใน Safari/Chrome และรองรับ fallback เมื่อ `toPng` ถูกจำกัด

---

## 2. Security Review

- [x] **RLS Policies (`docs/outputs/schema.sql`):** เปิด `ENABLE ROW LEVEL SECURITY` ครบทั้ง 7 ตาราง และ `REVOKE ALL` จาก `anon, authenticated` ในตารางข้อมูลผู้ใช้ทั้งหมด (`user_sessions`, `health_profiles`, `locations`, `risk_results`, `line_links`, `notification_logs`)
- [x] **Input Validation & Sanitization:** ตรวจทุก endpoint ผ่าน Zod schema whitelist (ไม่รับ free-text สำหรับโรคประจำตัว/พฤติกรรม) และตัด control characters ออกจากชื่อพื้นที่
- [x] **ไม่มีข้อมูลสุขภาพหลุดใน Log / Error / URL:**
  - `logger.ts` ทำ recursive redaction คีย์สุขภาพและ LINE ID เป็น `[REDACTED]`
  - `result-card` ตั้งชื่อไฟล์ด้วย `crypto.getRandomValues` (ไม่ใช้ `session_id` ใน URL)
  - `sessionStorage` เก็บเฉพาะ `podpai_session_id`
- [x] **ไม่มี Server Secret ใน Client Bundle:** ตรวจผ่าน `tests/backend/security-audit.test.ts` แล้วไม่พบ `SUPABASE_SERVICE_ROLE_KEY`, `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_ID_ENCRYPTION_KEY`, `CRON_SECRET` ใน `src/`

---

## 3. Performance Checklist

- [x] **Bundle Size (`npm run build`):** หน้าหลัก `/` เป็น Static Prerender (`Revalidate: 1d`) ขนาด route `69.8 kB` (First Load JS `173 kB`)
- [x] **Animation & Mobile 3G/4G:** `LungVisual` ใช้ SVG Multi-layered + Framer Motion เฉพาะ GPU-accelerated properties (`transform`, `opacity`) และ lazy-load `lottie-react` เฉพาะเมื่อมีการส่งไฟล์ Lottie JSON เข้ามา
- [x] **Caching:** `air_quality_cache` แคชข้อมูลย้อนหลัง 30 วัน และข้อมูลวันนี้/พยากรณ์ 3 วัน 2 ชม.

---

## 4. Pre-Deploy Checklist (ก่อนเปิดสาธารณะ)

- [x] **Medical Disclaimer:** แสดงครบทุกหน้าผลลัพธ์ (`LungSimulationView`, `ResultCardGenerator`, `LineConnectModal`, `LINE Flex Message` และ `LINE Q&A`)
- [x] **Privacy & Consent Flow:** มี Checkbox ยืนยันความยินยอมก่อนกรอกข้อมูลสุขภาพ + ตัวเลือกดูเฉพาะค่าฝุ่นโดยไม่กรอกข้อมูลสุขภาพ
- [ ] **ที่ปรึกษาทางการแพทย์ตรวจสอบสูตร:** ตรวจน้ำหนักใน `src/config/risk-weights.config.ts` (`0.1.0-draft`) ก่อนประกาศใช้งานจริงในวงกว้าง (ตามข้อกำหนดใน `CLAUDE.md`)
- [ ] **สิทธิ์ Air4Thai เชิงพาณิชย์:** ตรวจสอบเงื่อนไขการใช้งาน Air4Thai กับกรมควบคุมมลพิษหากเปิดเชิงพาณิชย์
- [ ] **Error Tracking & Alerting:** เชื่อมต่อ Sentry (หรือ Vercel Observability) บน Next.js production และตั้ง Log Drain/Alert บน Supabase Edge Functions

---

## 5. ขั้นตอนการ Deploy (Step-by-Step: Supabase Production + Vercel)

### ส่วนที่ A: Supabase Production
1. **สร้างโปรเจกต์ Supabase Production** (Region แนะนำ: `ap-southeast-1` Singapore เพื่อความเร็วในไทย)
2. **รัน Database Migration:**
   - นำไฟล์ `docs/outputs/schema.sql` ไปรันใน SQL Editor หรือ `supabase db push`
3. **สร้าง Storage Bucket:**
   - สร้าง Bucket ชื่อ `result-cards` โดยตั้งค่าเป็น **Private** (เข้าถึงผ่าน Signed URL เท่านั้น)
   - ตั้ง Lifecycle / Cleanup ลบไฟล์ที่เก่ากว่า 30 วันเพื่อควบคุมค่าใช้จ่าย Storage
4. **ตั้งค่า Edge Functions Secrets:**
   ```bash
   supabase secrets set \
     LINE_OA_BASIC_ID="@your_oa" \
     LINE_CHANNEL_SECRET="..." \
     LINE_CHANNEL_ACCESS_TOKEN="..." \
     LINE_ID_ENCRYPTION_KEY="..." \
     LINE_ID_HASH_SALT="..." \
     CRON_SECRET="..."
   ```
5. **Deploy Edge Functions ทั้งหมด:**
   ```bash
   supabase functions deploy sessions health-profile air-quality calculate-risk line-link result-card line-webhook daily-line-notify
   ```
   *(หมายเหตุ: สำหรับ `line-webhook` และ `daily-line-notify` แนะนำตั้ง `--no-verify-jwt` เพราะ LINE Webhook ใช้ `X-Line-Signature` และ Cron ใช้ `CRON_SECRET`)*
6. **ตั้งค่า Cron Jobs (`pg_cron` บน Supabase):**
   - **ล้างข้อมูลหมดอายุ (วันละ 1 ครั้ง 03:00 น. ICT / 20:00 UTC):**
     ```sql
     SELECT cron.schedule('cleanup-expired-lung-data', '0 20 * * *', 'SELECT public.cleanup_expired_data();');
     ```
   - **ส่งแจ้งเตือน LINE รายวัน (07:00 น. ICT / 00:00 UTC):** เรียก `POST https://<project-ref>.supabase.co/functions/v1/daily-line-notify` พร้อม Header `Authorization: Bearer <CRON_SECRET>` ผ่าน `pg_net` หรือ GitHub Actions / Vercel Cron
7. **ตั้งค่า LINE Developers Console:**
   - นำ URL `https://<project-ref>.supabase.co/functions/v1/line-webhook` ไปใส่ใน Webhook URL และเปิด Use webhook

### ส่วนที่ B: Next.js บน Vercel
1. เชื่อมต่อ Git Repository เข้ากับ **Vercel** (Framework Preset: `Next.js`)
2. ตั้งค่า Environment Variables ใน Vercel (Production):
   - `NEXT_PUBLIC_APP_ENV=production`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_LINE_OA_BASIC_ID`
3. Deploy และผูก Custom Domain พร้อม SSL อัตโนมัติของ Vercel
4. (แนะนำ) เปิด Rate Limiting / Bot Protection บน Vercel Firewall หรือ Cloudflare หน้าโดเมน เพื่อรองรับ Traffic Spike ช่วงค่าฝุ่นสูงทั่วประเทศ

### ส่วนที่ C: Backup & Rollback Plan
- **Database:** เปิด Daily Automated Backups บน Supabase Pro (หรือ Point-in-Time Recovery) ก่อนแก้ schema ทุกครั้ง
- **Frontend:** หากพบปัญหาหลัง deploy สามารถกด **Instant Rollback** ไปยัง Deployment ก่อนหน้าใน Vercel Dashboard ได้ทันที
- **Risk Formula:** เนื่องจากแยกน้ำหนักไว้ใน `src/config/risk-weights.config.ts` และบันทึก `formula_version` ลง `risk_results` ทุกแถว สามารถปรับแก้หรือ rollback เวอร์ชันสูตรได้โดยไม่กระทบข้อมูลเก่า
