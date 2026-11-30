import React, { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { ApexMark } from './ui';
import { verifyPin } from '../utils/pin';

interface Props {
  onUnlock: () => void;
}

const MAX_TRIES = 5;
const LOCK_SECONDS = 30;

export const LockScreen: React.FC<Props> = ({ onUnlock }) => {
  const [pin, setPin] = useState('');
  const [tries, setTries] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [wrong, setWrong] = useState(false);

  useEffect(() => {
    if (blockedUntil <= Date.now()) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [blockedUntil]);

  const blockedLeft = Math.max(0, Math.ceil((blockedUntil - now) / 1000));

  const press = async (d: string) => {
    if (blockedLeft > 0) return;
    const next = (pin + d).slice(0, 4);
    setPin(next);
    setWrong(false);
    if (next.length === 4) {
      if (await verifyPin(next)) {
        onUnlock();
      } else {
        const t = tries + 1;
        setWrong(true);
        setPin('');
        if (t >= MAX_TRIES) {
          setTries(0);
          setBlockedUntil(Date.now() + LOCK_SECONDS * 1000);
          setNow(Date.now());
        } else {
          setTries(t);
        }
      }
    }
  };

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center px-6 text-center" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <ApexMark className="w-14 h-14" />
      <h1 className="font-display text-4xl text-white mt-4">ApexFit</h1>
      <p className="text-xs text-zinc-500 mt-1 h-4">
        {blockedLeft > 0 ? `Demasiados intentos. Espera ${blockedLeft} s.` : wrong ? 'PIN incorrecto' : 'Ingresa tu PIN'}
      </p>
      <div className="flex gap-3 my-6" aria-label="PIN">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`w-3.5 h-3.5 rounded-full ${i < pin.length ? 'signal-fill' : 'bg-zinc-800'}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3 w-64">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} className="h-16 rounded-2xl bg-zinc-900 border border-zinc-800 font-display text-3xl text-white active:bg-zinc-800">
            {d}
          </button>
        ))}
        <span />
        <button type="button" onClick={() => press('0')} className="h-16 rounded-2xl bg-zinc-900 border border-zinc-800 font-display text-3xl text-white active:bg-zinc-800">
          0
        </button>
        <button type="button" aria-label="Borrar" onClick={() => setPin((p) => p.slice(0, -1))} className="h-16 rounded-2xl text-zinc-400 flex items-center justify-center">
          <Delete className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
