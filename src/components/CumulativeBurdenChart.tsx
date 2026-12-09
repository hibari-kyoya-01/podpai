'use client';

import type { CurvePoint } from '@/lib/exposure-model';

/**
 * กราฟภาระฝุ่นสะสม (µg/m³·ปี) จากอายุปัจจุบันถึง 78 ปี — SVG วาดเอง
 * เป็นค่าประมาณเชิงเปรียบเทียบ ไม่ใช่คำทำนายสุขภาพรายบุคคล
 */
export interface BurdenBand {
  /** ภาระสะสมขอบล่าง/บน ต่ออายุ (ยาวเท่า points) */
  low: number[];
  high: number[];
}

const W = 640;
const H = 300;
const PAD = { l: 52, r: 16, t: 16, b: 36 };

export function CumulativeBurdenChart({
  points,
  band,
  overlay,
  overlayLabel = 'ถ้าปรับพฤติกรรม',
  baseLabel = 'เส้นค่าฐานของพื้นที่คุณ',
}: {
  points: CurvePoint[];
  band?: BurdenBand;
  overlay?: CurvePoint[];
  overlayLabel?: string;
  baseLabel?: string;
}) {
  if (points.length < 2) return null;
  const ages = points.map((p) => p.age);
  const a0 = ages[0];
  const a1 = ages.at(-1)!;
  const maxY = Math.max(
    ...points.map((p) => p.cumulativeBurdenUser),
    ...(band?.high ?? []),
    ...(overlay?.map((p) => p.cumulativeBurdenUser) ?? []),
    points.at(-1)!.cumulativeBurdenWho,
  ) * 1.05;
  const x = (age: number) => PAD.l + ((age - a0) / Math.max(1, a1 - a0)) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / maxY) * (H - PAD.t - PAD.b);
  const line = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(ages[i]).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const bandPath = band
    ? `${line(band.high)}${[...band.low].reverse().map((v, i) => `L${x(ages[ages.length - 1 - i]).toFixed(1)},${y(v).toFixed(1)}`).join('')}Z`
    : '';
  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxY * t));
  const ticksX = ages.filter((a) => a === a0 || a === a1 || a % 10 === 0);
  const last = points.at(-1)!;

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="กราฟภาระฝุ่นสะสมถึงอายุ 78 ปี">
        {ticksY.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#E2E8F0" />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">{t.toLocaleString('th-TH')}</text>
          </g>
        ))}
        {ticksX.map((a) => (
          <text key={a} x={x(a)} y={H - PAD.b + 18} textAnchor="middle" className="fill-slate-500 text-[11px]">{a} ปี</text>
        ))}
        {band && <path d={bandPath} fill="#F97316" opacity={0.15} />}
        <path d={line(points.map((p) => p.cumulativeBurdenWho))} fill="none" stroke="#2B6CB0" strokeWidth={2} strokeDasharray="6 4" />
        <path d={line(points.map((p) => p.cumulativeBurdenUser))} fill="none" stroke="#DD6B20" strokeWidth={3} />
        {overlay && overlay.length === points.length && (
          <path d={line(overlay.map((p) => p.cumulativeBurdenUser))} fill="none" stroke="#0F766E" strokeWidth={3} />
        )}
        <circle cx={x(a1)} cy={y(last.cumulativeBurdenUser)} r={4} fill="#DD6B20" />
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <span><span className="mr-1 inline-block h-0.5 w-4 bg-[#DD6B20] align-middle" />{baseLabel}</span>
        {overlay && <span><span className="mr-1 inline-block h-0.5 w-4 bg-[#0F766E] align-middle" />{overlayLabel}</span>}
        <span><span className="mr-1 inline-block h-0.5 w-4 border-t-2 border-dashed border-[#2B6CB0] align-middle" />อากาศตามเกณฑ์ WHO (5 µg/m³)</span>
        {band && <span><span className="mr-1 inline-block h-2 w-4 bg-orange-200 align-middle" />ช่วงความแปรปรวนระหว่างปี (ต่ำสุด–สูงสุดของค่าเฉลี่ยรายปีในพื้นที่ จากข้อมูลย้อนหลัง 3 ปี)</span>}
      </figcaption>
    </figure>
  );
}
