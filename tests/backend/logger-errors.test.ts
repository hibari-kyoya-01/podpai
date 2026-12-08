import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AppError,
  jsonError,
} from '../../supabase/functions/_shared/errors.ts';
import { redactSensitiveData } from '../../supabase/functions/_shared/logger.ts';

describe('Privacy-safe Logger & Standardized Error Responses', () => {
  it('redacts health profile fields and secrets recursively', () => {
    const sanitized = redactSensitiveData({
      session_id: 'abc-123',
      health_profile: {
        age: 42,
        chronic_conditions: ['asthma'],
        smoking_status: 'former',
      },
      nested: {
        line_user_id: 'U1234567890',
        protection_methods: ['n95_mask'],
      },
      safe_metric: 123,
    }) as Record<string, unknown>;

    assert.equal(sanitized.session_id, 'abc-123');
    assert.equal(sanitized.health_profile, '[REDACTED]');
    assert.deepEqual(sanitized.nested, {
      line_user_id: '[REDACTED]',
      protection_methods: '[REDACTED]',
    });
    assert.equal(sanitized.safe_metric, 123);
  });

  it('formats AppError consistently and strips sensitive details from response', async () => {
    const err = new AppError('INVALID_INPUT', 'ข้อมูลไม่ถูกต้อง', 400, {
      field: 'lat',
      age: 99,
    });
    const res = jsonError(err, 'req-1', 'calculate-risk');
    const body = (await res.json()) as {
      success: boolean;
      error: { code: string; message: string; details: Record<string, unknown> };
      request_id: string;
    };

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_INPUT');
    assert.equal(body.error.details.age, '[REDACTED]');
    assert.equal(body.request_id, 'req-1');
  });
});
