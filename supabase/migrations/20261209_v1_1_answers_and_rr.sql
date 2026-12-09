-- v1.1 additive migration: เก็บคำตอบ 18 ข้อ + ผล RR v1.1 (ไม่ลบ/ไม่เปลี่ยนชื่อคอลัมน์ v1.0)
ALTER TABLE public.health_profiles ADD COLUMN IF NOT EXISTS profile_version text DEFAULT 'v1.0';
ALTER TABLE public.health_profiles ADD COLUMN IF NOT EXISTS answers_v1_1 jsonb;

ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS effective_multiplier numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS rr_mean numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS rr_lower numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS rr_upper numeric;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS heatmap_summary jsonb;
ALTER TABLE public.risk_results ADD COLUMN IF NOT EXISTS curve_summary jsonb;
