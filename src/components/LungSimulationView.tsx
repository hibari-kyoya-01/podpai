'use client';

import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Cigarette,
  HeartPulse,
  MapPin,
  Minus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  LineConnectCTA,
  LineConnectModal,
} from '@/components/LineConnectCTA';
import { ResetAssessmentButton } from '@/components/ResetAssessmentButton';
import { LungVisual } from '@/components/LungVisual';
import { MedicalDisclaimer } from '@/components/MedicalDisclaimer';
import { RISK_LEVEL_THEMES } from '@/config/risk-levels.config';
import { projectFutureRisk } from '@/lib/local-calculator';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

function AnimatedNumber({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    const start = displayValue;
    const diff = value - start;
    if (diff === 0) return;

    const durationMs = 260;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(start + diff * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className="tabular-nums">{displayValue.toLocaleString()}</span>;
}

function formatShortThaiDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

export function LungSimulationView() {
  const { simulationResult, setFlowStep, resetToLanding } =
    useLungSimulatorStore();
  const [yearsAhead, setYearsAhead] = useState<number>(0);
  const [lineModalOpen, setLineModalOpen] = useState(false);

  const projected = useMemo(() => {
    if (!simulationResult) return null;
    return projectFutureRisk(simulationResult.risk, yearsAhead);
  }, [simulationResult, yearsAhead]);

  if (!simulationResult || !projected) {
    return null;
  }

  const theme = RISK_LEVEL_THEMES[projected.projectedRiskLevel];
  const { air_quality, location, risk } = simulationResult;
  const forecast = air_quality.forecast_summary;

  return (
    <div className="min-h-dvh flex flex-col px-5 py-5 space-y-4">
      {/* Top Bar: Location & Risk Score Pill (อ้างอิง lung-simulation-view.png) */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={resetToLanding}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 truncate max-w-[205px] cursor-pointer"
        >
          <MapPin className="w-3.5 h-3.5 text-[#0057E7] shrink-0" />
          <span className="truncate">{location.display_name}</span>
        </button>

        <div
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tabular-nums shrink-0 border"
          style={{
            backgroundColor: theme.bgTint,
            color: theme.textDark,
            borderColor: `${theme.primary}44`,
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: theme.primary }}
          />
          <span>
            {theme.shortLabelTh} · {projected.projectedScore}/100
          </span>
        </div>
      </div>

      {/* Offline / Partial Data Transparency Notice */}
      {(simulationResult.is_offline_estimate ||
        air_quality.is_realtime_fallback ||
        air_quality.is_partial_history) && (
        <div className="rounded-2xl bg-slate-100 border border-slate-200 px-3.5 py-2 text-[11px] text-slate-600 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            {simulationResult.is_offline_estimate
              ? 'โหมดแสดงผลเบื้องต้นบนอุปกรณ์ (เชื่อมต่อ API จริงในขั้นถัดไป)'
              : air_quality.is_realtime_fallback
                ? 'ระบบแสดงค่าประมาณจากสถานีตรวจวัดใกล้เคียงล่าสุด (Air4Thai Fallback)'
                : `พบข้อมูลฝุ่นย้อนหลัง ${air_quality.actual_data_days.toLocaleString()} วัน จากช่วง 3 ปี`}
          </span>
        </div>
      )}

      {/* Main Lung Showcase */}
      <div className="rounded-[24px] bg-white border border-slate-100 shadow-xs px-4 py-5 flex flex-col items-center text-center">
        <p className="text-xs font-medium text-slate-500">
          ผลจำลองการรับสัมผัส PM2.5 เฉลี่ย {air_quality.avg_pm25_lookback}{' '}
          µg/m³
        </p>
        <h1 className="text-xl font-bold text-slate-900 mt-1">
          นี่คือภาพรวมสุขภาพปอด
        </h1>
        <p className="text-xs text-slate-500">จากอากาศที่คุณหายใจ</p>

        <div className="relative my-2 flex items-center justify-center">
          <LungVisual
            riskLevel={projected.projectedRiskLevel}
            size={188}
            surface="light"
          />
          <div
            className="absolute bottom-2 px-3 py-1 rounded-full bg-white/95 border border-slate-200 shadow-xs text-[11px] font-medium text-slate-700 flex items-center gap-1.5"
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: theme.primary }}
            />
            <span>
              ขยายปอด {theme.expansionPercent}% ·{' '}
              {yearsAhead === 0
                ? 'สภาพปัจจุบัน'
                : `คาดการณ์ +${yearsAhead} ปี`}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive 3-Year Time-Lapse Slider */}
      <div className="rounded-[20px] bg-white border border-slate-200/90 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
            <Activity className="w-4 h-4 text-[#0057E7]" />
            มองไปข้างหน้า (Time-Lapse)
          </span>
          <span
            className="font-bold tabular-nums"
            style={{ color: theme.textDark }}
          >
            {yearsAhead === 0
              ? 'สภาพปอดปัจจุบัน'
              : `อีก ${yearsAhead} ปีข้างหน้า`}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={3}
          step={1}
          value={yearsAhead}
          onChange={(e) => setYearsAhead(Number(e.target.value))}
          aria-label="แถบเลื่อนจำลองสภาพปอดล่วงหน้า 0 ถึง 3 ปี"
          className="w-full accent-[#0057E7] cursor-pointer"
        />

        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>สภาพปอดปัจจุบัน</span>
          <span className="text-right">อีก 3 ปีข้างหน้า (ถ้าไม่ป้องกัน)</span>
        </div>
      </div>

      {/* 2 Metric Cards (Tabular Nums) */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[20px] bg-white border border-slate-200/90 p-4 space-y-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: theme.bgTint, color: theme.primary }}
          >
            <HeartPulse className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs text-slate-500">อายุปอดจำลอง</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              <AnimatedNumber value={projected.projectedLungAge} />{' '}
              <span className="text-sm font-medium text-slate-600">ปี</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              แก่กว่าอายุอ้างอิง +{projected.extraYearsVsActual} ปี
            </p>
          </div>
        </div>

        <div className="rounded-[20px] bg-white border border-slate-200/90 p-4 space-y-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: theme.bgTint, color: theme.primary }}
          >
            <Cigarette className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs text-slate-500">เทียบเท่าการสูบบุหรี่</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5 tabular-nums">
              <AnimatedNumber value={projected.projectedCigarettes} />{' '}
              <span className="text-sm font-medium text-slate-600">มวน</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              สะสมจากฝุ่น PM2.5{' '}
              {yearsAhead === 0
                ? `${Math.max(1, Math.round(risk.actual_data_days / 365))} ปี`
                : `${3 + yearsAhead} ปี`}
            </p>
          </div>
        </div>
      </div>

      {/* 3-Day Forecast Trend Card (จาก Open-Meteo forecast_days=3) */}
      {forecast.days.length > 0 && (
        <div className="rounded-[20px] bg-white border border-slate-200/90 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800">
                แนวโน้มฝุ่น 3 วันข้างหน้า
              </p>
              <p className="text-[11px] text-slate-500">
                ข้อมูลพยากรณ์ Open-Meteo สำหรับวางแผนป้องกันและแจ้งเตือน LINE
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                forecast.trend === 'rising'
                  ? 'bg-orange-50 text-orange-800 border border-orange-200'
                  : forecast.trend === 'improving'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-700'
              }`}
            >
              {forecast.trend === 'rising' ? (
                <>
                  <TrendingUp className="w-3.5 h-3.5" />
                  แนวโน้มเพิ่มขึ้น
                </>
              ) : forecast.trend === 'improving' ? (
                <>
                  <TrendingDown className="w-3.5 h-3.5" />
                  แนวโน้มดีขึ้น
                </>
              ) : (
                <>
                  <Minus className="w-3.5 h-3.5" />
                  ทรงตัว
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {forecast.days.map((day) => {
              const isHigh = day.pm25_avg >= forecast.alert_threshold_ugm3;
              return (
                <div
                  key={day.date}
                  className={`rounded-2xl border px-2.5 py-2.5 text-center ${
                    isHigh
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-slate-50 border-slate-200/70'
                  }`}
                >
                  <p className="text-[11px] text-slate-500">
                    {formatShortThaiDate(day.date)}
                  </p>
                  <p
                    className={`text-base font-bold tabular-nums mt-0.5 ${
                      isHigh ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {day.pm25_avg}
                  </p>
                  <p className="text-[10px] text-slate-400 tabular-nums">
                    สูงสุด {day.pm25_max} µg/m³
                  </p>
                </div>
              );
            })}
          </div>

          {forecast.advance_alert_recommended && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              ⚠️ คาดว่าค่าฝุ่นจะสูงกว่า {forecast.alert_threshold_ugm3} µg/m³ ในวันที่{' '}
              {forecast.peak_date
                ? formatShortThaiDate(forecast.peak_date)
                : 'อันใกล้นี้'}{' '}
              — แนะนำเตรียมหน้ากาก N95 และเปิดแจ้งเตือน LINE
            </p>
          )}
        </div>
      )}

      {/* Medical Disclaimer (ต้องแสดงทุกหน้าผลลัพธ์) */}
      <MedicalDisclaimer fullText />

      {/* Bottom CTAs */}
      <div className="space-y-2.5 pt-1 pb-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => setFlowStep('share')}
          className="w-full h-12 rounded-[14px] bg-[#0057E7] hover:bg-[#0045B8] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>แชร์การ์ดผลลัพธ์ลงโซเชียล</span>
          <ArrowRight className="w-4 h-4" />
        </motion.button>

        <LineConnectCTA onOpenConnect={() => setLineModalOpen(true)} />

        <button
          type="button"
          onClick={() => setFlowStep('form')}
          className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>ปรับข้อมูลของฉัน</span>
        </button>

        <div className="flex justify-center">
          <ResetAssessmentButton />
        </div>
      </div>

      <LineConnectModal
        open={lineModalOpen}
        onClose={() => setLineModalOpen(false)}
      />
    </div>
  );
}
