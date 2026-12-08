# Risk Model & Behavioral Input Specification (v0.1 - Draft)

> **สถานะเอกสาร:** Draft v0.1 (รอที่ปรึกษาทางการแพทย์/ระบาดวิทยาตรวจสอบก่อนใช้งานจริงในวงกว้าง)
> **ข้อกำหนดสำคัญ:** ตัวเลขทั้งหมดในเอกสารนี้เป็น "ค่าประมาณเชิงเปรียบเทียบ" เพื่อสร้างความตระหนักรู้เท่านั้น ห้ามใช้คำว่า "วินิจฉัย" หรือ "แม่นยำ 100%"

---

## 1. ชุดคำถามและตัวเลือก (Whitelist & Enums)

ข้อมูลสุขภาพทั้งหมดต้องรองรับการไม่กรอก (Optional / Nullable) เพื่อให้ผู้ใช้ที่กังวลเรื่องความเป็นส่วนตัวสามารถดูผลลัพธ์เบื้องต้นจากพิกัดพื้นที่ได้[cite: 1, 2, 4]

### 1.1 ข้อมูลพื้นฐาน (Optional)
* **อายุ (`age`):** ตัวเลขจำนวนเต็ม `0 - 120` (ถ้าไม่ระบุ ใช้ค่ากลาง `30` ในการคำนวณ)[cite: 3]
* **เพศ (`gender`):** เลือกได้ 1 ข้อ (Default: `prefer_not_to_say`)
  * `male` — ชาย
  * `female` — หญิง
  * `other` — อื่นๆ
  * `prefer_not_to_say` — ไม่ระบุ

### 1.2 โรคประจำตัว (`chronic_conditions`) — เลือกได้หลายข้อ (Optional / Default: `[]`)
* `none` — ไม่มีโรคประจำตัวในกลุ่มนี้
* `allergic_rhinitis` — ภูมิแพ้อากาศ / โพรงจมูกอักเสบ
* `asthma` — โรคหอบหืด
* `copd` — โรคปอดอุดกั้นเรื้อรัง / ถุงลมโป่งพอง
* `cardiovascular` — โรคหัวใจและหลอดเลือด

### 1.3 พฤติกรรมการสูบบุหรี่ (`smoking_status`) — เลือกได้ 1 ข้อ (Optional / Default: `never`)
* `never` — ไม่สูบบุหรี่ และไม่ได้อยู่ใกล้คนสูบ
* `former` — เคยสูบ แต่เลิกแล้ว
* `secondhand` — ไม่ได้สูบเอง แต่อยู่ใกล้ชิดคนสูบบุหรี่เป็นประจำ
* `occasional` — สูบเป็นครั้งคราว (ไม่ทุกวัน)
* `regular` — สูบเป็นประจำทุกวัน

### 1.4 ระยะเวลาที่อยู่กลางแจ้งเฉลี่ยต่อวัน (`outdoor_hours`) — เลือกได้ 1 ข้อ (Default: `1_to_3h`)
* `under_1h` — น้อยกว่า 1 ชั่วโมง (ส่วนใหญ่อยู่ในอาคาร)
* `1_to_3h` — 1–3 ชั่วโมง (เดินทางไป-กลับทำงาน/เรียน)
* `3_to_6h` — 3–6 ชั่วโมง
* `over_6h` — มากกว่า 6 ชั่วโมง (ทำงานกลางแจ้ง)

### 1.5 การป้องกันฝุ่นในชีวิตประจำวัน (`protection_methods`) — เลือกได้หลายข้อ (Optional / Default: `[]`)
* `n95_mask` — ใส่หน้ากาก N95 / KF94 เป็นประจำเมื่อออกนอกบ้าน
* `surgical_mask` — ใส่หน้ากากอนามัยทั่วไป
* `cloth_or_none` — ใส่หน้ากากผ้า หรือไม่ได้ใส่หน้ากาก
* `air_purifier_home` — เปิดเครื่องฟอกอากาศในห้องนอน/ที่พัก
* `air_purifier_work` — ทำงานในพื้นที่ที่มีเครื่องฟอกอากาศ

---

## 2. Config น้ำหนักคะแนนตั้งต้น (แยกไฟล์ Config ใน Codebase)

นำไปสร้างเป็นไฟล์ `src/config/risk-weights.config.ts` เพื่อให้แก้ไขตัวเลขได้โดยไม่ต้องแก้ Logic[cite: 1, 3]

```typescript
export const RISK_MODEL_CONFIG = {
  version: '0.1.0-draft',
  lookbackDays: 1095, // ย้อนหลัง 3 ปี (365 * 3)
  cigarettePm25EquivalentUgM3: 22, // อ้างอิงแนวคิด Berkeley Earth (~22 µg/m³ เทียบเท่า 1 มวน/วัน)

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
} as const;
```

---

## 3. สูตรคำนวณผลลัพธ์ (Calculation Logic)

### ขั้นที่ 1: ค่าฝุ่นที่ร่างกายรับจริงเฉลี่ยต่อวัน (`effective_pm25`)
$$\text{Reduction} = \min\left(\sum \text{protectionReduction}, 0.60\right)$$
$$\text{Effective PM2.5} = \text{Avg\_PM2.5\_3Yr} \times \text{outdoorMultiplier} \times (1 - \text{Reduction})$$

### ขั้นที่ 2: จำนวนมวนบุหรี่เทียบเท่าสะสม (`equivalent_cigarettes`)
*(ค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์)*[cite: 1, 3]
$$\text{Equivalent Cigarettes} = \text{round}\left(\frac{\text{Effective PM2.5}}{22} \times \text{Actual\_Data\_Days}\right)$$
*(หมายเหตุ: ใช้ `Actual_Data_Days` ตามจำนวนวันที่มีข้อมูลจริงจาก Open-Meteo กรณีพื้นที่นั้นมีข้อมูลไม่ครบ 1,095 วัน)*[cite: 3, 6]

### ขั้นที่ 3: คะแนนความเปราะบางของปอด (`vulnerability_score`: 0–100)
* **Base Environmental Score (เต็ม 60 คะแนน):**
  $$\text{Env Score} = \min\left(60, \left(\frac{\text{Effective PM2.5}}{50}\right) \times 60\right)$$
  *(อ้างอิงที่ 50 µg/m³ เป็นจุดอิ่มตัวของคะแนนฐานสิ่งแวดล้อม)*
* **Personal Vulnerability Score (เต็ม 40 คะแนน):**
  $$\text{Personal Score} = \min\left(40, \max(\text{conditionBonus}) + \text{smokingBonus} + \text{ageBonus}\right)$$
* **Total Score:**
  $$\text{Vulnerability Score} = \text{round}(\text{Env Score} + \text{Personal Score})$$

### ขั้นที่ 4: อายุปอดจำลอง (`simulated_lung_age`)
*(ค่าประมาณเชิงเปรียบเทียบ ไม่ใช่ข้อเท็จจริงทางการแพทย์)*[cite: 1, 3]
$$\text{Extra Years} = \text{round}\left(\frac{\text{Vulnerability Score}}{100} \times 12\right)$$
$$\text{Simulated Lung Age} = \text{User Age} + \text{Extra Years}$$