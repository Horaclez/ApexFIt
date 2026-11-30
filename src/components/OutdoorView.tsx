import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation, Position } from '@capacitor/geolocation';
import {
  Bike,
  Download,
  FileUp,
  Flame,
  Footprints,
  LocateFixed,
  MapPin,
  Pause,
  Play,
  Route as RouteIcon,
  Save,
  Shuffle,
  Square,
  Star,
  Timer,
  Trash2,
  Undo2,
  Zap,
} from 'lucide-react';
import { MapView } from './MapView';
import { saveTextFile } from '../db/fileExport';
import { computeAscentDescent, climbKcal, fetchElevations } from '../engine/elevation';
import { parseGpx, toGpx } from '../engine/gpx';
import { playBeep, unlockAudio } from '../utils/feedback';
import {
  ACTIVITY_META,
  estimateOutdoor,
  formatDuration,
  formatPace,
  haversineKm,
  pathDistanceKm,
  simplifyPath,
} from '../engine/outdoor';
import { generateAutoLoop, routeThrough } from '../engine/routing';
import { useWakeLock } from '../hooks/useWakeLock';
import { LatLng, OutdoorActivity, OutdoorActivityType, SavedRoute } from '../types/domain';
import { uuid } from '../utils/id';

interface Props {
  weightKg: number;
  ageYears: number;
  activities: OutdoorActivity[];
  routes: SavedRoute[];
  onSaveActivity: (activity: OutdoorActivity) => Promise<void>;
  onDeleteActivity: (activity: OutdoorActivity) => Promise<void>;
  onSaveRoute: (route: SavedRoute) => Promise<void>;
  onDeleteRoute: (route: SavedRoute) => Promise<void>;
}

type Mode = 'auto' | 'manual' | 'track';
type TrackStatus = 'idle' | 'running' | 'paused';

interface Plan {
  coords: LatLng[];
  distanceKm: number;
  isLoop: boolean;
  note?: string;
  ascentM?: number;
}

const TYPE_ICON: Record<OutdoorActivityType, React.ReactNode> = {
  walk: <Footprints className="w-4 h-4" />,
  run: <Zap className="w-4 h-4" />,
  bike: <Bike className="w-4 h-4" />,
};

async function ensurePermission(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Geolocation.requestPermissions();
  }
}

export const OutdoorView: React.FC<Props> = ({
  weightKg,
  ageYears,
  activities,
  routes,
  onSaveActivity,
  onDeleteActivity,
  onSaveRoute,
  onDeleteRoute,
}) => {
  const [mode, setMode] = useState<Mode>('auto');
  const [type, setType] = useState<OutdoorActivityType>('walk');
  const [speedKmh, setSpeedKmh] = useState(ACTIVITY_META.walk.defaultSpeedKmh);
  const [minutes, setMinutes] = useState(40);

  const [position, setPosition] = useState<LatLng | null>(null);
  const [startPoint, setStartPoint] = useState<LatLng | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [routeName, setRouteName] = useState('');
  const [ascent, setAscent] = useState<number | null>(null);
  const [descent, setDescent] = useState<number | null>(null);

  // Intervalos (trotar/caminar): aviso sonoro en cada cambio de fase
  const [intervalsOn, setIntervalsOn] = useState(false);
  const [runSec, setRunSec] = useState(60);
  const [walkSec, setWalkSec] = useState(120);
  const phaseRef = useRef<'run' | 'walk' | null>(null);

  // Ruta manual
  const [waypoints, setWaypoints] = useState<LatLng[]>([]);
  const [snapToRoads, setSnapToRoads] = useState(true);

  // Seguimiento GPS
  const [trackStatus, setTrackStatus] = useState<TrackStatus>('idle');
  const [trackPoints, setTrackPoints] = useState<LatLng[]>([]);
  const [trackDistanceKm, setTrackDistanceKm] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const statusRef = useRef<TrackStatus>('idle');
  const watchIdRef = useRef<string | null>(null);
  const lastPointRef = useRef<{ p: LatLng; t: number } | null>(null);
  const accumulatedMsRef = useRef(0);
  const segmentStartRef = useRef<number | null>(null);
  const startedAtRef = useRef<string>('');
  const distanceRef = useRef(0);
  const altRef = useRef<number | null>(null);
  const ascentRef = useRef(0);
  const typeRef = useRef(type);
  typeRef.current = type;

  useWakeLock(trackStatus === 'running');

  const meta = ACTIVITY_META[type];

  const changeType = (next: OutdoorActivityType) => {
    setType(next);
    setSpeedKmh(ACTIVITY_META[next].defaultSpeedKmh);
    setPlan(null);
  };

  // ---------- GPS ----------
  const locate = useCallback(async (): Promise<LatLng | null> => {
    try {
      await ensurePermission();
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000,
      });
      const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setPosition(p);
      return p;
    } catch {
      setMessage(
        'No pude obtener tu ubicación. Activa el GPS y el permiso de ubicación, o toca el mapa para elegir el punto de partida (en PC no hay GPS).'
      );
      return null;
    }
  }, []);

  // ---------- Circuito automático ----------
  const handleGenerate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      let origin = startPoint ?? position;
      if (!origin) origin = await locate();
      if (!origin) return;
      if (!startPoint) setStartPoint(origin);

      const target = estimateOutdoor({
        type,
        speedKmh,
        weightKg,
        ageYears,
        durationMin: minutes,
      }).distanceKm;

      const loop = await generateAutoLoop({
        origin,
        type,
        targetKm: target,
        bearingDeg: Math.random() * 360,
        clockwise: Math.random() > 0.5,
      });

      setPlan({
        coords: loop.coords,
        distanceKm: loop.distanceKm,
        isLoop: true,
        note:
          loop.source === 'calles'
            ? loop.accuracy >= 0.9
              ? 'Circuito ajustado a calles y senderos.'
              : 'Circuito por calles; la distancia quedó algo distinta al objetivo.'
            : 'Sin internet: circuito en línea recta (no sigue calles). Úsalo como guía.',
      });
      setFitKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  // ---------- Ruta manual ----------
  useEffect(() => {
    if (mode !== 'manual') return;
    if (waypoints.length < 2) {
      setPlan(null);
      return;
    }
    let cancelled = false;
    const straight: Plan = {
      coords: waypoints,
      distanceKm: pathDistanceKm(waypoints),
      isLoop: haversineKm(waypoints[0], waypoints[waypoints.length - 1]) < 0.05,
      note: 'Líneas rectas entre tus puntos.',
    };
    if (!snapToRoads) {
      setPlan(straight);
      return;
    }
    setPlan(straight);
    const timer = window.setTimeout(async () => {
      setBusy(true);
      const routed = await routeThrough(type, waypoints);
      if (cancelled) return;
      setBusy(false);
      if (routed) {
        setPlan({
          coords: routed.coords,
          distanceKm: routed.distanceKm,
          isLoop: straight.isLoop,
          note: 'Ruta ajustada a calles y senderos.',
        });
      } else {
        setPlan({ ...straight, note: 'No pude ajustar a calles (¿sin internet?). Se muestran líneas rectas.' });
      }
    }, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, waypoints, snapToRoads, type]);

  // Desnivel de la ruta (Open-Meteo); las rutas guardadas ya traen el suyo
  useEffect(() => {
    if (!plan || plan.coords.length < 2) {
      setAscent(null);
      setDescent(null);
      return;
    }
    if (plan.ascentM !== undefined) {
      setAscent(plan.ascentM);
      setDescent(null);
      return;
    }
    let cancelled = false;
    setAscent(null);
    setDescent(null);
    const timer = window.setTimeout(async () => {
      const el = await fetchElevations(plan.coords);
      if (cancelled || !el) return;
      const r = computeAscentDescent(el);
      setAscent(r.ascent);
      setDescent(r.descent);
    }, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [plan]);

  const handleMapClick = (p: LatLng) => {
    if (mode === 'manual') {
      setWaypoints((prev) => [...prev, p]);
    } else if (mode === 'auto') {
      setStartPoint(p);
      setPlan(null);
    }
  };

  const closeLoop = () => {
    if (waypoints.length >= 2) setWaypoints((prev) => [...prev, prev[0]]);
  };

  // ---------- Seguimiento ----------
  const elapsedMs =
    accumulatedMsRef.current + (trackStatus === 'running' && segmentStartRef.current ? now - segmentStartRef.current : 0);

  useEffect(() => {
    if (trackStatus !== 'running') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [trackStatus]);

  const handlePosition = useCallback((pos: Position | null) => {
    if (!pos) return;
    const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    setPosition(p);
    if (statusRef.current !== 'running') return;

    const accuracy = pos.coords.accuracy ?? 999;
    if (accuracy > 35) return; // señal débil: se ignora el punto

    // Desnivel acumulado con tolerancia de 3 m para ignorar el ruido del altímetro
    const alt = pos.coords.altitude;
    const altAcc = pos.coords.altitudeAccuracy;
    if (typeof alt === 'number' && (altAcc == null || altAcc <= 15)) {
      if (altRef.current === null) altRef.current = alt;
      else if (alt - altRef.current >= 3) {
        ascentRef.current += alt - altRef.current;
        altRef.current = alt;
      } else if (altRef.current - alt >= 3) {
        altRef.current = alt;
      }
    }

    const last = lastPointRef.current;
    const t = pos.timestamp || Date.now();
    if (last) {
      const d = haversineKm(last.p, p);
      if (d * 1000 < Math.max(3, accuracy * 0.35)) return; // ruido estando quieto
      const hours = (t - last.t) / 3600000;
      if (hours > 0 && d / hours > ACTIVITY_META[typeRef.current].maxPlausibleKmh) return; // salto imposible
      distanceRef.current += d;
      setTrackDistanceKm(distanceRef.current);
    }
    lastPointRef.current = { p, t };
    setTrackPoints((prev) => [...prev, p]);
  }, []);

  const startTracking = async () => {
    setMessage(null);
    try {
      await ensurePermission();
    } catch {
      setMessage('Necesito permiso de ubicación para registrar tu recorrido.');
      return;
    }
    distanceRef.current = 0;
    ascentRef.current = 0;
    altRef.current = null;
    phaseRef.current = null;
    accumulatedMsRef.current = 0;
    lastPointRef.current = null;
    segmentStartRef.current = Date.now();
    startedAtRef.current = new Date().toISOString();
    setTrackPoints([]);
    setTrackDistanceKm(0);
    setNow(Date.now());
    unlockAudio();
    statusRef.current = 'running';
    setTrackStatus('running');

    try {
      watchIdRef.current = await Geolocation.watchPosition(
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
        (pos, err) => {
          if (err) {
            setMessage('Perdí la señal de GPS. Sigue intentando en un lugar abierto.');
            return;
          }
          handlePosition(pos);
        }
      );
    } catch {
      statusRef.current = 'idle';
      setTrackStatus('idle');
      setMessage('No pude iniciar el GPS. En PC no hay GPS: usa el modo de rutas para planificar.');
    }
  };

  const pauseTracking = () => {
    if (segmentStartRef.current) accumulatedMsRef.current += Date.now() - segmentStartRef.current;
    segmentStartRef.current = null;
    lastPointRef.current = null; // al reanudar no se suma el salto recorrido en pausa
    statusRef.current = 'paused';
    setTrackStatus('paused');
  };

  const resumeTracking = () => {
    segmentStartRef.current = Date.now();
    setNow(Date.now());
    statusRef.current = 'running';
    setTrackStatus('running');
  };

  const stopWatch = async () => {
    if (watchIdRef.current !== null) {
      try {
        await Geolocation.clearWatch({ id: watchIdRef.current });
      } catch {
        // nada
      }
      watchIdRef.current = null;
    }
  };

  const finishTracking = async () => {
    if (statusRef.current === 'running' && segmentStartRef.current) {
      accumulatedMsRef.current += Date.now() - segmentStartRef.current;
    }
    segmentStartRef.current = null;
    statusRef.current = 'idle';
    setTrackStatus('idle');
    await stopWatch();

    const durationMin = accumulatedMsRef.current / 60000;
    const distanceKm = distanceRef.current;
    if (distanceKm < 0.05 || durationMin < 0.5) {
      setMessage('La actividad fue muy corta (menos de 50 m), así que no se guardó.');
      return;
    }
    const avgSpeed = distanceKm / (durationMin / 60);
    const est = estimateOutdoor({ type, speedKmh: avgSpeed, weightKg, ageYears, durationMin });
    const climbed = Math.round(ascentRef.current);
    const totalKcal = est.netKcal + (climbed > 0 ? climbKcal(climbed, weightKg) : 0);
    await onSaveActivity({
      id: uuid(),
      activityType: type,
      startedAt: startedAtRef.current,
      endedAt: new Date().toISOString(),
      durationMinutes: Number(durationMin.toFixed(1)),
      distanceKm: Number(distanceKm.toFixed(2)),
      avgSpeedKmh: Number(avgSpeed.toFixed(1)),
      netKcal: totalKcal,
      ascentM: climbed > 0 ? climbed : undefined,
      route: simplifyPath(trackPoints),
      isDeleted: false,
      updatedAt: new Date().toISOString(),
    });
    setMessage(`Actividad guardada: ${distanceKm.toFixed(2)} km, ${totalKcal} kcal netas${climbed > 0 ? `, +${climbed} m de desnivel` : ''}.`);
  };

  // Detener el GPS al salir de la pantalla
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null) {
        void Geolocation.clearWatch({ id: watchIdRef.current }).catch(() => undefined);
      }
    };
  }, []);

  // ---------- Guardar y cargar rutas ----------
  const handleSaveRoute = async () => {
    if (!plan || plan.coords.length < 2) return;
    const name = routeName.trim() || `${meta.label} ${plan.distanceKm.toFixed(1)} km`;
    await onSaveRoute({
      id: uuid(),
      name,
      activityType: type,
      points: simplifyPath(plan.coords, 5, 400),
      distanceKm: Number(plan.distanceKm.toFixed(2)),
      ascentM: ascent ?? plan.ascentM,
      isLoop: plan.isLoop,
      isDeleted: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setRouteName('');
    setMessage('Ruta guardada.');
  };

  const loadRoute = (r: SavedRoute) => {
    setType(r.activityType);
    setSpeedKmh(ACTIVITY_META[r.activityType].defaultSpeedKmh);
    setPlan({ coords: r.points, distanceKm: r.distanceKm, isLoop: r.isLoop, ascentM: r.ascentM, note: `Ruta guardada: ${r.name}` });
    setMode('track');
    setFitKey((k) => k + 1);
  };

  // ---------- Intervalos ----------
  const canInterval = type === 'run' || type === 'walk';
  const cycle = Math.max(10, runSec + walkSec);
  const posInCycle = (elapsedMs / 1000) % cycle;
  const phase: 'run' | 'walk' = posInCycle < runSec ? 'run' : 'walk';
  const phaseLeft = Math.ceil(phase === 'run' ? runSec - posInCycle : cycle - posInCycle);
  const phaseNames = type === 'run' ? { run: 'Trota', walk: 'Camina' } : { run: 'Rápido', walk: 'Suave' };

  useEffect(() => {
    if (trackStatus !== 'running' || !intervalsOn || !canInterval) {
      phaseRef.current = null;
      return;
    }
    if (phaseRef.current !== null && phaseRef.current !== phase) playBeep('double');
    phaseRef.current = phase;
  }, [phase, trackStatus, intervalsOn, canInterval]);

  // ---------- GPX ----------
  const exportPlanGpx = () => {
    if (!plan) return;
    const name = routeName.trim() || `${meta.label} ${plan.distanceKm.toFixed(1)} km`;
    void saveTextFile(toGpx(name, plan.coords), `${name.replace(/[^\w-]+/g, '_')}.gpx`, 'application/gpx+xml');
  };

  const importGpx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { name, points } = parseGpx(await file.text());
      const simplified = simplifyPath(points, 5, 600);
      setPlan({
        coords: simplified,
        distanceKm: pathDistanceKm(simplified),
        isLoop: haversineKm(simplified[0], simplified[simplified.length - 1]) < 0.05,
        note: `Ruta importada: ${name}`,
      });
      setRouteName(name);
      setFitKey((k) => k + 1);
      setMessage(`Importé "${name}" (${simplified.length} puntos).`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No pude leer ese archivo GPX.');
    }
  };

  // ---------- Cálculos para mostrar ----------
  const planEstimate = useMemo(
    () =>
      plan
        ? estimateOutdoor({ type, speedKmh, weightKg, ageYears, distanceKm: plan.distanceKm })
        : null,
    [plan, type, speedKmh, weightKg, ageYears]
  );

  const climbExtra = ascent ? climbKcal(ascent, weightKg) : 0;

  const liveSpeed = elapsedMs > 20000 ? trackDistanceKm / (elapsedMs / 3600000) : 0;
  const liveKcal =
    elapsedMs > 30000
      ? estimateOutdoor({
          type,
          speedKmh: Math.max(0.5, liveSpeed),
          weightKg,
          ageYears,
          durationMin: elapsedMs / 60000,
        }).netKcal
      : 0;

  const markers = mode === 'manual' ? waypoints : mode === 'auto' && startPoint ? [startPoint] : [];
  const recentActivities = [...activities]
    .filter((a) => !a.isDeleted)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 6);
  const savedRoutes = routes.filter((r) => !r.isDeleted);

  const tabBtn = (m: Mode, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      disabled={trackStatus !== 'idle' && m !== 'track'}
      className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold py-2 rounded-lg disabled:opacity-40 ${
        mode === m ? 'bg-emerald-500 text-black' : 'text-zinc-300 hover:text-white'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div className="space-y-4 pb-24">
      {/* Actividad y ritmo */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(ACTIVITY_META) as OutdoorActivityType[]).map((t) => (
            <button
              key={t}
              type="button"
              disabled={trackStatus !== 'idle'}
              onClick={() => changeType(t)}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border disabled:opacity-40 ${
                type === t
                  ? 'bg-emerald-500 text-black border-emerald-400'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-700'
              }`}
            >
              {TYPE_ICON[t]}
              {ACTIVITY_META[t].label}
            </button>
          ))}
        </div>

        <label className="block text-xs text-zinc-400 space-y-1">
          <span className="flex justify-between">
            <span>Velocidad promedio</span>
            <span className="font-mono text-zinc-200">
              {speedKmh.toFixed(1)} km/h · {formatPace(speedKmh)} min/km
            </span>
          </span>
          <input
            type="range"
            min={meta.minSpeedKmh}
            max={meta.maxSpeedKmh}
            step={0.1}
            value={speedKmh}
            onChange={(e) => setSpeedKmh(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </label>
      </div>

      {/* Modos */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-1 flex gap-1">
        {tabBtn('auto', 'Circuito auto', <Shuffle className="w-3.5 h-3.5" />)}
        {tabBtn('manual', 'Ruta manual', <RouteIcon className="w-3.5 h-3.5" />)}
        {tabBtn('track', 'Salir ahora', <MapPin className="w-3.5 h-3.5" />)}
      </div>

      {/* Controles por modo */}
      {mode === 'auto' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
          <label className="block text-xs text-zinc-400 space-y-1">
            <span className="flex justify-between">
              <span>Tiempo que quiero estar afuera</span>
              <span className="font-mono text-zinc-200">{minutes} min</span>
            </span>
            <input
              type="range"
              min={10}
              max={180}
              step={5}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </label>
          <p className="text-[11px] text-zinc-500">
            Parte desde tu ubicación o desde el punto que toques en el mapa.{' '}
            {startPoint ? 'Punto de partida elegido (1).' : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={busy}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-black text-xs font-bold px-4 py-2.5 rounded-lg flex items-center gap-1.5"
            >
              <Shuffle className="w-4 h-4" />
              {busy ? 'Generando...' : plan ? 'Otro circuito' : 'Generar circuito'}
            </button>
            <button
              type="button"
              onClick={async () => {
                const p = await locate();
                if (p) {
                  setStartPoint(p);
                  setFitKey((k) => k + 1);
                }
              }}
              className="bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs font-semibold px-3 py-2.5 rounded-lg flex items-center gap-1.5"
            >
              <LocateFixed className="w-4 h-4 text-sky-400" />
              Usar mi ubicación
            </button>
          </div>
        </div>
      )}

      {mode === 'manual' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
          <p className="text-[11px] text-zinc-400">
            Toca el mapa para agregar puntos en orden. La app calcula distancia, tiempo y calorías.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setWaypoints((p) => p.slice(0, -1))}
              disabled={waypoints.length === 0}
              className="text-xs bg-zinc-900 border border-zinc-700 text-zinc-200 px-3 py-2 rounded-lg flex items-center gap-1 disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Deshacer
            </button>
            <button
              type="button"
              onClick={closeLoop}
              disabled={waypoints.length < 2}
              className="text-xs bg-zinc-900 border border-zinc-700 text-zinc-200 px-3 py-2 rounded-lg disabled:opacity-40"
            >
              Cerrar circuito
            </button>
            <button
              type="button"
              onClick={() => {
                setWaypoints([]);
                setPlan(null);
              }}
              disabled={waypoints.length === 0}
              className="text-xs bg-zinc-900 border border-zinc-700 text-zinc-300 px-3 py-2 rounded-lg flex items-center gap-1 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Borrar
            </button>
            <label className="text-xs text-zinc-300 flex items-center gap-1.5 ml-auto">
              <input
                type="checkbox"
                checked={snapToRoads}
                onChange={(e) => setSnapToRoads(e.target.checked)}
              />
              Ajustar a calles
            </label>
          </div>
        </div>
      )}

      {/* Mapa */}
      <MapView
        position={position}
        route={plan?.coords ?? []}
        markers={markers}
        track={trackPoints}
        fitKey={fitKey}
        followPosition={trackStatus === 'running'}
        onMapClick={trackStatus === 'idle' ? handleMapClick : undefined}
      />

      <label className="inline-flex items-center gap-1.5 text-xs text-sky-300 cursor-pointer">
        <FileUp className="w-4 h-4" />
        Importar ruta GPX
        <input type="file" accept=".gpx,application/gpx+xml,text/xml" onChange={importGpx} className="hidden" />
      </label>

      {message && (
        <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">
          {message}
        </p>
      )}

      {/* Resumen de la ruta */}
      {plan && planEstimate && mode !== 'track' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Distancia" value={`${plan.distanceKm.toFixed(2)} km`} />
            <Stat label="Tiempo est." value={`${Math.round(planEstimate.durationMin)} min`} />
            <Stat
              label="Calorías netas"
              value={`${planEstimate.netKcal + climbExtra} kcal`}
              accent
            />
          </div>
          <p className="text-[11px] text-zinc-500">
            {plan.note} MET ≈ {planEstimate.met}.
            {ascent !== null && ` Desnivel +${ascent} m${descent !== null ? ` / -${descent} m` : ''}${climbExtra > 0 ? ` (suma ~${climbExtra} kcal)` : ''}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              placeholder="Nombre de la ruta (opcional)"
              className="flex-1 min-w-[10rem] bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleSaveRoute}
              className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-emerald-300 text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              Guardar ruta
            </button>
            <button
              type="button"
              onClick={exportPlanGpx}
              className="bg-zinc-900 border border-zinc-700 text-sky-300 text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              GPX
            </button>
            <button
              type="button"
              onClick={() => setMode('track')}
              className="bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" />
              Salir con esta ruta
            </button>
          </div>
        </div>
      )}

      {/* Seguimiento en vivo */}
      {mode === 'track' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-3">
          {plan && (
            <p className="text-[11px] text-zinc-400">
              Ruta cargada: {plan.distanceKm.toFixed(2)} km (línea verde). Tu recorrido real se dibuja en celeste.
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <Stat label="Tiempo" value={formatDuration(elapsedMs / 1000)} big />
            <Stat label="Distancia" value={`${trackDistanceKm.toFixed(2)} km`} big />
            <Stat
              label={type === 'bike' ? 'Velocidad' : 'Ritmo'}
              value={
                liveSpeed > 0
                  ? type === 'bike'
                    ? `${liveSpeed.toFixed(1)} km/h`
                    : `${formatPace(liveSpeed)} /km`
                  : '--'
              }
              big
            />
            <Stat label="Kcal netas" value={String(liveKcal)} accent big />
          </div>

          {trackStatus !== 'idle' && ascentRef.current > 0 && (
            <p className="text-[11px] text-zinc-500">Desnivel acumulado: +{Math.round(ascentRef.current)} m</p>
          )}

          {canInterval && (
            <div className="border border-zinc-800 rounded-lg p-2.5 space-y-2">
              <label className="flex items-center justify-between text-xs text-zinc-300">
                Intervalos {type === 'run' ? 'trotar / caminar' : 'rápido / suave'}
                <input type="checkbox" checked={intervalsOn} onChange={(e) => setIntervalsOn(e.target.checked)} />
              </label>
              {intervalsOn && (
                <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-500">
                  <label>
                    {phaseNames.run} (seg)
                    <input type="number" inputMode="numeric" min={10} max={900} value={runSec} onChange={(e) => setRunSec(Math.max(10, Number(e.target.value) || 10))} className="w-full mt-0.5 bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-white font-display text-lg" />
                  </label>
                  <label>
                    {phaseNames.walk} (seg)
                    <input type="number" inputMode="numeric" min={10} max={900} value={walkSec} onChange={(e) => setWalkSec(Math.max(10, Number(e.target.value) || 10))} className="w-full mt-0.5 bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-white font-display text-lg" />
                  </label>
                </div>
              )}
              {intervalsOn && trackStatus === 'running' && (
                <div className={`text-center rounded-lg py-3 ${phase === 'run' ? 'bg-emerald-950/50 border border-emerald-800' : 'bg-sky-950/50 border border-sky-800'}`}>
                  <div className="font-display text-4xl text-white leading-none">{phaseNames[phase]}</div>
                  <div className="font-display text-2xl text-zinc-300">{phaseLeft}s</div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {trackStatus === 'idle' && (
              <button
                type="button"
                onClick={startTracking}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold px-4 py-3 rounded-xl flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5" />
                Iniciar {meta.label.toLowerCase()}
              </button>
            )}
            {trackStatus === 'running' && (
              <button
                type="button"
                onClick={pauseTracking}
                className="flex-1 bg-amber-400 text-black text-sm font-bold px-4 py-3 rounded-xl flex items-center justify-center gap-2"
              >
                <Pause className="w-5 h-5" />
                Pausar
              </button>
            )}
            {trackStatus === 'paused' && (
              <button
                type="button"
                onClick={resumeTracking}
                className="flex-1 bg-emerald-500 text-black text-sm font-bold px-4 py-3 rounded-xl flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5" />
                Reanudar
              </button>
            )}
            {trackStatus !== 'idle' && (
              <button
                type="button"
                onClick={finishTracking}
                className="flex-1 bg-zinc-800 border border-zinc-600 text-white text-sm font-bold px-4 py-3 rounded-xl flex items-center justify-center gap-2"
              >
                <Square className="w-5 h-5" />
                Terminar y guardar
              </button>
            )}
          </div>
          <p className="text-[11px] text-zinc-500">
            Mantén la app abierta con la pantalla encendida (se mantiene activa sola). El GPS del celular
            funciona mejor al aire libre.
          </p>
        </div>
      )}

      {/* Rutas guardadas */}
      {savedRoutes.length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-2">
          <h4 className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
            <RouteIcon className="w-4 h-4 text-emerald-400" />
            Mis rutas guardadas
          </h4>
          {[...savedRoutes].sort((a, b) => Number(b.isFavorite ?? false) - Number(a.isFavorite ?? false)).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="text-zinc-100 font-medium truncate">{r.name}</div>
                <div className="text-zinc-500">
                  {ACTIVITY_META[r.activityType].label} · {r.distanceKm.toFixed(2)} km
                  {r.ascentM ? ` · +${r.ascentM} m` : ''}
                  {r.isLoop ? ' · circuito' : ''}
                </div>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label={r.isFavorite ? 'Quitar de favoritas' : 'Marcar como favorita'}
                  onClick={() => onSaveRoute({ ...r, isFavorite: !r.isFavorite, updatedAt: new Date().toISOString() })}
                  className="px-1.5"
                >
                  <Star className={`w-4 h-4 ${r.isFavorite ? 'fill-amber-300 text-amber-300' : 'text-zinc-500'}`} />
                </button>
                <button
                  type="button"
                  aria-label="Exportar GPX"
                  onClick={() => void saveTextFile(toGpx(r.name, r.points), `${r.name.replace(/[^\w-]+/g, '_')}.gpx`, 'application/gpx+xml')}
                  className="bg-zinc-800 border border-zinc-700 text-sky-300 px-2 py-1.5 rounded"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => loadRoute(r)}
                  className="bg-emerald-500 text-black font-semibold px-2.5 py-1.5 rounded"
                >
                  Usar
                </button>
                <button
                  type="button"
                  aria-label="Eliminar ruta"
                  onClick={() => onDeleteRoute(r)}
                  className="bg-zinc-800 border border-zinc-700 text-zinc-400 px-2 py-1.5 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Historial reciente */}
      {recentActivities.length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 space-y-2">
          <h4 className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
            <Timer className="w-4 h-4 text-sky-400" />
            Actividades recientes
          </h4>
          {recentActivities.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-2 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs"
            >
              <div>
                <div className="text-zinc-100 font-medium">
                  {ACTIVITY_META[a.activityType].label} · {a.distanceKm.toFixed(2)} km
                </div>
                <div className="text-zinc-500">
                  {new Date(a.startedAt).toLocaleDateString('es-CL')} · {Math.round(a.durationMinutes)} min ·{' '}
                  {a.avgSpeedKmh.toFixed(1)} km/h
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-emerald-300 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {a.netKcal}
                </span>
                <button
                  type="button"
                  aria-label="Eliminar actividad"
                  onClick={() => onDeleteActivity(a)}
                  className="bg-zinc-800 border border-zinc-700 text-zinc-400 px-2 py-1.5 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string; accent?: boolean; big?: boolean }> = ({
  label,
  value,
  accent,
  big,
}) => (
  <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-2">
    <div className="text-[11px] text-zinc-500">{label}</div>
    <div
      className={`font-mono font-bold ${big ? 'text-xl' : 'text-base'} ${
        accent ? 'text-emerald-300' : 'text-white'
      }`}
    >
      {value}
    </div>
  </div>
);
