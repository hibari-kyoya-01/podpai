'use client';

import { useEffect } from 'react';
import { HealthProfileForm } from '@/components/HealthProfileForm';
import { LandingPage } from '@/components/LandingPage';
import { LoadingState } from '@/components/LoadingState';
import { LungSimulationView } from '@/components/LungSimulationView';
import { ResultCardGenerator } from '@/components/ResultCardGenerator';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

export function LungSimulatorApp() {
  const { flowStep, hydrateSessionId } = useLungSimulatorStore();

  useEffect(() => {
    hydrateSessionId();
  }, [hydrateSessionId]);

  return (
    <main className="min-h-dvh bg-[#F8FAFC] flex justify-center">
      <div className="w-full max-w-[430px] min-h-dvh bg-[#F8FAFC] sm:border-x sm:border-slate-200/80">
        {flowStep === 'landing' && <LandingPage />}
        {flowStep === 'form' && <HealthProfileForm />}
        {flowStep === 'loading' && <LoadingState />}
        {flowStep === 'simulation' && <LungSimulationView />}
        {flowStep === 'share' && <ResultCardGenerator />}
      </div>
    </main>
  );
}
