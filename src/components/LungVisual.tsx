'use client';

import { motion } from 'framer-motion';
import React, { Suspense } from 'react';
import {
  RISK_LEVEL_THEMES,
  type RiskLevel,
} from '@/config/risk-levels.config';

const LazyLottie = React.lazy(() => import('lottie-react'));

interface LungVisualProps {
  riskLevel: RiskLevel;
  size?: number;
  /** ปิดการเคลื่อนไหวสำหรับตอน export รูปภาพนิ่ง (.PNG) */
  staticMode?: boolean;
  /** โทนพื้นหลังที่วางปอดอยู่ (ปรับสีเส้นขอบและแสงเรืองให้กลมกลืน) */
  surface?: 'light' | 'dark';
  /** Optional Lottie 2D JSON data (lazy-loaded เมื่อมีไฟล์ animationData) */
  lottieAnimationData?: Record<string, unknown> | null;
}

const PARTICLE_POSITIONS = [
  { x: 34, y: 22, r: 2.2, delay: 0 },
  { x: 66, y: 18, r: 1.8, delay: 0.4 },
  { x: 48, y: 12, r: 2.5, delay: 0.8 },
  { x: 26, y: 42, r: 1.6, delay: 1.1 },
  { x: 74, y: 40, r: 2.0, delay: 0.2 },
  { x: 42, y: 34, r: 1.7, delay: 0.7 },
  { x: 58, y: 32, r: 2.1, delay: 1.4 },
  { x: 30, y: 60, r: 1.9, delay: 0.5 },
  { x: 70, y: 58, r: 1.6, delay: 0.9 },
  { x: 44, y: 66, r: 2.3, delay: 1.2 },
  { x: 56, y: 68, r: 1.8, delay: 0.3 },
  { x: 22, y: 28, r: 1.5, delay: 1.5 },
  { x: 78, y: 26, r: 1.7, delay: 0.6 },
  { x: 50, y: 46, r: 2.0, delay: 1.0 },
  { x: 38, y: 52, r: 1.5, delay: 1.3 },
  { x: 62, y: 52, r: 1.6, delay: 0.1 },
  { x: 32, y: 74, r: 1.9, delay: 0.85 },
  { x: 68, y: 74, r: 1.7, delay: 1.15 },
];

/**
 * Multi-layered 2D Lung Visual (Lottie-ready + Framer Motion GPU-accelerated)
 * - ความเร็วการหายใจและสีเนื้อปอดเปลี่ยนตามระดับความเสี่ยง 4 ระดับใน color-risk-levels.md
 * - ใช้เฉพาะ transform และ opacity เพื่อให้ลื่นไหลบนมือถือราคาประหยัด
 */
export function LungVisual({
  riskLevel,
  size = 180,
  staticMode = false,
  surface = 'light',
  lottieAnimationData = null,
}: LungVisualProps) {
  const theme = RISK_LEVEL_THEMES[riskLevel];
  const visibleParticles = PARTICLE_POSITIONS.slice(0, theme.particleCount);
  const gradId = `lungGrad-${riskLevel}-${surface}`;
  const glowId = `lungGlow-${riskLevel}-${surface}`;

  if (lottieAnimationData && !staticMode) {
    return (
      <div
        style={{ width: size, height: size }}
        className="relative flex items-center justify-center select-none"
        aria-label={`ภาพจำลองปอดระดับ${theme.labelTh}`}
      >
        <Suspense
          fallback={
            <div
              style={{ width: size * 0.72, height: size * 0.72 }}
              className="rounded-full bg-slate-200/60 animate-pulse"
            />
          }
        >
          <LazyLottie
            animationData={lottieAnimationData}
            loop
            style={{ width: size, height: size }}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center select-none"
      role="img"
      aria-label={`ภาพจำลองปอด ระดับความเสี่ยง: ${theme.labelTh}`}
    >
      {/* วงแหวนแสง Glow รอบปอดเปลี่ยนสีแบบ smooth */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-2 rounded-full pointer-events-none"
        animate={
          staticMode
            ? { opacity: surface === 'dark' ? 0.35 : 0.28 }
            : {
                scale: [0.96, theme.maxScale, 0.96],
                opacity: surface === 'dark' ? [0.28, 0.48, 0.28] : [0.18, 0.36, 0.18],
              }
        }
        transition={{
          duration: theme.breathingDurationSec,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        style={{
          background: `radial-gradient(circle, ${theme.lungTint}55 0%, ${theme.primary}22 50%, transparent 72%)`,
        }}
      />

      {/* วงแหวนขอบบางแบบ Biometric UI */}
      <div
        aria-hidden="true"
        className="absolute inset-3 rounded-full pointer-events-none"
        style={{
          border:
            surface === 'dark'
              ? '1px solid rgba(255,255,255,0.08)'
              : '1px solid rgba(15,23,42,0.06)',
        }}
      />

      {/* ตัวปอด 2 ข้าง + หลอดลม + อนุภาคฝุ่น PM2.5 */}
      <motion.svg
        viewBox="0 0 100 100"
        className="relative z-10 w-[78%] h-[78%] overflow-visible"
        animate={
          staticMode
            ? { scale: 1 }
            : { scale: [1, theme.maxScale, 1] }
        }
        transition={{
          duration: theme.breathingDurationSec,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        <defs>
          <radialGradient id={gradId} cx="45%" cy="35%" r="70%">
            <stop offset="0%" stopColor={theme.lungTint} stopOpacity="0.95" />
            <stop offset="70%" stopColor={theme.lungTint} stopOpacity="0.88" />
            <stop offset="100%" stopColor={theme.textDark} stopOpacity="0.85" />
          </radialGradient>
          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow
              dx="0"
              dy="3"
              stdDeviation="3"
              floodColor={theme.lungTint}
              floodOpacity={surface === 'dark' ? 0.5 : 0.32}
            />
          </filter>
        </defs>

        {/* หลอดลม (Trachea & Main Bronchi) */}
        <path
          d="M50 12 L50 38 M50 37 C46 41, 41 44, 34 49 M50 37 C54 41, 59 44, 66 49"
          fill="none"
          stroke={surface === 'dark' ? '#E2E8F0' : '#CBD5E1'}
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M50 12 L50 38 M50 37 C46 41, 41 44, 34 49 M50 37 C54 41, 59 44, 66 49"
          fill="none"
          stroke={surface === 'dark' ? '#FFFFFF' : '#F8FAFC'}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* ปอดซ้าย (Left Lobe) */}
        <motion.path
          d="M45 36 C36 33, 24 41, 19 56 C15 68, 17 82, 27 85 C36 87, 45 81, 46 72 L46 42 C46 39, 46 37, 45 36 Z"
          fill={`url(#${gradId})`}
          filter={`url(#${glowId})`}
          animate={{ fillOpacity: 1 }}
          transition={{ duration: 0.45 }}
        />

        {/* ปอดขวา (Right Lobe) */}
        <motion.path
          d="M55 36 C64 33, 76 41, 81 56 C85 68, 83 82, 73 85 C64 87, 55 81, 54 72 L54 42 C54 39, 54 37, 55 36 Z"
          fill={`url(#${gradId})`}
          filter={`url(#${glowId})`}
          animate={{ fillOpacity: 1 }}
          transition={{ duration: 0.45 }}
        />

        {/* แขนงหลอดลมภายในปอด (Bronchioles Highlight) */}
        <g
          stroke={
            surface === 'dark'
              ? 'rgba(255,255,255,0.45)'
              : 'rgba(255,255,255,0.62)'
          }
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M41 48 L31 58 M37 54 L28 67 M39 60 L35 72" />
          <path d="M59 48 L69 58 M63 54 L72 67 M61 60 L65 72" />
        </g>

        {/* จุด Highlight เนื้อปอด + อนุภาค PM2.5 */}
        {visibleParticles.map((p, idx) => (
          <motion.circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill={
              riskLevel === 'low'
                ? 'rgba(255,255,255,0.75)'
                : surface === 'dark'
                  ? '#FCA5A5'
                  : '#FEF2F2'
            }
            animate={
              staticMode
                ? { opacity: 0.65 }
                : {
                    y: [0, 4, 0],
                    opacity: [0.3, 0.9, 0.3],
                  }
            }
            transition={{
              duration: 2.2 + (idx % 3) * 0.6,
              delay: p.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        ))}
      </motion.svg>
    </div>
  );
}
