import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AppError } from './errors.ts';
import { logEvent } from './logger.ts';
import { UUID_SCHEMA } from './validation.ts';

export interface SessionRecord {
  session_id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
}

export function extractSessionId(
  req: Request,
  bodySessionId?: string | null,
): string {
  const headerId = req.headers.get('x-session-id')?.trim();
  const candidate = headerId || bodySessionId?.trim();

  if (!candidate) {
    throw new AppError(
      'SESSION_REQUIRED',
      'ไม่พบ session_id กรุณาเริ่มต้นเซสชันใหม่',
      401,
    );
  }

  const parsed = UUID_SCHEMA.safeParse(candidate);
  if (!parsed.success) {
    throw new AppError(
      'INVALID_INPUT',
      'รูปแบบ session_id ไม่ถูกต้อง',
      400,
    );
  }

  return parsed.data;
}

export async function createAnonymousSession(
  supabase: SupabaseClient,
): Promise<SessionRecord> {
  const { data, error } = await supabase
    .from('user_sessions')
    .insert({})
    .select('session_id, created_at, last_seen_at, expires_at')
    .single();

  if (error || !data) {
    logEvent('error', 'session_create_failed', {
      code: error?.code,
      message: error?.message,
    });
    throw new AppError(
      'DATABASE_ERROR',
      'ไม่สามารถสร้างเซสชันใหม่ได้',
      500,
    );
  }

  return data as SessionRecord;
}

export async function requireValidSession(
  supabase: SupabaseClient,
  sessionId: string,
): Promise<SessionRecord> {
  const { data, error } = await supabase
    .from('user_sessions')
    .select('session_id, created_at, last_seen_at, expires_at')
    .eq('session_id', sessionId)
    .maybeSingle();

  if (error) {
    throw new AppError(
      'DATABASE_ERROR',
      'ไม่สามารถตรวจสอบเซสชันได้',
      500,
    );
  }

  if (!data) {
    throw new AppError(
      'SESSION_NOT_FOUND',
      'ไม่พบข้อมูลเซสชัน กรุณาเริ่มต้นใหม่',
      404,
    );
  }

  const expiresAt = new Date(data.expires_at);
  if (expiresAt.getTime() <= Date.now()) {
    throw new AppError(
      'SESSION_EXPIRED',
      'เซสชันหมดอายุแล้ว กรุณาเริ่มต้นเซสชันใหม่',
      401,
    );
  }

  // อัปเดต last_seen_at แบบ best-effort
  await supabase
    .from('user_sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('session_id', sessionId);

  return data as SessionRecord;
}

export async function deleteSession(
  supabase: SupabaseClient,
  sessionId: string,
): Promise<void> {
  const { error } = await supabase
    .from('user_sessions')
    .delete()
    .eq('session_id', sessionId);

  if (error) {
    throw new AppError(
      'DATABASE_ERROR',
      'ไม่สามารถลบข้อมูลเซสชันได้',
      500,
    );
  }
}
