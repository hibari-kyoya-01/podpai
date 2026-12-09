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

export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical';

export type LocationLabel = 'primary' | 'home' | 'work' | 'other';

export type AirQualitySource = 'open_meteo' | 'air4thai';

export interface HealthProfileInput {
  age?: number | null;
  gender?: Gender | null;
  chronic_conditions?: ChronicCondition[] | null;
  smoking_status?: SmokingStatus | null;
  outdoor_hours?: OutdoorHours | null;
  protection_methods?: ProtectionMethod[] | null;
}

export interface LocationInput {
  lat: number;
  lng: number;
  label?: LocationLabel;
  district_name?: string | null;
  province_name?: string | null;
}

export interface AirQualityDayRecord {
  data_date: string; // YYYY-MM-DD
  pm25_avg: number | null;
  pm25_max: number | null;
  source: AirQualitySource;
  is_historical: boolean;
}

export type ForecastTrend = 'rising' | 'stable' | 'improving' | 'unknown';

export interface ForecastDayItem {
  date: string; // YYYY-MM-DD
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

export interface AirQualitySummary {
  lat_rounded: number;
  lng_rounded: number;
  avg_pm25_lookback: number;
  latest_pm25: number | null;
  actual_data_days: number;
  requested_days: number;
  is_partial_history: boolean;
  is_realtime_fallback: boolean;
  data_source: AirQualitySource;
  cache_hit: boolean;
  daily_records_count: number;
  forecast_3d: ForecastDayItem[];
  forecast_summary: ForecastSummary;
  /** v1.1 (additive): ค่า PM2.5 เฉลี่ยรายวันย้อนหลัง เรียงตามวันที่ สำหรับ Heatmap */
  daily_series?: DailyPm25Point[];
}

export interface DailyPm25Point {
  date: string; // YYYY-MM-DD
  pm25_avg: number;
}

export interface RiskCalculationInput {
  avgPm25Lookback: number;
  actualDataDays: number;
  profile?: HealthProfileInput | null;
}

export interface RiskCalculationResult {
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
