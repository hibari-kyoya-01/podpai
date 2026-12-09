import {
  createSupabaseAirQualityCacheRepo,
  DEFAULT_ALERT_PM25_THRESHOLD,
  getAirQualityForecastForLocation,
  getAirQualityForLocation,
} from '../_shared/air-quality.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import { AppError, jsonError, jsonSuccess } from '../_shared/errors.ts';
import { MEDICAL_DISCLAIMER_TH } from '../_shared/risk-engine.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';
import { validateLocationInThailand } from '../_shared/validation.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'air-quality';

  try {
    if (req.method !== 'GET') {
      throw new AppError(
        'METHOD_NOT_ALLOWED',
        `ไม่รองรับ HTTP method ${req.method}`,
        405,
      );
    }

    const url = new URL(req.url);
    const rawLat = url.searchParams.get('lat');
    const rawLng = url.searchParams.get('lng');
    if (rawLat === null || rawLat.trim() === '' || rawLng === null || rawLng.trim() === '') {
      throw new AppError(
        'INVALID_INPUT',
        'กรุณาระบุพารามิเตอร์ lat และ lng',
        400,
      );
    }

    const latParam = Number(rawLat);
    const lngParam = Number(rawLng);
    const rawThreshold = url.searchParams.get('threshold');
    let alertThreshold = DEFAULT_ALERT_PM25_THRESHOLD;
    if (rawThreshold !== null && rawThreshold.trim() !== '') {
      const parsedThreshold = Number(rawThreshold);
      if (
        !Number.isFinite(parsedThreshold) ||
        parsedThreshold < 5 ||
        parsedThreshold > 250
      ) {
        throw new AppError(
          'INVALID_INPUT',
          'ค่า threshold ต้องเป็นตัวเลขระหว่าง 5 ถึง 250 µg/m³',
          400,
        );
      }
      alertThreshold = parsedThreshold;
    }

    const mode = url.searchParams.get('mode') ?? 'full';
    if (mode !== 'full' && mode !== 'forecast') {
      throw new AppError(
        'INVALID_INPUT',
        'ค่า mode ต้องเป็น full หรือ forecast เท่านั้น',
        400,
      );
    }

    const validatedLocation = validateLocationInThailand({
      lat: latParam,
      lng: lngParam,
    });

    const supabase = getSupabaseAdmin();
    const cacheRepo = createSupabaseAirQualityCacheRepo(supabase);

    if (mode === 'forecast') {
      const forecastSummary = await getAirQualityForecastForLocation({
        lat: validatedLocation.lat,
        lng: validatedLocation.lng,
        alertThreshold,
        cacheRepo,
      });

      return jsonSuccess(
        {
          forecast_3d: forecastSummary.days,
          forecast_summary: forecastSummary,
          disclaimer: MEDICAL_DISCLAIMER_TH,
        },
        200,
        requestId,
      );
    }

    const airQuality = await getAirQualityForLocation({
      lat: validatedLocation.lat,
      lng: validatedLocation.lng,
      alertThreshold,
      cacheRepo,
    });

    return jsonSuccess(
      {
        air_quality: airQuality,
        disclaimer: MEDICAL_DISCLAIMER_TH,
      },
      200,
      requestId,
    );
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
