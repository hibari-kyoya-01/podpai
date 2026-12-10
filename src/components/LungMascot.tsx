'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { LUNG_MOOD_COPY, type LungMood } from '@/config/lung-mood.config';

/**
 * น้องปอด 4 อารมณ์ (SVG วาดเอง ไม่มีไฟล์ภาพ → โหลดเร็วบนเน็ตช้า และจับภาพ toPng ได้ชัวร์)
 * เป็นตัวการ์ตูนสื่อสารแนวโน้มความเสี่ยง ไม่ใช่ภาพอวัยวะจริงของผู้ใช้
 */
const LEFT = 'M92 66 C60 56 28 86 28 132 C28 168 54 184 80 178 C96 174 98 160 98 140 L98 80 Z';
const RIGHT = 'M108 66 C140 56 172 86 172 132 C172 168 146 184 120 178 C104 174 102 160 102 140 L102 80 Z';
const INK = '#4A1D2E';

function Eyes({ mood }: { mood: LungMood }) {
  switch (mood) {
    case 'grateful':
      return (
        <g>
          {[72, 128].map((x) => (
            <g key={x}>
              <circle cx={x} cy={116} r={11} fill={INK} />
              <circle cx={x - 3.5} cy={112} r={4} fill="#fff" />
              <circle cx={x + 4} cy={120} r={2} fill="#fff" />
              <path d={`M${x + 9} 100 l1.6 3.6 3.6 1.6 -3.6 1.6 -1.6 3.6 -1.6 -3.6 -3.6 -1.6 3.6 -1.6z`} fill="#FFF3B0" />
            </g>
          ))}
        </g>
      );
    case 'happy':
      return (
        <g fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round">
          <path d="M60 118 Q72 102 84 118" />
          <path d="M116 118 Q128 102 140 118" />
        </g>
      );
    case 'silly':
      return (
        <g fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round">
          {[72, 128].map((x) => (
            <path key={x} transform={`translate(${x} 116)`} d="M0 0 a2 2 0 0 1 4 0 a4 4 0 0 1 -8 0 a6 6 0 0 1 12 0 a8 8 0 0 1 -16 0 a10 10 0 0 1 20 0" />
          ))}
        </g>
      );
    case 'angry':
      return (
        <g>
          <path d="M56 98 L88 110" stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <path d="M144 98 L112 110" stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <circle cx={74} cy={122} r={7} fill={INK} />
          <circle cx={126} cy={122} r={7} fill={INK} />
          <circle cx={72} cy={120} r={2.2} fill="#fff" />
          <circle cx={124} cy={120} r={2.2} fill="#fff" />
        </g>
      );
  }
}

function Mouth({ mood }: { mood: LungMood }) {
  switch (mood) {
    case 'grateful':
      return <path d="M86 142 Q100 156 114 142" fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />;
    case 'happy':
      return (
        <g>
          <path d="M82 138 Q100 168 118 138 Z" fill={INK} />
          <path d="M91 152 Q100 160 109 152 Q100 148 91 152Z" fill="#F87171" />
        </g>
      );
    case 'silly':
      return (
        <g>
          <path d="M84 144 Q100 150 116 142" fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />
          <path d="M98 146 q2 20 12 14 q4 -6 2 -16z" fill="#F43F5E" stroke={INK} strokeWidth={2} />
        </g>
      );
    case 'angry':
      return <path d="M84 156 Q100 140 116 156" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />;
  }
}

function Extras({ mood }: { mood: LungMood }) {
  switch (mood) {
    case 'grateful':
      return (
        <g>
          <path d="M100 178 c-12 -8 -20 -16 -12 -24 c5 -4 10 0 12 4 c2 -4 7 -8 12 -4 c8 8 0 16 -12 24z" fill="#F43F5E" />
          <ellipse cx={80} cy={170} rx={11} ry={6} fill="#F9A8BE" transform="rotate(-25 80 170)" />
          <ellipse cx={120} cy={170} rx={11} ry={6} fill="#F9A8BE" transform="rotate(25 120 170)" />
        </g>
      );
    case 'happy':
      return (
        <g fill="#FB7185" opacity={0.55}>
          <ellipse cx={52} cy={138} rx={9} ry={6} />
          <ellipse cx={148} cy={138} rx={9} ry={6} />
        </g>
      );
    case 'silly':
      return (
        <g fill="#8B7355">
          <circle cx={26} cy={80} r={4} /><circle cx={176} cy={96} r={5} /><circle cx={40} cy={52} r={3} />
          <circle cx={164} cy={58} r={3.5} /><circle cx={18} cy={118} r={2.5} /><circle cx={186} cy={134} r={3} />
        </g>
      );
    case 'angry':
      return (
        <g>
          <g fill="#9CA3AF" opacity={0.85}>
            <circle cx={88} cy={14} r={9} /><circle cx={100} cy={6} r={11} /><circle cx={113} cy={14} r={8} />
          </g>
          <ellipse cx={46} cy={142} rx={11} ry={9} fill="#F87171" opacity={0.7} />
          <ellipse cx={154} cy={142} rx={11} ry={9} fill="#F87171" opacity={0.7} />
        </g>
      );
  }
}

export function LungMascot({ mood, size = 220, className, still = false }: { mood: LungMood; size?: number; className?: string; still?: boolean }) {
  const reduce = useReducedMotion() || still; // still = ภาพนิ่ง (โปสเตอร์/ชิปเลือกสกิน)
  const c = LUNG_MOOD_COPY[mood];
  return (
    <motion.svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role="img"
      aria-label={`น้องปอดอารมณ์ ${c.name}`}
      className={className}
      animate={reduce ? undefined : mood === 'angry' ? { x: [0, -2, 2, -2, 0] } : mood === 'silly' ? { rotate: [-3, 3, -3] } : { scale: [1, 1.035, 1] }}
      transition={{ duration: mood === 'angry' ? 0.5 : mood === 'silly' ? 1.6 : 3.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      <rect x={94} y={26} width={12} height={46} rx={6} fill="#E9A2B4" />
      <path d="M100 66 Q86 74 80 90 M100 66 Q114 74 120 90" stroke="#E9A2B4" strokeWidth={6} strokeLinecap="round" fill="none" />
      <path d={LEFT} fill={c.lung} />
      <path d={RIGHT} fill={c.lung} />
      <path d="M44 100 Q40 120 46 140" stroke="#fff" strokeOpacity={0.35} strokeWidth={5} strokeLinecap="round" fill="none" />
      <Eyes mood={mood} />
      <Mouth mood={mood} />
      <Extras mood={mood} />
    </motion.svg>
  );
}
