import React, { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { ApexMark } from './ui';
import { PROGRAMS, ProgramRecommendation, recommendProgram } from '../engine/programs';
import { GoalType, UserProfile } from '../types/domain';
import { localDateISO } from '../utils/id';

export interface OnboardingResult {
  profile: UserProfile;
  weightKg: number;
  /** Programa elegido para cargar como rutinas (opcional). */
  program?: ProgramRecommendation;
}

interface Props {
  profile: UserProfile;
  onFinish: (result: OnboardingResult) => Promise<void>;
}

const GOALS: { id: GoalType; label: string; hint: string; pace: number }[] = [
  { id: 'fat_loss', label: 'Bajar grasa', hint: 'Déficit moderado, proteína alta', pace: -0.4 },
  { id: 'recomp', label: 'Recomposición', hint: 'Ganar músculo y perder grasa a la vez', pace: 0 },
  { id: 'muscle_gain', label: 'Ganar músculo', hint: 'Superávit pequeño y controlado', pace: 0.25 },
  { id: 'maintenance', label: 'Mantener', hint: 'Sostener tu peso y rendimiento', pace: 0 },
];

const PAL: { value: UserProfile['palFactor']; label: string }[] = [
  { value: 1.2, label: 'Sedentario (trabajo sentado)' },
  { value: 1.375, label: 'Ligero (camino algo, 1-3 días de ejercicio)' },
  { value: 1.55, label: 'Moderado (3-5 días de ejercicio)' },
  { value: 1.725, label: 'Muy activo (6-7 días o trabajo físico)' },
];

const input = 'w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3.5 py-3 text-base text-white';

export const Onboarding: React.FC<Props> = ({ profile, onFinish }) => {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.name === 'Atleta Local' ? '' : profile.name);
  const [sex, setSex] = useState(profile.sex);
  const [birthDate, setBirthDate] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<GoalType>('recomp');
  const [pal, setPal] = useState<UserProfile['palFactor']>(1.375);
  const [days, setDays] = useState(3);
  const [env, setEnv] = useState<'gym' | 'home'>('gym');
  const [loadProgram, setLoadProgram] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const focus = goal === 'muscle_gain' || goal === 'recomp' ? 'hipertrofia' : 'general';
  const rec = useMemo(() => recommendProgram(days, env, focus), [days, env, focus]);

  const validateStep0 = (): string | null => {
    const h = Number(height);
    const w = Number(weight);
    const b = new Date(birthDate);
    const age = (Date.now() - b.getTime()) / (365.25 * 86400000);
    if (!birthDate || Number.isNaN(b.getTime()) || age < 15 || age > 100) return 'Ingresa tu fecha de nacimiento (entre 15 y 100 años).';
    if (!Number.isFinite(h) || h < 120 || h > 230) return 'La estatura debe estar entre 120 y 230 cm.';
    if (!Number.isFinite(w) || w < 30 || w > 300) return 'El peso debe estar entre 30 y 300 kg.';
    return null;
  };

  const next = () => {
    if (step === 0) {
      const err = validateStep0();
      if (err) return setError(err);
    }
    setError(null);
    setStep((s) => s + 1);
  };

  const finish = async () => {
    setSaving(true);
    const g = GOALS.find((x) => x.id === goal);
    await onFinish({
      weightKg: Number(weight),
      program: loadProgram ? rec : undefined,
      profile: {
        ...profile,
        name: name.trim() || 'Atleta',
        sex,
        birthDate,
        heightCm: Number(height),
        goalType: goal,
        weeklyPaceKg: g?.pace ?? 0,
        palFactor: pal,
        onboarded: true,
        updatedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <div
      className="min-h-screen bg-black text-zinc-100 flex flex-col px-5"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.5rem)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.5rem)' }}
    >
      <div className="max-w-md w-full mx-auto flex-1 flex flex-col">
        <div className="flex items-center justify-between">
          <ApexMark className="w-9 h-9" />
          <div className="flex gap-1.5" aria-label={`Paso ${step + 1} de 3`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-8 signal-fill' : i < step ? 'w-4 bg-emerald-700' : 'w-4 bg-zinc-800'}`} />
            ))}
          </div>
        </div>

        <div className="flex-1 pt-8 space-y-6 animate-rise" key={step}>
          {step === 0 && (
            <>
              <div>
                <h1 className="font-display text-5xl leading-none text-white">Bienvenido a ApexFit</h1>
                <p className="text-sm text-zinc-400 mt-3">
                  Tres datos para calcular tus calorías y metas de verdad. Todo queda guardado solo en tu dispositivo.
                </p>
              </div>
              <div className="space-y-3">
                <label className="block text-xs text-zinc-400 space-y-1">
                  Nombre
                  <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="¿Cómo te llamas?" autoComplete="given-name" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs text-zinc-400 space-y-1">
                    Sexo biológico
                    <select className={input} value={sex} onChange={(e) => setSex(e.target.value as UserProfile['sex'])}>
                      <option value="male">Masculino</option>
                      <option value="female">Femenino</option>
                    </select>
                  </label>
                  <label className="block text-xs text-zinc-400 space-y-1">
                    Nacimiento
                    <input className={input} type="date" value={birthDate} max={localDateISO()} onChange={(e) => setBirthDate(e.target.value)} />
                  </label>
                  <label className="block text-xs text-zinc-400 space-y-1">
                    Estatura (cm)
                    <input className={input} type="number" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="170" />
                  </label>
                  <label className="block text-xs text-zinc-400 space-y-1">
                    Peso (kg)
                    <input className={input} type="number" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="70" />
                  </label>
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div>
                <h1 className="font-display text-5xl leading-none text-white">Tu objetivo</h1>
                <p className="text-sm text-zinc-400 mt-3">Puedes cambiarlo cuando quieras en Ajustes.</p>
              </div>
              <div className="space-y-2">
                {GOALS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoal(g.id)}
                    className={`w-full text-left rounded-xl border px-4 py-3 ${
                      goal === g.id ? 'border-emerald-500 bg-emerald-950/40' : 'border-zinc-800 bg-zinc-950'
                    }`}
                  >
                    <div className="text-sm font-bold text-white flex items-center justify-between">
                      {g.label}
                      {goal === g.id && <Check className="w-4 h-4 text-emerald-400" />}
                    </div>
                    <div className="text-xs text-zinc-400">{g.hint}</div>
                  </button>
                ))}
              </div>
              <label className="block text-xs text-zinc-400 space-y-1">
                ¿Qué tan activo eres en el día a día?
                <select className={input} value={pal} onChange={(e) => setPal(Number(e.target.value) as UserProfile['palFactor'])}>
                  {PAL.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h1 className="font-display text-5xl leading-none text-white">Tu entrenamiento</h1>
                <p className="text-sm text-zinc-400 mt-3">Te sugiero un programa. Después lo editas como quieras.</p>
              </div>
              <div>
                <div className="text-xs text-zinc-400 mb-2">Días por semana</div>
                <div className="flex gap-2">
                  {[2, 3, 4, 5, 6].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`flex-1 py-3 rounded-xl border font-display text-2xl ${
                        days === d ? 'border-emerald-500 bg-emerald-950/40 text-white' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                {(['gym', 'home'] as const).map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setEnv(e)}
                    className={`flex-1 py-3 rounded-xl border text-sm font-semibold ${
                      env === e ? 'border-emerald-500 bg-emerald-950/40 text-white' : 'border-zinc-800 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    {e === 'gym' ? 'En gimnasio' : 'En casa'}
                  </button>
                ))}
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-1">
                <div className="text-[11px] uppercase tracking-wider text-emerald-400">Sugerido</div>
                <div className="font-display text-3xl text-white leading-tight">{rec.program.name}</div>
                <p className="text-xs text-zinc-400">{rec.reason}</p>
                <p className="text-xs text-zinc-500">
                  {rec.daysToUse} {rec.daysToUse === 1 ? 'rutina' : 'rutinas'} · nivel {rec.program.level}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <input type="checkbox" checked={loadProgram} onChange={(e) => setLoadProgram(e.target.checked)} />
                Cargar este programa en mis rutinas ({PROGRAMS.length} programas disponibles después)
              </label>
            </>
          )}
        </div>

        {error && <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2 mb-3">{error}</p>}

        <div className="flex gap-2">
          {step > 0 && (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="px-5 py-3.5 rounded-xl border border-zinc-800 text-sm text-zinc-300">
              Atrás
            </button>
          )}
          {step < 2 ? (
            <button type="button" onClick={next} className="flex-1 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold flex items-center justify-center gap-2">
              Continuar <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button type="button" disabled={saving} onClick={finish} className="flex-1 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black text-sm font-bold">
              {saving ? 'Preparando...' : 'Empezar a entrenar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
