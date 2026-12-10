/**
 * จัดรูปแบบค่า RR สำหรับแสดงผลเท่านั้น (ไม่แตะสูตรใน risk-engine)
 * RR 1.00 = เทียบเท่าอากาศตามเกณฑ์ WHO
 */
export function rrPercent(mean: number): number {
  return Math.round((Number(mean.toFixed(2)) - 1) * 100);
}

export function rrTimes(mean: number): string {
  return `${mean.toFixed(2)} เท่า`;
}

/** เช่น "สูงขึ้น +10% (1.10 เท่า)" */
export function rrHeadline(mean: number): string {
  const p = rrPercent(mean);
  if (p === 0) return `เท่ากับเกณฑ์ WHO (${rrTimes(mean)})`;
  if (p > 0) return `สูงขึ้น +${p}% (${rrTimes(mean)})`;
  return `ต่ำกว่าเกณฑ์ ${Math.abs(p)}% (${rrTimes(mean)})`;
}

/** เช่น "+8% ถึง +12%" */
export function rrPercentRange(lower: number, upper: number): string {
  const f = (v: number) => { const p = rrPercent(v); return p > 0 ? `+${p}%` : `${p}%`; };
  return `${f(lower)} ถึง ${f(upper)}`;
}

export const RR_BASELINE_NOTE = 'เทียบกับอากาศสะอาดตามเกณฑ์ WHO (1.00 เท่า)';
