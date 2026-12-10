# ปอดภัย (podpai) — คู่มือสำหรับ AI/นักพัฒนาที่มารับช่วงต่อ

> `AGENTS.md` และ `CLAUDE.md` มีเนื้อหาเหมือนกันทุกตัวอักษร แก้ไฟล์หนึ่งต้องคัดลอกไปอีกไฟล์เสมอ

เว็บแอป awareness ฝุ่น PM2.5 ทั่วประเทศไทย (mobile-first, ไม่ต้องล็อกอิน):
หน้าเปิดเรื่อง → ค้นหาพื้นที่ → ดูค่าฝุ่นจริงย้อนหลัง/ปูม 365 วัน → แบบประเมินไลฟ์สไตล์ (ข้อมูลสุขภาพ optional) → แนวโน้มความเสี่ยงสัมพัทธ์ + กราฟฝุ่นสะสมถึงอายุ 78 ปี → โปสเตอร์ 4:5 สำหรับแชร์ + แจ้งเตือนผ่าน LINE OA
ต้องใช้งานได้บนเน็ตมือถือช้า และบนเบราว์เซอร์ในแอป (Instagram, LINE) บน iOS

- เว็บจริง: https://podpai.vercel.app (Vercel deploy อัตโนมัติเมื่อ merge เข้า `main`)
- Repo: `hibari-kyoya-01/podpai` · Supabase project: `dlyfltijfgpsxfwedsmh`

## อ่านก่อนเริ่มงาน
- `.claude/memory/architecture.md` — Supabase, 7 ตาราง, 8 Edge Functions, LINE OA
- `.claude/memory/scientific-model.md` — สูตรความเสี่ยงและที่มาของค่า
- `.claude/memory/active-sprint.md` — สถานะล่าสุด / blocker
- เอกสารเดิมฉบับเต็ม `docs/CLAUDE.v1.0-full.md` · API `docs/outputs/api-spec.md` · schema `docs/outputs/schema.sql` · env `docs/outputs/env-vars.md`

## Tech stack (ห้ามเปลี่ยนหรือเพิ่มไลบรารีโดยไม่ถามเจ้าของโปรเจกต์)
- **Frontend:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Framer Motion + Zustand (persist ลง localStorage)
- **กราฟ:** SVG เขียนเอง (`CumulativeBurdenChart`, `Pm25CalendarHeatmap`) — **ไม่ได้ใช้ Recharts** อย่าเพิ่มไลบรารีกราฟ เพราะจะทำให้ First Load JS โต
- **อื่นๆ:** lucide-react (ไอคอน), html-to-image (บันทึกโปสเตอร์), qrcode.react (QR LINE)
- **Backend:** Supabase (Postgres + RLS, Edge Functions Deno, Storage, Cron) · Zod ใช้ฝั่ง Edge Functions
- **ข้อมูลฝุ่น:** Open-Meteo (หลัก) + Air4Thai (fallback) · ไม่ใช้ Google Air Quality API
- **LINE:** LINE Messaging API (ไม่ใช่ LINE Notify) · **Hosting:** Vercel

## โครงสร้างไฟล์หลัก
| ส่วน | ไฟล์ |
|---|---|
| ตัวควบคุมลำดับหน้า (อ่าน `flowStep`) | `src/components/LungSimulatorApp.tsx` |
| หน้าเปิดเรื่อง (เทียบขนาดเส้นผม/เกสร/PM2.5) | `src/components/IntroStory.tsx` |
| ค้นหาพื้นที่ + ปูมฝุ่น scrollytelling | `src/components/ExploreExperience.tsx`, `LocationCombobox.tsx`, `Pm25CalendarHeatmap.tsx` |
| แบบประเมิน (wizard) + แถบ RR sticky | `src/components/QuestionsSimulator.tsx`, คำถาม `src/data/questionnaire-v1.1.ts`, ข้อความตอบกลับ `src/data/question-reactions.ts` |
| ผลลัพธ์ + โปสเตอร์ 4:5 | `src/components/ResultV11.tsx`, มาสคอต `LungMascot.tsx`, กราฟ `CumulativeBurdenChart.tsx` |
| สูตรความเสี่ยง (backend) | `supabase/functions/_shared/risk-engine.ts` |
| สูตรความเสี่ยง (frontend, ต้องตรงกับ backend) | `src/lib/local-calculator.ts`, `src/lib/exposure-model.ts` |
| ค่าสูตร / weights / ระดับความเสี่ยง | `src/config/*.config.ts` |
| state ทั้งแอป | `src/store/useLungSimulatorStore.ts` (key `podpai_assessment_state`, version 1, หมดอายุ 24 ชม.) |
| แสดง RR เป็น % (แสดงผลเท่านั้น) | `src/lib/rr-format.ts` |
| Edge Functions 8 ตัว | `supabase/functions/*` (air-quality, calculate-risk, daily-line-notify, health-profile, line-link, line-webhook, result-card, sessions) |

ลำดับ `flowStep`: `landing` (IntroStory → ExploreExperience) → `questions` → `result_v11` (ค่า `form`/`loading`/`simulation`/`share` เป็นของ v1.0 ยังต้องคงไว้)

## ดีไซน์: สไตล์ Boonmee Lab data storytelling
- พื้นหลังกระดาษ `#FAFAF9` (บางหน้ามีลายตาราง technical grid จางๆ) · สีหลัก `#0057E7` (ปุ่มหลัก, ไฮไลต์) · ฟอนต์ **Prompt** (ตั้งใน `src/app/layout.tsx`)
- สีระดับฝุ่น: ฟ้า `#2B6CB0`/`#90CDF4` (ดี) → ส้ม `#F6AD55`/`#DD6B20` → แดง `#C53030` (สูง)
- โทนภาษา: เพื่อนเล่าเรื่อง เป็นกันเอง ไม่ขู่ ประโยคสั้น อธิบายตัวเลขด้วยภาษาคนทั่วไป (เช่น "สูงขึ้น +10% (1.10 เท่า)")
- แตะเพื่อสลับดู ไม่ใช้ animation ที่ขยับเองพร่ำเพรื่อ · เคารพ `prefers-reduced-motion` · ปุ่มแตะได้อย่างน้อย 44px

## กฎเหล็ก (Guardrails)
1. **ห้ามแก้สูตรคำนวณใน `risk-engine.ts` โดยพลการ** — ค่าสูตร/weights อยู่ใน `src/config/*.config.ts` เท่านั้น ถือเป็น "draft รอผู้เชี่ยวชาญตรวจ"; ค่าใหม่ต้องติดป้าย `[WHO/อ้างอิง]` (มี citation) หรือ `[ENG-EST]`; เปลี่ยนผลลัพธ์ต้อง bump `formula_version` และต้องได้รับอนุญาตจากเจ้าของก่อน
2. **Contract test ต้องผ่านเสมอ** — `risk-engine.ts` ≡ `src/lib/local-calculator.ts`; แก้ฝั่งหนึ่งต้องแก้อีกฝั่ง ห้ามลบหรือผ่อน test
3. **ห้ามเปลี่ยนโครงสร้าง `flowStep` หรือ state ที่ persist ใน store** — ห้ามลบ/เปลี่ยนชื่อค่าใน `FlowStep` หรือ field ที่บันทึกลง localStorage เพราะข้อมูลที่ผู้ใช้เก่าบันทึกไว้จะเสีย; ถ้าจำเป็นจริงต้องเพิ่มแบบ additive พร้อม migrate และ bump `ASSESSMENT_STATE_VERSION`
4. **First Load JS หน้าแรก (`/`) ต้องเบา** — ราว 177 kB (ตอนนี้ 178 kB) ห้ามโตขึ้นอย่างมีนัย; ดูตัวเลขจาก `npm run build` ทุกครั้ง ห้ามเพิ่มไลบรารีหนัก
5. **Medical disclaimer ต้องแสดงเสมอ** ทุกหน้า/ทุก section ที่แสดงผลลัพธ์ (ใช้ `MedicalDisclaimer` หรือข้อความใน `src/lib/local-calculator.ts`)
6. **ภาษา**: ห้ามบอกว่าผลเป็น "การวินิจฉัย" หรือ "แม่นยำ 100%" (ใช้ได้เฉพาะในประโยคปฏิเสธของ disclaimer) — ใช้ "ค่าประมาณ", "แนวโน้มความเสี่ยง"; บุหรี่เทียบเท่า/อายุปอดจำลองต้องมี comment ว่าเป็นค่าเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์
7. **Dropdown/ปุ่มต้องกดได้บนเบราว์เซอร์ในแอป Instagram และ LINE บน iOS** — ห้ามใช้ `onBlur` ปิดรายการก่อน `onClick`; ใช้ `onMouseDown={e => e.preventDefault()}` บนรายการ, ปิดรายการด้วย `pointerdown` นอกกล่อง, ไฮไลต์ hover เฉพาะ `pointerType === 'mouse'`, รองรับ Enter/ปุ่มค้นหาบนคีย์บอร์ดมือถือ, และปิดรายการหลังเลือก (ดู `LocationCombobox.tsx`) ทดสอบที่จอ 375px ทุกครั้ง
8. **ข้อมูลสุขภาพ optional เสมอ** และห้าม log เป็น plain text ใน log/error ใดๆ
9. **DB migration แบบ additive เท่านั้น** — เพิ่มตาราง/คอลัมน์ nullable/index ได้; ห้าม DROP/RENAME/เปลี่ยน type ของ schema v1.0 (7 ตาราง)
10. **Security**: `line-webhook` ตรวจ `X-Line-Signature` บน raw body ก่อนทุกอย่าง; `daily-line-notify` ต้องมี `CRON_SECRET` (fail-closed)
11. **Production**: deploy Edge Functions / ตั้ง secrets / migration บน `dlyfltijfgpsxfwedsmh` เฉพาะเมื่อเจ้าของสั่ง
12. **Git**: แตก branch ใหม่จาก `main` ทุกงาน แล้วเปิด PR ให้เจ้าของ merge; ห้าม force push; ห้าม commit `.env.local`; push ตรงเข้า `main` เฉพาะเมื่อเจ้าของสั่งชัดเจน
13. ยังไม่ได้ตรวจสิทธิ์ Air4Thai เชิงพาณิชย์ — ห้ามสมมติว่าใช้ฟรีไม่จำกัด

## คำสั่งตรวจคุณภาพ (บน Windows ใช้ `npm.cmd` / `npx.cmd`)
```
npm install
npm run dev               # http://localhost:3000 (ไม่ตั้ง Supabase env = โหมด Preview ใช้ข้อมูลจำลอง)
npm run test:backend      # unit + contract + security tests (node --test) ตอนนี้ 88 ข้อ ต้องผ่านทั้งหมด
npx tsc --noEmit          # type check
npm run build             # production build + ดู First Load JS ของ /
```
Slash commands: `/verify` (รันทั้งหมดข้างบน) · `/deploy-fn` (deploy Edge Function + health check) · `/handover` (อัปเดต `active-sprint.md`)

## ยังไม่ตัดสินใจ (อย่า assume)
ที่ปรึกษาการแพทย์ · สิทธิ์ Air4Thai · โมเดลธุรกิจ · ค่า RR ของ v1.1 ยังเป็น draft
