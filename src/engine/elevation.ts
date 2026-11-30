import { LatLng } from '../types/domain';

const MAX_POINTS = 100; // límite por consulta del servicio

/** Altitudes (m) de una ruta desde Open-Meteo (gratis, sin clave). Devuelve null sin internet. */
export async function fetchElevations(points: LatLng[]): Promise<number[] | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (points.length < 2) return null;

  const step = Math.max(1, Math.ceil(points.length / MAX_POINTS));
  const sample = points.filter((_, i) => i % step === 0).slice(0, MAX_POINTS);
  const url =
    'https://api.open-meteo.com/v1/elevation?' +
    `latitude=${sample.map((p) => p.lat.toFixed(5)).join(',')}&longitude=${sample.map((p) => p.lng.toFixed(5)).join(',')}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as { elevation?: number[] };
    return Array.isArray(json.elevation) && json.elevation.length >= 2 ? json.elevation : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Desnivel acumulado con tolerancia para ignorar el ruido (altímetros y GPS saltan unos metros). */
export function computeAscentDescent(elevations: number[], thresholdM = 3): { ascent: number; descent: number } {
  if (elevations.length < 2) return { ascent: 0, descent: 0 };
  let ascent = 0;
  let descent = 0;
  let ref = elevations[0];
  for (const e of elevations) {
    if (e - ref >= thresholdM) {
      ascent += e - ref;
      ref = e;
    } else if (ref - e >= thresholdM) {
      descent += ref - e;
      ref = e;
    }
  }
  return { ascent: Math.round(ascent), descent: Math.round(descent) };
}

/** Calorías extra por subir: trabajo mecánico (m·g·h) con ~25 % de eficiencia muscular. */
export function climbKcal(ascentM: number, weightKg: number): number {
  const joules = (weightKg * 9.81 * ascentM) / 0.25;
  return Math.round(joules / 4184);
}
