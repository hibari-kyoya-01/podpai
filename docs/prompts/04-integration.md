# ขั้นที่ 4: เชื่อมต่อ Frontend กับ Backend และจัดเก็บไฟล์/แคช

```
บทบาท: คุณคือ Full-stack Engineer เชี่ยวชาญการเชื่อมต่อระบบและ caching strategy

บริบท: มี Frontend components (ขั้นที่ 3, อยู่ใน src/components/) และ Backend API
(ขั้นที่ 2, อ่าน docs/outputs/api-spec.md) แล้ว ต้องเชื่อมสองฝั่งเข้าด้วยกัน
พร้อมจัดการไฟล์รูปภาพและแคช

สิ่งที่ต้องทำ:

1. API Integration Layer
   - สร้าง typed API client (fetch wrapper) ที่ frontend เรียกใช้
     พร้อม error handling ที่แปลง error จาก backend เป็นข้อความที่ผู้ใช้เข้าใจง่าย
   - จัดการ loading state ระหว่างรอผลคำนวณที่อาจใช้เวลาหลายวินาที (progress indicator ที่สมจริง)

2. Image/Card Generation & Storage
   - ใช้ @vercel/og หรือ html-to-image สร้าง Result Card เป็นภาพ
   - เก็บภาพที่สร้างแล้วใน Supabase Storage (ไม่ใช่สร้างใหม่ทุกครั้งที่ขอดู)
   - ตั้งชื่อไฟล์แบบที่คาดเดาไม่ได้ (ไม่ใช้ session_id ตรงๆ ในชื่อไฟล์หรือ URL สาธารณะ
     เพื่อป้องกันคนอื่นเดา URL เข้าถึงผลลัพธ์คนอื่น)
   - ตั้ง expiry สำหรับภาพที่ไม่มีคนเข้าถึงนาน (ลด storage cost)

3. Caching Strategy
   - Cache ผล Open-Meteo ระดับ backend ตามที่ออกแบบใน schema (TTL ตามความเหมาะสม
     ข้อมูลย้อนหลังไม่เปลี่ยน ใช้ cache นานได้ แต่ข้อมูลวันนี้ควร refresh บ่อยกว่า)
   - Cache ผลการคำนวณ risk score ถ้า input เดิมและข้อมูลฝุ่นไม่เปลี่ยน
   - ใช้ Next.js caching (ISR หรือ route segment config) สำหรับหน้าที่เนื้อหาไม่เปลี่ยนบ่อย

4. LINE Webhook Integration
   - สร้าง endpoint รับ webhook จาก LINE Messaging API
   - จับคู่ unique code กับ session_id ตาม flow ที่ออกแบบไว้
   - ทดสอบ flow เต็ม: เว็บ -> กดปุ่ม -> เปิด LINE -> ส่งโค้ด -> webhook จับคู่ ->
     บอทตอบกลับยืนยัน

5. Environment & Secrets Management
   - จัดการ API keys (Open-Meteo ถ้าต้องมี, LINE Channel Secret/Access Token,
     Supabase service key) ผ่าน environment variables ไม่ hardcode
   - แยก config dev/staging/production
   - ออกแบบ LINE Flex Message แจ้งเตือนรายวัน (แสดงค่าฝุ่นวันนี้, แนวโน้มพรุ่งนี้, 
     คำแนะนำตามระดับความเสี่ยง และปุ่มลิงก์กลับเข้าเว็บ)
   - สร้าง Chatbot Q&A Flow แบบ Hybrid:
     1) ดักจับคำสำคัญอาการฉุกเฉิน (หายใจไม่ออก, แน่นหน้าอก, ไอเป็นเลือด) เพื่อแนะนำให้พบแพทย์/โทร 1669 ทันที
     2) รองรับ Quick Reply หัวข้อการป้องกันตัว (เลือกหน้ากาก, ล้างจมูก, ออกกำลังกายกลางแจ้ง)
     3) หากใช้ LLM ตอบคำถามทั่วไป ต้องบังคับ System Prompt ห้ามวินิจฉัยโรค ห้ามสั่งยา และแนบ Medical Disclaimer ทุกครั้ง

ส่งผลลัพธ์เป็น: Integration code + diagram อธิบาย data flow ทั้งระบบ (text-based ก็ได้) +
รายการ environment variables ที่ต้องตั้งค่า

บันทึกผลลัพธ์ที่: ไฟล์โค้ดจริงใน repo + docs/outputs/env-vars.md (รายการ env ที่ต้องตั้งค่า
ไม่ใส่ค่าจริง) + .env.example ที่ root ของ repo
```
