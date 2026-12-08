# ขั้นที่ 5: ทดสอบ Edge Cases และเตรียม Deploy

```
บทบาท: คุณคือ QA Engineer + DevOps Engineer

บริบท: ระบบพัฒนาเสร็จครบทุกส่วนแล้ว (ขั้นที่ 1-4 ทั้งหมดอยู่ใน repo แล้ว)
ต้องทดสอบให้ครอบคลุมก่อน deploy จริงสู่สาธารณะ

สิ่งที่ต้องทำ:

1. Edge Case Testing — ระบุ test case และเขียน test สำหรับ:
   - ผู้ใช้ปฏิเสธ location permission ทุกขั้นตอน
   - พิกัดที่อยู่นอกประเทศไทย หรือพิกัดกลางทะเล/ไม่มีสถานีตรวจวัดใกล้เคียง
   - Open-Meteo/Air4Thai ตอบช้าหรือ down ระหว่างใช้งาน
   - ข้อมูลฝุ่นย้อนหลังไม่ครบ 2-3 ปี (พื้นที่ใหม่ หรือช่วงที่ API ไม่มีข้อมูล)
   - ผู้ใช้กรอกข้อมูลสุขภาพไม่ครบ (เพราะเป็น optional)
   - ผู้ใช้เปิดเว็บซ้ำหลายครั้งในเวลาใกล้กัน (ป้องกัน spam การคำนวณ/เรียก API)
   - LINE webhook ได้รับ code ที่หมดอายุหรือใช้ซ้ำ
   - การ์ดแชร์ถูกเปิดจากอุปกรณ์ที่ไม่รองรับ (เบราว์เซอร์เก่า, in-app browser ของ IG/FB)
   - โหลดพร้อมกันจำนวนมาก (traffic spike ช่วงที่ค่าฝุ่นขึ้นสูงทั่วประเทศ)

2. Security Review
   - ตรวจ RLS policies ว่าไม่มีช่องให้เห็นข้อมูลของ session อื่น
   - ตรวจว่า input ทุกจุดถูก validate/sanitize ทั้ง frontend และ backend
   - ตรวจว่าไม่มีข้อมูลสุขภาพหลุดไปใน log, error message, หรือ URL

3. Performance Testing
   - ทดสอบเวลาโหลดหน้าแรกบนเน็ตมือถือจำลองความเร็วต่ำ (3G/4G throttle)
   - ทดสอบขนาดไฟล์ Lottie/ภาพว่าโหลดเร็วพอ

4. Pre-Deploy Checklist
   - Medical disclaimer อยู่ครบทุกหน้าที่ควรมี
   - Privacy policy และ consent flow ทำงานถูกต้อง
   - Environment variables production ตั้งค่าครบและไม่หลุดไปใน client bundle
   - Monitoring/alerting เบื้องต้น (error tracking เช่น Sentry) เชื่อมต่อแล้ว
   - Backup/rollback plan ถ้า deploy แล้วมีปัญหา

5. Deployment
   - เตรียมขั้นตอน deploy Next.js บน Vercel + เชื่อม Supabase production
   - ตั้งค่า domain, SSL, และ rate limiting ระดับ Vercel/Cloudflare ถ้าจำเป็น

ส่งผลลัพธ์เป็น: Test suite ครอบคลุม edge case ข้างต้น + security/performance checklist
ที่ทำเครื่องหมายแล้ว + ขั้นตอน deploy แบบ step-by-step

บันทึกผลลัพธ์ที่: ไฟล์ test จริงใน repo + docs/outputs/deploy-checklist.md
```
