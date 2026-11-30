import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Copy, Pencil, Play, Plus, Save, Sparkles, Trash2, X } from 'lucide-react';
import { ExercisePicker } from './ExercisePicker';
import { SubTabs } from './ui';
import { PROGRAMS, ProgramRecommendation, programToTemplates, recommendProgram } from '../engine/programs';
import { Exercise, GymProfile, TemplateExercise, TrainingProgram, WorkoutTemplate } from '../types/domain';
import { uuid } from '../utils/id';

interface Props {
  templates: WorkoutTemplate[];
  exercises: Exercise[];
  gymProfiles: GymProfile[];
  onSaveTemplate: (template: WorkoutTemplate) => Promise<void>;
  onAddExercise: (exercise: Exercise) => Promise<void>;
  onUseTemplate: (templateId: string) => void;
}

type Tab = 'mine' | 'library';

/** Campo numérico que deja borrar y reescribir sin saltar de valor. */
const NumField: React.FC<{ value: number; min: number; max: number; label: string; onCommit: (v: number) => void }> = ({
  value,
  min,
  max,
  label,
  onCommit,
}) => {
  const [text, setText] = useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  return (
    <label className="block text-[10px] text-zinc-500 text-center">
      {label}
      <input
        type="text"
        inputMode="numeric"
        value={text}
        onChange={(e) => {
          const raw = e.target.value.replace(/\D/g, '');
          setText(raw);
          const n = Number(raw);
          if (raw !== '' && n >= min && n <= max) onCommit(n);
        }}
        onBlur={() => setText(String(value))}
        className="w-full mt-0.5 bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-center font-display text-lg text-white"
      />
    </label>
  );
};

export const RoutinesView: React.FC<Props> = ({ templates, exercises, gymProfiles, onSaveTemplate, onAddExercise, onUseTemplate }) => {
  const [tab, setTab] = useState<Tab>('mine');
  const [editing, setEditing] = useState<WorkoutTemplate | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [genDays, setGenDays] = useState(3);
  const [genEnv, setGenEnv] = useState<'gym' | 'home'>('gym');
  const [genFocus, setGenFocus] = useState<'fuerza' | 'hipertrofia' | 'general'>('general');
  const [rec, setRec] = useState<ProgramRecommendation | null>(null);

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const mine = useMemo(() => templates.filter((t) => !t.isDeleted).sort((a, b) => a.sortOrder - b.sortOrder), [templates]);

  const say = (t: string) => {
    setNotice(t);
    window.setTimeout(() => setNotice(null), 6000);
  };

  const gymFor = (env: 'gym' | 'home') =>
    gymProfiles.find((g) => (env === 'home' ? g.environment === 'home' : g.environment === 'gym'))?.id ?? gymProfiles[0]?.id ?? 'gym-commercial-default';

  const loadProgram = async (program: TrainingProgram, daysToUse = program.days.length) => {
    const start = mine.length ? Math.max(...mine.map((t) => t.sortOrder)) + 1 : 1;
    const created = programToTemplates(program, gymFor(program.environment), start, daysToUse);
    for (const t of created) await onSaveTemplate(t);
    say(`Cargué ${created.length} ${created.length === 1 ? 'rutina' : 'rutinas'} de "${program.name}". Ya puedes editarlas en Mis rutinas.`);
    setTab('mine');
  };

  const duplicate = async (t: WorkoutTemplate) => {
    await onSaveTemplate({
      ...t,
      id: uuid(),
      name: `${t.name} (copia)`,
      sortOrder: Math.max(...mine.map((x) => x.sortOrder), 0) + 1,
      updatedAt: new Date().toISOString(),
    });
    say('Rutina duplicada.');
  };

  const remove = async (t: WorkoutTemplate) => {
    if (!window.confirm(`¿Eliminar la rutina "${t.name}"? Tu historial de entrenamientos se conserva.`)) return;
    await onSaveTemplate({ ...t, isDeleted: true, updatedAt: new Date().toISOString() });
  };

  const move = async (t: WorkoutTemplate, dir: -1 | 1) => {
    const idx = mine.findIndex((x) => x.id === t.id);
    const other = mine[idx + dir];
    if (!other) return;
    await onSaveTemplate({ ...t, sortOrder: other.sortOrder, updatedAt: new Date().toISOString() });
    await onSaveTemplate({ ...other, sortOrder: t.sortOrder, updatedAt: new Date().toISOString() });
  };

  // ---------- Editor ----------
  const patchExercise = (idx: number, patch: Partial<TemplateExercise>) =>
    setEditing((cur) => (cur ? { ...cur, exercises: cur.exercises.map((e, i) => (i === idx ? { ...e, ...patch } : e)) } : cur));

  const moveExercise = (idx: number, dir: -1 | 1) =>
    setEditing((cur) => {
      if (!cur) return cur;
      const list = [...cur.exercises];
      const j = idx + dir;
      if (j < 0 || j >= list.length) return cur;
      [list[idx], list[j]] = [list[j], list[idx]];
      return { ...cur, exercises: list };
    });

  const saveEditing = async () => {
    if (!editing) return;
    await onSaveTemplate({ ...editing, name: editing.name.trim() || 'Mi rutina', updatedAt: new Date().toISOString() });
    setEditing(null);
    say('Rutina guardada.');
  };

  if (editing) {
    return (
      <div className="space-y-4 pb-24">
        <div className="flex items-center justify-between gap-2">
          <input
            value={editing.name}
            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            className="flex-1 min-w-0 bg-transparent border-b border-zinc-700 font-display text-3xl text-white pb-1"
            aria-label="Nombre de la rutina"
          />
          <button type="button" onClick={() => setEditing(null)} aria-label="Cancelar edición" className="text-zinc-400 p-2">
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-zinc-400">
          Gimnasio
          <select
            value={editing.gymProfileId}
            onChange={(e) => setEditing({ ...editing, gymProfileId: e.target.value })}
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1.5 text-zinc-100"
          >
            {gymProfiles.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>

        <div className="divide-y divide-zinc-800 border-y border-zinc-800">
          {editing.exercises.map((te, idx) => {
            const ex = exMap.get(te.exerciseId);
            return (
              <div key={`${te.exerciseId}-${idx}`} className="py-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">{ex?.name ?? 'Ejercicio'}</div>
                    <div className="text-[11px] text-zinc-500">{ex?.primaryMuscle}</div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button type="button" aria-label="Subir" onClick={() => moveExercise(idx, -1)} className="p-1.5 text-zinc-400 hover:text-white">
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button type="button" aria-label="Bajar" onClick={() => moveExercise(idx, 1)} className="p-1.5 text-zinc-400 hover:text-white">
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Quitar ejercicio"
                      onClick={() => setEditing({ ...editing, exercises: editing.exercises.filter((_, i) => i !== idx) })}
                      className="p-1.5 text-zinc-500 hover:text-zinc-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  <NumField label="Series" value={te.targetSets} min={1} max={12} onCommit={(v) => patchExercise(idx, { targetSets: v })} />
                  <NumField label="Reps mín" value={te.repMin} min={1} max={60} onCommit={(v) => patchExercise(idx, { repMin: v, repMax: Math.max(te.repMax, v) })} />
                  <NumField label="Reps máx" value={te.repMax} min={1} max={60} onCommit={(v) => patchExercise(idx, { repMax: v, repMin: Math.min(te.repMin, v) })} />
                  <NumField label="RIR" value={te.targetRir} min={0} max={5} onCommit={(v) => patchExercise(idx, { targetRir: v })} />
                  <NumField label="Desc. s" value={te.restSeconds} min={10} max={600} onCommit={(v) => patchExercise(idx, { restSeconds: v })} />
                </div>
                <input
                  value={te.templateNote}
                  onChange={(e) => patchExercise(idx, { templateNote: e.target.value })}
                  placeholder="Nota técnica..."
                  className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 placeholder-zinc-600"
                />
              </div>
            );
          })}
          {editing.exercises.length === 0 && <p className="py-4 text-xs text-zinc-500">Esta rutina está vacía. Agrega ejercicios abajo.</p>}
        </div>

        {showPicker ? (
          <ExercisePicker
            exercises={exercises}
            onPick={(ex) => {
              const timed = ex.pattern === 'cardio' || /\(min\)/i.test(ex.name);
              setEditing({
                ...editing,
                exercises: [
                  ...editing.exercises,
                  { exerciseId: ex.id, targetSets: timed ? 1 : 3, repMin: timed ? 20 : 8, repMax: timed ? 30 : 12, targetRir: 2, restSeconds: 90, templateNote: '' },
                ],
              });
              setShowPicker(false);
            }}
            onCreate={onAddExercise}
            onClose={() => setShowPicker(false)}
          />
        ) : (
          <button type="button" onClick={() => setShowPicker(true)} className="w-full border border-dashed border-zinc-700 rounded-xl py-3 text-sm font-semibold text-zinc-300 flex items-center justify-center gap-2">
            <Plus className="w-4 h-4 text-emerald-400" /> Agregar ejercicio
          </button>
        )}

        <button type="button" onClick={saveEditing} className="w-full bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-xl py-3 flex items-center justify-center gap-2">
          <Save className="w-4 h-4" /> Guardar rutina
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <SubTabs
        tabs={[
          { id: 'mine' as Tab, label: `Mis rutinas (${mine.length})` },
          { id: 'library' as Tab, label: 'Biblioteca' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {notice && <p className="text-xs rounded-lg px-3 py-2 border text-emerald-300 bg-emerald-950/30 border-emerald-900/60">{notice}</p>}

      {tab === 'mine' && (
        <div className="divide-y divide-zinc-800 border-y border-zinc-800">
          {mine.length === 0 && <p className="py-6 text-sm text-zinc-500 text-center">No tienes rutinas. Carga un programa desde la Biblioteca.</p>}
          {mine.map((t, i) => (
            <div key={t.id} className="py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display text-2xl text-white leading-tight truncate">{t.name}</div>
                <div className="text-[11px] text-zinc-500">
                  {t.exercises.length} ejercicios · {t.exercises.reduce((a, e) => a + e.targetSets, 0)} series
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={() => onUseTemplate(t.id)} className="bg-emerald-500 text-black text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1">
                  <Play className="w-3.5 h-3.5" /> Entrenar
                </button>
                <button type="button" aria-label="Editar" onClick={() => setEditing(t)} className="p-2 text-zinc-300 hover:text-white">
                  <Pencil className="w-4 h-4" />
                </button>
                <button type="button" aria-label="Duplicar" onClick={() => duplicate(t)} className="p-2 text-zinc-400 hover:text-white">
                  <Copy className="w-4 h-4" />
                </button>
                <div className="flex flex-col">
                  <button type="button" aria-label="Subir rutina" disabled={i === 0} onClick={() => move(t, -1)} className="text-zinc-500 disabled:opacity-20">
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button type="button" aria-label="Bajar rutina" disabled={i === mine.length - 1} onClick={() => move(t, 1)} className="text-zinc-500 disabled:opacity-20">
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
                <button type="button" aria-label="Eliminar" onClick={() => remove(t)} className="p-2 text-zinc-500 hover:text-zinc-200">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'library' && (
        <div className="space-y-5">
          {/* Generador */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="w-4 h-4 text-emerald-400" /> Armar mi semana
            </div>
            <div className="flex gap-1.5">
              {[2, 3, 4, 5, 6].map((d) => (
                <button key={d} type="button" onClick={() => setGenDays(d)} className={`flex-1 py-2 rounded-lg border font-display text-xl ${genDays === d ? 'border-emerald-500 bg-emerald-950/40 text-white' : 'border-zinc-800 text-zinc-400'}`}>
                  {d}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select value={genEnv} onChange={(e) => setGenEnv(e.target.value as 'gym' | 'home')} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white">
                <option value="gym">En gimnasio</option>
                <option value="home">En casa</option>
              </select>
              <select value={genFocus} onChange={(e) => setGenFocus(e.target.value as typeof genFocus)} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-white">
                <option value="general">Objetivo general</option>
                <option value="hipertrofia">Ganar músculo</option>
                <option value="fuerza">Ganar fuerza</option>
              </select>
            </div>
            <button type="button" onClick={() => setRec(recommendProgram(genDays, genEnv, genFocus))} className="w-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-emerald-300 text-xs font-semibold py-2.5 rounded-lg">
              Sugerir programa
            </button>
            {rec && (
              <div className="border-t border-zinc-800 pt-3 space-y-2">
                <div className="font-display text-2xl text-white leading-tight">{rec.program.name}</div>
                <p className="text-xs text-zinc-400">{rec.reason}</p>
                <button type="button" onClick={() => loadProgram(rec.program, rec.daysToUse)} className="bg-emerald-500 text-black text-xs font-bold px-4 py-2.5 rounded-lg">
                  Cargar {rec.daysToUse} {rec.daysToUse === 1 ? 'rutina' : 'rutinas'}
                </button>
              </div>
            )}
          </div>

          {/* Programas */}
          <div className="divide-y divide-zinc-800 border-y border-zinc-800">
            {PROGRAMS.map((p) => {
              const open = expanded === p.id;
              return (
                <div key={p.id} className="py-3">
                  <button type="button" onClick={() => setExpanded(open ? null : p.id)} className="w-full text-left flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display text-2xl text-white leading-tight">{p.name}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {p.daysPerWeek} {p.daysPerWeek === 1 ? 'día' : 'días'} · {p.level} · {p.environment === 'home' ? 'casa' : 'gimnasio'} · {p.focus}
                      </div>
                    </div>
                    {open ? <ChevronUp className="w-4 h-4 text-zinc-500 mt-1.5" /> : <ChevronDown className="w-4 h-4 text-zinc-500 mt-1.5" />}
                  </button>
                  {open && (
                    <div className="mt-3 space-y-3 animate-rise">
                      <p className="text-xs text-zinc-400">{p.description}</p>
                      {p.days.map((d) => (
                        <div key={d.name}>
                          <div className="text-xs font-bold text-emerald-400">{d.name}</div>
                          <ul className="text-xs text-zinc-400 mt-1 space-y-0.5">
                            {d.exercises.map((e) => (
                              <li key={e.exerciseId} className="flex justify-between gap-2">
                                <span className="truncate">{exMap.get(e.exerciseId)?.name ?? e.exerciseId}</span>
                                <span className="font-mono text-zinc-500 shrink-0">
                                  {e.sets}×{e.repMin === e.repMax ? e.repMin : `${e.repMin}-${e.repMax}`}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      <button type="button" onClick={() => loadProgram(p)} className="bg-emerald-500 text-black text-xs font-bold px-4 py-2.5 rounded-lg">
                        Cargar en mis rutinas
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
