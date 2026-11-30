import React, { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { Exercise, MovementPattern } from '../types/domain';
import { normalizeText, uuid } from '../utils/id';

interface Props {
  exercises: Exercise[];
  onPick: (exercise: Exercise) => void;
  onCreate: (exercise: Exercise) => Promise<void>;
  onClose: () => void;
}

const PATTERN_LABEL: Record<MovementPattern, string> = {
  horizontal_push: 'Empuje horizontal',
  vertical_push: 'Empuje vertical',
  horizontal_pull: 'Tracción horizontal',
  vertical_pull: 'Tracción vertical',
  squat: 'Sentadilla',
  hinge: 'Bisagra de cadera',
  isolation: 'Aislamiento',
  cardio: 'Cardio (se registra en minutos)',
  hypopressive: 'Hipopresivo',
};

const EQUIPMENT_LABEL: Record<Exercise['equipment'], string> = {
  machine: 'Máquina',
  barbell: 'Barra',
  dumbbell: 'Mancuernas',
  cable: 'Polea',
  bodyweight: 'Peso corporal',
  cardio: 'Cardio',
};

export const ExercisePicker: React.FC<Props> = ({ exercises, onPick, onCreate, onClose }) => {
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState<Exercise['equipment']>('machine');
  const [pattern, setPattern] = useState<MovementPattern>('isolation');

  const results = useMemo(() => {
    const q = normalizeText(query.trim());
    const active = exercises.filter((e) => !e.isDeleted);
    const filtered = q
      ? active.filter(
          (e) => normalizeText(e.name).includes(q) || normalizeText(e.primaryMuscle).includes(q)
        )
      : active;
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'es')).slice(0, 80);
  }, [exercises, query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const exercise: Exercise = {
      id: uuid(),
      name: name.trim(),
      pattern: equipment === 'cardio' ? 'cardio' : pattern,
      primaryMuscle: muscle.trim() || 'General',
      equipment,
      gripType: 'none',
      defaultMetCode: equipment === 'cardio' ? '17165' : '02054',
      isCustom: true,
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    };
    await onCreate(exercise);
    onPick(exercise);
  };

  return (
    <div className="bg-zinc-950 border border-emerald-900/60 rounded-xl p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-emerald-400">Agregar ejercicio a la sesión</span>
        <button type="button" aria-label="Cerrar" onClick={onClose} className="text-zinc-400 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre o músculo..."
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white"
        />
      </div>

      <div className="max-h-56 overflow-y-auto space-y-1">
        {results.map((ex) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => onPick(ex)}
            className="w-full text-left bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
          >
            <span className="text-zinc-100 font-medium">{ex.name}</span>
            <span className="text-zinc-500 ml-2">{ex.primaryMuscle}</span>
          </button>
        ))}
        {results.length === 0 && <p className="text-xs text-zinc-500 px-1">Sin resultados. Crea tu propio ejercicio abajo.</p>}
      </div>

      <button
        type="button"
        onClick={() => setShowCreate((v) => !v)}
        className="text-xs text-sky-400 flex items-center gap-1"
      >
        <Plus className="w-3.5 h-3.5" />
        {showCreate ? 'Ocultar' : 'Crear ejercicio propio'}
      </button>

      {showCreate && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre del ejercicio"
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white sm:col-span-2"
            required
          />
          <input
            type="text"
            value={muscle}
            onChange={(e) => setMuscle(e.target.value)}
            placeholder="Músculo principal"
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white"
          />
          <select
            value={equipment}
            onChange={(e) => setEquipment(e.target.value as Exercise['equipment'])}
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white"
          >
            {(Object.keys(EQUIPMENT_LABEL) as Exercise['equipment'][]).map((k) => (
              <option key={k} value={k}>
                {EQUIPMENT_LABEL[k]}
              </option>
            ))}
          </select>
          {equipment !== 'cardio' && (
            <select
              value={pattern}
              onChange={(e) => setPattern(e.target.value as MovementPattern)}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white sm:col-span-2"
            >
              {(Object.keys(PATTERN_LABEL) as MovementPattern[])
                .filter((p) => p !== 'cardio')
                .map((p) => (
                  <option key={p} value={p}>
                    {PATTERN_LABEL[p]}
                  </option>
                ))}
            </select>
          )}
          <button
            type="submit"
            className="sm:col-span-2 bg-emerald-500 hover:bg-emerald-400 text-black font-bold rounded-lg py-2"
          >
            Crear y agregar
          </button>
        </form>
      )}
    </div>
  );
};
