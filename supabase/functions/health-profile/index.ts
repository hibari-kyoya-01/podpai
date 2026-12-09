import { handleCorsPreflight } from '../_shared/cors.ts';
import {
  AppError,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '../_shared/errors.ts';
import { logEvent } from '../_shared/logger.ts';
import {
  extractSessionId,
  requireValidSession,
} from '../_shared/session.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';
import {
  hasAnyHealthDataProvided,
  parseWithSchema,
  SaveHealthProfileRequestSchema,
} from '../_shared/validation.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'health-profile';

  try {
    const supabase = getSupabaseAdmin();

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const sessionId = extractSessionId(req, url.searchParams.get('session_id'));
      await requireValidSession(supabase, sessionId);

      const { data, error } = await supabase
        .from('health_profiles')
        .select(
          'id, session_id, consent_given, consent_version, consented_at, age, gender, chronic_conditions, smoking_status, outdoor_hours, protection_methods, updated_at',
        )
        .eq('session_id', sessionId)
        .maybeSingle();

      if (error) {
        throw new AppError('DATABASE_ERROR', 'ไม่สามารถดึงข้อมูลโปรไฟล์ได้', 500);
      }

      return jsonSuccess({ profile: data ?? null }, 200, requestId);
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const rawBody = await parseJsonBody(req);
      const body = parseWithSchema(
        SaveHealthProfileRequestSchema,
        rawBody,
        'ข้อมูลโปรไฟล์สุขภาพไม่ถูกต้อง',
      );
      const sessionId = extractSessionId(req, body.session_id);
      await requireValidSession(supabase, sessionId);

      const hasHealthData = hasAnyHealthDataProvided(body.profile);
      if (!body.skip_health_data && hasHealthData && !body.consent_given) {
        throw new AppError(
          'CONSENT_REQUIRED',
          'กรุณายืนยันความยินยอมตามนโยบายความเป็นส่วนตัวก่อนบันทึกข้อมูลสุขภาพ',
          400,
        );
      }

      const nowIso = new Date().toISOString();
      const upsertRow = body.skip_health_data
        ? {
            session_id: sessionId,
            consent_given: body.consent_given,
            consent_version: body.consent_version,
            consented_at: body.consent_given ? nowIso : null,
            age: null,
            gender: null,
            chronic_conditions: [],
            smoking_status: null,
            outdoor_hours: null,
            protection_methods: [],
            updated_at: nowIso,
          }
        : {
            session_id: sessionId,
            consent_given: body.consent_given,
            consent_version: body.consent_version,
            consented_at: body.consent_given ? nowIso : null,
            age: body.profile?.age ?? null,
            gender: body.profile?.gender ?? 'prefer_not_to_say',
            chronic_conditions: body.profile?.chronic_conditions ?? [],
            smoking_status: body.profile?.smoking_status ?? 'never',
            outdoor_hours: body.profile?.outdoor_hours ?? '1_to_3h',
            protection_methods: body.profile?.protection_methods ?? [],
            updated_at: nowIso,
          };

      const { data, error } = await supabase
        .from('health_profiles')
        .upsert(
          body.answers_v1_1
            ? { ...upsertRow, profile_version: 'v1.1', answers_v1_1: body.answers_v1_1 }
            : upsertRow,
          { onConflict: 'session_id' },
        )
        .select('id, session_id, consent_given, consent_version, updated_at')
        .single();

      if (error || !data) {
        throw new AppError(
          'DATABASE_ERROR',
          'ไม่สามารถบันทึกข้อมูลโปรไฟล์ได้',
          500,
        );
      }

      // ไม่ log ฟิลด์สุขภาพใดๆ (PDPA & CLAUDE.md)
      logEvent('info', 'health_profile_saved', {
        request_id: requestId,
        session_id: sessionId,
        skip_health_data: body.skip_health_data,
        consent_given: body.consent_given,
      });

      return jsonSuccess(data, 200, requestId);
    }

    throw new AppError(
      'METHOD_NOT_ALLOWED',
      `ไม่รองรับ HTTP method ${req.method}`,
      405,
    );
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
