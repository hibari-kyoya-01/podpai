# ปอดภัย (Podpai — Lung Simulator)

เว็บแอปสร้างความตระหนักรู้เรื่องฝุ่น **PM2.5** สำหรับคนไทยทั่วประเทศ (mobile-first, ไม่ต้องล็อกอิน)

เว็บจริง: **https://podpai.vercel.app**

ผู้ใช้เริ่มจากหน้าเปิดเรื่องที่เทียบขนาดเส้นผม ละอองเกสร และฝุ่น PM2.5 จากนั้นค้นหาพื้นที่ (ตำบล/อำเภอ/จังหวัด/รหัสไปรษณีย์ หรือ GPS) ดูค่าฝุ่นจริงและปูมฝุ่น 365 วัน ตอบแบบประเมินไลฟ์สไตล์สั้นๆ (ข้อมูลสุขภาพไม่บังคับ) แล้วได้แนวโน้มความเสี่ยงสัมพัทธ์ เช่น "สูงขึ้น +10% (1.10 เท่า)" เทียบอากาศสะอาดตามเกณฑ์ WHO, กราฟฝุ่นสะสมถึงอายุ 78 ปี, โปสเตอร์ 4:5 สำหรับแชร์ และรับแจ้งเตือนรายวันผ่าน **LINE OA**

> **หมายเหตุสำคัญ:** ผลลัพธ์ทั้งหมดเป็น **"ค่าประมาณเชิงเปรียบเทียบ"** เพื่อสร้างความตระหนักรู้เท่านั้น ไม่ใช่การวินิจฉัยหรือข้อเท็จจริงทางการแพทย์

**AI หรือนักพัฒนาที่มารับช่วงต่อ: อ่าน [`AGENTS.md`](AGENTS.md) (หรือ [`CLAUDE.md`](CLAUDE.md) ซึ่งเนื้อหาเหมือนกัน) ก่อนแก้โค้ดทุกครั้ง** ในไฟล์มีโครงสร้างไฟล์ ดีไซน์ และกฎเหล็กของโปรเจกต์

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Framer Motion + Zustand
- **กราฟ:** SVG เขียนเอง (ไม่ได้ใช้ไลบรารีกราฟ เพื่อให้หน้าแรกโหลดเบา)
- **โปสเตอร์ / QR:** `html-to-image`, `qrcode.react` · ไอคอน `lucide-react`
- **Backend:** Supabase (Postgres + RLS ทุกตาราง, Edge Functions Deno 8 ตัว, Storage, `pg_cron`/`pg_net`) · Zod
- **ข้อมูลฝุ่น:** Open-Meteo (หลัก) + Air4Thai (fallback)
- **LINE:** LINE Messaging API (webhook + แจ้งเตือนรายวัน)
- **Hosting:** Vercel (deploy อัตโนมัติเมื่อ merge เข้า `main`)

---

## โครงสร้างโฟลเดอร์

```text
├── AGENTS.md / CLAUDE.md     # คู่มือสำหรับ AI/นักพัฒนา (เนื้อหาเหมือนกัน)
├── src/
│   ├── app/                  # layout (ฟอนต์ Prompt), globals.css, page
│   ├── components/           # LungSimulatorApp (คุมลำดับหน้า), IntroStory, ExploreExperience,
│   │                         # LocationCombobox, QuestionsSimulator (แบบประเมิน), ResultV11 (ผลลัพธ์ + โปสเตอร์),
│   │                         # CumulativeBurdenChart, Pm25CalendarHeatmap, LungMascot, MedicalDisclaimer
│   ├── config/               # ค่าสูตร / weights / ระดับความเสี่ยง / เกณฑ์แจ้งเตือน (draft รอผู้เชี่ยวชาญตรวจ)
│   ├── data/                 # คำถามแบบประเมิน, ข้อความตอบกลับ, ข้อมูลจังหวัด
│   ├── lib/                  # local-calculator (สูตรฝั่ง client), exposure-model, rr-format, api-client, LINE, ค้นหาพื้นที่
│   ├── store/                # Zustand store + auto-save ลง localStorage (หมดอายุ 24 ชม.)
│   └── types/
├── public/data/              # thai-locations.json (77 จังหวัด / 928 อำเภอ / 7,426 ตำบล + รหัสไปรษณีย์ + พิกัด)
├── scripts/                  # build-thai-locations.mjs
├── supabase/functions/       # Edge Functions 8 ตัว + _shared (risk-engine.ts, validation, LINE crypto ฯลฯ)
├── tests/
│   ├── backend/              # unit, contract (risk-engine ≡ local-calculator), security, ค้นหาพื้นที่, รูปแบบ RR
│   └── e2e/                  # live E2E และสคริปต์จำลองการแตะบนจอ 375px
└── docs/                     # schema.sql, api-spec.md, env-vars.md, deploy-checklist.md, สเปกสูตร
```

---

## ติดตั้งและรันบนเครื่อง

ต้องมี Node.js 20 ขึ้นไป (บน Windows PowerShell ให้ใช้ `npm.cmd` / `npx.cmd`)

### 1. ติดตั้ง dependencies
```bash
npm install
```

### 2. ตั้งค่า environment variables (ไม่บังคับ)
```bash
cp .env.example .env.local
```
ใส่ค่า Supabase และ LINE OA ดูรายละเอียดทุกตัวแปรที่ [docs/outputs/env-vars.md](docs/outputs/env-vars.md) ถ้าไม่ตั้ง `NEXT_PUBLIC_SUPABASE_URL` แอปจะทำงานในโหมด Preview ด้วยข้อมูลจำลองบนเครื่อง ห้าม commit `.env.local`

### 3. รัน dev server
```bash
npm run dev
```
เปิด http://localhost:3000

---

## ตรวจคุณภาพโค้ด (ต้องผ่านทั้งหมดก่อนเปิด PR)

```bash
npm test                  # = npm run test:backend : unit + contract + security tests (ตอนนี้ 88 ข้อ)
npx tsc --noEmit          # ตรวจ TypeScript
npm run build             # production build และดู First Load JS ของหน้า / (ควรอยู่ราว 177–178 kB)
```

ทดสอบเพิ่มเติม (ไม่บังคับ):
```bash
npm run test:e2e                                               # live E2E (ต้องตั้ง .env.local)
BASE_URL=http://localhost:3000 node tests/e2e/mobile-search-tap.mjs   # จำลองการแตะบนจอ 375px (ต้องติดตั้ง playwright เอง)
```

---

## Backend (Supabase) — ทำเฉพาะเมื่อเจ้าของโปรเจกต์สั่ง

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db query --remote -f docs/outputs/schema.sql     # schema (migration ต้อง additive เท่านั้น)
npx supabase secrets set LINE_OA_BASIC_ID="@your_oa" LINE_CHANNEL_SECRET="..." LINE_CHANNEL_ACCESS_TOKEN="..." \
  LINE_ID_ENCRYPTION_KEY="..." LINE_ID_HASH_SALT="..." CRON_SECRET="..."
npx supabase functions deploy
```
ขั้นตอนเต็มอยู่ที่ [docs/outputs/deploy-checklist.md](docs/outputs/deploy-checklist.md)

อัปเดตข้อมูลพื้นที่จากต้นฉบับ:
```bash
curl -L -o thai-geo.csv https://raw.githubusercontent.com/spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude/master/output.csv
node scripts/build-thai-locations.mjs thai-geo.csv
```

---

## สิ่งที่ยังไม่ตัดสินใจ
- ยังไม่มีที่ปรึกษาทางการแพทย์/ระบาดวิทยาตรวจสูตรคำนวณ (ค่าใน `src/config/` เป็น draft)
- ยังไม่ได้ตรวจสิทธิ์การใช้ข้อมูล Air4Thai เชิงพาณิชย์
- ยังไม่ตัดสินใจโมเดลธุรกิจ

## ข้อมูลอ้างอิงและสัญญาอนุญาต
- ข้อมูลตำบล/อำเภอ/จังหวัด รหัสไปรษณีย์ และพิกัด: [spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude](https://github.com/spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude) (MIT, ดู `public/data/thai-locations.LICENSE.txt`) — พิกัดตำบลที่ขาดในต้นฉบับ (137 รายการ) ใช้ค่าเฉลี่ยของอำเภอแทน
