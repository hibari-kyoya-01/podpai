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
    const alertThreshold =
      rawThreshold !== null && rawThreshold.trim() !== '' && Number.isFinite(Number(rawThreshold))
        ? Number(rawThreshold)
        : DEFAULT_ALERT_PM25_THRESHOLD;
    const mode = url.searchParams.get('mode') ?? 'full';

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
