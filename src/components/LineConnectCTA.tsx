'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { LineOaQrCode } from '@/components/LineAddFriend';
import { MedicalDisclaimer } from '@/components/MedicalDisclaimer';
import {
  resolveDefaultAlertThreshold,
  type AllowedAlertThreshold,
} from '@/config/alert-thresholds.config';
import type { RiskLevel } from '@/config/risk-levels.config';
import {
  ApiClientError,
  createLineLinkApi,
  isBackendConfigured,
  toFriendlyThaiError,
} from '@/lib/api-client';
import {
  buildLineAddFriendUrl,
  buildLineOaMessageUrl,
  getLineBotId,
} from '@/lib/line-oa';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

interface LineConnectModalProps {
  open: boolean;
  onClose: () => void;
}

type AllowedThreshold = AllowedAlertThreshold;

const THRESHOLD_PRESETS: { value: AllowedThreshold; label: string }[] = [
  { value: 25, label: 'ไวต่อฝุ่น / กลุ่มเสี่ยงสูง (25 µg/m³)' },
  { value: 37.5, label: 'มาตรฐานไทย (37.5 µg/m³)' },
  { value: 50, label: 'เริ่มมีผลกระทบ (50 µg/m³)' },
];

function getRecommendedThreshold(riskLevel?: RiskLevel): AllowedThreshold {
  return resolveDefaultAlertThreshold(riskLevel);
}

export function LineConnectCTA({
  onOpenConnect,
  variant = 'outline',
}: {
  onOpenConnect: () => void;
  variant?: 'outline' | 'solid';
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={onOpenConnect}
      className={
        variant === 'solid'
          ? 'w-full h-12 rounded-[14px] bg-[#06C755] hover:bg-[#05B34C] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer'
          : 'w-full h-12 rounded-[14px] bg-[#ECFDF5] border border-[#06C755]/35 hover:bg-[#D1FAE5]/70 text-[#065F46] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer'
      }
    >
      <span className="w-5 h-5 rounded-md bg-[#06C755] text-white text-[9px] font-bold flex items-center justify-center">
        LINE
      </span>
      <span>รับแจ้งเตือนค่าฝุ่นเฉพาะบุคคลผ่าน LINE</span>
    </motion.button>
  );
}

export function LineConnectModal({ open, onClose }: LineConnectModalProps) {
  const { sessionId, simulationResult, lineLink, setLineLink } =
    useLungSimulatorStore();
  const riskLevel = simulationResult?.risk.risk_level;
  const recommendedThreshold = getRecommendedThreshold(riskLevel);
  const [threshold, setThreshold] = useState<AllowedThreshold>(recommendedThreshold);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const botId = getLineBotId();
  const addFriendUrl = botId ? buildLineAddFriendUrl(botId) : null;

  // รหัส LINK ถูกบันทึกใน store (auto-save ลง localStorage) จึงไม่หายเมื่อกด F5 จนกว่าจะหมดอายุ 15 นาที
  const isLinkExpired =
    !!lineLink && new Date(lineLink.expires_at).getTime() <= now;
  const linkCode = lineLink && !isLinkExpired ? lineLink.link_code : null;
  const oaMessageUrl =
    linkCode && botId
      ? buildLineOaMessageUrl(botId, `LINK:${linkCode}`)
      : (lineLink?.deep_link_url ?? null);

  useEffect(() => {
    setThreshold(
      (lineLink?.alert_pm25_threshold as AllowedThreshold | undefined) ??
        getRecommendedThreshold(riskLevel),
    );
  }, [riskLevel, open, lineLink?.alert_pm25_threshold]);

  useEffect(() => {
    if (!open || !lineLink) return;
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [open, lineLink]);

  useEffect(() => {
    if (isLinkExpired) setLineLink(null);
  }, [isLinkExpired, setLineLink]);

  const handleGenerateCode = async () => {
    setError(null);
    setIsGenerating(true);

    if (isBackendConfigured() && sessionId) {
      try {
        const data = await createLineLinkApi(sessionId, threshold, riskLevel);
        setNow(Date.now());
        setLineLink({
          link_code: data.link_code,
          deep_link_url: data.deep_link_url,
          expires_at: data.code_expires_at,
          alert_pm25_threshold: data.alert_pm25_threshold,
        });
        setIsGenerating(false);
        return;
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? toFriendlyThaiError(err.code, err.message)
            : 'เกิดข้อผิดพลาดในการเชื่อมต่อ',
        );
        setIsGenerating(false);
        return;
      }
    }

    // Preview fallback code ในขั้นที่ 3 เมื่อยังไม่ได้ต่อ Supabase production
    await new Promise((r) => setTimeout(r, 350));
    const randomCode = Math.random()
      .toString(36)
      .substring(2, 10)
      .toUpperCase();
    setNow(Date.now());
    setLineLink({
      link_code: randomCode,
      deep_link_url: null,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      alert_pm25_threshold: threshold,
    });
    setIsGenerating(false);
  };

  const handleCopyCode = async () => {
    if (!linkCode || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(`LINK:${linkCode}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="w-full max-w-[430px] bg-white rounded-t-[24px] sm:rounded-[20px] p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#06C755]/15 text-[#06C755] flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    แจ้งเตือนฝุ่นล่วงหน้าผ่าน LINE OA
                  </h3>
                  <p className="text-xs text-slate-500">
                    เตือนทุกเช้า 07:00 น. พร้อมแนวโน้ม 3 วันล่วงหน้า
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่างเชื่อมต่อ LINE"
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {simulationResult && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-600">
                พื้นที่ติดตาม:{' '}
                <span className="font-semibold text-slate-900">
                  {simulationResult.location.display_name}
                </span>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                เลือกระดับค่าฝุ่น PM2.5 ที่ต้องการให้แจ้งเตือน
              </p>
              <div className="grid grid-cols-1 gap-2">
                {THRESHOLD_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setThreshold(preset.value)}
                    className={`rounded-[14px] border px-3.5 py-2.5 text-left text-xs font-medium flex items-center justify-between cursor-pointer transition-colors ${
                      threshold === preset.value
                        ? 'border-[#06C755] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <span>
                      {preset.label}
                      {preset.value === recommendedThreshold && (
                        <span className="ml-1.5 text-[10px] font-bold text-[#0F766E]">
                          (แนะนำ)
                        </span>
                      )}
                    </span>
                    {threshold === preset.value && (
                      <Check className="w-4 h-4 text-[#06C755]" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="rounded-[14px] bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {!linkCode ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={isGenerating}
                onClick={handleGenerateCode}
                className="w-full h-12 rounded-[14px] bg-[#06C755] hover:bg-[#05B34C] disabled:opacity-70 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังสร้างรหัสเชื่อมต่อ...</span>
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-4 h-4" />
                    <span>สร้างลิงก์เชื่อมต่อ LINE OA</span>
                  </>
                )}
              </motion.button>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2">
                  <p className="text-xs text-emerald-900 font-medium">
                    รหัสเชื่อมต่อของคุณ (ใช้ได้ภายใน 15 นาที):
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-emerald-200">
                    <code className="text-sm font-bold tracking-wider text-slate-900 tabular-nums">
                      LINK:{linkCode}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>คัดลอกแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>คัดลอก</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {addFriendUrl ? (
                  <div className="rounded-2xl border border-slate-200 p-3.5 space-y-3">
                    <p className="text-xs font-semibold text-slate-800">
                      ขั้นตอนเชื่อมต่อ (ใช้เวลาไม่ถึง 1 นาที)
                    </p>
                    <ol className="text-xs text-slate-600 space-y-1 list-decimal pl-4">
                      <li>แอดเพื่อน LINE OA ปอดภัย (สแกน QR หรือกดปุ่มด้านล่าง)</li>
                      <li>คัดลอกรหัส LINK ด้านบน แล้วส่งในแชทกับปอดภัย</li>
                    </ol>
                    <div className="hidden sm:flex justify-center">
                      <LineOaQrCode size={150} />
                    </div>
                    <p className="hidden sm:block text-[11px] text-slate-500 text-center">
                      ใช้คอมพิวเตอร์อยู่? ยกมือถือสแกน QR นี้เพื่อแอดเพื่อนได้ทันที
                    </p>
                    <a
                      href={addFriendUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-12 rounded-[14px] bg-[#06C755] hover:bg-[#05B34C] text-white font-semibold text-sm flex items-center justify-center gap-2"
                    >
                      <span>แอดไลน์ปอดภัย (LINE OA)</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    {oaMessageUrl && (
                      <a
                        href={oaMessageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sm:hidden w-full h-10 rounded-[14px] border border-[#06C755]/40 text-[#065F46] font-medium text-xs flex items-center justify-center gap-1.5"
                      >
                        <span>เป็นเพื่อนแล้ว? เปิดแชทพร้อมรหัสทันที</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                    ยังไม่ได้ตั้งค่า LINE OA (NEXT_PUBLIC_LINE_BOT_ID) จึงยังแสดง QR/ลิงก์เพิ่มเพื่อนไม่ได้
                    กรุณาคัดลอกรหัสแล้วส่งในแชท LINE OA ปอดภัย
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setLineLink(null)}
                  className="w-full py-1.5 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  สร้างรหัสใหม่ / เปลี่ยนเกณฑ์แจ้งเตือน
                </button>
              </div>
            )}

            <MedicalDisclaimer variant="compact" />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
