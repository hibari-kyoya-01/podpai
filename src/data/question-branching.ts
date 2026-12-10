import type { QuestionnaireAnswers } from '../types/questionnaire.ts';

/**
 * คำถามย่อยแตกแขนง: ซ่อนไว้ก่อน กางเมื่อคำตอบของข้อแม่เข้าเงื่อนไข
 * (ไม่แก้โครงสร้าง 18 ข้อ — ข้อที่ซ่อนอยู่ยังเป็น null ซึ่ง engine ใช้ค่า default ได้อยู่แล้ว)
 */
type ChildKey = 'commute_duration' | 'exercise_type' | 'exercise_time' | 'mask_fit';
type Answers = Partial<QuestionnaireAnswers>;

const RULES: Record<ChildKey, { parent: keyof QuestionnaireAnswers; show: (a: Answers) => boolean }> = {
  commute_duration: { parent: 'commute_mode', show: (a) => !!a.commute_mode && a.commute_mode !== 'wfh' },
  exercise_type: { parent: 'outdoor_exercise_freq', show: (a) => !!a.outdoor_exercise_freq && a.outdoor_exercise_freq !== 'never' },
  exercise_time: { parent: 'outdoor_exercise_freq', show: (a) => !!a.outdoor_exercise_freq && a.outdoor_exercise_freq !== 'never' },
  mask_fit: { parent: 'mask_type', show: (a) => !!a.mask_type && a.mask_type !== 'none' },
};

export function isQuestionVisible(key: string, a: Answers): boolean {
  const rule = RULES[key as ChildKey];
  return rule ? rule.show(a) : true;
}

/** ข้อลูกที่ต้องล้างค่า (null) เมื่อข้อแม่เปลี่ยนจนข้อลูกถูกซ่อน */
export function childrenToClear(next: Answers): ChildKey[] {
  return (Object.keys(RULES) as ChildKey[]).filter((k) => !RULES[k].show(next));
}
