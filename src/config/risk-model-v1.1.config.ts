/**
 * RISK_MODEL_V11_CONFIG — โมเดลความเสี่ยงสัมพัทธ์ (RR) v1.1 — DRAFT รอตรวจโดยผู้เชี่ยวชาญ
 * สเปก: .claude/memory/scientific-model.md (ห้ามฝังตัวเลขในโค้ด logic — ต้องอยู่ที่ไฟล์นี้เท่านั้น)
 *
 * ผลลัพธ์ทุกตัวเป็น "ค่าประมาณเชิงเปรียบเทียบ" ไม่ใช่การวินิจฉัยหรือคำทำนายสุขภาพรายบุคคล
 *
 * ไฟล์นี้แบ่งเป็น 2 หมวดที่ห้ามปะปนกัน:
 *   หมวด A = ค่าอ้างอิงงานวิจัย/WHO
 *   หมวด B = ค่าประมาณการทางวิศวกรรม
 */

export const RISK_MODEL_V11_VERSION = '1.1.0-draft';

// ============================================================================
// หมวด A: ค่าอ้างอิงจากงานวิจัยตีพิมพ์ (Peer-Reviewed / WHO References)
// ============================================================================

/** เกณฑ์คุณภาพอากาศ (µg/m³) */
export const WHO_ANNUAL_GUIDELINE = 5; // WHO AQG 2021, PM2.5 annual mean
export const WHO_DAILY_GUIDELINE = 15; // WHO AQG 2021, PM2.5 24-hr (ไม่ควรเกิน 3–4 วัน/ปี)
export const THAI_DAILY_STANDARD = 37.5; // มาตรฐาน PM2.5 รายวันของไทย
export const THAI_ANNUAL_STANDARD = 15; // มาตรฐาน PM2.5 รายปีของไทย (แสดงแยกเส้นบนกราฟ)

/**
 * ความชันความเสี่ยงสัมพัทธ์ All-cause mortality: RR ต่อทุก 10 µg/m³ PM2.5 (หน่วย β = ต่อ 1 µg/m³)
 * [WHO/อ้างอิง] ค่าที่ผู้ใช้ระบุใน spec: RR 1.08 (95% CI 1.06–1.095) — ต้องใส่ citation ฉบับเต็มก่อนใช้จริง
 */
export const BETA_MEAN = Math.log(1.08) / 10;
export const BETA_LOWER = Math.log(1.06) / 10;
export const BETA_UPPER = Math.log(1.095) / 10;

/** เพดาน RR ที่แสดง (กันตัวเลขสูงเกินจริงบน UI) */
export const RR_CAP = 3.5;

export type MaskType = 'none' | 'cloth' | 'surgical' | 'kf94_kn95' | 'n95';
export type MaskFit = 'tight_checked' | 'normal' | 'loose_frequent';

/** ประสิทธิภาพการกรองจริงของหน้ากาก (Fitted Filtration) — N95 ลดจาก 97% เพราะคนทั่วไปไม่ได้ทำ Fit Test */
export const MASK_EFFICIENCY: Record<MaskType, number> = {
  none: 0,
  cloth: 0.4,
  surgical: 0.5,
  kf94_kn95: 0.65,
  n95: 0.9,
};

/** ตัวคูณความแนบกระชับของหน้ากาก */
export const FIT_FACTOR_MULTIPLIER: Record<MaskFit, number> = {
  tight_checked: 1.0,
  normal: 0.85,
  loose_frequent: 0.55,
};

// ============================================================================
// หมวด B: ค่าประมาณการทางวิศวกรรม (Engineering Estimates)
// ค่าประมาณจากความรู้ทั่วไปทางวิศวกรรม ยังไม่ผ่านการตรวจสอบงานวิจัยโดยตรง
// ============================================================================

export type ResidenceEnclosure =
  | 'aircon_tight'
  | 'aircon_standard'
  | 'fan_open_window'
  | 'open_house';
export type WorkplaceType = 'office_filtered' | 'semi_open' | 'outdoor';
export type CommuteMode =
  | 'wfh'
  | 'car_closed_ac'
  | 'bts_mrt'
  | 'bus_songthaew'
  | 'motorcycle'
  | 'walk_bike';

/** อัตราส่วนฝุ่นในอาคารต่อนอกอาคาร (I/O) — ห้ามนำค่าเครื่องฟอกมาบวกรวมในตัวแปรนี้ */
export const INDOOR_OUTDOOR_RATIO = {
  residence: {
    aircon_tight: 0.45,
    aircon_standard: 0.55,
    fan_open_window: 0.85,
    open_house: 0.95,
  } satisfies Record<ResidenceEnclosure, number>,
  workplace: {
    office_filtered: 0.45,
    semi_open: 0.75,
    outdoor: 1.0,
  } satisfies Record<WorkplaceType, number>,
  commute: {
    wfh: 0,
    car_closed_ac: 0.5,
    bts_mrt: 0.7,
    bus_songthaew: 1.05,
    motorcycle: 1.15,
    walk_bike: 1.1,
  } satisfies Record<CommuteMode, number>,
  /** กลางแจ้ง = 1.0 */
  outdoor: 1.0,
} as const;

export type PurifierUse = 'none' | 'occasional' | 'continuous';
/** ประสิทธิภาพเครื่องฟอกอากาศ — คูณแยกเฉพาะช่วงที่อยู่ในห้องที่เปิดเครื่อง */
export const PURIFIER_EFFICIENCY: Record<PurifierUse, number> = {
  none: 0,
  occasional: 0.3,
  continuous: 0.6,
};

export type VentilationLevel =
  | 'rest_sleep'
  | 'light_walk_work'
  | 'brisk_walk'
  | 'run_cycle_heavy';
/** อัตราการหายใจสัมพัทธ์ (rest = 1.0) */
export const VENTILATION_RATE: Record<VentilationLevel, number> = {
  rest_sleep: 1.0, // 0.4–0.5 m³/ชม.
  light_walk_work: 2.0, // 1.0–1.5 m³/ชม.
  brisk_walk: 3.5,
  run_cycle_heavy: 5.5, // 2.5–3.0 m³/ชม.
};

/** ตัวคูณความเปราะบาง — สมมติฐานของแอป */
export const VULNERABILITY_MULTIPLIER = {
  none: 1.0,
  vulnerable_group: 1.3,
} as const;

/** แหล่งกำเนิดฝุ่นในบ้าน: บวกต่อแหล่ง (บุหรี่ ธูป ทำอาหารควันมาก เผาขยะ) เพดานรวม */
export const INDOOR_SOURCE_ADDITION = {
  perSource: 0.15,
  max: 0.8,
} as const;

// ----------------------------------------------------------------------------
// สมมติฐานการแบ่งเวลาใน 1 วัน (ชั่วโมง) — ENG-EST ของแอป ไม่ใช่ข้อมูลสำรวจ
// ----------------------------------------------------------------------------
export const DAY_BUDGET_HOURS = {
  /** ชั่วโมงทำงาน/เรียนต่อวัน (ถ้าไม่ได้ WFH) */
  work: 8,
  /** เวลาที่บ้านขั้นต่ำ (นอนหลับ) ที่ต้องเหลือเสมอ */
  minHome: 8,
  /** เวลาเดินทางไป-กลับ */
  commute: { under_30: 0.4, '30_90': 1.0, over_90: 2.0 },
  /** เวลากลางแจ้งอื่นๆ ใน 1 วันธรรมดา (ไม่รวมการเดินทาง/ออกกำลัง) */
  outdoor: { none: 0, some: 0.5, half_day: 5, almost_all_day: 9 },
  /** เวลาออกกำลังกายเฉลี่ยต่อวัน (ชม./วัน) จากความถี่ต่อสัปดาห์ */
  exercise: { never: 0, '1_2': 0.15, '3_4': 0.35, '5_plus': 0.6 },
} as const;

/** ตัวคูณเวลาออกกำลังกายช่วงเช้ามืด (ฝุ่นมักสะสมสูง) */
export const EXERCISE_DAWN_MULTIPLIER = 1.15;

/** ปิดหน้าต่างเปิดแอร์ตอนฝุ่นสูง: น้ำหนักการลด I/O ของบ้านลงไปที่ aircon_standard */
export const CLOSE_WINDOW_WEIGHT = { always: 1.0, sometimes: 0.5, never: 0 } as const;

/** ตัวคูณการรับสัมผัสกลางแจ้ง/เดินทาง/ออกกำลัง เมื่อเช็กค่าฝุ่นก่อนออกจากบ้าน (ลดช่วงวันฝุ่นพีค 30–50% → ใช้ค่าเฉลี่ยทั้งปีแบบหยาบ) */
export const CHECK_AQI_HABIT_MULTIPLIER = {
  daily: 0.9,
  sometimes: 0.95,
  never: 1.0,
} as const;

/** เกณฑ์แบ่งระดับรายวันสำหรับ Heatmap และแถบสรุปจำนวนวัน (µg/m³) */
export const DAILY_BANDS = {
  /** ≤ low = ฝุ่นน้อย */
  low: 25,
  /** > low และ ≤ high = ปานกลาง, > high = ฝุ่นสูง */
  high: THAI_DAILY_STANDARD,
} as const;

/** อายุสิ้นสุดของกราฟสะสม — ที่มาของเลข 78 ยังรอยืนยันแหล่งอ้างอิงจากผู้ใช้ */
export const CURVE_END_AGE = 78;
export const CURVE_MIN_AGE = 5;
