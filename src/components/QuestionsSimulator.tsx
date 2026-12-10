'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Bike, BusFront, Briefcase, Building2, Car, Check, Clock, DoorClosed, Dumbbell, Fan, Flame, Footprints,
  Gauge, Hammer, Home, Info, Loader2, MessageCircle, Shield, ShieldCheck, Sun, Timer, TrainFront, Users, type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CumulativeBurdenChart } from '@/components/CumulativeBurdenChart';
import { childrenToClear, isQuestionVisible } from '@/data/question-branching';
import { CARD_REACTIONS } from '@/data/question-reactions';
import { QUESTION_GROUPS, type QuestionDef, type QuestionGroup } from '@/data/questionnaire-v1.1';
import {
  curveTo78,
  effMultiplier,
  MEDICAL_DISCLAIMER_V11_TH,
  relativeRisk,
  vulnerabilityMultiplier,
} from '@/lib/local-calculator';
import { rrHeadline, rrPercentRange, RR_BASELINE_NOTE } from '@/lib/rr-format';
import { clampAge, type RelativeRisk } from '@/lib/exposure-model';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';
import type { QuestionnaireAnswers } from '@/types/questionnaire';

/** แถบ RR พร้อมช่วง CI (1.06–1.095 ต่อ 10 µg/m³) */
function RrBar({ label, rr, color }: { label: string; rr: RelativeRisk; color: string }) {
  const max = 2;
  const pct = (v: number) => `${Math.min(100, ((v - 1) / (max - 1)) * 100)}%`;
  return (
    <div>
      <div className="text-sm">
        <span className="block text-slate-600">{label}</span>
        <span className="block text-xl font-bold tabular-nums" style={{ color }}>{rrHeadline(rr.mean)}</span>
      </div>
      <div className="relative mt-1 h-2.5 rounded-full bg-slate-100">
        <div className="absolute h-full rounded-full opacity-30" style={{ left: pct(rr.lower), right: `calc(100% - ${pct(rr.upper)})`, background: color }} />
        <div className="absolute -top-0.5 h-3.5 w-1 rounded" style={{ left: pct(rr.mean), background: color }} />
      </div>
      <p className="mt-0.5 text-[11px] text-slate-500">ช่วงค่าประมาณที่เป็นไปได้ {rr.lower.toFixed(2)}–{rr.upper.toFixed(2)} เท่า ({rrPercentRange(rr.lower, rr.upper)}) · ฝุ่นที่หายใจจริงโดยประมาณ {rr.effectivePm25} µg/m³</p>
    </div>
  );
}


/** ไอคอนประจำข้อ (ใช้ซ้ำกับทุกตัวเลือกของข้อนั้น) */
/** ไอคอนรายตัวเลือก (ใช้เมื่อแต่ละตัวเลือกควรต่างกัน เช่น ยานพาหนะ) ถ้าไม่มีจะใช้ไอคอนของคำถาม */
const OPTION_ICONS: Record<string, LucideIcon> = {
  'commute_mode:wfh': Home,
  'commute_mode:car_closed_ac': Car,
  'commute_mode:bts_mrt': TrainFront,
  'commute_mode:bus_songthaew': BusFront,
  'commute_mode:motorcycle': Bike,
  'commute_mode:walk_bike': Footprints,
};

const ICONS: Record<string, LucideIcon> = {
  outdoor_duration: Sun, primary_environment: Building2, commute_mode: Bike, commute_duration: Timer,
  residence_enclosure: Home, workplace_type: Briefcase, close_window_high_pm: DoorClosed,
  outdoor_exercise_freq: Dumbbell, exercise_type: Footprints, exercise_time: Clock, work_exertion: Hammer,
  mask_type: ShieldCheck, mask_fit: Shield, air_purifier: Fan, check_aqi_habit: Gauge,
  is_vulnerable: Users, indoor_sources: Flame,
};

type Step = { kind: 'age' } | { kind: 'q'; q: QuestionDef; group: QuestionGroup };

/** หนึ่งข้อต่อหนึ่งหน้า: แถวตัวเลือกใหญ่ กดแล้วมีข้อความตอบกลับทันที */
function QuestionStep({ q }: { q: QuestionDef }) {
  const { answers, updateAnswers, simToggles, setSimToggle } = useLungSimulatorStore();
  const [lastPicked, setLastPicked] = useState<string | null>(null); // ใช้กับข้อเลือกได้หลายข้อ
  const value = answers[q.key];
  const Icon = ICONS[q.key] ?? Info;
  const isOn = (v: string | boolean) =>
    q.multi ? (value as string[]).includes(v as string) : value === v;
  const pick = (v: string | boolean) => {
    let patch: Record<string, unknown>;
    if (q.multi) {
      const cur = value as string[];
      const adding = !cur.includes(v as string);
      patch = { [q.key]: adding ? [...cur, v] : cur.filter((x) => x !== v) };
      setLastPicked(adding ? String(v) : null);
    } else {
      patch = { [q.key]: value === v ? null : v };
    }
    // ข้อแม่เปลี่ยนจนข้อลูกถูกซ่อน → ล้างคำตอบข้อลูกเพื่อไม่ให้ค่าค้างไปกระทบผล
    for (const k of childrenToClear({ ...answers, ...patch })) {
      if (answers[k] !== null) patch[k] = null;
    }
    updateAnswers(patch as Partial<QuestionnaireAnswers>);
  };
  const reactionKey = q.multi ? lastPicked : value === null ? null : String(value);
  const reaction = reactionKey ? CARD_REACTIONS[`${q.key}:${reactionKey}`] : undefined;
  const reduce = useReducedMotion();

  return (
    <div>
      <div role={q.multi ? 'group' : 'radiogroup'} aria-label={q.title} className="space-y-2.5">
        {q.options.map((o) => {
          const on = isOn(o.value);
          const OptIcon = OPTION_ICONS[`${q.key}:${String(o.value)}`] ?? Icon;
          return (
            <button
              key={String(o.value)}
              type="button"
              role={q.multi ? 'checkbox' : 'radio'}
              aria-checked={on}
              onClick={() => pick(o.value)}
              className={`flex min-h-16 w-full items-center gap-3.5 rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${on ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-200'}`}
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500'}`}><OptIcon className="h-5 w-5" aria-hidden /></span>
              <span className="flex-1 text-base font-medium leading-snug text-slate-900">{o.label}</span>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300'}`}>{on && <Check className="h-3.5 w-3.5" aria-hidden />}</span>
            </button>
          );
        })}
      </div>
      <AnimatePresence initial={false} mode="wait">
        {reaction && (
          <motion.div
            key={`${reactionKey}`}
            role="status"
            initial={reduce ? false : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 px-3.5 py-3 text-sm text-amber-950"
          >
            <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
            <p>{reaction}</p>
          </motion.div>
        )}
      </AnimatePresence>
      {q.feedbackCopy && value !== null && (
        <div className="mt-3 flex gap-2 rounded-xl bg-sky-50 p-3 text-sm text-sky-900" role="status">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{q.feedbackCopy}</p>
        </div>
      )}
      {q.toggleTo !== undefined && (
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-brand-800">
          <input
            type="checkbox"
            checked={Boolean(simToggles[q.key])}
            onChange={(e) => setSimToggle(q.key, e.target.checked)}
            className="h-4 w-4 accent-brand-700"
          />
          จำลอง: {q.toggleLabel}
        </label>
      )}
    </div>
  );
}

export function QuestionsSimulator({ onBack }: { onBack: () => void }) {
  const { answers, updateAnswers, simToggles, exploreAir, location, runSimulation, errorMessage, isSubmitting, setFlowStep } =
    useLungSimulatorStore();
  const [saving, setSaving] = useState(false);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const reduce = useReducedMotion();

  // ลำดับหน้า: อายุ + ทุกข้อที่เงื่อนไขแตกแขนงเปิดอยู่ (ข้อย่อยโผล่ต่อจากข้อแม่เอง)
  const steps = useMemo<Step[]>(() => {
    const out: Step[] = [{ kind: 'age' }];
    for (const g of QUESTION_GROUPS) for (const q of g.questions) {
      if (isQuestionVisible(q.key, answers)) out.push({ kind: 'q', q, group: g });
    }
    return out;
  }, [answers]);
  const i = Math.min(index, steps.length - 1);
  const step = steps[i];
  const isLast = i === steps.length - 1;
  const isFollowUp = step.kind === 'q' && !isQuestionVisible(step.q.key, {});

  const simAnswers = useMemo(() => {
    const next = { ...answers } as QuestionnaireAnswers;
    for (const g of QUESTION_GROUPS) for (const q of g.questions) {
      if (q.toggleTo !== undefined && simToggles[q.key] && isQuestionVisible(q.key, answers)) (next as unknown as Record<string, unknown>)[q.key] = q.toggleTo;
    }
    return next;
  }, [answers, simToggles]);
  const anyToggle = Object.values(simToggles).some(Boolean);

  // คำนวณทันทีบน client (0 ms network) — มีผลจากอายุปัจจุบันถึง 78 ปีเท่านั้น
  const cAmb = exploreAir?.avg_pm25_lookback ?? 0;
  const age = clampAge(answers.age);
  const kV = vulnerabilityMultiplier(answers);
  const M = effMultiplier(answers);
  const Msim = effMultiplier(simAnswers);
  const rr = relativeRisk(cAmb, M, kV);
  const rrSim = relativeRisk(cAmb, Msim, kV);
  const base = useMemo(() => curveTo78(age, cAmb, M, kV), [age, cAmb, M, kV]);
  const sim = useMemo(() => curveTo78(age, cAmb, Msim, kV), [age, cAmb, Msim, kV]);

  const save = async () => {
    setSaving(true);
    await runSimulation({ skipHealth: true });
    const s = useLungSimulatorStore.getState();
    setSaving(false);
    setFlowStep(s.simulationResult && !s.errorMessage ? 'result_v11' : 'questions');
    if (s.errorMessage) useLungSimulatorStore.setState({ errorMessage: s.errorMessage });
  };

  const go = (to: number) => {
    setDir(to >= i ? 1 : -1);
    setIndex(to);
    window.scrollTo(0, 0);
  };
  const next = () => (isLast ? void save() : go(i + 1));
  const back = () => (i === 0 ? onBack() : go(i - 1));

  const panel = (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-slate-600">{RR_BASELINE_NOTE} · ค่าสูงกว่า 1.00 เท่า หมายถึงมีแนวโน้มเสี่ยงสูงกว่า</p>
      <RrBar label="ความเสี่ยงสัมพัทธ์ ตามคำตอบของคุณ" rr={rr} color="#DD6B20" />
      {anyToggle && <RrBar label="ถ้าปรับพฤติกรรมตามที่จำลอง" rr={rrSim} color="#0D9488" />}
      <CumulativeBurdenChart points={base} overlay={anyToggle ? sim : undefined} baseLabel="ไลฟ์สไตล์ปัจจุบัน" userAge={age} />
      <p className="text-xs leading-relaxed text-slate-600">{MEDICAL_DISCLAIMER_V11_TH}</p>
    </div>
  );

  const title = step.kind === 'age' ? 'อายุของคุณเท่าไหร่' : step.q.title;
  const hint =
    step.kind === 'age' ? 'ใช้คำนวณภาระฝุ่นสะสมจากอายุปัจจุบันถึง 78 ปี'
    : step.q.multi ? 'เลือกได้หลายข้อ หรือไม่เลือกก็ได้'
    : isFollowUp ? 'คำถามต่อเนื่องจากข้อที่แล้ว เลือกข้อที่ใกล้เคียงกับคุณที่สุด'
    : 'เลือกข้อที่ใกล้เคียงกับคุณที่สุด';

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Mobile: แถบ RR ลอยด้านบน */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur lg:hidden">
        <span className="text-xs leading-snug text-slate-600">ความเสี่ยงสัมพัทธ์<br />เทียบอากาศสะอาดตามเกณฑ์ WHO</span>
        <span className="text-right text-base font-bold leading-tight tabular-nums text-orange-700">
          {rrHeadline(rr.mean)}
          {anyToggle && <span className="block text-sm text-[#0D9488]">ถ้าปรับ → {rrHeadline(rrSim.mean)}</span>}
        </span>
      </div>

      <div className="gap-10 px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="mx-auto w-full max-w-xl">
          <header className="flex items-start gap-3">
            <button type="button" onClick={back} aria-label="ย้อนกลับ" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"><ArrowLeft className="h-5 w-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-500">{step.kind === 'age' ? 'เริ่มต้น' : step.group.title}</p>
              <p className="truncate text-lg font-medium text-slate-900">ไลฟ์สไตล์ของคุณ · {location?.display_name}</p>
            </div>
            {!isLast && <button type="button" onClick={next} className="shrink-0 py-2 text-sm text-slate-500 underline-offset-4 hover:underline">ข้าม</button>}
          </header>

          <div className="mt-6">
            <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={i + 1}>
              <div className="h-full rounded-full bg-brand-700 transition-[width] duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-sm text-slate-500"><span>ข้อ {i + 1} จาก {steps.length}</span><span>{Math.round(((i + 1) / steps.length) * 100)}%</span></div>
          </div>

          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.section
              key={step.kind === 'age' ? 'age' : step.q.key}
              custom={dir}
              initial={reduce ? false : { opacity: 0, x: 32 * dir }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: -32 * dir }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="mt-7"
            >
              <p className="text-sm font-bold text-brand-700">ข้อ {String(i + 1).padStart(2, '0')}{isFollowUp && ' · ต่อเนื่อง'}</p>
              <h1 className="mt-1 text-2xl font-bold leading-snug text-slate-900">{title}</h1>
              <p className="mb-5 mt-1.5 text-sm text-slate-500">{hint}</p>
              {step.kind === 'age' ? (
                <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4">
                  <input
                    type="number" inputMode="numeric" min={5} max={77} value={answers.age ?? ''} placeholder="30"
                    onChange={(e) => updateAnswers({ age: e.target.value === '' ? null : Number(e.target.value) })}
                    className="w-full bg-transparent text-3xl font-bold tabular-nums text-slate-900 outline-none placeholder:text-slate-300"
                    aria-label="อายุ (ปี)"
                  />
                  <span className="text-lg text-slate-500">ปี</span>
                </label>
              ) : (
                <QuestionStep q={step.q} />
              )}
            </motion.section>
          </AnimatePresence>

          {isLast && <div className="mt-6 lg:hidden">{panel}</div>}
          {errorMessage && <p className="mt-4 text-sm text-red-700" role="alert">{errorMessage}</p>}

          <div className="mt-8 flex justify-end">
            <button type="button" onClick={next} disabled={saving || isSubmitting}
              className="flex min-h-14 items-center gap-2 rounded-2xl bg-brand-700 px-7 font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
              {(saving || isSubmitting) && <Loader2 className="h-5 w-5 animate-spin" />}
              {isLast ? 'บันทึกผลและรับการ์ดสรุป' : <>ถัดไป <ArrowRight className="h-5 w-5" /></>}
            </button>
          </div>
          <p className="mt-6 flex items-center justify-center gap-1.5 text-sm text-slate-500"><ShieldCheck className="h-4 w-4" aria-hidden />คำตอบเป็นทางเลือกและไม่ระบุตัวตน</p>
        </div>

        {/* Desktop: ตรึงกราฟ + RR ไว้ด้านข้าง */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-3xl bg-white p-5 shadow-sm">{panel}</div>
        </aside>
      </div>
    </div>
  );
}
