'use client';

import { useEffect } from 'react';
import { HealthProfileForm } from '@/components/HealthProfileForm';
import { ExploreExperience } from '@/components/ExploreExperience';
import { LandingPage } from '@/components/LandingPage';
import { QuestionsSimulator } from '@/components/QuestionsSimulator';
import { ResultV11 } from '@/components/ResultV11';
import { LoadingState } from '@/components/LoadingState';
import { LungSimulationView } from '@/components/LungSimulationView';
import { ResultCardGenerator } from '@/components/ResultCardGenerator';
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
      <main className="min-h-dvh bg-[#F7F6FB]">
        {hasHydrated ? (
          <ExploreExperience
            onContinue={() => {
              setFlowStep('questions');
              window.scrollTo(0, 0);
            }}
          />
        ) : (
          <div className="mx-auto max-w-[430px]"><LandingPage /></div>
        )}
      </main>
    );
  }

  if (flowStep === 'questions') {
    return (
      <main className="min-h-dvh bg-[#F7F6FB]">
        <QuestionsSimulator onBack={() => setFlowStep('landing')} />
      </main>
    );
  }
  if (flowStep === 'result_v11') {
    return (
      <main className="min-h-dvh bg-[#F7F6FB]">
        <ResultV11 onEdit={() => setFlowStep('questions')} />
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#F7F6FB] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh bg-[#F7F6FB] sm:border-x sm:border-slate-200/80">
        {/*
          ก่อนกู้คืนสถานะเสร็จ ให้แสดง LandingPage (SSR) ไปก่อนเพื่อให้เน็ตมือถือช้าเห็นเนื้อหาทันที
          จากนั้นจะสลับไปขั้นตอนเดิมที่บันทึกไว้ใน localStorage อัตโนมัติ
        */}
        
        {hasHydrated && flowStep === 'form' && <HealthProfileForm />}
        {hasHydrated && flowStep === 'loading' && <LoadingState />}
        {hasHydrated && flowStep === 'simulation' && <LungSimulationView />}
        {hasHydrated && flowStep === 'share' && <ResultCardGenerator />}
      </div>
    </main>
  );
}
