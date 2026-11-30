import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Dumbbell, MapPin, Settings, ShieldAlert, Utensils, Wifi, WifiOff } from 'lucide-react';
import { LockScreen } from './components/LockScreen';
import { NutritionView } from './components/NutritionView';
import { Onboarding, OnboardingResult } from './components/Onboarding';
import { OutdoorView } from './components/OutdoorView';
import { ProgressView } from './components/ProgressView';
import { SettingsView } from './components/SettingsView';
import { TrainView } from './components/TrainView';
import { ApexMark } from './components/ui';
import { DEFAULT_USER_PROFILE } from './db/seeds';
import { saveTextFile } from './db/fileExport';
import { db, StoreName } from './db/storage';
import { calculateAgeYears } from './engine/metabolic';
import { syncReminders } from './engine/notifications';
import { programToTemplates } from './engine/programs';
import {
  BodyMeasurement,
  BodyMetricLog,
  Exercise,
  FoodItem,
  FoodLog,
  GymProfile,
  HouseholdPortion,
  JointSubstitution,
  MealPlanRecipe,
  MedicationSchedule,
  OutdoorActivity,
  ProgressPhoto,
  SavedRoute,
  StrengthGoal,
  UserProfile,
  WorkoutSession,
  WorkoutTemplate,
} from './types/domain';
import { autoBackupNative, daysSinceBackup, markBackupDone } from './utils/backup';
import { localDateISO } from './utils/id';
import { hasPin } from './utils/pin';

type Tab = 'workout' | 'nutrition' | 'outdoor' | 'analytics' | 'settings';

const TABS: { id: Tab; label: string; short: string; icon: React.ReactNode }[] = [
  { id: 'workout', label: 'Entrenar', short: 'Entrenar', icon: <Dumbbell className="w-5 h-5" /> },
  { id: 'nutrition', label: 'Nutrición', short: 'Nutrición', icon: <Utensils className="w-5 h-5" /> },
  { id: 'outdoor', label: 'Aire libre', short: 'Aire libre', icon: <MapPin className="w-5 h-5" /> },
  { id: 'analytics', label: 'Progreso', short: 'Progreso', icon: <BarChart3 className="w-5 h-5" /> },
  { id: 'settings', label: 'Ajustes', short: 'Ajustes', icon: <Settings className="w-5 h-5" /> },
];

const RELOCK_AFTER_MS = 60_000;

/** Reemplaza (por id) o agrega un elemento en una lista. */
function upsertList<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

export function App() {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('workout');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [locked, setLocked] = useState(() => hasPin());
  const [backupDue, setBackupDue] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [gymProfiles, setGymProfiles] = useState<GymProfile[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [substitutions, setSubstitutions] = useState<JointSubstitution[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [bodyMetrics, setBodyMetrics] = useState<BodyMetricLog[]>([]);
  const [foodItems, setFoodItems] = useState<FoodItem[]>([]);
  const [portions, setPortions] = useState<HouseholdPortion[]>([]);
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>([]);
  const [medications, setMedications] = useState<MedicationSchedule[]>([]);
  const [activities, setActivities] = useState<OutdoorActivity[]>([]);
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [goals, setGoals] = useState<StrengthGoal[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [recipes, setRecipes] = useState<MealPlanRecipe[]>([]);

  const loadAll = useCallback(async () => {
    try {
      await db.initWithSeeds();
      const [profiles, gyms, exs, subs, tpls, sess, metrics, foods, ports, fLogs, meds, acts, rts, gls, meas, phs, recs] =
        await Promise.all([
          db.getAll<UserProfile>('profile'),
          db.getAll<GymProfile>('gymProfiles'),
          db.getAll<Exercise>('exercises'),
          db.getAll<JointSubstitution>('substitutions'),
          db.getAll<WorkoutTemplate>('templates'),
          db.getAll<WorkoutSession>('sessions'),
          db.getAll<BodyMetricLog>('bodyMetrics'),
          db.getAll<FoodItem>('foodItems'),
          db.getAll<HouseholdPortion>('portions'),
          db.getAll<FoodLog>('foodLogs'),
          db.getAll<MedicationSchedule>('medications'),
          db.getAll<OutdoorActivity>('outdoorActivities'),
          db.getAll<SavedRoute>('routes'),
          db.getAll<StrengthGoal>('goals'),
          db.getAll<BodyMeasurement>('measurements'),
          db.getAll<ProgressPhoto>('photos'),
          db.getAll<MealPlanRecipe>('recipes'),
        ]);

      if (profiles[0]) setProfile(profiles[0]);
      setGymProfiles(gyms);
      setExercises(exs);
      setSubstitutions(subs);
      setTemplates(tpls.sort((a, b) => a.sortOrder - b.sortOrder));
      setSessions(sess);
      setBodyMetrics(metrics);
      setFoodItems(foods);
      setPortions(ports);
      setFoodLogs(fLogs);
      setMedications(meds);
      setActivities(acts);
      setRoutes(rts);
      setGoals(gls);
      setMeasurements(meas);
      setPhotos(phs);
      setRecipes(recs);
      setLoadError(null);
      setReady(true);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'No se pudo abrir la base de datos local.');
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const onNet = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, [loadAll]);

  // Bloqueo con PIN: se vuelve a pedir si la app estuvo un minuto o más en segundo plano
  const hiddenAtRef = useRef<number | null>(null);
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current && hasPin() && Date.now() - hiddenAtRef.current >= RELOCK_AFTER_MS) {
        setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Respaldo semanal: automático en Android; en PC/web se avisa con un banner
  const backupChecked = useRef(false);
  useEffect(() => {
    if (!ready || backupChecked.current || profile.onboarded !== true) return;
    backupChecked.current = true;
    if (profile.reminders?.backup.enabled === false) return;
    const days = daysSinceBackup();
    if (days === null) {
      markBackupDone(); // punto de partida: se avisa a la semana
      return;
    }
    if (days >= 7) {
      void autoBackupNative().then((ok) => setBackupDue(!ok));
    }
  }, [ready, profile.onboarded, profile.reminders]);

  // Recordatorios locales (Android)
  useEffect(() => {
    if (ready && profile.onboarded === true) void syncReminders(profile, medications);
  }, [ready, profile, medications]);

  const currentWeightKg = [...bodyMetrics].sort((a, b) => b.date.localeCompare(a.date))[0]?.weightKg ?? 70;
  const ageYears = calculateAgeYears(profile.birthDate);

  // ---------- Guardado ----------
  const put = async <T extends { id: string }>(store: StoreName, item: T, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
    await db.put(store, item);
    setter((prev) => upsertList(prev, item));
  };

  const handleLogDaily = async (patch: { waterMl?: number; steps?: number; sleepHours?: number }) => {
    const today = localDateISO();
    const existing = bodyMetrics.find((m) => m.date === today);
    const base: BodyMetricLog = existing ?? {
      id: `bm-${today}`,
      date: today,
      weightKg: currentWeightKg,
      ewmaTrendKg: currentWeightKg,
      waterMl: 0,
      updatedAt: new Date().toISOString(),
    };
    const next = { ...base, ...patch, updatedAt: new Date().toISOString() };
    await db.put('bodyMetrics', next);
    setBodyMetrics((prev) => [...prev.filter((m) => m.date !== today), next]);
  };

  const finishOnboarding = async ({ profile: p, weightKg, program }: OnboardingResult) => {
    const now = new Date().toISOString();
    const today = localDateISO();

    // Se descartan los datos de ejemplo del primer arranque
    for (const m of bodyMetrics) await db.remove('bodyMetrics', m.id);
    const metric: BodyMetricLog = { id: `bm-${today}`, date: today, weightKg, ewmaTrendKg: weightKg, waterMl: 0, updatedAt: now };
    await db.put('bodyMetrics', metric);
    setBodyMetrics([metric]);

    if (program) {
      const gym =
        gymProfiles.find((g) => g.environment === program.program.environment) ?? gymProfiles[0];
      const examples = templates.filter((t) => !t.isDeleted && !t.programId).map((t) => ({ ...t, isDeleted: true, updatedAt: now }));
      for (const t of examples) await db.put('templates', t);
      const created = programToTemplates(program.program, gym?.id ?? 'gym-commercial-default', 1, program.daysToUse);
      for (const t of created) await db.put('templates', t);
      setTemplates((prev) => [...prev.filter((t) => !examples.some((e) => e.id === t.id)), ...examples, ...created].sort((a, b) => a.sortOrder - b.sortOrder));
    }

    await db.put('profile', p);
    setProfile(p);
    setActiveTab('workout');
  };

  const backupNow = async () => {
    await saveTextFile(await db.exportFullJson(), `apexfit-respaldo-${localDateISO()}.json`, 'application/json');
    markBackupDone();
    setBackupDue(false);
  };

  // ---------- Pantallas previas ----------
  if (locked) return <LockScreen onUnlock={() => setLocked(false)} />;

  if (loadError) {
    return (
      <div className="min-h-screen bg-black text-zinc-200 flex items-center justify-center p-6 text-center">
        <div className="max-w-sm space-y-3">
          <ApexMark className="w-12 h-12 mx-auto" />
          <h1 className="font-display text-3xl text-white">No pude abrir tus datos</h1>
          <p className="text-sm text-zinc-400">{loadError}</p>
          <p className="text-xs text-zinc-500">Si estás en una ventana privada del navegador, ábrela en una normal: ahí se guardan los datos.</p>
          <button type="button" onClick={() => void loadAll()} className="bg-emerald-500 text-black text-sm font-bold px-4 py-2 rounded-lg">
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-black text-zinc-400 flex flex-col items-center justify-center gap-3 text-sm">
        <ApexMark className="w-12 h-12 animate-pulse" />
        Preparando tus datos...
      </div>
    );
  }

  if (profile.onboarded !== true) {
    return <Onboarding profile={profile} onFinish={finishOnboarding} />;
  }

  return (
    <div className="min-h-screen bg-black text-zinc-100 flex flex-col">
      <header
        className="sticky top-0 z-20 bg-black/95 backdrop-blur border-b border-zinc-800 px-4"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.5rem)' }}
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between h-12">
          <div className="flex items-center gap-2">
            <ApexMark className="w-8 h-8" />
            <h1 className="font-display text-2xl tracking-wide text-white leading-none">
              Apex<span className="text-emerald-400">Fit</span>
            </h1>
          </div>

          <div className="flex items-center gap-4 h-full">
            <nav className="hidden md:flex items-stretch gap-1 h-full" aria-label="Secciones">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`relative px-3.5 text-sm font-semibold flex items-center gap-2 ${activeTab === t.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'}`}
                >
                  <span className="[&>svg]:w-4 [&>svg]:h-4">{t.icon}</span>
                  {t.label}
                  {activeTab === t.id && <span className="apex-tick absolute bottom-0 left-1/2 -translate-x-1/2" />}
                </button>
              ))}
            </nav>

            <span
              className={`text-[11px] px-2 py-1 rounded-full border flex items-center gap-1 ${
                isOnline ? 'bg-zinc-950 border-zinc-800 text-emerald-400' : 'bg-amber-950/40 border-amber-800 text-amber-300'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isOnline ? 'En línea' : 'Sin conexión'}
            </span>
          </div>
        </div>
      </header>

      {backupDue && (
        <div className="max-w-6xl w-full mx-auto px-3 sm:px-4 pt-3">
          <div className="flex items-center justify-between gap-3 bg-amber-950/40 border border-amber-800/60 text-amber-100 text-xs rounded-xl px-3 py-2.5">
            <span className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Han pasado 7 días o más desde tu último respaldo.
            </span>
            <span className="flex gap-2 shrink-0">
              <button type="button" onClick={backupNow} className="bg-amber-400 text-black font-bold px-3 py-1.5 rounded-lg">
                Respaldar
              </button>
              <button type="button" onClick={() => setBackupDue(false)} className="text-amber-200 px-1">
                Luego
              </button>
            </span>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 pt-4">
        {/* Entrenar y Aire libre quedan montadas: no pierdes la sesión ni el recorrido al cambiar de pestaña */}
        <div hidden={activeTab !== 'workout'}>
          <TrainView
            active={activeTab === 'workout'}
            profile={profile}
            currentWeightKg={currentWeightKg}
            gymProfiles={gymProfiles}
            exercises={exercises}
            substitutions={substitutions}
            templates={templates}
            sessions={sessions}
            onSaveSession={(s) => put('sessions', s, setSessions)}
            onSaveTemplate={(t) => put('templates', t, setTemplates)}
            onAddExercise={(e) => put('exercises', e, setExercises)}
          />
        </div>

        <div hidden={activeTab !== 'outdoor'}>
          <OutdoorView
            weightKg={currentWeightKg}
            ageYears={ageYears}
            activities={activities}
            routes={routes}
            onSaveActivity={(a) => put('outdoorActivities', a, setActivities)}
            onDeleteActivity={(a) => put('outdoorActivities', { ...a, isDeleted: true, updatedAt: new Date().toISOString() }, setActivities)}
            onSaveRoute={(r) => put('routes', r, setRoutes)}
            onDeleteRoute={(r) => put('routes', { ...r, isDeleted: true, updatedAt: new Date().toISOString() }, setRoutes)}
          />
        </div>

        {activeTab === 'nutrition' && (
          <NutritionView
            profile={profile}
            foodItems={foodItems}
            portions={portions}
            foodLogs={foodLogs}
            bodyMetrics={bodyMetrics}
            sessions={sessions}
            medications={medications}
            outdoorActivities={activities}
            onAddFoodLog={(l) => put('foodLogs', l, setFoodLogs)}
            onDeleteFoodLog={(l) => put('foodLogs', { ...l, isDeleted: true }, setFoodLogs)}
            onCacheFoodItem={async (item) => {
              if (foodItems.some((f) => f.id === item.id)) return;
              await put('foodItems', item, setFoodItems);
            }}
            onSaveFoodItem={(item) => put('foodItems', item, setFoodItems)}
            onLogBodyMetric={async (metric) => {
              // Un solo registro de peso por día (también en la base)
              for (const old of bodyMetrics.filter((m) => m.date === metric.date && m.id !== metric.id)) {
                await db.remove('bodyMetrics', old.id);
              }
              await db.put('bodyMetrics', metric);
              setBodyMetrics((prev) => [...prev.filter((m) => m.date !== metric.date), metric]);
            }}
          />
        )}

        {activeTab === 'analytics' && (
          <ProgressView
            profile={profile}
            weightKg={currentWeightKg}
            bodyMetrics={bodyMetrics}
            sessions={sessions}
            activities={activities}
            exercises={exercises}
            foodItems={foodItems}
            recipes={recipes}
            goals={goals}
            measurements={measurements}
            photos={photos}
            onDeleteSession={(s) => put('sessions', { ...s, isDeleted: true, updatedAt: new Date().toISOString() }, setSessions)}
            onSaveGoal={(g) => put('goals', g, setGoals)}
            onLogDaily={handleLogDaily}
            onSaveMeasurement={(m) => put('measurements', m, setMeasurements)}
            onSavePhoto={(p) => put('photos', p, setPhotos)}
            onSaveRecipe={(r) => put('recipes', r, setRecipes)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            profile={profile}
            medications={medications}
            onSaveProfile={async (p) => {
              await db.put('profile', p);
              setProfile(p);
            }}
            onSaveMedication={(m) => put('medications', m, setMedications)}
            onDeleteMedication={async (m) => {
              await db.remove('medications', m.id);
              setMedications((prev) => prev.filter((x) => x.id !== m.id));
            }}
            onReloadAll={loadAll}
          />
        )}
      </main>

      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-black/95 backdrop-blur border-t border-zinc-800 grid grid-cols-5"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.25rem)' }}
        aria-label="Secciones"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`relative flex flex-col items-center pt-2.5 pb-1 text-[11px] ${activeTab === t.id ? 'text-emerald-400 font-bold' : 'text-zinc-500'}`}
          >
            {activeTab === t.id && <span className="apex-tick absolute top-0 left-1/2 -translate-x-1/2" />}
            <span className="mb-0.5">{t.icon}</span>
            {t.short}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default App;
