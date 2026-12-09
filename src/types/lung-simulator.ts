import type { RiskLevel } from '@/config/risk-levels.config';

export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export type ChronicCondition =
  | 'none'
  | 'allergic_rhinitis'
  | 'asthma'
  | 'copd'
  | 'cardiovascular';

export type SmokingStatus =
  | 'never'
  | 'former'
  | 'secondhand'
  | 'occasional'
  | 'regular';

export type OutdoorHours = 'under_1h' | '1_to_3h' | '3_to_6h' | 'over_6h';

export type ProtectionMethod =
  | 'n95_mask'
  | 'surgical_mask'
  | 'cloth_or_none'
  | 'air_purifier_home'
  | 'air_purifier_work';

export type FlowStep = 'landing' | 'form' | 'loading' | 'simulation' | 'share' | 'questions' | 'result_v11';

export type ForecastTrend = 'rising' | 'stable' | 'improving' | 'unknown';

export interface HealthProfileFormState {
  age: number | null;
  gender: Gender | null;
  chronic_conditions: ChronicCondition[];
  smoking_status: SmokingStatus | null;
  outdoor_hours: OutdoorHours | null;
  protection_methods: ProtectionMethod[];
}

export interface SelectedLocation {
  lat: number;
  lng: number;
  district_name?: string | null;
  province_name: string;
  display_name: string;
  source: 'geolocation' | 'manual';
}

export interface ForecastDayItem {
  date: string;
  pm25_avg: number;
  pm25_max: number;
}

export interface ForecastSummary {
  days: ForecastDayItem[];
  peak_pm25_avg: number | null;
  peak_pm25_max: number | null;
  peak_date: string | null;
  trend: ForecastTrend;
  advance_alert_recommended: boolean;
  alert_threshold_ugm3: number;
  cache_hit: boolean;
}

export interface AirQualityResult {
  lat_rounded: number;
  lng_rounded: number;
  avg_pm25_lookback: number;
  latest_pm25: number | null;
  actual_data_days: number;
  requested_days: number;
  is_partial_history: boolean;
  is_realtime_fallback: boolean;
  data_source: 'open_meteo' | 'air4thai';
  cache_hit: boolean;
  forecast_3d: ForecastDayItem[];
  forecast_summary: ForecastSummary;
  /** v1.1 (additive): ค่า PM2.5 รายวันย้อนหลัง — backend รุ่นเก่าไม่มี field นี้ */
  daily_series?: { date: string; pm25_avg: number }[];
}

export interface RiskResultData {
  vulnerability_score: number;
  risk_level: RiskLevel;
  simulated_lung_age: number;
  equivalent_cigarettes: number;
  effective_pm25: number;
  avg_pm25_lookback: number;
  actual_data_days: number;
  formula_version: string;
  is_partial_history: boolean;
  used_default_age: boolean;
  assumptions: {
    effective_age: number;
    outdoor_hours: OutdoorHours;
    smoking_status: SmokingStatus;
    protection_reduction_applied: number;
    env_score: number;
    personal_score: number;
  };
  disclaimer: string;
}

export interface SimulationResult {
  risk_result_id: string | null;
  is_offline_estimate: boolean;
  location: SelectedLocation;
  air_quality: AirQualityResult;
  risk: RiskResultData;
}
