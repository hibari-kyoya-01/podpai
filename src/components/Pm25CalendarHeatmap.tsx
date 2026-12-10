'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { countDailyBands, type DailyPm25 } from '@/lib/exposure-model';

/**
 * ปฏิทิน Heatmap PM2.5 รายวัน (SVG วาดเอง) — 7 แถว (จ.–อา.) × ~53 สัปดาห์
 * ค่าที่แสดงเป็นค่าประมาณจากแบบจำลอง Open-Meteo ไม่ใช่ค่าวัดจากสถานีโดยตรง
 */
const CELL = 13;
const GAP = 1.5;
const STEP = CELL + GAP;
const LEFT = 0; // ป้ายวันอยู่นอก SVG (sticky)
const TOP = 34;
const DAY_LABELS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function lerp(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * Math.min(1, Math.max(0, t))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function pm25Color(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '#F1F5F9';
  if (v <= 15) return lerp('#2B6CB0', '#90CDF4', v / 15);
  if (v <= 25) return lerp('#E2E8F0', '#FDE8D7', (v - 15) / 10);
  if (v <= 37.5) return lerp('#F6AD55', '#DD6B20', (v - 25) / 12.5);
  return lerp('#C53030', '#67000D', (v - 37.5) / 37.5);
}

function levelLabel(v: number | null): string {
  if (v === null) return 'ไม่มีข้อมูล';
  if (v <= 15) return 'ดีตามเกณฑ์ WHO';
  if (v <= 25) return 'พอใช้';
  if (v <= 37.5) return 'ปานกลาง';
  return 'สูงเกินมาตรฐานไทย';
}

interface Cell {
  date: string;
  pm25: number | null;
  col: number;
  row: number;
}

function buildYear(series: DailyPm25[]): { cells: Cell[]; cols: number; label: string } {
  if (series.length === 0) return { cells: [], cols: 0, label: '' };
  const first = new Date(`${series[0].date}T00:00:00Z`);
  const firstRow = (first.getUTCDay() + 6) % 7; // จันทร์ = 0
  const cells = series.map((d, i) => {
    const idx = i + firstRow;
    return { date: d.date, pm25: d.pm25, col: Math.floor(idx / 7), row: idx % 7 };
  });
  const cols = (cells.at(-1)?.col ?? 0) + 1;
  const y1 = Number(series[0].date.slice(0, 4)) + 543;
  const y2 = Number(series.at(-1)!.date.slice(0, 4)) + 543;
  return { cells, cols, label: y1 === y2 ? `${y1}` : `${y1}–${y2}` };
}

/** เส้นขั้นบันไดคั่นเดือน: ลากขอบซ้ายของวันที่ 1 ของแต่ละเดือน */
function monthBoundaries(cells: Cell[]): string[] {
  const paths: string[] = [];
  for (const c of cells) {
    if (c.date.slice(8) !== '01' || c === cells[0]) continue;
    const x = LEFT + c.col * STEP - GAP / 2;
    const yTop = TOP + c.row * STEP - GAP / 2;
    const yBottom = TOP + 7 * STEP - GAP / 2;
    if (c.row === 0) {
      paths.push(`M${x},${TOP - GAP / 2}V${yBottom}`);
    } else {
      paths.push(`M${x + STEP},${TOP - GAP / 2}V${yTop}H${x}V${yBottom}`);
    }
  }
  return paths;
}

function YearGrid({ series, animate }: { series: DailyPm25[]; animate: boolean }) {
  const [tip, setTip] = useState<Cell | null>(null);
  const { cells, cols, label } = useMemo(() => buildYear(series), [series]);
  const width = LEFT + cols * STEP;
  const height = TOP + 7 * STEP;
  const months = useMemo(
    () => cells.filter((c) => c.date.slice(8) === '01' || c === cells[0]),
    [cells],
  );

  return (
    <div className="relative">
      <div className="flex">
        <div className="sticky left-0 z-10 bg-white pr-1" style={{ paddingTop: TOP }}>
          {DAY_LABELS.map((d) => (
            <div key={d} className="text-[10px] leading-none text-slate-500" style={{ height: STEP, lineHeight: `${STEP}px` }}>
              {d}
            </div>
          ))}
        </div>
        <svg width={width} height={height} role="img" aria-label={`ปฏิทินค่าฝุ่น PM2.5 รายวัน ปี ${label}`}>
          <text x={0} y={12} className="fill-slate-900 text-[13px] font-bold">{label}</text>
          {months.map((c) => (
            <text key={c.date} x={LEFT + c.col * STEP} y={TOP - 6} className="fill-slate-500 text-[10px]">
              {MONTHS_TH[Number(c.date.slice(5, 7)) - 1]}
            </text>
          ))}
          {cells.map((c) => (
            <rect
              key={c.date}
              x={LEFT + c.col * STEP}
              y={TOP + c.row * STEP}
              width={CELL}
              height={CELL}
              rx={2}
              fill={pm25Color(c.pm25)}
              style={animate ? { animation: `pm-paint 0.4s ease-out ${c.col * 18}ms both` } : undefined}
              onMouseEnter={() => setTip(c)}
              onMouseLeave={() => setTip(null)}
              onClick={() => setTip(c)}
            />
          ))}
          {monthBoundaries(cells).map((d) => (
            <path key={d} d={d} fill="none" stroke="#CBD5E1" strokeWidth={1.25} pointerEvents="none" />
          ))}
        </svg>
      </div>
      {tip && (
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white shadow">
          {new Date(`${tip.date}T00:00:00Z`).toLocaleDateString('th-TH', { dateStyle: 'full', timeZone: 'UTC' })}
          {' · '}
          {tip.pm25 === null ? '—' : `${tip.pm25.toFixed(1)} µg/m³`} · {levelLabel(tip.pm25)}
        </div>
      )}
    </div>
  );
}

export function Pm25CalendarHeatmap({ series }: { series: DailyPm25[] }) {
  const [multiYear, setMultiYear] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // มือถือ: เลื่อนไปวันล่าสุด (ขวาสุด) ก่อน
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [multiYear, series]);
  const sorted = useMemo(() => [...series].sort((a, b) => a.date.localeCompare(b.date)), [series]);
  const latest = useMemo(() => sorted.slice(-365), [sorted]);
  const counts = useMemo(() => countDailyBands(latest), [latest]);
  const years = useMemo(() => {
    const last = sorted.slice(-1095);
    const out: DailyPm25[][] = [];
    for (let end = last.length; end > 0; end -= 365) out.push(last.slice(Math.max(0, end - 365), end));
    return out;
  }, [sorted]);

  if (sorted.length === 0) {
    return <p className="text-sm text-slate-500">ยังไม่มีข้อมูลฝุ่นรายวันของพื้นที่นี้</p>;
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <style>{`@keyframes pm-paint{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){rect{animation:none!important}}`}</style>
      <div className="mb-3 flex flex-wrap gap-2 text-xs font-medium">
        <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">ฝุ่นสูง {counts.high} วัน</span>
        <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-800">ปานกลาง {counts.medium} วัน</span>
        <span className="rounded-full bg-sky-100 px-3 py-1 text-sky-800">ฝุ่นน้อย {counts.low} วัน</span>
      </div>
      <div ref={scrollRef} className="space-y-4 overflow-x-auto pb-2">
        {(multiYear ? years : [latest]).map((y, i) => (
          <YearGrid key={`${multiYear}-${i}`} series={y} animate={i === 0} />
        ))}
      </div>
      <svg width="100%" height="34" viewBox="0 0 300 34" preserveAspectRatio="none" className="mt-2" aria-hidden>
        <defs>
          <linearGradient id="pm-legend">
            <stop offset="0%" stopColor="#2B6CB0" />
            <stop offset="20%" stopColor="#90CDF4" />
            <stop offset="21%" stopColor="#E2E8F0" />
            <stop offset="33%" stopColor="#FDE8D7" />
            <stop offset="34%" stopColor="#F6AD55" />
            <stop offset="50%" stopColor="#DD6B20" />
            <stop offset="51%" stopColor="#C53030" />
            <stop offset="100%" stopColor="#67000D" />
          </linearGradient>
        </defs>
        <rect x="0" y="4" width="300" height="10" rx="5" fill="url(#pm-legend)" />
      </svg>
      <div className="relative h-4 text-[10px] text-slate-500">
        <span className="absolute left-0">≤15</span>
        <span className="absolute left-1/2 -translate-x-1/2">37.5</span>
        <span className="absolute right-0">75+ µg/m³</span>
      </div>
      {sorted.length > 400 && (
        <button
          type="button"
          onClick={() => setMultiYear((v) => !v)}
          className="mt-3 text-sm font-medium text-brand-700 underline"
        >
          {multiYear ? 'ดูเฉพาะ 365 วันล่าสุด' : 'ดูย้อนหลัง 3 ปี'}
        </button>
      )}
      <p className="mt-2 text-[11px] text-slate-500">ค่าประมาณจากแบบจำลองคุณภาพอากาศ ไม่ใช่ค่าตรวจวัดจากสถานีโดยตรง</p>
    </div>
  );
}
