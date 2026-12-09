/**
 * Exposure & Relative-Risk engine v1.1 (pure functions — ใช้ได้ทั้ง client และ Edge Functions)
 *
 * ผลลัพธ์ทุกตัวเป็น "ค่าประมาณเชิงเปรียบเทียบ" เพื่อให้ความรู้ ไม่ใช่การวินิจฉัยหรือคำทำนายสุขภาพรายบุคคล
 * ตัวเลขทั้งหมดมาจาก src/config/risk-model-v1.1.config.ts (draft รอตรวจ) — ห้ามฝังตัวเลขในไฟล์นี้
 */
import {
  BETA_LOWER,
  BETA_MEAN,
  BETA_UPPER,
  CHECK_AQI_HABIT_MULTIPLIER,
  CLOSE_WINDOW_WEIGHT,
  CURVE_END_AGE,
  CURVE_MIN_AGE,
  DAILY_BANDS,
  DAY_BUDGET_HOURS,
  EXERCISE_DAWN_MULTIPLIER,
  FIT_FACTOR_MULTIPLIER,
  INDOOR_OUTDOOR_RATIO,
  INDOOR_SOURCE_ADDITION,
  MASK_EFFICIENCY,
  PURIFIER_EFFICIENCY,
  RR_CAP,
  VENTILATION_RATE,
  VULNERABILITY_MULTIPLIER,
  WHO_ANNUAL_GUIDELINE,
} from '../config/risk-model-v1.1.config.ts';
import type { QuestionnaireAnswers } from '../types/questionnaire.ts';

/** ช่วงเวลาหนึ่งใน 1 วัน */
export interface DaySegment {
  id: 'home' | 'work' | 'commute' | 'exercise' | 'outdoor';
  hours: number;
  io: number;
  ventilation: number;
  /** ใส่หน้ากากในช่วงนี้หรือไม่ (เฉพาะช่วงออกนอกบ้าน) */
  masked: boolean;
  /** อยู่ในห้องที่มีเครื่องฟอกหรือไม่ */
  purified: boolean;
  /** ตัวคูณเพิ่มเติม (เช่น ช่วงเช้ามืด / นิสัยเช็กค่าฝุ่น) */
  extra: number;
}

/** ค่า default เมื่อผู้ใช้ไม่ตอบ — เลือกค่ากลาง ๆ (ENG-EST) */
function withDefaults(a: QuestionnaireAnswers) {
  return {
    outdoor_duration: a.outdoor_duration ?? 'some',
    commute_mode: a.commute_mode ?? 'car_closed_ac',
    commute_duration: a.commute_duration ?? '30_90',
    residence_enclosure: a.residence_enclosure ?? 'aircon_standard',
    workplace_type: a.workplace_type ?? 'office_filtered',
    close_window_high_pm: a.close_window_high_pm ?? 'sometimes',
    outdoor_exercise_freq: a.outdoor_exercise_freq ?? 'never',
    exercise_type: a.exercise_type ?? 'brisk_walk',
    exercise_time: a.exercise_time ?? 'evening',
    work_exertion: a.work_exertion ?? 'none',
    mask_type: a.mask_type ?? 'none',
    mask_fit: a.mask_fit ?? 'normal',
    air_purifier: a.air_purifier ?? 'none',
    check_aqi_habit: a.check_aqi_habit ?? 'never',
    is_vulnerable: a.is_vulnerable ?? false,
    indoor_sources: Array.isArray(a.indoor_sources) ? a.indoor_sources : [],
  };
}

/** แบ่งเวลาใน 1 วันเป็นช่วง (f_t) ตามคำตอบ */
export function buildDaySegments(answers: QuestionnaireAnswers): DaySegment[] {
  const a = withDefaults(answers);
  const wfh = a.commute_mode === 'wfh';
  const aqi = CHECK_AQI_HABIT_MULTIPLIER[a.check_aqi_habit];

  const commuteHours = wfh ? 0 : DAY_BUDGET_HOURS.commute[a.commute_duration];
  const workHours = wfh ? 0 : DAY_BUDGET_HOURS.work;
  const exerciseOutdoor = a.exercise_type !== 'gym' && a.exercise_time !== 'indoor';
  const exerciseHours = DAY_BUDGET_HOURS.exercise[a.outdoor_exercise_freq];
  let outdoorHours: number = DAY_BUDGET_HOURS.outdoor[a.outdoor_duration];

  // ถ้าทำงานกลางแจ้งอยู่แล้ว เวลากลางแจ้งส่วนใหญ่ถูกนับในช่วงทำงาน
  if (a.workplace_type === 'outdoor') outdoorHours = Math.max(0, outdoorHours - workHours);

  // บีบให้รวมไม่เกิน 24 ชม. โดยเหลือเวลาที่บ้านขั้นต่ำ
  const awayBudget = 24 - DAY_BUDGET_HOURS.minHome;
  const away = commuteHours + workHours + exerciseHours + outdoorHours;
  if (away > awayBudget) outdoorHours = Math.max(0, outdoorHours - (away - awayBudget));
  const homeHours =
    24 - (commuteHours + workHours + exerciseHours + outdoorHours);

  const ioRes = INDOOR_OUTDOOR_RATIO.residence[a.residence_enclosure];
  const ioClosed = Math.min(ioRes, INDOOR_OUTDOOR_RATIO.residence.aircon_standard);
  const ioHome = ioRes - CLOSE_WINDOW_WEIGHT[a.close_window_high_pm] * (ioRes - ioClosed);

  const workVent =
    a.work_exertion === 'heavy'
      ? VENTILATION_RATE.run_cycle_heavy
      : a.work_exertion === 'light'
        ? VENTILATION_RATE.light_walk_work
        : VENTILATION_RATE.rest_sleep;
  const exerciseVent =
    a.exercise_type === 'brisk_walk' || a.exercise_type === 'gym'
      ? VENTILATION_RATE.brisk_walk
      : VENTILATION_RATE.run_cycle_heavy;
  const openCommute =
    a.commute_mode === 'walk_bike' ||
    a.commute_mode === 'motorcycle' ||
    a.commute_mode === 'bus_songthaew';

  const segments: DaySegment[] = [
    {
      id: 'home',
      hours: homeHours,
      io: ioHome,
      ventilation: VENTILATION_RATE.rest_sleep,
      masked: false,
      purified: true,
      extra: 1,
    },
    {
      id: 'work',
      hours: workHours,
      io: INDOOR_OUTDOOR_RATIO.workplace[a.workplace_type],
      ventilation: workVent,
      masked: a.workplace_type !== 'office_filtered',
      purified: false,
      extra: a.workplace_type === 'outdoor' ? aqi : 1,
    },
    {
      id: 'commute',
      hours: commuteHours,
      io: INDOOR_OUTDOOR_RATIO.commute[a.commute_mode],
      ventilation:
        a.commute_mode === 'walk_bike'
          ? VENTILATION_RATE.light_walk_work
          : VENTILATION_RATE.rest_sleep,
      masked: openCommute,
      purified: false,
      extra: aqi,
    },
    {
      id: 'exercise',
      hours: exerciseHours,
      io: exerciseOutdoor
        ? INDOOR_OUTDOOR_RATIO.outdoor
        : INDOOR_OUTDOOR_RATIO.workplace.office_filtered,
      ventilation: exerciseVent,
      masked: false, // ออกกำลังกายมักไม่ใส่หน้ากาก
      purified: false,
      extra: exerciseOutdoor
        ? (a.exercise_time === 'dawn' ? EXERCISE_DAWN_MULTIPLIER : 1) * aqi
        : 1,
    },
    {
      id: 'outdoor',
      hours: outdoorHours,
      io: INDOOR_OUTDOOR_RATIO.outdoor,
      ventilation: VENTILATION_RATE.light_walk_work,
      masked: true,
      purified: false,
      extra: aqi,
    },
  ];
  return segments.filter((s) => s.hours > 0);
}

/**
 * ตัวคูณการรับสัมผัสจริง M
 * M = Σ f·IO·V·(1−m)·(1−p)·extra / Σ f·V  +  S
 */
export function effMultiplier(answers: QuestionnaireAnswers): number {
  const a = withDefaults(answers);
  const m = MASK_EFFICIENCY[a.mask_type] * FIT_FACTOR_MULTIPLIER[a.mask_fit];
  const p = PURIFIER_EFFICIENCY[a.air_purifier];
  const segments = buildDaySegments(answers);

  let num = 0;
  let den = 0;
  for (const s of segments) {
    const f = s.hours / 24;
    num += f * s.io * s.ventilation * (s.masked ? 1 - m : 1) * (s.purified ? 1 - p : 1) * s.extra;
    den += f * s.ventilation;
  }
  const uniqueSources = new Set(a.indoor_sources).size;
  const S = Math.min(
    INDOOR_SOURCE_ADDITION.max,
    uniqueSources * INDOOR_SOURCE_ADDITION.perSource,
  );
  const base = den > 0 ? num / den : 1;
  return round(base + S, 4);
}

export function vulnerabilityMultiplier(answers: QuestionnaireAnswers): number {
  return answers.is_vulnerable
    ? VULNERABILITY_MULTIPLIER.vulnerable_group
    : VULNERABILITY_MULTIPLIER.none;
}

export interface RelativeRisk {
  mean: number;
  lower: number;
  upper: number;
  /** ความเข้มข้นรับสัมผัสประสิทธิผล C_eff = C_amb × M (µg/m³) */
  effectivePm25: number;
}

/**
 * ความเสี่ยงสัมพัทธ์เทียบกับอากาศสะอาดตามเกณฑ์ WHO (5 µg/m³)
 * RR = min(RR_CAP, exp(β · k_vuln · max(0, C_eff − 5)))  โดย β มีหน่วยต่อ 1 µg/m³
 * (β = ln(RR ต่อ 10 µg/m³) / 10 จึงไม่หาร 10 ซ้ำ — RR ต่อ 10 µg/m³ = 1.08 ตามที่ตั้งไว้)
 */
export function relativeRisk(cAmb: number, M: number, kVuln: number): RelativeRisk {
  const c = Number.isFinite(cAmb) && cAmb > 0 ? cAmb : 0;
  const mult = Number.isFinite(M) && M > 0 ? M : 0;
  const k = Number.isFinite(kVuln) && kVuln > 0 ? kVuln : 1;
  const cEff = c * mult;
  const excess = Math.max(0, cEff - WHO_ANNUAL_GUIDELINE);
  const rr = (beta: number) => round(Math.min(RR_CAP, Math.exp(beta * k * excess)), 3);
  return {
    mean: rr(BETA_MEAN),
    lower: rr(BETA_LOWER),
    upper: rr(BETA_UPPER),
    effectivePm25: round(cEff, 2),
  };
}

export interface CurvePoint {
  age: number;
  /** ภาระฝุ่นสะสม (µg/m³·ปี) ของพื้นที่และพฤติกรรมผู้ใช้ */
  cumulativeBurdenUser: number;
  /** ภาระฝุ่นสะสมถ้าหายใจอากาศตามเกณฑ์ WHO 5 µg/m³ */
  cumulativeBurdenWho: number;
  rrMean: number;
  rrLower: number;
  rrUpper: number;
}

export function clampAge(age: number | null | undefined): number {
  if (typeof age !== 'number' || !Number.isFinite(age)) return 30;
  return Math.min(CURVE_END_AGE - 1, Math.max(CURVE_MIN_AGE, Math.floor(age)));
}

/**
 * กราฟภาระฝุ่นสะสมจากอายุปัจจุบันถึงอายุ 78 ปี
 * B(a) = Σ_{y=a0}^{a} C_eff(y) — สมมติ C_amb คงที่เท่าค่าเฉลี่ยย้อนหลังของพื้นที่ (ENG-EST)
 */
export function curveTo78(
  age0: number | null | undefined,
  cAmb: number,
  M: number,
  kVuln: number,
): CurvePoint[] {
  const start = clampAge(age0);
  const rr = relativeRisk(cAmb, M, kVuln);
  const points: CurvePoint[] = [];
  let user = 0;
  let who = 0;
  for (let age = start; age <= CURVE_END_AGE; age += 1) {
    user += rr.effectivePm25;
    who += WHO_ANNUAL_GUIDELINE;
    points.push({
      age,
      cumulativeBurdenUser: round(user, 1),
      cumulativeBurdenWho: round(who, 1),
      rrMean: rr.mean,
      rrLower: rr.lower,
      rrUpper: rr.upper,
    });
  }
  return points;
}

export interface DailyPm25 {
  date: string; // YYYY-MM-DD
  pm25: number | null;
}

export type DailyBand = 'low' | 'medium' | 'high' | 'missing';

export function classifyDailyPm25(pm25: number | null | undefined): DailyBand {
  if (typeof pm25 !== 'number' || !Number.isFinite(pm25) || pm25 < 0) return 'missing';
  if (pm25 > DAILY_BANDS.high) return 'high';
  if (pm25 > DAILY_BANDS.low) return 'medium';
  return 'low';
}

export interface DayCounts {
  high: number;
  medium: number;
  low: number;
  missing: number;
}

/** นับจำนวนวัน ฝุ่นสูง / ปานกลาง / ฝุ่นน้อย สำหรับแถบสรุปบน Heatmap */
export function countDailyBands(series: DailyPm25[]): DayCounts {
  const counts: DayCounts = { high: 0, medium: 0, low: 0, missing: 0 };
  for (const d of series) counts[classifyDailyPm25(d.pm25)] += 1;
  return counts;
}

/** ตัด series ให้เหลือ N วันล่าสุด (เรียงตามวันที่) */
export function lastNDays(series: DailyPm25[], n: number): DailyPm25[] {
  return [...series].sort((x, y) => x.date.localeCompare(y.date)).slice(-n);
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

/** ผลลัพธ์ v1.1 ที่บันทึกลง risk_results (ทั้ง server และ client ต้องได้ค่าเดียวกัน — contract test) */
export interface RiskV11Result {
  formula_version: string;
  effective_multiplier: number;
  k_vuln: number;
  rr_mean: number;
  rr_lower: number;
  rr_upper: number;
  effective_pm25: number;
  heatmap_summary: DayCounts & { days: number };
  curve_summary: {
    start_age: number;
    end_age: number;
    burden_user_end: number;
    burden_who_end: number;
  };
  curve: CurvePoint[];
}
