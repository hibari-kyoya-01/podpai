import { corsHeaders } from './cors.ts';
import { logEvent, redactSensitiveData } from './logger.ts';

export type ErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_JSON'
  | 'METHOD_NOT_ALLOWED'
  | 'LOCATION_OUT_OF_THAILAND'
  | 'CONSENT_REQUIRED'
  | 'SESSION_REQUIRED'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_EXPIRED'
  | 'AIR_QUALITY_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'DATABASE_ERROR'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
  request_id: string;
}

export interface ApiSuccessBody<T> {
  success: true;
  data: T;
  request_id: string;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(
    code: ErrorCode,
    message: string,
    status = 400,
    details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function jsonSuccess<T>(
  data: T,
  status = 200,
  requestId: string = crypto.randomUUID(),
): Response {
  const body: ApiSuccessBody<T> = {
    success: true,
    data,
    request_id: requestId,
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Request-Id': requestId,
    },
  });
}

export function jsonError(
  err: unknown,
  requestId: string = crypto.randomUUID(),
  endpoint?: string,
): Response {
  if (err instanceof AppError) {
    logEvent(err.status >= 500 ? 'error' : 'warn', 'api_error', {
      request_id: requestId,
      endpoint,
      code: err.code,
      status: err.status,
      message: err.message,
    });

    const body: ApiErrorBody = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined
          ? { details: redactSensitiveData(err.details) }
          : {}),
      },
      request_id: requestId,
    };

    return new Response(JSON.stringify(body), {
      status: err.status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'X-Request-Id': requestId,
      },
    });
  }

  const message =
    err instanceof Error ? err.message : 'เกิดข้อผิดพลาดภายในระบบ';
  logEvent('error', 'unhandled_api_error', {
    request_id: requestId,
    endpoint,
    error_message: message,
  });

  const body: ApiErrorBody = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง',
    },
    request_id: requestId,
  };

  return new Response(JSON.stringify(body), {
    status: 500,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Request-Id': requestId,
    },
  });
}

export async function parseJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(
      'INVALID_JSON',
      'รูปแบบข้อมูล JSON ไม่ถูกต้อง',
      400,
    );
  }
}
