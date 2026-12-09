import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateLocalRiskFallback } from '../../src/lib/local-calculator.ts';
import type { HealthProfileFormState } from '../../src/types/lung-simulator.ts';
import { getRiskLevelFromScore } from '../../src/config/risk-levels.config.ts';
import {
  calculateLungRisk,
  mapScoreToRiskLevel,
} from '../../supabase/functions/_shared/risk-engine.ts';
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
  {
    name: 'negative PM2.5 and negative days are clamped to 0',
    avgPm25: -12,
    actualDays: -5,
    profile: null,
  },
  {
    name: 'NaN / Infinity inputs fall back to 0',
    avgPm25: Number.NaN,
    actualDays: Number.POSITIVE_INFINITY,
    profile: null,
  },
  {
    name: 'fractional days are floored and fractional age is rounded',
    avgPm25: 31.337,
    actualDays: 364.9,
    profile: {
      age: 14.6,
      gender: 'female',
      chronic_conditions: ['asthma', 'asthma', 'allergic_rhinitis'],
      smoking_status: null,
      outdoor_hours: null,
      protection_methods: ['n95_mask', 'n95_mask'],
    },
  },
  {
    name: 'age above 120 is clamped and extreme PM2.5 saturates scores',
    avgPm25: 999,
    actualDays: 1095,
    profile: {
      age: 150,
      gender: 'male',
      chronic_conditions: ['copd', 'asthma', 'cardiovascular', 'allergic_rhinitis'],
      smoking_status: 'regular',
      outdoor_hours: 'over_6h',
      protection_methods: [],
    },
  },
  {
    name: 'profile with all fields omitted (null) uses defaults',
    avgPm25: 40,
    actualDays: 1095,
    profile: {
      age: null,
      gender: null,
      chronic_conditions: [],
      smoking_status: null,
      outdoor_hours: null,
      protection_methods: [],
    },
  },
];

const CONDITIONS = ['none', 'allergic_rhinitis', 'asthma', 'copd', 'cardiovascular'] as const;
const SMOKING = ['never', 'former', 'secondhand', 'occasional', 'regular'] as const;
const OUTDOOR = ['under_1h', '1_to_3h', '3_to_6h', 'over_6h'] as const;
const PROTECTION = [
  'n95_mask',
  'surgical_mask',
  'cloth_or_none',
  'air_purifier_home',
  'air_purifier_work',
] as const;
const GENDERS = ['male', 'female', 'other', 'prefer_not_to_say'] as const;

/** Deterministic PRNG (mulberry32) เพื่อให้ผลทดสอบซ้ำได้ทุกครั้ง */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickSubset<T>(rand: () => number, items: readonly T[]): T[] {
  return items.filter(() => rand() < 0.35);
}

function pickOne<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)];
}

function generateRandomScenarios(count: number, seed: number): ContractScenario[] {
  const rand = mulberry32(seed);
  const out: ContractScenario[] = [];
  for (let i = 0; i < count; i++) {
    const omitProfile = rand() < 0.1;
    out.push({
      name: `random #${i}`,
      avgPm25: Math.round(rand() * 15000) / 100, // 0 - 150 µg/m³
      actualDays: Math.floor(rand() * 1200),
      profile: omitProfile
        ? null
        : {
            age: rand() < 0.15 ? null : Math.floor(rand() * 100),
            gender: rand() < 0.2 ? null : pickOne(rand, GENDERS),
            chronic_conditions: pickSubset(rand, CONDITIONS),
            smoking_status: rand() < 0.15 ? null : pickOne(rand, SMOKING),
            outdoor_hours: rand() < 0.15 ? null : pickOne(rand, OUTDOOR),
            protection_methods: pickSubset(rand, PROTECTION),
          },
    });
  }
  return out;
}

function assertSameResult(s: ContractScenario): void {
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
  // ทุก field ต้องตรงกัน 100% (ยกเว้นข้อความ disclaimer ซึ่งเป็นข้อความเดียวกันแต่ประกาศแยกไฟล์)
  const { disclaimer: _fd, ...frontendRest } = frontendResult;
  const { disclaimer: _bd, ...backendRest } = backendResult;
  assert.deepStrictEqual(frontendRest, backendRest, `Mismatch in scenario: ${s.name}`);
  assert.equal(_fd, _bd, 'Medical disclaimer text must be identical');
}

describe('Risk Calculation Contract Test (randomized sweep, seeded)', () => {
  it('backend and frontend agree on 500 randomized profiles', () => {
    for (const s of generateRandomScenarios(500, 20261209)) {
      assertSameResult(s);
    }
  });

  it('risk-level mapping is identical for every score 0-100', () => {
    for (let score = 0; score <= 100; score++) {
      assert.equal(getRiskLevelFromScore(score), mapScoreToRiskLevel(score));
    }
  });
});

describe('Risk Calculation Contract Test (Backend risk-engine vs Frontend local-calculator)', () => {
  for (const s of SCENARIOS) {
    it(`produces identical outputs for: ${s.name}`, () => {
      assertSameResult(s);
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

// ============================================================================
// v1.1 contract: calculateRiskV11 (server) ≡ calculateLocalRiskV11 (client) สำหรับคำตอบ 18 ข้อ
// ============================================================================
import { calculateLocalRiskV11 } from '../../src/lib/local-calculator.ts';
import { calculateRiskV11 } from '../../supabase/functions/_shared/risk-engine.ts';
import { QUESTION_GROUPS } from '../../src/data/questionnaire-v1.1.ts';
import { EMPTY_ANSWERS, type QuestionnaireAnswers } from '../../src/types/questionnaire.ts';

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('Risk contract v1.1 (18 questions)', () => {
  const series = Array.from({ length: 1095 }, (_, i) => ({
    date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10),
    pm25: i % 17 === 0 ? null : 5 + ((i * 37) % 90),
  }));

  it('empty answers match', () => {
    assert.deepEqual(
      calculateRiskV11(EMPTY_ANSWERS, 28.4, series),
      calculateLocalRiskV11(EMPTY_ANSWERS, 28.4, series),
    );
  });

  it('500 random 18-question answer sets match 100%', () => {
    const rand = seededRandom(1101);
    for (let n = 0; n < 500; n++) {
      const a: QuestionnaireAnswers = { ...EMPTY_ANSWERS, age: rand() < 0.1 ? null : 5 + Math.floor(rand() * 73) };
      for (const g of QUESTION_GROUPS) for (const q of g.questions) {
        if (rand() < 0.15) continue; // ไม่ตอบ
        if (q.multi) {
          (a as unknown as Record<string, unknown>)[q.key] = q.options.filter(() => rand() < 0.4).map((o) => o.value);
        } else {
          (a as unknown as Record<string, unknown>)[q.key] = q.options[Math.floor(rand() * q.options.length)].value;
        }
      }
      const pm = rand() * 80;
      assert.deepEqual(calculateRiskV11(a, pm, series), calculateLocalRiskV11(a, pm, series), `scenario ${n}`);
    }
  });

  it('v1.1 result carries its own formula_version and RR CI ordering', () => {
    const r = calculateRiskV11({ ...EMPTY_ANSWERS, commute_mode: 'motorcycle' }, 40, series);
    assert.equal(r.formula_version, '1.1.0-draft');
    assert.ok(r.rr_lower <= r.rr_mean && r.rr_mean <= r.rr_upper);
    assert.equal(r.curve_summary.end_age, 78);
    assert.equal(r.heatmap_summary.days, 365);
  });
});
