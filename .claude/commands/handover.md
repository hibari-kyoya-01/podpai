---
description: สรุปสถานะงานลง .claude/memory/active-sprint.md เพื่อส่งต่อ session ถัดไป
---

อัปเดต `.claude/memory/active-sprint.md` ให้ตรงความจริง:

1. ดู `git log --oneline -10` และ `git status` เพื่อรู้ว่าอะไรเสร็จ/ค้าง
2. ติ๊ก `[x]` เฉพาะงานที่ทำเสร็จและตรวจแล้วจริง (ใส่ commit hash กำกับ) — ห้ามติ๊กโดยไม่มีหลักฐาน
3. ย้าย/เพิ่ม blocker และสิ่งที่รอผู้ใช้ตัดสินใจในหัวข้อ Notes / Blockers
4. อัปเดตวันที่ "อัปเดตล่าสุด" และ branch ปัจจุบัน
5. ถ้ามีสถาปัตยกรรม/สูตรเปลี่ยน ให้แก้ `architecture.md` หรือ `scientific-model.md` ด้วย
6. สรุปให้ผู้ใช้ 3-5 บรรทัด: เสร็จอะไร, ค้างอะไร, ขั้นต่อไปคืออะไร
ห้าม commit/push เองถ้าผู้ใช้ไม่ได้สั่ง

$ARGUMENTS
