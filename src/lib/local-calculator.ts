import {
  getRiskLevelFromScore,
  type RiskLevel,
} from '../config/risk-levels.config.ts';
import { RISK_MODEL_CONFIG } from '../config/risk-weights.config.ts';
import type {
  HealthProfileFormState,
  RiskResultData,
} from '../types/lung-simulator.ts';

/** v1.1: Live Simulator ฝั่ง client ใช้ engine เดียวกับ exposure-model (re-export) */
export {
  curveTo78,
  effMultiplier,
  relativeRisk,
  vulnerabilityMultiplier,
} from './exposure-model.ts';

import {
  countDailyBands as _countDailyBands,
  curveTo78 as _curveTo78,
  effMultiplier as _effMultiplier,
  lastNDays as _lastNDays,
  relativeRisk as _relativeRisk,
  vulnerabilityMultiplier as _vulnerabilityMultiplier,
  type DailyPm25,
  type RiskV11Result,
} from './exposure-model.ts';
import { RISK_MODEL_V11_VERSION } from '../config/risk-model-v1.1.config.ts';
import type { QuestionnaireAnswers } from '../types/questionnaire.ts';

/** v1.1 ฝั่ง client — ต้องเท่ากับ calculateRiskV11 ใน _shared/risk-engine.ts (risk-contract.test.ts) */
export function calculateLocalRiskV11(
  answers: QuestionnaireAnswers,
  avgPm25Lookback: number,
  dailySeries: DailyPm25[],
): RiskV11Result {
  const M = _effMultiplier(answers);
  const kVuln = _vulnerabilityMultiplier(answers);
  const rr = _relativeRisk(avgPm25Lookback, M, kVuln);
  const curve = _curveTo78(answers.age, avgPm25Lookback, M, kVuln);
  const lastYear = _lastNDays(dailySeries, 365);
  const first = curve[0];
  const last = curve[curve.length - 1];
  return {
    formula_version: RISK_MODEL_V11_VERSION,
    effective_multiplier: M,
    k_vuln: kVuln,
    rr_mean: rr.mean,
    rr_lower: rr.lower,
    rr_upper: rr.upper,
    effective_pm25: rr.effectivePm25,
    heatmap_summary: { ..._countDailyBands(lastYear), days: lastYear.length },
    curve_summary: {
      start_age: first.age,
      end_age: last.age,
      burden_user_end: last.cumulativeBurdenUser,
      burden_who_end: last.cumulativeBurdenWho,
    },
    curve,
  };
}

export const MEDICAL_DISCLAIMER_V11_TH =
  'ผลลัพธ์นี้เป็นการเปรียบเทียบเชิงประมาณเพื่อให้ความรู้ ไม่ใช่การวินิจฉัยหรือคำทำนายสุขภาพรายบุคคล ตัวเลขอิงงานวิจัยระดับประชากร (เพิ่มประมาณ 8% ต่อทุก 10 µg/m³ ของฝุ่นเฉลี่ยระยะยาว) และสมมติฐานเรื่องพฤติกรรมที่คุณตอบ ซึ่งมีความไม่แน่นอน ความเสี่ยงจริงขึ้นกับพันธุกรรม โรคประจำตัว และปัจจัยอื่น หากมีโรคหัวใจ ปอด หรืออาการผิดปกติ โปรดปรึกษาแพทย์';

export const MEDICAL_DISCLAIMER_SHORT_TH =
  'ค่าประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้ ไม่ใช่การวินิจฉัยทางการแพทย์';

export const MEDICAL_DISCLAIMER_FULL_TH =
  'ผลลัพธ์นี้เป็นค่าประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้เกี่ยวกับผลกระทบของฝุ่น PM2.5 เท่านั้น ไม่ใช่การวินิจฉัยทางการแพทย์และไม่ใช่ข้อเท็จจริงทางการแพทย์ หากมีอาการผิดปกติทางระบบทางเดินหายใจควรปรึกษาแพทย์';

/**
 * คำนวณความเสี่ยงฝั่ง client สำหรับโหมด offline/fallback เมื่อยังไม่ได้ต่อ Supabase Edge Functions
 * ใช้ config เดียวกับ backend (src/config/risk-weights.config.ts)
 */
export function calculateLocalRiskFallback(
  rawAvgPm25Lookback: number,
  rawActualDataDays: number,
  profile: HealthProfileFormState | null,
): RiskResultData {
  // Sanitize ให้ตรงกับ backend (supabase/functions/_shared/risk-engine.ts) ทุกประการ
  // ถูกบังคับด้วย tests/backend/risk-contract.test.ts
  const avgPm25Lookback =
    Number.isFinite(rawAvgPm25Lookback) && rawAvgPm25Lookback >= 0
      ? rawAvgPm25Lookback
      : 0;
  const actualDataDays =
    Number.isFinite(rawActualDataDays) && rawActualDataDays >= 0
      ? Math.floor(rawActualDataDays)
      : 0;

  const usedDefaultAge = profile?.age === null || profile?.age === undefined;
  const effectiveAge = usedDefaultAge
    ? RISK_MODEL_CONFIG.defaultAgeWhenOmitted
    : Math.min(120, Math.max(0, Math.round(profile!.age!)));

  const outdoorHours = profile?.outdoor_hours ?? '1_to_3h';
  const smokingStatus = profile?.smoking_status ?? 'never';
  const chronicConditions = Array.isArray(profile?.chronic_conditions)
    ? Array.from(new Set(profile.chronic_conditions))
    : [];
  const protectionMethods = Array.isArray(profile?.protection_methods)
    ? Array.from(new Set(profile.protection_methods))
    : [];

  const rawReduction = protectionMethods.reduce(
    (sum, m) => sum + (RISK_MODEL_CONFIG.protectionReduction[m] ?? 0),
    0,
  );
  const appliedReduction = Math.min(
    rawReduction,
    RISK_MODEL_CONFIG.maxProtectionReduction,
  );
  const effectivePm25Raw =
    avgPm25Lookback *
    RISK_MODEL_CONFIG.outdoorMultiplier[outdoorHours] *
    (1 - appliedReduction);

  // ค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์
  const equivalentCigarettes = Math.round(
    (effectivePm25Raw / RISK_MODEL_CONFIG.cigarettePm25EquivalentUgM3) *
      actualDataDays,
  );

  const envScore = Math.min(
    RISK_MODEL_CONFIG.maxEnvScore,
    (effectivePm25Raw / RISK_MODEL_CONFIG.envSaturationPm25UgM3) *
      RISK_MODEL_CONFIG.maxEnvScore,
  );
  const maxCondBonus =
    chronicConditions.length > 0
      ? Math.max(
          ...chronicConditions.map(
            (c) => RISK_MODEL_CONFIG.conditionBonus[c] ?? 0,
          ),
        )
      : 0;
  const ageBonus =
    effectiveAge < 15
      ? RISK_MODEL_CONFIG.ageBonus.under15
      : effectiveAge >= 60
        ? RISK_MODEL_CONFIG.ageBonus.age60Plus
        : RISK_MODEL_CONFIG.ageBonus.age15to59;
  const personalScore = Math.min(
    RISK_MODEL_CONFIG.maxPersonalScore,
    maxCondBonus + RISK_MODEL_CONFIG.smokingBonus[smokingStatus] + ageBonus,
  );

  const vulnerabilityScore = Math.min(
    100,
    Math.max(0, Math.round(envScore + personalScore)),
  );
  const riskLevel = getRiskLevelFromScore(vulnerabilityScore);
  const extraYears = Math.round(
    (vulnerabilityScore / 100) * RISK_MODEL_CONFIG.maxExtraLungYears,
  );

  return {
    vulnerability_score: vulnerabilityScore,
    risk_level: riskLevel,
    simulated_lung_age: effectiveAge + extraYears,
    equivalent_cigarettes: equivalentCigarettes,
    effective_pm25: Math.round(effectivePm25Raw * 100) / 100,
    avg_pm25_lookback: Math.round(avgPm25Lookback * 100) / 100,
    actual_data_days: actualDataDays,
    formula_version: RISK_MODEL_CONFIG.version,
    is_partial_history: actualDataDays < RISK_MODEL_CONFIG.lookbackDays,
    used_default_age: usedDefaultAge,
    assumptions: {
      effective_age: effectiveAge,
      outdoor_hours: outdoorHours,
      smoking_status: smokingStatus,
      protection_reduction_applied: Math.round(appliedReduction * 100) / 100,
      env_score: Math.round(envScore * 100) / 100,
      personal_score: Math.round(personalScore * 100) / 100,
    },
    disclaimer: MEDICAL_DISCLAIMER_FULL_TH,
  };
}

export interface ProjectedLungMetrics {
  yearsAhead: number;
  projectedScore: number;
  projectedRiskLevel: RiskLevel;
  projectedLungAge: number;
  projectedCigarettes: number;
  extraYearsVsActual: number;
}

/**
 * จำลองแนวโน้มล่วงหน้า 0–3 ปีสำหรับ Interactive 3-Year Time-Lapse Slider
 * กรณีไม่ได้ป้องกันเพิ่มเติมเมื่ออยู่ในพื้นที่ที่มีค่าฝุ่นระดับเดียวกัน
 */
export function projectFutureRisk(
  baseRisk: RiskResultData,
  yearsAhead: number,
): ProjectedLungMetrics {
  const clampedYears = Math.min(3, Math.max(0, yearsAhead));
  const ratio = clampedYears / 3;

  // คำนวณอัตราการรับฝุ่นต่อวันแบบกรณีไม่ป้องกันเพิ่ม (unprotected projection)
  const dailyCigarettesRate =
    baseRisk.actual_data_days > 0
      ? baseRisk.equivalent_cigarettes / baseRisk.actual_data_days
      : baseRisk.effective_pm25 /
        RISK_MODEL_CONFIG.cigarettePm25EquivalentUgM3;

  const additionalDays = Math.round(clampedYears * 365);
  const projectedCigarettes = Math.round(
    baseRisk.equivalent_cigarettes + dailyCigarettesRate * additionalDays,
  );

  // คะแนนความเปราะบางสะสมเพิ่มขึ้นตามระยะเวลาที่รับสัมผัสต่อเนื่อง (เพดาน 100)
  const cumulativeEnvDelta = Math.round(
    ratio * (baseRisk.assumptions.env_score * 0.35),
  );
  const projectedScore = Math.min(
    100,
    Math.max(0, baseRisk.vulnerability_score + cumulativeEnvDelta),
  );
  const projectedRiskLevel = getRiskLevelFromScore(projectedScore);

  const ageGrowth = Math.round(clampedYears);
  const extraYearsFromExposure = Math.round(
    (projectedScore / 100) * RISK_MODEL_CONFIG.maxExtraLungYears,
  );
  const projectedLungAge =
    baseRisk.assumptions.effective_age + ageGrowth + extraYearsFromExposure;
  const extraYearsVsActual =
    projectedLungAge - (baseRisk.assumptions.effective_age + ageGrowth);

  return {
    yearsAhead: clampedYears,
    projectedScore,
    projectedRiskLevel,
    projectedLungAge,
    projectedCigarettes,
    extraYearsVsActual,
  };
}
