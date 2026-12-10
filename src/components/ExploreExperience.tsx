'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Loader2, PartyPopper, Siren, Wind } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CumulativeBurdenChart, type BurdenBand } from '@/components/CumulativeBurdenChart';
import { LineAddFriendButton } from '@/components/LineAddFriend';
import { LocationCombobox } from '@/components/LocationCombobox';
import { MedicalDisclaimer } from '@/components/MedicalDisclaimer';
import { Pm25CalendarHeatmap } from '@/components/Pm25CalendarHeatmap';
import { compareToday, NATIONAL_AVG_PM25 } from '@/config/comparison.config';
import { THAI_DAILY_STANDARD, WHO_DAILY_GUIDELINE } from '@/config/risk-model-v1.1.config';
import { findNearestThaiLocation } from '@/data/thailand-locations';
import { getAirQualityApi, isBackendConfigured, toFriendlyThaiError, ApiClientError } from '@/lib/api-client';
import { clampAge, curveTo78, lastNDays, type DailyPm25 } from '@/lib/exposure-model';
import {
  findNearestDistrict,
  formatEntryDisplayName,
  loadThaiLocationIndex,
  type ThaiLocationEntry,
} from '@/lib/thai-location-search';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';
import type { AirQualityResult } from '@/types/lung-simulator';

/** ข้อมูลจำลองสำหรับโหมด Preview (ไม่มี backend) — ไม่ใช่ค่าจริง */
function previewAir(lat: number, lng: number): AirQualityResult {
  const base = findNearestThaiLocation(lat, lng).baselinePm25Preview;
  const today = new Date();
  const series = Array.from({ length: 1095 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (1094 - i));
    const season = Math.cos(((d.getMonth() + 0.5 - 1.5) / 12) * 2 * Math.PI); // พีค ก.พ.
    const noise = Math.sin(i * 12.9898) * 6;
    return { date: d.toISOString().slice(0, 10), pm25_avg: Math.max(3, Math.round((base + season * base * 0.7 + noise) * 10) / 10) };
  });
  const latest = series.at(-1)!.pm25_avg;
  return {
    lat_rounded: lat, lng_rounded: lng, avg_pm25_lookback: base, latest_pm25: latest,
    actual_data_days: 1095, requested_days: 1095, is_partial_history: false, is_realtime_fallback: false,
    data_source: 'open_meteo', cache_hit: false, forecast_3d: [],
    forecast_summary: { days: [], peak_pm25_avg: null, peak_pm25_max: null, peak_date: null, trend: 'unknown', advance_alert_recommended: false, alert_threshold_ugm3: 37.5, cache_hit: false },
    daily_series: series,
  };
}

function severityTone(v: number) {
  if (v <= WHO_DAILY_GUIDELINE) return { bg: 'from-sky-100 to-sky-50', text: 'text-sky-800', label: 'ดีตามเกณฑ์ WHO' };
  if (v <= 25) return { bg: 'from-slate-100 to-orange-50', text: 'text-slate-800', label: 'พอใช้' };
  if (v <= THAI_DAILY_STANDARD) return { bg: 'from-orange-200 to-orange-50', text: 'text-orange-900', label: 'ปานกลาง' };
  return { bg: 'from-red-300 to-red-100', text: 'text-red-950', label: 'สูงเกินมาตรฐานไทย' };
}

function useCountUp(target: number, run: boolean) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setV(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1200);
      setV(target * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return v;
}

/** บทของ scrollytelling: ใช้ IntersectionObserver บอกว่าบทไหนอยู่กลางจอ */
function Chapter({ id, onActive, children }: { id: number; onActive: (id: number) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onActive(id), { rootMargin: '-45% 0px -45% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [id, onActive]);
  return (
    <section ref={ref} id={`chapter-${id}`} className="relative min-h-[140vh]">
      <div className="sticky top-0 flex min-h-dvh items-center justify-center px-4 py-10">{children}</div>
    </section>
  );
}


/** ข้อความเกริ่นก่อนแต่ละบท: ประโยคหลักตัวใหญ่ + คำอธิบายสั้นๆ ค่อยตามด้วยข้อมูล */
function LeadIn({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      id={id}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-15%' }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="mx-auto flex min-h-[70dvh] max-w-2xl flex-col justify-center px-6 py-16"
    >
      <h2 className="text-balance text-3xl font-bold leading-tight text-slate-900 sm:text-5xl">{title}</h2>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">{children}</p>
    </motion.div>
  );
}

type MeshLevel = 'idle' | 'good' | 'fair' | 'mid' | 'high';
function meshLevel(v: number): MeshLevel {
  if (!(v > 0)) return 'idle';
  if (v <= WHO_DAILY_GUIDELINE) return 'good';
  if (v <= 25) return 'fair';
  if (v <= THAI_DAILY_STANDARD) return 'mid';
  return 'high';
}
/** โทนสีจางๆ ของฉากหลังตามสภาพอากาศ (ตกลงสี 3 จุดต่อโทน) — ครอสเฟดเมื่อโทนเปลี่ยน */
const MESH: Record<MeshLevel, [string, string, string]> = {
  idle: ['#BBD7FF', '#C9F1E6', '#E3E8FF'],
  good: ['#93C5FD', '#99F6E4', '#DBEAFE'],
  fair: ['#FDE3C2', '#D5DEEA', '#BFDBFE'],
  mid: ['#FDBA74', '#FDE68A', '#FECACA'],
  high: ['#FCA5A5', '#D4D4D8', '#FDBA74'],
};
function AirMesh({ level }: { level: MeshLevel }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
      {(Object.keys(MESH) as MeshLevel[]).map((k) => (
        <div
          key={k}
          className="absolute inset-0 transition-opacity duration-[1400ms]"
          style={{
            opacity: k === level ? 0.65 : 0,
            background: `radial-gradient(60% 50% at 15% 18%, ${MESH[k][0]} 0%, transparent 70%), radial-gradient(55% 60% at 88% 28%, ${MESH[k][1]} 0%, transparent 70%), radial-gradient(70% 55% at 50% 100%, ${MESH[k][2]} 0%, transparent 70%)`,
          }}
        />
      ))}
    </div>
  );
}

/** เทียบ PM2.5 วันนี้กับค่าเฉลี่ยทั่วประเทศและเพดาน WHO แล้วเลือกบทพูดตามอารมณ์ */
function ComparisonNote({ area, pm25 }: { area: string; pm25: number }) {
  if (!(pm25 > 0)) return null;
  const { clean, overWho } = compareToday(pm25, WHO_DAILY_GUIDELINE);
  const x = pm25.toFixed(1);
  return (
    <div
      role="status"
      className={`mt-5 rounded-2xl p-4 text-left ${clean ? 'bg-emerald-50 text-emerald-950' : 'bg-red-50 text-red-950'}`}
    >
      <p className="flex items-center gap-2 font-bold">
        {clean ? <PartyPopper className="h-5 w-5 text-emerald-700" aria-hidden /> : <Siren className="h-5 w-5 text-red-700" aria-hidden />}
        {clean ? 'ว้าว ข่าวดีของคุณ!' : 'เช็กอินวันนี้...'}
      </p>
      <p className="mt-1.5 text-[15px] leading-relaxed">
        {clean
          ? `อากาศที่ ${area} ตอนนี้ (${x} µg/m³) สะอาดกว่าค่าเฉลี่ยทั่วประเทศ (${NATIONAL_AVG_PM25} µg/m³) เลยนะ... แต่เดี๋ยวก่อน ลองเลื่อนลงไปดูภาพรวมทั้งปีกันหน่อยว่าสะอาดแบบนี้ทุกวันจริงไหม?`
          : `อากาศที่ ${area} ตอนนี้ (${x} µg/m³) เข้มกว่าค่าเฉลี่ยทั่วประเทศ (${NATIONAL_AVG_PM25} µg/m³) และเกินเพดาน WHO (${WHO_DAILY_GUIDELINE} µg/m³) ไป ${overWho.toFixed(1)} เท่าแล้วนะ`}
      </p>
    </div>
  );
}

/** ปุ่มแคปซูลลอยด้านล่างจอ ชวนเลื่อนลงไปปูม 365 วัน (หายไปเมื่อเลื่อนพ้นบทที่ 1) */
function ScrollGuide({ visible }: { visible: boolean }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          onClick={() => document.getElementById('lead-2')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })}
          className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
        >
          <span className={`flex items-center gap-2 ${reduce ? '' : 'podpai-nudge'}`}>
            เลื่อนลงเพื่อเปิดปูม 365 วัน <ChevronDown className="h-4 w-4" aria-hidden />
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export function ExploreExperience({ onContinue }: { onContinue: () => void }) {
  const { location, setLocation, exploreAir, setExploreAir, answers, updateAnswers } = useLungSimulatorStore();
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const storyRef = useRef<HTMLDivElement>(null);

  const series: DailyPm25[] = useMemo(
    () => (exploreAir?.daily_series ?? []).map((d) => ({ date: d.date, pm25: d.pm25_avg })),
    [exploreAir],
  );
  const today = exploreAir?.latest_pm25 ?? 0;
  const count = useCountUp(today, active >= 1);
  const tone = severityTone(today);

  const age = clampAge(answers.age);
  const cAmb = exploreAir?.avg_pm25_lookback ?? 0;
  const points = useMemo(() => curveTo78(age, cAmb, 1, 1), [age, cAmb]);
  const band: BurdenBand | undefined = useMemo(() => {
    const yearly: number[] = [];
    const s = lastNDays(series, 1095).filter((d) => d.pm25 !== null);
    for (let end = s.length; end >= 300; end -= 365) {
      const chunk = s.slice(Math.max(0, end - 365), end);
      yearly.push(chunk.reduce((a, d) => a + (d.pm25 ?? 0), 0) / chunk.length);
    }
    if (yearly.length < 2) return undefined;
    const lo = Math.min(...yearly);
    const hi = Math.max(...yearly);
    return { low: points.map((_, i) => lo * (i + 1)), high: points.map((_, i) => hi * (i + 1)) };
  }, [series, points]);

  // เลื่อนไปบทถัดไปหลัง exploreAir render แล้วเท่านั้น (storyRef ยังเป็น null ใน rAF แรกได้)
  const scrollPending = useRef(false);
  const exploreSeq = useRef(0); // เลือกพื้นที่ใหม่ระหว่างรอ → ผลของคำขอเก่าที่ตามมาทีหลังต้องไม่เขียนทับ
  useEffect(() => {
    if (!scrollPending.current || !exploreAir) return;
    scrollPending.current = false;
    storyRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [exploreAir]);

  const pickEntry = (entry: ThaiLocationEntry, source: 'manual' | 'geolocation' = 'manual', lat?: number, lng?: number) => {
    setError(null);
    const loc = {
      lat: lat ?? entry.lat, lng: lng ?? entry.lng,
      district_name: entry.districtLabel, province_name: entry.province,
      display_name: formatEntryDisplayName(entry), source,
    };
    setLocation(loc);
    void explore(loc); // เลือกพื้นที่แล้วไปต่อทันที ไม่ต้องหาปุ่มที่สองบนจอมือถือ
  };

  const useGps = () => {
    if (!navigator.geolocation) { setError('อุปกรณ์นี้ไม่รองรับการระบุตำแหน่ง กรุณาพิมพ์ค้นหาพื้นที่'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const idx = await loadThaiLocationIndex();
          const near = findNearestDistrict(idx, coords.latitude, coords.longitude);
          if (near) pickEntry(near, 'geolocation', coords.latitude, coords.longitude);
        } catch { setError('ระบุชื่อพื้นที่จากตำแหน่งไม่ได้ กรุณาพิมพ์ค้นหา'); }
        setLocating(false);
      },
      () => { setLocating(false); setError('เข้าถึงตำแหน่งไม่ได้ กรุณาพิมพ์ค้นหาพื้นที่'); },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  const explore = async (loc: { lat: number; lng: number } | null = location) => {
    if (!loc) { setError('กรุณาเลือกพื้นที่ก่อน'); return; }
    const seq = ++exploreSeq.current;
    setLoading(true);
    setError(null);
    try {
      const air = isBackendConfigured()
        ? (await getAirQualityApi(loc.lat, loc.lng)).air_quality
        : previewAir(loc.lat, loc.lng);
      if (seq !== exploreSeq.current) return;
      scrollPending.current = true;
      setExploreAir(air);
    } catch (err) {
      if (seq !== exploreSeq.current) return;
      setError(err instanceof ApiClientError ? toFriendlyThaiError(err.code, err.message) : 'ดึงข้อมูลฝุ่นไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      if (seq === exploreSeq.current) setLoading(false);
    }
  };

  const counts = useMemo(() => {
    const last = lastNDays(series, 365);
    return {
      high: last.filter((d) => (d.pm25 ?? 0) > 37.5).length,
      medium: last.filter((d) => (d.pm25 ?? 0) > 25 && (d.pm25 ?? 0) <= 37.5).length,
      low: last.filter((d) => d.pm25 !== null && d.pm25 <= 25).length,
    };
  }, [series]);

  return (
    <div className="w-full">
      {/* Step 1: Landing — Editorial Hero + Atmospheric Mesh ที่เปลี่ยนโทนตามอากาศ */}
      <section className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-7 overflow-hidden px-5 py-14 text-center">
        <AirMesh level={meshLevel(today)} />
        <div className="flex items-center gap-2 text-brand-700"><Wind className="h-6 w-6" aria-hidden /><span className="text-xl font-bold">ปอดภัย</span></div>
        <h1 className="max-w-3xl text-balance text-4xl font-bold leading-[1.15] text-slate-900 sm:text-6xl">อากาศที่คุณหายใจทุกวัน สะสมเป็นภาระของปอดแค่ไหน</h1>
        <p className="max-w-xl text-lg leading-relaxed text-slate-600">ดูค่าฝุ่น PM2.5 ย้อนหลัง 1 ปีของพื้นที่คุณ แล้วลองปรับไลฟ์สไตล์เพื่อดูแนวโน้มความเสี่ยงที่เปลี่ยนไป</p>
        <div className="w-full max-w-xl">
          <LocationCombobox variant="pill" onSelect={(e) => pickEntry(e)} onUseCurrentLocation={useGps} isLocating={locating} />
          {location && <p className="mt-4 text-[15px] text-slate-700">พื้นที่ที่เลือก: <b>{location.display_name}</b></p>}
          {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
          <button
            type="button"
            onClick={() => void explore()}
            disabled={loading || !location}
            className="mx-auto mt-5 flex min-h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-brand-700 px-6 text-base font-semibold text-white shadow-lg shadow-brand-700/25 transition hover:bg-brand-800 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            {loading && <Loader2 className="h-5 w-5 animate-spin" />}
            สำรวจอากาศในพื้นที่ของคุณ
          </button>
        </div>
        <LineAddFriendButton />
      </section>

      {/* Step 2: Scrollytelling */}
      {exploreAir && (
        <div ref={storyRef}>
          <LeadIn id="lead-1" title="เราหายใจประมาณ 20,000 ครั้งต่อวัน">
            ทุกครั้งที่หายใจเข้า อากาศรอบตัวคือสิ่งที่ปอดได้รับ แล้วอากาศที่คุณหายใจอยู่ตอนนี้ในพื้นที่ของคุณเป็นอย่างไร ลองดูตัวเลขจริงกัน
          </LeadIn>
          <Chapter id={1} onActive={setActive}>
            <div className={`w-full max-w-2xl rounded-3xl bg-gradient-to-b ${tone.bg} p-8 text-center transition-colors duration-700`}>
              <p className="text-sm text-slate-600">PM2.5 วันนี้ที่ {location?.display_name}</p>
              <p className={`my-3 text-7xl font-bold tabular-nums ${tone.text}`}>{count.toFixed(1)}</p>
              <p className="text-sm text-slate-700">µg/m³ · {tone.label}</p>
              <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-white/70 p-3">เกณฑ์ WHO รายวัน<br /><b>{WHO_DAILY_GUIDELINE}</b> µg/m³ · {today > 0 ? `${(today / WHO_DAILY_GUIDELINE).toFixed(1)} เท่า` : '—'}</div>
                <div className="rounded-xl bg-white/70 p-3">มาตรฐานไทยรายวัน<br /><b>{THAI_DAILY_STANDARD}</b> µg/m³ · {today > 0 ? `${(today / THAI_DAILY_STANDARD).toFixed(1)} เท่า` : '—'}</div>
              </div>
              <ComparisonNote area={location?.display_name ?? 'พื้นที่ของคุณ'} pm25={today} />
              <div className="mt-4"><MedicalDisclaimer variant="compact" /></div>
            </div>
          </Chapter>

          <LeadIn id="lead-2" title="ตัวเลขวันนี้บอกได้แค่วันเดียว">
            แต่ปอดของเราอยู่กับอากาศทุกวัน ไม่ใช่แค่วันนี้ ปฏิทินถัดไปคือ 365 วันที่ผ่านมา แต่ละช่องคือหนึ่งวัน ยิ่งเข้มยิ่งฝุ่นแรง
          </LeadIn>
          <Chapter id={2} onActive={setActive}>
            <div className="w-full max-w-4xl">
              <h2 className="mb-1 text-2xl font-bold text-slate-900">365 วันที่ผ่านมา</h2>
              <p className="mb-4 text-slate-600">ฝุ่นสูง {counts.high} วัน | ปานกลาง {counts.medium} วัน | ฝุ่นน้อย {counts.low} วัน</p>
              <Pm25CalendarHeatmap series={series} />
              <div className="mt-3"><MedicalDisclaimer variant="compact" /></div>
            </div>
          </Chapter>

          <LeadIn id="lead-3" title="ฝุ่นรายวันค่อยๆ สะสมตามอายุ">
            ถ้าอยู่ในอากาศแบบนี้ไปเรื่อยๆ ภาระฝุ่นจะก่อตัวทีละนิดจนถึงวัยสูงอายุ ลองใส่อายุของคุณแล้วดูว่าเส้นนี้พาไปถึงไหน
          </LeadIn>
          <Chapter id={3} onActive={setActive}>
            <div className="w-full max-w-3xl rounded-3xl bg-white p-5 shadow-sm sm:p-8">
              <h2 className="text-2xl font-bold text-slate-900">ภาระฝุ่นสะสมจนถึงอายุ 78 ปี</h2>
              <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
                อายุของคุณตอนนี้
                <input
                  type="number" inputMode="numeric" min={5} max={77}
                  value={answers.age ?? ''}
                  placeholder="30"
                  onChange={(e) => updateAnswers({ age: e.target.value === '' ? null : Number(e.target.value) })}
                  className="w-20 rounded-lg border border-slate-300 px-2 py-1"
                />
                ปี
              </label>
              <div className="mt-4"><CumulativeBurdenChart points={points} band={band} /></div>
              <p className="mt-4 text-slate-700">
                ตัวเลขนี้คือค่าเฉลี่ยของพื้นที่ (ประมาณ {cAmb.toFixed(1)} µg/m³) โดยยังไม่รวมพฤติกรรมของคุณ มาดูกันว่าไลฟ์สไตล์ของคุณทำให้ปอดเสี่ยงมากหรือน้อยกว่านี้แค่ไหน
              </p>
              <button type="button" onClick={onContinue} className="mt-5 w-full rounded-2xl bg-brand-700 px-5 py-4 font-semibold text-white">
                ตอบคำถามไลฟ์สไตล์ของคุณ
              </button>
              <div className="mt-4"><MedicalDisclaimer /></div>
            </div>
          </Chapter>
          <ScrollGuide visible={active === 1} />
        </div>
      )}
    </div>
  );
}
