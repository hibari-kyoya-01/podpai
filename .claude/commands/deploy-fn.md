---
description: Deploy Edge Functions ไป Supabase production แล้วเช็ก health (ต้องได้รับอนุมัติจากผู้ใช้ก่อน)
---

**ขั้นแรก: ถามผู้ใช้ให้ยืนยันก่อนเสมอ** ว่าจะ deploy function ไหน (ทั้งหมด หรือระบุชื่อ) ไป project `dlyfltijfgpsxfwedsmh` (production) — ถ้ายังไม่ได้รับคำยืนยันชัดเจน ห้ามรัน

หลังได้รับอนุมัติ:

1. รัน `/verify` ก่อน (test + tsc + build) — ถ้าล้ม ห้าม deploy
2. Deploy:
   `npx.cmd supabase functions deploy $ARGUMENTS --remote=dlyfltijfgpsxfwedsmh --use-api --yes`
   (ไม่ระบุชื่อ = ทุก function)
3. Health check ด้วย curl (URL: `https://dlyfltijfgpsxfwedsmh.supabase.co/functions/v1/<name>`):
   - `line-webhook` ส่ง POST พร้อม `X-Line-Signature` ปลอม → ต้องได้ **401**
   - `daily-line-notify` POST ไม่มี Authorization → ต้องได้ **401**
   - `line-link` POST ด้วย session ปลอม → ต้องได้ `SESSION_NOT_FOUND` (แปลว่า function บูตได้)
4. รายงานผลเป็นตาราง function | deploy | health | status code
ห้ามแสดงค่า secret ใดๆ ในผลลัพธ์
