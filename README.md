# ปอดภัย (Podpai — Lung Simulator)

เว็บแอปพลิเคชันสร้างความตระหนักรู้เรื่องฝุ่น **PM2.5** สำหรับคนไทยทั่วประเทศ (Mobile-first) ผู้ใช้สามารถกรอกข้อมูลสุขภาพและพฤติกรรมแบบไม่บังคับ (Anonymized, ไม่ต้องล็อกอิน) เลือกพิกัดพื้นที่หรือจังหวัด/เขต ระบบจะดึงค่าฝุ่น PM2.5 ย้อนหลัง 2–3 ปี และพยากรณ์ล่วงหน้า 3 วันจาก Open-Meteo (พร้อม Air4Thai fallback) มาคำนวณแนวโน้มความเสี่ยง แสดงผลเป็นภาพปอดจำลองแบบโต้ตอบ สร้างการ์ดผลลัพธ์สำหรับแชร์ (IG Feed 1:1 / IG Story 9:16) และเชื่อมต่อ **LINE OA** เพื่อรับแจ้งเตือนรายวันเวลา 07:00 น.

> **หมายเหตุสำคัญ:** ผลลัพธ์ทั้งหมด (คะแนนความเปราะบาง, อายุปอดจำลอง และจำนวนบุหรี่เทียบเท่า) เป็น **"ค่าประมาณเชิงเปรียบเทียบ"** เพื่อสร้างความตระหนักรู้เท่านั้น ไม่ใช่การวินิจฉัยหรือข้อเท็จจริงทางการแพทย์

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
│   ├── config/               # Config สูตรคำนวณ (risk-weights.config.ts) และชุดสี 4 ระดับ (risk-levels.config.ts)
│   ├── lib/                  # Typed API client, browser compatibility, local projection
│   └── store/                # Zustand store (เก็บเฉพาะ session_id ใน sessionStorage)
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
# รัน Unit, Contract, Edge-case และ Security Audit tests
npm run test:backend

# รัน Live E2E Integration test (ต้องตั้งค่า .env.local ก่อน)
npm run test:e2e

# ตรวจสอบ TypeScript และ Build production
npx tsc --noEmit
npm run build
```
