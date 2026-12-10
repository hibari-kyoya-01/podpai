'use client';

import { motion } from 'framer-motion';
import { toPng } from 'html-to-image';
import { ArrowLeft, Download, Loader2, Wind } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  LineConnectCTA,
  LineConnectModal,
} from '@/components/LineConnectCTA';
import { ResetAssessmentButton } from '@/components/ResetAssessmentButton';
import { LungVisual } from '@/components/LungVisual';
import { MedicalDisclaimer } from '@/components/MedicalDisclaimer';
import { RISK_LEVEL_THEMES } from '@/config/risk-levels.config';
import {
  isBackendConfigured,
  uploadResultCardApi,
} from '@/lib/api-client';
import { isRestrictedInAppBrowser } from '@/lib/browser-compat';
import { MEDICAL_DISCLAIMER_SHORT_TH } from '@/lib/local-calculator';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

type CardRatio = '1x1' | '9x16';

export function ResultCardGenerator() {
  const {
    sessionId,
    simulationResult,
    setFlowStep,
    cardUrls,
    setCardUrl,
  } = useLungSimulatorStore();
  const [ratio, setRatio] = useState<CardRatio>('1x1');
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const inAppBrowser =
    typeof navigator !== 'undefined' &&
    isRestrictedInAppBrowser(navigator.userAgent);

  if (!simulationResult) return null;

  const { risk, location } = simulationResult;
  const theme = RISK_LEVEL_THEMES[risk.risk_level];

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    setIsDownloading(true);
    setDownloadError(null);

    try {
      // ถ้าเคยสร้างและเก็บใน Supabase Storage แล้ว สามารถใช้ลิงก์เดิมได้
      const cachedUrl = cardUrls[ratio];
      if (cachedUrl) {
        const link = document.createElement('a');
        link.download = `podpai-lung-card-${ratio}.png`;
        link.href = cachedUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
        return;
      }

      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#090D16',
      });

      // อัปโหลดขึ้น Supabase Storage (ชื่อไฟล์แบบสุ่ม) เมื่อต่อ Backend แล้ว
      if (
        isBackendConfigured() &&
        sessionId &&
        simulationResult.risk_result_id
      ) {
        try {
          const stored = await uploadResultCardApi(sessionId, {
            risk_result_id: simulationResult.risk_result_id,
            ratio,
            image_base64: dataUrl,
          });
          setCardUrl(ratio, stored.signed_url);
        } catch {
          // แม้ Storage upload ชั่วคราวล้มเหลว ผู้ใช้ยังดาวน์โหลดไฟล์ PNG บนเครื่องได้ทันที
        }
      }

      const link = document.createElement('a');
      link.download = `podpai-lung-card-${ratio}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setDownloadError(
        'ไม่สามารถบันทึกรูปอัตโนมัติในเบราว์เซอร์นี้ได้ กรุณาแคปหน้าจอการ์ดเพื่อแชร์',
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between px-5 py-5 space-y-5">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setFlowStep('simulation')}
            aria-label="กลับไปหน้าจำลองปอด"
            className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              แชร์ความตระหนักรู้
            </p>
            <h1 className="text-base font-bold text-slate-900">
              ผลลัพธ์ของคุณพร้อมแชร์
            </h1>
          </div>
        </div>

        {/* Ratio Toggle Pills (layoutId smooth transition) */}
        <div className="space-y-2">
          <p className="text-xs text-slate-500">
            เลือกขนาดการ์ดให้เหมาะกับแพลตฟอร์ม
          </p>
          <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 gap-1">
            {(
              [
                { id: '1x1', label: 'IG Feed', sub: '1:1' },
                { id: '9x16', label: 'IG Story', sub: '9:16' },
              ] as const
            ).map((tab) => {
              const active = ratio === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRatio(tab.id)}
                  className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'text-[#4F33D6]' : 'text-slate-600'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ratioTabBg"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 rounded-xl bg-white border border-[#4F33D6]/35 shadow-2xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    <span>{tab.label}</span>
                    <span className="text-[11px] opacity-70">{tab.sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dark Mesh Gradient Result Card (อ้างอิง result-card-1x1.png & 9x16.png) */}
        <div className="flex justify-center">
          <motion.div
            layout
            transition={{ duration: 0.25 }}
            ref={cardRef}
            className={`relative overflow-hidden rounded-[22px] text-white flex flex-col justify-between ${
              ratio === '1x1'
                ? 'w-full aspect-square p-5'
                : 'w-[280px] aspect-[9/16] p-5'
            }`}
            style={{
              backgroundColor: '#090D16',
              backgroundImage: `radial-gradient(circle at 50% 42%, ${theme.primary}30 0%, #0F172A 55%, #090D16 100%)`,
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            {/* Subtle Shimmer Overlay */}
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.06, 0.14, 0.06] }}
              transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(125deg, transparent 25%, rgba(255,255,255,0.22) 50%, transparent 75%)',
              }}
            />

            {/* Card Header */}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Wind className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-300">
                    รายงานสุขภาพปอดจำลอง
                  </p>
                  <p className="text-xs font-bold text-white truncate">
                    {location.display_name}
                  </p>
                </div>
              </div>

              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0"
                style={{
                  backgroundColor: `${theme.primary}25`,
                  color: theme.primary,
                  border: `1px solid ${theme.primary}55`,
                }}
              >
                {theme.shortLabelTh}
              </span>
            </div>

            {/* Card Center Visual + Key Numbers */}
            <div className="relative z-10 flex flex-col items-center text-center my-auto py-1">
              <LungVisual
                riskLevel={risk.risk_level}
                size={ratio === '1x1' ? 112 : 128}
                staticMode
                surface="dark"
              />

              <p className="text-xs text-slate-300 mt-1">รับฝุ่นเทียบเท่าบุหรี่</p>
              <p className="text-4xl font-bold tracking-tight text-white tabular-nums mt-0.5">
                {risk.equivalent_cigarettes.toLocaleString()}{' '}
                <span className="text-sm font-medium text-slate-300">มวน</span>
              </p>

              <div className="w-24 h-px bg-white/12 my-2.5" />

              <p className="text-[11px] text-slate-300">อายุปอดจำลอง</p>
              <p className="text-xl font-bold text-white tabular-nums">
                {risk.simulated_lung_age} ปี
              </p>
            </div>

            {/* Card Footer + Medical Disclaimer */}
            <div
              className={`relative z-10 pt-2.5 border-t border-white/12 ${
                ratio === '1x1'
                  ? 'flex items-end justify-between gap-3'
                  : 'space-y-1.5 text-center'
              }`}
            >
              <div className="shrink-0">
                <p className="text-[10px] font-bold tracking-wider text-slate-200 uppercase">
                  ปอดจำลอง LUNG SIMULATOR
                </p>
              </div>
              <p className="text-[9px] leading-snug text-slate-400">
                {MEDICAL_DISCLAIMER_SHORT_TH}
              </p>
            </div>
          </motion.div>
        </div>

        {inAppBrowser && !downloadError && (
          <div className="rounded-[14px] bg-slate-100 border border-slate-200 px-3.5 py-2 text-[11px] text-slate-600">
            กำลังเปิดผ่าน In-App Browser (เช่น IG/FB/LINE) — หากปุ่มดาวน์โหลดไม่ทำงาน สามารถแคปหน้าจอการ์ดด้านบนหรือเปิดใน Safari/Chrome ได้ครับ
          </div>
        )}

        {downloadError && (
          <div className="rounded-[14px] bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
            {downloadError}
          </div>
        )}
      </div>

      {/* Bottom Actions */}
      <div className="space-y-2.5 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={isDownloading}
            onClick={handleDownloadPng}
            className="w-full h-12 rounded-[14px] bg-[#4F33D6] hover:bg-[#3F29AD] disabled:opacity-70 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            {isDownloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังสร้างรูป...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>บันทึกรูปภาพ (.PNG)</span>
              </>
            )}
          </motion.button>

          <LineConnectCTA onOpenConnect={() => setLineModalOpen(true)} />

          <div className="flex justify-center">
            <ResetAssessmentButton />
          </div>
        </div>

        <MedicalDisclaimer variant="compact" />
      </div>

      <LineConnectModal
        open={lineModalOpen}
        onClose={() => setLineModalOpen(false)}
      />
    </div>
  );
}
