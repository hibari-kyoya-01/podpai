'use client';

import { motion } from 'framer-motion';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  useLungSimulatorStore,
  type LoadingStage,
} from '@/store/useLungSimulatorStore';

const STAGES: { key: LoadingStage; label: string }[] = [
  { key: 'creating_session', label: 'สร้างเซสชันแบบไม่ระบุตัวตน' },
  { key: 'saving_profile', label: 'เตรียมข้อมูลความเปราะบางส่วนบุคคล' },
  {
    key: 'fetching_air_quality',
    label: 'ดึงค่าฝุ่น PM2.5 ย้อนหลัง 3 ปี และพยากรณ์ 3 วัน',
  },
  { key: 'calculating_risk', label: 'ประมวลผลภาพจำลองสุขภาพปอด' },
];

export function LoadingState() {
  const { loadingStage, location } = useLungSimulatorStore();
  const activeIndex = STAGES.findIndex((s) => s.key === loadingStage);

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-5 py-8 text-center">
      <motion.div
        animate={{ scale: [1, 1.06, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        className="w-24 h-24 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-6 shadow-xs"
      >
        <Loader2 className="w-9 h-9 text-[#0F766E] animate-spin" />
      </motion.div>

      <h2 className="text-lg font-bold text-slate-900">
        กำลังวิเคราะห์อากาศในพื้นที่ของคุณ
      </h2>
      {location && (
        <p className="text-xs font-medium text-[#0F766E] mt-1">
          {location.display_name}
        </p>
      )}
      <p className="text-xs text-slate-500 mt-2 max-w-[280px] leading-relaxed">
        กำลังดึงข้อมูลค่าฝุ่น PM2.5 ย้อนหลังหลายปี อาจใช้เวลาสักครู่บนเครือข่ายมือถือ
      </p>

      {/* Staged Progress Checklist */}
      <div className="w-full mt-6 rounded-[20px] bg-white border border-slate-200 p-4 space-y-3 text-left">
        {STAGES.map((stage, idx) => {
          const isDone = idx < activeIndex;
          const isCurrent = idx === activeIndex;
          return (
            <div key={stage.key} className="flex items-center gap-3">
              {isDone ? (
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              ) : isCurrent ? (
                <Loader2 className="w-4 h-4 text-[#0F766E] animate-spin shrink-0" />
              ) : (
                <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
              )}
              <span
                className={`text-xs ${
                  isDone
                    ? 'text-slate-500'
                    : isCurrent
                      ? 'font-semibold text-slate-900'
                      : 'text-slate-400'
                }`}
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Skeleton Preview */}
      <div className="w-full mt-4 grid grid-cols-2 gap-3" aria-hidden="true">
        <div className="h-24 rounded-[20px] bg-slate-200/70 animate-pulse" />
        <div className="h-24 rounded-[20px] bg-slate-200/70 animate-pulse" />
      </div>
    </div>
  );
}
