import React, { useMemo, useState } from 'react';
import { Download, History, Plus, ShoppingCart, Trash2, Users, X } from 'lucide-react';
import { BodyView } from './BodyView';
import { StrengthView } from './StrengthView';
import { BigStat, LineChart, ProgressBar, SubTabs } from './ui';
import { saveTextFile } from '../db/fileExport';
import { computeEwmaSeries } from '../engine/metabolic';
import { SLOT_LABEL, SLOT_ORDER } from '../engine/nutritionSummary';
import {
  BodyMeasurement,
  BodyMetricLog,
  Exercise,
  FoodItem,
  MealPlanRecipe,
  MealSlot,
  OutdoorActivity,
  ProgressPhoto,
  StrengthGoal,
  UserProfile,
  WorkoutSession,
} from '../types/domain';
import { localDateISO, uuid } from '../utils/id';

interface Props {
  profile: UserProfile;
  weightKg: number;
  bodyMetrics: BodyMetricLog[];
  sessions: WorkoutSession[];
  activities: OutdoorActivity[];
  exercises: Exercise[];
  foodItems: FoodItem[];
  recipes: MealPlanRecipe[];
  goals: StrengthGoal[];
  measurements: BodyMeasurement[];
  photos: ProgressPhoto[];
  onDeleteSession: (session: WorkoutSession) => Promise<void>;
  onSaveGoal: (goal: StrengthGoal) => Promise<void>;
  onLogDaily: (patch: { waterMl?: number; steps?: number; sleepHours?: number }) => Promise<void>;
  onSaveMeasurement: (m: BodyMeasurement) => Promise<void>;
  onSavePhoto: (p: ProgressPhoto) => Promise<void>;
  onSaveRecipe: (r: MealPlanRecipe) => Promise<void>;
}

type Tab = 'summary' | 'strength' | 'body' | 'menu';

// ---------- Constructor de recetas propias ----------
const RecipeBuilder: React.FC<{ foodItems: FoodItem[]; onSave: (r: MealPlanRecipe) => Promise<void>; onClose: () => void }> = ({ foodItems, onSave, onClose }) => {
  const [title, setTitle] = useState('');
  const [slot, setSlot] = useState<MealSlot>('almuerzo');
  const [items, setItems] = useState<{ foodItemId: string; gramsPerPerson: number }[]>([]);
  const [foodId, setFoodId] = useState('');
  const [grams, setGrams] = useState('100');
  const foods = useMemo(() => foodItems.filter((f) => !f.isDeleted).sort((a, b) => a.name.localeCompare(b.name, 'es')), [foodItems]);
  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  const total = items.reduce((acc, it) => {
    const f = foodMap.get(it.foodItemId);
    return acc + (f ? (f.kcalPer100g * it.gramsPerPerson) / 100 : 0);
  }, 0);

  const save = async () => {
    if (!title.trim() || items.length === 0) return;
    await onSave({ id: uuid(), title: title.trim(), slot, ingredients: items, isCustom: true, isDeleted: false, updatedAt: new Date().toISOString() });
    onClose();
  };

  return (
    <div className="bg-zinc-950 border border-emerald-900/60 rounded-xl p-3.5 space-y-3 animate-rise">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-emerald-400">Nueva receta</span>
        <button type="button" aria-label="Cerrar" onClick={onClose} className="text-zinc-400">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nombre de la receta" className="col-span-2 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white" />
        <select value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-white">
          {SLOT_ORDER.map((s) => (
            <option key={s} value={s}>
              {SLOT_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2 text-xs">
        <select value={foodId} onChange={(e) => setFoodId(e.target.value)} className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-white">
          <option value="">Ingrediente...</option>
          {foods.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <input type="number" inputMode="numeric" value={grams} onChange={(e) => setGrams(e.target.value)} className="w-20 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-white" aria-label="Gramos por persona" />
        <button
          type="button"
          onClick={() => {
            const g = Number(grams);
            if (!foodId || !(g > 0)) return;
            setItems((prev) => [...prev.filter((p) => p.foodItemId !== foodId), { foodItemId: foodId, gramsPerPerson: g }]);
            setFoodId('');
          }}
          className="bg-zinc-800 border border-zinc-700 text-emerald-300 px-3 rounded-lg"
          aria-label="Agregar ingrediente"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
      {items.length > 0 && (
        <ul className="text-xs text-zinc-300 divide-y divide-zinc-800">
          {items.map((it) => (
            <li key={it.foodItemId} className="flex items-center justify-between py-1.5">
              <span>{foodMap.get(it.foodItemId)?.name}</span>
              <span className="flex items-center gap-2 font-mono text-zinc-400">
                {it.gramsPerPerson} g
                <button type="button" aria-label="Quitar" onClick={() => setItems((p) => p.filter((x) => x.foodItemId !== it.foodItemId))} className="text-zinc-600 hover:text-zinc-300">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            </li>
          ))}
          <li className="pt-1.5 text-right text-[11px] text-zinc-500">≈ {Math.round(total)} kcal por persona</li>
        </ul>
      )}
      <button type="button" onClick={save} disabled={!title.trim() || items.length === 0} className="w-full bg-emerald-500 disabled:opacity-40 text-black font-bold text-xs rounded-lg py-2.5">
        Guardar receta
      </button>
    </div>
  );
};

export const ProgressView: React.FC<Props> = (p) => {
  const [tab, setTab] = useState<Tab>('summary');
  const [people, setPeople] = useState(2);
  const [showBuilder, setShowBuilder] = useState(false);

  const exerciseMap = useMemo(() => new Map(p.exercises.map((e) => [e.id, e])), [p.exercises]);
  const foodMap = useMemo(() => new Map(p.foodItems.map((f) => [f.id, f])), [p.foodItems]);
  const smoothed = useMemo(() => computeEwmaSeries(p.bodyMetrics), [p.bodyMetrics]);
  const recipes = useMemo(() => p.recipes.filter((r) => !r.isDeleted), [p.recipes]);

  const history = useMemo(
    () => [...p.sessions].filter((s) => !s.isDeleted).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 30),
    [p.sessions]
  );

  const week = useMemo(() => {
    const since = Date.now() - 7 * 86400000;
    const sess = p.sessions.filter((s) => !s.isDeleted && new Date(s.startedAt).getTime() >= since);
    const acts = p.activities.filter((a) => !a.isDeleted && new Date(a.startedAt).getTime() >= since);
    const counts = new Map<string, number>();
    for (const s of sess) {
      for (const set of s.sets) {
        if (!set.completed || set.tag === 'W') continue;
        const muscle = exerciseMap.get(set.exerciseId)?.primaryMuscle ?? 'Otros';
        counts.set(muscle, (counts.get(muscle) ?? 0) + 1);
      }
    }
    return {
      sessions: sess.length,
      sets: Array.from(counts.values()).reduce((a, b) => a + b, 0),
      km: acts.reduce((a, x) => a + x.distanceKm, 0),
      kcal: Math.round(sess.reduce((a, s) => a + s.netMetKcal, 0) + acts.reduce((a, x) => a + x.netKcal, 0)),
      muscles: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [p.sessions, p.activities, exerciseMap]);

  const shopping = useMemo(() => {
    const totals = new Map<string, number>();
    for (const r of recipes) for (const ing of r.ingredients) totals.set(ing.foodItemId, (totals.get(ing.foodItemId) ?? 0) + ing.gramsPerPerson * people);
    return Array.from(totals.entries())
      .map(([id, grams]) => ({ name: foodMap.get(id)?.name ?? id, grams }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [recipes, people, foodMap]);

  const exportShopping = () => {
    const text = `Lista de compras (${people} ${people === 1 ? 'persona' : 'personas'})\n\n` + shopping.map((i) => `- ${i.name}: ${i.grams} g`).join('\n') + '\n';
    void saveTextFile(text, `apexfit-compras-${localDateISO()}.txt`, 'text/plain');
  };

  return (
    <div className="space-y-5 pb-24">
      <SubTabs
        tabs={[
          { id: 'summary' as Tab, label: 'Resumen' },
          { id: 'strength' as Tab, label: 'Fuerza' },
          { id: 'body' as Tab, label: 'Cuerpo' },
          { id: 'menu' as Tab, label: 'Menú' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'summary' && (
        <div className="space-y-7 animate-rise">
          <section>
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 mb-3">Últimos 7 días</div>
            <div className="grid grid-cols-4 gap-3">
              <BigStat label="Sesiones" value={String(week.sessions)} tone="signal" />
              <BigStat label="Series" value={String(week.sets)} />
              <BigStat label="Km" value={week.km.toFixed(1)} tone="ice" />
              <BigStat label="Kcal" value={String(week.kcal)} />
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-white">Tendencia de peso</h3>
            {smoothed.length >= 2 ? (
              <LineChart
                series={[
                  { values: smoothed.slice(-60).map((m) => m.weightKg), color: '#5f7068', dashed: true, dots: true },
                  { values: smoothed.slice(-60).map((m) => m.ewmaTrendKg), color: '#52c1fb' },
                ]}
                unit="kg"
                xLabels={[smoothed.slice(-60)[0].date.slice(5), smoothed[smoothed.length - 1].date.slice(5)]}
              />
            ) : (
              <p className="text-xs text-zinc-500">Registra tu peso en varios días para ver la tendencia.</p>
            )}
            <p className="text-[11px] text-zinc-500">
              <span className="text-sky-400">━</span> tendencia (filtra agua y sodio) · <span className="text-zinc-400">╌</span> báscula
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-white">Series efectivas por músculo</h3>
            {week.muscles.length === 0 ? (
              <p className="text-xs text-zinc-500">Completa una sesión para ver tu volumen semanal.</p>
            ) : (
              week.muscles.map(([m, n]) => (
                <div key={m} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-200">{m}</span>
                    <span className="font-mono text-emerald-400">{n}</span>
                  </div>
                  <ProgressBar pct={(n / 20) * 100} />
                </div>
              ))
            )}
          </section>

          <section className="space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <History className="w-4 h-4 text-sky-400" /> Historial
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-zinc-500">Aún no hay sesiones guardadas.</p>
            ) : (
              <div className="divide-y divide-zinc-800 border-y border-zinc-800 max-h-80 overflow-y-auto">
                {history.map((s) => {
                  const names = Array.from(new Set(s.sets.map((st) => exerciseMap.get(st.exerciseId)?.name ?? '—')));
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <div className="text-sm text-zinc-100">
                          {new Date(s.startedAt).toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' })} · {s.durationMinutes} min
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {s.sets.length} series · {names.slice(0, 3).join(', ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-display text-xl text-emerald-300">+{Math.round(s.netMetKcal)}</span>
                        <button
                          type="button"
                          aria-label="Eliminar sesión"
                          onClick={() => {
                            if (window.confirm('¿Eliminar esta sesión del historial?')) void p.onDeleteSession(s);
                          }}
                          className="text-zinc-600 hover:text-zinc-300 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'strength' && (
        <div className="animate-rise">
          <StrengthView sessions={p.sessions} exercises={p.exercises} goals={p.goals} onSaveGoal={p.onSaveGoal} />
        </div>
      )}

      {tab === 'body' && (
        <div className="animate-rise">
          <BodyView
            profile={p.profile}
            weightKg={p.weightKg}
            bodyMetrics={p.bodyMetrics}
            measurements={p.measurements}
            photos={p.photos}
            onLogDaily={p.onLogDaily}
            onSaveMeasurement={p.onSaveMeasurement}
            onSavePhoto={p.onSavePhoto}
          />
        </div>
      )}

      {tab === 'menu' && (
        <div className="space-y-4 animate-rise">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <ShoppingCart className="w-4 h-4 text-amber-400" /> Menú y lista de compras
            </h3>
            <label className="flex items-center gap-2 text-xs text-zinc-300 bg-zinc-900 px-3 py-1.5 rounded-lg border border-zinc-700">
              <Users className="w-4 h-4 text-emerald-400" />
              <select value={people} onChange={(e) => setPeople(Number(e.target.value))} className="bg-transparent text-white">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n} className="bg-zinc-900">
                    {n} {n === 1 ? 'persona' : 'personas'}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {showBuilder ? (
            <RecipeBuilder foodItems={p.foodItems} onSave={p.onSaveRecipe} onClose={() => setShowBuilder(false)} />
          ) : (
            <button type="button" onClick={() => setShowBuilder(true)} className="w-full border border-dashed border-zinc-700 rounded-xl py-2.5 text-xs font-semibold text-zinc-300 flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-400" /> Crear mi receta
            </button>
          )}

          <div className="divide-y divide-zinc-800 border-y border-zinc-800">
            {recipes.map((r) => (
              <div key={r.id} className="py-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold text-white">{r.title}</div>
                  {r.isCustom && (
                    <button type="button" aria-label="Eliminar receta" onClick={() => p.onSaveRecipe({ ...r, isDeleted: true, updatedAt: new Date().toISOString() })} className="text-zinc-600 hover:text-zinc-300">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <ul className="text-xs text-zinc-400 space-y-0.5">
                  {r.ingredients.map((ing) => (
                    <li key={ing.foodItemId} className="flex justify-between">
                      <span>{foodMap.get(ing.foodItemId)?.name ?? ing.foodItemId}</span>
                      <span className="font-mono text-zinc-300">{ing.gramsPerPerson * people} g</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-zinc-300">Lista consolidada</div>
              <button type="button" onClick={exportShopping} disabled={shopping.length === 0} className="text-xs text-sky-300 flex items-center gap-1 disabled:opacity-40">
                <Download className="w-3.5 h-3.5" /> Exportar (.txt)
              </button>
            </div>
            {shopping.map((i) => (
              <div key={i.name} className="flex justify-between text-xs">
                <span className="text-zinc-200">{i.name}</span>
                <span className="font-mono text-amber-300">{i.grams} g</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
