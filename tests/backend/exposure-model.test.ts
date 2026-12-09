import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDaySegments,
  classifyDailyPm25,
  countDailyBands,
  curveTo78,
  effMultiplier,
  lastNDays,
  relativeRisk,
} from '../../src/lib/exposure-model.ts';
import { EMPTY_ANSWERS, type QuestionnaireAnswers } from '../../src/types/questionnaire.ts';

const ans = (over: Partial<QuestionnaireAnswers> = {}): QuestionnaireAnswers => ({
  ...EMPTY_ANSWERS,
  ...over,
});

describe('exposure-model v1.1', () => {
  it('day segments always sum to 24 hours and keep minimum home time', () => {
    const cases = [
      ans(),
      ans({ outdoor_duration: 'almost_all_day', commute_duration: 'over_90', outdoor_exercise_freq: '5_plus' }),
      ans({ commute_mode: 'wfh' }),
      ans({ workplace_type: 'outdoor', outdoor_duration: 'almost_all_day' }),
    ];
    for (const c of cases) {
      const segs = buildDaySegments(c);
      const total = segs.reduce((s, x) => s + x.hours, 0);
      assert.ok(Math.abs(total - 24) < 1e-9, `total=${total}`);
      assert.ok((segs.find((s) => s.id === 'home')?.hours ?? 0) >= 8);
    }
  });

  it('empty answers still produce a finite multiplier (health data optional)', () => {
    const M = effMultiplier(ans());
    assert.ok(Number.isFinite(M) && M > 0 && M < 2);
  });

  it('protective toggles lower M; risky habits raise it', () => {
    const base = ans({ outdoor_duration: 'half_day', commute_mode: 'motorcycle' });
    const M0 = effMultiplier(base);
    assert.ok(effMultiplier({ ...base, mask_type: 'n95', mask_fit: 'tight_checked' }) < M0);
    assert.ok(effMultiplier({ ...base, air_purifier: 'continuous' }) < M0);
    assert.ok(effMultiplier({ ...base, check_aqi_habit: 'daily' }) < M0);
    assert.ok(effMultiplier({ ...base, close_window_high_pm: 'always', residence_enclosure: 'open_house' }) <
      effMultiplier({ ...base, close_window_high_pm: 'never', residence_enclosure: 'open_house' }));
    assert.ok(effMultiplier({ ...base, indoor_sources: ['cigarette', 'incense'] }) > M0);
  });

  it('indoor source addition is capped at 0.80', () => {
    const many = ans({ indoor_sources: ['cigarette', 'incense', 'heavy_cooking', 'burning_waste'] });
    const none = ans();
    const diff = effMultiplier(many) - effMultiplier(none);
    assert.ok(diff <= 0.8 + 1e-9);
    assert.ok(Math.abs(diff - 0.6) < 1e-3); // 4 แหล่ง × 0.15
  });

  it('RR is 1 at or below the WHO guideline and 1.08 per +10 µg/m³', () => {
    assert.equal(relativeRisk(5, 1, 1).mean, 1);
    assert.equal(relativeRisk(3, 1, 1).mean, 1);
    assert.equal(relativeRisk(15, 1, 1).mean, 1.08);
    const r = relativeRisk(35, 1, 1);
    assert.ok(r.lower <= r.mean && r.mean <= r.upper);
    assert.ok(relativeRisk(35, 1, 1.3).mean > r.mean);
  });

  it('RR is capped at 3.5 and safe on bad input', () => {
    assert.equal(relativeRisk(10000, 1, 1.3).upper, 3.5);
    assert.equal(relativeRisk(Number.NaN, 1, 1).mean, 1);
    assert.equal(relativeRisk(-20, -1, 0).mean, 1);
  });

  it('curveTo78 runs from current age to 78 and is monotonic', () => {
    const pts = curveTo78(30, 30, 0.7, 1);
    assert.equal(pts[0].age, 30);
    assert.equal(pts.at(-1)?.age, 78);
    assert.equal(pts.length, 49);
    for (let i = 1; i < pts.length; i++) {
      assert.ok(pts[i].cumulativeBurdenUser >= pts[i - 1].cumulativeBurdenUser);
    }
    assert.equal(pts.at(-1)?.cumulativeBurdenWho, 5 * 49);
    assert.equal(curveTo78(null, 30, 1, 1)[0].age, 30); // ไม่กรอกอายุ → 30
    assert.equal(curveTo78(200, 30, 1, 1)[0].age, 77);
  });

  it('daily bands follow ≤25 / 25.1–37.5 / >37.5', () => {
    assert.equal(classifyDailyPm25(25), 'low');
    assert.equal(classifyDailyPm25(25.1), 'medium');
    assert.equal(classifyDailyPm25(37.5), 'medium');
    assert.equal(classifyDailyPm25(37.6), 'high');
    assert.equal(classifyDailyPm25(null), 'missing');
    const counts = countDailyBands([
      { date: '2026-01-01', pm25: 10 },
      { date: '2026-01-02', pm25: 30 },
      { date: '2026-01-03', pm25: 80 },
      { date: '2026-01-04', pm25: null },
    ]);
    assert.deepEqual(counts, { high: 1, medium: 1, low: 1, missing: 1 });
  });

  it('lastNDays keeps the most recent days in date order', () => {
    const s = [
      { date: '2026-01-03', pm25: 3 },
      { date: '2026-01-01', pm25: 1 },
      { date: '2026-01-02', pm25: 2 },
    ];
    assert.deepEqual(lastNDays(s, 2).map((d) => d.date), ['2026-01-02', '2026-01-03']);
  });
});
