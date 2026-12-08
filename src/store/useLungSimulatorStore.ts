'use client';

import { create } from 'zustand';
import {
  findNearestThaiLocation,
  formatLocationDisplayName,
} from '@/data/thailand-locations';
import {
  ApiClientError,
  calculateRiskApi,
  createSessionApi,
  isBackendConfigured,
  saveHealthProfileApi,
  toFriendlyThaiError,
} from '@/lib/api-client';
import { calculateLocalRiskFallback } from '@/lib/local-calculator';
import type {
  FlowStep,
  HealthProfileFormState,
  SelectedLocation,
  SimulationResult,
} from '@/types/lung-simulator';

/**
 * Key สำหรับเก็บเฉพาะ session_id ใน sessionStorage
 * ข้อจำกัด (CLAUDE.md & 03-ui.md): ห้ามเก็บข้อมูลสุขภาพใน sessionStorage/localStorage เด็ดขาด
 */
const SESSION_ID_STORAGE_KEY = 'podpai_session_id';

export const INITIAL_HEALTH_PROFILE: HealthProfileFormState = {
  age: null,
  gender: null,
  chronic_conditions: [],
  smoking_status: null,
  outdoor_hours: null,
  protection_methods: [],
};

function readSessionIdFromStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeSessionIdToStorage(sessionId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionId) {
      window.sessionStorage.setItem(SESSION_ID_STORAGE_KEY, sessionId);
    } else {
      window.sessionStorage.removeItem(SESSION_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction errors in private browsing
  }
}

export type LoadingStage =
  | 'creating_session'
  | 'saving_profile'
  | 'fetching_air_quality'
  | 'calculating_risk';

interface LungSimulatorStore {
  sessionId: string | null;
  flowStep: FlowStep;
  formStepIndex: number; // 0..4 (5 steps)
  consentAccepted: boolean;
  skipHealthData: boolean;
  location: SelectedLocation | null;
  healthProfile: HealthProfileFormState;
  loadingStage: LoadingStage;
  isSubmitting: boolean;
  errorMessage: string | null;
  simulationResult: SimulationResult | null;
  cardUrls: Partial<Record<'1x1' | '9x16', string>>;

  hydrateSessionId: () => string | null;
  setSessionId: (sessionId: string | null) => void;
  setFlowStep: (step: FlowStep) => void;
  setFormStepIndex: (index: number) => void;
  setConsentAccepted: (accepted: boolean) => void;
  setSkipHealthData: (skip: boolean) => void;
  setLocation: (location: SelectedLocation | null) => void;
  updateHealthProfile: (partial: Partial<HealthProfileFormState>) => void;
  setErrorMessage: (msg: string | null) => void;
  setCardUrl: (ratio: '1x1' | '9x16', url: string) => void;
  runSimulation: (options?: { skipHealth?: boolean }) => Promise<void>;
  resetToLanding: () => void;
}

export const useLungSimulatorStore = create<LungSimulatorStore>((set, get) => ({
  sessionId: null,
  flowStep: 'landing',
  formStepIndex: 0,
  consentAccepted: false,
  skipHealthData: false,
  location: null,
  healthProfile: INITIAL_HEALTH_PROFILE,
  loadingStage: 'creating_session',
  isSubmitting: false,
  errorMessage: null,
  simulationResult: null,
  cardUrls: {},

  hydrateSessionId: () => {
    const existing = get().sessionId ?? readSessionIdFromStorage();
    if (existing && !get().sessionId) {
      set({ sessionId: existing });
    }
    return existing;
  },

  setSessionId: (sessionId) => {
    writeSessionIdToStorage(sessionId);
    set({ sessionId });
  },

  setFlowStep: (flowStep) => set({ flowStep, errorMessage: null }),

  setFormStepIndex: (formStepIndex) =>
    set({ formStepIndex: Math.max(0, Math.min(4, formStepIndex)) }),

  setConsentAccepted: (consentAccepted) =>
    set({ consentAccepted, errorMessage: null }),

  setSkipHealthData: (skipHealthData) => set({ skipHealthData }),

  setLocation: (location) => set({ location, errorMessage: null }),

  updateHealthProfile: (partial) =>
    set((state) => ({
      healthProfile: { ...state.healthProfile, ...partial },
      errorMessage: null,
    })),

  setErrorMessage: (errorMessage) => set({ errorMessage }),

  setCardUrl: (ratio, url) =>
    set((state) => ({
      cardUrls: { ...state.cardUrls, [ratio]: url },
    })),

  runSimulation: async (options) => {
    const state = get();
    const selectedLocation = state.location;
    if (!selectedLocation) {
      set({
        errorMessage: 'กรุณาเลือกพื้นที่หรือเปิดตำแหน่งปัจจุบันก่อนเริ่มจำลอง',
      });
      return;
    }

    const skipHealth = options?.skipHealth ?? state.skipHealthData;
    set({
      flowStep: 'loading',
      isSubmitting: true,
      errorMessage: null,
      loadingStage: 'creating_session',
      cardUrls: {},
    });

    if (isBackendConfigured()) {
      const executeBackendFlow = async (forceNewSession: boolean) => {
        let activeSessionId = forceNewSession
          ? null
          : (get().sessionId ?? readSessionIdFromStorage());

        if (!activeSessionId) {
          const session = await createSessionApi();
          activeSessionId = session.session_id;
          writeSessionIdToStorage(activeSessionId);
          set({ sessionId: activeSessionId });
        }

        set({ loadingStage: 'saving_profile' });
        await saveHealthProfileApi(activeSessionId, {
          consent_given: state.consentAccepted,
          skip_health_data: skipHealth,
          profile: skipHealth ? undefined : state.healthProfile,
        });

        set({ loadingStage: 'fetching_air_quality' });
        const calcData = await calculateRiskApi(activeSessionId, {
          location: selectedLocation,
          health_profile: skipHealth ? null : state.healthProfile,
          use_saved_profile: !skipHealth,
        });

        set({ loadingStage: 'calculating_risk' });
        return calcData;
      };

      try {
        let calcData;
        try {
          calcData = await executeBackendFlow(false);
        } catch (err) {
          // หาก session เดิมหมดอายุหรือไม่พบ ให้สร้าง session ใหม่อัตโนมัติ 1 ครั้ง
          if (
            err instanceof ApiClientError &&
            (err.code === 'SESSION_EXPIRED' ||
              err.code === 'SESSION_NOT_FOUND' ||
              err.code === 'SESSION_REQUIRED')
          ) {
            writeSessionIdToStorage(null);
            set({ sessionId: null });
            calcData = await executeBackendFlow(true);
          } else {
            throw err;
          }
        }

        set({
          simulationResult: {
            risk_result_id: calcData.risk_result_id,
            is_offline_estimate: false,
            location: selectedLocation,
            air_quality: calcData.air_quality,
            risk: calcData.risk,
          },
          flowStep: 'simulation',
          isSubmitting: false,
        });
        return;
      } catch (err) {
        const friendlyMsg =
          err instanceof ApiClientError
            ? toFriendlyThaiError(err.code, err.message)
            : 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์ กรุณาลองใหม่';

        set({
          isSubmitting: false,
          flowStep: skipHealth ? 'landing' : 'form',
          errorMessage: friendlyMsg,
        });
        return;
      }
    }

    // โหมด Preview / Local Fallback (เมื่อยังไม่ได้ตั้งค่า env ของ Supabase)
    await new Promise((r) => setTimeout(r, 260));
    set({ loadingStage: 'saving_profile' });
    await new Promise((r) => setTimeout(r, 260));
    set({ loadingStage: 'fetching_air_quality' });
    await new Promise((r) => setTimeout(r, 260));
    set({ loadingStage: 'calculating_risk' });
    await new Promise((r) => setTimeout(r, 240));

    const nearest = findNearestThaiLocation(
      selectedLocation.lat,
      selectedLocation.lng,
    );
    const baselinePm25 = nearest.baselinePm25Preview;
    const risk = calculateLocalRiskFallback(
      baselinePm25,
      1095,
      skipHealth ? null : state.healthProfile,
    );

    const today = new Date();
    const makeDay = (offset: number, delta: number) => {
      const dt = new Date(today);
      dt.setDate(dt.getDate() + offset);
      const pm = Math.max(8, Math.round((baselinePm25 + delta) * 10) / 10);
      return {
        date: dt.toISOString().slice(0, 10),
        pm25_avg: pm,
        pm25_max: Math.round((pm + 7.5) * 10) / 10,
      };
    };

    const forecastDays = [makeDay(0, 2), makeDay(1, 6), makeDay(2, 9)];
    const peak = forecastDays[2];

    set({
      simulationResult: {
        risk_result_id: null,
        is_offline_estimate: true,
        location: {
          ...selectedLocation,
          display_name:
            selectedLocation.display_name ||
            formatLocationDisplayName(
              selectedLocation.province_name,
              selectedLocation.district_name,
            ),
        },
        air_quality: {
          lat_rounded: Math.round(selectedLocation.lat * 100) / 100,
          lng_rounded: Math.round(selectedLocation.lng * 100) / 100,
          avg_pm25_lookback: baselinePm25,
          latest_pm25: forecastDays[0].pm25_avg,
          actual_data_days: 1095,
          requested_days: 1095,
          is_partial_history: false,
          is_realtime_fallback: false,
          data_source: 'open_meteo',
          cache_hit: false,
          forecast_3d: forecastDays,
          forecast_summary: {
            days: forecastDays,
            peak_pm25_avg: peak.pm25_avg,
            peak_pm25_max: peak.pm25_max,
            peak_date: peak.date,
            trend: 'rising',
            advance_alert_recommended: peak.pm25_avg >= 37.5,
            alert_threshold_ugm3: 37.5,
            cache_hit: false,
          },
        },
        risk,
      },
      flowStep: 'simulation',
      isSubmitting: false,
    });
  },

  resetToLanding: () =>
    set({
      flowStep: 'landing',
      formStepIndex: 0,
      errorMessage: null,
    }),
}));
