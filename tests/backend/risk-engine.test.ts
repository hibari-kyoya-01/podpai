import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RISK_MODEL_CONFIG } from '../../src/config/risk-weights.config.ts';
import {
  calculateLungRisk,
  mapScoreToRiskLevel,
} from '../../supabase/functions/_shared/risk-engine.ts';

describe('calculateLungRisk (Pure Risk Calculation Engine)', () => {
  it('computes baseline risk accurately when health profile is completely omitted (optional)', () => {
    const result = calculateLungRisk({
      avgPm25Lookback: 25,
      actualDataDays: 1095,
      profile: null,
    });

    // outdoor default = 1_to_3h (0.85), reduction = 0 -> effective = 21.25
    assert.equal(result.effective_pm25, 21.25);
    assert.equal(result.used_default_age, true);
    assert.equal(result.assumptions.effective_age, 30);
    // eq cigarettes = round((21.25 / 22) * 1095) = round(1057.67) = 1058
    assert.equal(result.equivalent_cigarettes, 1058);
    // envScore = (21.25 / 50) * 60 = 25.5, personal = 0 -> score = 26 (moderate)
    assert.equal(result.vulnerability_score, 26);
    assert.equal(result.risk_level, 'moderate');
    // extraYears = round((26 / 100) * 12) = 3 -> 30 + 3 = 33
    assert.equal(result.simulated_lung_age, 33);
    assert.equal(result.is_partial_history, false);
    assert.equal(result.formula_version, RISK_MODEL_CONFIG.version);
    assert.match(result.disclaimer, /ค่าประมาณเชิงเปรียบเทียบ/);
    assert.doesNotMatch(result.disclaimer, /แม่นยำ 100%/);
  });

  it('handles healthy user with no chronic conditions and strong protection', () => {
    const result = calculateLungRisk({
      avgPm25Lookback: 20,
      actualDataDays: 1095,
      profile: {
        age: 28,
        gender: 'female',
        chronic_conditions: ['none'],
        smoking_status: 'never',
        outdoor_hours: 'under_1h',
        protection_methods: ['n95_mask', 'air_purifier_home'],
      },
    });

    // reduction = 0.35 + 0.20 = 0.55; outdoor = 0.65
    // effective = 20 * 0.65 * (1 - 0.55) = 5.85
    assert.equal(result.effective_pm25, 5.85);
    assert.equal(result.assumptions.protection_reduction_applied, 0.55);
    assert.equal(result.vulnerability_score, 7);
    assert.equal(result.risk_level, 'low');
    assert.equal(result.simulated_lung_age, 29);
  });

  it('applies age vulnerability bonuses for very young (<15) and elderly (>=60)', () => {
    const child = calculateLungRisk({
      avgPm25Lookback: 20,
      actualDataDays: 1095,
      profile: {
        age: 6,
        chronic_conditions: ['none'],
        smoking_status: 'never',
        outdoor_hours: '1_to_3h',
        protection_methods: [],
      },
    });

    const adult = calculateLungRisk({
      avgPm25Lookback: 20,
      actualDataDays: 1095,
      profile: {
        age: 35,
        chronic_conditions: ['none'],
        smoking_status: 'never',
        outdoor_hours: '1_to_3h',
        protection_methods: [],
      },
    });

    const senior = calculateLungRisk({
      avgPm25Lookback: 20,
      actualDataDays: 1095,
      profile: {
        age: 72,
        chronic_conditions: ['none'],
        smoking_status: 'never',
        outdoor_hours: '1_to_3h',
        protection_methods: [],
      },
    });

    assert.equal(child.assumptions.personal_score, 8);
    assert.equal(adult.assumptions.personal_score, 0);
    assert.equal(senior.assumptions.personal_score, 12);
    assert.ok(senior.vulnerability_score > child.vulnerability_score);
    assert.ok(child.vulnerability_score > adult.vulnerability_score);
  });

  it('caps protection reduction at 0.60 and deduplicates repeated protection items', () => {
    const result = calculateLungRisk({
      avgPm25Lookback: 40,
      actualDataDays: 1095,
      profile: {
        age: 30,
        outdoor_hours: '1_to_3h',
        protection_methods: [
          'n95_mask',
          'n95_mask',
          'surgical_mask',
          'air_purifier_home',
          'air_purifier_work',
        ],
      },
    });

    assert.equal(result.assumptions.protection_reduction_applied, 0.6);
    // 40 * 0.85 * (1 - 0.60) = 13.6
    assert.equal(result.effective_pm25, 13.6);
  });

  it('caps env score at 60 and personal score at 40 (total max 100)', () => {
    const extreme = calculateLungRisk({
      avgPm25Lookback: 120,
      actualDataDays: 1095,
      profile: {
        age: 80,
        chronic_conditions: ['copd', 'asthma', 'cardiovascular'],
        smoking_status: 'regular',
        outdoor_hours: 'over_6h',
        protection_methods: ['cloth_or_none'],
      },
    });

    assert.equal(extreme.assumptions.env_score, 60);
    assert.equal(extreme.assumptions.personal_score, 40);
    assert.equal(extreme.vulnerability_score, 100);
    assert.equal(extreme.risk_level, 'critical');
    assert.equal(extreme.simulated_lung_age, 92); // 80 + 12
  });

  it('scales equivalent cigarettes by actualDataDays when historical data is partial', () => {
    const partial = calculateLungRisk({
      avgPm25Lookback: 22,
      actualDataDays: 180,
      profile: {
        age: 30,
        outdoor_hours: '1_to_3h',
      },
    });

    assert.equal(partial.is_partial_history, true);
    assert.equal(partial.actual_data_days, 180);
    // effective = 22 * 0.85 = 18.7; round((18.7 / 22) * 180) = 153
    assert.equal(partial.equivalent_cigarettes, 153);
  });

  it('handles zero PM2.5 and zero days safely without NaN', () => {
    const zero = calculateLungRisk({
      avgPm25Lookback: 0,
      actualDataDays: 0,
      profile: { age: 0 },
    });

    assert.equal(zero.effective_pm25, 0);
    assert.equal(zero.equivalent_cigarettes, 0);
    assert.equal(zero.vulnerability_score, 8); // age 0 -> under15 bonus 8
    assert.equal(zero.risk_level, 'low');
    assert.equal(zero.simulated_lung_age, 1);
  });

  it('maps score boundaries to the 4 risk levels accurately', () => {
    assert.equal(mapScoreToRiskLevel(0), 'low');
    assert.equal(mapScoreToRiskLevel(25), 'low');
    assert.equal(mapScoreToRiskLevel(26), 'moderate');
    assert.equal(mapScoreToRiskLevel(50), 'moderate');
    assert.equal(mapScoreToRiskLevel(51), 'high');
    assert.equal(mapScoreToRiskLevel(75), 'high');
    assert.equal(mapScoreToRiskLevel(76), 'critical');
    assert.equal(mapScoreToRiskLevel(100), 'critical');
  });
});
