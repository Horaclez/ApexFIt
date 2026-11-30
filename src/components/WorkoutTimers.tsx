import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Timer, Wind } from 'lucide-react';
import { playBeep, unlockAudio } from '../utils/feedback';

// ---------- Descanso entre series ----------
// Usa la hora de término (no un contador), así no se atrasa si el celular suspende la pantalla.
interface RestProps {
  endsAt: number | null;
  onChange: (endsAt: number | null) => void;
}

export const RestTimer: React.FC<RestProps> = ({ endsAt, onChange }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) {
        playBeep('double');
        onChange(null);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [endsAt, onChange]);

  const remaining = endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000));

  const start = (seconds: number) => {
    unlockAudio();
    onChange(Date.now() + seconds * 1000);
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5">
        <Timer className="w-5 h-5 text-amber-400" />
        <div>
          <div className="text-xs text-zinc-400">Descanso entre series</div>
          <div className="text-2xl font-mono font-bold text-white leading-tight">
            {Math.floor(remaining / 60)}:{(remaining % 60).toString().padStart(2, '0')}
          </div>
        </div>
      </div>
      <div className="flex gap-1.5">
        {[60, 90, 120].map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => start(sec)}
            className="text-xs bg-zinc-900 hover:bg-zinc-800 text-zinc-200 px-2.5 py-2 rounded border border-zinc-700"
          >
            {sec}s
          </button>
        ))}
        <button
          type="button"
          aria-label="Reiniciar descanso"
          onClick={() => onChange(null)}
          className="text-xs bg-zinc-900 text-zinc-400 px-2 py-2 rounded border border-zinc-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ---------- Hipopresivos: 10 min guiados ----------
const BREATH_SECONDS = 12; // 3 ciclos de respiración costal lateral
const TOTAL_SECONDS = 600;

type Phase = 'respiracion' | 'apnea';
interface HypoState {
  running: boolean;
  phase: Phase;
  phaseLeft: number;
  totalLeft: number;
  cycle: number;
}

const INITIAL: HypoState = {
  running: false,
  phase: 'respiracion',
  phaseLeft: BREATH_SECONDS,
  totalLeft: TOTAL_SECONDS,
  cycle: 1,
};

interface HypoProps {
  /** Se llama al completar los 10 minutos (para registrar la sesión). */
  onComplete: (minutes: number) => void;
}

export const HypopressiveTimer: React.FC<HypoProps> = ({ onComplete }) => {
  const [state, setState] = useState<HypoState>(INITIAL);
  // Semanas 1-2: apnea de 5-10 s; semanas 3-4: 10-15 s
  const [stage, setStage] = useState<'w12' | 'w34'>('w12');
  const stateRef = useRef(state);
  const apneaRef = useRef(8);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  apneaRef.current = stage === 'w12' ? 8 : 12;

  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => {
      const cur = stateRef.current;
      if (!cur.running) return;
      const totalLeft = cur.totalLeft - 1;

      if (totalLeft <= 0) {
        playBeep('double');
        stateRef.current = INITIAL;
        setState(INITIAL);
        completeRef.current(TOTAL_SECONDS / 60);
        return;
      }

      let { phase, phaseLeft, cycle } = cur;
      phaseLeft -= 1;
      if (phaseLeft <= 0) {
        playBeep('single');
        if (phase === 'respiracion') {
          phase = 'apnea';
          phaseLeft = apneaRef.current;
        } else {
          phase = 'respiracion';
          phaseLeft = BREATH_SECONDS;
          cycle += 1;
        }
      }
      const next = { ...cur, phase, phaseLeft, totalLeft, cycle };
      stateRef.current = next;
      setState(next);
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.running]);

  const toggle = () => {
    unlockAudio();
    const next = { ...stateRef.current, running: !stateRef.current.running };
    stateRef.current = next;
    setState(next);
  };

  const reset = () => {
    stateRef.current = INITIAL;
    setState(INITIAL);
  };

  const mm = Math.floor(state.totalLeft / 60);
  const ss = (state.totalLeft % 60).toString().padStart(2, '0');

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Wind className="w-5 h-5 text-cyan-400" />
          <div>
            <div className="text-xs text-zinc-400">
              Hipopresivos · ciclo {state.cycle} ·{' '}
              <span className="text-cyan-300 font-semibold">
                {state.phase === 'respiracion' ? 'respira (costal lateral)' : 'apnea espiratoria'}
              </span>
            </div>
            <div className="text-2xl font-mono font-bold text-white leading-tight">
              {state.phaseLeft}s <span className="text-sm text-zinc-500">· total {mm}:{ss}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={toggle}
            className="flex items-center gap-1 text-xs bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-800 px-3 py-2 rounded-lg"
          >
            <Play className="w-3.5 h-3.5" />
            {state.running ? 'Pausar' : state.totalLeft < TOTAL_SECONDS ? 'Seguir' : 'Iniciar 10 min'}
          </button>
          {state.totalLeft < TOTAL_SECONDS && (
            <button
              type="button"
              aria-label="Reiniciar hipopresivos"
              onClick={reset}
              className="text-xs bg-zinc-900 text-zinc-400 px-2 py-2 rounded border border-zinc-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
      <label className="text-[11px] text-zinc-400 flex items-center gap-2">
        Etapa:
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value as 'w12' | 'w34')}
          className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-zinc-200"
        >
          <option value="w12">Semanas 1–2 (apnea ~8 s)</option>
          <option value="w34">Semanas 3–4 (apnea ~12 s)</option>
        </select>
      </label>
    </div>
  );
};
