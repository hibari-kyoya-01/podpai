# UI Design System, Anti-Slop Rules & Motion Spec

> ใช้ไฟล์นี้ควบคู่กับภาพ Layout Reference ใน `docs/design/ui-reference/` เพื่อยกระดับหน้าตาแอปให้พ้นจากความ Generic (AI Slop) และสร้าง Micro-interactions ที่สื่ออารมณ์ได้จริง

---

## 1. Context & Target User
* **Context:** เว็บแอป "ปอดจำลอง (Lung Simulator)" แปลงข้อมูลค่าฝุ่น PM2.5 ย้อนหลัง 3 ปี ให้กลายเป็นภาพจำลองผลกระทบต่อปอดรายบุคคล และสร้างการ์ดแชร์บนโซเชียล[cite: 1, 11]
* **Target User:** คนไทยอายุ 18–45 ปี ที่ใช้ชีวิตในเมืองและต่างจังหวัด ใช้งานผ่านมือถือเป็นหลัก คุ้นเคยกับแอปสุขภาพสมัยใหม่และชอบแชร์ Infographic ลง IG Story[cite: 1, 4]

## 2. Design Direction (Anti-Slop Aesthetic)
* **Visual Style:** **Editorial Civic-Health & Biometric UI** — ผสมความสะอาดน่าเชื่อถือแบบคลินิกยุคใหม่ เข้ากับ Data Visualization ที่สื่ออารมณ์ชัดเจน (ไม่ใช้ดีไซน์แบบ SaaS Dashboard ทั่วไป)
* **Anti-Slop Rules (แก้จุดอ่อนจาก Prototype เดิม):**
  1. **ห้ามใช้ไอคอนซ้ำกันในตัวเลือก:** ทุกตัวเลือกในฟอร์ม (เช่น สถานะการสูบบุหรี่, การป้องกันตัว) ต้องใช้ไอคอนที่สื่อความหมายตรงกับตัวเลือกนั้นจริงๆ[cite: 10]
  2. **ภาพปอดต้องมีมิติ:** ห้ามใช้ SVG รูปทรงแบนทื่อๆ ให้สร้างเป็น Multi-layered SVG/Lottie ที่เห็นโครงสร้างหลอดลม (Bronchi) เงาไล่ระดับ (Inner Glow/Gradient) และอนุภาคฝุ่น PM2.5 ลอยเข้าสู่ปอดตามระดับความเสี่ยง[cite: 8, 9, 11]
  3. **Result Card สไตล์นิตยสาร/Infographic:** ใช้การจัดวางตัวเลขขนาดใหญ่ตัดกับพื้นหลัง Dark Mesh Gradient (`#090D16` ผสมแสงเรืองสีตามระดับความเสี่ยง) มีเส้นแบ่งกริดบางๆ (Hairline borders `1px solid rgba(255,255,255,0.12)`) เพื่อให้ดูพรีเมียมน่าแชร์[cite: 8]

## 3. Layout & Design System
* **Layout Structure:** Mobile-first Single Column (`max-width: 430px` จัดกึ่งกลางบนจอ Desktop), Bottom-heavy thumb zone สำหรับปุ่มกดหลัก[cite: 4, 9, 10]
* **Typography:**
  * Display / ตัวเลขสถิติสำคัญ: `IBM Plex Sans Thai` (Bold/SemiBold, `tabular-nums` เพื่อให้ตัวเลขไม่กระโดดเวลาเลื่อน Slider)
  * Body / คำอธิบาย: `Noto Sans Thai` หรือ `IBM Plex Sans Thai` (Regular, line-height `1.6`)
* **Color Palette:**
  * Surface Light: `#F8FAFC` (พื้นหลังหลัก), `#FFFFFF` (การ์ด)
  * Primary Action: `#0F766E` (Deep Teal) และ `#06C755` (LINE Official Green)[cite: 8, 9, 11]
  * Risk Tokens: Low `#10B981` | Moderate `#F59E0B` | High `#F97316` | Critical `#EF4444`[cite: 1, 8, 9]
* **Spacing & Radius:**
  * Card Padding: `20px`, Section Gap: `16px`
  * Border Radius: Cards `20px`, Buttons/Inputs `14px`, Badges `9999px` (Pill)

## 4. Interaction & Animation Spec (ใช้ Framer Motion + CSS/SVG)
1. **Breathing Lung Simulation (หัวใจหลัก):**
   * ปอดขยาย-ยุบตัวเป็นจังหวะต่อเนื่อง (`scale: [1, 1.05, 1]`) โดยความเร็วแปรผันตามระดับความเสี่ยง (`low`: 4 วินาที/รอบ, `critical`: 1.8 วินาที/รอบ แบบหายใจหอบสั้น)[cite: 9, 11]
   * มีอนุภาคฝุ่น (`PM2.5 Particles`) ลอยจากด้านบนเข้าสู่หลอดลม ความหนาแน่นของฝุ่นแปรผันตามค่าฝุ่นในพื้นที่
2. **Interactive 3-Year Time-Lapse Slider:**
   * เมื่อผู้ใช้ลาก Slider จาก `ปัจจุบัน` ไป `อีก 3 ปีข้างหน้า` สีของเนื้อปอดและแสง Glow รอบปอดต้องค่อยๆ เปลี่ยนสี (Smooth Color Transition) พร้อมตัวเลข **อายุปอดจำลอง** และ **จำนวนมวนบุหรี่** ที่วิ่งนับขึ้นแบบ Animated Counter[cite: 9]
3. **Form Step Transitions:**
   * เปลี่ยนคำถามแต่ละขั้นด้วย Horizontal Slide + Fade (`x: 20 -> 0`, `opacity: 0 -> 1`, `duration: 0.25s`) พร้อม Spring physics เวลาแตะเลือกการ์ดคำตอบ (`whileTap={{ scale: 0.98 }}`)[cite: 10]
4. **Result Card Tilt & Shimmer:**
   * หน้าพรีวิวการ์ดแชร์ มีเอฟเฟกต์แสงสะท้อนเบาๆ (Subtle Shimmer) และสลับขนาด `1:1` กับ `9:16` ด้วย `layoutId` transition ที่ลื่นไหล[cite: 8]

## 5. Execution & Self-Critique Workflow (รันในขั้นที่ 3)
* **Phase 1–3 (Structure & Tokens):** ยึด Layout จากภาพใน `docs/design/ui-reference/` และตั้งค่า Tailwind theme ตาม Design System ด้านบนก่อน[cite: 4, 8, 9, 10, 11]
* **Phase 4 (Motion & Visual Polish):** ประกอบ Framer Motion และ Multi-layered SVG/Lottie ปอดจำลองตามสเปกข้อ 4
* **Phase 5 (Self-Critique):** ก่อนส่งมอบโค้ด ให้ตรวจสอบตัวเอง 3 ข้อ: (1) ตัวเลขบน Result Card อ่านชัดบนจอมือถือหรือไม่ (2) Animation หน่วงเครื่องบนมือถือรุ่นเก่าหรือไม่ (3) Medical Disclaimer แสดงครบทุกหน้าผลลัพธ์หรือไม่[cite: 1, 4]

## 6. Constraints (สิ่งที่ห้ามทำ)
* **ห้ามใช้ Generic Placeholder Icons** ซ้ำกันในรายการตัวเลือก[cite: 10]
* **ห้ามใส่ Animation หนักเกินไป** จนกระทบการโหลดบนเน็ตมือถือช้า (จำกัดเฉพาะ GPU-accelerated properties เช่น `transform` และ `opacity`)[cite: 1, 4]
* **ห้ามตัด Medical Disclaimer ออก** เพื่อความสวยงามของหน้าจอ[cite: 1, 4]