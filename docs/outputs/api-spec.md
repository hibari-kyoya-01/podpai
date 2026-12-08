# API Specification — ปอดภัย (Lung Simulator) Backend

> **อ้างอิง:** `CLAUDE.md`, `docs/outputs/schema.sql`, `docs/design/risk-model-spec.md`
> **Runtime:** Supabase Edge Functions (Deno + TypeScript)
> **หมายเหตุสำคัญ:** ค่าความเสี่ยง, อายุปอดจำลอง และจำนวนบุหรี่เทียบเท่า เป็น **"ค่าประมาณเชิงเปรียบเทียบ"** เพื่อสร้างความตระหนักรู้เท่านั้น ไม่ใช่การวินิจฉัยหรือข้อเท็จจริงทางการแพทย์

---

## 1. โครงสร้างไฟล์ Backend ใน Repo

- `src/config/risk-weights.config.ts` — ไฟล์ config น้ำหนักสูตรคำนวณ (`v0.1.0-draft`, แยกจาก logic เพื่อให้แก้ไขโดยไม่ต้องแก้โค้ดคำนวณ)
- `supabase/functions/deno.json` — import map (`zod`, `@supabase/supabase-js`)
- `supabase/functions/_shared/`
  - `validation.ts` — Zod schemas (whitelist ข้อมูลสุขภาพ, ตรวจพิกัดในประเทศไทย)
  - `risk-engine.ts` — Pure function คำนวณคะแนนความเปราะบางของปอด
  - `air-quality.ts` — Cache-first service (Open-Meteo 2–3 ปี + retry + Air4Thai fallback)
  - `session.ts` — จัดการ anonymous session และตรวจสอบวันหมดอายุ
  - `errors.ts` — มาตรฐาน error/success response
  - `logger.ts` — Structured logger พร้อม redaction ข้อมูลสุขภาพและ LINE ID
  - `cors.ts` / `supabase.ts` / `types.ts`
- Edge Function Endpoints:
  - `supabase/functions/sessions/index.ts`
  - `supabase/functions/health-profile/index.ts`
  - `supabase/functions/air-quality/index.ts`
  - `supabase/functions/calculate-risk/index.ts`
  - `supabase/functions/line-link/index.ts`

---

## 2. รูปแบบ Response มาตรฐาน

### Success Response
```json
{
  "success": true,
  "data": {},
  "request_id": "uuid"
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "ข้อความอธิบายภาษาไทย",
    "details": {}
  },
  "request_id": "uuid"
}
```

### Standard Error Codes
| Code | HTTP Status | ความหมาย |
| :--- | :---: | :--- |
| `INVALID_INPUT` | `400` | ข้อมูล input หรือพารามิเตอร์ไม่ผ่าน Zod schema |
| `INVALID_JSON` | `400` | Request body ไม่ใช่ JSON ที่ถูกต้อง |
| `LOCATION_OUT_OF_THAILAND` | `400` | พิกัดอยู่นอกขอบเขตประเทศไทย (`lat: 5.5–20.5`, `lng: 97.3–105.7`) |
| `CONSENT_REQUIRED` | `400` | ส่งข้อมูลสุขภาพโดยยังไม่ได้ยืนยัน `consent_given: true` |
| `SESSION_REQUIRED` | `401` | ไม่ได้ส่ง `session_id` ใน header `x-session-id` หรือ body/query |
| `SESSION_EXPIRED` | `401` | เซสชันหมดอายุแล้ว |
| `SESSION_NOT_FOUND` | `404` | ไม่พบ `session_id` ในระบบ |
| `METHOD_NOT_ALLOWED` | `405` | HTTP method ไม่ถูกต้อง |
| `DATABASE_ERROR` | `500` | เกิดข้อผิดพลาดในการอ่าน/เขียน Supabase PostgreSQL |
| `INTERNAL_ERROR` | `500` | ข้อผิดพลาดภายในระบบ |
| `AIR_QUALITY_UNAVAILABLE` | `503` | Open-Meteo และ fallback (stale cache / Air4Thai) ใช้งานไม่ได้ชั่วคราว |

---

## 3. รายละเอียด Endpoints

Base URL: `<SUPABASE_URL>/functions/v1`

### 3.1 `POST /sessions` — สร้าง Anonymous Session
ไม่ต้อง login ระบบสร้าง `session_id` (UUID) ที่มีอายุ 30 วัน

- **Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "session_id": "550e8400-e29b-41d4-a716-446655440000",
    "created_at": "2026-12-08T12:00:00.000Z",
    "last_seen_at": "2026-12-08T12:00:00.000Z",
    "expires_at": "2027-01-07T12:00:00.000Z"
  },
  "request_id": "..."
}
```

### 3.2 `GET /sessions` — ตรวจสอบ Session
- **Headers:** `x-session-id: <uuid>` (หรือ query `?session_id=<uuid>`)
- **Response (`200 OK`):** คืนข้อมูล session พร้อมอัปเดต `last_seen_at`
- **Errors:** `401 SESSION_REQUIRED`, `401 SESSION_EXPIRED`, `404 SESSION_NOT_FOUND`

### 3.3 `DELETE /sessions` — ลบ Session และข้อมูลสุขภาพทั้งหมด (PDPA Erasure)
- **Headers:** `x-session-id: <uuid>` (หรือ query `?session_id=<uuid>`)
- **Response (`200 OK`):** `{ "deleted": true, "session_id": "..." }` (ลบ cascade ไปยัง `health_profiles`, `locations`, `risk_results`, `line_links`)

---

### 3.4 `PUT /health-profile` — บันทึกข้อมูลสุขภาพและพฤติกรรม (Optional)
- **Headers:** `x-session-id: <uuid>` (หรือส่ง `session_id` ใน JSON body)
- **Request Body:**
```json
{
  "consent_given": true,
  "consent_version": "v1",
  "skip_health_data": false,
  "profile": {
    "age": 32,
    "gender": "female",
    "chronic_conditions": ["allergic_rhinitis"],
    "smoking_status": "never",
    "outdoor_hours": "1_to_3h",
    "protection_methods": ["n95_mask", "air_purifier_home"]
  }
}
```
- **หมายเหตุ:**
  - ทุกฟิลด์ใน `profile` เป็น optional/nullable
  - หากผู้ใช้เลือกไม่กรอกข้อมูลสุขภาพ ให้ส่ง `skip_health_data: true` (ระบบจะล้าง/ไม่เก็บข้อมูลสุขภาพ แต่ยังดูผลค่าฝุ่นได้)
  - หากส่งข้อมูลสุขภาพและ `skip_health_data: false` ต้องมี `consent_given: true` มิฉะนั้นคืน `400 CONSENT_REQUIRED`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "id": "...",
    "session_id": "...",
    "consent_given": true,
    "consent_version": "v1",
    "updated_at": "2026-12-08T12:05:00.000Z"
  },
  "request_id": "..."
}
```

### 3.5 `GET /health-profile` — ดึงข้อมูลโปรไฟล์ของ Session
- **Headers:** `x-session-id: <uuid>`
- **Response (`200 OK`):** `{ "profile": { ... } | null }`

---

### 3.6 `GET /air-quality?lat={lat}&lng={lng}&mode={full|forecast}&threshold={37.5}` — ดึงค่าฝุ่น PM2.5 ย้อนหลัง + พยากรณ์ล่วงหน้า 3 วัน
- **Query Params:**
  - `lat` (5.5–20.5), `lng` (97.3–105.7)
  - `mode` (optional, default `full`):
    - `full` — ดึงข้อมูลย้อนหลัง 2–3 ปี + พยากรณ์ล่วงหน้า 3 วัน (`forecast_days=3`)
    - `forecast` — ดึงเฉพาะพยากรณ์ล่วงหน้า 3 วัน (`forecast_days=3`) สำหรับเช็คแนวโน้มหรือใช้ใน LINE Cron แจ้งเตือนล่วงหน้า
  - `threshold` (optional, default `37.5`): เกณฑ์ PM2.5 (µg/m³) สำหรับคำนวณ `advance_alert_recommended`
- **Behavior:**
  1. เช็ค `air_quality_cache` (ปัดเศษพิกัดทศนิยม 2 ตำแหน่ง) ที่ยังไม่หมดอายุ (ย้อนหลัง TTL 30 วัน, วันนี้และพยากรณ์ 3 วัน TTL 2 ชั่วโมง)
  2. ถ้าไม่มี/ไม่ครบ ดึง Open-Meteo Historical/Archive API ย้อนหลังสูงสุด 1,095 วัน ควบคู่กับ Open-Meteo `forecast_days=3` พร้อม retry 3 ครั้ง (แยก `avg_pm25_lookback` เฉพาะวันที่ <= วันนี้ ไม่นำพยากรณ์มาปนกับประวัติ)
  3. หาก Open-Meteo ย้อนหลังล่ม ใช้ stale cache หรือ fallback ไปยัง Air4Thai (สถานีใกล้สุดไม่เกิน 150 กม.)
- **Response (`200 OK`, `mode=full`):**
```json
{
  "success": true,
  "data": {
    "air_quality": {
      "lat_rounded": 13.76,
      "lng_rounded": 100.5,
      "avg_pm25_lookback": 24.5,
      "latest_pm25": 31.2,
      "actual_data_days": 1095,
      "requested_days": 1095,
      "is_partial_history": false,
      "is_realtime_fallback": false,
      "data_source": "open_meteo",
      "cache_hit": true,
      "daily_records_count": 1095,
      "forecast_3d": [
        { "date": "2026-12-08", "pm25_avg": 31.2, "pm25_max": 38.0 },
        { "date": "2026-12-09", "pm25_avg": 39.5, "pm25_max": 46.1 },
        { "date": "2026-12-10", "pm25_avg": 42.0, "pm25_max": 49.0 }
      ],
      "forecast_summary": {
        "days": [
          { "date": "2026-12-08", "pm25_avg": 31.2, "pm25_max": 38.0 },
          { "date": "2026-12-09", "pm25_avg": 39.5, "pm25_max": 46.1 },
          { "date": "2026-12-10", "pm25_avg": 42.0, "pm25_max": 49.0 }
        ],
        "peak_pm25_avg": 42.0,
        "peak_pm25_max": 49.0,
        "peak_date": "2026-12-10",
        "trend": "rising",
        "advance_alert_recommended": true,
        "alert_threshold_ugm3": 37.5,
        "cache_hit": false
      }
    },
    "disclaimer": "ผลลัพธ์นี้เป็นค่าประมาณเชิงเปรียบเทียบ..."
  },
  "request_id": "..."
}
```
- **Errors:** `400 INVALID_INPUT`, `400 LOCATION_OUT_OF_THAILAND`, `503 AIR_QUALITY_UNAVAILABLE`

---

### 3.7 `POST /calculate-risk` — คำนวณความเปราะบางของปอดและบันทึกผล
- **Headers:** `x-session-id: <uuid>` (หรือ `session_id` ใน body)
- **Request Body:**
```json
{
  "location": {
    "lat": 13.7563,
    "lng": 100.5018,
    "label": "home",
    "district_name": "ปทุมวัน",
    "province_name": "กรุงเทพมหานคร"
  },
  "health_profile": null,
  "use_saved_profile": true
}
```
- **Behavior:**
  1. ตรวจสอบ session และพิกัดในประเทศไทย
  2. บันทึกพิกัดที่ปัดเศษเหลือทศนิยม 3 ตำแหน่งลง `locations`
  3. ใช้ `health_profile` จาก body (ถ้าส่งมา) หรือจาก `health_profiles` ใน DB (ถ้า `use_saved_profile: true`) หรือใช้ค่า default เมื่อไม่กรอก
  4. ดึงข้อมูล PM2.5 แบบ cache-first (`getAirQualityForLocation`)
  5. คำนวณผ่าน pure function `calculateLungRisk`
  6. บันทึกผลลง `risk_results` พร้อม `formula_version`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "risk_result_id": "...",
    "created_at": "2026-12-08T12:10:00.000Z",
    "location": {
      "id": "...",
      "label": "home",
      "lat": 13.756,
      "lng": 100.502,
      "district_name": "ปทุมวัน",
      "province_name": "กรุงเทพมหานคร"
    },
    "air_quality": { "...": "..." },
    "risk": {
      "vulnerability_score": 38,
      "risk_level": "moderate",
      "simulated_lung_age": 37,
      "equivalent_cigarettes": 980,
      "effective_pm25": 19.68,
      "avg_pm25_lookback": 24.5,
      "actual_data_days": 1095,
      "formula_version": "0.1.0-draft",
      "is_partial_history": false,
      "used_default_age": false,
      "assumptions": {
        "effective_age": 32,
        "outdoor_hours": "1_to_3h",
        "smoking_status": "never",
        "protection_reduction_applied": 0.35,
        "env_score": 23.62,
        "personal_score": 8
      },
      "disclaimer": "ผลลัพธ์นี้เป็นค่าประมาณเชิงเปรียบเทียบ..."
    }
  },
  "request_id": "..."
}
```

---

### 3.8 `POST /line-link` — สร้าง Unique Code เชื่อมต่อ LINE OA
- **Headers:** `x-session-id: <uuid>` (หรือ `session_id` ใน body)
- **Request Body:**
```json
{
  "location_id": "uuid-optional",
  "alert_pm25_threshold": 37.5
}
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "id": "...",
    "link_code": "A7K9M2P4",
    "status": "pending",
    "alert_pm25_threshold": 37.5,
    "code_expires_at": "2026-12-08T12:25:00.000Z",
    "deep_link_url": "https://line.me/R/oaMessage/@your_oa/?LINK%3AA7K9M2P4"
  },
  "request_id": "..."
}
```

---

## 4. Environment Variables (ฝั่ง Supabase Edge Functions)

- `SUPABASE_URL` — URL โปรเจกต์ Supabase
- `SUPABASE_SERVICE_ROLE_KEY` — Service role key สำหรับทำงานหลังบ้าน (ห้ามเปิดเผยฝั่ง client)
- `LINE_OA_BASIC_ID` — (Optional) LINE OA Basic ID เช่น `@podpai` สำหรับสร้าง `deep_link_url`

---

## 5. การรัน Unit Tests

- Node.js (v24+):
  ```bash
  node --test tests/backend/risk-engine.test.ts tests/backend/air-quality.test.ts tests/backend/logger-errors.test.ts
  ```
- Deno (สำหรับทดสอบ Zod validation schema):
  ```bash
  deno test --allow-env tests/backend/validation.deno.test.ts
  ```
