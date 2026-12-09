-- ============================================================================
-- ปอดภัย (Lung Simulator) — Database Schema & Migration (Step 1)
-- Target: Supabase (PostgreSQL 15+)
-- Reference: CLAUDE.md, docs/prompts/01-data-model.md, docs/design/risk-model-spec.md
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. ENUM TYPES (Aligned with docs/design/risk-model-spec.md v0.1-draft)
-- ============================================================================

CREATE TYPE gender_type AS ENUM (
  'male',
  'female',
  'other',
  'prefer_not_to_say'
);

CREATE TYPE smoking_status_type AS ENUM (
  'never',
  'former',
  'secondhand',
  'occasional',
  'regular'
);

CREATE TYPE outdoor_hours_type AS ENUM (
  'under_1h',
  '1_to_3h',
  '3_to_6h',
  'over_6h'
);

CREATE TYPE risk_level_type AS ENUM (
  'low',       -- 0 - 25
  'moderate',  -- 26 - 50
  'high',      -- 51 - 75
  'critical'   -- 76 - 100
);

CREATE TYPE line_link_status_type AS ENUM (
  'pending',
  'linked',
  'expired',
  'unlinked'
);

CREATE TYPE notification_status_type AS ENUM (
  'pending',
  'sent',
  'failed',
  'skipped'
);

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 2.1 user_sessions
-- เก็บ session ชั่วคราวสำหรับผู้ใช้ที่ไม่ต้อง login (Anonymous Session)
-- ใช้เป็นจุดศูนย์กลางเชื่อมข้อมูลและควบคุม Data Retention (ON DELETE CASCADE)
-- ----------------------------------------------------------------------------
CREATE TABLE public.user_sessions (
  session_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- อายุ session เริ่มต้น 30 วัน (หากเชื่อมต่อ LINE OA สามารถต่ออายุได้)
  expires_at    TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

COMMENT ON TABLE public.user_sessions IS
  'Anonymous temporary user sessions (no login required). Root entity for data retention cleanup.';
COMMENT ON COLUMN public.user_sessions.expires_at IS
  'Session expiration timestamp; expired sessions and cascaded health data are purged by retention job.';

-- ----------------------------------------------------------------------------
-- 2.2 health_profiles
-- เก็บข้อมูลสุขภาพและพฤติกรรมแบบ Anonymized (ไม่มีชื่อ เบอร์โทร อีเมล)
-- ทุก field สุขภาพเป็น Nullable/Optional เพื่อรองรับผู้ใช้ที่เลือกไม่กรอกข้อมูลสุขภาพ
-- ----------------------------------------------------------------------------
CREATE TABLE public.health_profiles (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id          UUID NOT NULL REFERENCES public.user_sessions(session_id) ON DELETE CASCADE,

  -- PDPA Consent tracking (ต้องบันทึกความยินยอมก่อนเก็บข้อมูลสุขภาพตามมาตรา 26)
  consent_given       BOOLEAN NOT NULL DEFAULT FALSE,
  consent_version     TEXT,
  consented_at        TIMESTAMPTZ,

  -- ข้อมูลสุขภาพและพฤติกรรม (ทั้งหมดเป็น Optional / Nullable)
  -- หมายเหตุ: หากผู้ใช้ไม่กรอก ฝั่ง Risk Calc Engine จะใช้ค่ากลาง/default จาก risk-model-spec.md
  age                 SMALLINT CHECK (age IS NULL OR (age >= 0 AND age <= 120)),
  gender              gender_type DEFAULT 'prefer_not_to_say',
  -- Whitelist: 'none', 'allergic_rhinitis', 'asthma', 'copd', 'cardiovascular'
  chronic_conditions  TEXT[] DEFAULT '{}',
  smoking_status      smoking_status_type DEFAULT 'never',
  outdoor_hours       outdoor_hours_type DEFAULT '1_to_3h',
  -- Whitelist: 'n95_mask', 'surgical_mask', 'cloth_or_none', 'air_purifier_home', 'air_purifier_work'
  protection_methods  TEXT[] DEFAULT '{}',

  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- ป้องกัน array ที่มีค่าอยู่นอก whitelist
  CONSTRAINT chk_chronic_conditions_whitelist CHECK (
    chronic_conditions IS NULL OR
    chronic_conditions <@ ARRAY[
      'none', 'allergic_rhinitis', 'asthma', 'copd', 'cardiovascular'
    ]::TEXT[]
  ),
  CONSTRAINT chk_protection_methods_whitelist CHECK (
    protection_methods IS NULL OR
    protection_methods <@ ARRAY[
      'n95_mask', 'surgical_mask', 'cloth_or_none', 'air_purifier_home', 'air_purifier_work'
    ]::TEXT[]
  ),
  -- หนึ่ง session มี 1 health_profile ล่าสุด (upsert ได้)
  CONSTRAINT uq_health_profiles_session UNIQUE (session_id)
);

COMMENT ON TABLE public.health_profiles IS
  'Anonymized optional health & behavioral profile linked to session_id. All health fields are nullable.';
COMMENT ON COLUMN public.health_profiles.consent_given IS
  'Explicit PDPA consent flag before storing sensitive health data (PDPA Section 26).';

-- ----------------------------------------------------------------------------
-- 2.3 locations
-- พิกัดและชื่อเขต/จังหวัดที่ผู้ใช้เลือก (รองรับปักหมุดหลายที่ เช่น บ้าน / ที่ทำงาน)
-- PDPA Note: ปัดเศษพิกัดในระดับแอป/DB เป็นทศนิยม 3 ตำแหน่ง (~110m) เพื่อลดความเสี่ยงระบุตัวตนระดับบ้านเลขที่
-- ----------------------------------------------------------------------------
CREATE TABLE public.locations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID NOT NULL REFERENCES public.user_sessions(session_id) ON DELETE CASCADE,
  label           TEXT NOT NULL DEFAULT 'primary' CHECK (label IN ('primary', 'home', 'work', 'other')),

  -- พิกัดในขอบเขตประเทศไทยโดยประมาณ (Lat: 5.5 - 20.5, Lng: 97.3 - 105.7)
  -- ใช้ NUMERIC(6,3) เพื่อปัดเศษพิกัดอัตโนมัติ (ลดความแม่นยำระดับบ้าน เพื่อ PDPA และตรงกับ cache)
  lat             NUMERIC(6, 3) NOT NULL CHECK (lat >= 5.500 AND lat <= 20.500),
  lng             NUMERIC(6, 3) NOT NULL CHECK (lng >= 97.300 AND lng <= 105.700),

  district_name   TEXT,
  province_name   TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,

  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.locations IS
  'User-selected locations in Thailand (supports multiple pins like home/work). Coordinates rounded to 3 decimals for privacy.';

-- ----------------------------------------------------------------------------
-- 2.4 air_quality_cache
-- แคชข้อมูลฝุ่น PM2.5 จาก Open-Meteo (ย้อนหลัง 2-3 ปี) และ Air4Thai (เรียลไทม์ fallback)
-- แบ่ง key ตาม (lat_rounded, lng_rounded, data_date, source) เพื่อลด API call ซ้ำ
--
-- TTL / Invalidation Strategy:
--   - ข้อมูลย้อนหลัง (is_historical = TRUE, data_date < CURRENT_DATE - 1 day):
--     ค่าไม่เปลี่ยนแปลง -> ตั้ง expires_at นาน 30 วัน (หรือ 90 วัน)
--   - ข้อมูลวันนี้ / เรียลไทม์ / พยากรณ์ล่วงหน้า 3 วัน (is_historical = FALSE):
--     ค่าเปลี่ยนตามรอบพยากรณ์ -> ตั้ง expires_at สั้น 2 ชั่วโมง
-- ----------------------------------------------------------------------------
CREATE TABLE public.air_quality_cache (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- ปัดเศษ 2 ตำแหน่ง (~1.1 km) สำหรับ grid cache ของ Open-Meteo
  lat_rounded     NUMERIC(5, 2) NOT NULL,
  lng_rounded     NUMERIC(5, 2) NOT NULL,
  data_date       DATE NOT NULL,
  source          TEXT NOT NULL CHECK (source IN ('open_meteo', 'air4thai')),
  is_historical   BOOLEAN NOT NULL DEFAULT TRUE,

  pm25_avg        NUMERIC(6, 2) CHECK (pm25_avg IS NULL OR pm25_avg >= 0),
  pm25_max        NUMERIC(6, 2) CHECK (pm25_max IS NULL OR pm25_max >= 0),
  raw_payload     JSONB,

  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ NOT NULL,

  CONSTRAINT uq_air_quality_cache_key UNIQUE (lat_rounded, lng_rounded, data_date, source)
);

COMMENT ON TABLE public.air_quality_cache IS
  'Cache for Open-Meteo historical PM2.5 and Air4Thai fallback data, keyed by rounded coordinates and date.';

-- ----------------------------------------------------------------------------
-- 2.5 risk_results
-- เก็บผลการคำนวณความเปราะบางของปอด พร้อม version ของสูตรที่ใช้คำนวณ
-- หมายเหตุ: ค่าในตารางนี้เป็น "ค่าประมาณเชิงเปรียบเทียบ" ไม่ใช่การวินิจฉัยทางการแพทย์
-- ----------------------------------------------------------------------------
CREATE TABLE public.risk_results (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id              UUID NOT NULL REFERENCES public.user_sessions(session_id) ON DELETE CASCADE,
  location_id             UUID REFERENCES public.locations(id) ON DELETE SET NULL,

  -- ผลลัพธ์หลัก
  vulnerability_score     SMALLINT NOT NULL CHECK (vulnerability_score >= 0 AND vulnerability_score <= 100),
  risk_level              risk_level_type NOT NULL,
  simulated_lung_age      SMALLINT NOT NULL CHECK (simulated_lung_age >= 0 AND simulated_lung_age <= 150),
  equivalent_cigarettes   INTEGER NOT NULL CHECK (equivalent_cigarettes >= 0),
  effective_pm25          NUMERIC(6, 2) NOT NULL CHECK (effective_pm25 >= 0),
  avg_pm25_lookback       NUMERIC(6, 2) NOT NULL CHECK (avg_pm25_lookback >= 0),
  actual_data_days        INTEGER NOT NULL CHECK (actual_data_days >= 0),

  -- ติดตามเวอร์ชันสูตรและแหล่งข้อมูล (เพื่อความโปร่งใสเมื่อปรับสูตรในอนาคต)
  formula_version         TEXT NOT NULL, -- เช่น '0.1.0-draft'
  data_source             TEXT NOT NULL DEFAULT 'open_meteo',

  -- เก็บ path รูป Result Card ใน Supabase Storage (ใช้ชื่อไฟล์แบบ random token ไม่ใช้ session_id ตรงๆ)
  card_1x1_path           TEXT,
  card_9x16_path          TEXT,

  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.risk_results IS
  'Calculated lung vulnerability estimates (comparative awareness only, not medical diagnosis), versioned by formula_version.';

-- ----------------------------------------------------------------------------
-- 2.6 line_links
-- จับคู่ session_id กับ LINE user_id ผ่าน unique link code สำหรับแจ้งเตือนรายวัน
--
-- PDPA Note: line_user_id เป็นข้อมูลระบุตัวตนบนแพลตฟอร์ม LINE
-- จึงเก็บแบบเข้ารหัส (line_user_id_encrypted ด้วย pgcrypto/app key)
-- และเก็บ line_user_id_hash (SHA-256 + salt) สำหรับค้นหา/ป้องกันการผูกซ้ำโดยไม่ต้องเก็บ plain text
-- ----------------------------------------------------------------------------
CREATE TABLE public.line_links (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id              UUID NOT NULL REFERENCES public.user_sessions(session_id) ON DELETE CASCADE,
  location_id             UUID REFERENCES public.locations(id) ON DELETE SET NULL,

  -- รหัสจับคู่ชั่วคราวที่ส่งผ่าน LINE deep link (เช่น 8 ตัวอักษรสุ่ม)
  link_code               TEXT NOT NULL UNIQUE,
  status                  line_link_status_type NOT NULL DEFAULT 'pending',

  -- PDPA-safe storage for LINE user_id
  line_user_id_hash       TEXT,   -- SHA-256 hash สำหรับ lookup/dedup
  line_user_id_encrypted  BYTEA,  -- เข้ารหัสด้วย pgp_sym_encrypt (กุญแจเก็บใน Supabase Vault / Edge Env)

  -- Threshold แจ้งเตือนเฉพาะบุคคล (ค่าเริ่มต้น 37.5 µg/m³ ตามเกณฑ์มาตรฐานไทย)
  alert_pm25_threshold    NUMERIC(5, 2) NOT NULL DEFAULT 37.50,

  code_expires_at         TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
  linked_at               TIMESTAMPTZ,
  unlinked_at             TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.line_links IS
  'Maps anonymous session_id to encrypted/hashed LINE user_id via short-lived unique link_code.';

-- ----------------------------------------------------------------------------
-- 2.7 notification_logs
-- ประวัติการส่งแจ้งเตือนรายวัน (Cron 07:00 น.) เพื่อ debug และป้องกันการส่งซ้ำในวันเดียวกัน
-- ข้อจำกัด: ห้ามเก็บข้อมูลสุขภาพ (โรคประจำตัว ฯลฯ) ลงในตารางนี้เด็ดขาด
-- ----------------------------------------------------------------------------
CREATE TABLE public.notification_logs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_link_id        UUID NOT NULL REFERENCES public.line_links(id) ON DELETE CASCADE,
  location_id         UUID REFERENCES public.locations(id) ON DELETE SET NULL,

  notification_date   DATE NOT NULL,
  pm25_value          NUMERIC(6, 2),
  status              notification_status_type NOT NULL DEFAULT 'pending',
  error_code          TEXT,
  -- เก็บเฉพาะ error code/สรุปสั้นๆ ระดับเทคนิค ห้ามมีข้อมูลสุขภาพ
  error_summary       TEXT,

  sent_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.notification_logs IS
  'Daily LINE push notification logs for deduplication and debugging. Must NEVER contain health profile data.';

-- ============================================================================
-- 3. INDEXES (สำหรับ Query ที่ใช้บ่อย)
-- ============================================================================

-- user_sessions: สำหรับ retention cleanup job
CREATE INDEX idx_user_sessions_expires_at
  ON public.user_sessions (expires_at);

-- health_profiles: ค้นหาตาม session_id (มี unique constraint อยู่แล้ว แต่ระบุชัดเจน)
CREATE INDEX idx_health_profiles_session_id
  ON public.health_profiles (session_id);

-- locations: ค้นหา location ล่าสุดของ session_id
CREATE INDEX idx_locations_session_latest
  ON public.locations (session_id, created_at DESC)
  WHERE is_active = TRUE;

-- air_quality_cache: ค้นหา cache ตามพิกัด+วันที่ และล้าง cache หมดอายุ
CREATE INDEX idx_air_quality_cache_lookup
  ON public.air_quality_cache (lat_rounded, lng_rounded, data_date DESC);

CREATE INDEX idx_air_quality_cache_expires_at
  ON public.air_quality_cache (expires_at);

-- risk_results: ค้นหาผลลัพธ์ล่าสุดของ session_id
CREATE INDEX idx_risk_results_session_latest
  ON public.risk_results (session_id, created_at DESC);

-- line_links: ค้นหาด้วย link_code ที่ยัง pending และดึงรายการที่ linked สำหรับ Cron 07:00 น.
CREATE INDEX idx_line_links_pending_code
  ON public.line_links (link_code)
  WHERE status = 'pending';

CREATE INDEX idx_line_links_active_linked
  ON public.line_links (status)
  WHERE status = 'linked';

CREATE INDEX idx_line_links_user_hash
  ON public.line_links (line_user_id_hash)
  WHERE line_user_id_hash IS NOT NULL;

-- notification_logs: ป้องกันการส่งแจ้งเตือนซ้ำในวันเดียวกันต่อ 1 line_link (เมื่อส่งสำเร็จแล้ว)
CREATE UNIQUE INDEX uq_notification_logs_daily_dedup
  ON public.notification_logs (line_link_id, notification_date)
  WHERE status = 'sent';

CREATE INDEX idx_notification_logs_sent_at
  ON public.notification_logs (sent_at DESC);

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================
-- แนวคิดสำหรับระบบที่ไม่บังคับ Login:
--   1. เปิด RLS ทุกตารางเพื่อความปลอดภัยสูงสุด (Default Deny สำหรับ anon / authenticated)
--   2. Client (Browser) เรียกผ่าน Supabase Edge Functions เท่านั้น
--   3. Edge Functions ใช้ service_role key (bypass RLS) และตรวจสอบ session_id (UUID)
--      พร้อมเช็ค expires_at ก่อนอ่าน/เขียนเสมอ เพื่อป้องกันไม่ให้ผู้ใช้เดา/สวมสิทธิ์เข้าถึง
--      ข้อมูลสุขภาพของ session อื่นผ่าน PostgREST โดยตรง
-- ============================================================================

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.air_quality_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.line_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

-- ปิดสิทธิ์ direct access จาก anon และ authenticated ทั้งหมดในตารางข้อมูลผู้ใช้
-- และให้สิทธิ์ service_role (ใช้งานใน Edge Functions) อย่างชัดเจน
REVOKE ALL ON public.user_sessions FROM anon, authenticated;
REVOKE ALL ON public.health_profiles FROM anon, authenticated;
REVOKE ALL ON public.locations FROM anon, authenticated;
REVOKE ALL ON public.risk_results FROM anon, authenticated;
REVOKE ALL ON public.line_links FROM anon, authenticated;
REVOKE ALL ON public.notification_logs FROM anon, authenticated;

GRANT ALL ON public.user_sessions TO service_role;
GRANT ALL ON public.health_profiles TO service_role;
GRANT ALL ON public.locations TO service_role;
GRANT ALL ON public.air_quality_cache TO service_role;
GRANT ALL ON public.risk_results TO service_role;
GRANT ALL ON public.line_links TO service_role;
GRANT ALL ON public.notification_logs TO service_role;

-- air_quality_cache ไม่มีข้อมูลส่วนบุคคล สามารถอนุญาตให้ anon อ่านได้หากต้องการ
-- หรือจำกัดไว้ที่ Edge Functions เช่นเดียวกัน (ในที่นี้อนุญาตเฉพาะ SELECT สำหรับข้อมูลสาธารณะ)
REVOKE ALL ON public.air_quality_cache FROM anon, authenticated;
GRANT SELECT ON public.air_quality_cache TO anon, authenticated;

CREATE POLICY "Allow public read of non-expired air quality cache"
  ON public.air_quality_cache
  FOR SELECT
  TO anon, authenticated
  USING (expires_at > NOW());

-- ============================================================================
-- 5. DATA RETENTION & CLEANUP FUNCTION (PDPA Compliance)
-- ============================================================================
-- นโยบายการจัดเก็บข้อมูล (Data Retention Policy):
--   - user_sessions (รวม health_profiles, locations, risk_results):
--     ลบอัตโนมัติหลังหมดอายุ (30 วัน) เพื่อลดความเสี่ยงการเก็บข้อมูลสุขภาพไว้นานเกินจำเป็น
--   - health_profiles ที่ผูกกับผู้ใช้ที่ต่ออายุ LINE notification:
--     แนะนำให้ลบเฉพาะ health_profiles หลัง 90 วันหากไม่ได้กลับมาคำนวณใหม่
--     โดยเก็บเฉพาะ location + line_links เพื่อส่งแจ้งเตือนค่าฝุ่นรายวันต่อได้
--   - air_quality_cache: ลบรายการที่หมดอายุ (expires_at < NOW())
--   - notification_logs: ลบประวัติที่เก่ากว่า 90 วัน
-- ============================================================================

CREATE OR REPLACE FUNCTION public.cleanup_expired_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- 1. ลบ session ที่หมดอายุ (Cascade ไปยัง health_profiles, locations, risk_results, line_links)
  DELETE FROM public.user_sessions
  WHERE expires_at < NOW();

  -- 2. ลบข้อมูลสุขภาพที่เก่ากว่า 90 วัน แม้ session จะถูกต่ออายุเพื่อรับแจ้งเตือน LINE
  DELETE FROM public.health_profiles
  WHERE updated_at < NOW() - INTERVAL '90 days';

  -- 3. อัปเดต link_code ที่หมดอายุจาก pending เป็น expired
  UPDATE public.line_links
  SET status = 'expired'
  WHERE status = 'pending'
    AND code_expires_at < NOW();

  -- 4. ล้าง air_quality_cache ที่หมดอายุ
  DELETE FROM public.air_quality_cache
  WHERE expires_at < NOW();

  -- 5. ลบ notification_logs ที่เก่ากว่า 90 วัน
  DELETE FROM public.notification_logs
  WHERE sent_at < NOW() - INTERVAL '90 days';
END;
$$;

-- ============================================================================
-- 6. SCHEDULED CRON JOBS (pg_cron + pg_net)
-- ============================================================================
-- 1) ล้างข้อมูลหมดอายุวันละ 1 ครั้ง (20:00 UTC = 03:00 น. เวลาไทย):
-- SELECT cron.schedule('cleanup-expired-lung-data', '0 20 * * *', 'SELECT public.cleanup_expired_data();');
--
-- 2) แจ้งเตือนฝุ่นรายวันผ่าน LINE OA ทุกเช้า 07:00 น. เวลาไทย (00:00 UTC):
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;
-- SELECT cron.schedule(
--   'daily-line-notify-7am-ict',
--   '0 0 * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/daily-line-notify',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer <CRON_SECRET>'
--     ),
--     body := '{}'::jsonb
--   ) AS request_id;
--   $$
-- );

-- ============================================================
-- v1.1 (2026-12-09) additive — ดู supabase/migrations/20261209_v1_1_answers_and_rr.sql
-- ============================================================
-- v1.1 additive migration: เก็บคำตอบ 18 ข้อ + ผล RR v1.1 (ไม่ลบ/ไม่เปลี่ยนชื่อคอลัมน์ v1.0)
ALTER TABLE public.health_profiles ADD COLUMN IF NOT EXISTS profile_version text DEFAULT 'v1.0';
ALTER TABLE public.health_profiles ADD COLUMN IF NOT EXISTS answers_v1_1 jsonb;

ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS effective_multiplier numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS rr_mean numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS rr_lower numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS rr_upper numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS heatmap_summary jsonb;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS curve_summary jsonb;
