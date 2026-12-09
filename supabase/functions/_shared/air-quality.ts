import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { RISK_MODEL_CONFIG } from '../../../src/config/risk-weights.config.ts';
import { AppError } from './errors.ts';
import { logEvent } from './logger.ts';
import type {
  AirQualityDayRecord,
  AirQualitySummary,
  ForecastDayItem,
  ForecastSummary,
  ForecastTrend,
} from './types.ts';

const OPEN_METEO_AIR_QUALITY_URL =
  'https://air-quality-api.open-meteo.com/v1/air-quality';
const AIR4THAI_DEFAULT_URL =
  'http://air4thai.pcd.go.th/services/getNewAQI_JSON.php';

const HISTORICAL_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 วัน (ข้อมูลย้อนหลังไม่เปลี่ยน)
const REALTIME_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 ชั่วโมง (ข้อมูลวันนี้และพยากรณ์ 3 วัน)
const MAX_AIR4THAI_DISTANCE_KM = 150;
export const DEFAULT_FORECAST_DAYS = 3;
export const DEFAULT_ALERT_PM25_THRESHOLD = 37.5;

export interface AirQualityCacheRow extends AirQualityDayRecord {
  lat_rounded: number;
  lng_rounded: number;
  fetched_at: string;
  expires_at: string;
}

export interface AirQualityCacheRepository {
  getRecords(
    latRounded: number,
    lngRounded: number,
    startDate: string,
    endDate: string,
    onlyFresh: boolean,
  ): Promise<AirQualityDayRecord[]>;
  upsertRecords(
    latRounded: number,
    lngRounded: number,
    records: AirQualityDayRecord[],
    now: Date,
  ): Promise<void>;
}

export function createSupabaseAirQualityCacheRepo(
  supabase: SupabaseClient,
): AirQualityCacheRepository {
  return {
    async getRecords(
      latRounded,
      lngRounded,
      startDate,
      endDate,
      onlyFresh,
    ): Promise<AirQualityDayRecord[]> {
      let query = supabase
        .from('air_quality_cache')
        .select('data_date, pm25_avg, pm25_max, source, is_historical')
        .eq('lat_rounded', latRounded)
        .eq('lng_rounded', lngRounded)
        .gte('data_date', startDate)
        .lte('data_date', endDate)
        .order('data_date', { ascending: true });

      if (onlyFresh) {
        query = query.gt('expires_at', new Date().toISOString());
      }

      const { data, error } = await query;
      if (error) {
        logEvent('warn', 'air_quality_cache_read_failed', {
          code: error.code,
          message: error.message,
        });
        return [];
      }

      return (data ?? []).map((row) => ({
        data_date: String(row.data_date),
        pm25_avg: row.pm25_avg !== null ? Number(row.pm25_avg) : null,
        pm25_max: row.pm25_max !== null ? Number(row.pm25_max) : null,
        source: row.source as 'open_meteo' | 'air4thai',
        is_historical: Boolean(row.is_historical),
      }));
    },

    async upsertRecords(latRounded, lngRounded, records, now): Promise<void> {
      if (records.length === 0) return;

      const payload = records.map((rec) => {
        const ttlMs = rec.is_historical
          ? HISTORICAL_CACHE_TTL_MS
          : REALTIME_CACHE_TTL_MS;
        return {
          lat_rounded: latRounded,
          lng_rounded: lngRounded,
          data_date: rec.data_date,
          source: rec.source,
          is_historical: rec.is_historical,
          pm25_avg: rec.pm25_avg,
          pm25_max: rec.pm25_max,
          fetched_at: now.toISOString(),
          expires_at: new Date(now.getTime() + ttlMs).toISOString(),
        };
      });

      // Batch upsert ทีละ 500 แถวเพื่อป้องกัน payload ใหญ่เกินไป
      const chunkSize = 500;
      for (let i = 0; i < payload.length; i += chunkSize) {
        const chunk = payload.slice(i, i + chunkSize);
        const { error } = await supabase
          .from('air_quality_cache')
          .upsert(chunk, {
            onConflict: 'lat_rounded,lng_rounded,data_date,source',
          });
        if (error) {
          logEvent('warn', 'air_quality_cache_upsert_failed', {
            code: error.code,
            message: error.message,
          });
        }
      }
    },
  };
}

export function roundCoordinatesForCache(
  lat: number,
  lng: number,
): { latRounded: number; lngRounded: number } {
  return {
    latRounded: Math.round(lat * 100) / 100,
    lngRounded: Math.round(lng * 100) / 100,
  };
}

export function formatBangkokDate(date: Date): string {
  // Asia/Bangkok = UTC+7 (ไม่มี DST)
  const bangkokMs = date.getTime() + 7 * 60 * 60 * 1000;
  return new Date(bangkokMs).toISOString().slice(0, 10);
}

export function shiftDateDays(dateStr: string, deltaDays: number): string {
  const dt = new Date(`${dateStr}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function aggregateHourlyOpenMeteoToDaily(
  times: string[],
  pm25Values: Array<number | null | undefined>,
  todayDateStr: string,
): AirQualityDayRecord[] {
  const byDate = new Map<string, number[]>();

  const len = Math.min(times.length, pm25Values.length);
  for (let i = 0; i < len; i++) {
    const rawTime = times[i];
    const val = pm25Values[i];
    if (
      typeof rawTime !== 'string' ||
      rawTime.length < 10 ||
      typeof val !== 'number' ||
      !Number.isFinite(val) ||
      val < 0
    ) {
      continue;
    }

    const dayKey = rawTime.slice(0, 10);
    const bucket = byDate.get(dayKey);
    if (bucket) {
      bucket.push(val);
    } else {
      byDate.set(dayKey, [val]);
    }
  }

  const yesterdayStr = shiftDateDays(todayDateStr, -1);
  const records: AirQualityDayRecord[] = [];
  for (const [dataDate, vals] of Array.from(byDate.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const sum = vals.reduce((acc, v) => acc + v, 0);
    const avg = Math.round((sum / vals.length) * 100) / 100;
    const max = Math.round(Math.max(...vals) * 100) / 100;
    records.push({
      data_date: dataDate,
      pm25_avg: avg,
      pm25_max: max,
      source: 'open_meteo',
      is_historical: dataDate < yesterdayStr,
    });
  }

  return records;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface OpenMeteoFetchOptions {
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
}

async function fetchOpenMeteoHourlyDailyRecords(
  url: string,
  todayDateStr: string,
  eventTag: string,
  options?: OpenMeteoFetchOptions,
): Promise<AirQualityDayRecord[]> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const maxAttempts = options?.maxAttempts ?? 3;
  const timeoutMs = options?.timeoutMs ?? 8000;
  const baseDelayMs = options?.baseDelayMs ?? 300;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchWithTimeout(fetchImpl, url, timeoutMs);
      if (res.status === 429 || res.status >= 500) {
        throw new Error(`Open-Meteo HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(`Open-Meteo unexpected HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        hourly?: {
          time?: string[];
          pm2_5?: Array<number | null>;
        };
      };

      const times = json?.hourly?.time;
      const pm25 = json?.hourly?.pm2_5;
      if (!Array.isArray(times) || !Array.isArray(pm25)) {
        throw new Error('Open-Meteo response missing hourly pm2_5 array');
      }

      return aggregateHourlyOpenMeteoToDaily(times, pm25, todayDateStr);
    } catch (err) {
      lastError = err;
      logEvent('warn', eventTag, {
        attempt,
        maxAttempts,
        message: err instanceof Error ? err.message : String(err),
      });

      if (attempt < maxAttempts) {
        await sleep(baseDelayMs * Math.pow(2, attempt - 1));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Open-Meteo fetch failed');
}

/**
 * ดึงข้อมูลฝุ่น PM2.5 ย้อนหลัง 2-3 ปีจาก Open-Meteo Air Quality API
 * ห้ามใช้ Google Air Quality API (ย้อนหลังได้แค่ 30 วัน ไม่ตรงกับ requirement)
 */
export async function fetchOpenMeteoHistorical(
  lat: number,
  lng: number,
  startDate: string,
  endDate: string,
  todayDateStr: string,
  options?: OpenMeteoFetchOptions,
): Promise<AirQualityDayRecord[]> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    hourly: 'pm2_5',
    start_date: startDate,
    end_date: endDate,
    timezone: 'Asia/Bangkok',
  });
  const url = `${OPEN_METEO_AIR_QUALITY_URL}?${params.toString()}`;

  return await fetchOpenMeteoHourlyDailyRecords(
    url,
    todayDateStr,
    'open_meteo_fetch_attempt_failed',
    options,
  );
}

/**
 * ดึงข้อมูลพยากรณ์ฝุ่น PM2.5 ล่วงหน้า (ค่าเริ่มต้น forecast_days=3) จาก Open-Meteo
 * แยก request จาก historical เพราะใน Open-Meteo การระบุ start_date/end_date จะ override forecast_days
 */
export async function fetchOpenMeteoForecast(
  lat: number,
  lng: number,
  forecastDays: number,
  todayDateStr: string,
  options?: OpenMeteoFetchOptions,
): Promise<AirQualityDayRecord[]> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    hourly: 'pm2_5',
    forecast_days: String(forecastDays),
    timezone: 'Asia/Bangkok',
  });
  const url = `${OPEN_METEO_AIR_QUALITY_URL}?${params.toString()}`;

  const records = await fetchOpenMeteoHourlyDailyRecords(
    url,
    todayDateStr,
    'open_meteo_forecast_attempt_failed',
    options,
  );

  return records
    .filter((r) => r.data_date >= todayDateStr)
    .slice(0, forecastDays)
    .map((r) => ({ ...r, is_historical: false }));
}

interface Air4ThaiStation {
  lat?: string | number;
  long?: string | number;
  AQILast?: {
    date?: string;
    PM25?: {
      value?: string | number;
    };
  };
}

/**
 * Fallback ไปยัง Air4Thai สำหรับค่าฝุ่นปัจจุบันเมื่อ Open-Meteo ล่มชั่วคราว
 * หมายเหตุ: ยังไม่ได้ตรวจสิทธิ์การใช้ Air4Thai เชิงพาณิชย์ ใช้เป็น fallback เท่านั้น
 */
export async function fetchAir4ThaiNearest(
  lat: number,
  lng: number,
  todayDateStr: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    air4ThaiUrl?: string;
  },
): Promise<AirQualityDayRecord | null> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 6000;
  const url = options?.air4ThaiUrl ?? AIR4THAI_DEFAULT_URL;

  try {
    const res = await fetchWithTimeout(fetchImpl, url, timeoutMs);
    if (!res.ok) {
      return null;
    }

    const json = (await res.json()) as { stations?: Air4ThaiStation[] };
    const stations = json?.stations;
    if (!Array.isArray(stations)) {
      return null;
    }

    let bestDistance = Infinity;
    let bestPm25: number | null = null;
    let bestDate = todayDateStr;

    for (const station of stations) {
      const sLat = Number(station.lat);
      const sLng = Number(station.long);
      const pm25Raw = Number(station.AQILast?.PM25?.value);
      if (
        !Number.isFinite(sLat) ||
        !Number.isFinite(sLng) ||
        !Number.isFinite(pm25Raw) ||
        pm25Raw < 0
      ) {
        continue;
      }

      const dist = haversineDistanceKm(lat, lng, sLat, sLng);
      if (dist < bestDistance && dist <= MAX_AIR4THAI_DISTANCE_KM) {
        bestDistance = dist;
        bestPm25 = Math.round(pm25Raw * 100) / 100;
        const stationDate = station.AQILast?.date;
        if (
          typeof stationDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(stationDate)
        ) {
          bestDate = stationDate;
        }
      }
    }

    if (bestPm25 === null) {
      return null;
    }

    return {
      data_date: bestDate,
      pm25_avg: bestPm25,
      pm25_max: bestPm25,
      source: 'air4thai',
      is_historical: false,
    };
  } catch (err) {
    logEvent('warn', 'air4thai_fallback_failed', {
      message: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

function computeForecastTrend(
  days: ForecastDayItem[],
  baselinePm25: number | null,
): ForecastTrend {
  if (days.length === 0) return 'unknown';

  const startVal =
    days.length >= 2 ? days[0].pm25_avg : baselinePm25;
  const endVal = days[days.length - 1].pm25_avg;

  if (startVal === null || !Number.isFinite(startVal)) {
    return 'stable';
  }

  const delta = endVal - startVal;
  const pctChange = startVal > 0 ? delta / startVal : 0;

  if (delta >= 3 && pctChange >= 0.1) return 'rising';
  if (delta <= -3 && pctChange <= -0.1) return 'improving';
  return 'stable';
}

export function buildForecastSummary(
  records: AirQualityDayRecord[],
  baselinePm25: number | null,
  alertThreshold = DEFAULT_ALERT_PM25_THRESHOLD,
  cacheHit = false,
): ForecastSummary {
  const days: ForecastDayItem[] = records
    .filter(
      (r) =>
        typeof r.pm25_avg === 'number' &&
        Number.isFinite(r.pm25_avg) &&
        r.pm25_avg >= 0,
    )
    .sort((a, b) => a.data_date.localeCompare(b.data_date))
    .map((r) => ({
      date: r.data_date,
      pm25_avg: r.pm25_avg as number,
      pm25_max:
        typeof r.pm25_max === 'number' && Number.isFinite(r.pm25_max)
          ? r.pm25_max
          : (r.pm25_avg as number),
    }));

  if (days.length === 0) {
    return {
      days: [],
      peak_pm25_avg: null,
      peak_pm25_max: null,
      peak_date: null,
      trend: 'unknown',
      advance_alert_recommended: false,
      alert_threshold_ugm3: alertThreshold,
      cache_hit: cacheHit,
    };
  }

  let peakDay = days[0];
  let peakMax = days[0].pm25_max;
  for (const day of days) {
    if (day.pm25_avg > peakDay.pm25_avg) {
      peakDay = day;
    }
    if (day.pm25_max > peakMax) {
      peakMax = day.pm25_max;
    }
  }

  return {
    days,
    peak_pm25_avg: peakDay.pm25_avg,
    peak_pm25_max: peakMax,
    peak_date: peakDay.date,
    trend: computeForecastTrend(days, baselinePm25),
    advance_alert_recommended: days.some((d) => d.pm25_avg >= alertThreshold),
    alert_threshold_ugm3: alertThreshold,
    cache_hit: cacheHit,
  };
}

export function summarizeAirQualityRecords(
  records: AirQualityDayRecord[],
  latRounded: number,
  lngRounded: number,
  requestedDays: number,
  meta: {
    cacheHit: boolean;
    isRealtimeFallback: boolean;
    dataSource: 'open_meteo' | 'air4thai';
    forecastSummary?: ForecastSummary;
  },
): AirQualitySummary {
  const validRecords = records.filter(
    (r) =>
      typeof r.pm25_avg === 'number' &&
      Number.isFinite(r.pm25_avg) &&
      r.pm25_avg >= 0,
  );

  if (validRecords.length === 0) {
    throw new AppError(
      'AIR_QUALITY_UNAVAILABLE',
      'ไม่สามารถดึงข้อมูลคุณภาพอากาศในพื้นที่นี้ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง',
      503,
    );
  }

  const sum = validRecords.reduce((acc, r) => acc + (r.pm25_avg ?? 0), 0);
  const avgPm25 = Math.round((sum / validRecords.length) * 100) / 100;
  const sorted = [...validRecords].sort((a, b) =>
    a.data_date.localeCompare(b.data_date),
  );
  const latestPm25 = sorted[sorted.length - 1]?.pm25_avg ?? null;

  const forecastSummary =
    meta.forecastSummary ??
    buildForecastSummary([], avgPm25, DEFAULT_ALERT_PM25_THRESHOLD, false);

  return {
    lat_rounded: latRounded,
    lng_rounded: lngRounded,
    avg_pm25_lookback: avgPm25,
    latest_pm25: latestPm25,
    actual_data_days: validRecords.length,
    requested_days: requestedDays,
    is_partial_history: validRecords.length < requestedDays,
    is_realtime_fallback: meta.isRealtimeFallback,
    data_source: meta.dataSource,
    cache_hit: meta.cacheHit,
    daily_records_count: validRecords.length,
    forecast_3d: forecastSummary.days,
    forecast_summary: forecastSummary,
    daily_series: sorted.map((r) => ({
      date: r.data_date,
      pm25_avg: Math.round((r.pm25_avg ?? 0) * 10) / 10,
    })),
  };
}

export interface GetAirQualityParams {
  lat: number;
  lng: number;
  lookbackDays?: number;
  forecastDays?: number;
  alertThreshold?: number;
  cacheRepo?: AirQualityCacheRepository;
  fetchImpl?: typeof fetch;
  now?: Date;
  openMeteoRetryOptions?: {
    maxAttempts?: number;
    timeoutMs?: number;
    baseDelayMs?: number;
  };
  air4ThaiUrl?: string;
}

async function resolveForecastRecords(params: {
  latRounded: number;
  lngRounded: number;
  todayDateStr: string;
  forecastDays: number;
  now: Date;
  cacheRepo?: AirQualityCacheRepository;
  fetchImpl?: typeof fetch;
  retryOptions?: OpenMeteoFetchOptions;
}): Promise<{ records: AirQualityDayRecord[]; cacheHit: boolean }> {
  const forecastEndDateStr = shiftDateDays(
    params.todayDateStr,
    params.forecastDays - 1,
  );

  // 1) ตรวจ forecast cache ที่ยังไม่หมดอายุ (TTL 2 ชม.)
  const freshForecast = params.cacheRepo
    ? (
        await params.cacheRepo.getRecords(
          params.latRounded,
          params.lngRounded,
          params.todayDateStr,
          forecastEndDateStr,
          true,
        )
      ).filter((r) => r.source === 'open_meteo')
    : [];

  if (freshForecast.length >= params.forecastDays) {
    return {
      records: freshForecast.slice(0, params.forecastDays),
      cacheHit: true,
    };
  }

  // 2) ดึง Open-Meteo forecast_days=3
  try {
    const fetchedForecast = await fetchOpenMeteoForecast(
      params.latRounded,
      params.lngRounded,
      params.forecastDays,
      params.todayDateStr,
      {
        fetchImpl: params.fetchImpl,
        ...params.retryOptions,
      },
    );

    if (fetchedForecast.length > 0 && params.cacheRepo) {
      await params.cacheRepo.upsertRecords(
        params.latRounded,
        params.lngRounded,
        fetchedForecast,
        params.now,
      );
    }

    return { records: fetchedForecast, cacheHit: false };
  } catch (err) {
    logEvent('warn', 'open_meteo_forecast_unavailable', {
      message: err instanceof Error ? err.message : String(err),
    });

    // 3) Fallback ใช้ stale forecast cache ถ้ามี (ไม่ทำให้ระบบหลักล่ม)
    const staleForecast = params.cacheRepo
      ? (
          await params.cacheRepo.getRecords(
            params.latRounded,
            params.lngRounded,
            params.todayDateStr,
            forecastEndDateStr,
            false,
          )
        ).filter((r) => r.source === 'open_meteo')
      : [];

    return {
      records: staleForecast.slice(0, params.forecastDays),
      cacheHit: staleForecast.length > 0,
    };
  }
}

/**
 * ดึงเฉพาะพยากรณ์ฝุ่นล่วงหน้า 3 วัน (เหมาะสำหรับ Cron แจ้งเตือนล่วงหน้าใน LINE OA)
 */
export async function getAirQualityForecastForLocation(params: {
  lat: number;
  lng: number;
  forecastDays?: number;
  alertThreshold?: number;
  cacheRepo?: AirQualityCacheRepository;
  fetchImpl?: typeof fetch;
  now?: Date;
  openMeteoRetryOptions?: OpenMeteoFetchOptions;
}): Promise<ForecastSummary> {
  const now = params.now ?? new Date();
  const forecastDays = params.forecastDays ?? DEFAULT_FORECAST_DAYS;
  const alertThreshold =
    params.alertThreshold ?? DEFAULT_ALERT_PM25_THRESHOLD;
  const todayDateStr = formatBangkokDate(now);
  const { latRounded, lngRounded } = roundCoordinatesForCache(
    params.lat,
    params.lng,
  );

  const forecastResult = await resolveForecastRecords({
    latRounded,
    lngRounded,
    todayDateStr,
    forecastDays,
    now,
    cacheRepo: params.cacheRepo,
    fetchImpl: params.fetchImpl,
    retryOptions: params.openMeteoRetryOptions,
  });

  return buildForecastSummary(
    forecastResult.records,
    null,
    alertThreshold,
    forecastResult.cacheHit,
  );
}

/**
 * Cache-first Air Quality Service:
 * 1. เช็ค air_quality_cache ที่ยังไม่หมดอายุทั้งข้อมูลย้อนหลังและพยากรณ์ 3 วัน
 * 2. ถ้าไม่มีหรือข้อมูลไม่ครบ/หมดอายุ ไปดึงจาก Open-Meteo (ย้อนหลัง 2-3 ปี + forecast_days=3)
 * 3. ใช้เฉพาะข้อมูล <= วันนี้ คำนวณ avg_pm25_lookback (ไม่ให้ค่าพยากรณ์ปนกับประวัติ)
 * 4. ถ้า Open-Meteo ย้อนหลังล่ม ให้ fallback ไป stale cache หรือ Air4Thai ค่าเรียลไทม์
 */
export async function getAirQualityForLocation(
  params: GetAirQualityParams,
): Promise<AirQualitySummary> {
  const now = params.now ?? new Date();
  const lookbackDays = params.lookbackDays ?? RISK_MODEL_CONFIG.lookbackDays;
  const forecastDays = params.forecastDays ?? DEFAULT_FORECAST_DAYS;
  const alertThreshold =
    params.alertThreshold ?? DEFAULT_ALERT_PM25_THRESHOLD;
  const todayDateStr = formatBangkokDate(now);
  const startDateStr = shiftDateDays(todayDateStr, -(lookbackDays - 1));
  const yesterdayStr = shiftDateDays(todayDateStr, -1);

  const { latRounded, lngRounded } = roundCoordinatesForCache(
    params.lat,
    params.lng,
  );

  // เริ่มเช็ค/ดึงข้อมูลพยากรณ์ 3 วันควบคู่ไปกับข้อมูลย้อนหลัง
  const forecastPromise = resolveForecastRecords({
    latRounded,
    lngRounded,
    todayDateStr,
    forecastDays,
    now,
    cacheRepo: params.cacheRepo,
    fetchImpl: params.fetchImpl,
    retryOptions: params.openMeteoRetryOptions,
  });

  // 1) Cache-first check สำหรับข้อมูลย้อนหลัง (เฉพาะวันที่ <= todayDateStr)
  const freshCached = params.cacheRepo
    ? await params.cacheRepo.getRecords(
        latRounded,
        lngRounded,
        startDateStr,
        todayDateStr,
        true,
      )
    : [];

  const freshOpenMeteo = freshCached.filter(
    (r) => r.source === 'open_meteo' && r.data_date <= todayDateStr,
  );
  const hasRecentDay = freshOpenMeteo.some(
    (r) => r.data_date >= yesterdayStr,
  );
  const coverageThreshold = Math.floor(lookbackDays * 0.9);

  if (freshOpenMeteo.length >= coverageThreshold && hasRecentDay) {
    const forecastResult = await forecastPromise;
    const avgBaseline =
      freshOpenMeteo.reduce((acc, r) => acc + (r.pm25_avg ?? 0), 0) /
      freshOpenMeteo.length;
    return summarizeAirQualityRecords(
      freshOpenMeteo,
      latRounded,
      lngRounded,
      lookbackDays,
      {
        cacheHit: true,
        isRealtimeFallback: false,
        dataSource: 'open_meteo',
        forecastSummary: buildForecastSummary(
          forecastResult.records,
          avgBaseline,
          alertThreshold,
          forecastResult.cacheHit,
        ),
      },
    );
  }

  // 2) Fetch from Open-Meteo Historical/Archive API
  try {
    const [fetchedRecords, forecastResult] = await Promise.all([
      fetchOpenMeteoHistorical(
        latRounded,
        lngRounded,
        startDateStr,
        todayDateStr,
        todayDateStr,
        {
          fetchImpl: params.fetchImpl,
          ...params.openMeteoRetryOptions,
        },
      ),
      forecastPromise,
    ]);

    const historicalOnly = fetchedRecords.filter(
      (r) => r.data_date <= todayDateStr,
    );

    if (historicalOnly.length > 0 && params.cacheRepo) {
      await params.cacheRepo.upsertRecords(
        latRounded,
        lngRounded,
        historicalOnly,
        now,
      );
    }

    if (historicalOnly.length > 0) {
      const avgBaseline =
        historicalOnly.reduce((acc, r) => acc + (r.pm25_avg ?? 0), 0) /
        historicalOnly.length;
      return summarizeAirQualityRecords(
        historicalOnly,
        latRounded,
        lngRounded,
        lookbackDays,
        {
          cacheHit: false,
          isRealtimeFallback: false,
          dataSource: 'open_meteo',
          forecastSummary: buildForecastSummary(
            forecastResult.records,
            avgBaseline,
            alertThreshold,
            forecastResult.cacheHit,
          ),
        },
      );
    }
  } catch (err) {
    logEvent('warn', 'open_meteo_exhausted_falling_back', {
      message: err instanceof Error ? err.message : String(err),
    });
  }

  const forecastResult = await forecastPromise;

  // 3a) Fallback: stale Open-Meteo cache if available
  const staleCached = params.cacheRepo
    ? await params.cacheRepo.getRecords(
        latRounded,
        lngRounded,
        startDateStr,
        todayDateStr,
        false,
      )
    : [];
  const staleOpenMeteo = staleCached.filter(
    (r) => r.source === 'open_meteo' && r.data_date <= todayDateStr,
  );
  if (staleOpenMeteo.length > 0) {
    const avgBaseline =
      staleOpenMeteo.reduce((acc, r) => acc + (r.pm25_avg ?? 0), 0) /
      staleOpenMeteo.length;
    return summarizeAirQualityRecords(
      staleOpenMeteo,
      latRounded,
      lngRounded,
      lookbackDays,
      {
        cacheHit: true,
        isRealtimeFallback: false,
        dataSource: 'open_meteo',
        forecastSummary: buildForecastSummary(
          forecastResult.records,
          avgBaseline,
          alertThreshold,
          forecastResult.cacheHit,
        ),
      },
    );
  }

  // 3b) Fallback: Air4Thai realtime nearest station
  const air4ThaiRecord = await fetchAir4ThaiNearest(
    params.lat,
    params.lng,
    todayDateStr,
    {
      fetchImpl: params.fetchImpl,
      air4ThaiUrl: params.air4ThaiUrl,
    },
  );

  if (air4ThaiRecord) {
    if (params.cacheRepo) {
      await params.cacheRepo.upsertRecords(
        latRounded,
        lngRounded,
        [air4ThaiRecord],
        now,
      );
    }

    return summarizeAirQualityRecords(
      [air4ThaiRecord],
      latRounded,
      lngRounded,
      lookbackDays,
      {
        cacheHit: false,
        isRealtimeFallback: true,
        dataSource: 'air4thai',
        forecastSummary: buildForecastSummary(
          forecastResult.records,
          air4ThaiRecord.pm25_avg,
          alertThreshold,
          forecastResult.cacheHit,
        ),
      },
    );
  }

  throw new AppError(
    'AIR_QUALITY_UNAVAILABLE',
    'ไม่สามารถเชื่อมต่อข้อมูลฝุ่น PM2.5 จากแหล่งข้อมูลหลักและสำรองได้ชั่วคราว กรุณาลองใหม่อีกครั้ง',
    503,
  );
}
