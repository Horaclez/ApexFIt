import React, { useEffect, useMemo, useState } from 'react';
import { Flag, Plus, Trash2, Trophy, TrendingUp } from 'lucide-react';
import { EmptyState, LineChart, ProgressBar } from './ui';
import { detectStagnation, exerciseHistory, goalProgress, personalBests } from '../engine/records';
import { Exercise, GoalMetric, StrengthGoal, WorkoutSession } from '../types/domain';
import { uuid } from '../utils/id';

interface Props {
  sessions: WorkoutSession[];
  exercises: Exercise[];
  goals: StrengthGoal[];
  onSaveGoal: (goal: StrengthGoal) => Promise<void>;
}

const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });

export const StrengthView: React.FC<Props> = ({ sessions, exercises, goals, onSaveGoal }) => {
  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const bests = useMemo(() => personalBests(sessions, exercises), [sessions, exercises]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [showForm, setShowForm] = useState(false);

  const [gEx, setGEx] = useState('');
  const [gMetric, setGMetric] = useState<GoalMetric>('e1rm');
  const [gTarget, setGTarget] = useState('');
  const [gDeadline, setGDeadline] = useState('');

  const chartExId = selectedId || bests[0]?.exerciseId || '';
  const points = useMemo(() => (chartExId ? exerciseHistory(sessions, chartExId) : []), [sessions, chartExId]);
  const stagnation = useMemo(() => detectStagnation(points), [points]);
  const chartGoal = goals.find((g) => !g.isDeleted && g.exerciseId === chartExId);

  const activeGoals = goals.filter((g) => !g.isDeleted);

  // Marcar metas cumplidas (una sola vez)
  useEffect(() => {
    for (const g of activeGoals) {
      if (g.achievedAt) continue;
      const gp = goalProgress(g, exerciseHistory(sessions, g.exerciseId));
      if (gp.achieved) void onSaveGoal({ ...g, achievedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, goals]);

  const candidates = useMemo(
    () => exercises.filter((e) => !e.isDeleted && e.pattern !== 'cardio' && e.pattern !== 'hypopressive' && !/\(min\)/i.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [exercises]
  );

  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(gTarget);
    if (!gEx || !Number.isFinite(target) || target <= 0) return;
    await onSaveGoal({
      id: uuid(),
      exerciseId: gEx,
      metric: gMetric,
      targetKg: target,
      deadline: gDeadline || undefined,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setGTarget('');
    setGDeadline('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Metas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Flag className="w-4 h-4 text-emerald-400" /> Metas de fuerza
          </h3>
          <button type="button" onClick={() => setShowForm((v) => !v)} className="text-xs text-emerald-300 flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Nueva meta
          </button>
        </div>

        {showForm && (
          <form onSubmit={addGoal} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 grid grid-cols-2 gap-2 text-xs animate-rise">
            <select value={gEx} onChange={(e) => setGEx(e.target.value)} className="col-span-2 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white" required>
              <option value="">Elige un ejercicio...</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select value={gMetric} onChange={(e) => setGMetric(e.target.value as GoalMetric)} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white">
              <option value="e1rm">1RM estimado</option>
              <option value="weight">Peso en una serie</option>
            </select>
            <input type="number" inputMode="decimal" step="2.5" min={1} value={gTarget} onChange={(e) => setGTarget(e.target.value)} placeholder="Meta en kg" className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white" required />
            <label className="col-span-2 text-zinc-400 flex items-center gap-2">
              Fecha límite (opcional)
              <input type="date" value={gDeadline} onChange={(e) => setGDeadline(e.target.value)} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-white" />
            </label>
            <button type="submit" className="col-span-2 bg-emerald-500 text-black font-bold rounded-lg py-2.5">
              Guardar meta
            </button>
          </form>
        )}

        {activeGoals.length === 0 && !showForm && <p className="text-xs text-zinc-500">Define una meta (por ejemplo, 100 kg en press banca) y sigue tu avance acá.</p>}

        <div className="divide-y divide-zinc-800 border-y border-zinc-800">
          {activeGoals.map((g) => {
            const gp = goalProgress(g, exerciseHistory(sessions, g.exerciseId));
            const late = g.deadline && !gp.achieved && gp.projectedDate && gp.projectedDate > g.deadline;
            return (
              <div key={g.id} className="py-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">{exMap.get(g.exerciseId)?.name ?? 'Ejercicio'}</div>
                    <div className="text-[11px] text-zinc-500">
                      {g.metric === 'e1rm' ? '1RM estimado' : 'Peso en una serie'}
                      {g.deadline ? ` · para el ${fmtDate(g.deadline)}` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-3xl text-white leading-none">
                      {gp.current.toFixed(1)} <span className="text-zinc-500 text-lg">/ {g.targetKg} kg</span>
                    </div>
                  </div>
                </div>
                <ProgressBar pct={gp.pct} />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={gp.achieved ? 'text-emerald-400 font-semibold' : 'text-zinc-400'}>
                    {gp.achieved
                      ? '¡Meta lograda!'
                      : gp.projectedDate
                      ? `A este ritmo: ~${gp.weeksLeft} sem (${fmtDate(gp.projectedDate)})${late ? ' · pasa tu fecha límite' : ''}`
                      : 'Necesito 3 sesiones del ejercicio para proyectar.'}
                  </span>
                  <button type="button" aria-label="Eliminar meta" onClick={() => onSaveGoal({ ...g, isDeleted: true, updatedAt: new Date().toISOString() })} className="text-zinc-600 hover:text-zinc-300">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Evolución */}
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <TrendingUp className="w-4 h-4 text-sky-400" /> Evolución por ejercicio
        </h3>
        {bests.length === 0 ? (
          <EmptyState title="Tu curva de fuerza aparecerá acá" hint="Completa series con peso en una sesión y verás tu 1RM estimado, tus récords y si te estancas." />
        ) : (
          <>
            <select value={chartExId} onChange={(e) => setSelectedId(e.target.value)} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-sm text-white">
              {bests.map((b) => (
                <option key={b.exerciseId} value={b.exerciseId}>
                  {exMap.get(b.exerciseId)?.name}
                </option>
              ))}
            </select>
            {points.length >= 2 ? (
              <LineChart
                series={
                  chartGoal?.metric === 'weight'
                    ? [
                        { values: points.map((p) => p.bestE1rm), color: '#5f7068', dashed: true },
                        { values: points.map((p) => p.topWeight), color: '#3fe0a4', dots: true },
                      ]
                    : [
                        { values: points.map((p) => p.topWeight), color: '#5f7068', dashed: true },
                        { values: points.map((p) => p.bestE1rm), color: '#3fe0a4', dots: true },
                      ]
                }
                unit="kg"
                yPad={2}
                xLabels={[fmtDate(points[0].date), fmtDate(points[points.length - 1].date)]}
                refLine={chartGoal ? { value: chartGoal.targetKg, label: 'meta' } : undefined}
              />
            ) : (
              <p className="text-xs text-zinc-500">Con una sesión más ya se dibuja la curva.</p>
            )}
            <div className="flex gap-4 text-[11px] text-zinc-500">
              <span>
                <span className="text-emerald-400">━</span> {chartGoal?.metric === 'weight' ? 'mayor peso' : '1RM estimado'}
              </span>
              <span>
                <span className="text-zinc-500">╌</span> {chartGoal?.metric === 'weight' ? '1RM estimado' : 'mayor peso'}
              </span>
            </div>
            {stagnation.stalled && (
              <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">
                Llevas {stagnation.sessions} sesiones (~{Math.max(2, stagnation.weeks)} semanas) sin superar tu mejor marca en este ejercicio. Es normal. Puedes probar una semana más liviana (-10 % de carga), revisar sueño y proteína, o cambiar el rango de repeticiones.
              </p>
            )}
          </>
        )}
      </section>

      {/* Récords */}
      {bests.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Trophy className="w-4 h-4 text-amber-400" /> Récords personales
          </h3>
          <div className="divide-y divide-zinc-800 border-y border-zinc-800">
            {bests.slice(0, 12).map((b) => (
              <button key={b.exerciseId} type="button" onClick={() => setSelectedId(b.exerciseId)} className="w-full flex items-center justify-between py-2.5 text-left">
                <div className="min-w-0">
                  <div className="text-sm text-zinc-100 truncate">{exMap.get(b.exerciseId)?.name}</div>
                  <div className="text-[11px] text-zinc-500">Mejor peso: {b.weight} kg · {fmtDate(b.date)}</div>
                </div>
                <div className="font-display text-2xl text-white shrink-0">
                  {b.e1rm.toFixed(1)} <span className="text-xs text-zinc-500">1RM</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
