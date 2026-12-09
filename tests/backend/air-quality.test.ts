import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  aggregateHourlyOpenMeteoToDaily,
  getAirQualityForecastForLocation,
  getAirQualityForLocation,
  type AirQualityCacheRepository,
} from '../../supabase/functions/_shared/air-quality.ts';
import { AppError } from '../../supabase/functions/_shared/errors.ts';
import type { AirQualityDayRecord } from '../../supabase/functions/_shared/types.ts';

function createMemoryCacheRepo(
  initialFresh: AirQualityDayRecord[] = [],
  initialStale: AirQualityDayRecord[] = [],
): AirQualityCacheRepository & { upserted: AirQualityDayRecord[] } {
  const upserted: AirQualityDayRecord[] = [];
  return {
    upserted,
    async getRecords(_lat, _lng, start, end, onlyFresh) {
      const source = onlyFresh ? initialFresh : initialStale;
      return source.filter((r) => r.data_date >= start && r.data_date <= end);
    },
    async upsertRecords(_lat, _lng, records) {
      upserted.push(...records);
    },
  };
}

describe('Air Quality Service (Cache-first + Open-Meteo + Air4Thai fallback)', () => {
  it('aggregates hourly Open-Meteo PM2.5 into daily averages and skips nulls', () => {
    const records = aggregateHourlyOpenMeteoToDaily(
      [
        '2026-12-01T00:00',
        '2026-12-01T01:00',
        '2026-12-01T02:00',
        '2026-12-08T00:00',
      ],
      [10, null, 20, 45],
      '2026-12-08',
    );

    assert.equal(records.length, 2);
    assert.deepEqual(records[0], {
      data_date: '2026-12-01',
      pm25_avg: 15,
      pm25_max: 20,
      source: 'open_meteo',
      is_historical: true,
    });
    assert.deepEqual(records[1], {
      data_date: '2026-12-08',
      pm25_avg: 45,
      pm25_max: 45,
      source: 'open_meteo',
      is_historical: false,
    });
  });

  it('returns cached records without calling external fetch on sufficient cache hit', async () => {
    const now = new Date('2026-12-08T05:00:00.000Z');
    const cachedDays: AirQualityDayRecord[] = Array.from(
      { length: 10 },
      (_, idx) => ({
        data_date: `2026-11-${String(29 + idx).padStart(2, '0')}`.replace(
          '2026-11-31',
          '2026-12-01',
        ),
        pm25_avg: 30,
        pm25_max: 40,
        source: 'open_meteo',
        is_historical: idx < 8,
      }),
    );
    cachedDays[9].data_date = '2026-12-08';
    const cachedWithForecast: AirQualityDayRecord[] = [
      ...cachedDays,
      {
        data_date: '2026-12-09',
        pm25_avg: 32,
        pm25_max: 40,
        source: 'open_meteo',
        is_historical: false,
      },
      {
        data_date: '2026-12-10',
        pm25_avg: 34,
        pm25_max: 42,
        source: 'open_meteo',
        is_historical: false,
      },
    ];

    let fetchCalls = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCalls++;
      throw new Error('Should not be called on cache hit');
    };

    const summary = await getAirQualityForLocation({
      lat: 13.7563,
      lng: 100.5018,
      lookbackDays: 10,
      cacheRepo: createMemoryCacheRepo(cachedWithForecast),
      fetchImpl: mockFetch,
      now,
    });

    assert.equal(fetchCalls, 0);
    assert.equal(summary.cache_hit, true);
    assert.equal(summary.forecast_summary.cache_hit, true);
    assert.equal(summary.data_source, 'open_meteo');
    assert.equal(summary.avg_pm25_lookback, 30);
  });

  it('retries Open-Meteo on 503 and succeeds on subsequent attempt', async () => {
    let historicalAttempts = 0;
    const cacheRepo = createMemoryCacheRepo();
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('forecast_days=3')) {
        return new Response(
          JSON.stringify({
            hourly: {
              time: ['2026-12-08T00:00', '2026-12-09T00:00', '2026-12-10T00:00'],
              pm2_5: [36, 38, 40],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      historicalAttempts++;
      if (historicalAttempts === 1) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          hourly: {
            time: ['2026-12-07T00:00', '2026-12-08T00:00'],
            pm2_5: [24, 36],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const summary = await getAirQualityForLocation({
      lat: 18.7883,
      lng: 98.9853,
      lookbackDays: 1095,
      cacheRepo,
      fetchImpl: mockFetch,
      now: new Date('2026-12-08T05:00:00.000Z'),
      openMeteoRetryOptions: { maxAttempts: 2, baseDelayMs: 1 },
    });

    assert.equal(historicalAttempts, 2);
    assert.equal(summary.cache_hit, false);
    assert.equal(summary.avg_pm25_lookback, 30);
    assert.equal(summary.actual_data_days, 2);
    assert.equal(summary.is_partial_history, true);
    assert.equal(summary.forecast_3d.length, 3);
    assert.equal(cacheRepo.upserted.length, 5);
  });

  it('falls back to Air4Thai nearest station when Open-Meteo fails and no cache exists', async () => {
    const cacheRepo = createMemoryCacheRepo();
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('open-meteo.com')) {
        return new Response('Gateway Timeout', { status: 504 });
      }
      // Air4Thai fallback response
      return new Response(
        JSON.stringify({
          stations: [
            {
              lat: '18.80',
              long: '98.99',
              AQILast: { date: '2026-12-08', PM25: { value: '52.4' } },
            },
            {
              lat: '13.75',
              long: '100.50',
              AQILast: { date: '2026-12-08', PM25: { value: '28.0' } },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const summary = await getAirQualityForLocation({
      lat: 13.7563,
      lng: 100.5018,
      lookbackDays: 1095,
      cacheRepo,
      fetchImpl: mockFetch,
      now: new Date('2026-12-08T05:00:00.000Z'),
      openMeteoRetryOptions: { maxAttempts: 2, baseDelayMs: 1 },
    });

    assert.equal(summary.data_source, 'air4thai');
    assert.equal(summary.is_realtime_fallback, true);
    assert.equal(summary.avg_pm25_lookback, 28);
    assert.equal(summary.actual_data_days, 1);
    assert.equal(summary.is_partial_history, true);
  });

  it('throws AIR_QUALITY_UNAVAILABLE when both Open-Meteo and Air4Thai fail', async () => {
    const mockFetch: typeof fetch = async () => {
      return new Response('Down', { status: 500 });
    };

    await assert.rejects(
      () =>
        getAirQualityForLocation({
          lat: 13.7563,
          lng: 100.5018,
          cacheRepo: createMemoryCacheRepo(),
          fetchImpl: mockFetch,
          openMeteoRetryOptions: { maxAttempts: 1, baseDelayMs: 1 },
        }),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === 'AIR_QUALITY_UNAVAILABLE' &&
        err.status === 503,
    );
  });

  it('fetches forecast_days=3 alongside historical without polluting lookback average', async () => {
    const now = new Date('2026-12-08T05:00:00.000Z');
    const cacheRepo = createMemoryCacheRepo();
    const calledUrls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      if (url.includes('forecast_days=3')) {
        assert.equal(url.includes('start_date='), false);
        return new Response(
          JSON.stringify({
            hourly: {
              time: [
                '2026-12-08T00:00',
                '2026-12-09T00:00',
                '2026-12-10T00:00',
              ],
              pm2_5: [25, 40, 55],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          hourly: {
            time: ['2026-12-07T00:00', '2026-12-08T00:00'],
            pm2_5: [15, 25],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const summary = await getAirQualityForLocation({
      lat: 13.7563,
      lng: 100.5018,
      lookbackDays: 1095,
      cacheRepo,
      fetchImpl: mockFetch,
      now,
      openMeteoRetryOptions: { maxAttempts: 1, baseDelayMs: 1 },
    });

    assert.equal(calledUrls.some((u) => u.includes('forecast_days=3')), true);
    // avg_pm25_lookback must ONLY average Dec 7 (15) & Dec 8 (25) = 20, NOT Dec 9/10!
    assert.equal(summary.avg_pm25_lookback, 20);
    assert.equal(summary.actual_data_days, 2);
    assert.equal(summary.forecast_3d.length, 3);
    assert.equal(summary.forecast_summary.trend, 'rising');
    assert.equal(summary.forecast_summary.peak_pm25_avg, 55);
    assert.equal(summary.forecast_summary.peak_date, '2026-12-10');
    assert.equal(summary.forecast_summary.advance_alert_recommended, true);
  });

  it('degrades gracefully when forecast_days=3 fails while historical succeeds', async () => {
    const now = new Date('2026-12-08T05:00:00.000Z');
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('forecast_days=3')) {
        return new Response('Forecast Unavailable', { status: 503 });
      }
      return new Response(
        JSON.stringify({
          hourly: {
            time: ['2026-12-07T00:00', '2026-12-08T00:00'],
            pm2_5: [18, 22],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const summary = await getAirQualityForLocation({
      lat: 13.7563,
      lng: 100.5018,
      lookbackDays: 1095,
      cacheRepo: createMemoryCacheRepo(),
      fetchImpl: mockFetch,
      now,
      openMeteoRetryOptions: { maxAttempts: 1, baseDelayMs: 1 },
    });

    assert.equal(summary.avg_pm25_lookback, 20);
    assert.deepEqual(summary.forecast_3d, []);
    assert.equal(summary.forecast_summary.trend, 'unknown');
    assert.equal(summary.forecast_summary.advance_alert_recommended, false);
  });

  it('supports forecast-only lookup with cache hit for LINE advance alerts', async () => {
    const now = new Date('2026-12-08T05:00:00.000Z');
    const cachedForecast: AirQualityDayRecord[] = [
      { data_date: '2026-12-08', pm25_avg: 35, pm25_max: 40, source: 'open_meteo', is_historical: false },
      { data_date: '2026-12-09', pm25_avg: 28, pm25_max: 32, source: 'open_meteo', is_historical: false },
      { data_date: '2026-12-10', pm25_avg: 18, pm25_max: 22, source: 'open_meteo', is_historical: false },
    ];

    let fetchCalled = false;
    const forecast = await getAirQualityForecastForLocation({
      lat: 13.7563,
      lng: 100.5018,
      alertThreshold: 37.5,
      cacheRepo: createMemoryCacheRepo(cachedForecast),
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error('Should not fetch when forecast cache hits');
      },
      now,
    });

    assert.equal(fetchCalled, false);
    assert.equal(forecast.cache_hit, true);
    assert.equal(forecast.trend, 'improving');
    assert.equal(forecast.advance_alert_recommended, false);
    assert.equal(forecast.peak_pm25_avg, 35);
  });
});

describe('daily_series (v1.1 additive)', () => {
  it('summary exposes valid daily values sorted by date for the heatmap', async () => {
    const { summarizeAirQualityRecords } = await import('../../supabase/functions/_shared/air-quality.ts');
    const records: AirQualityDayRecord[] = [
      { data_date: '2026-01-02', pm25_avg: 40.26, pm25_max: 50, source: 'open_meteo', is_historical: true },
      { data_date: '2026-01-01', pm25_avg: 12, pm25_max: 20, source: 'open_meteo', is_historical: true },
      { data_date: '2026-01-03', pm25_avg: null, pm25_max: null, source: 'open_meteo', is_historical: true },
    ];
    const s = summarizeAirQualityRecords(records, 13.75, 100.5, 365, {
      cacheHit: true,
      isRealtimeFallback: false,
      dataSource: 'open_meteo',
    });
    assert.deepEqual(s.daily_series, [
      { date: '2026-01-01', pm25_avg: 12 },
      { date: '2026-01-02', pm25_avg: 40.3 },
    ]);
  });
});
