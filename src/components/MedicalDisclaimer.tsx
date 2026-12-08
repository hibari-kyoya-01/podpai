'use client';

import { Info } from 'lucide-react';
import {
  MEDICAL_DISCLAIMER_FULL_TH,
  MEDICAL_DISCLAIMER_SHORT_TH,
} from '@/lib/local-calculator';

interface MedicalDisclaimerProps {
  variant?: 'default' | 'compact' | 'dark';
  fullText?: boolean;
}

/**
 * กล่องข้อความคำเตือนทางการแพทย์ (Medical Disclaimer)
 * ข้อจำกัด (CLAUDE.md & 03-ui.md): ต้องแสดงให้เห็นชัดเจนในทุกหน้าที่มีผลลัพธ์
 */
export function MedicalDisclaimer({
  variant = 'default',
  fullText = false,
}: MedicalDisclaimerProps) {
  const text = fullText
    ? MEDICAL_DISCLAIMER_FULL_TH
    : MEDICAL_DISCLAIMER_SHORT_TH;

  if (variant === 'dark') {
    return (
      <div className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
        <p>{text}</p>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 text-center px-2">
        <Info className="w-3.5 h-3.5 shrink-0 text-slate-400" />
        <span>{text}</span>
      </div>
    );
  }

  return (
    <div
      role="note"
      className="rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 flex items-start gap-3 text-left"
    >
      <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
        <Info className="w-3.5 h-3.5 text-slate-500" />
      </div>
      <div className="text-xs leading-relaxed">
        <p className="font-semibold text-slate-700 mb-0.5">
          ข้อมูลเพื่อสร้างความตระหนักรู้
        </p>
        <p className="text-slate-500">{text}</p>
      </div>
    </div>
  );
}
