'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LungMascot } from '@/components/LungMascot';

const MODES = {
  clear: { label: 'อากาศใส 12', mood: 'happy', glow: 'rgba(0,87,231,0.22)' },
  dusty: { label: 'ฝุ่นดุ 65', mood: 'silly', glow: 'rgba(249,115,22,0.26)' },
} as const;
type Mode = keyof typeof MODES;

// สีระดับฝุ่นแบบย่อ (ไม่ import Pm25CalendarHeatmap เพื่อไม่ให้หน้าแรกหนักขึ้น)
const DOT = ['#BFDBFE', '#86EFAC', '#FDE047', '#FB923C', '#EF4444'];

/** ปูมฝุ่นจำลอง 365 วัน (ค่าคงที่ ไม่สุ่มตอน render → ไม่เกิด hydration mismatch) หนักช่วงปลายปี-ต้นปี */
function useYearDots() {
  return useMemo(() => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 365 }, (_, d) => {
      const season = Math.max(0, Math.cos(((d - 20) / 365) * 2 * Math.PI)); // สูงสุดราววันที่ 20
      return DOT[Math.min(4, Math.floor((0.12 + 0.6 * season + 0.4 * rnd()) * 5))];
    });
  }, []);
}

/** ตัวเลขวิ่ง 0 → 20,000 (ข้ามถ้าผู้ใช้ลดการเคลื่อนไหว) */
function useCounter(to: number, reduce: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (reduce) return setN(to);
    // ใช้ rAF แทน framer-motion animate() เพื่อไม่ให้ First Load JS หน้าแรกโตขึ้น
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1800);
      setN(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, reduce]);
  return n;
}

/** ด่านแรกก่อนหน้าค้นหาจังหวัด — Data Storytelling โทนเพื่อนชวนคุย ไม่ขู่ */
export function IntroStory({ onStart }: { onStart: () => void }) {
  const reduce = !!useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [mode, setMode] = useState<Mode>('clear');
  const dots = useYearDots();
  const count = useCounter(20000, reduce);

  const start = () => {
    if (reduce) return onStart();
    setLeaving(true); // เฟดออกก่อนสลับหน้า
    window.setTimeout(onStart, 350);
  };

  return (
    <motion.section
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: 0.35 }}
      className="min-h-dvh bg-[#FAFAF9] flex flex-col items-center justify-center px-5 py-8 text-center"
      style={{
        backgroundImage:
          'linear-gradient(rgba(15,23,42,0.045) 1px,transparent 1px),linear-gradient(90deg,rgba(15,23,42,0.045) 1px,transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      <div className="w-full max-w-[460px] flex flex-col items-center gap-5">
        {/* มาสคอต + สวิตช์จำลอง */}
        <div className="flex flex-col items-center gap-3">
          <div
            className="rounded-full p-3 transition-[background] duration-500"
            style={{ background: `radial-gradient(circle, ${MODES[mode].glow} 0%, transparent 68%)` }}
          >
            <LungMascot key={mode} mood={MODES[mode].mood} size={132} />
          </div>
          <div role="radiogroup" aria-label="จำลองสภาพอากาศ" className="inline-flex rounded-full bg-white border border-slate-200 p-1">
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors cursor-pointer ${
                  mode === m ? 'bg-[#0057E7] text-white' : 'text-slate-600'
                }`}
              >
                {MODES[m].label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">ภาพจำลองให้ลองเล่น ไม่ใช่ค่าจริงของพื้นที่คุณ</p>
        </div>

        {/* ตัวเลข + พาดหัว */}
        <div>
          <p className="text-slate-900">
            <span className="text-5xl font-bold tabular-nums text-[#0057E7]">{count.toLocaleString('en-US')}</span>{' '}
            <span className="text-base font-medium">ครั้ง/วัน</span>
          </p>
          <h1 className="mt-2 text-[1.55rem] leading-snug font-bold text-slate-900">
            คุณหายใจเข้าออกทุกวัน... แต่อากาศแถวบ้านใจดีกับปอดแค่ไหน?
          </h1>
        </div>

        {/* Bento 2 ใบ */}
        <div className="grid grid-cols-2 gap-3 w-full text-left">
          <div className="rounded-2xl bg-white border border-slate-200 p-3">
            <svg viewBox="0 0 76 80" className="w-full" role="img" aria-label="ภาพจำลองปูมฝุ่น 365 วัน">
              {dots.map((c, i) => (
                <rect key={i} x={(i % 19) * 4} y={Math.floor(i / 19) * 4} width="3.2" height="3.2" rx="0.8" fill={c} />
              ))}
            </svg>
            <p className="mt-2 text-sm font-semibold text-slate-800">ปูมฝุ่น 365 วัน</p>
            <p className="text-xs text-slate-500">ย้อนดูอากาศย่านที่คุณอยู่</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-3">
            <svg viewBox="0 0 76 80" className="w-full" role="img" aria-label="ภาพจำลองเส้นภาระฝุ่นสะสมถึงอายุ 78 ปี">
              <path d="M4 76H72M4 76V4" stroke="#CBD5E1" strokeWidth="1" fill="none" />
              <style>{'@keyframes intro-draw{from{stroke-dashoffset:100}}.intro-draw{animation:intro-draw 1.6s ease-out both}@media (prefers-reduced-motion:reduce){.intro-draw{animation:none}}'}</style>
              <path
                d="M4 72C24 66 48 58 72 48" strokeDasharray="100"
                stroke="#0057E7" strokeWidth="2.4" strokeLinecap="round" fill="none"
                className="intro-draw" style={{ animationDelay: '0.4s' }}
              />
              <path
                d="M4 72C28 64 50 40 72 8" strokeDasharray="100"
                stroke="#F97316" strokeWidth="2.4" strokeLinecap="round" fill="none"
                className="intro-draw" style={{ animationDelay: '0.7s' }}
              />
            </svg>
            <p className="mt-2 text-sm font-semibold text-slate-800">สะสมถึงอายุ 78 ปี</p>
            <p className="text-xs text-slate-500">เทียบ 2 เส้น อากาศใส vs ฝุ่นสูง</p>
          </div>
        </div>

        <button
          type="button"
          onClick={start}
          className="w-full h-14 rounded-full bg-[#0057E7] hover:bg-[#0049C2] text-white text-base font-semibold shadow-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057E7]"
        >
          เช็กอากาศแถวบ้านคุณเลย
          <ArrowRight className="w-5 h-5" aria-hidden />
        </button>
        <p className="text-xs leading-relaxed text-slate-500">
          ข้อมูลนี้เป็นการประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้ ไม่ใช่การวินิจฉัยทางการแพทย์
        </p>
      </div>
    </motion.section>
  );
}
