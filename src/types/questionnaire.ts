import type {
  CommuteMode,
  MaskFit,
  MaskType,
  PurifierUse,
  ResidenceEnclosure,
  WorkplaceType,
} from '../config/risk-model-v1.1.config.ts';

export type OutdoorDuration = 'none' | 'some' | 'half_day' | 'almost_all_day';
export type PrimaryEnvironment = 'home_ac' | 'office' | 'open_home' | 'outdoor';
export type CommuteDuration = 'under_30' | '30_90' | 'over_90';
export type ExerciseFreq = 'never' | '1_2' | '3_4' | '5_plus';
export type ExerciseType = 'brisk_walk' | 'run' | 'cycle' | 'other_outdoor' | 'gym';
export type ExerciseTime = 'dawn' | 'evening' | 'indoor';
export type WorkExertion = 'none' | 'light' | 'heavy';
export type CloseWindowHabit = 'always' | 'sometimes' | 'never';
export type CheckAqiHabit = 'daily' | 'sometimes' | 'never';
export type IndoorSource = 'cigarette' | 'incense' | 'heavy_cooking' | 'burning_waste';

/**
 * คำตอบ 18 ข้อ (ข้อ 1–2 อายุ/พื้นที่ ถูกเก็บแยกใน store: age + location)
 * ทุกข้อ optional — ถ้า null/ไม่ตอบ จะใช้ค่า default ที่กลาง ๆ (ดู DEFAULT_ANSWERS)
 */
export interface QuestionnaireAnswers {
  age: number | null; // Q1: 5–77
  outdoor_duration: OutdoorDuration | null; // Q3
  primary_environment: PrimaryEnvironment | null; // Q4
  commute_mode: CommuteMode | null; // Q5
  commute_duration: CommuteDuration | null; // Q6
  residence_enclosure: ResidenceEnclosure | null; // Q7 (ไม่มี Toggle)
  workplace_type: WorkplaceType | null; // Q8 [Toggle]
  close_window_high_pm: CloseWindowHabit | null; // Q9 [Toggle]
  outdoor_exercise_freq: ExerciseFreq | null; // Q10
  exercise_type: ExerciseType | null; // Q11
  exercise_time: ExerciseTime | null; // Q12 [Toggle]
  work_exertion: WorkExertion | null; // Q13
  mask_type: MaskType | null; // Q14 [Toggle]
  mask_fit: MaskFit | null; // Q15 [Toggle]
  air_purifier: PurifierUse | null; // Q16 [Toggle]
  check_aqi_habit: CheckAqiHabit | null; // Q17 [Toggle]
  is_vulnerable: boolean | null; // Q18a
  indoor_sources: IndoorSource[]; // Q18b [Toggle]
}

export const EMPTY_ANSWERS: QuestionnaireAnswers = {
  age: null,
  outdoor_duration: null,
  primary_environment: null,
  commute_mode: null,
  commute_duration: null,
  residence_enclosure: null,
  workplace_type: null,
  close_window_high_pm: null,
  outdoor_exercise_freq: null,
  exercise_type: null,
  exercise_time: null,
  work_exertion: null,
  mask_type: null,
  mask_fit: null,
  air_purifier: null,
  check_aqi_habit: null,
  is_vulnerable: null,
  indoor_sources: [],
};
