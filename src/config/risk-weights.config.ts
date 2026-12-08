/**
 * Risk Model Weights & Parameters Configuration
 *
 * สถานะ: Draft v0.1 (รอที่ปรึกษาทางการแพทย์/ระบาดวิทยาตรวจสอบก่อนใช้งานจริงในวงกว้าง)
 * หมายเหตุสำคัญ: ตัวเลขทั้งหมดในไฟล์นี้ใช้สำหรับคำนวณ "ค่าประมาณเชิงเปรียบเทียบ"
 * เพื่อสร้างความตระหนักรู้เรื่องฝุ่น PM2.5 เท่านั้น ไม่ใช่ข้อเท็จจริงทางการแพทย์หรือการวินิจฉัยโรค
 *
 * แยกออกจาก business logic เพื่อให้ง่ายต่อการปรับจูนโดยไม่ต้องแก้โค้ดคำนวณ
 * อ้างอิง: docs/design/risk-model-spec.md
 */
export const RISK_MODEL_CONFIG = {
  version: '0.1.0-draft',
  lookbackDays: 1095, // ย้อนหลัง 3 ปี (365 * 3)
  cigarettePm25EquivalentUgM3: 22, // อ้างอิงแนวคิด Berkeley Earth (~22 µg/m³ เทียบเท่า 1 มวน/วัน)
  envSaturationPm25UgM3: 50, // จุดอิ่มตัวของคะแนนฐานสิ่งแวดล้อม (50 µg/m³ = 60 คะแนนเต็ม)
  maxEnvScore: 60,
  maxPersonalScore: 40,
  maxExtraLungYears: 12,
  defaultAgeWhenOmitted: 30,

  // ตัวคูณตามเวลาที่อยู่กลางแจ้ง (Outdoor Exposure Factor)
  outdoorMultiplier: {
    under_1h: 0.65,
    '1_to_3h': 0.85,
    '3_to_6h': 1.15,
    over_6h: 1.40,
  },

  // สัดส่วนการลดฝุ่นจากการป้องกัน (รวมสูงสุดไม่เกิน 0.60 หรือลดได้สูงสุด 60%)
  protectionReduction: {
    n95_mask: 0.35,
    surgical_mask: 0.15,
    cloth_or_none: 0.0,
    air_purifier_home: 0.20,
    air_purifier_work: 0.10,
  },
  maxProtectionReduction: 0.60,

  // คะแนนบวกเพิ่มตามความเปราะบางทางสุขภาพ (Vulnerability Bonus Points)
  conditionBonus: {
    none: 0,
    allergic_rhinitis: 8,
    asthma: 15,
    copd: 25,
    cardiovascular: 15,
  },

  // คะแนนบวกเพิ่มตามพฤติกรรมสูบบุหรี่
  smokingBonus: {
    never: 0,
    former: 5,
    secondhand: 10,
    occasional: 15,
    regular: 25,
  },

  // คะแนนบวกเพิ่มตามกลุ่มอายุ (เด็กเล็กและผู้สูงอายุมีความเปราะบางสูงกว่า)
  ageBonus: {
    under15: 8,
    age15to59: 0,
    age60Plus: 12,
  },

  // เกณฑ์ระดับความเสี่ยง 4 ระดับ (อ้างอิง docs/design/ui-reference/color-risk-levels.md)
  riskLevelThresholds: {
    lowMax: 25,
    moderateMax: 50,
    highMax: 75,
  },
} as const;

export type RiskModelConfig = typeof RISK_MODEL_CONFIG;
