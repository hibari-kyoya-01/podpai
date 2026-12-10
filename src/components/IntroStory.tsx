'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LungMascot } from '@/components/LungMascot';
import { MEDICAL_DISCLAIMER_SHORT_TH } from '@/lib/local-calculator';

/**
 * ด่านแรกก่อนหน้าค้นหาจังหวัด — โทนเพื่อนชวนคุย ไม่ขู่
 * ตัวเลข/กราฟทั้งหมดในหน้านี้เป็น "ภาพตัวอย่างจำลอง" เพื่อเล่าเรื่อง ไม่ได้มาจากสูตรคำนวณหรือข้อมูลจริงของผู้ใช้
 */

type Air = 'clear' | 'dusty';

const AIR: Record<Air, { label: string; pm: number; mood: 'happy' | 'silly'; glow: string; caption: string }> = {
  clear: {
    label: 'อากาศใส',
    pm: 12,
    mood: 'happy',
    glow: 'rgba(144, 205, 244, 0.55)',
    caption: 'น้องปอดหายใจโล่ง ยิ้มแฉ่งเลย',
  },
  dusty: {
    label: 'ฝุ่นดุ',
    pm: 65,
    mood: 'silly',
    glow: 'rgba(246, 173, 85, 0.5)',
    caption: 'เริ่มมึนฝุ่นแล้ว ปอดต้องทำงานหนักขึ้น',
  },
};

/* ---------- Kinetic counter: 0 → 20,000 ครั้ง/วัน (ช่วงเดียวที่ขยับเองในหน้านี้) ---------- */

const BREATHS_PER_DAY = 20_000; // ค่าประมาณทั่วไปของผู้ใหญ่ ไม่ใช่ค่าเฉพาะบุคคล

function useCountUp(target: number, duration: number, skip: boolean) {
  // SSR/เน็ตช้า เห็นตัวเลขเต็มก่อน แล้วค่อยวิ่งจาก 0 เมื่อ JS พร้อม
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (skip) {
      setValue(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, skip]);
  return value;
}

/* ---------- การ์ดซ้าย: ปูมฝุ่น 365 วัน (จุดจำลอง ใช้สเกลสีเดียวกับ Heatmap จริง) ---------- */

function hex(h: string) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function lerp(a: string, b: string, t: number) {
  const [x, y] = [hex(a), hex(b)];
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`;
}
function pmColor(v: number) {
  if (v <= 15) return lerp('#2B6CB0', '#90CDF4', v / 15);
  if (v <= 25) return lerp('#E2E8F0', '#FDE8D7', (v - 15) / 10);
  if (v <= 37.5) return lerp('#F6AD55', '#DD6B20', (v - 25) / 12.5);
  return lerp('#C53030', '#67000D', (v - 37.5) / 37.5);
}

const DOT_COLS = 20;
const DOT_PITCH = 8;
// ปีจำลองแบบภาคเหนือ/กลาง: ฝุ่นหนา ม.ค.–เม.ย., ใสช่วงฝน, กลับมาขึ้นปลายปี (pseudo-random แบบคงที่ ไม่สุ่มใหม่ทุกครั้ง)
const DAYS = Array.from({ length: 365 }, (_, d) => {
  const haze = 48 * Math.exp(-(((d - 55) / 38) ** 2)) + 26 * Math.exp(-(((d - 360) / 30) ** 2));
  const noise = ((Math.sin(d * 12.9898) * 43758.5453) % 1) * 14;
  return pmColor(Math.max(4, 11 + haze + noise));
});

function DustAlmanac() {
  const rows = Math.ceil(DAYS.length / DOT_COLS);
  return (
    <svg
      viewBox={`0 0 ${DOT_COLS * DOT_PITCH} ${rows * DOT_PITCH}`}
      className="w-full h-auto"
      role="img"
      aria-label="ภาพตัวอย่างจุดสี 365 จุด ฝุ่นหนาช่วงต้นปีและปลายปี อากาศใสช่วงหน้าฝน"
    >
      {DAYS.map((fill, i) => (
        <circle
          key={i}
          cx={(i % DOT_COLS) * DOT_PITCH + DOT_PITCH / 2}
          cy={Math.floor(i / DOT_COLS) * DOT_PITCH + DOT_PITCH / 2}
          r={3}
          fill={fill}
        />
      ))}
    </svg>
  );
}

/* ---------- การ์ดขวา: เส้นภาระฝุ่นสะสม 2 เส้น ถึงอายุ 78 ปี (จำลอง) ---------- */

const CW = 160;
const CH = 128;
const PAD = { l: 4, r: 4, t: 10, b: 18 };

function BurdenLines({ active }: { active: Air }) {
  const x = (age: number) => PAD.l + (age / 78) * (CW - PAD.l - PAD.r);
  const y = (burden: number) => CH - PAD.b - (burden / (65 * 78)) * (CH - PAD.t - PAD.b);
  // ภาระสะสม ≈ ค่าฝุ่นเฉลี่ย × จำนวนปี (ภาพเปรียบเทียบเชิงแนวโน้ม ไม่ใช่ผลคำนวณจริง)
  const path = (pm: number) => `M${x(0)} ${y(0)} L${x(78)} ${y(pm * 78)}`;
  const lines: { key: Air; pm: number; color: string }[] = [
    { key: 'clear', pm: AIR.clear.pm, color: '#2B6CB0' },
    { key: 'dusty', pm: AIR.dusty.pm, color: '#DD6B20' },
  ];
  return (
    <svg
      viewBox={`0 0 ${CW} ${CH}`}
      className="w-full h-auto overflow-visible"
      role="img"
      aria-label="กราฟตัวอย่าง ภาระฝุ่นสะสมจากอายุ 0 ถึง 78 ปี เส้นฝุ่นดุชันกว่าเส้นอากาศใสราว 5 เท่า"
    >
      {[0.5, 1].map((t) => (
        <line key={t} x1={PAD.l} x2={CW - PAD.r} y1={y(65 * 78 * t)} y2={y(65 * 78 * t)} stroke="#E2E8F0" strokeDasharray="2 3" />
      ))}
      <line x1={PAD.l} x2={CW - PAD.r} y1={y(0)} y2={y(0)} stroke="#CBD5E1" />
      {lines.map((l) => {
        const on = l.key === active;
        return (
          <g key={l.key} style={{ opacity: on ? 1 : 0.35, transition: 'opacity 300ms ease' }}>
            <path d={path(l.pm)} fill="none" stroke={l.color} strokeWidth={on ? 3 : 2} strokeLinecap="round" style={{ transition: 'stroke-width 300ms ease' }} />
            <circle cx={x(78)} cy={y(l.pm * 78)} r={on ? 4 : 3} fill={l.color} />
          </g>
        );
      })}
      <text x={PAD.l} y={CH - 4} fontSize={9} fill="#64748B">อายุ 0</text>
      <text x={CW - PAD.r} y={CH - 4} fontSize={9} fill="#64748B" textAnchor="end">78 ปี</text>
    </svg>
  );
}

/* ---------- หน้า Intro ---------- */

export function IntroStory({ onStart }: { onStart: () => void }) {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [air, setAir] = useState<Air>('clear');
  const breaths = useCountUp(BREATHS_PER_DAY, 1800, !!reduce);
  const now = AIR[air];

  const start = () => {
    if (reduce) return onStart();
    setLeaving(true); // เฟดออกก่อนสลับหน้า
    window.setTimeout(onStart, 350);
  };

  return (
    <motion.section
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: 0.35 }}
      className="relative isolate min-h-dvh overflow-hidden bg-[#FAFAF9] px-5 pt-8 pb-6 sm:pt-12"
    >
      {/* Technical grid จางๆ ค่อยๆ เลือนที่ขอบจอ */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(15,23,42,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.05) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          maskImage: 'radial-gradient(ellipse 90% 70% at 50% 30%, #000 40%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 90% 70% at 50% 30%, #000 40%, transparent 100%)',
        }}
      />

      <div className="mx-auto flex w-full max-w-[520px] flex-col items-center">
        {/* น้องปอด + แสงเรืองตามสภาพอากาศ */}
        <div className="relative flex h-[188px] w-[188px] items-center justify-center">
          {(Object.keys(AIR) as Air[]).map((k) => (
            <div
              key={k}
              aria-hidden
              className="absolute inset-0 rounded-full blur-2xl transition-opacity duration-500"
              style={{ background: `radial-gradient(circle, ${AIR[k].glow} 0%, transparent 70%)`, opacity: air === k ? 1 : 0 }}
            />
          ))}
          <LungMascot mood={now.mood} size={156} className="relative" />
        </div>

        {/* สวิตช์จำลองสภาพอากาศ */}
        <div
          role="radiogroup"
          aria-label="ลองสลับสภาพอากาศ แล้วดูว่าน้องปอดรู้สึกยังไง"
          className="mt-3 grid grid-cols-2 rounded-full border border-slate-200 bg-white p-1"
        >
          {(Object.keys(AIR) as Air[]).map((k) => {
            const on = air === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setAir(k)}
                style={on ? { backgroundColor: k === 'clear' ? '#2B6CB0' : '#DD6B20' } : undefined}
                className={`relative flex h-10 min-w-[128px] items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057E7] ${
                  on ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="relative">{AIR[k].label}</span>
                <span className="relative tabular-nums font-semibold">{AIR[k].pm}</span>
              </button>
            );
          })}
        </div>
        <p aria-live="polite" className="mt-2.5 text-[13px] leading-snug text-slate-500">
          PM2.5 {now.pm} µg/m³ {now.caption}
        </p>

        {/* Kinetic counter + พาดหัว */}
        <div className="mt-9 text-center">
          <p className="text-[#0057E7]">
            <span className="sr-only">ราว 20,000 ครั้งต่อวัน</span>
            <span aria-hidden className="inline-flex items-baseline gap-2">
              <span className="text-sm font-medium text-slate-500">ราว</span>
              <span className="text-5xl sm:text-6xl font-bold tabular-nums tracking-tight leading-none">
                {breaths.toLocaleString('en-US')}
              </span>
              <span className="text-base font-semibold">ครั้ง/วัน</span>
            </span>
          </p>
          <h1 className="mt-4 text-[1.6rem] sm:text-[2.15rem] leading-[1.3] font-bold text-slate-900">
            {/* แบ่งวลีเป็นก้อน กันภาษาไทยตัดกลางคำ เช่น "ทุก/วัน" */}
            <span className="inline-block">คุณหายใจเข้าออกทุกวัน...</span>{' '}
            <span className="inline-block">แต่อากาศแถวบ้าน</span>
            <span className="inline-block">ใจดีกับปอดแค่ไหน?</span>
          </h1>
        </div>

        {/* Bento mini-cards */}
        <div className="mt-8 grid w-full grid-cols-2 gap-3">
          <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <DustAlmanac />
            <h2 className="mt-3 text-[15px] font-semibold leading-snug text-slate-900">ปูมฝุ่น 365 วัน</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500"><span className="inline-block">ย้อนดูอากาศทั้งปี</span><span className="inline-block">ในย่านที่คุณอยู่</span> <span className="inline-block">วันละหนึ่งจุด</span></p>
          </article>
          <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <BurdenLines active={air} />
            <h2 className="mt-3 text-[15px] font-semibold leading-snug text-slate-900">สะสมถึงอายุ 78 ปี</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500"><span className="inline-block">เทียบฝุ่นที่ปอดรับสะสม</span> <span className="inline-block">ระหว่างอากาศใส</span><span className="inline-block">กับฝุ่นดุ</span></p>
          </article>
        </div>
        <p className="mt-2 self-start text-[11px] text-slate-400">ภาพด้านบนเป็นตัวอย่างจำลอง ข้อมูลจริงของพื้นที่คุณจะแสดงในขั้นถัดไป</p>

        {/* CTA */}
        <button
          type="button"
          onClick={start}
          className="group mt-7 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#0057E7] text-base font-semibold text-white transition-colors hover:bg-[#0049C2] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057E7]"
        >
          เช็กอากาศแถวบ้านคุณเลย
          <ArrowRight aria-hidden className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
        </button>
        <p className="mt-2.5 text-xs text-slate-500">จากนั้นตอบคำถามสั้นๆ ราว 2 นาที</p>
      </div>

      <footer className="mx-auto mt-10 max-w-[520px] border-t border-slate-200 pt-4 text-center">
        <p className="text-xs leading-relaxed text-slate-500">{MEDICAL_DISCLAIMER_SHORT_TH}</p>
      </footer>
    </motion.section>
  );
}
