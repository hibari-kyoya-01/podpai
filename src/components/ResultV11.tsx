'use client';

import { toPng } from 'html-to-image';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown, Copy, Download, Loader2, RotateCcw, Share2, Sparkles } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CumulativeBurdenChart } from '@/components/CumulativeBurdenChart';
import { LungMascot } from '@/components/LungMascot';
import { MedicalDisclaimer } from '@/components/MedicalDisclaimer';
import { Pm25CalendarHeatmap } from '@/components/Pm25CalendarHeatmap';
import { resolveDefaultAlertThreshold } from '@/config/alert-thresholds.config';
import { LUNG_MOOD_COPY, LUNG_MOOD_ORDER, pickLungMood, type LungMood } from '@/config/lung-mood.config';
import { createLineLinkApi, isBackendConfigured } from '@/lib/api-client';
import { clampAge, countDailyBands, lastNDays } from '@/lib/exposure-model';
import { buildLineAddFriendUrl, buildLineOaMessageUrl, getLineBotId } from '@/lib/line-oa';
import {
  curveTo78,
  effMultiplier,
  MEDICAL_DISCLAIMER_SHORT_TH,
  MEDICAL_DISCLAIMER_V11_TH,
  relativeRisk,
  vulnerabilityMultiplier,
} from '@/lib/local-calculator';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';
import type { QuestionnaireAnswers } from '@/types/questionnaire';


const POSTER_W = 1080;
const POSTER_H = 1350; // 4:5 พอดี IG/Facebook/LINE ไม่ต้องครอป

/** Action Checklist 3 ข้อ จากสิ่งที่ผู้ใช้ยังขาด (ข้อ LINE เสมอถ้าตั้งค่าบอทไว้) */
function buildActions(a: QuestionnaireAnswers, hasLine: boolean): string[] {
  const gaps: string[] = [];
  if (a.air_purifier !== 'continuous') gaps.push('หาเครื่องฟอกอากาศเข้าห้องนอน แล้วเปิดต่อเนื่องในวันฝุ่นสูง');
  if (a.mask_type !== 'kf94_kn95' && a.mask_type !== 'n95') gaps.push('เปลี่ยนเป็นหน้ากาก N95 หรือ KF94 พกติดกระเป๋าไว้ใช้วันฝุ่นสูง');
  else if (a.mask_fit !== 'tight_checked') gaps.push('ใส่หน้ากากให้แนบหน้าและเช็กรอยรั่วทุกครั้ง');
  if (a.close_window_high_pm !== 'always') gaps.push('วันฝุ่นสูง ปิดหน้าต่างแล้วเปิดแอร์ทุกครั้ง');
  if (a.outdoor_exercise_freq && a.outdoor_exercise_freq !== 'never' && a.exercise_time !== 'indoor') gaps.push('วันฝุ่นสูง ย้ายการออกกำลังกายเข้าในร่ม');
  if (a.indoor_sources.length > 0) gaps.push('ลดควันในบ้าน (บุหรี่ ธูป ทำอาหารควันมาก เผาขยะ) หรือเปิดระบายอากาศ');
  if (a.check_aqi_habit !== 'daily') gaps.push('เช็กค่าฝุ่นก่อนออกจากบ้านทุกเช้า');
  const fallback = ['ดูพยากรณ์ฝุ่นล่วงหน้า 3 วัน แล้ววางแผนออกนอกบ้าน', 'ชวนคนในบ้านดูผลนี้ด้วยกัน'];
  const line = 'แอด LINE รับแจ้งเตือนฝุ่นทุกเช้า 07:00 น.';
  const pool = hasLine ? [...gaps.slice(0, 2), line] : gaps.slice(0, 3);
  return [...pool, ...fallback].slice(0, 3);
}

/** Result Card v1.1: สถิติ Heatmap 365 วัน + RR (ค่าประมาณเชิงเปรียบเทียบ) + กล่องเชื่อม LINE OA */
export function ResultV11({ onEdit }: { onEdit: () => void }) {
  const { simulationResult, exploreAir, answers, location, sessionId, lineLink, setLineLink, resetAssessment } =
    useLungSimulatorStore();
  const cardRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.35);
  const [skin, setSkin] = useState<LungMood | null>(null);
  const reduce = useReducedMotion();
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
  const series = useMemo(() => (exploreAir?.daily_series ?? []).map((d) => ({ date: d.date, pm25: d.pm25_avg })), [exploreAir]);
  const autoMood = pickLungMood(rr.mean, answers);
  const mood = skin ?? autoMood;
  const mc = LUNG_MOOD_COPY[mood];
  const actions = useMemo(() => buildActions(answers, Boolean(getLineBotId())), [answers]);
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

  // ย่อโปสเตอร์ 1080×1350 ให้พอดีจอ (ตอนบันทึกภาพยังใช้ขนาดจริง)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / POSTER_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const renderPoster = () =>
    toPng(cardRef.current as HTMLElement, {
      cacheBust: true, pixelRatio: 1, width: POSTER_W, height: POSTER_H, backgroundColor: mc.tint,
      style: { transform: 'none', transformOrigin: 'top left' },
    });

  const download = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await renderPoster();
      const a = document.createElement('a');
      a.download = 'podpai-result-v1.2-4x5.png';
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
      const dataUrl = await renderPoster();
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

  const pop = reduce ? {} : { initial: { opacity: 0, scale: 0.6, y: 30 }, animate: { opacity: 1, scale: 1, y: 0 }, transition: { type: 'spring' as const, stiffness: 220, damping: 14, delay: 0.15 } };
  const reveal = reduce ? {} : { initial: { opacity: 0, y: 24 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-12%' }, transition: { duration: 0.5 } };
  const toBeat = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  const pct = (n: number) => `${((n / Math.max(1, counts.high + counts.medium + counts.low)) * 100).toFixed(1)}%`;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10">
      {/* จังหวะที่ 1: เปิดม่าน — น้องปอด + RR */}
      <section id="beat-1" className="flex min-h-dvh flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-semibold text-brand-800">ผลของคุณที่ {location?.display_name}</p>
        <motion.div {...pop}><LungMascot mood={autoMood} size={230} /></motion.div>
        <h1 className="text-3xl font-bold" style={{ color: LUNG_MOOD_COPY[autoMood].accent }}>{LUNG_MOOD_COPY[autoMood].name}</h1>
        <p className="max-w-sm text-[15px] leading-relaxed text-slate-700">{LUNG_MOOD_COPY[autoMood].line}</p>
        <div className="mt-2 rounded-3xl px-8 py-4" style={{ background: LUNG_MOOD_COPY[autoMood].tint }}>
          <p className="text-xs text-slate-600">แนวโน้มความเสี่ยงสัมพัทธ์ (ค่าประมาณ เทียบอากาศตามเกณฑ์ WHO 5 µg/m³)</p>
          <p className="text-6xl font-bold tabular-nums" style={{ color: LUNG_MOOD_COPY[autoMood].accent }}>{rr.mean.toFixed(2)}×</p>
          <p className="text-xs text-slate-500">ช่วงความเชื่อมั่น {rr.lower.toFixed(2)}–{rr.upper.toFixed(2)}</p>
        </div>
        <div className="mt-2 max-w-sm"><MedicalDisclaimer variant="compact" /></div>
        <button type="button" onClick={() => toBeat('beat-2')} className="mt-3 flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
          เลื่อนลงดูปฏิทินฝุ่นของคุณ <ChevronDown className="h-4 w-4 podpai-nudge" aria-hidden />
        </button>
      </section>

      {/* จังหวะที่ 2: กระตุกต่อมเอ๊ะ — Heatmap + Wake-up Call + Action Checklist */}
      <section id="beat-2" className="space-y-5 py-10">
        {series.length > 0 && (
          <motion.div {...reveal} className="rounded-3xl bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-1 text-lg font-bold text-slate-900">ปฏิทินฝุ่น 365 วันของคุณ</h2>
            <p className="mb-3 text-sm text-slate-600">ฝุ่นสูง {counts.high} วัน | ปานกลาง {counts.medium} วัน | ฝุ่นน้อย {counts.low} วัน</p>
            <Pm25CalendarHeatmap series={series} />
          </motion.div>
        )}
        <motion.div {...reveal} className="rounded-3xl border-2 border-amber-300 bg-amber-50 p-5 text-amber-950">
          <p className="flex items-center gap-2 font-bold"><Sparkles className="h-5 w-5 text-amber-700" aria-hidden />เฮ้ย ดูปฏิทินฝุ่นข้างบนสิ...</p>
          <p className="mt-2 leading-relaxed">ถ้าเราปล่อยให้ปอดรับฝุ่นสะสมแบบนี้ไปเรื่อยๆ โดยไม่ทำอะไรเลย อีก 10–20 ปีข้างหน้าปอดอาจต้องทำงานหนักเกินจำเป็น เริ่มเปลี่ยนแค่วันละนิดตั้งแต่วันนี้กันเถอะ!</p>
        </motion.div>
        <motion.div {...reveal} className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">3 อย่างที่ทำได้ทันที</h2>
          <ul className="mt-3 space-y-2.5">
            {actions.map((t) => (
              <li key={t} className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3.5">
                <Check className="mt-0.5 h-5 w-5 shrink-0 rounded-full bg-brand-700 p-1 text-white" aria-hidden />
                <span className="text-[15px] leading-snug text-slate-800">{t}</span>
              </li>
            ))}
          </ul>
        </motion.div>
        <motion.div {...reveal} className="rounded-3xl bg-white p-4 shadow-sm sm:p-5">
          <CumulativeBurdenChart points={points} baseLabel="ไลฟ์สไตล์ของคุณ" />
          <div className="mt-3"><MedicalDisclaimer variant="compact" /></div>
        </motion.div>
        <div className="flex justify-center">
          <button type="button" onClick={() => toBeat('beat-3')} className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
            ไปรับโปสเตอร์ของคุณ <ChevronDown className="h-4 w-4 podpai-nudge" aria-hidden />
          </button>
        </div>
      </section>

      {/* จังหวะที่ 3: โปสเตอร์ 4:5 + สกินน้องปอด */}
      <section id="beat-3" className="space-y-5 pt-6">
        <h2 className="text-xl font-bold text-slate-900">โปสเตอร์ของคุณ</h2>
        <div role="group" aria-label="เลือกสกินน้องปอด" className="grid grid-cols-4 gap-2">
          {LUNG_MOOD_ORDER.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mood === m}
              onClick={() => setSkin(m === autoMood ? null : m)}
              className={`flex flex-col items-center rounded-2xl border-2 p-1.5 text-[11px] font-medium leading-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${mood === m ? 'border-brand-700 bg-white shadow-sm' : 'border-transparent bg-slate-100'}`}
            >
              <LungMascot mood={m} size={52} still />
              <span className="mt-1 text-center">{LUNG_MOOD_COPY[m].name}</span>
              {m === autoMood && <span className="mt-0.5 rounded-full bg-brand-700 px-1.5 text-[10px] text-white">แนะนำ</span>}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">สกินแนะนำเลือกจากแนวโน้มความเสี่ยงของคุณ ส่วนสกินอื่นเป็นแค่หน้าตาของโปสเตอร์ ไม่เปลี่ยนค่าที่คำนวณ</p>

        <div ref={wrapRef} className="w-full overflow-hidden rounded-3xl shadow-md" style={{ height: POSTER_H * scale }}>
          <div
            ref={cardRef}
            style={{ width: POSTER_W, height: POSTER_H, transform: `scale(${scale})`, transformOrigin: 'top left', background: mc.tint, color: '#1F2937' }}
            className="flex flex-col items-center px-[72px] pb-[56px] pt-[64px] text-center"
          >
            <div className="flex w-full items-center justify-between">
              <span className="text-[44px] font-bold" style={{ color: mc.accent }}>ปอดภัย</span>
              <span className="text-[34px] font-semibold">{location?.display_name}</span>
            </div>
            <div className="mt-[8px]"><LungMascot mood={mood} size={470} still /></div>
            <p className="text-[84px] font-bold leading-tight" style={{ color: mc.accent }}>{mc.name}</p>
            <p className="mt-[10px] max-w-[880px] text-[38px] leading-snug">{mc.line}</p>
            <div className="mt-[34px] w-full rounded-[40px] bg-white/80 px-[48px] py-[28px]">
              <p className="text-[30px] text-slate-600">แนวโน้มความเสี่ยงสัมพัทธ์ (ค่าประมาณ เทียบเกณฑ์ WHO)</p>
              <p className="text-[132px] font-bold leading-none tabular-nums" style={{ color: mc.accent }}>{rr.mean.toFixed(2)}×</p>
              <div className="mt-[22px] flex h-[26px] w-full overflow-hidden rounded-full">
                <div style={{ width: pct(counts.high), background: '#C53030' }} />
                <div style={{ width: pct(counts.medium), background: '#F6AD55' }} />
                <div style={{ width: pct(counts.low), background: '#63B3ED' }} />
              </div>
              <p className="mt-[12px] text-[28px] text-slate-700">365 วันที่ผ่านมา: ฝุ่นสูง {counts.high} · ปานกลาง {counts.medium} · ฝุ่นน้อย {counts.low} วัน</p>
            </div>
            <p className="mt-auto text-[22px] leading-snug text-slate-600">{MEDICAL_DISCLAIMER_SHORT_TH}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={download} disabled={downloading} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 py-3 font-semibold text-white disabled:opacity-50">
            {downloading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}ดาวน์โหลดโปสเตอร์
          </button>
          <button type="button" onClick={share} disabled={downloading} className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-brand-700 px-4 py-3 font-semibold text-brand-800 disabled:opacity-50">
            <Share2 className="h-5 w-5" />แชร์
          </button>
          <button type="button" onClick={onEdit} className="rounded-2xl border border-slate-300 px-4 py-3 text-slate-700">แก้คำตอบ</button>
        </div>
        {copied && <p className="text-sm text-brand-800" role="status">คัดลอกแล้ว</p>}
        <p className="text-[11px] leading-relaxed text-slate-500">{MEDICAL_DISCLAIMER_V11_TH}</p>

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
      </section>
    </div>
  );
}
