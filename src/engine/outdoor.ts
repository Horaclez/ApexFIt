import { LatLng, OutdoorActivityType } from '../types/domain';
import { netKcalFromMet } from './metabolic';

export interface ActivityMeta {
  label: string;
  defaultSpeedKmh: number;
  minSpeedKmh: number;
  maxSpeedKmh: number;
  /** Velocidad por encima de la cual un salto de GPS se considera error. */
  maxPlausibleKmh: number;
}

export const ACTIVITY_META: Record<OutdoorActivityType, ActivityMeta> = {
  walk: { label: 'Caminar', defaultSpeedKmh: 5, minSpeedKmh: 2.5, maxSpeedKmh: 8, maxPlausibleKmh: 14 },
  run: { label: 'Trotar', defaultSpeedKmh: 9, minSpeedKmh: 6, maxSpeedKmh: 20, maxPlausibleKmh: 32 },
  bike: { label: 'Bicicleta', defaultSpeedKmh: 16, minSpeedKmh: 8, maxSpeedKmh: 40, maxPlausibleKmh: 70 },
};

/** Tablas [km/h, MET] aproximadas del Compendio de Actividad Física (interpoladas linealmente). */
const MET_TABLES: Record<OutdoorActivityType, [number, number][]> = {
  walk: [
    [3.2, 2.5],
    [4.0, 2.8],
    [4.8, 3.5],
    [5.6, 4.3],
    [6.4, 5.0],
    [7.2, 6.3],
    [8.0, 8.3],
  ],
  run: [
    [6.4, 6.0],
    [8.0, 8.3],
    [9.7, 9.8],
    [11.3, 11.0],
    [12.9, 11.8],
    [14.5, 12.8],
    [16.1, 14.5],
    [19.3, 16.0],
  ],
  bike: [
    [10, 4.0],
    [16, 6.0],
    [19.3, 8.0],
    [22.5, 10.0],
    [25.7, 12.0],
    [32, 15.8],
  ],
};

export function metForSpeed(type: OutdoorActivityType, speedKmh: number): number {
  const table = MET_TABLES[type];
  if (speedKmh <= table[0][0]) return table[0][1];
  const last = table[table.length - 1];
  if (speedKmh >= last[0]) return last[1];
  for (let i = 0; i < table.length - 1; i++) {
    const [x0, y0] = table[i];
    const [x1, y1] = table[i + 1];
    if (speedKmh >= x0 && speedKmh <= x1) {
      return y0 + ((speedKmh - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return last[1];
}

export interface OutdoorEstimate {
  distanceKm: number;
  durationMin: number;
  avgSpeedKmh: number;
  met: number;
  netKcal: number;
}

/**
 * Estima tiempo, distancia y calorías netas (MET - 1) según actividad, velocidad y peso.
 * Entrega distanceKm O durationMin (el otro se calcula).
 */
export function estimateOutdoor(input: {
  type: OutdoorActivityType;
  speedKmh: number;
  weightKg: number;
  ageYears: number;
  distanceKm?: number;
  durationMin?: number;
}): OutdoorEstimate {
  const speed = Math.max(0.5, input.speedKmh);
  let distanceKm = input.distanceKm ?? 0;
  let durationMin = input.durationMin ?? 0;
  if (input.distanceKm !== undefined) durationMin = (distanceKm / speed) * 60;
  else distanceKm = (speed * durationMin) / 60;

  const met = metForSpeed(input.type, speed);
  const netKcal = netKcalFromMet(met, input.weightKg, durationMin, input.ageYears);
  return {
    distanceKm: Number(distanceKm.toFixed(2)),
    durationMin: Number(durationMin.toFixed(1)),
    avgSpeedKmh: Number(speed.toFixed(1)),
    met: Number(met.toFixed(1)),
    netKcal,
  };
}

// ---------- Geometría ----------
const EARTH_RADIUS_KM = 6371.0088;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function pathDistanceKm(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += haversineKm(points[i - 1], points[i]);
  return total;
}

export function destinationPoint(origin: LatLng, bearingDeg: number, distanceKm: number): LatLng {
  const brng = toRad(bearingDeg);
  const dr = distanceKm / EARTH_RADIUS_KM;
  const lat1 = toRad(origin.lat);
  const lng1 = toRad(origin.lng);
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(dr) + Math.cos(lat1) * Math.sin(dr) * Math.cos(brng));
  const lng2 =
    lng1 +
    Math.atan2(Math.sin(brng) * Math.sin(dr) * Math.cos(lat1), Math.cos(dr) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: toDeg(lat2), lng: ((toDeg(lng2) + 540) % 360) - 180 };
}

/** Simplifica una trayectoria (Douglas-Peucker) con tolerancia en metros, para guardarla liviana. */
export function simplifyPath(points: LatLng[], toleranceMeters = 6, maxPoints = 500): LatLng[] {
  if (points.length <= 2) return points;
  const refLat = toRad(points[0].lat);
  const project = (p: LatLng) => ({
    x: toRad(p.lng) * Math.cos(refLat) * EARTH_RADIUS_KM * 1000,
    y: toRad(p.lat) * EARTH_RADIUS_KM * 1000,
  });
  const proj = points.map(project);

  const perpDist = (i: number, a: number, b: number) => {
    const p = proj[i];
    const s = proj[a];
    const e = proj[b];
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    if (dx === 0 && dy === 0) return Math.hypot(p.x - s.x, p.y - s.y);
    const t = Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p.x - (s.x + t * dx), p.y - (s.y + t * dy));
  };

  const run = (tol: number): LatLng[] => {
    const keep = new Array<boolean>(points.length).fill(false);
    keep[0] = true;
    keep[points.length - 1] = true;
    const stack: [number, number][] = [[0, points.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop() as [number, number];
      let maxD = 0;
      let idx = -1;
      for (let i = a + 1; i < b; i++) {
        const d = perpDist(i, a, b);
        if (d > maxD) {
          maxD = d;
          idx = i;
        }
      }
      if (idx !== -1 && maxD > tol) {
        keep[idx] = true;
        stack.push([a, idx], [idx, b]);
      }
    }
    return points.filter((_, i) => keep[i]);
  };

  let tol = toleranceMeters;
  let out = run(tol);
  while (out.length > maxPoints && tol < 500) {
    tol *= 1.6;
    out = run(tol);
  }
  return out;
}

// ---------- Circuitos ----------
/** Longitud de un polígono regular de n lados inscrito en una circunferencia, relativa a ella. */
export function polygonPerimeterFactor(sides: number): number {
  return (sides * Math.sin(Math.PI / sides)) / Math.PI;
}

/**
 * Puntos de paso para un circuito cerrado: el origen está sobre una circunferencia
 * cuyo centro queda en la dirección `bearingDeg`. Devuelve origen -> puntos -> origen.
 */
export function circleLoopWaypoints(
  origin: LatLng,
  circumferenceKm: number,
  bearingDeg: number,
  intermediate = 4,
  clockwise = true
): LatLng[] {
  const radiusKm = circumferenceKm / (2 * Math.PI);
  const center = destinationPoint(origin, bearingDeg, radiusKm);
  const startAngle = (bearingDeg + 180) % 360; // rumbo desde el centro hacia el origen
  const step = (360 / (intermediate + 1)) * (clockwise ? 1 : -1);
  const pts: LatLng[] = [origin];
  for (let k = 1; k <= intermediate; k++) {
    pts.push(destinationPoint(center, (startAngle + k * step + 720) % 360, radiusKm));
  }
  pts.push(origin);
  return pts;
}

/** Circuito sin internet: polígono en línea recta con la distancia objetivo. */
export function geometricLoop(origin: LatLng, targetKm: number, bearingDeg: number): LatLng[] {
  const intermediate = 5;
  const factor = polygonPerimeterFactor(intermediate + 1);
  return circleLoopWaypoints(origin, targetKm / factor, bearingDeg, intermediate);
}

// ---------- Formato ----------
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Ritmo en min/km, p. ej. "5:42". */
export function formatPace(speedKmh: number): string {
  if (speedKmh < 0.5) return '--:--';
  const minPerKm = 60 / speedKmh;
  const m = Math.floor(minPerKm);
  const s = Math.round((minPerKm - m) * 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
}
