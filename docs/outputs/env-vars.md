# Environment Variables & Integration Data Flow — ปอดภัย (Lung Simulator)

> **อ้างอิง:** `CLAUDE.md`, `docs/prompts/04-integration.md`
> **คำเตือน:** เอกสารนี้ระบุเฉพาะรายชื่อตัวแปรและหน้าที่ ห้ามใส่ค่าจริงลงใน Git

---

## 1. รายการ Environment Variables

### 1.1 Frontend (Next.js / Vercel)
| Variable | Scope | จำเป็น | คำอธิบาย |
| :--- | :--- | :---: | :--- |
| `NEXT_PUBLIC_APP_ENV` | Client/Server | แนะนำ | ระบุสภาพแวดล้อม (`development` / `staging` / `production`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Client/Server | ใช่ | URL ของโปรเจกต์ Supabase (ถ้าไม่ตั้งค่า Frontend จะทำงานในโหมด Preview บนอุปกรณ์) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client/Server | ใช่ | Anon key สำหรับเรียก Supabase Edge Functions ผ่าน API gateway |
| `NEXT_PUBLIC_LINE_BOT_ID` | Client | **จำเป็น** สำหรับปุ่ม/QR แอดไลน์ | Basic ID ของ LINE OA รูปแบบ `@xxxxxxx` ใช้สร้างลิงก์ `https://line.me/R/ti/p/@xxxxxxx` และ QR Code บนหน้าแรก/หน้าผลลัพธ์ |
| `NEXT_PUBLIC_LINE_OA_BASIC_ID` | Client | ทางเลือก (ชื่อเดิม) | Basic ID ของ LINE OA (เช่น `@podpai`) ใช้แทนเมื่อไม่ได้ตั้ง `NEXT_PUBLIC_LINE_BOT_ID` |

### 1.2 Backend (Supabase Edge Functions Secrets)
ตั้งค่าผ่าน `supabase secrets set ...` (ห้ามตั้งชื่อขึ้นต้นด้วย `NEXT_PUBLIC_`)

| Variable | Scope | จำเป็น | คำอธิบาย |
| :--- | :--- | :---: | :--- |
| `SUPABASE_URL` | Edge Functions | ใช่ | URL ของโปรเจกต์ Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions | ใช่ | Service Role Key สำหรับอ่าน/เขียนตารางที่มี RLS |
| `LINE_OA_BASIC_ID` | `line-link` | แนะนำ | LINE OA Basic ID สำหรับสร้าง `deep_link_url` |
| `LINE_CHANNEL_SECRET` | `line-webhook` | ใช่ | ใช้ตรวจ `X-Line-Signature` (HMAC-SHA256) |
| `LINE_CHANNEL_ACCESS_TOKEN` | `line-webhook`, `daily-line-notify` | ใช่ | ใช้ตอบกลับ Webhook และส่ง Push Flex Message รายวัน |
| `LINE_ID_ENCRYPTION_KEY` | `line-webhook`, `daily-line-notify` | ใช่ | คีย์สำหรับเข้ารหัส/ถอดรหัส `line_user_id` ด้วย AES-GCM |
| `LINE_ID_HASH_SALT` | `line-webhook` | ใช่ | Salt สำหรับสร้าง `line_user_id_hash` (SHA-256) |
| `CRON_SECRET` | `daily-line-notify` | ใช่ | Bearer token ป้องกันไม่ให้บุคคลภายนอกสั่งรัน Cron Job |

---

## 2. การแยก Config: Dev / Staging / Production

1. **Development (`.env.local` + Local Supabase / Staging project):**
   - ใช้ LINE Messaging API Channel แยกสำหรับทดสอบ (Sandbox OA)
   - ใช้ `LINE_ID_HASH_SALT` และ `LINE_ID_ENCRYPTION_KEY` ชุด dev แยกจาก production
2. **Staging (Vercel Preview + Supabase Staging):**
   - ตั้งค่าใน Vercel Environment = `Preview`
   - ตั้ง `NEXT_PUBLIC_APP_ENV=staging`
3. **Production (Vercel Production + Supabase Production):**
   - ตั้งค่าใน Vercel Environment = `Production` และ Supabase Production Secrets
   - เปิด Bucket `result-cards` แบบ **Private** ใน Supabase Storage (เข้าถึงผ่าน Signed URL อายุ 7 วันเท่านั้น)

---

## 3. Data Flow ทั้งระบบ (Integration Overview)

```text
[Browser: Next.js + Zustand]
   │  (เก็บเฉพาะ session_id ใน sessionStorage)
   ├── 1. POST /sessions ──────────────────────────► [Edge: sessions] ──► (user_sessions)
   ├── 2. PUT /health-profile ─────────────────────► [Edge: health-profile] ──► (health_profiles)
   ├── 3. POST /calculate-risk ────────────────────► [Edge: calculate-risk]
   │                                                    ├─ Cache check ──► (air_quality_cache)
   │                                                    ├─ Miss ─────────► Open-Meteo (3yr + forecast_days=3)
   │                                                    ├─ Fallback ─────► Air4Thai (realtime)
   │                                                    ├─ Pure Calc ────► risk-engine.ts
   │                                                    └─ Save/Cache ───► (risk_results)
   ├── 4. POST /result-card (PNG base64) ──────────► [Edge: result-card]
   │                                                    ├─ Random path ─► Storage (result-cards bucket)
   │                                                    └─ Signed URL ──► Client Download
   └── 5. POST /line-link ─────────────────────────► [Edge: line-link] ──► (line_links: pending)
                                                            │
[LINE App] ──(ส่ง LINK:CODE / ถาม Q&A / Red-flag)──────────▼
                                                    [Edge: line-webhook]
                                                        ├─ Verify X-Line-Signature
                                                        ├─ Pair code -> encrypt & hash line_user_id
                                                        └─ Hybrid Q&A + Red-flag 1669 + Quick Reply

[Supabase Cron 07:00 น. ICT] ──────────────────────► [Edge: daily-line-notify]
                                                        ├─ Read linked line_links + locations
                                                        ├─ Check forecast_days=3 + dedup notification_logs
                                                        └─ Push Daily Flex Message (4-tier color)
```
