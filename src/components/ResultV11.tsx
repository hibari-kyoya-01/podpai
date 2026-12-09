'use client';

import { toPng } from 'html-to-image';
import { Check, Copy, Download, Loader2, RotateCcw, Share2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CumulativeBurdenChart } from '@/components/CumulativeBurdenChart';
import { resolveDefaultAlertThreshold } from '@/config/alert-thresholds.config';
import { createLineLinkApi, isBackendConfigured, uploadResultCardApi } from '@/lib/api-client';
import { clampAge, countDailyBands, lastNDays } from '@/lib/exposure-model';
import { buildLineAddFriendUrl, buildLineOaMessageUrl, getLineBotId } from '@/lib/line-oa';
import {
  curveTo78,
  effMultiplier,
  MEDICAL_DISCLAIMER_V11_TH,
  relativeRisk,
  vulnerabilityMultiplier,
} from '@/lib/local-calculator';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';

/** Result Card v1.1: สถิติ Heatmap 365 วัน + RR (ค่าประมาณเชิงเปรียบเทียบ) + กล่องเชื่อม LINE OA */
export function ResultV11({ onEdit }: { onEdit: () => void }) {
  const { simulationResult, exploreAir, answers, location, sessionId, lineLink, setLineLink, resetAssessment } =
    useLungSimulatorStore();
  const cardRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lineError, setLineError] = useState<string | null>(null);

  const cAmb = exploreAir?.avg_pm25_lookback ?? simulationResult?.air_quality.avg_pm25_lookback ?? 0;
  const kV = vulnerabilityMultiplier(answers);
  const M = effMultiplier(answers);
  const rr = relativeRisk(cAmb, M, kV);
  const points = useMemo(() => curveTo78(clampAge(answers.age), cAmb, M, kV), [answers.age, cAmb, M, kV]);
  const counts = useMemo(
    () => countDailyBands(lastNDays((exploreAir?.daily_series ?? []).map((d) => ({ date: d.date, pm25: d.pm25_avg })), 365)),
    [exploreAir],
  );
  const riskLevel = simulationResult?.risk.risk_level;
  const threshold = resolveDefaultAlertThreshold(riskLevel);
  const botId = getLineBotId();

  // สร้างรหัสเชื่อม LINE อัตโนมัติครั้งเดียว (threshold ตามระดับความเสี่ยง)
  useEffect(() => {
    if (!isBackendConfigured() || !sessionId || lineLink) return;
    createLineLinkApi(sessionId, threshold, riskLevel)
      .then((d) => setLineLink({ link_code: d.link_code, deep_link_url: d.deep_link_url, expires_at: d.code_expires_at, alert_pm25_threshold: d.alert_pm25_threshold }))
      .catch(() => setLineError('สร้างรหัสเชื่อม LINE ไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง'));
  }, [sessionId, lineLink, threshold, riskLevel, setLineLink]);

  const download = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: '#ffffff' });
      if (isBackendConfigured() && sessionId && simulationResult?.risk_result_id) {
        uploadResultCardApi(sessionId, { risk_result_id: simulationResult.risk_result_id, ratio: '1x1', image_base64: dataUrl }).catch(() => undefined);
      }
      const a = document.createElement('a');
      a.download = 'podpai-result-v1.1.png';
      a.href = dataUrl;
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  const share = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(cardRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: '#ffffff' });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], 'podpai-result.png', { type: 'image/png' });
      const text = 'ลองดูแนวโน้มความเสี่ยงจากฝุ่น PM2.5 ในพื้นที่ของคุณที่ ปอดภัย';
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, url: window.location.origin });
      } else if (navigator.share) {
        await navigator.share({ text, url: window.location.origin });
      } else {
        await navigator.clipboard.writeText(`${text} ${window.location.origin}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // ผู้ใช้กดยกเลิกการแชร์ หรือเบราว์เซอร์ไม่รองรับ
    } finally {
      setDownloading(false);
    }
  };

  const linkText = lineLink ? `LINK:${lineLink.link_code}` : null;
  const copy = async () => {
    if (!linkText) return;
    try { await navigator.clipboard.writeText(linkText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div ref={cardRef} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6">
        <p className="text-sm font-semibold text-teal-700">ปอดภัย · สรุปผลของคุณ</p>
        <h1 className="text-2xl font-bold text-slate-900">{location?.display_name}</h1>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">ฝุ่นสูง {counts.high} วัน</span>
          <span className="rounded-full bg-orange-100 px-3 py-1 text-orange-800">ปานกลาง {counts.medium} วัน</span>
          <span className="rounded-full bg-sky-100 px-3 py-1 text-sky-800">ฝุ่นน้อย {counts.low} วัน</span>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">ใน 365 วันที่ผ่านมา</span>
        </div>
        <div className="rounded-2xl bg-orange-50 p-4">
          <p className="text-sm text-slate-600">แนวโน้มความเสี่ยงสัมพัทธ์ (ค่าประมาณ เทียบอากาศตามเกณฑ์ WHO 5 µg/m³)</p>
          <p className="text-4xl font-bold tabular-nums text-orange-700">{rr.mean.toFixed(2)}×</p>
          <p className="text-xs text-slate-500">ช่วงความเชื่อมั่น {rr.lower.toFixed(2)}–{rr.upper.toFixed(2)} · ฝุ่นที่หายใจจริงโดยประมาณ {rr.effectivePm25} µg/m³</p>
        </div>
        <CumulativeBurdenChart points={points} baseLabel="ไลฟ์สไตล์ของคุณ" />
        <p className="text-[11px] leading-relaxed text-slate-500">{MEDICAL_DISCLAIMER_V11_TH}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={download} disabled={downloading} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-50">
          {downloading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}ดาวน์โหลดการ์ด
        </button>
        <button type="button" onClick={share} disabled={downloading} className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-teal-700 px-4 py-3 font-semibold text-teal-800 disabled:opacity-50">
          <Share2 className="h-5 w-5" />แชร์
        </button>
        <button type="button" onClick={onEdit} className="rounded-2xl border border-slate-300 px-4 py-3 text-slate-700">แก้คำตอบ</button>
      </div>

      {botId && (
        <section className="space-y-3 rounded-3xl border border-green-200 bg-green-50 p-6">
          <h2 className="text-lg font-bold text-slate-900">รับแจ้งเตือนฝุ่นทาง LINE</h2>
          <p className="text-sm text-slate-700">ระบบจะแจ้งเตือนเมื่อพยากรณ์ PM2.5 ในพื้นที่ของคุณเกิน <b>{lineLink?.alert_pm25_threshold ?? threshold} µg/m³</b> (ตั้งตามระดับความเสี่ยงของคุณ)</p>
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="rounded-2xl bg-white p-2.5"><QRCodeSVG value={buildLineAddFriendUrl(botId)} size={140} marginSize={0} title="QR เพิ่มเพื่อน LINE OA" /></div>
            <div className="w-full space-y-2">
              <p className="text-sm text-slate-700">1. เพิ่มเพื่อน {botId}</p>
              <a href={buildLineAddFriendUrl(botId)} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-[#06C755] px-4 py-2.5 text-center font-semibold text-white">เพิ่มเพื่อน LINE OA</a>
              <p className="text-sm text-slate-700">2. ส่งรหัสนี้ในแชต (ใช้ได้ 15 นาที)</p>
              {linkText ? (
                <div className="flex gap-2">
                  <button type="button" onClick={copy} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900">
                    {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}{linkText}
                  </button>
                  <a href={buildLineOaMessageUrl(botId, linkText)} className="rounded-xl bg-white px-3 py-2 text-sm text-green-800 underline">ส่งใน LINE</a>
                </div>
              ) : (
                <p className="text-sm text-slate-500">{lineError ?? (isBackendConfigured() ? 'กำลังสร้างรหัส…' : 'ต้องเชื่อมต่อระบบก่อนจึงจะสร้างรหัสได้')}</p>
              )}
            </div>
          </div>
        </section>
      )}

      <button type="button" onClick={resetAssessment} className="mx-auto flex items-center gap-1 text-sm text-slate-500"><RotateCcw className="h-4 w-4" />เริ่มใหม่และล้างข้อมูลในเครื่อง</button>
    </div>
  );
}
