# (ปอดภัย) — Project Context

## เป้าหมาย
เว็บแอปสร้าง awareness เรื่องฝุ่น PM2.5 ในไทย ผู้ใช้กรอกข้อมูลสุขภาพ+พฤติกรรม
เลือกพิกัด/เขต ระบบดึงค่าฝุ่นย้อนหลัง 2-3 ปี คำนวณคะแนนความเปราะบางของปอด
แสดงผลเป็นภาพปอดจำลอง สร้าง Result Card แชร์ได้ (IG Feed 1:1 / Story 9:16)
และเชื่อมต่อ LINE OA เพื่อแจ้งเตือนรายวัน

กลุ่มเป้าหมาย: คนไทยทั่วประเทศ ไม่ใช่แค่กรุงเทพฯ — ต้องใช้งานได้บนเน็ตมือถือช้า

## สถาปัตยกรรมระบบ (Architecture)

```
┌─────────────────────────────────────────────────────────────────┐
│                           CLIENT (Browser)                        │
│  Next.js (React) + Tailwind CSS                                   │
│  ┌───────────────┐  ┌──────────────────┐  ┌───────────────────┐ │
│  │ LandingPage   │→│ HealthProfileForm │→│ LungSimulationView │ │
│  │ (geolocation) │  │ (multi-step)      │  │ (Lottie 2D)       │ │
│  └───────────────┘  └──────────────────┘  └─────────┬─────────┘ │
│                                                        │           │
│                      ┌─────────────────────────────────▼────────┐ │
│                      │ ResultCardGenerator → LineConnectCTA     │ │
│                      └───────────────────────────────────────────┘ │
│  State: React Context/Zustand + sessionStorage (เก็บแค่ session_id) │
└───────────────────────────┬───────────────────────────────────────┘
                             │ fetch (typed API client)
┌───────────────────────────▼───────────────────────────────────────┐
│                    BACKEND — Supabase Edge Functions (Deno)        │
│  ┌─────────────┐  ┌───────────────────┐  ┌────────────────────┐  │
│  │ Validation  │→│ Air Quality Fetch  │→│ Risk Calc Engine    │  │
│  │ (Zod)       │  │ Service            │  │ (pure function,    │  │
│  │             │  │ (cache-first)      │  │  versioned config)  │  │
│  └─────────────┘  └─────────┬─────────┘  └──────────┬─────────┘  │
│                              │                        │            │
│  ┌───────────────────────────▼────────────────────────▼─────────┐ │
│  │              Supabase PostgreSQL (RLS enabled)                │ │
│  │  user_sessions · health_profiles · locations                  │ │
│  │  air_quality_cache · risk_results · line_links                │ │
│  │  notification_logs                                            │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                     │
│  ┌─────────────────┐         ┌──────────────────────────────────┐ │
│  │ Supabase Storage │        │ LINE Webhook Handler              │ │
│  │ (Result Cards)    │        │ (จับคู่ code ↔ session_id)         │ │
│  └─────────────────┘         └──────────────────┬───────────────┘ │
└──────────────────────────────────────────────────┼─────────────────┘
                                                     │
                        ┌────────────────────────────▼───────────────┐
                        │ EXTERNAL SERVICES                           │
                        │ • Open-Meteo Historical Air Quality API     │
                        │   (ข้อมูลย้อนหลัง 2-3 ปี, หลัก)               │
                        │ • Air4Thai (ค่าเรียลไทม์ไทย, fallback)       │
                        │ • LINE Messaging API (แจ้งเตือนรายวัน)       │
                        │ ✗ ไม่ใช้ Google Air Quality API              │
                        │   (ย้อนหลังได้แค่ 30 วัน ใช้ไม่ได้กับ requirement) │
                        └──────────────────────────────────────────────┘

                        ┌──────────────────────────────────────────┐
                        │ Cron Job (ทุกเช้า 7:00 น.)                  │
                        │ เช็คค่าฝุ่นวันนี้ vs threshold ของแต่ละ      │
                        │ user → ส่ง LINE push notification         │
                        └──────────────────────────────────────────┘
```

**Data flow หลัก:**
1. Client ขอ location → ส่งไป Backend validate (ต้องอยู่ในไทย)
2. Backend เช็ค `air_quality_cache` → ถ้าไม่มี/หมดอายุ ไปดึง Open-Meteo
3. Backend รวม health_profile + air quality data → Risk Calc Engine → บันทึก `risk_results`
4. Client render ผลลัพธ์ → สร้าง Result Card → เก็บใน Supabase Storage
5. ผู้ใช้กด LINE CTA → deep link พร้อม unique code → webhook จับคู่ → บันทึก `line_links`
6. Cron job รายวันอ่าน `line_links` + `locations` + `risk_results` → ส่ง push ผ่าน LINE Messaging API

## Tech Stack ที่ตกลงแล้ว (ยึดตามนี้ ห้ามเปลี่ยนโดยไม่ถาม)
- Frontend: Next.js (React) + Tailwind CSS
- Lung visual: Lottie (2D) — เริ่มจากนี้ก่อน ยังไม่ทำ Three.js/3D ใน MVP
- Card generation: html-to-image หรือ @vercel/og
- Backend/DB: Supabase (PostgreSQL + Edge Functions + Storage + Cron)
- Air quality data: Open-Meteo (หลัก, ย้อนหลังได้หลายปี) + Air4Thai (fallback ค่าเรียลไทม์)
- แชทบอท: LINE Messaging API (ไม่ใช่ LINE Notify — ปิดบริการไปแล้ว)
- Validation: Zod หรือ valibot

## ข้อจำกัดที่ต้องยึดทุกขั้น (ห้าม AI ตัดสินใจเองนอกเหนือจากนี้)
- ห้ามใช้คำว่า "วินิจฉัย", "แม่นยำ 100%" กับผลลัพธ์ใดๆ — ใช้ "ค่าประมาณ", "แนวโน้มความเสี่ยง"
- จำนวนบุหรี่เทียบเท่า/อายุปอดจำลอง ต้อง comment ในโค้ดชัดเจนว่าเป็นค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์
- ข้อมูลสุขภาพ (โรคประจำตัว ฯลฯ) เป็น optional เสมอ ต้องใช้งานต่อได้แม้ไม่กรอก
- ห้าม log ข้อมูลสุขภาพเป็น plain text ลง log/error message ใดๆ
- สูตรคำนวณ (weights) ต้องแยกเป็น config ไฟล์ต่างหาก ไม่ hardcode ปนกับ logic เพราะยังไม่มีที่ปรึกษาทางการแพทย์มาตรวจ — ถือว่าเป็น "draft รอตรวจ" เสมอ
- Medical disclaimer ต้องแสดงในทุกหน้าที่มีผลลัพธ์ ไม่ใช่แค่ท้ายหน้าเดียว
- ยังไม่ได้ตรวจเงื่อนไขการใช้ Air4Thai เชิงพาณิชย์ — ห้ามสมมติว่าใช้ได้ฟรีไม่จำกัด

## สิ่งที่ยังไม่รู้ / ยังไม่ตัดสินใจ (AI ไม่ควร assume)
- ยังไม่มีที่ปรึกษาทางการแพทย์/ระบาดวิทยาช่วยตรวจสูตรคำนวณ
- ยังไม่ได้ตรวจสิทธิ์การใช้ข้อมูล Air4Thai เชิงพาณิชย์
- ยังไม่ตัดสินใจเรื่องโมเดลธุรกิจ/ผู้จ่ายเงินจริง (อาจกระทบว่าควรเก็บ field อะไรเพิ่ม)

## โครงสร้างไฟล์เอกสาร
```
lung-simulator/
├── CLAUDE.md                        ← ไฟล์นี้
├── docs/
│   ├── prompts/                     ← พรอมป์ 5 ขั้น ใช้ทีละไฟล์ตามลำดับ
│   │   ├── 01-data-model.md
│   │   ├── 02-backend.md
│   │   ├── 03-ui.md
│   │   ├── 04-integration.md
│   │   └── 05-test-deploy.md
│   ├── outputs/                     ← ผลลัพธ์จริงจากแต่ละขั้น หลังตรวจแล้ว
│   │   ├── schema.sql               ← จากขั้นที่ 1
│   │   ├── api-spec.md              ← จากขั้นที่ 2
│   │   └── ...
│   └── design/
│       └── ui-reference/            ← วาง UI reference ไว้ที่นี่ (ดูรายละเอียดด้านล่าง)
```

## UI Reference — วางไว้ที่ไหน
วางไว้ที่ `docs/design/ui-reference/` ครับ แยกย่อยตาม flow เพื่อให้ตอน prompt ขั้นที่ 3
(UI Component) อ้างอิงได้ตรงจุด:

```
docs/design/ui-reference/
├── landing-page.png / .fig (link)
├── health-form-steps.png
├── lung-simulation-view.png
├── result-card-1x1.png        ← อัตราส่วนสำหรับ IG Feed
├── result-card-9x16.png       ← อัตราส่วนสำหรับ IG Story
└── color-risk-levels.md       ← โทนสี 4 ระดับ (เขียว/เหลือง/ส้ม/แดง) + hex code
```

- ถ้า reference เป็นไฟล์ Figma ให้ใส่เป็นลิงก์ในไฟล์ `.md` แทนการแนบไฟล์ดิบ (ไฟล์ .fig ใหญ่และ git ไม่จัดการ diff ได้ดี)
- ถ้าเป็นภาพตัวอย่าง (screenshot/mockup) ใช้ .png หรือ .jpg วางตรงๆ ได้ ตั้งชื่อให้ตรงกับ component ที่มันอ้างอิง (ชื่อเดียวกับใน `docs/prompts/03-ui.md`)
- เมื่อรัน prompt ขั้นที่ 3 ให้แนบ path ของไฟล์ reference ที่เกี่ยวข้องในคำสั่ง เช่น
  "ดูภาพ reference ที่ docs/design/ui-reference/result-card-1x1.png ก่อนออกแบบ component นี้"

## วิธีใช้พรอมป์
รันทีละไฟล์ใน `docs/prompts/` ตามลำดับ 01 → 05
แนบผลลัพธ์จากขั้นก่อนหน้า (ไฟล์ใน `docs/outputs/`) ทุกครั้งที่เริ่มขั้นใหม่
อย่าข้ามการตรวจคนจริงที่ขั้นที่ 1 (data model สุขภาพ) และขั้นที่ 2 (สูตรคำนวณ)
