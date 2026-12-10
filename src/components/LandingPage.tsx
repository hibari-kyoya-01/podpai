'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  HeartHandshake,
  Loader2,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { LineAddFriendButton } from '@/components/LineAddFriend';
import { LungVisual } from '@/components/LungVisual';
import { LocationCombobox } from '@/components/LocationCombobox';
import { ResetAssessmentButton } from '@/components/ResetAssessmentButton';
import {
  findNearestThaiLocation,
  formatLocationDisplayName,
} from '@/data/thailand-locations';
import {
  findNearestDistrict,
  formatEntryDisplayName,
  loadThaiLocationIndex,
  type ThaiLocationEntry,
} from '@/lib/thai-location-search';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

export function LandingPage() {
  const {
    consentAccepted,
    setConsentAccepted,
    setSkipHealthData,
    setLocation,
    setFlowStep,
    setFormStepIndex,
    runSimulation,
    errorMessage,
    setErrorMessage,
  } = useLungSimulatorStore();

  const [isLocating, setIsLocating] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [skipOnlyMode, setSkipOnlyMode] = useState(false);
  const hasSavedProgress = useLungSimulatorStore(
    (st) =>
      st.location !== null ||
      st.simulationResult !== null ||
      st.healthProfile.age !== null ||
      st.healthProfile.chronic_conditions.length > 0,
  );
  const savedLocationName = useLungSimulatorStore(
    (st) => st.location?.display_name ?? null,
  );

  const proceedAfterLocation = async (onlyAirQuality: boolean) => {
    setSkipHealthData(onlyAirQuality);
    if (onlyAirQuality) {
      await runSimulation({ skipHealth: true });
    } else {
      setFormStepIndex(0);
      setFlowStep('form');
    }
  };

  const handleUseCurrentLocation = () => {
    setErrorMessage(null);
    const needsConsent = !consentAccepted && !skipOnlyMode;
    if (needsConsent && !isPickerOpen) {
      setErrorMessage(
        'กรุณากดยืนยันความยินยอมด้านบน หรือเลือก "ดูเฉพาะค่าฝุ่นโดยไม่กรอกข้อมูลสุขภาพ"',
      );
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMessage(
        'อุปกรณ์นี้ไม่รองรับการระบุตำแหน่งอัตโนมัติ กรุณาเลือกจังหวัด/เขตด้วยตัวเอง',
      );
      setIsPickerOpen(true);
      return;
    }

    setIsLocating(true);
    void loadThaiLocationIndex().catch(() => undefined); // โหลดล่วงหน้าระหว่างรอ GPS
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;

        // ตรวจขอบเขตประเทศไทยโดยประมาณก่อนส่งต่อ
        const inThailand =
          latitude >= 5.5 &&
          latitude <= 20.5 &&
          longitude >= 97.3 &&
          longitude <= 105.7;

        if (!inThailand) {
          setErrorMessage(
            'ตำแหน่งปัจจุบันอยู่นอกประเทศไทย กรุณาเลือกจังหวัด/เขตในประเทศไทยด้วยตัวเอง',
          );
          setIsPickerOpen(true);
          return;
        }

        const applyLocation = (
          district: string | null,
          province: string,
          displayName: string,
        ) => {
          setIsPickerOpen(false);
          setLocation({
            lat: latitude,
            lng: longitude,
            district_name: district,
            province_name: province,
            display_name: displayName,
            source: 'geolocation',
          });
          if (needsConsent) {
            setErrorMessage(
              `ระบุตำแหน่ง ${displayName} แล้ว กรุณายืนยันความยินยอมแล้วกด "ไปต่อด้วยพื้นที่นี้" หรือเลือกดูเฉพาะค่าฝุ่น`,
            );
            return;
          }
          void proceedAfterLocation(skipOnlyMode);
        };

        // ใช้ข้อมูลตำบล/อำเภอทั่วประเทศเพื่อระบุชื่อพื้นที่จากพิกัด (fallback: รายการพื้นที่หลักแบบออฟไลน์)
        loadThaiLocationIndex()
          .then((index) => {
            const nearest = findNearestDistrict(index, latitude, longitude);
            if (!nearest) throw new Error('no nearest');
            applyLocation(
              nearest.districtLabel,
              nearest.province,
              formatEntryDisplayName(nearest),
            );
          })
          .catch(() => {
            const nearest = findNearestThaiLocation(latitude, longitude);
            applyLocation(
              nearest.district,
              nearest.province,
              formatLocationDisplayName(nearest.province, nearest.district),
            );
          });
      },
      () => {
        setIsLocating(false);
        setErrorMessage(
          'ไม่สามารถเข้าถึงตำแหน่งปัจจุบันได้ คุณสามารถเลือกจังหวัด/เขตด้วยตัวเองด้านล่าง',
        );
        setIsPickerOpen(true);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleSelectManualLocation = (entry: ThaiLocationEntry) => {
    setIsPickerOpen(false);
    const displayName = formatEntryDisplayName(entry);
    setLocation({
      lat: entry.lat,
      lng: entry.lng,
      district_name: entry.districtLabel,
      province_name: entry.province,
      display_name: displayName,
      source: 'manual',
    });

    if (!consentAccepted && !skipOnlyMode) {
      setErrorMessage(
        `เลือกพื้นที่ ${displayName} แล้ว กรุณายืนยันความยินยอมแล้วกด "ไปต่อด้วยพื้นที่นี้" หรือเลือกดูเฉพาะค่าฝุ่น`,
      );
      return;
    }

    void proceedAfterLocation(skipOnlyMode);
  };

  const handleContinueWithSavedLocation = () => {
    setErrorMessage(null);
    if (!consentAccepted && !skipOnlyMode) {
      setErrorMessage(
        'กรุณากดยืนยันความยินยอมด้านบน หรือเลือก "ดูเฉพาะค่าฝุ่นโดยไม่กรอกข้อมูลสุขภาพ"',
      );
      return;
    }
    void proceedAfterLocation(skipOnlyMode);
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between px-5 py-6">
      {/* Top Hero */}
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-100">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
              PM2.5 · 3 YEAR EXPOSURE
            </span>
          </div>
          <LineAddFriendButton compact />
        </div>

        {/* Visual Showcase Card (อ้างอิง landing-page.png) */}
        <div className="relative rounded-[20px] bg-white border border-slate-100 shadow-sm p-5 overflow-hidden">
          <div className="flex flex-col items-center text-center">
            <div className="w-full flex items-center justify-between mb-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/80 shadow-2xs text-xs">
                <Activity className="w-3.5 h-3.5 text-[#4F33D6]" />
                <span className="text-slate-500">PM2.5</span>
                <span className="font-bold text-slate-800 tabular-nums">
                  24 µg/m³
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-100 text-[11px] font-medium text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                อากาศวันนี้
              </div>
            </div>

            <LungVisual riskLevel="low" size={168} surface="light" />

            <p className="text-sm font-bold text-slate-800 mt-1">
              หายใจได้เต็มปอด
            </p>
            <p className="text-xs text-slate-500">เริ่มต้นจากการรู้เท่าทัน</p>
          </div>
        </div>

        {/* Main Copy */}
        <div className="space-y-2.5">
          <h1 className="text-[28px] leading-[1.2] font-bold tracking-tight text-slate-900">
            3 ปีที่ผ่านมา
            <br />
            ปอดของคุณรับฝุ่น
            <br />
            <span className="text-[#4F33D6]">ไปแค่ไหนแล้ว?</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            จำลองผลกระทบจากค่าฝุ่น PM2.5 ย้อนหลัง 3 ปีในพื้นที่ที่คุณอยู่จริง
            พร้อมประเมินแนวโน้มความเสี่ยงรายบุคคล
          </p>
        </div>

        {/* Privacy & PDPA Consent Box */}
        <div className="rounded-[20px] bg-white border border-slate-200/90 p-4 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={consentAccepted}
              onClick={() => setConsentAccepted(!consentAccepted)}
              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                consentAccepted
                  ? 'bg-[#4F33D6] border-[#4F33D6] text-white'
                  : 'bg-white border-slate-300'
              }`}
            >
              {consentAccepted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
            </button>
            <span className="text-xs leading-relaxed text-slate-700">
              ยินยอมให้ประมวลผลข้อมูลสุขภาพเบื้องต้นแบบไม่ระบุตัวตน{' '}
              <span className="text-slate-400">(ไม่บังคับกรอก)</span>
              <span className="block text-[11px] text-slate-500 mt-1">
                ไม่เก็บชื่อ เบอร์โทร หรืออีเมล และลบข้อมูลสุขภาพอัตโนมัติภายใน 30 วัน
              </span>
            </span>
          </label>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setSkipOnlyMode(!skipOnlyMode)}
              className="text-xs font-medium text-[#4F33D6] hover:underline text-left"
            >
              {skipOnlyMode
                ? '✓ กำลังเลือก: ดูค่าฝุ่นโดยไม่กรอกข้อมูลสุขภาพ'
                : 'ไม่สะดวกกรอกข้อมูลสุขภาพ? ดูเฉพาะค่าฝุ่นในพื้นที่ได้'}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-[14px] bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900"
          >
            {errorMessage}
          </div>
        )}
      </div>

      {/* Bottom CTA Thumb Zone */}
      <div className="pt-5 space-y-2.5">
        {savedLocationName && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={handleContinueWithSavedLocation}
            className="w-full min-h-[52px] px-4 py-2 rounded-[14px] bg-[#4F33D6] hover:bg-[#3F29AD] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="truncate">ไปต่อด้วยพื้นที่นี้: {savedLocationName}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          disabled={isLocating}
          onClick={handleUseCurrentLocation}
          className="w-full h-[52px] rounded-[14px] bg-[#4F33D6] hover:bg-[#3F29AD] disabled:opacity-70 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
        >
          {isLocating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>กำลังตรวจสอบตำแหน่งของคุณ...</span>
            </>
          ) : (
            <>
              <MapPin className="w-4 h-4" />
              <span>
                {skipOnlyMode
                  ? 'ใช้ตำแหน่งปัจจุบันเพื่อดูค่าฝุ่น'
                  : 'เริ่มตรวจสุขภาพปอด (ใช้ตำแหน่งปัจจุบัน)'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => setIsPickerOpen(true)}
          className="w-full h-[48px] rounded-[14px] bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>ค้นหาตำบล / อำเภอ / จังหวัด / รหัสไปรษณีย์</span>
          <ChevronDown className="w-4 h-4 text-slate-400" />
        </motion.button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
          <span>ข้อมูลของคุณถูกประมวลผลอย่างเป็นส่วนตัว</span>
        </div>

        {hasSavedProgress && (
          <div className="flex justify-center">
            <ResetAssessmentButton />
          </div>
        )}

        <div className="pt-3 mt-1 border-t border-slate-200/70 flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <HeartHandshake className="w-3.5 h-3.5 text-[#4F33D6]" />
            เข้าใจผลกระทบจากอากาศรอบตัว
          </span>
          <span className="inline-flex items-center gap-0.5">
            ใช้เวลาประมาณ 2 นาที
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>

      {/* Modal เลือกจังหวัด / เขต (Fallback เมื่อปฏิเสธ GPS หรือเลือกเอง) */}
      <AnimatePresence>
        {isPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="w-full max-w-[430px] bg-white rounded-t-[24px] sm:rounded-[20px] max-h-[82dvh] flex flex-col overflow-hidden shadow-xl"
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    ค้นหาพื้นที่ของคุณ
                  </h2>
                  <p className="text-xs text-slate-500">
                    ครบ 77 จังหวัด · ค้นหาด้วยตำบล อำเภอ จังหวัด หรือรหัสไปรษณีย์
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPickerOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                  aria-label="ปิดหน้าต่างเลือกพื้นที่"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <LocationCombobox
                autoFocus
                onSelect={handleSelectManualLocation}
                onUseCurrentLocation={handleUseCurrentLocation}
                isLocating={isLocating}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
