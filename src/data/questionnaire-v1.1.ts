import type { QuestionnaireAnswers } from '../types/questionnaire.ts';

/**
 * ชุดคำถาม v1.1 (ข้อ 3–18; ข้อ 1 อายุ และข้อ 2 พื้นที่ ถามแยก) — ตาม .claude/memory/scientific-model.md
 * toggleTo = ตัวเลือกที่ใช้จำลองเมื่อผู้ใช้กด [Toggle] "ลองปรับพฤติกรรม"
 */
export type AnswerKey = Exclude<keyof QuestionnaireAnswers, 'age'>;

export interface QuestionDef {
  no: string;
  key: AnswerKey;
  title: string;
  options: { value: string | boolean; label: string }[];
  multi?: boolean;
  toggleTo?: QuestionnaireAnswers[AnswerKey];
  toggleLabel?: string;
  feedbackCopy?: string;
}

export interface QuestionGroup {
  id: string;
  title: string;
  questions: QuestionDef[];
}

export const RESIDENCE_FEEDBACK_COPY =
  'การปิดหน้าต่างเปิดแอร์ทั่วไปช่วยลดฝุ่นจากภายนอกได้ราว 45–55% เท่านั้น เพราะฝุ่น PM2.5 ยังแทรกซึมผ่านร่องประตูหน้าต่างได้ การใช้ร่วมกับเครื่องฟอกอากาศจะช่วยลดฝุ่นในห้องได้ถึง 70–80%';

export const QUESTION_GROUPS: QuestionGroup[] = [
  {
    id: 'quick',
    title: 'รอบที่ 1 · ภาพรวมชีวิตประจำวัน',
    questions: [
      { no: '3', key: 'outdoor_duration', title: 'ใน 1 วัน คุณอยู่กลางแจ้งนานแค่ไหน (ไม่รวมเดินทาง)', options: [
        { value: 'none', label: 'แทบไม่ออกกลางแจ้ง (น้อยกว่า 30 นาที/วัน)' }, { value: 'some', label: 'ช่วงสั้นๆ ระหว่างวัน (30 นาที - 2 ชั่วโมง/วัน)' },
        { value: 'half_day', label: 'ประมาณครึ่งวัน (2 - 5 ชั่วโมง/วัน)' }, { value: 'almost_all_day', label: 'เกือบทั้งวัน (มากกว่า 5 ชั่วโมง/วัน)' } ] },
      { no: '4', key: 'primary_environment', title: 'สถานที่ที่คุณอยู่เป็นหลัก', options: [
        { value: 'home_ac', label: 'บ้าน/ห้องแอร์' }, { value: 'office', label: 'ออฟฟิศ' },
        { value: 'open_home', label: 'บ้านเปิดโล่ง' }, { value: 'outdoor', label: 'กลางแจ้ง' } ] },
    ],
  },
  {
    id: 'a',
    title: 'มิติ A · การเดินทางและที่พักอาศัย',
    questions: [
      { no: '5', key: 'commute_mode', title: 'เดินทางไปทำงาน/เรียนด้วยอะไร', options: [
        { value: 'wfh', label: 'ทำงาน/เรียนที่บ้าน (ไม่ต้องเดินทาง)' }, { value: 'car_closed_ac', label: 'รถยนต์ส่วนตัว (ปิดกระจกเปิดแอร์)' },
        { value: 'bts_mrt', label: 'รถไฟฟ้า / รถไฟใต้ดิน' }, { value: 'bus_songthaew', label: 'รถเมล์ / รถสองแถว' },
        { value: 'motorcycle', label: 'มอเตอร์ไซค์' }, { value: 'walk_bike', label: 'เดินเท้า / ปั่นจักรยาน' } ] },
      { no: '6', key: 'commute_duration', title: 'เวลาเดินทางไป-กลับต่อวัน', options: [
        { value: 'under_30', label: 'ไม่เกิน 30 นาที' }, { value: '30_90', label: '30–90 นาที' }, { value: 'over_90', label: 'มากกว่า 90 นาที' } ] },
      { no: '7', key: 'residence_enclosure', title: 'ที่พักอาศัยของคุณมิดชิดแค่ไหน', feedbackCopy: RESIDENCE_FEEDBACK_COPY, options: [
        { value: 'aircon_tight', label: 'ห้องแอร์ ปิดสนิท' }, { value: 'aircon_standard', label: 'ห้องแอร์ทั่วไป' },
        { value: 'fan_open_window', label: 'พัดลม เปิดหน้าต่าง' }, { value: 'open_house', label: 'บ้านเปิดโล่ง' } ] },
      { no: '8', key: 'workplace_type', title: 'ที่ทำงาน/ที่เรียนเป็นแบบไหน', toggleTo: 'office_filtered', toggleLabel: 'ลองทำงานในอาคารที่มีระบบกรองอากาศ', options: [
        { value: 'office_filtered', label: 'อาคารปิดที่มีระบบกรองอากาศ' }, { value: 'semi_open', label: 'อาคารปิดทั่วไป (ไม่มีเครื่องฟอก) / พื้นที่กึ่งเปิด' }, { value: 'outdoor', label: 'พื้นที่กลางแจ้งเป็นหลัก' } ] },
      { no: '9', key: 'close_window_high_pm', title: 'วันฝุ่นสูง คุณปิดหน้าต่างเปิดแอร์ไหม', toggleTo: 'always', toggleLabel: 'ลองปิดหน้าต่างทุกครั้งที่ฝุ่นสูง', options: [
        { value: 'always', label: 'ทุกครั้ง' }, { value: 'sometimes', label: 'บางครั้ง' }, { value: 'never', label: 'ไม่เคย' } ] },
    ],
  },
  {
    id: 'b',
    title: 'มิติ B · การออกกำลังกายและการหายใจ',
    questions: [
      { no: '10', key: 'outdoor_exercise_freq', title: 'ออกกำลังกายกลางแจ้งกี่วันต่อสัปดาห์', options: [
        { value: 'never', label: 'ไม่ออก' }, { value: '1_2', label: '1–2 วัน' }, { value: '3_4', label: '3–4 วัน' }, { value: '5_plus', label: '5 วันขึ้นไป' } ] },
      { no: '11', key: 'exercise_type', title: 'ประเภทการออกกำลังกาย', options: [
        { value: 'brisk_walk', label: 'เดินเร็ว' }, { value: 'run', label: 'วิ่ง' }, { value: 'cycle', label: 'ปั่นจักรยาน' },
        { value: 'other_outdoor', label: 'กีฬากลางแจ้งอื่น' }, { value: 'gym', label: 'ฟิตเนสในร่ม' } ] },
      { no: '12', key: 'exercise_time', title: 'ช่วงเวลาที่ออกกำลังกาย', toggleTo: 'indoor', toggleLabel: 'ลองย้ายไปออกกำลังกายในร่มวันฝุ่นสูง', options: [
        { value: 'dawn', label: 'เช้ามืด' }, { value: 'evening', label: 'เย็น' }, { value: 'indoor', label: 'ในร่ม' } ] },
      { no: '13', key: 'work_exertion', title: 'งานของคุณใช้แรงแค่ไหน', options: [
        { value: 'none', label: 'นั่งเป็นหลัก' }, { value: 'light', label: 'เดิน/ยืนบ่อย' }, { value: 'heavy', label: 'ใช้แรงหนัก' } ] },
    ],
  },
  {
    id: 'c',
    title: 'มิติ C · การป้องกันตัวเอง',
    questions: [
      { no: '14', key: 'mask_type', title: 'หน้ากากที่ใส่เวลาออกนอกบ้าน', toggleTo: 'kf94_kn95', toggleLabel: 'ลองเปลี่ยนเป็น KF94/KN95', options: [
        { value: 'none', label: 'ไม่ใส่' }, { value: 'cloth', label: 'ผ้า' }, { value: 'surgical', label: 'อนามัย' },
        { value: 'kf94_kn95', label: 'KF94/KN95' }, { value: 'n95', label: 'N95' } ] },
      { no: '15', key: 'mask_fit', title: 'ใส่หน้ากากแนบแค่ไหน', toggleTo: 'tight_checked', toggleLabel: 'ลองใส่ให้แนบและเช็กรอยรั่ว', options: [
        { value: 'tight_checked', label: 'แนบสนิท เช็กแล้ว' }, { value: 'normal', label: 'ปกติ' }, { value: 'loose_frequent', label: 'หลวม/ถอดบ่อย' } ] },
      { no: '16', key: 'air_purifier', title: 'ใช้เครื่องฟอกอากาศในห้องไหม', toggleTo: 'continuous', toggleLabel: 'ลองเปิดเครื่องฟอกอากาศต่อเนื่อง', options: [
        { value: 'none', label: 'ไม่มี' }, { value: 'occasional', label: 'เปิดบางครั้ง' }, { value: 'continuous', label: 'เปิดต่อเนื่อง' } ] },
      { no: '17', key: 'check_aqi_habit', title: 'เช็กค่าฝุ่นก่อนออกจากบ้านไหม', toggleTo: 'daily', toggleLabel: 'ลองเช็กค่าฝุ่นทุกวัน', options: [
        { value: 'daily', label: 'ทุกวัน' }, { value: 'sometimes', label: 'บางครั้ง' }, { value: 'never', label: 'ไม่เคย' } ] },
    ],
  },
  {
    id: 'd',
    title: 'มิติ D · ความเปราะบางและแหล่งฝุ่นในบ้าน',
    questions: [
      { no: '18a', key: 'is_vulnerable', title: 'คุณอยู่ในกลุ่มเปราะบางหรือไม่ (เด็กเล็ก ผู้สูงอายุ ตั้งครรภ์ หรือมีโรคหัวใจ/ปอด) — ไม่ตอบก็ได้', options: [
        { value: false, label: 'ไม่ใช่' }, { value: true, label: 'ใช่' } ] },
      { no: '18b', key: 'indoor_sources', multi: true, title: 'ในบ้านมีแหล่งฝุ่นเหล่านี้ไหม (เลือกได้หลายข้อ)', toggleTo: [], toggleLabel: 'ลองลดแหล่งฝุ่นในบ้านทั้งหมด', options: [
        { value: 'cigarette', label: 'ควันบุหรี่' }, { value: 'incense', label: 'ธูป' },
        { value: 'heavy_cooking', label: 'ทำอาหารควันมาก' }, { value: 'burning_waste', label: 'เผาขยะ/ใบไม้' } ] },
    ],
  },
];
