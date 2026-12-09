'use client';

import { create } from 'zustand';
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware';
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
import type { AirQualityResult } from '@/types/lung-simulator';
import { EMPTY_ANSWERS, type QuestionnaireAnswers } from '@/types/questionnaire';

/**
 * Key เดิมสำหรับ session_id ใน sessionStorage (คงไว้เพื่อความเข้ากันได้กับ session ที่เปิดค้างอยู่)
 */
const SESSION_ID_STORAGE_KEY = 'podpai_session_id';

/**
 * Auto-Save State (ป้องกันข้อมูลหายเมื่อกด F5)
 * - เก็บสถานะแบบประเมินทั้งหมดไว้ใน localStorage ภายใต้ key เดียว
 * - ข้อมูลหมดอายุอัตโนมัติหลัง ASSESSMENT_STATE_TTL_MS เพื่อลดการค้างของข้อมูลสุขภาพบนเครื่อง
 * - ผู้ใช้ล้างได้ทันทีด้วยปุ่ม "เริ่มทำแบบประเมินใหม่ (Reset)" -> resetAssessment()
 * - ห้าม log ค่าที่บันทึกนี้ลง console/log ใดๆ (CLAUDE.md)
 */
export const ASSESSMENT_STATE_STORAGE_KEY = 'podpai_assessment_state';
export const ASSESSMENT_STATE_TTL_MS = 24 * 60 * 60 * 1000;
const ASSESSMENT_STATE_VERSION = 1;

interface SavedEnvelope<T> {
  savedAt: number;
  data: StorageValue<T>;
}

function createExpiringLocalStorage<T>(ttlMs: number): PersistStorage<T> {
  return {
    getItem: (name) => {
      if (typeof window === 'undefined') return null;
      try {
        const raw = window.localStorage.getItem(name);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as SavedEnvelope<T>;
        if (
          !parsed ||
          typeof parsed.savedAt !== 'number' ||
          Date.now() - parsed.savedAt > ttlMs
        ) {
          window.localStorage.removeItem(name);
          return null;
        }
        return parsed.data;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (typeof window === 'undefined') return;
      try {
        const envelope: SavedEnvelope<T> = { savedAt: Date.now(), data: value };
        window.localStorage.setItem(name, JSON.stringify(envelope));
      } catch {
        // Ignore quota / private browsing errors
      }
    },
    removeItem: (name) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.removeItem(name);
      } catch {
        // Ignore
      }
    },
  };
}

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

export interface PendingLineLink {
  link_code: string;
  deep_link_url: string | null;
  /** ISO string; รหัสใช้ได้ 15 นาที */
  expires_at: string;
  alert_pm25_threshold: number;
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
  lineLink: PendingLineLink | null;
  /** true เมื่อกู้คืนสถานะจาก localStorage เสร็จแล้ว (ป้องกันหน้าจอกระพริบ) */
  hasHydrated: boolean;
  /** v1.1: ข้อมูลฝุ่นของพื้นที่ที่สำรวจ (รวม daily_series) */
  exploreAir: AirQualityResult | null;
  /** v1.1: คำตอบ 18 ข้อ (optional ทุกข้อ) */
  answers: QuestionnaireAnswers;
  setExploreAir: (air: AirQualityResult | null) => void;
  updateAnswers: (partial: Partial<QuestionnaireAnswers>) => void;
  /** v1.1: สถานะปุ่ม [Toggle] จำลองการปรับพฤติกรรม */
  simToggles: Record<string, boolean>;
  setSimToggle: (key: string, on: boolean) => void;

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
  setLineLink: (link: PendingLineLink | null) => void;
  setHasHydrated: (hydrated: boolean) => void;
  /** ล้างข้อมูลแบบประเมินทั้งหมด (state + localStorage + sessionStorage) แล้วกลับหน้าแรก */
  resetAssessment: () => void;
}

type PersistedAssessmentState = Pick<
  LungSimulatorStore,
  | 'sessionId'
  | 'flowStep'
  | 'formStepIndex'
  | 'consentAccepted'
  | 'skipHealthData'
  | 'location'
  | 'healthProfile'
  | 'simulationResult'
  | 'lineLink'
  | 'exploreAir'
  | 'answers'
  | 'simToggles'
>;

const INITIAL_STATE = {
  sessionId: null,
  flowStep: 'landing' as FlowStep,
  formStepIndex: 0,
  consentAccepted: false,
  skipHealthData: false,
  location: null,
  healthProfile: INITIAL_HEALTH_PROFILE,
  loadingStage: 'creating_session' as LoadingStage,
  isSubmitting: false,
  errorMessage: null,
  simulationResult: null,
  cardUrls: {},
  lineLink: null,
  exploreAir: null,
  answers: EMPTY_ANSWERS,
  simToggles: {} as Record<string, boolean>,
} satisfies Partial<LungSimulatorStore>;

/**
 * ปรับสถานะที่กู้คืนให้ปลอดภัย: หากรีเฟรชระหว่างโหลด ให้กลับไปขั้นที่กรอกได้,
 * หากไม่มีผลลัพธ์ ห้ามค้างอยู่หน้าผลลัพธ์
 */
export function normalizeRestoredFlow(
  state: Pick<PersistedAssessmentState, 'flowStep' | 'simulationResult' | 'skipHealthData' | 'location'>,
): FlowStep {
  const { flowStep, simulationResult, skipHealthData, location } = state;
  if (flowStep === 'loading') {
    return skipHealthData || !location ? 'landing' : 'form';
  }
  if ((flowStep === 'simulation' || flowStep === 'share') && !simulationResult) {
    return location && !skipHealthData ? 'form' : 'landing';
  }
  if (flowStep === 'form' && !location) return 'landing';
  if (flowStep === 'questions' && !location) return 'landing';
  if (flowStep === 'result_v11' && !simulationResult) return location ? 'questions' : 'landing';
  return flowStep;
}

export const useLungSimulatorStore = create<LungSimulatorStore>()(
  persist(
    (set, get) => ({
  ...INITIAL_STATE,
  hasHydrated: false,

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
      lineLink: null,
    });

    if (isBackendConfigured()) {
      // v1.1: ส่งคำตอบ 18 ข้อ (ข้อมูลสุขภาพ optional; ห้าม log)
      const answersV11 = state.exploreAir
        ? {
            ...state.answers,
            age:
              typeof state.answers.age === 'number' && Number.isFinite(state.answers.age)
                ? Math.min(77, Math.max(5, Math.round(state.answers.age)))
                : null,
          }
        : undefined;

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
          answers_v1_1: answersV11,
        });

        set({ loadingStage: 'fetching_air_quality' });
        const calcData = await calculateRiskApi(activeSessionId, {
          location: selectedLocation,
          health_profile: skipHealth ? null : state.healthProfile,
          use_saved_profile: !skipHealth,
          answers_v1_1: answersV11,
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

  setLineLink: (lineLink) => set({ lineLink }),

  setHasHydrated: (hasHydrated) => set({ hasHydrated }),

  setExploreAir: (exploreAir) => set({ exploreAir }),

  setSimToggle: (key, on) =>
    set((state) => ({ simToggles: { ...state.simToggles, [key]: on } })),

  updateAnswers: (partial) =>
    set((state) => ({ answers: { ...state.answers, ...partial } })),

  resetAssessment: () => {
    writeSessionIdToStorage(null);
    useLungSimulatorStore.persist.clearStorage();
    set({ ...INITIAL_STATE, hasHydrated: true });
  },
    }),
    {
      name: ASSESSMENT_STATE_STORAGE_KEY,
      version: ASSESSMENT_STATE_VERSION,
      storage: createExpiringLocalStorage<PersistedAssessmentState>(
        ASSESSMENT_STATE_TTL_MS,
      ),
      // Next.js SSR: กู้คืนหลัง mount เท่านั้น (เรียก rehydrate() ใน LungSimulatorApp) เพื่อเลี่ยง hydration mismatch
      skipHydration: true,
      partialize: (state): PersistedAssessmentState => ({
        sessionId: state.sessionId,
        flowStep: state.flowStep,
        formStepIndex: state.formStepIndex,
        consentAccepted: state.consentAccepted,
        skipHealthData: state.skipHealthData,
        location: state.location,
        healthProfile: state.healthProfile,
        simulationResult: state.simulationResult,
        lineLink: state.lineLink,
        exploreAir: state.exploreAir,
        answers: state.answers,
        simToggles: state.simToggles,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PersistedAssessmentState>;
        const merged: LungSimulatorStore = {
          ...current,
          ...saved,
          healthProfile: {
            ...INITIAL_HEALTH_PROFILE,
            ...(saved.healthProfile ?? {}),
          },
          answers: { ...EMPTY_ANSWERS, ...(saved.answers ?? {}) },
          formStepIndex: Math.max(0, Math.min(4, saved.formStepIndex ?? 0)),
        };
        merged.flowStep = normalizeRestoredFlow(merged);
        if (
          merged.lineLink &&
          new Date(merged.lineLink.expires_at).getTime() <= Date.now()
        ) {
          merged.lineLink = null;
        }
        if (merged.sessionId) writeSessionIdToStorage(merged.sessionId);
        return merged;
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
