---
description: รัน Contract Test + Unit Test + Type check + Build แล้วสรุปผล
---

รันการตรวจทั้งหมดของ podpai ตามลำดับ หยุดรายงานทันทีถ้าขั้นใดล้ม (อย่าแก้โค้ดเองโดยไม่บอก):

1. `npm.cmd run test:backend` — unit + contract (`risk-engine.ts` ≡ `local-calculator.ts`) + security tests
2. `npx.cmd tsc --noEmit` — type check ทั้งโปรเจกต์
3. `npm.cmd run build` — Next.js production build

ถ้ามี Deno ในเครื่อง ให้รันเพิ่ม: `deno test supabase/functions/_shared/` (ถ้าไม่มี ให้บอกว่าข้าม)

สรุปผลเป็นตาราง: ขั้น | ผ่าน/ล้ม | จำนวน test | เวลา
ถ้าล้ม: แสดง error ที่เกี่ยวข้อง (ตัดให้สั้น) + ไฟล์:บรรทัด + สาเหตุที่น่าจะเป็น
ห้ามลบหรือผ่อน test เพื่อให้ผ่าน (กฎเหล็กข้อ 2 ใน CLAUDE.md)

$ARGUMENTS
