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
import type { RiskLevel } from '../_shared/types.ts';
import {
  CreateLineLinkRequestSchema,
  parseWithSchema,
  resolveDefaultAlertThreshold,
} from '../_shared/validation.ts';

function generateLinkCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'line-link';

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
      CreateLineLinkRequestSchema,
      rawBody,
      'ข้อมูลคำขอเชื่อมต่อ LINE ไม่ถูกต้อง',
    );
    const sessionId = extractSessionId(req, body.session_id);

    const supabase = getSupabaseAdmin();
    await requireValidSession(supabase, sessionId);

    // หากไม่ได้ส่ง threshold มาตรงๆ ให้ผูกกับ risk_level ของผู้ใช้โดยอัตโนมัติ
    let resolvedRiskLevel: RiskLevel | null = body.risk_level ?? null;
    if (!resolvedRiskLevel && body.alert_pm25_threshold === undefined) {
      const { data: latestRisk } = await supabase
        .from('risk_results')
        .select('risk_level')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestRisk?.risk_level) {
        resolvedRiskLevel = latestRisk.risk_level as RiskLevel;
      }
    }

    const alertThreshold =
      body.alert_pm25_threshold ??
      resolveDefaultAlertThreshold(resolvedRiskLevel);

    const linkCode = generateLinkCode(8);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from('line_links')
      .insert({
        session_id: sessionId,
        location_id: body.location_id ?? null,
        link_code: linkCode,
        status: 'pending',
        alert_pm25_threshold: alertThreshold,
        code_expires_at: expiresAt,
      })
      .select('id, link_code, status, alert_pm25_threshold, code_expires_at')
      .single();

    if (error || !data) {
      throw new AppError(
        'DATABASE_ERROR',
        'ไม่สามารถสร้างรหัสเชื่อมต่อ LINE ได้',
        500,
      );
    }

    const lineOaId = Deno.env.get('LINE_OA_BASIC_ID')?.trim();
    const encodedMessage = encodeURIComponent(`LINK:${linkCode}`);
    const deepLinkUrl = lineOaId
      ? `https://line.me/R/oaMessage/${encodeURIComponent(lineOaId)}/?${encodedMessage}`
      : null;

    logEvent('info', 'line_link_code_created', {
      request_id: requestId,
      session_id: sessionId,
      line_link_id: data.id,
    });

    return jsonSuccess(
      {
        ...data,
        deep_link_url: deepLinkUrl,
      },
      201,
      requestId,
    );
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
