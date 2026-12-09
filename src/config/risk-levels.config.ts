/**
 * Color System, Risk Level Tokens & Breathing Motion Spec
 * อ้างอิง:
 * - docs/design/ui-reference/color-risk-levels.md
 * - docs/design/ui-reference/design-system-and-motion.md
 */

import { RISK_MODEL_CONFIG } from './risk-weights.config.ts';

export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical';

export interface RiskLevelTheme {
  key: RiskLevel;
  labelTh: string;
  shortLabelTh: string;
  scoreRange: string;
  primary: string;
  bgTint: string;
  textDark: string;
  lungTint: string;
  /** รอบการหายใจ (วินาที/รอบ) จาก design-system-and-motion.md */
  breathingDurationSec: number;
  /** ความเร็ว Lottie เทียบเท่าจาก color-risk-levels.md */
  lottieSpeed: number;
  /** สัดส่วนการขยายปอด (%) จาก color-risk-levels.md */
  expansionPercent: number;
  /** ระยะขยาย scale สำหรับ Framer Motion */
  maxScale: number;
  /** จำนวนอนุภาค PM2.5 รอบปอด */
  particleCount: number;
}

export const RISK_LEVEL_THEMES: Record<RiskLevel, RiskLevelTheme> = {
  low: {
    key: 'low',
    labelTh: 'ปลอดภัย / สภาพดี',
    shortLabelTh: 'ปลอดภัย',
    scoreRange: '0 – 25',
    primary: '#10B981',
    bgTint: '#ECFDF5',
    textDark: '#065F46',
    lungTint: '#F472B6',
    breathingDurationSec: 4.0,
    lottieSpeed: 1.0,
    expansionPercent: 100,
    maxScale: 1.055,
    particleCount: 4,
  },
  moderate: {
    key: 'moderate',
    labelTh: 'เริ่มมีความเสี่ยง',
    shortLabelTh: 'เสี่ยงปานกลาง',
    scoreRange: '26 – 50',
    primary: '#F59E0B',
    bgTint: '#FFFBEB',
    textDark: '#92400E',
    lungTint: '#D97706',
    breathingDurationSec: 3.2,
    lottieSpeed: 1.15,
    expansionPercent: 90,
    maxScale: 1.045,
    particleCount: 8,
  },
  high: {
    key: 'high',
    labelTh: 'เสี่ยงสูง (ต้องเฝ้าระวัง)',
    shortLabelTh: 'เสี่ยงสูง',
    scoreRange: '51 – 75',
    primary: '#F97316',
    bgTint: '#FFF7ED',
    textDark: '#9A3412',
    lungTint: '#78716C',
    breathingDurationSec: 2.4,
    lottieSpeed: 1.35,
    expansionPercent: 80,
    maxScale: 1.036,
    particleCount: 13,
  },
  critical: {
    key: 'critical',
    labelTh: 'วิกฤตต่อสุขภาพปอด',
    shortLabelTh: 'วิกฤต',
    scoreRange: '76 – 100',
    primary: '#EF4444',
    bgTint: '#FEF2F2',
    textDark: '#991B1B',
    lungTint: '#3F3F46',
    breathingDurationSec: 1.8,
    lottieSpeed: 1.6,
    expansionPercent: 70,
    maxScale: 1.028,
    particleCount: 18,
  },
};

export function getRiskLevelFromScore(score: number): RiskLevel {
  const t = RISK_MODEL_CONFIG.riskLevelThresholds;
  if (score <= t.lowMax) return 'low';
  if (score <= t.moderateMax) return 'moderate';
  if (score <= t.highMax) return 'high';
  return 'critical';
}
