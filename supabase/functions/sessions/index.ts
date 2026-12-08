import { handleCorsPreflight } from '../_shared/cors.ts';
import { AppError, jsonError, jsonSuccess } from '../_shared/errors.ts';
import { logEvent } from '../_shared/logger.ts';
import {
  createAnonymousSession,
  deleteSession,
  extractSessionId,
  requireValidSession,
} from '../_shared/session.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'sessions';

  try {
    const supabase = getSupabaseAdmin();

    if (req.method === 'POST') {
      const session = await createAnonymousSession(supabase);
      logEvent('info', 'session_created', {
        request_id: requestId,
        session_id: session.session_id,
      });
      return jsonSuccess(session, 201, requestId);
    }

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const querySessionId = url.searchParams.get('session_id');
      const sessionId = extractSessionId(req, querySessionId);
      const session = await requireValidSession(supabase, sessionId);
      return jsonSuccess(session, 200, requestId);
    }

    if (req.method === 'DELETE') {
      const url = new URL(req.url);
      const querySessionId = url.searchParams.get('session_id');
      const sessionId = extractSessionId(req, querySessionId);
      await requireValidSession(supabase, sessionId);
      await deleteSession(supabase, sessionId);
      logEvent('info', 'session_deleted', {
        request_id: requestId,
        session_id: sessionId,
      });
      return jsonSuccess({ deleted: true, session_id: sessionId }, 200, requestId);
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
