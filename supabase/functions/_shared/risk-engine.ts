import {
  RISK_MODEL_CONFIG,
  type RiskModelConfig,
} from '../../../src/config/risk-weights.config.ts';
import type {
  ChronicCondition,
  OutdoorHours,
  ProtectionMethod,
  RiskCalculationInput,
  RiskCalculationResult,
  RiskLevel,
  SmokingStatus,
} from './types.ts';

export const MEDICAL_DISCLAIMER_TH =
  'ผลลัพธ์นี้เป็นค่าประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้เกี่ยวกับผลกระทบของฝุ่น PM2.5 เท่านั้น ไม่ใช่การวินิจฉัยทางการแพทย์และไม่ใช่ข้อเท็จจริงทางการแพทย์ หากมีอาการผิดปกติทางระบบทางเดินหายใจควรปรึกษาแพทย์';

export function mapScoreToRiskLevel(
  score: number,
  config: RiskModelConfig = RISK_MODEL_CONFIG,
): RiskLevel {
  if (score <= config.riskLevelThresholds.lowMax) return 'low';
  if (score <= config.riskLevelThresholds.moderateMax) return 'moderate';
  if (score <= config.riskLevelThresholds.highMax) return 'high';
  return 'critical';
}

function getAgeBonus(age: number, config: RiskModelConfig): number {
  if (age < 15) return config.ageBonus.under15;
  if (age >= 60) return config.ageBonus.age60Plus;
  return config.ageBonus.age15to59;
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Pure function คำนวณความเปราะบางของปอดจากค่าฝุ่น PM2.5 และข้อมูลสุขภาพ/พฤติกรรม (Optional)
 *
 * หมายเหตุสำคัญ:
 * - จำนวนบุหรี่เทียบเท่า (equivalent_cigarettes) และอายุปอดจำลอง (simulated_lung_age)
 *   เป็น "ค่าประมาณเชิงเปรียบเทียบ" ไม่ใช่ข้อเท็จจริงทางการแพทย์
 * - อ้างอิงสูตรทั้งหมดจาก docs/design/risk-model-spec.md
 */
export function calculateLungRisk(
  input: RiskCalculationInput,
  config: RiskModelConfig = RISK_MODEL_CONFIG,
): RiskCalculationResult {
  const avgPm25Lookback =
    Number.isFinite(input.avgPm25Lookback) && input.avgPm25Lookback >= 0
      ? input.avgPm25Lookback
      : 0;
  const actualDataDays =
    Number.isFinite(input.actualDataDays) && input.actualDataDays >= 0
      ? Math.floor(input.actualDataDays)
      : 0;

  const profile = input.profile ?? null;
  const usedDefaultAge =
    profile?.age === null || profile?.age === undefined;
  const effectiveAge = usedDefaultAge
    ? config.defaultAgeWhenOmitted
    : Math.min(120, Math.max(0, Math.round(profile!.age!)));

  const outdoorHours: OutdoorHours = profile?.outdoor_hours ?? '1_to_3h';
  const smokingStatus: SmokingStatus = profile?.smoking_status ?? 'never';
  const chronicConditions: ChronicCondition[] = Array.isArray(
    profile?.chronic_conditions,
  )
    ? Array.from(new Set(profile.chronic_conditions))
    : [];
  const protectionMethods: ProtectionMethod[] = Array.isArray(
    profile?.protection_methods,
  )
    ? Array.from(new Set(profile.protection_methods))
    : [];

  // ขั้นที่ 1: ค่าฝุ่นที่ร่างกายรับจริงเฉลี่ยต่อวัน (effective_pm25)
  const rawProtectionReduction = protectionMethods.reduce(
    (sum, method) => sum + (config.protectionReduction[method] ?? 0),
    0,
  );
  const appliedReduction = Math.min(
    rawProtectionReduction,
    config.maxProtectionReduction,
  );
  const outdoorFactor = config.outdoorMultiplier[outdoorHours];
  const effectivePm25Raw =
    avgPm25Lookback * outdoorFactor * (1 - appliedReduction);
  const effectivePm25 = roundToTwoDecimals(effectivePm25Raw);

  // ขั้นที่ 2: จำนวนมวนบุหรี่เทียบเท่าสะสม (equivalent_cigarettes)
  // ค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์
  const equivalentCigarettes = Math.round(
    (effectivePm25Raw / config.cigarettePm25EquivalentUgM3) * actualDataDays,
  );

  // ขั้นที่ 3: คะแนนความเปราะบางของปอด (vulnerability_score: 0-100)
  const envScore = Math.min(
    config.maxEnvScore,
    (effectivePm25Raw / config.envSaturationPm25UgM3) * config.maxEnvScore,
  );

  const maxConditionBonus =
    chronicConditions.length > 0
      ? Math.max(
          ...chronicConditions.map((cond) => config.conditionBonus[cond] ?? 0),
        )
      : 0;
  const smokingBonus = config.smokingBonus[smokingStatus];
  const ageBonus = getAgeBonus(effectiveAge, config);

  const personalScore = Math.min(
    config.maxPersonalScore,
    maxConditionBonus + smokingBonus + ageBonus,
  );

  const vulnerabilityScore = Math.min(
    100,
    Math.max(0, Math.round(envScore + personalScore)),
  );
  const riskLevel = mapScoreToRiskLevel(vulnerabilityScore, config);

  // ขั้นที่ 4: อายุปอดจำลอง (simulated_lung_age)
  // ค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์
  const extraYears = Math.round(
    (vulnerabilityScore / 100) * config.maxExtraLungYears,
  );
  const simulatedLungAge = effectiveAge + extraYears;

  return {
    vulnerability_score: vulnerabilityScore,
    risk_level: riskLevel,
    simulated_lung_age: simulatedLungAge,
    equivalent_cigarettes: equivalentCigarettes,
    effective_pm25: effectivePm25,
    avg_pm25_lookback: roundToTwoDecimals(avgPm25Lookback),
    actual_data_days: actualDataDays,
    formula_version: config.version,
    is_partial_history: actualDataDays < config.lookbackDays,
    used_default_age: usedDefaultAge,
    assumptions: {
      effective_age: effectiveAge,
      outdoor_hours: outdoorHours,
      smoking_status: smokingStatus,
      protection_reduction_applied: roundToTwoDecimals(appliedReduction),
      env_score: roundToTwoDecimals(envScore),
      personal_score: roundToTwoDecimals(personalScore),
    },
    disclaimer: MEDICAL_DISCLAIMER_TH,
  };
}

// ============================================================================
// v1.1 — Exposure / Relative Risk (ใช้ primitive ชุดเดียวกับ client จาก src/lib/exposure-model.ts)
// ============================================================================
import { RISK_MODEL_V11_VERSION } from '../../../src/config/risk-model-v1.1.config.ts';
import {
  countDailyBands,
  curveTo78,
  effMultiplier,
  lastNDays,
  relativeRisk,
  vulnerabilityMultiplier,
  type DailyPm25,
  type RiskV11Result,
} from '../../../src/lib/exposure-model.ts';
import type { QuestionnaireAnswers } from '../../../src/types/questionnaire.ts';

export function calculateRiskV11(
  answers: QuestionnaireAnswers,
  avgPm25Lookback: number,
  dailySeries: DailyPm25[],
): RiskV11Result {
  const M = effMultiplier(answers);
  const kVuln = vulnerabilityMultiplier(answers);
  const rr = relativeRisk(avgPm25Lookback, M, kVuln);
  const curve = curveTo78(answers.age, avgPm25Lookback, M, kVuln);
  const lastYear = lastNDays(dailySeries, 365);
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
    heatmap_summary: { ...countDailyBands(lastYear), days: lastYear.length },
    curve_summary: {
      start_age: first.age,
      end_age: last.age,
      burden_user_end: last.cumulativeBurdenUser,
      burden_who_end: last.cumulativeBurdenWho,
    },
    curve,
  };
}
