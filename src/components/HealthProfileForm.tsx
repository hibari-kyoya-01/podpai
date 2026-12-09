'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Cigarette,
  EyeOff,
  Fan,
  Flame,
  Flower2,
  Footprints,
  HardHat,
  HeartPulse,
  Home,
  Leaf,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Sun,
  User,
  UserRound,
  Users,
  Wind,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ResetAssessmentButton } from '@/components/ResetAssessmentButton';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';
import type {
  ChronicCondition,
  Gender,
  OutdoorHours,
  ProtectionMethod,
  SmokingStatus,
} from '@/types/lung-simulator';

interface OptionItem<T extends string> {
  value: T;
  label: string;
  hint?: string;
  icon: LucideIcon;
}

const GENDER_OPTIONS: OptionItem<Gender>[] = [
  { value: 'male', label: 'ชาย', icon: User },
  { value: 'female', label: 'หญิง', icon: UserRound },
  { value: 'other', label: 'อื่นๆ', icon: Sparkles },
  { value: 'prefer_not_to_say', label: 'ไม่ระบุ', icon: EyeOff },
];

const CONDITION_OPTIONS: OptionItem<ChronicCondition>[] = [
  { value: 'none', label: 'ไม่มีโรคประจำตัวในกลุ่มนี้', icon: ShieldCheck },
  {
    value: 'allergic_rhinitis',
    label: 'ภูมิแพ้อากาศ / โพรงจมูกอักเสบ',
    icon: Flower2,
  },
  { value: 'asthma', label: 'โรคหอบหืด', icon: Wind },
  { value: 'copd', label: 'โรคปอดอุดกั้นเรื้อรัง / ถุงลมโป่งพอง', icon: Activity },
  { value: 'cardiovascular', label: 'โรคหัวใจและหลอดเลือด', icon: HeartPulse },
];

const SMOKING_OPTIONS: OptionItem<SmokingStatus>[] = [
  { value: 'never', label: 'ไม่สูบบุหรี่ และไม่ได้อยู่ใกล้คนสูบ', icon: Leaf },
  { value: 'former', label: 'เคยสูบ แต่เลิกแล้ว', icon: RotateCcw },
  {
    value: 'secondhand',
    label: 'ไม่ได้สูบเอง แต่อยู่ใกล้ชิดคนสูบบุหรี่',
    icon: Users,
  },
  { value: 'occasional', label: 'สูบเป็นครั้งคราว (ไม่ทุกวัน)', icon: Flame },
  { value: 'regular', label: 'สูบเป็นประจำทุกวัน', icon: Cigarette },
];

const OUTDOOR_OPTIONS: OptionItem<OutdoorHours>[] = [
  {
    value: 'under_1h',
    label: 'น้อยกว่า 1 ชั่วโมง',
    hint: 'ส่วนใหญ่อยู่ในอาคาร',
    icon: Home,
  },
  {
    value: '1_to_3h',
    label: '1–3 ชั่วโมง',
    hint: 'เดินทางไป-กลับทำงาน/เรียน',
    icon: Footprints,
  },
  { value: '3_to_6h', label: '3–6 ชั่วโมง', icon: Sun },
  {
    value: 'over_6h',
    label: 'มากกว่า 6 ชั่วโมง',
    hint: 'ทำงานกลางแจ้งเป็นหลัก',
    icon: HardHat,
  },
];

const PROTECTION_OPTIONS: OptionItem<ProtectionMethod>[] = [
  {
    value: 'n95_mask',
    label: 'ใส่หน้ากาก N95 / KF94 เป็นประจำ',
    icon: ShieldPlus,
  },
  { value: 'surgical_mask', label: 'ใส่หน้ากากอนามัยทั่วไป', icon: Shield },
  {
    value: 'cloth_or_none',
    label: 'ใส่หน้ากากผ้า หรือไม่ได้ใส่หน้ากาก',
    icon: ShieldAlert,
  },
  {
    value: 'air_purifier_home',
    label: 'เปิดเครื่องฟอกอากาศในห้องนอน/ที่พัก',
    icon: Fan,
  },
  {
    value: 'air_purifier_work',
    label: 'ทำงานในพื้นที่ที่มีเครื่องฟอกอากาศ',
    icon: Building2,
  },
];

const TOTAL_STEPS = 5;

export function HealthProfileForm() {
  const {
    formStepIndex,
    setFormStepIndex,
    setFlowStep,
    healthProfile,
    updateHealthProfile,
    runSimulation,
    errorMessage,
  } = useLungSimulatorStore();

  const stepNumber = formStepIndex + 1;
  const progressPercent = Math.round((stepNumber / TOTAL_STEPS) * 100);

  const handleBack = () => {
    if (formStepIndex === 0) {
      setFlowStep('landing');
    } else {
      setFormStepIndex(formStepIndex - 1);
    }
  };

  const handleNext = () => {
    if (formStepIndex < TOTAL_STEPS - 1) {
      setFormStepIndex(formStepIndex + 1);
    } else {
      void runSimulation({ skipHealth: false });
    }
  };

  const handleSkipAll = () => {
    void runSimulation({ skipHealth: true });
  };

  const toggleCondition = (val: ChronicCondition) => {
    if (val === 'none') {
      updateHealthProfile({ chronic_conditions: ['none'] });
      return;
    }
    const current = healthProfile.chronic_conditions.filter((c) => c !== 'none');
    const next = current.includes(val)
      ? current.filter((c) => c !== val)
      : [...current, val];
    updateHealthProfile({ chronic_conditions: next });
  };

  const toggleProtection = (val: ProtectionMethod) => {
    if (val === 'cloth_or_none') {
      const hasIt = healthProfile.protection_methods.includes('cloth_or_none');
      updateHealthProfile({
        protection_methods: hasIt ? [] : ['cloth_or_none'],
      });
      return;
    }
    const current = healthProfile.protection_methods.filter(
      (m) => m !== 'cloth_or_none',
    );
    const next = current.includes(val)
      ? current.filter((m) => m !== val)
      : [...current, val];
    updateHealthProfile({ protection_methods: next });
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between px-5 py-5">
      {/* Header + Progress Bar (อ้างอิง health-form-steps.png) */}
      <div>
        <div className="flex items-center justify-between gap-3 mb-4">
          <button
            type="button"
            onClick={handleBack}
            aria-label="ย้อนกลับ"
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-slate-500">
              ข้อมูลสุขภาพเบื้องต้น
            </p>
            <p className="text-sm font-bold text-slate-900 truncate">
              ปรับการจำลองให้เหมาะกับคุณ
            </p>
          </div>

          <button
            type="button"
            onClick={handleSkipAll}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 px-2 py-1 cursor-pointer"
          >
            ข้าม
          </button>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5 mb-6">
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-[#0F766E]"
              initial={false}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.25 }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              ขั้นตอน {stepNumber} จาก {TOTAL_STEPS}
            </span>
            <span>{progressPercent}%</span>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-[14px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800"
          >
            {errorMessage}
          </div>
        )}

        {/* Step Content with Slide + Fade */}
        <AnimatePresence mode="wait">
          <motion.div
            key={formStepIndex}
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -20, opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="space-y-4"
          >
            <p className="text-xs font-bold tracking-wider text-[#0F766E]">
              STEP 0{stepNumber}
            </p>

            {/* STEP 1: อายุ & เพศ (Optional) */}
            {formStepIndex === 0 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    ข้อมูลพื้นฐานของคุณ
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ไม่บังคับกรอก (หากไม่ระบุอายุ ระบบจะใช้ค่ากลาง 30 ปี)
                  </p>
                </div>

                <div className="rounded-[20px] bg-white border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="age-input"
                      className="text-sm font-semibold text-slate-800"
                    >
                      อายุ (ปี)
                    </label>
                    <button
                      type="button"
                      onClick={() => updateHealthProfile({ age: null })}
                      className="text-xs text-[#0F766E] font-medium cursor-pointer"
                    >
                      {healthProfile.age === null ? '✓ ไม่ระบุ' : 'ล้างค่าอายุ'}
                    </button>
                  </div>
                  <input
                    id="age-input"
                    type="number"
                    min={0}
                    max={120}
                    inputMode="numeric"
                    placeholder="เช่น 28 (เว้นว่างได้)"
                    value={healthProfile.age ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        updateHealthProfile({ age: null });
                        return;
                      }
                      const num = Math.max(0, Math.min(120, Math.round(Number(raw))));
                      updateHealthProfile({ age: Number.isFinite(num) ? num : null });
                    }}
                    className="w-full h-11 px-3.5 rounded-[14px] border border-slate-200 bg-slate-50 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-[#0F766E] focus:bg-white"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600">
                    เพศ (เลือกหรือไม่เลือกก็ได้)
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {GENDER_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = healthProfile.gender === opt.value;
                      return (
                        <motion.button
                          key={opt.value}
                          type="button"
                          whileTap={{ scale: 0.98 }}
                          onClick={() =>
                            updateHealthProfile({ gender: opt.value })
                          }
                          className={`rounded-[16px] border p-3.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#0F766E] bg-emerald-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-[#0F766E]/15 text-[#0F766E]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-sm font-medium text-slate-800">
                            {opt.label}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: โรคประจำตัว (Multi-select) */}
            {formStepIndex === 1 && (
              <div className="space-y-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    โรคประจำตัวที่เกี่ยวข้อง
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    เลือกได้มากกว่า 1 ข้อ (ช่วยให้ประเมินความเปราะบางได้ใกล้เคียงขึ้น)
                  </p>
                </div>

                <div className="space-y-2.5">
                  {CONDITION_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const selected =
                      healthProfile.chronic_conditions.includes(opt.value);
                    return (
                      <OptionCard
                        key={opt.value}
                        icon={Icon}
                        label={opt.label}
                        selected={selected}
                        multi
                        onClick={() => toggleCondition(opt.value)}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 3: พฤติกรรมการสูบบุหรี่ */}
            {formStepIndex === 2 && (
              <div className="space-y-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    พฤติกรรมการสูบบุหรี่
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    เลือกข้อที่ใกล้เคียงกับคุณที่สุด
                  </p>
                </div>

                <div className="space-y-2.5">
                  {SMOKING_OPTIONS.map((opt) => (
                    <OptionCard
                      key={opt.value}
                      icon={opt.icon}
                      label={opt.label}
                      selected={healthProfile.smoking_status === opt.value}
                      onClick={() =>
                        updateHealthProfile({ smoking_status: opt.value })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {/* STEP 4: เวลาที่อยู่กลางแจ้ง */}
            {formStepIndex === 3 && (
              <div className="space-y-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    ระยะเวลาที่อยู่กลางแจ้งต่อวัน
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    เฉลี่ยในวันปกติของคุณ
                  </p>
                </div>

                <div className="space-y-2.5">
                  {OUTDOOR_OPTIONS.map((opt) => (
                    <OptionCard
                      key={opt.value}
                      icon={opt.icon}
                      label={opt.label}
                      hint={opt.hint}
                      selected={healthProfile.outdoor_hours === opt.value}
                      onClick={() =>
                        updateHealthProfile({ outdoor_hours: opt.value })
                      }
                    />
                  ))}
                </div>
              </div>
            )}

            {/* STEP 5: การป้องกันฝุ่น */}
            {formStepIndex === 4 && (
              <div className="space-y-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    การป้องกันฝุ่นในชีวิตประจำวัน
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    เลือกได้มากกว่า 1 ข้อ เพื่อนำมาหักลดความเสี่ยงจากการป้องกัน
                  </p>
                </div>

                <div className="space-y-2.5">
                  {PROTECTION_OPTIONS.map((opt) => (
                    <OptionCard
                      key={opt.value}
                      icon={opt.icon}
                      label={opt.label}
                      selected={healthProfile.protection_methods.includes(
                        opt.value,
                      )}
                      multi
                      onClick={() => toggleProtection(opt.value)}
                    />
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Step Navigation */}
      <div className="pt-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          {/* Step Dots */}
          <div className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === formStepIndex
                    ? 'w-6 bg-[#0F766E]'
                    : 'w-1.5 bg-slate-300'
                }`}
              />
            ))}
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={handleNext}
            className="h-12 px-6 rounded-[14px] bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-sm flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <span>
              {formStepIndex === TOTAL_STEPS - 1 ? 'ดูผลจำลองปอด' : 'ถัดไป'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
          <span>คำตอบเป็นทางเลือกและไม่ระบุตัวตน · บันทึกอัตโนมัติในเครื่องนี้</span>
        </div>

        <div className="flex justify-center">
          <ResetAssessmentButton />
        </div>
      </div>
    </div>
  );
}

function OptionCard({
  icon: Icon,
  label,
  hint,
  selected,
  multi = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  selected: boolean;
  multi?: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`w-full rounded-[16px] border px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
        selected
          ? 'border-[#0F766E] bg-emerald-50/70'
          : 'border-slate-200 bg-white hover:bg-slate-50'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            selected
              ? 'bg-[#0F766E]/15 text-[#0F766E]'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800">{label}</p>
          {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
        </div>
      </div>

      <div
        className={`w-5 h-5 ${multi ? 'rounded-md' : 'rounded-full'} border flex items-center justify-center shrink-0 transition-colors ${
          selected
            ? 'bg-[#0F766E] border-[#0F766E] text-white'
            : 'border-slate-300 bg-white'
        }`}
      >
        {selected && <Check className="w-3 h-3 stroke-[3]" />}
      </div>
    </motion.button>
  );
}
