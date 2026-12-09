'use client';

import { ArrowLeft, Info, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CumulativeBurdenChart } from '@/components/CumulativeBurdenChart';
import { QUESTION_GROUPS, type QuestionDef } from '@/data/questionnaire-v1.1';
import {
  curveTo78,
  effMultiplier,
  MEDICAL_DISCLAIMER_V11_TH,
  relativeRisk,
  vulnerabilityMultiplier,
} from '@/lib/local-calculator';
import { clampAge, type RelativeRisk } from '@/lib/exposure-model';
import { useLungSimulatorStore } from '@/store/useLungSimulatorStore';
import type { QuestionnaireAnswers } from '@/types/questionnaire';

/** แถบ RR พร้อมช่วง CI (1.06–1.095 ต่อ 10 µg/m³) */
function RrBar({ label, rr, color }: { label: string; rr: RelativeRisk; color: string }) {
  const max = 2;
  const pct = (v: number) => `${Math.min(100, ((v - 1) / (max - 1)) * 100)}%`;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-slate-600">{label}</span>
        <span className="text-xl font-bold tabular-nums" style={{ color }}>{rr.mean.toFixed(2)}×</span>
      </div>
      <div className="relative mt-1 h-2.5 rounded-full bg-slate-100">
        <div className="absolute h-full rounded-full opacity-30" style={{ left: pct(rr.lower), right: `calc(100% - ${pct(rr.upper)})`, background: color }} />
        <div className="absolute -top-0.5 h-3.5 w-1 rounded" style={{ left: pct(rr.mean), background: color }} />
      </div>
      <p className="mt-0.5 text-[11px] text-slate-500">ช่วงความเชื่อมั่น {rr.lower.toFixed(2)}–{rr.upper.toFixed(2)} · ฝุ่นที่หายใจจริงโดยประมาณ {rr.effectivePm25} µg/m³</p>
    </div>
  );
}

function QuestionCard({ q }: { q: QuestionDef }) {
  const { answers, updateAnswers, simToggles, setSimToggle } = useLungSimulatorStore();
  const value = answers[q.key];
  const isOn = (v: string | boolean) =>
    q.multi ? (value as string[]).includes(v as string) : value === v;
  const pick = (v: string | boolean) => {
    if (q.multi) {
      const cur = value as string[];
      updateAnswers({ [q.key]: cur.includes(v as string) ? cur.filter((x) => x !== v) : [...cur, v] } as Partial<QuestionnaireAnswers>);
    } else {
      updateAnswers({ [q.key]: value === v ? null : v } as Partial<QuestionnaireAnswers>);
    }
  };
  const showFeedback = q.feedbackCopy && value !== null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="font-medium text-slate-900"><span className="mr-1 text-teal-700">{q.no}.</span>{q.title}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {q.options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={isOn(o.value)}
            onClick={() => pick(o.value)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${isOn(o.value) ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-teal-600'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {showFeedback && (
        <div className="mt-3 flex gap-2 rounded-xl bg-sky-50 p-3 text-sm text-sky-900" role="status">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{q.feedbackCopy}</p>
        </div>
      )}
      {q.toggleTo !== undefined && (
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-teal-800">
          <input
            type="checkbox"
            checked={Boolean(simToggles[q.key])}
            onChange={(e) => setSimToggle(q.key, e.target.checked)}
            className="h-4 w-4 accent-teal-700"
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

  const simAnswers = useMemo(() => {
    const next = { ...answers } as QuestionnaireAnswers;
    for (const g of QUESTION_GROUPS) for (const q of g.questions) {
      if (q.toggleTo !== undefined && simToggles[q.key]) (next as unknown as Record<string, unknown>)[q.key] = q.toggleTo;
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

  const panel = (
    <div className="space-y-4">
      <RrBar label="ความเสี่ยงสัมพัทธ์ ตามคำตอบของคุณ" rr={rr} color="#DD6B20" />
      {anyToggle && <RrBar label="ถ้าปรับพฤติกรรมตามที่จำลอง" rr={rrSim} color="#0F766E" />}
      <CumulativeBurdenChart points={base} overlay={anyToggle ? sim : undefined} baseLabel="ไลฟ์สไตล์ปัจจุบัน" />
      <p className="text-xs leading-relaxed text-slate-600">{MEDICAL_DISCLAIMER_V11_TH}</p>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Mobile: แถบ RR ลอยด้านบน */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur lg:hidden">
        <span className="text-xs text-slate-600">ความเสี่ยงสัมพัทธ์ (เทียบอากาศตามเกณฑ์ WHO)</span>
        <span className="text-lg font-bold tabular-nums text-orange-700">
          {rr.mean.toFixed(2)}×{anyToggle && <span className="ml-2 text-teal-700">→ {rrSim.mean.toFixed(2)}×</span>}
        </span>
      </div>

      <div className="gap-8 px-4 py-6 lg:grid lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm text-slate-600"><ArrowLeft className="h-4 w-4" />กลับไปดูข้อมูลพื้นที่</button>
          <h1 className="text-2xl font-bold text-slate-900">ไลฟ์สไตล์ของคุณ · {location?.display_name}</h1>
          <p className="text-sm text-slate-600">ตอบเท่าที่สะดวก ข้อที่ไม่ตอบจะใช้ค่ากลาง ๆ แทน ทุกคำตอบบันทึกไว้ในเครื่องนี้อัตโนมัติ</p>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <label className="flex items-center gap-2 font-medium text-slate-900">
              <span className="text-teal-700">1.</span> อายุของคุณ
              <input type="number" inputMode="numeric" min={5} max={77} value={answers.age ?? ''} placeholder="30"
                onChange={(e) => updateAnswers({ age: e.target.value === '' ? null : Number(e.target.value) })}
                className="w-20 rounded-lg border border-slate-300 px-2 py-1" />
              ปี
            </label>
          </div>

          {QUESTION_GROUPS.map((g) => (
            <section key={g.id} className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-800">{g.title}</h2>
              {g.questions.map((q) => <QuestionCard key={q.key} q={q} />)}
            </section>
          ))}

          <div className="lg:hidden">{panel}</div>

          {errorMessage && <p className="text-sm text-red-700" role="alert">{errorMessage}</p>}
          <button type="button" onClick={save} disabled={saving || isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-4 font-semibold text-white disabled:opacity-50">
            {(saving || isSubmitting) && <Loader2 className="h-5 w-5 animate-spin" />}
            บันทึกผลและรับการ์ดสรุป
          </button>
        </div>

        {/* Desktop: ตรึงกราฟ + RR ไว้ด้านข้าง */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 rounded-3xl bg-white p-5 shadow-sm">{panel}</div>
        </aside>
      </div>
    </div>
  );
}
