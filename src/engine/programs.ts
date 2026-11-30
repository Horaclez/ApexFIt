import { SEED_PROGRAMS } from '../db/seedPrograms';
import { TrainingProgram, WorkoutTemplate } from '../types/domain';
import { uuid } from '../utils/id';

export const PROGRAMS = SEED_PROGRAMS;

export interface ProgramRecommendation {
  program: TrainingProgram;
  /** Cuántos de los días del programa usar (si pides 2 días y el programa trae 3). */
  daysToUse: number;
  reason: string;
}

/** Elige un programa según días por semana, entorno y objetivo. Reglas simples y explicables. */
export function recommendProgram(
  daysPerWeek: number,
  environment: 'gym' | 'home',
  focus: 'fuerza' | 'hipertrofia' | 'general'
): ProgramRecommendation {
  const find = (id: string) => PROGRAMS.find((p) => p.id === id) as TrainingProgram;

  if (environment === 'home') {
    return {
      program: find('prog-home-3'),
      daysToUse: Math.min(3, Math.max(2, daysPerWeek)),
      reason: 'Entrenas en casa: mancuernas y peso corporal, sin máquinas.',
    };
  }
  if (daysPerWeek <= 3) {
    if (focus === 'fuerza' && daysPerWeek === 3) {
      return {
        program: find('prog-strength-3'),
        daysToUse: 3,
        reason: 'Con 3 días y objetivo de fuerza, lo más directo son los levantamientos básicos.',
      };
    }
    return {
      program: find('prog-fullbody-3'),
      daysToUse: Math.max(2, daysPerWeek),
      reason: 'Con pocos días, entrenar todo el cuerpo cada vez da la mejor frecuencia por músculo.',
    };
  }
  if (daysPerWeek === 4) {
    return {
      program: find('prog-upper-lower-4'),
      daysToUse: 4,
      reason: 'Con 4 días, torso/pierna reparte bien el volumen y la recuperación.',
    };
  }
  return {
    program: find('prog-ppl-6'),
    daysToUse: 3,
    reason: 'Con 5-6 días, empuje/tracción/pierna se repite dos veces por semana.',
  };
}

/** Convierte un programa en rutinas editables del usuario. */
export function programToTemplates(
  program: TrainingProgram,
  gymProfileId: string,
  startOrder: number,
  daysToUse = program.days.length
): WorkoutTemplate[] {
  const now = new Date().toISOString();
  return program.days.slice(0, daysToUse).map((day, i) => ({
    id: uuid(),
    name: program.days.length === 1 ? day.name : `${program.name.split(' ')[0]} · ${day.name}`,
    gymProfileId,
    programId: program.id,
    sortOrder: startOrder + i,
    isDeleted: false,
    updatedAt: now,
    exercises: day.exercises.map((e) => ({
      exerciseId: e.exerciseId,
      targetSets: e.sets,
      repMin: e.repMin,
      repMax: e.repMax,
      targetRir: e.rir,
      restSeconds: e.rest,
      templateNote: e.note ?? '',
    })),
  }));
}
