import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  THAI_LOCATIONS,
  findNearestThaiLocation,
} from '../../src/data/thailand-locations.ts';
import { isRestrictedInAppBrowser } from '../../src/lib/browser-compat.ts';
import {
  fetchAir4ThaiNearest,
  getAirQualityForLocation,
  type AirQualityCacheRepository,
} from '../../supabase/functions/_shared/air-quality.ts';
import { AppError } from '../../supabase/functions/_shared/errors.ts';
import { calculateLungRisk } from '../../supabase/functions/_shared/risk-engine.ts';

function createMemoryCacheRepo(): AirQualityCacheRepository & {
  upsertedCount: number;
} {
  const store = new Map<string, {
    data_date: string;
    pm25_avg: number | null;
    pm25_max: number | null;
    source: 'open_meteo' | 'air4thai';
    is_historical: boolean;
  }>();
  return {
    upsertedCount: 0,
    async getRecords(_lat, _lng, start, end) {
      return Array.from(store.values()).filter(
        (r) => r.data_date >= start && r.data_date <= end,
      );
    },
    async upsertRecords(_lat, _lng, records) {
      this.upsertedCount += records.length;
      for (const r of records) {
        store.set(`${r.source}:${r.data_date}`, r);
      }
    },
  };
}

describe('Step 5 Edge Cases (05-test-deploy.md)', () => {
  it('1. GPS denied fallback: every manual Thai location lies within Thailand bounds', () => {
    assert.ok(THAI_LOCATIONS.length >= 20);
    for (const loc of THAI_LOCATIONS) {
      assert.ok(loc.lat >= 5.5 && loc.lat <= 20.5, `Invalid lat for ${loc.id}`);
      assert.ok(loc.lng >= 97.3 && loc.lng <= 105.7, `Invalid lng for ${loc.id}`);
    }
    const nearest = findNearestThaiLocation(13.72, 100.69);
    assert.equal(nearest.province, 'กรุงเทพมหานคร');
  });

  it('2. Ocean / remote coordinate with no Air4Thai station within 150km returns null safely', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          stations: [
            {
              lat: '13.75',
              long: '100.50',
              AQILast: { date: '2026-12-08', PM25: { value: '25.0' } },
            },
          ],
        }),
        { status: 200 },
      );

    // กลางทะเลอันดามันห่างจากกรุงเทพฯ เกิน 150 กม.
    const res = await fetchAir4ThaiNearest(8.0, 95.0, '2026-12-08', {
      fetchImpl: mockFetch,
    });
    assert.equal(res, null);
  });

  it('3. Open-Meteo timeout/down + Air4Thai down throws 503 AIR_QUALITY_UNAVAILABLE without crashing', async () => {
    const slowOrDeadFetch: typeof fetch = async () => {
      throw new Error('ECONNRESET');
    };

    await assert.rejects(
      () =>
        getAirQualityForLocation({
          lat: 13.7563,
          lng: 100.5018,
          cacheRepo: createMemoryCacheRepo(),
          fetchImpl: slowOrDeadFetch,
          openMeteoRetryOptions: { maxAttempts: 2, baseDelayMs: 1 },
        }),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === 'AIR_QUALITY_UNAVAILABLE' &&
        err.status === 503,
    );
  });

  it('4. Partial historical PM2.5 (< 3 years) flags is_partial_history and scales cigarettes accurately', () => {
    const res = calculateLungRisk({
      avgPm25Lookback: 33,
      actualDataDays: 90,
      profile: { age: 40, outdoor_hours: '1_to_3h' },
    });

    assert.equal(res.is_partial_history, true);
    assert.equal(res.actual_data_days, 90);
    // effective = 33 * 0.85 = 28.05; round((28.05 / 22) * 90) = 115
    assert.equal(res.equivalent_cigarettes, 115);
  });

  it('5. Incomplete / skipped optional health profile still produces valid simulation', () => {
    const res = calculateLungRisk({
      avgPm25Lookback: 28,
      actualDataDays: 1095,
      profile: {
        age: null,
        gender: null,
        chronic_conditions: [],
        smoking_status: null,
        outdoor_hours: null,
        protection_methods: [],
      },
    });

    assert.equal(res.used_default_age, true);
    assert.equal(res.assumptions.effective_age, 30);
    assert.ok(res.vulnerability_score >= 0 && res.vulnerability_score <= 100);
  });

  it('6. Repeated lookups for the same rounded area reuse cache on traffic spikes', async () => {
    const cacheRepo = createMemoryCacheRepo();
    let openMeteoCalls = 0;
    const now = new Date('2026-12-08T05:00:00.000Z');

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      openMeteoCalls++;
      if (url.includes('forecast_days=3')) {
        return new Response(
          JSON.stringify({
            hourly: {
              time: ['2026-12-08T00:00', '2026-12-09T00:00', '2026-12-10T00:00'],
              pm2_5: [30, 32, 34],
            },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          hourly: {
            time: ['2026-12-06T00:00', '2026-12-07T00:00', '2026-12-08T00:00'],
            pm2_5: [25, 28, 30],
          },
        }),
        { status: 200 },
      );
    };

    // First user in Bangkok
    const first = await getAirQualityForLocation({
      lat: 13.7561,
      lng: 100.5019,
      lookbackDays: 3,
      cacheRepo,
      fetchImpl: mockFetch,
      now,
    });
    assert.equal(first.cache_hit, false);
    assert.equal(openMeteoCalls, 2);

    // Second user nearby (rounds to same 13.76, 100.50) during traffic spike -> 0 external calls
    const second = await getAirQualityForLocation({
      lat: 13.758,
      lng: 100.504,
      lookbackDays: 3,
      cacheRepo,
      fetchImpl: mockFetch,
      now,
    });
    assert.equal(second.cache_hit, true);
    assert.equal(second.forecast_summary.cache_hit, true);
    assert.equal(openMeteoCalls, 2);
  });

  it('7. Detects IG/FB/LINE in-app browsers for Result Card download fallback guidance', () => {
    assert.equal(
      isRestrictedInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21A329 Instagram 310.0.0.0',
      ),
      true,
    );
    assert.equal(
      isRestrictedInAppBrowser(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 [FBAN/EMA;FBAV/380.0.0.0]',
      ),
      true,
    );
    assert.equal(
      isRestrictedInAppBrowser(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1',
      ),
      false,
    );
  });
});
