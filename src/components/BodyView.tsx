import React, { useMemo, useRef, useState } from 'react';
import { Camera, Droplets, Footprints, Minus, Moon, Plus, Ruler, Trash2, X } from 'lucide-react';
import { LineChart, ProgressBar } from './ui';
import { BodyMeasurement, BodyMetricLog, ProgressPhoto, UserProfile } from '../types/domain';
import { localDateISO, uuid } from '../utils/id';

interface Props {
  profile: UserProfile;
  weightKg: number;
  bodyMetrics: BodyMetricLog[];
  measurements: BodyMeasurement[];
  photos: ProgressPhoto[];
  onLogDaily: (patch: { waterMl?: number; steps?: number; sleepHours?: number }) => Promise<void>;
  onSaveMeasurement: (m: BodyMeasurement) => Promise<void>;
  onSavePhoto: (p: ProgressPhoto) => Promise<void>;
}

const FIELDS: { key: keyof Omit<BodyMeasurement, 'id' | 'date' | 'isDeleted' | 'updatedAt'>; label: string }[] = [
  { key: 'waistCm', label: 'Cintura' },
  { key: 'hipCm', label: 'Cadera' },
  { key: 'chestCm', label: 'Pecho' },
  { key: 'armCm', label: 'Brazo' },
  { key: 'thighCm', label: 'Muslo' },
  { key: 'calfCm', label: 'Pantorrilla' },
  { key: 'neckCm', label: 'Cuello' },
];

/** Reduce la foto antes de guardarla para no llenar el almacenamiento del dispositivo. */
function resizeImage(file: File, maxSide = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return reject(new Error('No pude procesar la imagen.'));
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No pude leer la imagen.'));
    };
    img.src = url;
  });
}

export const BodyView: React.FC<Props> = ({ profile, weightKg, bodyMetrics, measurements, photos, onLogDaily, onSaveMeasurement, onSavePhoto }) => {
  const today = localDateISO();
  const todayMetric = bodyMetrics.find((m) => m.date === today);
  const waterGoal = profile.waterGoalMl ?? Math.round((weightKg * 35) / 50) * 50;
  const stepsGoal = profile.stepsGoal ?? 8000;
  const water = todayMetric?.waterMl ?? 0;

  const [steps, setSteps] = useState(todayMetric?.steps !== undefined ? String(todayMetric.steps) : '');
  const [sleep, setSleep] = useState(todayMetric?.sleepHours !== undefined ? String(todayMetric.sleepHours) : '');
  const [mDraft, setMDraft] = useState<Record<string, string>>({});
  const [photoLabel, setPhotoLabel] = useState<ProgressPhoto['label']>('frente');
  const [viewer, setViewer] = useState<ProgressPhoto | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sortedMeasures = useMemo(() => measurements.filter((m) => !m.isDeleted).sort((a, b) => a.date.localeCompare(b.date)), [measurements]);
  const latest = sortedMeasures[sortedMeasures.length - 1];
  const previous = sortedMeasures[sortedMeasures.length - 2];
  const visiblePhotos = useMemo(() => photos.filter((p) => !p.isDeleted).sort((a, b) => b.date.localeCompare(a.date)), [photos]);

  const saveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const m: BodyMeasurement = { id: uuid(), date: today, isDeleted: false, updatedAt: new Date().toISOString() };
    let any = false;
    for (const f of FIELDS) {
      const raw = (mDraft[f.key] ?? '').replace(',', '.');
      const n = Number(raw);
      if (raw !== '' && Number.isFinite(n) && n > 10 && n < 250) {
        m[f.key] = n;
        any = true;
      }
    }
    if (!any) return setMsg('Escribe al menos una medida (en cm).');
    // Una medición por día: se reemplaza la de hoy si existe
    const same = sortedMeasures.find((x) => x.date === today);
    await onSaveMeasurement(same ? { ...same, ...m, id: same.id } : m);
    setMDraft({});
    setMsg('Medidas guardadas.');
  };

  const addPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      await onSavePhoto({ id: uuid(), date: today, label: photoLabel, dataUrl, isDeleted: false, updatedAt: new Date().toISOString() });
      setMsg('Foto guardada solo en tu dispositivo.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No pude guardar la foto.');
    }
  };

  const waistSeries = sortedMeasures.filter((m) => m.waistCm !== undefined).map((m) => m.waistCm as number);

  return (
    <div className="space-y-7">
      {msg && <p className="text-xs rounded-lg px-3 py-2 border text-emerald-300 bg-emerald-950/30 border-emerald-900/60">{msg}</p>}

      {/* Hoy */}
      <section className="space-y-4">
        <h3 className="text-sm font-bold text-white">Hoy</h3>

        <div className="space-y-2">
          <div className="flex items-end justify-between">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Droplets className="w-4 h-4 text-sky-400" /> Agua
            </div>
            <div className="font-display text-3xl text-white leading-none">
              {water} <span className="text-sm text-zinc-500">/ {waterGoal} ml</span>
            </div>
          </div>
          <ProgressBar pct={(water / waterGoal) * 100} />
          <div className="flex gap-2">
            <button type="button" aria-label="Restar 250 ml" onClick={() => onLogDaily({ waterMl: Math.max(0, water - 250) })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400">
              <Minus className="w-4 h-4" />
            </button>
            {[250, 500].map((ml) => (
              <button key={ml} type="button" onClick={() => onLogDaily({ waterMl: water + ml })} className="flex-1 py-2 rounded-lg bg-sky-950/50 border border-sky-900 text-sky-300 text-xs font-bold flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> {ml} ml
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-zinc-400 space-y-1">
            <span className="flex items-center gap-1.5">
              <Footprints className="w-4 h-4 text-emerald-400" /> Pasos (meta {stepsGoal.toLocaleString('es-CL')})
            </span>
            <input type="number" inputMode="numeric" value={steps} onChange={(e) => setSteps(e.target.value)} onBlur={() => steps !== '' && onLogDaily({ steps: Math.max(0, Math.round(Number(steps))) })} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white font-display text-xl" placeholder="0" />
          </label>
          <label className="block text-xs text-zinc-400 space-y-1">
            <span className="flex items-center gap-1.5">
              <Moon className="w-4 h-4 text-sky-400" /> Sueño (horas)
            </span>
            <input type="number" inputMode="decimal" step="0.5" value={sleep} onChange={(e) => setSleep(e.target.value)} onBlur={() => sleep !== '' && Number(sleep) >= 0 && Number(sleep) <= 24 && onLogDaily({ sleepHours: Number(sleep) })} className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white font-display text-xl" placeholder="7.5" />
          </label>
        </div>
      </section>

      {/* Medidas */}
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Ruler className="w-4 h-4 text-emerald-400" /> Medidas corporales
        </h3>
        <form onSubmit={saveMeasurement} className="grid grid-cols-3 gap-2">
          {FIELDS.map((f) => (
            <label key={f.key} className="block text-[11px] text-zinc-500">
              {f.label} (cm)
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={mDraft[f.key] ?? ''}
                onChange={(e) => setMDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                placeholder={latest?.[f.key] !== undefined ? String(latest[f.key]) : ''}
                className="w-full mt-0.5 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-white font-display text-lg"
              />
            </label>
          ))}
          <button type="submit" className="self-end bg-emerald-500 text-black font-bold text-xs rounded-lg py-2.5">
            Guardar
          </button>
        </form>

        {latest && (
          <div className="divide-y divide-zinc-800 border-y border-zinc-800">
            {FIELDS.filter((f) => latest[f.key] !== undefined).map((f) => {
              const cur = latest[f.key] as number;
              const prev = previous?.[f.key];
              const delta = prev !== undefined ? cur - prev : null;
              return (
                <div key={f.key} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-zinc-300">{f.label}</span>
                  <span className="font-display text-xl text-white">
                    {cur} cm
                    {delta !== null && delta !== 0 && (
                      <span className={`ml-2 text-sm ${delta < 0 ? 'text-emerald-400' : 'text-sky-400'}`}>
                        {delta > 0 ? '+' : ''}
                        {delta.toFixed(1)}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {waistSeries.length >= 2 && (
          <div>
            <div className="text-[11px] text-zinc-500 mb-1">Cintura en el tiempo</div>
            <LineChart series={[{ values: waistSeries, color: '#52c1fb', dots: true }]} unit="cm" height={100} />
          </div>
        )}
      </section>

      {/* Fotos */}
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Camera className="w-4 h-4 text-sky-400" /> Fotos de progreso
        </h3>
        <p className="text-[11px] text-zinc-500">Se guardan solo en este dispositivo y no viajan en el respaldo (JSON).</p>
        <div className="flex gap-2">
          <select value={photoLabel} onChange={(e) => setPhotoLabel(e.target.value as ProgressPhoto['label'])} className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-white">
            <option value="frente">Frente</option>
            <option value="lado">Lado</option>
            <option value="espalda">Espalda</option>
          </select>
          <button type="button" onClick={() => fileRef.current?.click()} className="flex-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sky-300 text-xs font-semibold rounded-lg py-2 flex items-center justify-center gap-1.5">
            <Camera className="w-4 h-4" /> Tomar o elegir foto
          </button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={addPhoto} className="hidden" />
        </div>
        {visiblePhotos.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {visiblePhotos.map((p) => (
              <button key={p.id} type="button" onClick={() => setViewer(p)} className="relative aspect-[3/4] overflow-hidden rounded-lg bg-zinc-900">
                <img src={p.dataUrl} alt={`Foto ${p.label} del ${p.date}`} className="w-full h-full object-cover" />
                <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[10px] text-zinc-200 py-0.5 text-center">
                  {p.label} · {p.date.slice(5)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {viewer && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4" onClick={() => setViewer(null)}>
          <img src={viewer.dataUrl} alt="" className="max-h-[78vh] max-w-full rounded-xl" />
          <div className="flex items-center gap-3 mt-4" onClick={(e) => e.stopPropagation()}>
            <span className="text-xs text-zinc-400">
              {viewer.label} · {viewer.date}
            </span>
            <button
              type="button"
              onClick={async () => {
                if (window.confirm('¿Eliminar esta foto?')) {
                  await onSavePhoto({ ...viewer, isDeleted: true, updatedAt: new Date().toISOString() });
                  setViewer(null);
                }
              }}
              className="text-xs text-zinc-300 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Eliminar
            </button>
            <button type="button" aria-label="Cerrar" onClick={() => setViewer(null)} className="text-zinc-300 p-1.5">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
