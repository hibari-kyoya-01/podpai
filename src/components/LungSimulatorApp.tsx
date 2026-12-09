'use client';

import { useEffect } from 'react';
import { HealthProfileForm } from '@/components/HealthProfileForm';
import { LandingPage } from '@/components/LandingPage';
import { LoadingState } from '@/components/LoadingState';
import { LungSimulationView } from '@/components/LungSimulationView';
import { ResultCardGenerator } from '@/components/ResultCardGenerator';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

export function LungSimulatorApp() {
  const { flowStep, hydrateSessionId, hasHydrated, setHasHydrated } =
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

  return (
    <main className="min-h-dvh bg-[#F8FAFC] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh bg-[#F8FAFC] sm:border-x sm:border-slate-200/80">
        {/*
          ก่อนกู้คืนสถานะเสร็จ ให้แสดง LandingPage (SSR) ไปก่อนเพื่อให้เน็ตมือถือช้าเห็นเนื้อหาทันที
          จากนั้นจะสลับไปขั้นตอนเดิมที่บันทึกไว้ใน localStorage อัตโนมัติ
        */}
        {(!hasHydrated || flowStep === 'landing') && <LandingPage />}
        {hasHydrated && flowStep === 'form' && <HealthProfileForm />}
        {hasHydrated && flowStep === 'loading' && <LoadingState />}
        {hasHydrated && flowStep === 'simulation' && <LungSimulationView />}
        {hasHydrated && flowStep === 'share' && <ResultCardGenerator />}
      </div>
    </main>
  );
}
