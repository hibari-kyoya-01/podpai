/**
 * Safe Structured Logger
 *
 * ข้อจำกัดสำคัญ (CLAUDE.md): ห้าม log ข้อมูลสุขภาพหรือข้อมูลระบุตัวตนเป็น plain text
 * ลงใน log หรือ error message ใดๆ โดยเด็ดขาด
 */

const SENSITIVE_KEYS = new Set([
  'age',
  'gender',
  'chronic_conditions',
  'smoking_status',
  'outdoor_hours',
  'protection_methods',
  'health_profile',
  'healthProfile',
  'line_user_id',
  'lineUserId',
  'line_user_id_encrypted',
  'authorization',
  'apikey',
  'service_role_key',
]);

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = redactSensitiveData(val, depth + 1);
      }
    }
    return sanitized;
  }

  return value;
}

export type LogLevel = 'info' | 'warn' | 'error';

export function logEvent(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>,
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: redactSensitiveData(meta) } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}
