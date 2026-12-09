# ปอดภัย (Podpai — Lung Simulator)

เว็บแอปพลิเคชันสร้างความตระหนักรู้เรื่องฝุ่น **PM2.5** สำหรับคนไทยทั่วประเทศ (Mobile-first) ผู้ใช้สามารถกรอกข้อมูลสุขภาพและพฤติกรรมแบบไม่บังคับ (Anonymized, ไม่ต้องล็อกอิน) เลือกพิกัดพื้นที่หรือจังหวัด/เขต ระบบจะดึงค่าฝุ่น PM2.5 ย้อนหลัง 2–3 ปี และพยากรณ์ล่วงหน้า 3 วันจาก Open-Meteo (พร้อม Air4Thai fallback) มาคำนวณแนวโน้มความเสี่ยง แสดงผลเป็นภาพปอดจำลองแบบโต้ตอบ สร้างการ์ดผลลัพธ์สำหรับแชร์ (IG Feed 1:1 / IG Story 9:16) และเชื่อมต่อ **LINE OA** เพื่อรับแจ้งเตือนรายวันเวลา 07:00 น.

> **หมายเหตุสำคัญ:** ผลลัพธ์ทั้งหมด (คะแนนความเปราะบาง, อายุปอดจำลอง และจำนวนบุหรี่เทียบเท่า) เป็น **"ค่าประมาณเชิงเปรียบเทียบ"** เพื่อสร้างความตระหนักรู้เท่านั้น ไม่ใช่การวินิจฉัยหรือข้อเท็จจริงทางการแพทย์

---

## Data Flow หลัก (อ้างอิง CLAUDE.md)

1. Client ขอ location (GPS หรือค้นหาตำบล/อำเภอ/จังหวัด/รหัสไปรษณีย์) → Backend validate ว่าอยู่ในไทย
2. Backend เช็ค `air_quality_cache` → ถ้าไม่มี/หมดอายุ ดึง Open-Meteo (fallback Air4Thai)
3. รวม health_profile (optional) + ค่าฝุ่น → Risk Calc Engine (pure function, config แยกไฟล์) → บันทึก `risk_results`
4. Client แสดงปอดจำลอง → สร้าง Result Card → เก็บใน Supabase Storage
5. ผู้ใช้แอด LINE OA (ปุ่ม/QR `https://line.me/R/ti/p/@xxxx`) แล้วส่งรหัส `LINK:XXXXXXXX` → webhook (ตรวจ `X-Line-Signature`) จับคู่ → `line_links`
6. Cron 07:00 น. (ต้องมี `Authorization: Bearer CRON_SECRET`) อ่าน `line_links` + `locations` → ส่ง LINE push เมื่อค่าฝุ่นเกิน `alert_pm25_threshold`

---

## สถาปัตยกรรมและ Tech Stack

- **Frontend:** Next.js (App Router, React 19) + Tailwind CSS v4 + Framer Motion + Zustand
- **Lung Visual:** Multi-layered 2D SVG + Framer Motion (รองรับ Lazy-loaded `lottie-react`)
- **Card Generation:** `html-to-image` + Supabase Storage (`result-cards` bucket พร้อมชื่อไฟล์แบบสุ่ม)
- **Backend / Database:** Supabase PostgreSQL (เปิด RLS ทุกตาราง) + Edge Functions (Deno) + `pg_cron` / `pg_net`
- **Air Quality Data:** Open-Meteo Historical/Archive & Forecast (`forecast_days=3`) + Air4Thai (Realtime Fallback)
- **LINE Integration:** LINE Messaging API (Webhook + Daily Flex Message + Hybrid Q&A + Red-flag Emergency 1669)
- **Validation:** Zod

---

## โครงสร้างโฟลเดอร์สำคัญ

```text
├── src/
│   ├── app/                  # Next.js App Router (layout, globals, page)
│   ├── components/           # UI Components (LandingPage, HealthProfileForm, LungSimulationView, ResultCardGenerator, LineConnectCTA)
│   ├── config/               # Config สูตรคำนวณ (risk-weights), ชุดสี 4 ระดับ (risk-levels), เกณฑ์แจ้งเตือน LINE (alert-thresholds)
│   ├── lib/                  # Typed API client, local calculator, LINE OA helpers, Thai location search
│   └── store/                # Zustand store + Auto-save ลง localStorage (หมดอายุ 24 ชม., ล้างได้ด้วยปุ่ม Reset)
├── public/data/              # thai-locations.json (77 จังหวัด / 928 อำเภอ / 7,426 ตำบล + รหัสไปรษณีย์ + พิกัด)
├── scripts/                  # build-thai-locations.mjs (สร้าง thai-locations.json จาก CSV ต้นฉบับ MIT)
├── supabase/
│   ├── config.toml           # การตั้งค่า Supabase CLI และ verify_jwt ของแต่ละฟังก์ชัน
│   └── functions/            # Edge Functions ทั้ง 8 ตัว และ _shared modules
├── tests/
│   ├── backend/              # Unit, Contract, Edge-case และ Security Audit tests
│   └── e2e/                  # Live End-to-End Integration test
└── docs/
    ├── design/               # สเปกสูตรคำนวณ (risk-model-spec.md) และ UI References
    └── outputs/              # schema.sql, api-spec.md, env-vars.md, deploy-checklist.md
```

---

## ฟีเจอร์ด้าน UX ที่สำคัญ

- **Auto-Save State:** ข้อมูลที่กรอก ขั้นตอนปัจจุบัน พิกัด `session_id` และรหัส `LINK:` ถูกบันทึกลง `localStorage` (key `podpai_assessment_state`) ทุกครั้งที่เปลี่ยน กด F5 แล้วกลับมาที่ขั้นตอนเดิม ข้อมูลหมดอายุอัตโนมัติใน 24 ชม. และมีปุ่ม **"เริ่มทำแบบประเมินใหม่ (Reset)"** ล้างได้ทันที
- **แอดไลน์ปอดภัย (LINE OA):** ปุ่มบนหน้าแรกและหน้าผลลัพธ์ใช้ลิงก์ `https://line.me/R/ti/p/${NEXT_PUBLIC_LINE_BOT_ID}` พร้อม QR Code ที่สร้างบนหน้าเว็บ (ผู้ใช้คอมพิวเตอร์สแกนด้วยมือถือได้ ไม่ต้องล็อกอิน LINE บนเว็บ)
- **ค้นหาพื้นที่ทั่วไทย:** Searchable Location Combobox ค้นหาตำบล/แขวง อำเภอ/เขต จังหวัด หรือรหัสไปรษณีย์แบบเรียลไทม์ (โหลด JSON แบบ lazy ~100KB gzip) ใช้คู่กับปุ่ม GPS
- **เกณฑ์แจ้งเตือนอัตโนมัติ:** `alert_pm25_threshold` เริ่มต้นผูกกับ `risk_level` (low/moderate → 37.5, high/critical → 25 µg/m³) ผ่าน `src/config/alert-thresholds.config.ts` ใช้ร่วมกันทั้ง frontend และ backend

---

## ข้อจำกัดที่ต้องยึดทุกขั้น (จาก CLAUDE.md)

- ห้ามใช้คำว่า "วินิจฉัย" หรือ "แม่นยำ 100%" กับผลลัพธ์ ใช้ "ค่าประมาณ" / "แนวโน้มความเสี่ยง"
- บุหรี่เทียบเท่า / อายุปอดจำลอง เป็นค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์ (มี comment กำกับในโค้ด)
- ข้อมูลสุขภาพเป็น optional เสมอ และห้าม log ข้อมูลสุขภาพเป็น plain text
- สูตร/weights อยู่ใน config แยก (`src/config/`) ถือเป็น **draft รอที่ปรึกษาทางการแพทย์ตรวจ**
- Medical disclaimer ต้องแสดงในทุกหน้าที่มีผลลัพธ์
- ยังไม่ได้ตรวจเงื่อนไขการใช้ Air4Thai เชิงพาณิชย์ ห้ามสมมติว่าใช้ได้ฟรีไม่จำกัด
- สูตรฝั่ง backend (`supabase/functions/_shared/risk-engine.ts`) และ frontend (`src/lib/local-calculator.ts`) ต้องให้ผลตรงกัน 100% (บังคับด้วย `tests/backend/risk-contract.test.ts`)

### สิ่งที่ยังไม่ตัดสินใจ
- ยังไม่มีที่ปรึกษาทางการแพทย์/ระบาดวิทยาตรวจสูตรคำนวณ
- ยังไม่ได้ตรวจสิทธิ์การใช้ข้อมูล Air4Thai เชิงพาณิชย์
- ยังไม่ตัดสินใจโมเดลธุรกิจ/ผู้จ่ายเงินจริง

---

## คู่มือการติดตั้งและรันโปรเจกต์สำหรับนักพัฒนา

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. ตั้งค่า Environment Variables
คัดลอกไฟล์ `.env.example` เป็น `.env.local` และใส่ค่าจริงของโปรเจกต์ Supabase และ LINE OA:
```bash
cp .env.example .env.local
```
ดูรายละเอียดตัวแปรทั้งหมด (ทั้งฝั่ง Frontend และ Supabase Secrets) ได้ที่ [docs/outputs/env-vars.md](docs/outputs/env-vars.md)

### 3. เชื่อมต่อ Supabase และ Deploy Backend
```bash
# ล็อกอินและเชื่อมโปรเจกต์ Supabase
npx supabase login
npx supabase link --project-ref <your-project-ref>

# รัน Database Schema (หรือนำไปวางรันใน SQL Editor ของ Supabase)
npx supabase db query --remote -f docs/outputs/schema.sql

# ตั้งค่า Secrets สำหรับ Edge Functions
npx supabase secrets set \
  LINE_OA_BASIC_ID="@your_oa" \
  LINE_CHANNEL_SECRET="..." \
  LINE_CHANNEL_ACCESS_TOKEN="..." \
  LINE_ID_ENCRYPTION_KEY="..." \
  LINE_ID_HASH_SALT="..." \
  CRON_SECRET="..."

# Deploy Edge Functions ทั้ง 8 ตัว
npx supabase functions deploy
```

### 4. รันเซิร์ฟเวอร์พัฒนา (Local Development)
```bash
npm run dev
```
เปิดเบราว์เซอร์ที่ `http://localhost:3000` (หากยังไม่ได้ตั้งค่า `NEXT_PUBLIC_SUPABASE_URL` ระบบจะทำงานในโหมด Preview บนอุปกรณ์โดยอัตโนมัติ)

### 5. การรันชุดทดสอบ (Testing & Build)
```bash
# รัน Unit, Contract, Edge-case, Security Audit และ Location search tests
npm run test:backend

# สร้างไฟล์ข้อมูลพื้นที่ใหม่ (เมื่ออัปเดตต้นฉบับ)
curl -L -o thai-geo.csv https://raw.githubusercontent.com/spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude/master/output.csv
node scripts/build-thai-locations.mjs thai-geo.csv

# รัน Live E2E Integration test (ต้องตั้งค่า .env.local ก่อน)
npm run test:e2e

# ตรวจสอบ TypeScript และ Build production
npx tsc --noEmit
npm run build
```

---

## ข้อมูลอ้างอิงและสัญญาอนุญาต

- ข้อมูลตำบล/อำเภอ/จังหวัด รหัสไปรษณีย์ และพิกัด: [spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude](https://github.com/spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude) (MIT, ดู `public/data/thai-locations.LICENSE.txt`) — พิกัดตำบลที่ขาดในต้นฉบับ (137 รายการ) ใช้ค่าเฉลี่ยของอำเภอแทน
