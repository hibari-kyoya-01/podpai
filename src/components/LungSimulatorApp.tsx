'use client';

import { useEffect } from 'react';
import { ExploreExperience } from '@/components/ExploreExperience';
import { QuestionsSimulator } from '@/components/QuestionsSimulator';
import { ResultV11 } from '@/components/ResultV11';
import { LoadingState } from '@/components/LoadingState';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

export function LungSimulatorApp() {
  const { flowStep, hydrateSessionId, hasHydrated, setHasHydrated, setFlowStep, setFormStepIndex } =
    useLungSimulatorStore();

  useEffect(() => {
    // กู้คืนสถานะแบบประเมินจาก localStorage หลัง mount (รองรับการกด F5)
    let cancelled = false;
    void Promise.resolve(useLungSimulatorStore.persist.rehydrate()).finally(
      () => {
        if (cancelled) return;
        hydrateSessionId();
        setHasHydrated(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hydrateSessionId, setHasHydrated]);

  if (!hasHydrated || flowStep === 'landing') {
    // v1.1: Landing + Scrollytelling ใช้ความกว้างเต็มจอ (desktop/มือถือ)
    return (
      <main className="min-h-dvh bg-[#FAFAF9]">
        {/* หน้าเดียวกันทั้งก่อน/หลังกู้คืนสถานะ → ไม่กระพริบ และเน็ตช้าก็เห็นหน้าแรกทันที */}
        <ExploreExperience
          onContinue={() => {
            setFlowStep('questions');
            window.scrollTo(0, 0);
          }}
        />
      </main>
    );
  }

  if (flowStep === 'questions') {
    return (
      <main className="min-h-dvh bg-[#FAFAF9]">
        <QuestionsSimulator onBack={() => setFlowStep('landing')} />
      </main>
    );
  }
  if (flowStep === 'result_v11') {
    return (
      <main className="min-h-dvh bg-[#FAFAF9]">
        <ResultV11 onEdit={() => setFlowStep('questions')} />
      </main>
    );
  }

  // loading = กำลังคำนวณ/บันทึก; simulation = ช่วงสั้นๆ ที่ store ตั้งไว้ก่อนสลับไปหน้าผลลัพธ์
  return (
    <main className="min-h-dvh bg-[#FAFAF9] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh bg-[#FAFAF9] sm:border-x sm:border-slate-200/80">
        {hasHydrated && (flowStep === 'loading' || flowStep === 'simulation') && <LoadingState />}
      </div>
    </main>
  );
}
