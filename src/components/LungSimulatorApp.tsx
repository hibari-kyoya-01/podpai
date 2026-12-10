'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { ExploreExperience } from '@/components/ExploreExperience';
import { LoadingState } from '@/components/LoadingState';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

const INTRO_SEEN_KEY = 'podpai_intro_seen';
const IntroStory = dynamic(() => import('@/components/IntroStory').then((m) => m.IntroStory));

// โหลดหน้าแบบประเมิน/ผลลัพธ์ (รวม html-to-image, QR) เมื่อเดินทางไปถึงเท่านั้น → หน้าแรกเบาลงบนเน็ตมือถือ
const QuestionsSimulator = dynamic(() => import('@/components/QuestionsSimulator').then((m) => m.QuestionsSimulator));
const ResultV11 = dynamic(() => import('@/components/ResultV11').then((m) => m.ResultV11));

export function LungSimulatorApp() {
  const { flowStep, hydrateSessionId, hasHydrated, setHasHydrated, setFlowStep, setFormStepIndex } =
    useLungSimulatorStore();

  const [introSeen, setIntroSeen] = useState(false);

  useEffect(() => {
    // กู้คืนสถานะแบบประเมินจาก localStorage หลัง mount (รองรับการกด F5)
    let cancelled = false;
    void Promise.resolve(useLungSimulatorStore.persist.rehydrate()).finally(
      () => {
        if (cancelled) return;
        try {
          setIntroSeen(window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1');
        } catch {}
        hydrateSessionId();
        setHasHydrated(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hydrateSessionId, setHasHydrated]);

  // ด่านแรก: ก่อนกู้คืนสถานะแสดง Intro (ผู้เข้าครั้งแรกเห็นทันที); หลังกู้คืน ข้ามถ้าเคยกดผ่านแล้วหรือมีข้อมูลค้างหน้าอื่น
  if (!hasHydrated || (flowStep === 'landing' && !introSeen)) {
    return (
      <main className="min-h-dvh bg-[#FAFAF9]">
        <IntroStory
          onStart={() => {
            try {
              window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
            } catch {}
            setIntroSeen(true);
            window.scrollTo(0, 0);
          }}
        />
      </main>
    );
  }

  if (flowStep === 'landing') {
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
