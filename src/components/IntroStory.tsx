'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { LungMascot } from '@/components/LungMascot';

/**
 * ด่านแรกก่อนหน้าค้นหาจังหวัด: เทียบขนาดเส้นผม / ละอองเกสร / PM2.5 แบบสัดส่วนจริง
 * ขนาดเป็นค่าประมาณทั่วไปเพื่อสร้างความตระหนักรู้ ไม่ได้มาจากสูตรคำนวณหรือข้อมูลของผู้ใช้
 */

type Key = 'hair' | 'pollen' | 'pm25';

const ITEMS: Record<Key, { tab: string; um: number; mood: 'happy' | 'silly'; color: string; text: string }> = {
  hair: {
    tab: 'เส้นผมมนุษย์',
    um: 70, // [ENG-EST] เส้นผมมนุษย์ราว 50–70 µm
    mood: 'happy',
    color: '#CBD5E1',
    text: 'มองเห็นได้ด้วยตาเปล่า ขนจมูกและเยื่อบุทางเดินหายใจดักจับได้สบาย',
  },
  pollen: {
    tab: 'ละอองเกสร',
    um: 10,
    mood: 'happy',
    color: '#D69E2E',
    text: 'เล็กกว่าเส้นผม 7 เท่า มักติดค้างอยู่บริเวณลำคอและโพรงจมูก',
  },
  pm25: {
    tab: 'ฝุ่นจิ๋ว PM2.5',
    um: 2.5,
    mood: 'silly',
    color: '#0057E7',
    text: 'เล็กกว่าเส้นผมเกือบ 30 เท่า ทะลุผ่านด่านป้องกันลงลึกถึงถุงลมปอดได้โดยตรง',
  },
};
const KEYS = Object.keys(ITEMS) as Key[];

/* ---------- เวทีเทียบขนาด: วงกลมทั้งสามวางบนเส้นฐานเดียวกัน สเกลเดียวกัน ---------- */

const PX_PER_UM = 110 / 70; // รัศมี (หน่วย SVG) ต่อเส้นผ่านศูนย์กลาง 1 µm: เส้นผม 70 µm → r = 110
const BASE_Y = 236;
// จุดศูนย์กลางแนวนอนของแต่ละวง
const CX: Record<Key, number> = { hair: 124, pollen: 266, pm25: 312 };

function ScaleStage({ active }: { active: Key }) {
  return (
    <svg
      viewBox="0 0 330 262"
      className="w-full h-auto"
      role="img"
      aria-label="วงกลมเทียบขนาดตามสัดส่วนจริง เส้นผม 70 ไมครอน ละอองเกสร 10 ไมครอน และฝุ่น PM2.5 2.5 ไมครอน"
    >
      <line x1={4} x2={326} y1={BASE_Y} y2={BASE_Y} stroke="#94A3B8" strokeWidth={1} />
      {KEYS.map((k) => {
        const it = ITEMS[k];
        const r = it.um * PX_PER_UM;
        const on = k === active;
        return (
          <g key={k} style={{ opacity: on ? 1 : k === 'hair' ? 0.7 : 0.32, transition: 'opacity 350ms ease' }}>
            <circle
              cx={CX[k]}
              cy={BASE_Y - r}
              r={r}
              fill={k === 'hair' ? '#E2E8F0' : it.color}
              stroke={k === 'hair' ? '#CBD5E1' : 'none'}
              strokeWidth={1.5}
            />
            {k === 'pm25' && on && (
              // วงชี้ตำแหน่ง เพราะจุดจริงเล็กมากบนจอมือถือ
              <circle
                cx={CX[k]}
                cy={BASE_Y - r}
                r={11}
                fill="none"
                stroke="#0057E7"
                strokeWidth={1.25}
                className="motion-safe:animate-ping"
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              />
            )}
            <text
              x={k === 'pm25' ? 326 : CX[k]}
              y={BASE_Y + 18}
              textAnchor={k === 'pm25' ? 'end' : 'middle'}
              fontSize={11}
              fontWeight={on ? 600 : 400}
              fill={on ? '#0F172A' : '#64748B'}
            >
              {it.um} µm
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- หน้า Intro ---------- */

export function IntroStory({ onStart }: { onStart: () => void }) {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [active, setActive] = useState<Key>('hair');
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const now = ITEMS[active];

  const start = () => {
    if (reduce) return onStart();
    setLeaving(true); // เฟดออกก่อนสลับหน้า
    window.setTimeout(onStart, 350);
  };

  const onTabKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + KEYS.length) % KEYS.length;
    setActive(KEYS[next]);
    tabs.current[next]?.focus();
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

      <div className="mx-auto flex w-full max-w-[520px] flex-col">
        <p className="text-sm font-medium text-[#0057E7]">ปอดภัย เรื่องน่ารู้ก่อนเช็กค่าฝุ่น</p>
        <h1 className="mt-3 text-[1.75rem] sm:text-[2.4rem] leading-[1.25] font-bold text-slate-900 text-balance">
          {/* แบ่งวลีเป็นก้อน กันภาษาไทยตัดกลางคำ */}
          <span className="inline-block">เล็กกว่าเส้นผม 30 เท่า...</span>{' '}
          <span className="inline-block">จนด่านป้องกันในจมูก</span>
          <span className="inline-block">ดักไม่ทัน</span>
        </h1>
        <p className="mt-3 max-w-[34ch] text-[15px] leading-relaxed text-slate-600">
          ลองแตะเทียบขนาดจริงของสิ่งที่ปอดต้องเจอในทุกๆ ลมหายใจ ก่อนไปเช็กตัวเลขของพื้นที่คุณ
        </p>

        {/* Interactive scale comparison */}
        <div className="mt-7 rounded-3xl border border-slate-200 bg-white p-4 sm:p-5">
          <div role="tablist" aria-label="เลือกสิ่งที่จะเทียบขนาด" className="grid grid-cols-3 gap-1 rounded-full bg-slate-100 p-1">
            {KEYS.map((k, i) => {
              const on = k === active;
              return (
                <button
                  key={k}
                  ref={(el) => {
                    tabs.current[i] = el;
                  }}
                  id={`scale-tab-${k}`}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls="scale-panel"
                  tabIndex={on ? 0 : -1}
                  onClick={() => setActive(k)}
                  onKeyDown={(e) => onTabKey(e, i)}
                  className={`min-h-11 rounded-full px-2 text-[13px] leading-tight font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057E7] ${
                    on ? (k === 'pm25' ? 'bg-[#0057E7] text-white' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ITEMS[k].tab}
                </button>
              );
            })}
          </div>

          <div id="scale-panel" role="tabpanel" aria-labelledby={`scale-tab-${active}`}>
            <div className="mt-4">
              <ScaleStage active={active} />
            </div>
            <div className="mt-2 flex items-center gap-3 border-t border-slate-100 pt-4">
              <LungMascot mood={now.mood} size={84} className="shrink-0" />
              <div aria-live="polite">
                <p className="text-[15px] font-semibold text-slate-900">
                  {now.tab} <span className="tabular-nums" style={{ color: active === 'hair' ? '#64748B' : now.color }}>{now.um} ไมครอน</span>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{now.text}</p>
              </div>
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">วงกลมวาดตามสัดส่วนเส้นผ่านศูนย์กลางจริง ขนาดเป็นค่าประมาณโดยทั่วไป</p>

        {/* CTA */}
        <button
          type="button"
          onClick={start}
          className="group mt-7 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[#0057E7] text-base font-semibold text-white transition-colors hover:bg-[#0049C2] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057E7]"
        >
          เช็กอากาศแถวบ้านคุณเลย
          <ArrowRight aria-hidden className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      <footer className="mx-auto mt-10 max-w-[520px] border-t border-slate-200 pt-4 text-center">
        <p className="text-xs leading-relaxed text-slate-500">
          ข้อมูลนี้เป็นการประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้ ไม่ใช่การวินิจฉัยทางการแพทย์
        </p>
      </footer>
    </motion.section>
  );
}
