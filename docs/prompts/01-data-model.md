# ขั้นที่ 1: ออกแบบ Data Model & Database Schema

```
บทบาท: คุณคือ Backend Architect ที่เชี่ยวชาญ PostgreSQL และ Supabase

บริบทโปรเจกต์: เว็บแอป "ปอดจำลอง" (Lung Simulator) สำหรับสร้าง awareness เรื่องฝุ่น PM2.5 ในไทย
ผู้ใช้กรอกข้อมูลสุขภาพ+พฤติกรรม เลือกพิกัด/เขต ระบบดึงค่าฝุ่นย้อนหลัง 2-3 ปีจาก Open-Meteo
มาคำนวณคะแนนความเปราะบางของปอด แสดงผลเป็นภาพปอดจำลอง สร้าง Result Card แชร์ได้
และเชื่อมต่อ LINE OA เพื่อแจ้งเตือนรายวัน

(ดูสถาปัตยกรรมเต็มใน ../../CLAUDE.md ก่อนเริ่ม)

สิ่งที่ต้องทำ: ออกแบบ Database Schema สำหรับ Supabase (PostgreSQL) ให้ครอบคลุม:

1. ตาราง user_sessions - เก็บ session ชั่วคราว (ไม่บังคับ login)
   พร้อม session_id (UUID), สร้างตอนไหน, หมดอายุเมื่อไหร่
2. ตาราง health_profiles - อายุ, เพศ, โรคประจำตัว (array), พฤติกรรมสูบบุหรี่,
   ชั่วโมงอยู่กลางแจ้ง/วัน, ประเภทหน้ากาก/เครื่องฟอกที่ใช้ — ผูกกับ session_id
   *ข้อมูลสุขภาพต้องเก็บแบบ anonymized ไม่บังคับ ให้ระบุ field ไหน nullable ได้บ้าง*
3. ตาราง locations - พิกัด lat/lng, ชื่อเขต/จังหวัด, ผูกกับ session_id,
   รองรับผู้ใช้ปักหมุดได้หลายที่ (บ้าน/ที่ทำงาน)
4. ตาราง air_quality_cache - cache ผลจาก Open-Meteo ตาม (lat, lng ปัดเศษ, วันที่)
   เพื่อลด API call ซ้ำ กำหนด TTL/invalidation strategy
5. ตาราง risk_results - ผลการคำนวณ (vulnerability score, อายุปอดจำลอง,
   จำนวนบุหรี่เทียบเท่า) ผูกกับ session_id, เก็บ timestamp และ version ของสูตรคำนวณที่ใช้
   (เผื่อปรับสูตรภายหลังแล้วต้องรู้ว่าผลเก่าคำนวณด้วยสูตรไหน)
6. ตาราง line_links - จับคู่ session_id กับ LINE user_id ผ่าน unique link code,
   สถานะ (pending/linked/expired)
7. ตาราง notification_logs - ประวัติการส่งแจ้งเตือนแต่ละครั้ง เพื่อ debug และไม่ส่งซ้ำ

ข้อกำหนดเพิ่มเติม:
- ใช้ Row Level Security (RLS) ของ Supabase เหมาะสมกับงานที่ไม่บังคับ login
- ระบุ index ที่จำเป็นสำหรับ query ที่ใช้บ่อย (ค้นหาตาม session_id, ตาม location ล่าสุด)
- เขียนเป็น SQL migration file พร้อม comment อธิบายแต่ละตาราง
- เสนอ data retention policy สำหรับข้อมูลสุขภาพ (ควรลบอัตโนมัติหลังกี่วัน)
- ชี้จุดที่อาจขัดกับ PDPA และเสนอทางแก้ในระดับ schema (เช่น field ไหนควร encrypt)

ส่งผลลัพธ์เป็น: ไฟล์ SQL migration + คำอธิบายสั้นๆ ว่าทำไมออกแบบแบบนี้

บันทึกผลลัพธ์ที่: docs/outputs/schema.sql
```
