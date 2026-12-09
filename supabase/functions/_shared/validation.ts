import { z } from 'npm:zod@3.24.2';
import { AppError } from './errors.ts';
import type {
  HealthProfileInput,
  LocationInput,
} from './types.ts';

/**
 * ขอบเขตพิกัดประเทศไทยโดยประมาณ (สอดคล้องกับ CHECK constraint ใน schema.sql)
 */
export const THAILAND_BOUNDS = {
  minLat: 5.5,
  maxLat: 20.5,
  minLng: 97.3,
  maxLng: 105.7,
} as const;

export const UUID_SCHEMA = z.string().uuid('รหัส session_id ไม่ถูกต้อง');

export const GENDER_VALUES = [
  'male',
  'female',
  'other',
  'prefer_not_to_say',
] as const;

export const CHRONIC_CONDITION_VALUES = [
  'none',
  'allergic_rhinitis',
  'asthma',
  'copd',
  'cardiovascular',
] as const;

export const SMOKING_STATUS_VALUES = [
  'never',
  'former',
  'secondhand',
  'occasional',
  'regular',
] as const;

export const OUTDOOR_HOURS_VALUES = [
  'under_1h',
  '1_to_3h',
  '3_to_6h',
  'over_6h',
] as const;

export const PROTECTION_METHOD_VALUES = [
  'n95_mask',
  'surgical_mask',
  'cloth_or_none',
  'air_purifier_home',
  'air_purifier_work',
] as const;

export const LOCATION_LABEL_VALUES = [
  'primary',
  'home',
  'work',
  'other',
] as const;

export const RISK_LEVEL_VALUES = [
  'low',
  'moderate',
  'high',
  'critical',
] as const;

export {
  ALLOWED_ALERT_THRESHOLDS,
  resolveDefaultAlertThreshold,
  type AllowedAlertThreshold,
} from '../../../src/config/alert-thresholds.config.ts';

const sanitizedOptionalPlaceName = z
  .string()
  .trim()
  .max(100, 'ชื่อพื้นที่ต้องไม่เกิน 100 ตัวอักษร')
  .transform((val) => val.replace(/[\u0000-\u001F\u007F<>]/g, ''))
  .nullable()
  .optional();

export const LocationSchema = z.object({
  lat: z
    .number({ invalid_type_error: 'ละติจูดต้องเป็นตัวเลข' })
    .finite('ละติจูดไม่ถูกต้อง')
    .min(-90, 'ละติจูดต้องอยู่ระหว่าง -90 ถึง 90')
    .max(90, 'ละติจูดต้องอยู่ระหว่าง -90 ถึง 90'),
  lng: z
    .number({ invalid_type_error: 'ลองจิจูดต้องเป็นตัวเลข' })
    .finite('ลองจิจูดไม่ถูกต้อง')
    .min(-180, 'ลองจิจูดต้องอยู่ระหว่าง -180 ถึง 180')
    .max(180, 'ลองจิจูดต้องอยู่ระหว่าง -180 ถึง 180'),
  label: z.enum(LOCATION_LABEL_VALUES).optional().default('primary'),
  district_name: sanitizedOptionalPlaceName,
  province_name: sanitizedOptionalPlaceName,
});

export const HealthProfileSchema = z.object({
  age: z
    .number({ invalid_type_error: 'อายุต้องเป็นตัวเลข' })
    .int('อายุต้องเป็นจำนวนเต็ม')
    .min(0, 'อายุต้องอยู่ระหว่าง 0 ถึง 120 ปี')
    .max(120, 'อายุต้องอยู่ระหว่าง 0 ถึง 120 ปี')
    .nullable()
    .optional(),
  gender: z.enum(GENDER_VALUES).nullable().optional(),
  chronic_conditions: z
    .array(z.enum(CHRONIC_CONDITION_VALUES))
    .max(5)
    .nullable()
    .optional(),
  smoking_status: z.enum(SMOKING_STATUS_VALUES).nullable().optional(),
  outdoor_hours: z.enum(OUTDOOR_HOURS_VALUES).nullable().optional(),
  protection_methods: z
    .array(z.enum(PROTECTION_METHOD_VALUES))
    .max(5)
    .nullable()
    .optional(),
});


/** v1.1: คำตอบ 18 ข้อ (optional ทุกข้อ) — ค่าที่อนุญาตตรงกับ src/data/questionnaire-v1.1.ts */
const opt = <T extends [string, ...string[]]>(v: T) => z.enum(v).nullable().optional();
export const AnswersV11Schema = z
  .object({
    age: z.number().int().min(5).max(77).nullable().optional(),
    outdoor_duration: opt(['none', 'some', 'half_day', 'almost_all_day']),
    primary_environment: opt(['home_ac', 'office', 'open_home', 'outdoor']),
    commute_mode: opt(['wfh', 'car_closed_ac', 'bts_mrt', 'bus_songthaew', 'motorcycle', 'walk_bike']),
    commute_duration: opt(['under_30', '30_90', 'over_90']),
    residence_enclosure: opt(['aircon_tight', 'aircon_standard', 'fan_open_window', 'open_house']),
    workplace_type: opt(['office_filtered', 'semi_open', 'outdoor']),
    close_window_high_pm: opt(['always', 'sometimes', 'never']),
    outdoor_exercise_freq: opt(['never', '1_2', '3_4', '5_plus']),
    exercise_type: opt(['brisk_walk', 'run', 'cycle', 'other_outdoor', 'gym']),
    exercise_time: opt(['dawn', 'evening', 'indoor']),
    work_exertion: opt(['none', 'light', 'heavy']),
    mask_type: opt(['none', 'cloth', 'surgical', 'kf94_kn95', 'n95']),
    mask_fit: opt(['tight_checked', 'normal', 'loose_frequent']),
    air_purifier: opt(['none', 'occasional', 'continuous']),
    check_aqi_habit: opt(['daily', 'sometimes', 'never']),
    is_vulnerable: z.boolean().nullable().optional(),
    indoor_sources: z.array(z.enum(['cigarette', 'incense', 'heavy_cooking', 'burning_waste'])).max(4).optional(),
  })
  .strict();

export const SaveHealthProfileRequestSchema = z.object({
  session_id: UUID_SCHEMA.optional(),
  consent_given: z.boolean(),
  consent_version: z.string().trim().max(32).optional().default('v1'),
  skip_health_data: z.boolean().optional().default(false),
  profile: HealthProfileSchema.optional(),
  answers_v1_1: AnswersV11Schema.optional(),
});

export const CalculateRiskRequestSchema = z.object({
  session_id: UUID_SCHEMA.optional(),
  location: LocationSchema,
  health_profile: HealthProfileSchema.nullable().optional(),
  use_saved_profile: z.boolean().optional().default(true),
  answers_v1_1: AnswersV11Schema.optional(),
});

export const CreateLineLinkRequestSchema = z.object({
  session_id: UUID_SCHEMA.optional(),
  location_id: UUID_SCHEMA.nullable().optional(),
  risk_level: z.enum(RISK_LEVEL_VALUES).optional(),
  alert_pm25_threshold: z
    .union([z.literal(25), z.literal(37.5), z.literal(50)], {
      errorMap: () => ({
        message: 'เกณฑ์แจ้งเตือนต้องเป็น 25, 37.5 หรือ 50 µg/m³ เท่านั้น',
      }),
    })
    .optional(),
});

export function isWithinThailand(lat: number, lng: number): boolean {
  return (
    lat >= THAILAND_BOUNDS.minLat &&
    lat <= THAILAND_BOUNDS.maxLat &&
    lng >= THAILAND_BOUNDS.minLng &&
    lng <= THAILAND_BOUNDS.maxLng
  );
}

export function validateLocationInThailand(input: unknown): LocationInput {
  const parsed = LocationSchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      'INVALID_INPUT',
      'ข้อมูลพิกัดไม่ถูกต้อง',
      400,
      parsed.error.flatten(),
    );
  }

  if (!isWithinThailand(parsed.data.lat, parsed.data.lng)) {
    throw new AppError(
      'LOCATION_OUT_OF_THAILAND',
      'ขออภัย ระบบรองรับเฉพาะพิกัดภายในประเทศไทยเท่านั้น กรุณาเลือกจังหวัด/เขตในประเทศไทย',
      400,
      {
        supported_bounds: THAILAND_BOUNDS,
      },
    );
  }

  return parsed.data;
}

export function hasAnyHealthDataProvided(
  profile?: HealthProfileInput | null,
): boolean {
  if (!profile) return false;
  return (
    profile.age !== undefined && profile.age !== null ||
    profile.gender !== undefined && profile.gender !== null ||
    (Array.isArray(profile.chronic_conditions) &&
      profile.chronic_conditions.length > 0) ||
    profile.smoking_status !== undefined && profile.smoking_status !== null ||
    profile.outdoor_hours !== undefined && profile.outdoor_hours !== null ||
    (Array.isArray(profile.protection_methods) &&
      profile.protection_methods.length > 0)
  );
}

export function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown,
  message = 'ข้อมูลที่ส่งมาไม่ถูกต้อง',
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError('INVALID_INPUT', message, 400, parsed.error.flatten());
  }
  return parsed.data;
}
