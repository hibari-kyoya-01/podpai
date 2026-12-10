import type { QuestionnaireAnswers } from '../types/questionnaire.ts';

/**
 * สกินน้องปอด 4 อารมณ์ — เป็นการสื่อสารเชิงภาพเพื่อสร้างความตระหนักรู้ ไม่ใช่การวินิจฉัย
 * [ENG-EST] เกณฑ์ RR มาจากสเปกการ์ด v1.2 (ยังไม่ผ่านการตรวจโดยที่ปรึกษาการแพทย์) ไม่กระทบผลคำนวณ RR
 */
export type LungMood = 'grateful' | 'happy' | 'silly' | 'angry';

export const LUNG_MOOD_ORDER: LungMood[] = ['grateful', 'happy', 'silly', 'angry'];

export const LUNG_MOOD_RR = { grateful: 1.15, happy: 1.25, silly: 1.6 } as const;

export const LUNG_MOOD_COPY: Record<
  LungMood,
  { name: string; line: string; accent: string; tint: string; lung: string }
> = {
  grateful: {
    name: 'ปอดซาบซึ้ง',
    line: 'ขอบคุณนะที่ดูแลเราอย่างดี! หายใจคล่องสุดๆ เลย',
    accent: '#0F766E',
    tint: '#E6F6F1',
    lung: '#F6A5BE',
  },
  happy: {
    name: 'ปอดยิ้มแฉ่ง',
    line: 'วันนี้ปอดยังแฮปปี้อยู่! แต่อย่าชะล่าใจนะ เช็กค่าฝุ่นก่อนออกจากบ้านด้วยล่ะ',
    accent: '#B7791F',
    tint: '#FFF6DB',
    lung: '#F4A0B5',
  },
  silly: {
    name: 'ปอดมึนงง',
    line: 'แฮ่กๆ เริ่มมึนฝุ่นแล้วนะ! ช่วงนี้ฝุ่นแอบดุ อย่าลืมพก N95 ติดกระเป๋าไว้หน่อย',
    accent: '#C2410C',
    tint: '#FFEBDD',
    lung: '#E596A6',
  },
  angry: {
    name: 'ปอดโกรธแล้วนะ!',
    line: 'โกรธแล้วนะ! ปล่อยให้สูดฝุ่นสะสมแบบนี้ทุกวันไม่ไหวจริงๆ เริ่มป้องกันตั้งแต่วันนี้เลย!',
    accent: '#B91C1C',
    tint: '#FDE4E1',
    lung: '#D9667A',
  },
};

/** "มีอุปกรณ์ป้องกัน" = หน้ากากอนามัยขึ้นไป หรือใช้เครื่องฟอกอากาศ */
export function hasProtection(a: Pick<QuestionnaireAnswers, 'mask_type' | 'air_purifier'>): boolean {
  const mask = a.mask_type === 'surgical' || a.mask_type === 'kf94_kn95' || a.mask_type === 'n95';
  const purifier = a.air_purifier === 'occasional' || a.air_purifier === 'continuous';
  return mask || purifier;
}

/** เลือกสกินเริ่มต้น: มีแหล่งควันในบ้านหรือ RR > 1.60 → angry */
export function pickLungMood(rr: number, a: QuestionnaireAnswers): LungMood {
  if (rr > LUNG_MOOD_RR.silly || (a.indoor_sources?.length ?? 0) > 0) return 'angry';
  if (rr <= LUNG_MOOD_RR.grateful) return hasProtection(a) ? 'grateful' : 'happy';
  if (rr <= LUNG_MOOD_RR.happy) return 'happy';
  return 'silly';
}
