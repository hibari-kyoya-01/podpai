# Scientific Model — ปอดภัย

> สถานะ: **draft รอตรวจ** — ยังไม่มีที่ปรึกษาการแพทย์/ระบาดวิทยา
> ผลลัพธ์ทุกตัวเป็น "ค่าประมาณ" / "แนวโน้มความเสี่ยง" ห้ามใช้คำว่า "วินิจฉัย" หรือ "แม่นยำ 100%"

## กฎการแยกประเภทตัวเลข (บังคับ)
ทุกค่าใน config ต้องติดป้ายอย่างใดอย่างหนึ่ง:
- **[WHO/อ้างอิง]** — ค่าที่มาจากแหล่งอ้างอิงจริง ต้องมี citation (ชื่อเอกสาร + ปี) ใน comment
- **[ENG-EST]** — ค่าประมาณเชิงวิศวกรรม/เปรียบเทียบที่ทีมตั้งเอง ต้อง comment ว่า "ไม่ใช่ข้อเท็จจริงทางการแพทย์"
ห้ามปนสองประเภทในค่าเดียวกัน และ UI ต้องแสดงแยกกัน

## v0.1.0-draft (ใช้งานอยู่ — `src/config/risk-weights.config.ts`)
| พารามิเตอร์ | ค่า | ประเภท |
|---|---|---|
| lookbackDays | 1095 (3 ปี) | ENG-EST |
| cigarette equivalent | 22 µg/m³ ต่อ 1 มวน/วัน | ENG-EST (เปรียบเทียบ, ไม่ใช่ข้อเท็จจริงทางการแพทย์) |
| envSaturation | 50 µg/m³ | ENG-EST |
| maxEnv / maxPersonal | 60 / 40 คะแนน | ENG-EST |
| maxExtraLungYears | 12 ปี | ENG-EST (อายุปอดจำลอง) |
| defaultAge | 30 | ENG-EST |
| outdoorMultiplier | 0.65 / 0.85 / 1.15 / 1.40 | ENG-EST |
| protectionReduction | N95 0.35 · surgical 0.15 · เครื่องฟอกบ้าน 0.20 · ที่ทำงาน 0.10 · cap 0.60 | ENG-EST |
| conditionBonus | rhinitis 8 · asthma 15 · COPD 25 · cardio 15 | ENG-EST |
| smokingBonus | 0 / 5 / 10 / 15 / 25 | ENG-EST |
| ageBonus | <15 ปี +8 · ≥60 ปี +12 | ENG-EST |
| riskLevelThresholds | 25 / 50 / 75 → low/moderate/high/critical | ENG-EST |
| alert threshold | low,moderate 37.5 · high,critical 25 µg/m³ (allowed 25/37.5/50) | ENG-EST (อิง Thai AQI band แต่ยังไม่ verify) |

Spec v0.1 ฉบับเต็ม (enum คำถามปัจจุบัน): `docs/design/risk-model-spec.md`
Engine: `supabase/functions/_shared/risk-engine.ts` (server) ≡ `src/lib/local-calculator.ts` (client) — ล็อกด้วย `tests/backend/risk-contract.test.ts`

## v1.1 spec (Phase 2 — ยังไม่เริ่ม, ค่าทั้งหมด TBD)
1. **แบบสอบถาม 18 ข้อ แบ่ง 2 รอบ**
   - รอบ 1: ข้อมูลพื้นฐาน/พฤติกรรม (ตอบได้เร็ว ไม่มีข้อมูลสุขภาพบังคับ)
   - รอบ 2: ข้อมูลสุขภาพเชิงลึก — **optional ทั้งหมด** ข้ามได้แล้วยังได้ผล
   - รายการคำถามจริง: TBD (ยังไม่มีเอกสาร spec ใน repo — ต้องขอจากผู้ใช้)
2. **สูตร Relative Risk (RR)** — `RR_total = Π RR_i` หรือ log-linear ต่อ µg/m³ (รูปแบบ TBD)
   - ค่า RR ต่อ 10 µg/m³ PM2.5: **TBD — ห้ามเดา ต้องมี citation ก่อนใส่**
   - เก็บค่าใน config ใหม่ (เช่น `src/config/risk-model-v1.1.config.ts`) พร้อมป้าย WHO/ENG-EST
   - `formula_version` ใหม่ใน `risk_results` (additive — v0.1.0 ยังต้องคำนวณได้)
3. **กราฟสะสมถึงอายุ 78 ปี** — projection exposure สะสมจากอายุปัจจุบัน→78 (ENG-EST, ต้องติดป้ายบนกราฟ)
   - ที่มาของเลข 78: TBD (อายุคาดเฉลี่ย? ต้องระบุแหล่ง)
4. **Heatmap 365 วัน** — ค่า PM2.5 รายวันย้อนหลัง 1 ปีของพื้นที่ (ข้อมูลจริงจาก Open-Meteo, ไม่ใช่ค่าประมาณ) สีตาม `color-risk-levels`
5. **แยก WHO reference vs engineering estimate** ใน UI และ config (ดูกฎด้านบน)
   - WHO AQG 2021: PM2.5 annual 5 µg/m³, 24-hr 15 µg/m³ — ใส่เป็น [WHO/อ้างอิง] พร้อม citation เมื่อเริ่มทำ

## ข้อห้าม
- ห้าม hardcode weights ใน logic
- ห้ามเปลี่ยนผล v0.1.0 โดยไม่ bump `formula_version`
- ทุกหน้าที่มีผลลัพธ์ต้องมี medical disclaimer
