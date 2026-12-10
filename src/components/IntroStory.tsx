'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { LungMascot } from '@/components/LungMascot';

const STEPS = [
  'ย้อนดูอากาศ 365 วันที่ผ่านมาในย่านที่คุณใช้ชีวิต',
  'จำลองภาพภาระฝุ่นสะสมยาวไปจนถึงอายุ 78 ปี',
  'ตอบคำถามสั้นๆ 2 นาที เพื่อดูว่าน้องปอดของคุณกำลังยิ้มหรือแอบเหนื่อยอยู่',
];

/** ด่านแรกก่อนหน้าค้นหาจังหวัด — โทนเพื่อนชวนคุย ไม่ขู่ */
export function IntroStory({ onStart }: { onStart: () => void }) {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);

  const start = () => {
    if (reduce) return onStart();
    setLeaving(true); // เฟดออกก่อนสลับหน้า
    window.setTimeout(onStart, 350);
  };

  return (
    <motion.section
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: 0.35 }}
      className="min-h-dvh bg-[#FAFAF9] flex flex-col items-center justify-center px-6 py-10 text-center"
    >
      <div className="w-full max-w-[460px] flex flex-col items-center gap-6">
        <LungMascot mood="happy" size={150} />
        <p className="text-sm font-medium text-[#0057E7]">ปอดภัย เพื่อนคู่คิดเรื่องลมหายใจ</p>
        <h1 className="text-[1.65rem] leading-snug font-bold text-slate-900">
          ช่วงนี้หายใจเต็มปอดอยู่ไหม? มาดูกันหน่อยว่าอากาศแถวบ้านใจดีกับคุณแค่ไหน
        </h1>
        <p className="text-base leading-relaxed text-slate-600">
          เราไม่ได้จะเอาตัวเลขฝุ่นมาขู่ให้เครียดนะ แค่อยากชวนมาดูภาพรวมทั้งปีของพื้นที่ที่คุณอยู่
          พร้อมหาวิธีดูแลปอดแบบทำได้จริงในชีวิตประจำวัน
        </p>
        <ol className="w-full space-y-2.5 text-left">
          {STEPS.map((t, i) => (
            <li key={t} className="flex items-start gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F0F7FF] text-xs font-bold text-[#0057E7]">
                {i + 1}
              </span>
              <span className="text-sm leading-relaxed text-slate-700">{t}</span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={start}
          className="w-full h-14 rounded-full bg-[#0057E7] hover:bg-[#0049C2] text-white text-base font-semibold shadow-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0057E7]"
        >
          เริ่มคุยกับน้องปอดเลย
        </button>
        <p className="text-xs leading-relaxed text-slate-500">
          ข้อมูลนี้เป็นการประมาณเชิงเปรียบเทียบเพื่อสร้างความตระหนักรู้ ไม่ใช่การวินิจฉัยทางการแพทย์
        </p>
      </div>
    </motion.section>
  );
}
