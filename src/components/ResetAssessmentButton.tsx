'use client';

import { RotateCcw } from 'lucide-react';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

/**
 * ปุ่ม "เริ่มทำแบบประเมินใหม่ (Reset)"
 * ล้างสถานะแบบประเมินทั้งหมดที่บันทึกอัตโนมัติใน localStorage (รวม session_id และรหัส LINK)
 */
export function ResetAssessmentButton({
  className = '',
  confirmFirst = true,
}: {
  className?: string;
  confirmFirst?: boolean;
}) {
  const resetAssessment = useLungSimulatorStore((s) => s.resetAssessment);

  const handleReset = () => {
    if (
      confirmFirst &&
      typeof window !== 'undefined' &&
      !window.confirm(
        'ต้องการล้างข้อมูลแบบประเมินทั้งหมดที่บันทึกไว้ในเครื่องนี้ และเริ่มทำใหม่ใช่หรือไม่?',
      )
    ) {
      return;
    }
    resetAssessment();
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <button
      type="button"
      onClick={handleReset}
      className={`inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600 px-2 py-1.5 rounded-lg cursor-pointer transition-colors ${className}`}
    >
      <RotateCcw className="w-3.5 h-3.5" />
      <span>เริ่มทำแบบประเมินใหม่ (Reset)</span>
    </button>
  );
}
