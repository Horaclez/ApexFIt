import { Exercise, StrengthGoal, WorkoutSession } from '../types/domain';
import { localDateISO } from '../utils/id';

export interface ExercisePoint {
  date: string;
  startedAt: string;
  bestE1rm: number;
  topWeight: number;
  topReps: number;
  volume: number;
}

/** Una marca por sesión para un ejercicio (solo series efectivas, sin calentamiento). */
export function exerciseHistory(sessions: WorkoutSession[], exerciseId: string): ExercisePoint[] {
  const points: ExercisePoint[] = [];
  for (const s of sessions) {
    if (s.isDeleted) continue;
    const sets = s.sets.filter((x) => x.exerciseId === exerciseId && x.completed && x.tag !== 'W' && x.weightKg > 0);
    if (sets.length === 0) continue;
    let topWeight = 0;
    let topReps = 0;
    for (const x of sets) {
      if (x.weightKg > topWeight || (x.weightKg === topWeight && x.reps > topReps)) {
        topWeight = x.weightKg;
        topReps = x.reps;
      }
    }
    points.push({
      date: localDateISO(new Date(s.startedAt)),
      startedAt: s.startedAt,
      bestE1rm: Math.max(...sets.map((x) => x.estimated1Rm)),
      topWeight,
      topReps,
      volume: Math.round(sets.reduce((a, x) => a + x.weightKg * x.reps, 0)),
    });
  }
  return points.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

export interface PersonalBest {
  exerciseId: string;
  e1rm: number;
  weight: number;
  date: string;
}

export function personalBests(sessions: WorkoutSession[], exercises: Exercise[]): PersonalBest[] {
  const out: PersonalBest[] = [];
  for (const ex of exercises) {
    if (ex.isDeleted) continue;
    const history = exerciseHistory(sessions, ex.id);
    if (history.length === 0) continue;
    const bestE1 = history.reduce((a, b) => (b.bestE1rm > a.bestE1rm ? b : a));
    const bestW = history.reduce((a, b) => (b.topWeight > a.topWeight ? b : a));
    out.push({ exerciseId: ex.id, e1rm: bestE1.bestE1rm, weight: bestW.topWeight, date: bestE1.date });
  }
  return out.sort((a, b) => b.e1rm - a.e1rm);
}

export interface NewRecord {
  exerciseId: string;
  kind: 'e1rm' | 'weight';
  value: number;
  previous: number;
}

/** Récords que rompe una sesión recién terminada. El primer registro de un ejercicio no cuenta como récord. */
export function detectRecords(session: WorkoutSession, previous: WorkoutSession[]): NewRecord[] {
  const out: NewRecord[] = [];
  const ids = Array.from(new Set(session.sets.map((s) => s.exerciseId)));
  for (const id of ids) {
    const prior = exerciseHistory(previous, id);
    if (prior.length === 0) continue;
    const now = exerciseHistory([session], id)[0];
    if (!now) continue;
    const priorE1 = Math.max(...prior.map((p) => p.bestE1rm));
    const priorW = Math.max(...prior.map((p) => p.topWeight));
    if (now.bestE1rm > priorE1 + 0.05) out.push({ exerciseId: id, kind: 'e1rm', value: now.bestE1rm, previous: priorE1 });
    if (now.topWeight > priorW) out.push({ exerciseId: id, kind: 'weight', value: now.topWeight, previous: priorW });
  }
  return out;
}

export interface Stagnation {
  stalled: boolean;
  sessions: number;
  weeks: number;
}

/** Estancamiento: 4+ sesiones recientes (≥ 2 semanas) sin superar el mejor e1RM anterior. */
export function detectStagnation(points: ExercisePoint[]): Stagnation {
  if (points.length < 6) return { stalled: false, sessions: 0, weeks: 0 };
  const recent = points.slice(-4);
  const earlier = points.slice(0, -4);
  const earlierBest = Math.max(...earlier.map((p) => p.bestE1rm));
  const recentBest = Math.max(...recent.map((p) => p.bestE1rm));
  const spanDays =
    (new Date(recent[3].startedAt).getTime() - new Date(recent[0].startedAt).getTime()) / 86400000;
  const stalled = recentBest <= earlierBest * 1.005 && spanDays >= 14;
  return { stalled, sessions: 4, weeks: Math.round(spanDays / 7) };
}

export interface GoalProgress {
  current: number;
  pct: number;
  achieved: boolean;
  /** Fecha estimada para llegar a la meta si sigues con la tendencia actual. */
  projectedDate?: string;
  weeksLeft?: number;
}

export function goalProgress(goal: StrengthGoal, points: ExercisePoint[]): GoalProgress {
  const value = (p: ExercisePoint) => (goal.metric === 'e1rm' ? p.bestE1rm : p.topWeight);
  const current = points.length ? Math.max(...points.map(value)) : 0;
  const pct = Math.max(0, Math.min(100, (current / goal.targetKg) * 100));
  const achieved = current >= goal.targetKg;
  if (achieved || points.length < 3) return { current, pct, achieved };

  // Regresión lineal sobre las últimas 8 sesiones: kg vs días
  const recent = points.slice(-8);
  const t0 = new Date(recent[0].startedAt).getTime();
  const xs = recent.map((p) => (new Date(p.startedAt).getTime() - t0) / 86400000);
  const ys = recent.map(value);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (den === 0) return { current, pct, achieved };
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / den;
  if (slope <= 0.005) return { current, pct, achieved };

  const intercept = my - slope * mx;
  const daysToGoal = (goal.targetKg - intercept) / slope;
  const lastX = xs[xs.length - 1];
  const daysLeft = Math.max(1, daysToGoal - lastX);
  if (daysLeft > 365 * 3) return { current, pct, achieved };

  const target = new Date(new Date(recent[recent.length - 1].startedAt).getTime() + (daysToGoal - lastX) * 86400000);
  return {
    current,
    pct,
    achieved,
    projectedDate: localDateISO(target.getTime() > Date.now() ? target : new Date(Date.now() + 86400000)),
    weeksLeft: Math.max(1, Math.round(daysLeft / 7)),
  };
}
