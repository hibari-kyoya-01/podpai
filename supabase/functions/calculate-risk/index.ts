import {
  createSupabaseAirQualityCacheRepo,
  getAirQualityForLocation,
} from '../_shared/air-quality.ts';
import { handleCorsPreflight } from '../_shared/cors.ts';
import {
  AppError,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '../_shared/errors.ts';
import { logEvent } from '../_shared/logger.ts';
import { calculateLungRisk, calculateRiskV11 } from '../_shared/risk-engine.ts';
import { EMPTY_ANSWERS, type QuestionnaireAnswers } from '../../../src/types/questionnaire.ts';
import {
  extractSessionId,
  requireValidSession,
} from '../_shared/session.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';
import type { HealthProfileInput } from '../_shared/types.ts';
import {
  CalculateRiskRequestSchema,
  hasAnyHealthDataProvided,
  parseWithSchema,
  validateLocationInThailand,
} from '../_shared/validation.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'calculate-risk';

  try {
    if (req.method !== 'POST') {
      throw new AppError(
        'METHOD_NOT_ALLOWED',
        `ไม่รองรับ HTTP method ${req.method}`,
        405,
      );
    }

    const rawBody = await parseJsonBody(req);
    const body = parseWithSchema(
      CalculateRiskRequestSchema,
      rawBody,
      'ข้อมูลคำขอคำนวณความเสี่ยงไม่ถูกต้อง',
    );

    const validatedLocation = validateLocationInThailand(body.location);
    const sessionId = extractSessionId(req, body.session_id);

    const supabase = getSupabaseAdmin();
    await requireValidSession(supabase, sessionId);

    // 1. บันทึกพิกัดที่ปัดเศษแล้ว (NUMERIC(6,3) ใน schema.sql)
    const { data: savedLocation, error: locationError } = await supabase
      .from('locations')
      .insert({
        session_id: sessionId,
        label: validatedLocation.label ?? 'primary',
        lat: Number(validatedLocation.lat.toFixed(3)),
        lng: Number(validatedLocation.lng.toFixed(3)),
        district_name: validatedLocation.district_name ?? null,
        province_name: validatedLocation.province_name ?? null,
      })
      .select('id, label, lat, lng, district_name, province_name, created_at')
      .single();

    if (locationError || !savedLocation) {
      throw new AppError(
        'DATABASE_ERROR',
        'ไม่สามารถบันทึกพิกัดพื้นที่ได้',
        500,
      );
    }

    // 2. เตรียมข้อมูลสุขภาพ (ใช้จาก request หรือดึงจาก DB; ถ้าไม่กรอกเลยให้ใช้ default ได้)
    let profileForCalc: HealthProfileInput | null = body.health_profile ?? null;
    if (!profileForCalc && body.use_saved_profile) {
      const { data: savedProfile, error: profileErr } = await supabase
        .from('health_profiles')
        .select(
          'age, gender, chronic_conditions, smoking_status, outdoor_hours, protection_methods',
        )
        .eq('session_id', sessionId)
        .maybeSingle();

      if (profileErr) {
        logEvent('warn', 'saved_profile_lookup_failed', {
          request_id: requestId,
          session_id: sessionId,
        });
      } else if (savedProfile) {
        profileForCalc = savedProfile as HealthProfileInput;
      }
    }

    // 3. ดึงค่าฝุ่น PM2.5 ย้อนหลัง 2-3 ปีแบบ Cache-first (Open-Meteo -> fallback Air4Thai)
    const cacheRepo = createSupabaseAirQualityCacheRepo(supabase);
    const airQuality = await getAirQualityForLocation({
      lat: validatedLocation.lat,
      lng: validatedLocation.lng,
      cacheRepo,
    });

    // 4. คำนวณความเสี่ยงด้วย Pure Function (แยก config จาก logic)
    const riskResult = calculateLungRisk({
      avgPm25Lookback: airQuality.avg_pm25_lookback,
      actualDataDays: airQuality.actual_data_days,
      profile: profileForCalc,
    });

    // 4.1 v1.1: คำนวณ RR จากคำตอบ 18 ข้อ (ถ้ามี) ด้วย primitive เดียวกับ client
    let answersV11 = (body.answers_v1_1 ?? null) as Partial<QuestionnaireAnswers> | null;
    if (!answersV11 && body.use_saved_profile) {
      const { data: savedV11 } = await supabase
        .from('health_profiles')
        .select('answers_v1_1')
        .eq('session_id', sessionId)
        .maybeSingle();
      answersV11 = (savedV11?.answers_v1_1 as Partial<QuestionnaireAnswers> | null) ?? null;
    }
    const riskV11 = answersV11
      ? calculateRiskV11(
          { ...EMPTY_ANSWERS, ...answersV11, indoor_sources: answersV11.indoor_sources ?? [] },
          airQuality.avg_pm25_lookback,
          (airQuality.daily_series ?? []).map((d) => ({ date: d.date, pm25: d.pm25_avg })),
        )
      : null;

    // 4.5 ตรวจสอบ Risk Score Cache (ถ้า input เดิมและค่าฝุ่นไม่เปลี่ยน ใช้ผลเดิมภายใน 2 ชม.)
    const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    // v1.1: ไม่ใช้ cache เมื่อมีคำตอบ 18 ข้อ (ต้องบันทึกผล RR ใหม่เสมอ)
    const { data: cachedRisk } = riskV11
      ? { data: null }
      : await supabase
      .from('risk_results')
      .select('id, created_at')
      .eq('session_id', sessionId)
      .eq('formula_version', riskResult.formula_version)
      .eq('vulnerability_score', riskResult.vulnerability_score)
      .eq('simulated_lung_age', riskResult.simulated_lung_age)
      .eq('equivalent_cigarettes', riskResult.equivalent_cigarettes)
      .eq('effective_pm25', riskResult.effective_pm25)
      .eq('avg_pm25_lookback', riskResult.avg_pm25_lookback)
      .gte('created_at', twoHoursAgoIso)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cachedRisk) {
      logEvent('info', 'risk_result_cache_hit', {
        request_id: requestId,
        session_id: sessionId,
        risk_result_id: cachedRisk.id,
      });

      return jsonSuccess(
        {
          risk_result_id: cachedRisk.id,
          created_at: cachedRisk.created_at,
          cache_hit: true,
          location: savedLocation,
          air_quality: airQuality,
          risk: riskResult,
          risk_v11: riskV11,
        },
        200,
        requestId,
      );
    }

    // 5. บันทึกผลลัพธ์ลง risk_results พร้อม formula_version
    const { data: savedRisk, error: riskError } = await supabase
      .from('risk_results')
      .insert({
        session_id: sessionId,
        location_id: savedLocation.id,
        vulnerability_score: riskResult.vulnerability_score,
        risk_level: riskResult.risk_level,
        simulated_lung_age: riskResult.simulated_lung_age,
        equivalent_cigarettes: riskResult.equivalent_cigarettes,
        effective_pm25: riskResult.effective_pm25,
        avg_pm25_lookback: riskResult.avg_pm25_lookback,
        actual_data_days: riskResult.actual_data_days,
        formula_version: riskResult.formula_version,
        data_source: airQuality.data_source,
        ...(riskV11
          ? {
              effective_multiplier: riskV11.effective_multiplier,
              rr_mean: riskV11.rr_mean,
              rr_lower: riskV11.rr_lower,
              rr_upper: riskV11.rr_upper,
              heatmap_summary: riskV11.heatmap_summary,
              curve_summary: { ...riskV11.curve_summary, formula_version: riskV11.formula_version },
            }
          : {}),
      })
      .select('id, created_at')
      .single();

    if (riskError || !savedRisk) {
      throw new AppError(
        'DATABASE_ERROR',
        'ไม่สามารถบันทึกผลการคำนวณได้',
        500,
      );
    }

    logEvent('info', 'risk_calculated', {
      request_id: requestId,
      session_id: sessionId,
      risk_result_id: savedRisk.id,
      data_source: airQuality.data_source,
      cache_hit: airQuality.cache_hit,
      is_realtime_fallback: airQuality.is_realtime_fallback,
      health_profile_provided: hasAnyHealthDataProvided(profileForCalc),
    });

    return jsonSuccess(
      {
        risk_result_id: savedRisk.id,
        created_at: savedRisk.created_at,
        cache_hit: false,
        location: savedLocation,
        air_quality: airQuality,
        risk: riskResult,
        risk_v11: riskV11,
      },
      200,
      requestId,
    );
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
