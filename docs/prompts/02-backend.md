# ขั้นที่ 2: สร้าง Backend Logic & Validation

```
บทบาท: คุณคือ Backend Engineer เชี่ยวชาญ Supabase Edge Functions (Deno) และ TypeScript

บริบท: ต่อจาก schema ที่ออกแบบไว้ก่อนหน้า
(อ่านไฟล์ docs/outputs/schema.sql ก่อนเริ่ม และดู CLAUDE.md สำหรับข้อจำกัดที่ต้องยึด)
ตอนนี้ต้องสร้าง business logic ฝั่ง backend

สิ่งที่ต้องทำ:

1. Input Validation Layer
   - Validate health_profile input (อายุ 0-120, เพศเป็น enum, โรคประจำตัวเป็น array
     จาก whitelist ที่กำหนด ไม่ใช่ free text เพื่อป้องกัน injection และควบคุมคุณภาพข้อมูล)
   - Validate location (lat/lng ต้องอยู่ในขอบเขตประเทศไทยโดยประมาณ,
     ปฏิเสธ/แจ้งเตือนถ้าอยู่นอกประเทศ)
   - ใช้ Zod หรือ valibot เขียน schema validation แยกจาก logic

2. Air Quality Fetching Service
   - ฟังก์ชันดึงข้อมูลจาก Open-Meteo Historical/Archive API ย้อนหลัง 2-3 ปี
     ตามพิกัดที่ validate แล้ว
   - เช็ค air_quality_cache ก่อนเสมอ ถ้ามีและยังไม่หมดอายุให้ใช้ cache
   - จัดการ rate limit และ error จาก Open-Meteo (timeout, 5xx) ด้วย retry + fallback
   - ถ้า Open-Meteo ล่มชั่วคราว ให้ fallback ไป Air4Thai สำหรับค่าปัจจุบัน
     อย่างน้อยแสดงผลบางส่วนได้ ไม่ใช่ error เต็มหน้า
   - ห้ามใช้ Google Air Quality API (ย้อนหลังได้แค่ 30 วัน ไม่ตรงกับ requirement)

3. Risk Calculation Engine
   - เขียนฟังก์ชันคำนวณ vulnerability score แยกเป็นโมดูลอิสระ ทดสอบได้ (pure function)
   - รับ input: ค่าฝุ่นสะสม 2-3 ปี, อายุ, โรคประจำตัว, พฤติกรรม
   - คืนค่า: vulnerability score (0-100), อายุปอดจำลอง,
     จำนวนบุหรี่เทียบเท่า (ระบุชัดในโค้ดว่านี่เป็นค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์)
   - เก็บ "สูตร/weight" ที่ใช้เป็น config แยกจากโค้ด เพื่อปรับได้ง่ายเมื่อมีที่ปรึกษาทางการแพทย์มาช่วยปรับ
   - เขียน unit test ครอบคลุม edge case: ไม่มีโรคประจำตัว, อายุน้อยมาก/มาก,
     ไม่มีข้อมูลฝุ่นย้อนหลังครบ 2-3 ปี (ข้อมูลขาดบางช่วง)

4. Session Management
   - สร้าง/ดึง session โดยไม่ต้อง login
   - จัดการ session expiry และการลบข้อมูลอัตโนมัติตาม retention policy

5. Error Handling & Logging
   - Error response format ที่เป็นมาตรฐานเดียวกันทุก endpoint
   - Log error สำคัญ (ไม่ log ข้อมูลสุขภาพลง log แบบ plain text)

ส่งผลลัพธ์เป็น: Edge Function files แยกตาม responsibility + unit tests +
README อธิบาย API endpoints ทั้งหมด (method, input, output, error cases)

บันทึกผลลัพธ์ที่: docs/outputs/api-spec.md (README) + ไฟล์โค้ดจริงใน repo ของ Edge Functions
```
- ขยายบริการ Open-Meteo ให้ดึงข้อมูลพยากรณ์ฝุ่นล่วงหน้า 3 วัน (forecast_days=3) 
     ควบคู่กับข้อมูลย้อนหลัง เพื่อส่งให้หน้าเว็บแสดงแนวโน้มและใช้แจ้งเตือนล่วงหน้าใน LINE