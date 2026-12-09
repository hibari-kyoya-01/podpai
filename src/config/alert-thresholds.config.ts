/**
 * เกณฑ์แจ้งเตือน PM2.5 ผ่าน LINE (µg/m³)
 *
 * สถานะ: Draft (รอที่ปรึกษาทางการแพทย์/ระบาดวิทยาตรวจสอบ) — แยกเป็น config ตาม CLAUDE.md
 * ใช้ร่วมกันทั้ง frontend (LineConnectCTA) และ backend (supabase/functions/line-link)
 * เพื่อให้ค่าเริ่มต้น `alert_pm25_threshold` ผูกกับ `risk_level` ของผู้ใช้ตรงกันทุกฝั่ง
 */
import type { RiskLevel } from './risk-levels.config.ts';

export const ALLOWED_ALERT_THRESHOLDS = [25, 37.5, 50] as const;

export type AllowedAlertThreshold = (typeof ALLOWED_ALERT_THRESHOLDS)[number];

/** ค่าเริ่มต้นเมื่อยังไม่ทราบระดับความเสี่ยง (เกณฑ์มาตรฐานไทย) */
export const FALLBACK_ALERT_THRESHOLD: AllowedAlertThreshold = 37.5;

/**
 * จับคู่ระดับความเสี่ยง -> เกณฑ์แจ้งเตือนเริ่มต้น
 * - กลุ่มเสี่ยงสูง / วิกฤต -> 25 µg/m³ (เตือนเร็วขึ้น)
 * - กลุ่มทั่วไป (low / moderate) -> 37.5 µg/m³ (เกณฑ์มาตรฐานไทย)
 */
export const ALERT_THRESHOLD_BY_RISK_LEVEL: Record<RiskLevel, AllowedAlertThreshold> = {
  low: 37.5,
  moderate: 37.5,
  high: 25,
  critical: 25,
};

export function resolveDefaultAlertThreshold(
  riskLevel?: RiskLevel | null,
): AllowedAlertThreshold {
  if (!riskLevel) return FALLBACK_ALERT_THRESHOLD;
  return ALERT_THRESHOLD_BY_RISK_LEVEL[riskLevel] ?? FALLBACK_ALERT_THRESHOLD;
}
