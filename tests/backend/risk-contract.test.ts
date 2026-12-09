import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateLocalRiskFallback } from '../../src/lib/local-calculator.ts';
import type { HealthProfileFormState } from '../../src/types/lung-simulator.ts';
import { calculateLungRisk } from '../../supabase/functions/_shared/risk-engine.ts';
import type { HealthProfileInput } from '../../supabase/functions/_shared/types.ts';

interface ContractScenario {
  name: string;
  avgPm25: number;
  actualDays: number;
  profile: HealthProfileFormState | null;
}

const SCENARIOS: ContractScenario[] = [
  {
    name: 'omitted health profile (null)',
    avgPm25: 25,
    actualDays: 1095,
    profile: null,
  },
  {
    name: 'child age 8 with allergic_rhinitis and surgical_mask',
    avgPm25: 32.5,
    actualDays: 1095,
    profile: {
      age: 8,
      gender: 'male',
      chronic_conditions: ['allergic_rhinitis'],
      smoking_status: 'never',
      outdoor_hours: '1_to_3h',
      protection_methods: ['surgical_mask'],
    },
  },
  {
    name: 'adult age 35 with no conditions and N95 + home purifier',
    avgPm25: 45,
    actualDays: 1095,
    profile: {
      age: 35,
      gender: 'female',
      chronic_conditions: ['none'],
      smoking_status: 'former',
      outdoor_hours: 'under_1h',
      protection_methods: ['n95_mask', 'air_purifier_home'],
    },
  },
  {
    name: 'elderly age 72 with COPD + regular smoking + over_6h outdoor',
    avgPm25: 85,
    actualDays: 1095,
    profile: {
      age: 72,
      gender: 'male',
      chronic_conditions: ['copd', 'cardiovascular'],
      smoking_status: 'regular',
      outdoor_hours: 'over_6h',
      protection_methods: ['cloth_or_none'],
    },
  },
  {
    name: 'max protection reduction cap (0.60) with all protections',
    avgPm25: 50,
    actualDays: 1095,
    profile: {
      age: 29,
      gender: 'other',
      chronic_conditions: ['asthma'],
      smoking_status: 'secondhand',
      outdoor_hours: '3_to_6h',
      protection_methods: [
        'n95_mask',
        'surgical_mask',
        'air_purifier_home',
        'air_purifier_work',
      ],
    },
  },
  {
    name: 'partial history (90 days) with occasional smoking',
    avgPm25: 22,
    actualDays: 90,
    profile: {
      age: 40,
      gender: 'prefer_not_to_say',
      chronic_conditions: [],
      smoking_status: 'occasional',
      outdoor_hours: '1_to_3h',
      protection_methods: [],
    },
  },
  {
    name: 'boundary age 0 and zero PM2.5 / zero days',
    avgPm25: 0,
    actualDays: 0,
    profile: {
      age: 0,
      gender: 'prefer_not_to_say',
      chronic_conditions: [],
      smoking_status: 'never',
      outdoor_hours: 'under_1h',
      protection_methods: [],
    },
  },
  {
    name: 'boundary age 60 threshold',
    avgPm25: 18.4,
    actualDays: 730,
    profile: {
      age: 60,
      gender: 'female',
      chronic_conditions: ['cardiovascular'],
      smoking_status: 'never',
      outdoor_hours: '3_to_6h',
      protection_methods: ['air_purifier_work'],
    },
  },
];

describe('Risk Calculation Contract Test (Backend risk-engine vs Frontend local-calculator)', () => {
  for (const s of SCENARIOS) {
    it(`produces identical outputs for: ${s.name}`, () => {
      const backendResult = calculateLungRisk({
        avgPm25Lookback: s.avgPm25,
        actualDataDays: s.actualDays,
        profile: s.profile as HealthProfileInput | null,
      });

      const frontendResult = calculateLocalRiskFallback(
        s.avgPm25,
        s.actualDays,
        s.profile,
      );

      assert.equal(frontendResult.vulnerability_score, backendResult.vulnerability_score);
      assert.equal(frontendResult.risk_level, backendResult.risk_level);
      assert.equal(frontendResult.simulated_lung_age, backendResult.simulated_lung_age);
      assert.equal(frontendResult.equivalent_cigarettes, backendResult.equivalent_cigarettes);
      assert.equal(frontendResult.effective_pm25, backendResult.effective_pm25);
      assert.equal(frontendResult.avg_pm25_lookback, backendResult.avg_pm25_lookback);
      assert.equal(frontendResult.actual_data_days, backendResult.actual_data_days);
      assert.equal(frontendResult.formula_version, backendResult.formula_version);
      assert.equal(frontendResult.is_partial_history, backendResult.is_partial_history);
      assert.equal(frontendResult.used_default_age, backendResult.used_default_age);
      assert.deepEqual(frontendResult.assumptions, backendResult.assumptions);
    });
  }
});
