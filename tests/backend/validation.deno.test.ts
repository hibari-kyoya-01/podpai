// Deno unit tests for Zod validation schemas (run with: deno test --allow-env tests/backend/validation.deno.test.ts)
import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { AppError } from '../../supabase/functions/_shared/errors.ts';
import {
  CalculateRiskRequestSchema,
  SaveHealthProfileRequestSchema,
  isWithinThailand,
  parseWithSchema,
  validateLocationInThailand,
} from '../../supabase/functions/_shared/validation.ts';

Deno.test('accepts coordinates inside Thailand and rejects outside', () => {
  assertEquals(isWithinThailand(13.7563, 100.5018), true); // Bangkok
  assertEquals(isWithinThailand(18.7883, 98.9853), true); // Chiang Mai
  assertEquals(isWithinThailand(35.6762, 139.6503), false); // Tokyo

  assertThrows(
    () => validateLocationInThailand({ lat: 35.6762, lng: 139.6503 }),
    AppError,
    'รองรับเฉพาะพิกัดภายในประเทศไทย',
  );
});

Deno.test('rejects invalid chronic_conditions outside whitelist', () => {
  assertThrows(
    () =>
      parseWithSchema(SaveHealthProfileRequestSchema, {
        consent_given: true,
        profile: {
          chronic_conditions: ['free_text_injection'],
        },
      }),
    AppError,
  );
});

Deno.test('allows skipping health_profile in calculate-risk request', () => {
  const parsed = parseWithSchema(CalculateRiskRequestSchema, {
    location: { lat: 13.7563, lng: 100.5018, province_name: 'กรุงเทพมหานคร' },
  });
  assertEquals(parsed.location.label, 'primary');
  assertEquals(parsed.use_saved_profile, true);
});
