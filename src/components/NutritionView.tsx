import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Coffee,
  Droplets,
  Flame,
  Pill,
  Plus,
  Scale,
  CalendarDays,
  Copy,
  Search,
  Star,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  buildMetabolicSummary,
  computeEwmaSeries,
  estimateAdaptiveTdee,
} from '../engine/metabolic';
import { fetchOpenFoodFactsByBarcode, searchUsdaFoods } from '../engine/nutritionApi';
import {
  calculateCaffeineCutoffs,
  checkFiberMedicationConflicts,
} from '../engine/recovery';
import {
  BodyMetricLog,
  FoodItem,
  FoodLog,
  HouseholdPortion,
  MealSlot,
  MedicationSchedule,
  OutdoorActivity,
  UserProfile,
  WorkoutSession,
} from '../types/domain';
import { ScanBarcodeButton } from './BarcodeScanner';
import { BigStat, ProgressBar, Ring } from './ui';
import { SLOT_LABEL, SLOT_ORDER, mealTotals, weeklySummary } from '../engine/nutritionSummary';
import { localDateISO, normalizeText, uuid } from '../utils/id';

interface Props {
  profile: UserProfile;
  foodItems: FoodItem[];
  portions: HouseholdPortion[];
  foodLogs: FoodLog[];
  bodyMetrics: BodyMetricLog[];
  sessions: WorkoutSession[];
  medications: MedicationSchedule[];
  outdoorActivities: OutdoorActivity[];
  onAddFoodLog: (log: FoodLog) => Promise<void>;
  onDeleteFoodLog: (log: FoodLog) => Promise<void>;
  onCacheFoodItem: (item: FoodItem) => Promise<void>;
  onSaveFoodItem: (item: FoodItem) => Promise<void>;
  onLogBodyMetric: (metric: BodyMetricLog) => Promise<void>;
}

export const NutritionView: React.FC<Props> = ({
  profile,
  foodItems,
  portions,
  foodLogs,
  bodyMetrics,
  sessions,
  medications,
  outdoorActivities,
  onAddFoodLog,
  onDeleteFoodLog,
  onCacheFoodItem,
  onSaveFoodItem,
  onLogBodyMetric,
}) => {
  const today = localDateISO(); // fecha local (antes UTC: de noche contaba como el día siguiente)
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>('almuerzo');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFoodId, setSelectedFoodId] = useState(foodItems[0]?.id ?? '');
  const [gramsInput, setGramsInput] = useState(100);
  const [selectedPortionLabel, setSelectedPortionLabel] = useState<string | undefined>();
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showWeek, setShowWeek] = useState(false);

  // Registro rápido de peso diario
  const smoothedMetrics = useMemo(() => computeEwmaSeries(bodyMetrics), [bodyMetrics]);
  const latestMetric = smoothedMetrics[smoothedMetrics.length - 1];
  const currentWeightKg = latestMetric?.weightKg ?? 78.5;
  const [weightInput, setWeightInput] = useState(currentWeightKg);
  const todayMetric = bodyMetrics.find((m) => m.date === today);

  // Gasto neto de hoy: entrenamientos + caminatas/trotes/bici
  const todaySessionsKcal = useMemo(() => {
    const gym = sessions
      .filter((s) => !s.isDeleted && localDateISO(new Date(s.startedAt)) === today)
      .reduce((acc, s) => acc + s.netMetKcal, 0);
    const outdoor = outdoorActivities
      .filter((a) => !a.isDeleted && localDateISO(new Date(a.startedAt)) === today)
      .reduce((acc, a) => acc + a.netKcal, 0);
    return gym + outdoor;
  }, [sessions, outdoorActivities, today]);

  const adaptiveTdee = useMemo(
    () => estimateAdaptiveTdee(bodyMetrics, foodLogs),
    [bodyMetrics, foodLogs]
  );

  const metabolic = useMemo(
    () => buildMetabolicSummary(profile, currentWeightKg, todaySessionsKcal, adaptiveTdee),
    [profile, currentWeightKg, todaySessionsKcal, adaptiveTdee]
  );

  const todayLogs = useMemo(
    () => foodLogs.filter((l) => !l.isDeleted && l.date === today),
    [foodLogs, today]
  );

  const consumed = useMemo(
    () =>
      todayLogs.reduce(
        (acc, l) => ({
          kcal: acc.kcal + l.kcal,
          proteinG: acc.proteinG + l.proteinG,
          carbsG: acc.carbsG + l.carbsG,
          fatG: acc.fatG + l.fatG,
          fiberG: acc.fiberG + l.fiberG,
          caffeineMg: acc.caffeineMg + l.caffeineMg,
        }),
        { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, caffeineMg: 0 }
      ),
    [todayLogs]
  );

  const filteredFoods = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    const active = foodItems.filter((f) => !f.isDeleted);
    const list = !q
      ? active
      : active.filter((f) => normalizeText(f.name).includes(q) || (f.barcode && f.barcode.includes(q)));
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [foodItems, searchQuery]);

  // Debe salir de la lista filtrada: si no, el selector muestra un alimento y se registra otro
  const selectedFood = useMemo(
    () => filteredFoods.find((f) => f.id === selectedFoodId) ?? filteredFoods[0],
    [filteredFoods, selectedFoodId]
  );

  const availablePortions = useMemo(
    () => portions.filter((p) => p.foodItemId === selectedFood?.id),
    [portions, selectedFood]
  );

  const caffeineCutoffs = useMemo(
    () => calculateCaffeineCutoffs(profile.targetSleepTime),
    [profile.targetSleepTime]
  );

  const medConflicts = useMemo(
    () =>
      profile.optionalModules.fiberMedicationSpacing
        ? checkFiberMedicationConflicts(todayLogs, medications)
        : [],
    [profile.optionalModules.fiberMedicationSpacing, todayLogs, medications]
  );

  const handleRemoteSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setRemoteLoading(true);
    try {
      if (/^\d{8,14}$/.test(q)) {
        const offProduct = await fetchOpenFoodFactsByBarcode(q);
        if (offProduct) {
          await onCacheFoodItem(offProduct);
          setSelectedFoodId(offProduct.id);
        }
      } else {
        const usdaItems = await searchUsdaFoods(q, profile.usdaApiKey);
        for (const item of usdaItems) {
          await onCacheFoodItem(item);
        }
        if (usdaItems[0]) setSelectedFoodId(usdaItems[0].id);
      }
    } finally {
      setRemoteLoading(false);
    }
  };

  const handleRegisterFood = async () => {
    if (!selectedFood || gramsInput <= 0) return;
    const factor = gramsInput / 100;
    const log: FoodLog = {
      id: uuid(),
      date: today,
      loggedAtUtc: new Date().toISOString(),
      slot: selectedSlot,
      foodItemId: selectedFood.id,
      foodNameSnapshot: selectedFood.name,
      portionLabel: selectedPortionLabel,
      grams: gramsInput,
      kcal: Math.round(selectedFood.kcalPer100g * factor),
      proteinG: Number((selectedFood.proteinPer100g * factor).toFixed(1)),
      carbsG: Number((selectedFood.carbsPer100g * factor).toFixed(1)),
      fatG: Number((selectedFood.fatPer100g * factor).toFixed(1)),
      fiberG: Number((selectedFood.fiberPer100g * factor).toFixed(1)),
      caffeineMg: Math.round((selectedFood.caffeineMgPer100g ?? 0) * factor),
      isSolubleFiberSupplement:
        selectedFood.isSolubleFiberSupplement === true || selectedFood.id === 'food-psyllium-husk',
      isDeleted: false,
    };
    await onAddFoodLog(log);
    setSelectedPortionLabel(undefined);
  };

  const say = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(null), 6000);
  };

  const handleScanned = async (code: string) => {
    setSearchQuery(code);
    const local = foodItems.find((f) => f.barcode === code && !f.isDeleted);
    if (local) {
      setSelectedFoodId(local.id);
      return say(`Encontré "${local.name}".`);
    }
    setRemoteLoading(true);
    try {
      const product = await fetchOpenFoodFactsByBarcode(code);
      if (product) {
        await onCacheFoodItem(product);
        setSelectedFoodId(product.id);
        say(`Encontré "${product.name}".`);
      } else {
        say('No encontré ese código (o no hay internet). Puedes buscarlo por nombre.');
      }
    } finally {
      setRemoteLoading(false);
    }
  };

  const toggleFavorite = async () => {
    if (!selectedFood) return;
    await onSaveFoodItem({ ...selectedFood, isFavorite: !selectedFood.isFavorite, updatedAt: new Date().toISOString() });
  };

  const yesterday = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return localDateISO(d);
  }, [today]);

  const copyYesterday = async () => {
    const prev = foodLogs.filter((l) => !l.isDeleted && l.date === yesterday);
    if (prev.length === 0) return say('Ayer no tienes registros para copiar.');
    for (const l of prev) {
      await onAddFoodLog({ ...l, id: uuid(), date: today, loggedAtUtc: new Date().toISOString() });
    }
    say(`Copié ${prev.length} ${prev.length === 1 ? 'registro' : 'registros'} de ayer.`);
  };

  const favorites = useMemo(() => foodItems.filter((f) => f.isFavorite && !f.isDeleted).slice(0, 12), [foodItems]);
  const week = useMemo(
    () => weeklySummary(foodLogs, metabolic.targetKcal, metabolic.macrosTarget.proteinG),
    [foodLogs, metabolic.targetKcal, metabolic.macrosTarget.proteinG]
  );
  const slotTotals = useMemo(() => mealTotals(todayLogs), [todayLogs]);

  const handleSaveWeight = async () => {
    if (weightInput <= 30 || weightInput > 300) return;
    await onLogBodyMetric({
      id: `bm-${today}`,
      date: today,
      weightKg: weightInput,
      ewmaTrendKg: weightInput,
      // Conserva lo que ya hayas registrado hoy (agua, pasos, sueño); no inventa valores
      waterMl: todayMetric?.waterMl ?? 0,
      steps: todayMetric?.steps,
      sleepHours: todayMetric?.sleepHours,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Resumen del día: tono neutral, sin rojos punitivos */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-4">
        <div className="flex items-center gap-4">
          <Ring value={consumed.kcal} max={metabolic.targetKcal} size={148} stroke={12} label="Calorías" unit={`de ${metabolic.targetKcal}`} />
          <div className="flex-1 space-y-3 min-w-0">
            {[
              { label: 'Proteína', v: consumed.proteinG, t: metabolic.macrosTarget.proteinG, c: 'text-emerald-400' },
              { label: 'Carbos', v: consumed.carbsG, t: metabolic.macrosTarget.carbsG, c: 'text-sky-400' },
              { label: 'Grasas', v: consumed.fatG, t: metabolic.macrosTarget.fatG, c: 'text-amber-300' },
            ].map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">{m.label}</span>
                  <span className={`font-display text-xl leading-none ${m.c}`}>
                    {Math.round(m.v)}
                    <span className="text-xs text-zinc-500"> / {m.t} g</span>
                  </span>
                </div>
                <ProgressBar pct={(m.v / Math.max(1, m.t)) * 100} />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 border-t border-zinc-800 pt-3">
          <BigStat label="Te quedan" value={String(Math.max(0, Math.round(metabolic.targetKcal - consumed.kcal)))} unit="kcal" tone="signal" />
          <BigStat label="Gasto del día" value={String(metabolic.totalTdeeKcal)} unit="kcal" />
          <BigStat label="Ejercicio" value={`+${metabolic.sessionNetMetKcal}`} unit="kcal" tone="ice" />
        </div>
        <p className="text-[11px] text-zinc-500">
          {metabolic.formulaUsed}
          {metabolic.adaptiveTdeeKcal ? ' + calibrado con tu tendencia real' : ''} · TMB {metabolic.bmrKcal} kcal
          {metabolic.doubleCountBlocked ? ' · el ejercicio ya está incluido en tu nivel de actividad (PAL alto)' : ''}
        </p>

        {metabolic.safetyAlert && (
          <div className="bg-amber-950/50 border border-amber-800 text-amber-200 text-xs p-2.5 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{metabolic.safetyAlert}</span>
          </div>
        )}

        <button type="button" onClick={() => setShowWeek((v) => !v)} className="w-full flex items-center justify-between text-xs font-semibold text-zinc-300 border-t border-zinc-800 pt-3">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-sky-400" /> Resumen de la semana
          </span>
          <span className="text-zinc-500 font-normal">{week.daysLogged}/7 días registrados</span>
        </button>
        {showWeek && (
          <div className="space-y-3 animate-rise">
            <div className="flex items-end gap-1.5">
              {week.days.map((d) => {
                const px = d.logged ? Math.max(6, Math.min(1, d.kcal / Math.max(1, metabolic.targetKcal)) * 56) : 4;
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full h-14 flex items-end">
                      <div className={`w-full rounded-t ${d.logged ? 'signal-fill' : 'bg-zinc-800'}`} style={{ height: `${px}px` }} />
                    </div>
                    <span className="text-[10px] text-zinc-500">{new Date(d.date + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'narrow' })}</span>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <BigStat label="Promedio" value={String(week.avgKcal)} unit="kcal" />
              <BigStat label="Proteína media" value={String(week.avgProteinG)} unit="g" tone="signal" />
            </div>
            <p className="text-xs text-zinc-400">{week.message}</p>
          </div>
        )}
      </div>

      {/* Peso Diario y Tendencia Suavizada EWMA */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Scale className="w-5 h-5 text-sky-400" />
          <div>
            <div className="text-xs text-zinc-400">Peso de hoy vs. Tendencia Real (EWMA)</div>
            <div className="text-sm font-semibold text-white">
              Báscula: <span className="font-mono">{currentWeightKg} kg</span> | Tendencia:{' '}
              <span className="font-mono text-sky-400">
                {latestMetric?.ewmaTrendKg ?? currentWeightKg} kg
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            step="0.1"
            value={weightInput}
            onChange={(e) => setWeightInput(Number(e.target.value))}
            className="w-24 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm text-white font-mono"
          />
          <button
            type="button"
            onClick={handleSaveWeight}
            className="bg-sky-500 hover:bg-sky-400 text-black text-xs font-semibold px-3 py-1.5 rounded-lg"
          >
            Registrar Peso
          </button>
        </div>
      </div>

      {/* Buscador Local Curado + APIs (INTA / USDA / Open Food Facts) + Porciones Caseras */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Utensils className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Registrar Alimento o Porción Casera</h3>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar alimento local (marraqueta, palta, pollo) o código de barras..."
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white"
            />
          </div>
          <div className="flex gap-2">
            <ScanBarcodeButton onCode={handleScanned} onError={say} />
            <button
              type="button"
              onClick={handleRemoteSearch}
              disabled={remoteLoading}
              className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs px-3 py-2 rounded-lg border border-zinc-700"
            >
              {remoteLoading ? 'Buscando...' : 'Buscar USDA / OFF'}
            </button>
          </div>
        </div>

        {notice && <p className="text-xs rounded-lg px-3 py-2 border text-emerald-300 bg-emerald-950/30 border-emerald-900/60">{notice}</p>}

        {favorites.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {favorites.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedFoodId(f.id);
                }}
                className="shrink-0 text-xs bg-zinc-900 border border-zinc-700 text-amber-200 rounded-full px-3 py-1 flex items-center gap-1"
              >
                <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                {f.name.length > 22 ? f.name.slice(0, 21) + '…' : f.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={selectedSlot}
            onChange={(e) => setSelectedSlot(e.target.value as MealSlot)}
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-sm text-white"
          >
            <option value="desayuno">Desayuno</option>
            <option value="almuerzo">Almuerzo</option>
            <option value="once">Once</option>
            <option value="cena">Cena</option>
            <option value="snack">Colación / Snack</option>
            <option value="pre_entreno">Pre-Entreno</option>
          </select>

          <select
            value={selectedFood?.id ?? ''}
            onChange={(e) => {
              setSelectedFoodId(e.target.value);
              setSelectedPortionLabel(undefined);
            }}
            className="sm:col-span-2 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-sm text-white"
          >
            {filteredFoods.length === 0 && <option value="">Sin resultados: prueba "Buscar USDA / OFF"</option>}
            {filteredFoods.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.kcalPer100g} kcal/100g - {f.source})
              </option>
            ))}
          </select>
        </div>

        {/* Sellos frontales "ALTO EN" si existen */}
        {selectedFood && selectedFood.chileWarningSeals.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedFood.chileWarningSeals.map((seal) => (
              <span
                key={seal}
                className="text-[10px] font-bold bg-black text-white border border-white px-2 py-0.5 rounded"
              >
                {seal}
              </span>
            ))}
          </div>
        )}

        {/* Botones rápidos de Porciones Caseras Reales */}
        {availablePortions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-zinc-400">Medidas caseras:</span>
            {availablePortions.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setGramsInput(p.grams);
                  setSelectedPortionLabel(p.label);
                }}
                className="text-xs bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border border-zinc-700 px-2.5 py-1 rounded-full"
              >
                {p.label} ({p.grams}g)
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <label className="text-xs text-zinc-300 flex items-center gap-1.5">
            Gramos:
            <input
              type="number"
              value={gramsInput}
              onChange={(e) => {
                setGramsInput(Number(e.target.value));
                setSelectedPortionLabel(undefined);
              }}
              className="w-24 bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm text-white font-mono"
            />
          </label>
          <button
            type="button"
            aria-label={selectedFood?.isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
            onClick={toggleFavorite}
            disabled={!selectedFood}
            className="p-2 rounded-lg border border-zinc-700 bg-zinc-900 disabled:opacity-40"
          >
            <Star className={`w-4 h-4 ${selectedFood?.isFavorite ? 'fill-amber-300 text-amber-300' : 'text-zinc-400'}`} />
          </button>
          <button
            type="button"
            onClick={handleRegisterFood}
            className="bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Agregar al Diario
          </button>
        </div>
      </div>

      {/* Módulos Opcionales de Recuperación (Cafeína + Espaciado Fibra/Medicamentos) */}
      {(profile.optionalModules.caffeineCutoff ||
        profile.optionalModules.fiberMedicationSpacing) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {profile.optionalModules.caffeineCutoff && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Coffee className="w-4 h-4" />
                Ventana de Corte de Cafeína (Sueño: {profile.targetSleepTime})
              </div>
              <p className="text-xs text-zinc-300">
                Café estándar (~107 mg): límite <strong>{caffeineCutoffs.coffeeCutoffTime}</strong>{' '}
                | Pre-entreno (~217 mg): límite{' '}
                <strong>{caffeineCutoffs.preWorkoutCutoffTime}</strong>.
              </p>
              <p className="text-[11px] text-zinc-500">
                Acumulado hoy: {consumed.caffeineMg} mg.
              </p>
            </div>
          )}

          {profile.optionalModules.fiberMedicationSpacing && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-1.5">
              <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                <Pill className="w-4 h-4" />
                Control Fibra Soluble (Psyllium) y Fármacos
              </div>
              {medConflicts.length === 0 ? (
                <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                  Sin conflictos horarios detectados hoy. Recuerda acompañar psyllium con &ge; 240 mL de agua.
                </p>
              ) : (
                medConflicts.map((c, idx) => (
                  <p key={idx} className="text-xs text-amber-300">
                    {c.message}
                  </p>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Bitácora de hoy, por comida */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Hoy ({todayLogs.length})</h4>
          <button type="button" onClick={copyYesterday} className="text-xs text-sky-300 flex items-center gap-1">
            <Copy className="w-3.5 h-3.5" /> Copiar ayer
          </button>
        </div>
        {todayLogs.length === 0 ? (
          <p className="text-xs text-zinc-500">Aún no has registrado comidas hoy.</p>
        ) : (
          SLOT_ORDER.filter((slot) => slotTotals[slot]).map((slot) => {
            const t = slotTotals[slot]!;
            return (
              <div key={slot}>
                <div className="flex items-baseline justify-between border-b border-zinc-800 pb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">{SLOT_LABEL[slot]}</span>
                  <span className="font-mono text-xs text-zinc-400">
                    {Math.round(t.kcal)} kcal · P {Math.round(t.proteinG)} · C {Math.round(t.carbsG)} · G {Math.round(t.fatG)}
                  </span>
                </div>
                <div className="divide-y divide-zinc-900">
                  {todayLogs
                    .filter((l) => l.slot === slot)
                    .map((item) => (
                      <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="text-zinc-100 font-medium">{item.foodNameSnapshot}</span>
                          <span className="text-zinc-500 ml-1.5">
                            ({item.portionLabel ? `${item.portionLabel} - ` : ''}
                            {item.grams}g)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-zinc-300">{item.kcal} kcal</span>
                          <button type="button" aria-label="Eliminar registro" onClick={() => onDeleteFoodLog(item)} className="text-zinc-600 hover:text-zinc-200 p-1">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};