import { LatLng, OutdoorActivityType } from '../types/domain';
import { circleLoopWaypoints, geometricLoop, pathDistanceKm } from './outdoor';

export interface RouteResult {
  coords: LatLng[];
  distanceKm: number;
}

export interface LoopResult extends RouteResult {
  waypoints: LatLng[];
  source: 'calles' | 'geometrico';
  /** Cercanía al objetivo: 1 = exacto. */
  accuracy: number;
}

// Servidor público de OSRM (FOSSGIS) con perfiles a pie y en bicicleta. Sin API key, con límites de uso.
const PROFILE: Record<OutdoorActivityType, string> = {
  walk: 'routed-foot',
  run: 'routed-foot',
  bike: 'routed-bike',
};

const TIMEOUT_MS = 14000;

export async function routeThrough(
  type: OutdoorActivityType,
  waypoints: LatLng[]
): Promise<RouteResult | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (waypoints.length < 2 || waypoints.length > 60) return null;

  const coordString = waypoints.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const url = `https://routing.openstreetmap.de/${PROFILE[type]}/route/v1/driving/${coordString}?overview=full&geometries=geojson&steps=false`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      code?: string;
      routes?: { distance: number; geometry: { coordinates: [number, number][] } }[];
    };
    const route = json.routes?.[0];
    if (json.code !== 'Ok' || !route) return null;
    return {
      coords: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
      distanceKm: route.distance / 1000,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Genera un circuito cerrado de ~targetKm desde `origin`.
 * Intenta ajustar a calles/senderos (iterando hasta quedar a +-10 % del objetivo);
 * si no hay internet, entrega un circuito geométrico en línea recta.
 */
export async function generateAutoLoop(input: {
  origin: LatLng;
  type: OutdoorActivityType;
  targetKm: number;
  bearingDeg: number;
  clockwise?: boolean;
}): Promise<LoopResult> {
  const { origin, type, targetKm, bearingDeg, clockwise = true } = input;

  let circumference = targetKm / 1.3; // las calles serpentean ~30 % más que el círculo ideal
  let best: LoopResult | null = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const waypoints = circleLoopWaypoints(origin, circumference, bearingDeg, 4, clockwise);
    const routed = await routeThrough(type, waypoints);
    if (!routed) break;

    const ratio = routed.distanceKm / targetKm;
    const accuracy = 1 - Math.abs(ratio - 1);
    if (!best || accuracy > best.accuracy) {
      best = { ...routed, waypoints, source: 'calles', accuracy };
    }
    if (Math.abs(ratio - 1) <= 0.1) break;
    circumference = Math.min(targetKm * 2.5, Math.max(targetKm * 0.4, circumference / ratio));
  }

  if (best) return best;

  const waypoints = geometricLoop(origin, targetKm, bearingDeg);
  return {
    coords: waypoints,
    waypoints,
    distanceKm: pathDistanceKm(waypoints),
    source: 'geometrico',
    accuracy: 1,
  };
}
