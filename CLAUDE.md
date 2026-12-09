# ปอดภัย (podpai) — กฎเหล็กของโปรเจกต์

เว็บแอป awareness ฝุ่น PM2.5 ทั่วประเทศไทย: กรอกพฤติกรรม/สุขภาพ (optional) + เลือกพื้นที่ → ดึง PM2.5 ย้อนหลัง → คะแนนแนวโน้มความเสี่ยง → ภาพปอดจำลอง + Result Card + แจ้งเตือน LINE OA
ต้องใช้งานได้บนเน็ตมือถือช้า

## อ่านก่อนเริ่มงานทุกครั้ง
- `.claude/memory/architecture.md` — Supabase `dlyfltijfgpsxfwedsmh`, 7 ตาราง, 8 Edge Functions, LINE OA
- `.claude/memory/scientific-model.md` — สูตร v0.1.0-draft + spec v1.1 (ค่า TBD)
- `.claude/memory/active-sprint.md` — เฟสปัจจุบัน / blocker
- เอกสารเดิมฉบับเต็ม: `docs/CLAUDE.v1.0-full.md` · API: `docs/outputs/api-spec.md` · schema: `docs/outputs/schema.sql`

## Tech stack (ห้ามเปลี่ยนโดยไม่ถาม)
Next.js 15 + React 19 + Tailwind v4 + Zustand · Supabase (Postgres + Edge Functions Deno + Storage + Cron) · Zod
Open-Meteo (หลัก) + Air4Thai (fallback) · LINE Messaging API (ไม่ใช่ LINE Notify) · ไม่ใช้ Google Air Quality API

## กฎเหล็ก
1. **DB migration แบบ additive เท่านั้น** — เพิ่มตาราง/คอลัมน์ nullable/index ได้; ห้าม DROP/RENAME/เปลี่ยน type ของ schema v1.0 (7 ตาราง) ห้ามทำให้ client v1.0 พัง
2. **Contract test ต้องผ่านเสมอ** — `_shared/risk-engine.ts` ≡ `src/lib/local-calculator.ts`; แก้ engine ฝั่งหนึ่งต้องแก้อีกฝั่ง ห้ามลบ/ผ่อน test
3. **สูตร/weights อยู่ใน `src/config/*.config.ts` เท่านั้น** — ถือเป็น "draft รอตรวจ"; ค่าใหม่ต้องติดป้าย `[WHO/อ้างอิง]` (มี citation) หรือ `[ENG-EST]`; เปลี่ยนผลต้อง bump `formula_version`
4. **ภาษา**: ห้ามใช้ "วินิจฉัย", "แม่นยำ 100%" — ใช้ "ค่าประมาณ", "แนวโน้มความเสี่ยง"; บุหรี่เทียบเท่า/อายุปอดจำลองต้อง comment ว่าเป็นค่าเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์
5. **ข้อมูลสุขภาพ optional เสมอ** และห้าม log เป็น plain text ใน log/error ใดๆ
6. **Medical disclaimer** ทุกหน้า/ทุก section ที่แสดงผลลัพธ์
7. **Security**: `line-webhook` ตรวจ X-Line-Signature บน raw body ก่อนทุกอย่าง; `daily-line-notify` ต้อง CRON_SECRET (fail-closed)
8. **Git**: ทำงานบน `feat/v1.1-scrollytelling`; ห้าม push ขึ้น `main`; ห้าม force push; ห้าม commit `.env.local`
9. **Production**: deploy Edge Functions / ตั้ง secrets / migration บน `dlyfltijfgpsxfwedsmh` เฉพาะเมื่อผู้ใช้สั่ง
10. ยังไม่ตรวจสิทธิ์ Air4Thai เชิงพาณิชย์ — ห้ามสมมติว่าใช้ฟรีไม่จำกัด

## คำสั่งทดสอบ (Windows: ใช้ `.cmd`)
```
npm.cmd run test:backend      # unit + contract + security tests (node --test)
npx.cmd tsc --noEmit          # type check
npm.cmd run build             # Next.js production build
```
Slash commands: `/verify` (ทั้งหมดข้างบน) · `/deploy-fn` (deploy + health check) · `/handover` (อัปเดต active-sprint.md)

## ยังไม่ตัดสินใจ (อย่า assume)
ที่ปรึกษาการแพทย์ · สิทธิ์ Air4Thai · โมเดลธุรกิจ · รายการคำถาม 18 ข้อ + ค่า RR ของ v1.1
