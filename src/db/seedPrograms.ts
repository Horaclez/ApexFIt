import { ProgramDay, TrainingProgram } from '../types/domain';

type Row = ProgramDay['exercises'][number];

/** Atajo: ejercicio, series, rango de reps, RIR objetivo, descanso (s), nota técnica. */
function r(exerciseId: string, sets: number, repMin: number, repMax: number, rir = 2, rest = 90, note = ''): Row {
  return { exerciseId, sets, repMin, repMax, rir, rest, note };
}

export const SEED_PROGRAMS: TrainingProgram[] = [
  {
    id: 'prog-fullbody-3',
    name: 'Cuerpo completo 3 días',
    description: 'La mejor puerta de entrada: todo el cuerpo 3 veces por semana (lun-mié-vie). Ideal para empezar o retomar.',
    level: 'principiante',
    environment: 'gym',
    daysPerWeek: 3,
    focus: 'general',
    days: [
      {
        name: 'Cuerpo completo A',
        exercises: [
          r('ex-leg-press', 3, 8, 12, 2, 120, 'Baja controlado; no despegues la espalda del respaldo.'),
          r('ex-chest-press-machine', 3, 8, 12, 2, 90),
          r('ex-lat-pulldown', 3, 8, 12, 2, 90, 'Lleva la barra a la clavícula sin balancear.'),
          r('ex-db-shoulder-press', 2, 10, 12, 2, 75),
          r('ex-seated-leg-curl', 2, 10, 15, 1, 75),
          r('ex-plank', 1, 1, 2, 2, 45, 'Minutos. Glúteos y abdomen firmes.'),
        ],
      },
      {
        name: 'Cuerpo completo B',
        exercises: [
          r('ex-goblet-squat', 3, 8, 12, 2, 90),
          r('ex-incline-db-neutral', 3, 8, 12, 2, 90),
          r('ex-seated-row', 3, 8, 12, 2, 90),
          r('ex-romanian-deadlift', 3, 8, 10, 2, 120, 'Espalda neutra; la barra roza las piernas.'),
          r('ex-lateral-raise-db', 2, 12, 15, 1, 60),
          r('ex-triceps-pushdown', 2, 10, 15, 1, 60),
        ],
      },
      {
        name: 'Cuerpo completo C',
        exercises: [
          r('ex-hack-squat', 3, 8, 12, 2, 120),
          r('ex-db-bench', 3, 8, 12, 2, 90),
          r('ex-db-row', 3, 8, 12, 2, 75, 'Una mano apoyada; tira con el codo, no con la mano.'),
          r('ex-hip-thrust', 3, 8, 12, 2, 90),
          r('ex-hammer-curl', 2, 10, 12, 1, 60),
          r('ex-incline-treadmill', 1, 15, 20, 3, 30, 'Minutos. Inclinación 8-10 %, ritmo cómodo.'),
        ],
      },
    ],
  },
  {
    id: 'prog-upper-lower-4',
    name: 'Torso / pierna 4 días',
    description: 'Dos días de torso y dos de pierna a la semana. Buen equilibrio entre volumen y recuperación.',
    level: 'intermedio',
    environment: 'gym',
    daysPerWeek: 4,
    focus: 'hipertrofia',
    days: [
      {
        name: 'Torso A (fuerza)',
        exercises: [
          r('ex-bench-barbell', 4, 5, 8, 2, 150, 'Retracción escapular firme.'),
          r('ex-barbell-row', 4, 6, 10, 2, 120),
          r('ex-db-shoulder-press', 3, 8, 12, 2, 90),
          r('ex-lat-pulldown-neutral', 3, 8, 12, 2, 90),
          r('ex-skullcrusher', 2, 10, 12, 1, 60),
          r('ex-barbell-curl', 2, 10, 12, 1, 60),
        ],
      },
      {
        name: 'Pierna A (fuerza)',
        exercises: [
          r('ex-back-squat', 4, 5, 8, 2, 150, 'Profundidad hasta donde mantengas la espalda neutra.'),
          r('ex-romanian-deadlift', 3, 6, 10, 2, 120),
          r('ex-leg-press', 3, 10, 15, 2, 90),
          r('ex-seated-leg-curl', 3, 10, 15, 1, 75),
          r('ex-standing-calf', 4, 10, 15, 1, 60),
          r('ex-cable-crunch', 3, 10, 15, 1, 60),
        ],
      },
      {
        name: 'Torso B (volumen)',
        exercises: [
          r('ex-incline-barbell-bench', 3, 8, 12, 2, 120),
          r('ex-seated-row', 3, 8, 12, 2, 90),
          r('ex-cable-crossover', 3, 12, 15, 1, 60),
          r('ex-lateral-raise-db', 4, 12, 20, 1, 60),
          r('ex-face-pull', 3, 12, 20, 1, 60),
          r('ex-overhead-triceps', 3, 10, 15, 1, 60),
          r('ex-hammer-curl', 3, 10, 15, 1, 60),
        ],
      },
      {
        name: 'Pierna B (volumen)',
        exercises: [
          r('ex-hack-squat', 4, 8, 12, 2, 120),
          r('ex-hip-thrust', 3, 8, 12, 2, 90),
          r('ex-bulgarian-split', 3, 8, 12, 2, 90),
          r('ex-lying-leg-curl', 3, 10, 15, 1, 75),
          r('ex-leg-extension', 3, 12, 15, 1, 60),
          r('ex-seated-calf', 4, 12, 20, 1, 60),
        ],
      },
    ],
  },
  {
    id: 'prog-ppl-6',
    name: 'Empuje / tracción / pierna',
    description: 'Tres rutinas que repites dos veces por semana (6 días). Para quien ya entrena con constancia y busca hipertrofia.',
    level: 'avanzado',
    environment: 'gym',
    daysPerWeek: 6,
    focus: 'hipertrofia',
    days: [
      {
        name: 'Empuje (pecho, hombro, tríceps)',
        exercises: [
          r('ex-bench-barbell', 4, 6, 10, 2, 120),
          r('ex-incline-db-neutral', 3, 8, 12, 2, 90),
          r('ex-db-shoulder-press', 3, 8, 12, 2, 90),
          r('ex-lateral-raise-db', 4, 12, 20, 1, 60),
          r('ex-cable-crossover', 3, 12, 15, 1, 60),
          r('ex-triceps-pushdown', 3, 10, 15, 1, 60),
        ],
      },
      {
        name: 'Tracción (espalda, bíceps)',
        exercises: [
          r('ex-pullup', 4, 6, 10, 2, 120, 'Si no llegas a las reps, usa jalón al pecho.'),
          r('ex-barbell-row', 4, 6, 10, 2, 120),
          r('ex-seated-row', 3, 10, 12, 2, 90),
          r('ex-rear-delt-fly', 3, 12, 20, 1, 60),
          r('ex-barbell-curl', 3, 8, 12, 1, 60),
          r('ex-hammer-curl', 3, 10, 15, 1, 60),
        ],
      },
      {
        name: 'Pierna completa',
        exercises: [
          r('ex-back-squat', 4, 6, 10, 2, 150),
          r('ex-romanian-deadlift', 3, 8, 10, 2, 120),
          r('ex-leg-press', 3, 10, 15, 2, 90),
          r('ex-lying-leg-curl', 3, 10, 15, 1, 75),
          r('ex-leg-extension', 3, 12, 15, 1, 60),
          r('ex-standing-calf', 4, 10, 15, 1, 60),
        ],
      },
    ],
  },
  {
    id: 'prog-strength-3',
    name: 'Fuerza básica 3 días',
    description: 'Sentadilla, press y peso muerto con pocas repeticiones y descansos largos. Enfocado en subir tus marcas.',
    level: 'intermedio',
    environment: 'gym',
    daysPerWeek: 3,
    focus: 'fuerza',
    days: [
      {
        name: 'Día de sentadilla',
        exercises: [
          r('ex-back-squat', 5, 3, 5, 2, 180, 'Sube carga cuando completes todas las series en el tope del rango.'),
          r('ex-bench-barbell', 3, 6, 8, 2, 120),
          r('ex-barbell-row', 3, 6, 8, 2, 120),
          r('ex-plank', 1, 1, 2, 2, 45, 'Minutos.'),
        ],
      },
      {
        name: 'Día de press',
        exercises: [
          r('ex-bench-barbell', 5, 3, 5, 2, 180),
          r('ex-ohp-barbell', 3, 5, 8, 2, 120),
          r('ex-pullup', 3, 5, 8, 2, 120),
          r('ex-skullcrusher', 2, 8, 10, 1, 60),
        ],
      },
      {
        name: 'Día de peso muerto',
        exercises: [
          r('ex-deadlift-conventional', 3, 3, 5, 2, 180, 'Espalda neutra; empuja el piso con las piernas.'),
          r('ex-front-squat', 3, 5, 8, 2, 150),
          r('ex-incline-barbell-bench', 3, 6, 8, 2, 120),
          r('ex-cable-crunch', 3, 10, 15, 1, 60),
        ],
      },
    ],
  },
  {
    id: 'prog-home-3',
    name: 'Casa sin máquinas 3 días',
    description: 'Solo mancuernas y peso corporal. Para entrenar en casa o de viaje.',
    level: 'principiante',
    environment: 'home',
    daysPerWeek: 3,
    focus: 'general',
    days: [
      {
        name: 'Casa A',
        exercises: [
          r('ex-goblet-squat', 3, 10, 15, 2, 75),
          r('ex-pushup', 3, 8, 15, 2, 75, 'Si es muy difícil, apoya las rodillas.'),
          r('ex-db-row', 3, 10, 12, 2, 75),
          r('ex-db-shoulder-press', 2, 10, 12, 2, 75),
          r('ex-plank', 1, 1, 2, 2, 45, 'Minutos.'),
        ],
      },
      {
        name: 'Casa B',
        exercises: [
          r('ex-bulgarian-split', 3, 8, 12, 2, 90),
          r('ex-floor-press', 3, 8, 12, 2, 75),
          r('ex-db-row', 3, 10, 12, 2, 75),
          r('ex-lateral-raise-db', 3, 12, 15, 1, 60),
          r('ex-hammer-curl', 2, 10, 15, 1, 60),
        ],
      },
      {
        name: 'Casa C',
        exercises: [
          r('ex-walking-lunge', 3, 10, 14, 2, 75),
          r('ex-pushup', 3, 8, 15, 2, 75),
          r('ex-goblet-squat', 3, 12, 15, 2, 75),
          r('ex-overhead-triceps', 2, 10, 15, 1, 60),
          r('ex-brisk-walk', 1, 20, 30, 3, 30, 'Minutos, a paso vivo.'),
        ],
      },
    ],
  },
  {
    id: 'prog-arms-addon',
    name: 'Complemento: brazos y hombros',
    description: 'Una sesión corta para sumar a cualquier programa cuando quieras más volumen de brazos.',
    level: 'intermedio',
    environment: 'gym',
    daysPerWeek: 1,
    focus: 'hipertrofia',
    days: [
      {
        name: 'Brazos y hombros',
        exercises: [
          r('ex-lateral-raise-db', 4, 12, 20, 1, 60),
          r('ex-rear-delt-fly', 3, 12, 20, 1, 60),
          r('ex-preacher-curl', 3, 8, 12, 1, 60),
          r('ex-overhead-triceps', 3, 10, 15, 1, 60),
          r('ex-hammer-curl', 3, 10, 15, 1, 60),
          r('ex-triceps-pushdown', 3, 10, 15, 1, 60),
        ],
      },
    ],
  },
];
