import type {
  AirQualityResult,
  HealthProfileFormState,
  RiskResultData,
  SelectedLocation,
} from '@/types/lung-simulator';
import type { QuestionnaireAnswers } from '@/types/questionnaire';

export type BackendErrorCode =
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
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR';

export class ApiClientError extends Error {
  readonly code: BackendErrorCode;
  readonly status: number;

  constructor(code: BackendErrorCode, message: string, status = 500) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

const FRIENDLY_ERROR_MESSAGES: Record<BackendErrorCode, string> = {
  INVALID_INPUT: 'ข้อมูลที่กรอกไม่ครบถ้วนหรือไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง',
  INVALID_JSON: 'รูปแบบข้อมูลที่ส่งไม่ถูกต้อง กรุณาลองใหม่',
  METHOD_NOT_ALLOWED: 'คำขอไม่รองรับ กรุณาลองใหม่อีกครั้ง',
  LOCATION_OUT_OF_THAILAND:
    'ขออภัย ระบบรองรับเฉพาะพิกัดภายในประเทศไทยเท่านั้น กรุณาเลือกจังหวัด/เขตในประเทศไทย',
  CONSENT_REQUIRED:
    'กรุณายืนยันความยินยอมตามนโยบายความเป็นส่วนตัวก่อนบันทึกข้อมูลสุขภาพ',
  SESSION_REQUIRED: 'เซสชันหมดอายุ ระบบกำลังเริ่มเซสชันใหม่ให้คุณ',
  SESSION_NOT_FOUND: 'ไม่พบข้อมูลเซสชันเดิม กรุณาเริ่มต้นใหม่อีกครั้ง',
  SESSION_EXPIRED: 'เซสชันหมดอายุแล้ว กรุณาเริ่มต้นใหม่อีกครั้ง',
  AIR_QUALITY_UNAVAILABLE:
    'ไม่สามารถดึงข้อมูลค่าฝุ่น PM2.5 ได้ชั่วคราว กรุณาลองใหม่ในอีกสักครู่',
  RATE_LIMITED: 'มีการใช้งานถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
  DATABASE_ERROR: 'ระบบฐานข้อมูลขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง',
  INTERNAL_ERROR: 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง',
  NETWORK_ERROR:
    'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตหรือเซิร์ฟเวอร์ได้ กรุณาตรวจสอบสัญญาณมือถือ',
  TIMEOUT_ERROR:
    'การดึงข้อมูลฝุ่นย้อนหลังใช้เวลานานกว่าปกติ กรุณาลองใหม่อีกครั้ง',
};

export function toFriendlyThaiError(
  code: BackendErrorCode,
  fallbackMessage?: string,
): string {
  return FRIENDLY_ERROR_MESSAGES[code] ?? fallbackMessage ?? FRIENDLY_ERROR_MESSAGES.INTERNAL_ERROR;
}

export function isBackendConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

function getSupabaseConfig(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new ApiClientError(
      'INTERNAL_ERROR',
      'ยังไม่ได้ตั้งค่าการเชื่อมต่อ Backend',
      500,
    );
  }
  return { url: url.replace(/\/+$/, ''), anonKey };
}

interface RawApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code?: BackendErrorCode;
    message?: string;
  };
}

async function requestEdgeFunction<T>(
  path: string,
  options: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    sessionId?: string | null;
    body?: unknown;
    timeoutMs?: number;
  },
): Promise<T> {
  const { url, anonKey } = getSupabaseConfig();
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 20000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  };
  if (options.sessionId) {
    headers['x-session-id'] = options.sessionId;
  }

  try {
    const res = await fetch(`${url}/functions/v1/${path}`, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const json = (await res.json()) as RawApiResponse<T>;
    if (!res.ok || !json.success || json.data === undefined) {
      const code = json.error?.code ?? 'INTERNAL_ERROR';
      const msg =
        json.error?.message || toFriendlyThaiError(code);
      throw new ApiClientError(code, msg, res.status);
    }

    return json.data;
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(
        'TIMEOUT_ERROR',
        FRIENDLY_ERROR_MESSAGES.TIMEOUT_ERROR,
        408,
      );
    }
    throw new ApiClientError(
      'NETWORK_ERROR',
      FRIENDLY_ERROR_MESSAGES.NETWORK_ERROR,
      0,
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface SessionData {
  session_id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
}

export async function createSessionApi(): Promise<SessionData> {
  return requestEdgeFunction<SessionData>('sessions', {
    method: 'POST',
    timeoutMs: 10000,
  });
}

export async function saveHealthProfileApi(
  sessionId: string,
  params: {
    consent_given: boolean;
    skip_health_data: boolean;
    profile?: HealthProfileFormState;
    answers_v1_1?: QuestionnaireAnswers;
  },
): Promise<{ id: string; session_id: string }> {
  return requestEdgeFunction('health-profile', {
    method: 'PUT',
    sessionId,
    body: {
      consent_given: params.consent_given,
      consent_version: 'v1',
      skip_health_data: params.skip_health_data,
      profile: params.skip_health_data ? undefined : params.profile,
      answers_v1_1: params.answers_v1_1,
    },
    timeoutMs: 10000,
  });
}

export interface CalculateRiskResponse {
  risk_result_id: string;
  created_at: string;
  cache_hit?: boolean;
  location: {
    id: string;
    label: string;
    lat: number;
    lng: number;
    district_name: string | null;
    province_name: string | null;
  };
  air_quality: AirQualityResult;
  risk: RiskResultData;
}

export async function calculateRiskApi(
  sessionId: string,
  params: {
    location: SelectedLocation;
    health_profile: HealthProfileFormState | null;
    use_saved_profile: boolean;
    answers_v1_1?: QuestionnaireAnswers;
  },
): Promise<CalculateRiskResponse> {
  return requestEdgeFunction<CalculateRiskResponse>('calculate-risk', {
    method: 'POST',
    sessionId,
    body: {
      location: {
        lat: params.location.lat,
        lng: params.location.lng,
        label: 'primary',
        district_name: params.location.district_name ?? null,
        province_name: params.location.province_name,
      },
      health_profile: params.health_profile,
      use_saved_profile: params.use_saved_profile,
      answers_v1_1: params.answers_v1_1,
    },
    timeoutMs: 28000,
  });
}

export interface LineLinkResponse {
  id: string;
  link_code: string;
  status: string;
  alert_pm25_threshold: number;
  code_expires_at: string;
  deep_link_url: string | null;
}

export async function createLineLinkApi(
  sessionId: string,
  alertPm25Threshold: 25 | 37.5 | 50,
  riskLevel?: 'low' | 'moderate' | 'high' | 'critical',
): Promise<LineLinkResponse> {
  return requestEdgeFunction<LineLinkResponse>('line-link', {
    method: 'POST',
    sessionId,
    body: {
      risk_level: riskLevel,
      alert_pm25_threshold: alertPm25Threshold,
    },
    timeoutMs: 10000,
  });
}

export interface UploadResultCardResponse {
  storage_path: string;
  signed_url: string;
  expires_at: string;
  cache_hit: boolean;
}

export async function uploadResultCardApi(
  sessionId: string,
  params: {
    risk_result_id: string;
    ratio: '1x1' | '9x16';
    image_base64: string;
  },
): Promise<UploadResultCardResponse> {
  return requestEdgeFunction<UploadResultCardResponse>('result-card', {
    method: 'POST',
    sessionId,
    body: params,
    timeoutMs: 20000,
  });
}

/** v1.1: ดึงค่าฝุ่นของพื้นที่ (ค่าเฉลี่ยย้อนหลัง + daily_series สำหรับ Heatmap) โดยไม่ต้องมี session */
export async function getAirQualityApi(
  lat: number,
  lng: number,
): Promise<{ air_quality: AirQualityResult }> {
  const qs = `lat=${lat.toFixed(4)}&lng=${lng.toFixed(4)}`;
  return requestEdgeFunction(`air-quality?${qs}`, { method: 'GET', timeoutMs: 30000 });
}
