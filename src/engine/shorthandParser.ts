import { Exercise, Laterality, SetTag } from '../types/domain';
import { normalizeText } from '../utils/id';
import { calculateEstimated1Rm } from './strength';

export interface ParsedSet {
  setOrder: number;
  tag: SetTag;
  side: Laterality;
  weightKg: number;
  reps: number; // en ejercicios de cardio/tiempo, son minutos
  rir: number;
  estimated1Rm: number;
  completed: boolean;
}

export interface ParsedShorthandBlock {
  exercise: Exercise;
  sets: ParsedSet[];
}

const SCHEME_REGEX = /(\d+)\s*[xX×*]\s*(\d+)/;
const DURATION_REGEX = /(\d+(?:[.,]\d+)?)\s*(?:min|mins|minutos|m)\b/i;

function findExercise(query: string, catalog: Exercise[]): Exercise | undefined {
  const q = normalizeText(query).trim();
  if (!q) return undefined;
  const active = catalog.filter((ex) => !ex.isDeleted);
  const tokens = q.split(/\s+/);

  const scored = active
    .map((ex) => {
      const name = normalizeText(ex.name);
      let score = 0;
      if (name === q) score = 100;
      else if (name.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 60;
      else if (tokens.every((t) => name.includes(t))) score = 40;
      return { ex, score, len: name.length };
    })
    .filter((r) => r.score > 0)
    // A igual puntaje, gana el nombre más corto (más específico)
    .sort((a, b) => b.score - a.score || a.len - b.len);

  return scored[0]?.ex;
}

function parseSide(text: string): Laterality {
  if (/\b(izq|izquierda|izquierdo|left)\b|\bL\b/i.test(text)) return 'L';
  if (/\b(der|derecha|derecho|right)\b|\bR\b/i.test(text)) return 'R';
  return 'B';
}

function parseTag(text: string): SetTag {
  if (/\bW\b/i.test(text)) return 'W';
  if (/\bD\b/i.test(text)) return 'D';
  if (/\bF\b/i.test(text)) return 'F';
  if (/\bP\b/i.test(text)) return 'P';
  if (/\bM\b/i.test(text)) return 'M';
  return 'N';
}

/** Extrae RIR (o RPE convertido) y devuelve también el texto sin esos tokens. */
function extractRir(text: string): { rir: number; rest: string } {
  const rirMatch = text.match(/rir\s*(\d+)/i);
  if (rirMatch) {
    return { rir: Math.min(5, Number(rirMatch[1])), rest: text.replace(rirMatch[0], ' ') };
  }
  const rpeMatch = text.match(/rpe\s*(\d+(?:[.,]\d+)?)/i);
  if (rpeMatch) {
    const rpe = Number(rpeMatch[1].replace(',', '.'));
    return { rir: Math.max(0, Math.min(5, Math.round(10 - rpe))), rest: text.replace(rpeMatch[0], ' ') };
  }
  return { rir: 2, rest: text };
}

/**
 * Interpreta líneas rápidas como:
 *   "Prensa 4x10 140kg RIR2"
 *   "Press banca 3x8 80kg + 1x12 60kg D"
 *   "Caminata inclinada 35min"
 */
export function parseShorthandWorkout(
  rawInput: string,
  catalog: Exercise[]
): ParsedShorthandBlock | null {
  const cleaned = rawInput.trim();
  if (!cleaned) return null;

  const schemeMatch = cleaned.match(SCHEME_REGEX);

  // --- Caso cardio / por tiempo: "Caminata inclinada 35min" ---
  if (!schemeMatch) {
    const dur = cleaned.match(DURATION_REGEX);
    if (!dur || dur.index === undefined) return null;
    const exercise = findExercise(cleaned.slice(0, dur.index), catalog);
    if (!exercise) return null;
    const minutes = Math.max(1, Math.round(Number(dur[1].replace(',', '.'))));
    return {
      exercise,
      sets: [
        {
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
    };
  }

  if (schemeMatch.index === undefined) return null;
  const exercise = findExercise(cleaned.slice(0, schemeMatch.index), catalog);
  if (!exercise) return null;

  const setsSegment = cleaned.slice(schemeMatch.index);
  const parsedSets: ParsedSet[] = [];
  let orderCounter = 1;

  for (const part of setsSegment.split('+')) {
    const scheme = part.match(SCHEME_REGEX);
    if (!scheme || scheme.index === undefined) continue;

    const count = Math.min(20, Math.max(1, Number(scheme[1])));
    const reps = Math.max(1, Number(scheme[2]));
    const afterScheme = part.slice(scheme.index + scheme[0].length);

    const { rir, rest } = extractRir(afterScheme);

    // Peso: primero un número con unidad (80kg); si no, el primer número suelto.
    const withUnit = rest.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kgs|k)\b/i);
    const bare = rest.match(/(?:^|\s)(\d+(?:[.,]\d+)?)(?=\s|$)/);
    const weightRaw = withUnit?.[1] ?? bare?.[1];
    const weightKg = weightRaw ? Number(weightRaw.replace(',', '.')) : 0;

    // Para detectar etiquetas se quita el peso, así "80k" no se confunde con otra cosa
    const flags = rest.replace(/\d+(?:[.,]\d+)?\s*(?:kg|kgs|k)?/gi, ' ');
    const tag = parseTag(flags);
    const side = parseSide(flags);

    const { average } = calculateEstimated1Rm(weightKg, reps, rir);

    for (let i = 0; i < count; i++) {
      parsedSets.push({
        setOrder: orderCounter++,
        tag,
        side,
        weightKg,
        reps,
        rir,
        estimated1Rm: average,
        completed: true,
      });
    }
  }

  if (parsedSets.length === 0) return null;
  return { exercise, sets: parsedSets };
}
