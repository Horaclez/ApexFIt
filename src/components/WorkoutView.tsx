import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Disc,
  Dumbbell,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { ExercisePicker } from './ExercisePicker';
import { HypopressiveTimer, RestTimer } from './WorkoutTimers';
import { metValueForCode, netKcalFromMet, calculateAgeYears } from '../engine/metabolic';
import { cancelRestNotification, scheduleRestNotification } from '../engine/notifications';
import { detectRecords } from '../engine/records';
import { parseShorthandWorkout } from '../engine/shorthandParser';
import {
  calculateEstimated1Rm,
  calculatePlateBreakdown,
  suggestNextProgression,
} from '../engine/strength';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  Exercise,
  GymProfile,
  JointRegion,
  JointSubstitution,
  Laterality,
  SetLog,
  SetTag,
  TemplateExercise,
  UserProfile,
  WorkoutSession,
  WorkoutTemplate,
} from '../types/domain';
import { uuid } from '../utils/id';

interface Props {
  profile: UserProfile;
  currentWeightKg: number;
  gymProfiles: GymProfile[];
  exercises: Exercise[];
  substitutions: JointSubstitution[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  onSaveSession: (session: WorkoutSession) => Promise<void>;
  onUpdateTemplate: (template: WorkoutTemplate) => Promise<void>;
  onAddTemplate: (template: WorkoutTemplate) => Promise<void>;
  onAddExercise: (exercise: Exercise) => Promise<void>;
  /** Rutina elegida (controlada desde afuera para poder abrirla desde "Mis rutinas"). */
  selectedTemplateId: string;
  onSelectTemplate: (id: string) => void;
  /** false cuando la pestaña está oculta (la sesión sigue viva, pero no mantiene la pantalla encendida). */
  active: boolean;
}

const FALLBACK_GYM: GymProfile = {
  id: 'fallback',
  name: 'Estándar',
  environment: 'gym',
  availableBarsKg: [20],
  availablePlatesKg: [20, 15, 10, 5, 2.5, 1.25],
  minMachineIncrementKg: 2.5,
  unit: 'kg',
  updatedAt: new Date().toISOString(),
};

/** Cardio, hipopresivos y ejercicios "(min)" se registran en minutos, sin peso. */
function isTimeBased(ex: Exercise | undefined): boolean {
  if (!ex) return false;
  return ex.pattern === 'cardio' || ex.pattern === 'hypopressive' || /\(min\)/i.test(ex.name);
}

/** Series iniciales de un ejercicio, copiando la última sesión registrada en ese gimnasio. */
function buildSetsFor(
  exerciseId: string,
  exercise: Exercise | undefined,
  tplItem: TemplateExercise | undefined,
  count: number,
  history: WorkoutSession[],
  gymId: string | undefined
): SetLog[] {
  const prevSessions = history
    .filter((s) => !s.isDeleted && s.gymProfileId === gymId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  let prevSets: SetLog[] = [];
  for (const s of prevSessions) {
    const found = s.sets.filter((set) => set.exerciseId === exerciseId && set.tag !== 'W');
    if (found.length > 0) {
      prevSets = found;
      break;
    }
  }

  const timed = isTimeBased(exercise);
  const defaultWeight = timed || exercise?.equipment === 'bodyweight' ? 0 : 20;

  return Array.from({ length: count }, (_, i) => {
    const ref = prevSets[i] ?? prevSets[prevSets.length - 1];
    const weightKg = timed ? 0 : ref ? ref.weightKg : defaultWeight;
    const reps = ref ? ref.reps : tplItem?.repMin ?? (timed ? 20 : 10);
    const rir = ref ? ref.rir : tplItem?.targetRir ?? 2;
    return {
      id: uuid(),
      exerciseId,
      setOrder: i + 1,
      tag: 'N' as SetTag,
      side: 'B' as Laterality,
      weightKg,
      reps,
      rir,
      estimated1Rm: timed ? 0 : calculateEstimated1Rm(weightKg, reps, rir).average,
      completed: false,
    };
  });
}

export const WorkoutView: React.FC<Props> = ({
  profile,
  currentWeightKg,
  gymProfiles,
  exercises,
  substitutions,
  templates,
  sessions,
  onSaveSession,
  onUpdateTemplate,
  onAddTemplate,
  onAddExercise,
  selectedTemplateId,
  onSelectTemplate,
  active,
}) => {
  const visibleTemplates = useMemo(() => templates.filter((t) => !t.isDeleted), [templates]);

  const [selectedGymId, setSelectedGymId] = useState(gymProfiles[0]?.id ?? '');
  const [activeSets, setActiveSets] = useState<SetLog[]>([]);
  const [painFlags, setPainFlags] = useState<JointRegion[]>([]);
  // Ejercicio sustituido en esta sesión -> ejercicio original de la rutina (la rutina NO se modifica)
  const [swapOrigin, setSwapOrigin] = useState<Record<string, string>>({});

  const [shorthandText, setShorthandText] = useState('');
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);

  const [plateTargetKg, setPlateTargetKg] = useState(100);
  const [plateBarKg, setPlateBarKg] = useState(20);
  const [showPlateCalc, setShowPlateCalc] = useState(false);

  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [keepAwake, setKeepAwake] = useState(true);

  const sessionStartRef = useRef<string | null>(null);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;

  useWakeLock(keepAwake && active);

  const showNotice = useCallback((text: string, tone: 'ok' | 'warn' = 'ok') => {
    setNotice({ text, tone });
    window.setTimeout(() => setNotice((cur) => (cur?.text === text ? null : cur)), 7000);
  }, []);

  const activeGym = useMemo(
    () => gymProfiles.find((g) => g.id === selectedGymId) ?? gymProfiles[0],
    [gymProfiles, selectedGymId]
  );
  const activeTemplate = useMemo(
    () => visibleTemplates.find((t) => t.id === selectedTemplateId) ?? visibleTemplates[0],
    [visibleTemplates, selectedTemplateId]
  );
  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const generateFromTemplate = useCallback(
    (tpl: WorkoutTemplate | undefined, gymId: string | undefined, history: WorkoutSession[]) => {
      if (!tpl) return [];
      const exMap = new Map(exercisesRef.current.map((e) => [e.id, e]));
      return tpl.exercises.flatMap((item) =>
        buildSetsFor(item.exerciseId, exMap.get(item.exerciseId), item, item.targetSets, history, gymId)
      );
    },
    []
  );

  // Se regenera SOLO al cambiar de rutina o de gimnasio (antes también reiniciaba al editar la rutina o al guardar)
  useEffect(() => {
    setActiveSets(generateFromTemplate(activeTemplate, activeGym?.id, sessionsRef.current));
    setSwapOrigin({});
    setPainFlags([]);
    sessionStartRef.current = null;
  }, [activeTemplate?.id, activeGym?.id, generateFromTemplate]);

  const hasProgress = activeSets.some((s) => s.completed);

  const requestChange = (apply: () => void) => {
    if (hasProgress && !window.confirm('Tienes series completadas sin guardar. ¿Cambiar y perderlas?')) return;
    apply();
  };

  const originalOf = (exerciseId: string) => swapOrigin[exerciseId] ?? exerciseId;
  const templateItemFor = (exerciseId: string) =>
    activeTemplate?.exercises.find((te) => te.exerciseId === originalOf(exerciseId));

  // Cada cambio del descanso también programa (o cancela) el aviso nativo: suena con la pantalla apagada
  const handleRestChange = useCallback((endsAt: number | null) => {
    setRestEndsAt(endsAt);
    if (endsAt === null) void cancelRestNotification();
    else void scheduleRestNotification(Math.max(1, Math.round((endsAt - Date.now()) / 1000)) + 1);
  }, []);

  const markStarted = () => {
    if (!sessionStartRef.current) sessionStartRef.current = new Date().toISOString();
  };

  // ---------- Series ----------
  const handleSetChange = (setId: string, patch: Partial<SetLog>) => {
    const current = activeSets.find((s) => s.id === setId);
    if (!current) return;
    const updated: SetLog = { ...current, ...patch };
    updated.estimated1Rm = isTimeBased(exerciseMap.get(updated.exerciseId))
      ? 0
      : calculateEstimated1Rm(updated.weightKg, updated.reps, updated.rir).average;

    setActiveSets((prev) => prev.map((s) => (s.id === setId ? updated : s)));

    if (patch.completed === true && !current.completed) {
      markStarted();
      if (!isTimeBased(exerciseMap.get(current.exerciseId))) {
        const rest = templateItemFor(current.exerciseId)?.restSeconds ?? 90;
        handleRestChange(Date.now() + rest * 1000);
      }
    }
  };

  const handleAddSet = (exerciseId: string) => {
    const existing = activeSets.filter((s) => s.exerciseId === exerciseId);
    const last = existing[existing.length - 1];
    const timed = isTimeBased(exerciseMap.get(exerciseId));
    const weightKg = last ? last.weightKg : timed ? 0 : 20;
    const reps = last ? last.reps : timed ? 20 : 10;
    const rir = last ? last.rir : 2;
    const newSet: SetLog = {
      id: uuid(),
      exerciseId,
      setOrder: existing.length + 1,
      tag: 'N',
      side: last?.side ?? 'B',
      weightKg,
      reps,
      rir,
      estimated1Rm: timed ? 0 : calculateEstimated1Rm(weightKg, reps, rir).average,
      completed: false,
    };
    // Insertar justo después de la última serie de ese ejercicio
    setActiveSets((prev) => {
      const idx = prev.map((s) => s.exerciseId).lastIndexOf(exerciseId);
      const copy = [...prev];
      copy.splice(idx + 1, 0, newSet);
      return copy;
    });
  };

  const handleRemoveSet = (setId: string) => {
    setActiveSets((prev) => {
      const target = prev.find((s) => s.id === setId);
      if (!target) return prev;
      return prev.filter((s) => s.id !== setId);
    });
  };

  const handleShorthandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseShorthandWorkout(shorthandText, exercises);
    if (!parsed) {
      showNotice('No reconocí el ejercicio o el formato. Prueba: "Prensa 4x10 140kg RIR2" o "Caminata inclinada 35min".', 'warn');
      return;
    }
    const baseOrder = activeSets.filter((s) => s.exerciseId === parsed.exercise.id).length;
    const newLogs: SetLog[] = parsed.sets.map((s, idx) => ({
      ...s,
      id: uuid(),
      exerciseId: parsed.exercise.id,
      setOrder: baseOrder + idx + 1,
    }));
    markStarted();
    setActiveSets((prev) => [...prev, ...newLogs]);
    setShorthandText('');
    const first = newLogs[0];
    showNotice(
      isTimeBased(parsed.exercise)
        ? `Agregado: ${parsed.exercise.name}, ${first.reps} min.`
        : `Agregadas ${newLogs.length} series de ${parsed.exercise.name} (${first.weightKg} kg × ${first.reps}).`
    );
  };

  // ---------- Molestia articular: cambio solo para esta sesión ----------
  const handleJointSwap = (sourceExerciseId: string, substituteExerciseId: string, joint: JointRegion) => {
    setPainFlags((prev) => (prev.includes(joint) ? prev : [...prev, joint]));
    const origin = originalOf(sourceExerciseId);
    const tplItem = activeTemplate?.exercises.find((te) => te.exerciseId === origin);
    const count = Math.max(1, activeSets.filter((s) => s.exerciseId === sourceExerciseId).length);
    const replacement = buildSetsFor(
      substituteExerciseId,
      exerciseMap.get(substituteExerciseId),
      tplItem,
      count,
      sessionsRef.current,
      activeGym?.id
    );
    setActiveSets((prev) => {
      const idx = prev.findIndex((s) => s.exerciseId === sourceExerciseId);
      const without = prev.filter((s) => s.exerciseId !== sourceExerciseId);
      const copy = [...without];
      copy.splice(Math.max(0, idx), 0, ...replacement);
      return copy;
    });
    setSwapOrigin((prev) => ({ ...prev, [substituteExerciseId]: origin }));
    showNotice('Ejercicio cambiado solo para hoy. Tu rutina no se modificó.');
  };

  // ---------- Notas por (rutina + ejercicio) ----------
  const saveTemplateNote = async (exerciseId: string, note: string) => {
    if (!activeTemplate) return;
    const origin = originalOf(exerciseId);
    const item = activeTemplate.exercises.find((te) => te.exerciseId === origin);
    if (!item || item.templateNote === note) return;
    await onUpdateTemplate({
      ...activeTemplate,
      exercises: activeTemplate.exercises.map((te) =>
        te.exerciseId === origin ? { ...te, templateNote: note } : te
      ),
      updatedAt: new Date().toISOString(),
    });
  };

  // ---------- Finalizar ----------
  const handleFinishSession = async () => {
    const completedSets = activeSets.filter((s) => s.completed);
    if (completedSets.length === 0) {
      showNotice('Marca al menos una serie como completada para guardar la sesión.', 'warn');
      return;
    }

    const started = sessionStartRef.current ?? new Date(Date.now() - 20 * 60000).toISOString();
    const elapsedMinutes = Math.max(5, Math.round((Date.now() - new Date(started).getTime()) / 60000));
    const ageYears = calculateAgeYears(profile.birthDate);

    // MET promedio ponderado por la cantidad de series de cada ejercicio (antes solo contaba el primero)
    const metBySet = completedSets.map((s) =>
      metValueForCode(exerciseMap.get(s.exerciseId)?.defaultMetCode ?? '02054')
    );
    const avgMet = metBySet.reduce((a, b) => a + b, 0) / metBySet.length;
    const netMetKcal = netKcalFromMet(avgMet, currentWeightKg, elapsedMinutes, ageYears);

    const session: WorkoutSession = {
      id: uuid(),
      templateId: activeTemplate?.id,
      gymProfileId: activeGym?.id ?? 'gym-commercial-default',
      startedAt: started,
      endedAt: new Date().toISOString(),
      durationMinutes: elapsedMinutes,
      netMetKcal,
      painFlags,
      sets: completedSets,
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    };

    const records = detectRecords(session, sessionsRef.current);
    await onSaveSession(session);
    const recordText = records.length
      ? ' Nuevo récord: ' +
        records
          .slice(0, 3)
          .map((r) => `${exerciseMap.get(r.exerciseId)?.name ?? 'Ejercicio'} ${r.kind === 'e1rm' ? '1RM' : 'peso'} ${r.value} kg (antes ${r.previous})`)
          .join(' · ')
      : '';
    showNotice(`Sesión guardada (${elapsedMinutes} min). Gasto neto estimado: +${netMetKcal} kcal.${recordText}`);

    // Reiniciar la pizarra con el historial actualizado (la sesión recién guardada ya cuenta)
    sessionStartRef.current = null;
    setPainFlags([]);
    setSwapOrigin({});
    handleRestChange(null);
    setActiveSets(generateFromTemplate(activeTemplate, activeGym?.id, [...sessionsRef.current, session]));
  };

  const handleHypoComplete = async (minutes: number) => {
    const exercise = exercises.find((e) => e.id === 'ex-hypopressive-session');
    if (!exercise) return;
    const ageYears = calculateAgeYears(profile.birthDate);
    const netMetKcal = netKcalFromMet(metValueForCode(exercise.defaultMetCode), currentWeightKg, minutes, ageYears);
    await onSaveSession({
      id: uuid(),
      gymProfileId: activeGym?.id ?? 'gym-commercial-default',
      startedAt: new Date(Date.now() - minutes * 60000).toISOString(),
      endedAt: new Date().toISOString(),
      durationMinutes: minutes,
      netMetKcal,
      painFlags: [],
      sets: [
        {
          id: uuid(),
          exerciseId: exercise.id,
          setOrder: 1,
          tag: 'N',
          side: 'B',
          weightKg: 0,
          reps: minutes,
          rir: 3,
          estimated1Rm: 0,
          completed: true,
        },
      ],
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    });
    showNotice('¡Sesión de hipopresivos completada y registrada!');
  };

  // ---------- Agregar ejercicio / guardar rutina ----------
  const handlePickExercise = (exercise: Exercise) => {
    const sets = buildSetsFor(
      exercise.id,
      exercise,
      undefined,
      isTimeBased(exercise) ? 1 : 3,
      sessionsRef.current,
      activeGym?.id
    );
    setActiveSets((prev) => [...prev, ...sets]);
    setShowPicker(false);
  };

  const handleSaveAsTemplate = async () => {
    const name = saveTemplateName.trim();
    if (!name || activeSets.length === 0) return;
    const orderedIds = Array.from(new Set(activeSets.map((s) => s.exerciseId)));
    const tpl: WorkoutTemplate = {
      id: uuid(),
      name,
      gymProfileId: activeGym?.id ?? 'gym-commercial-default',
      exercises: orderedIds.map((id) => {
        const sets = activeSets.filter((s) => s.exerciseId === id);
        const timed = isTimeBased(exerciseMap.get(id));
        const reps = sets[0]?.reps ?? 10;
        return {
          exerciseId: id,
          targetSets: sets.length,
          repMin: timed ? reps : Math.max(1, reps - 2),
          repMax: timed ? reps : reps + 2,
          targetRir: 2,
          restSeconds: 90,
          templateNote: '',
        };
      }),
      sortOrder: templates.length + 1,
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    };
    await onAddTemplate(tpl);
    setSaveTemplateName('');
    onSelectTemplate(tpl.id);
    showNotice(`Rutina "${name}" guardada.`);
  };

  const plateResult = useMemo(
    () =>
      calculatePlateBreakdown(
        plateTargetKg,
        plateBarKg,
        activeGym?.availablePlatesKg ?? [20, 15, 10, 5, 2.5, 1.25]
      ),
    [plateTargetKg, plateBarKg, activeGym]
  );

  const uniqueExerciseIds = useMemo(() => {
    const ids: string[] = [];
    for (const s of activeSets) if (!ids.includes(s.exerciseId)) ids.push(s.exerciseId);
    return ids;
  }, [activeSets]);

  const sideOptions: Laterality[] = ['B', 'L', 'R'];

  return (
    <div className="space-y-4 pb-24">
      {/* Barra superior de entorno y rutina */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Dumbbell className="w-5 h-5 text-emerald-400" />
          <select
            value={selectedGymId}
            onChange={(e) => requestChange(() => setSelectedGymId(e.target.value))}
            className="bg-zinc-900 text-zinc-100 text-sm rounded-lg px-2.5 py-1.5 border border-zinc-700"
          >
            {gymProfiles.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <select
            value={activeTemplate?.id ?? ''}
            onChange={(e) => requestChange(() => onSelectTemplate(e.target.value))}
            className="bg-zinc-900 text-zinc-100 text-sm rounded-lg px-2.5 py-1.5 border border-zinc-700 max-w-[14rem]"
          >
            {visibleTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPlateCalc((v) => !v)}
            className="flex items-center gap-1.5 text-xs bg-zinc-900 hover:bg-zinc-800 text-zinc-200 px-3 py-2 rounded-lg border border-zinc-700"
          >
            <Disc className="w-4 h-4 text-sky-400" />
            Discos
          </button>
          <button
            type="button"
            onClick={handleFinishSession}
            className="flex items-center gap-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 rounded-lg"
          >
            <Check className="w-4 h-4" />
            Finalizar sesión
          </button>
        </div>
      </div>

      {notice && (
        <p
          className={`text-xs rounded-lg px-3 py-2 border ${
            notice.tone === 'ok'
              ? 'text-emerald-300 bg-emerald-950/30 border-emerald-900/60'
              : 'text-amber-200 bg-amber-950/40 border-amber-800/60'
          }`}
        >
          {notice.text}
        </p>
      )}

      {/* Calculadora de Discos */}
      {showPlateCalc && (
        <div className="bg-zinc-950 border border-sky-900/60 rounded-xl p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs font-semibold text-sky-400">Calculadora de discos ({activeGym?.name})</span>
            <span className="text-xs text-zinc-400">Discos: {activeGym?.availablePlatesKg.join(', ')} kg</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-zinc-300 flex items-center gap-1.5">
              Objetivo (kg):
              <input
                type="number"
                step="2.5"
                value={plateTargetKg}
                onChange={(e) => setPlateTargetKg(Number(e.target.value))}
                className="w-20 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-sm text-white"
              />
            </label>
            <label className="text-xs text-zinc-300 flex items-center gap-1.5">
              Barra:
              <select
                value={plateBarKg}
                onChange={(e) => setPlateBarKg(Number(e.target.value))}
                className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-sm text-white"
              >
                {(activeGym?.availableBarsKg ?? [20, 15, 10]).map((b) => (
                  <option key={b} value={b}>
                    {b} kg
                  </option>
                ))}
              </select>
            </label>
            <div className="text-sm font-mono text-emerald-300">
              Por lado: {plateResult.perSide.length > 0 ? plateResult.perSide.map((p) => `[${p}]`).join(' ') : 'solo barra'}
              {plateResult.remainderKg > 0 && (
                <span className="text-amber-400 text-xs ml-2">(faltan {plateResult.remainderKg} kg con tus discos)</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Texto rápido */}
      <form onSubmit={handleShorthandSubmit} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={shorthandText}
          onChange={(e) => setShorthandText(e.target.value)}
          placeholder='Texto rápido: "Prensa 4x10 140kg RIR2" · "Caminata inclinada 35min"'
          className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          className="bg-zinc-800 hover:bg-zinc-700 text-emerald-400 text-xs font-semibold px-4 py-2 rounded-lg border border-zinc-700"
        >
          + Agregar series
        </button>
      </form>

      {/* Temporizadores */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <RestTimer endsAt={restEndsAt} onChange={handleRestChange} />
        {profile.optionalModules.hypopressiveTimer && <HypopressiveTimer onComplete={handleHypoComplete} />}
      </div>

      <label className="flex items-center gap-2 text-[11px] text-zinc-500 px-1">
        <input type="checkbox" checked={keepAwake} onChange={(e) => setKeepAwake(e.target.checked)} />
        Mantener la pantalla encendida mientras entreno
      </label>

      {/* Ejercicios */}
      <div className="space-y-4">
        {uniqueExerciseIds.length === 0 && (
          <p className="text-xs text-zinc-500 bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            Esta rutina no tiene ejercicios todavía. Agrega uno con el botón de abajo o usa el texto rápido.
          </p>
        )}

        {uniqueExerciseIds.map((exId) => {
          const exercise = exerciseMap.get(exId);
          if (!exercise) return null;

          const timed = isTimeBased(exercise);
          const tplItem = templateItemFor(exId);
          const isSwapped = Boolean(swapOrigin[exId]);
          const sets = activeSets.filter((s) => s.exerciseId === exId);
          const availableSubs = substitutions
            .filter((sub) => sub.sourceExerciseId === exId)
            .sort((a, b) => a.priorityRank - b.priorityRank);
          const bestE1rm = Math.max(0, ...sets.filter((s) => s.completed && s.tag !== 'W').map((s) => s.estimated1Rm));

          const progressionHint = timed
            ? null
            : suggestNextProgression(
                sets,
                tplItem?.repMin ?? 8,
                tplItem?.repMax ?? 12,
                tplItem?.targetRir ?? 2,
                activeGym ?? FALLBACK_GYM,
                exercise.equipment === 'barbell'
              );

          return (
            <div key={exId} className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-2xl leading-tight text-white flex flex-wrap items-center gap-2">
                    {exercise.name}
                    <span className="text-[11px] font-normal px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
                      {exercise.primaryMuscle}
                    </span>
                  </h3>
                  {isSwapped && <p className="text-[11px] text-amber-300 mt-0.5">Cambio solo para hoy</p>}
                  {bestE1rm > 0 && <p className="text-[11px] text-zinc-500 mt-0.5">Mejor e1RM de hoy: {bestE1rm} kg</p>}
                </div>

                {availableSubs.length > 0 && (
                  <details className="w-full">
                    <summary className="cursor-pointer list-none text-[11px] text-amber-400 flex items-center gap-1 select-none">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      ¿Molestia articular? <span className="text-zinc-500">Ver alternativas</span>
                    </summary>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {availableSubs.map((sub) => {
                        const subEx = exerciseMap.get(sub.substituteExerciseId);
                        if (!subEx) return null;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            title={sub.rationale}
                            onClick={() => handleJointSwap(exId, sub.substituteExerciseId, sub.joint)}
                            className="text-[11px] bg-amber-950/60 hover:bg-amber-900/70 text-amber-200 border border-amber-800/70 px-2 py-1 rounded flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            {subEx.name}
                          </button>
                        );
                      })}
                    </div>
                  </details>
                )}
              </div>

              {/* Nota técnica propia de esta rutina */}
              {tplItem && !isSwapped && (
                <input
                  key={`${activeTemplate?.id}-${exId}`}
                  type="text"
                  defaultValue={tplItem.templateNote}
                  onBlur={(e) => saveTemplateNote(exId, e.target.value)}
                  placeholder="Nota técnica de este ejercicio en esta rutina..."
                  className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 placeholder-zinc-600"
                />
              )}

              {/* Grilla de series */}
              <div className="space-y-1.5">
                <div
                  className={`grid ${
                    timed ? 'grid-cols-[3.2rem_1fr_2.8rem]' : 'grid-cols-[3.2rem_2.8rem_1fr_3.6rem_3.2rem_2.5rem]'
                  } gap-1.5 text-[11px] text-zinc-500 px-1.5 font-medium`}
                >
                  <div>Serie</div>
                  {!timed && <div>Lado</div>}
                  {!timed && <div>Peso kg</div>}
                  <div>{timed ? 'Minutos' : 'Reps'}</div>
                  {!timed && <div>RIR</div>}
                  <div className="text-right">OK</div>
                </div>

                {sets.map((s) => (
                  <div
                    key={s.id}
                    className={`grid ${
                      timed ? 'grid-cols-[3.2rem_1fr_2.8rem]' : 'grid-cols-[3.2rem_2.8rem_1fr_3.6rem_3.2rem_2.5rem]'
                    } items-center gap-1.5 p-1.5 rounded-lg border ${
                      s.completed ? 'bg-emerald-950/25 border-emerald-800/50' : 'bg-zinc-900/80 border-zinc-800'
                    }`}
                  >
                    <select
                      value={s.tag}
                      onChange={(e) => handleSetChange(s.id, { tag: e.target.value as SetTag })}
                      className="bg-zinc-950 text-xs font-bold text-zinc-200 rounded px-1 py-2 border border-zinc-700"
                    >
                      <option value="N">{s.setOrder}</option>
                      <option value="W">W</option>
                      <option value="D">D</option>
                      <option value="F">F</option>
                      <option value="P">P</option>
                      <option value="M">M</option>
                    </select>

                    {!timed && (
                      <select
                        value={s.side}
                        onChange={(e) => handleSetChange(s.id, { side: e.target.value as Laterality })}
                        className="bg-zinc-950 text-xs text-zinc-300 rounded px-1 py-2 border border-zinc-700"
                      >
                        {sideOptions.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    )}

                    {!timed && (
                      <input
                        type="number"
                        inputMode="decimal"
                        step="1.25"
                        min={0}
                        value={s.weightKg}
                        onChange={(e) => handleSetChange(s.id, { weightKg: Math.max(0, Number(e.target.value)) })}
                        className="w-full min-w-0 bg-zinc-950 text-white font-mono text-base font-bold rounded px-1.5 py-1.5 border border-zinc-700 text-center"
                      />
                    )}

                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={s.reps}
                      onChange={(e) => handleSetChange(s.id, { reps: Math.max(0, Number(e.target.value)) })}
                      className="w-full min-w-0 bg-zinc-950 text-white font-mono text-base font-bold rounded px-1 py-1.5 border border-zinc-700 text-center"
                    />

                    {!timed && (
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={5}
                        value={s.rir}
                        onChange={(e) =>
                          handleSetChange(s.id, { rir: Math.max(0, Math.min(5, Number(e.target.value))) })
                        }
                        className="w-full min-w-0 bg-zinc-950 text-zinc-200 font-mono text-sm rounded px-1 py-1.5 border border-zinc-700 text-center"
                      />
                    )}

                    <button
                      key={`${s.id}-${s.completed}`}
                      type="button"
                      aria-label={s.completed ? 'Marcar como pendiente' : 'Marcar como completada'}
                      onClick={() => handleSetChange(s.id, { completed: !s.completed })}
                      className={`h-9 rounded-lg flex items-center justify-center border ${
                        s.completed
                          ? 'animate-pop bg-emerald-500 border-emerald-400 text-black'
                          : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddSet(exId)}
                    className="text-xs text-zinc-300 hover:text-white bg-zinc-900 px-3 py-2 rounded-lg border border-zinc-800 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar serie
                  </button>
                  {sets.length > 1 && (
                    <button
                      type="button"
                      aria-label="Quitar la última serie"
                      onClick={() => handleRemoveSet(sets[sets.length - 1].id)}
                      className="text-xs text-zinc-500 hover:text-zinc-300 bg-zinc-900 px-2.5 py-2 rounded-lg border border-zinc-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {progressionHint && (
                  <div className="text-[11px] text-sky-300 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 shrink-0" />
                    {progressionHint}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Agregar ejercicio y guardar rutina */}
      {showPicker ? (
        <ExercisePicker
          exercises={exercises}
          onPick={handlePickExercise}
          onCreate={onAddExercise}
          onClose={() => setShowPicker(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setShowPicker(true)}
          className="w-full bg-zinc-950 hover:bg-zinc-900 border border-dashed border-zinc-700 text-zinc-300 text-sm font-semibold py-3 rounded-xl flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4 text-emerald-400" />
          Agregar ejercicio
        </button>
      )}

      {activeSets.length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={saveTemplateName}
            onChange={(e) => setSaveTemplateName(e.target.value)}
            placeholder="Guardar esta sesión como rutina nueva..."
            className="flex-1 min-w-[10rem] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={handleSaveAsTemplate}
            disabled={!saveTemplateName.trim()}
            className="bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 border border-zinc-700 text-emerald-300 text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            Guardar rutina
          </button>
        </div>
      )}
    </div>
  );
};
