import {
  Exercise,
  FoodItem,
  HouseholdPortion,
  JointSubstitution,
  MealPlanRecipe,
  MetCategory,
  MovementPattern,
} from '../types/domain';

const NOW = new Date().toISOString();

// ---------- Códigos MET adicionales (valores aproximados del Compendio) ----------
export const EXTRA_MET_CODES: Record<string, MetCategory> = {
  '12030': {
    code: '12030',
    label: 'Trote ~8 km/h',
    metValue: 8.3,
    description: 'Trote continuo a ritmo moderado (aprox.)',
  },
  '17165': {
    code: '17165',
    label: 'Caminata rápida ~5.6 km/h',
    metValue: 4.3,
    description: 'Caminata a paso vivo en plano (aprox.)',
  },
  '01030': {
    code: '01030',
    label: 'Bicicleta esfuerzo moderado ~19–22 km/h',
    metValue: 8.0,
    description: 'Pedaleo moderado (aprox.)',
  },
};

// ---------- Ejercicios adicionales ----------
type Equip = Exercise['equipment'];
type Grip = Exercise['gripType'];

function ex(
  id: string,
  name: string,
  pattern: MovementPattern,
  primaryMuscle: string,
  equipment: Equip,
  gripType: Grip,
  defaultMetCode = '02054'
): Exercise {
  return {
    id,
    name,
    pattern,
    primaryMuscle,
    equipment,
    gripType,
    defaultMetCode,
    isCustom: false,
    isDeleted: false,
    updatedAt: NOW,
  };
}

export const EXTRA_EXERCISES: Exercise[] = [
  // Pecho
  ex('ex-incline-barbell-bench', 'Press Inclinado (Barra)', 'horizontal_push', 'Pectoral Superior', 'barbell', 'pronated'),
  ex('ex-db-bench', 'Press Plano con Mancuernas', 'horizontal_push', 'Pectoral', 'dumbbell', 'neutral'),
  ex('ex-high-incline-db', 'Press Inclinado Alto Mancuernas (Agarre Neutro)', 'vertical_push', 'Deltoides Anterior', 'dumbbell', 'neutral'),
  ex('ex-swiss-bar-press', 'Press Banca Barra Suiza (Agarre Neutro)', 'horizontal_push', 'Pectoral', 'barbell', 'neutral'),
  ex('ex-cable-crossover', 'Cruce de Poleas', 'isolation', 'Pectoral', 'cable', 'neutral'),
  ex('ex-pushup', 'Flexiones de Brazos', 'horizontal_push', 'Pectoral / Tríceps', 'bodyweight', 'pronated', '02022'),
  ex('ex-dips', 'Fondos en Paralelas', 'vertical_push', 'Pectoral Inferior / Tríceps', 'bodyweight', 'neutral'),
  // Hombro
  ex('ex-db-shoulder-press', 'Press Hombro con Mancuernas', 'vertical_push', 'Deltoides', 'dumbbell', 'pronated'),
  ex('ex-lateral-raise-db', 'Elevaciones Laterales Mancuernas', 'isolation', 'Deltoides Lateral', 'dumbbell', 'neutral'),
  ex('ex-rear-delt-fly', 'Pájaros en Máquina (Deltoides Posterior)', 'isolation', 'Deltoides Posterior', 'machine', 'neutral'),
  ex('ex-face-pull', 'Face Pull en Polea', 'horizontal_pull', 'Deltoides Posterior / Manguito', 'cable', 'neutral'),
  // Espalda
  ex('ex-barbell-row', 'Remo con Barra', 'horizontal_pull', 'Espalda Media', 'barbell', 'pronated'),
  ex('ex-seated-row', 'Remo Sentado en Polea (Agarre Neutro)', 'horizontal_pull', 'Espalda Media', 'cable', 'neutral'),
  ex('ex-db-row', 'Remo Unilateral con Mancuerna', 'horizontal_pull', 'Dorsal Ancho', 'dumbbell', 'neutral'),
  ex('ex-pullup', 'Dominadas', 'vertical_pull', 'Dorsal Ancho', 'bodyweight', 'pronated'),
  ex('ex-neutral-pullup', 'Dominadas Agarre Neutro', 'vertical_pull', 'Dorsal Ancho', 'bodyweight', 'neutral'),
  ex('ex-straight-arm-pulldown', 'Pullover en Polea (Brazos Rectos)', 'isolation', 'Dorsal Ancho', 'cable', 'pronated'),
  // Piernas
  ex('ex-front-squat', 'Sentadilla Frontal (Barra)', 'squat', 'Cuádriceps', 'barbell', 'pronated', '02052'),
  ex('ex-box-squat', 'Sentadilla a Cajón (Box Squat)', 'squat', 'Cuádriceps / Glúteo', 'barbell', 'pronated', '02052'),
  ex('ex-bulgarian-split', 'Sentadilla Búlgara', 'squat', 'Cuádriceps / Glúteo', 'dumbbell', 'neutral'),
  ex('ex-goblet-squat', 'Sentadilla Goblet', 'squat', 'Cuádriceps / Glúteo', 'dumbbell', 'neutral'),
  ex('ex-hack-squat', 'Sentadilla Hack en Máquina', 'squat', 'Cuádriceps', 'machine', 'neutral', '02052'),
  ex('ex-walking-lunge', 'Estocada Caminando', 'squat', 'Cuádriceps / Glúteo', 'dumbbell', 'neutral'),
  ex('ex-romanian-deadlift', 'Peso Muerto Rumano', 'hinge', 'Isquiosurales / Glúteo', 'barbell', 'pronated', '02052'),
  ex('ex-hip-thrust', 'Hip Thrust', 'hinge', 'Glúteo', 'barbell', 'pronated'),
  ex('ex-lying-leg-curl', 'Curl Femoral Tumbado', 'isolation', 'Isquiosurales', 'machine', 'neutral'),
  ex('ex-standing-calf', 'Gemelos de Pie', 'isolation', 'Gemelos', 'machine', 'neutral'),
  ex('ex-seated-calf', 'Gemelos Sentado', 'isolation', 'Sóleo', 'machine', 'neutral'),
  ex('ex-hip-abduction', 'Abducción de Cadera en Máquina', 'isolation', 'Glúteo Medio', 'machine', 'neutral'),
  ex('ex-glute-kickback', 'Patada de Glúteo en Polea', 'isolation', 'Glúteo', 'cable', 'none'),
  // Brazos
  ex('ex-barbell-curl', 'Curl con Barra', 'isolation', 'Bíceps', 'barbell', 'supinated'),
  ex('ex-db-curl', 'Curl con Mancuernas', 'isolation', 'Bíceps', 'dumbbell', 'supinated'),
  ex('ex-hammer-curl', 'Curl Martillo (Agarre Neutro)', 'isolation', 'Braquial / Bíceps', 'dumbbell', 'neutral'),
  ex('ex-preacher-curl', 'Curl Predicador en Máquina', 'isolation', 'Bíceps', 'machine', 'supinated'),
  ex('ex-triceps-pushdown', 'Extensión de Tríceps en Polea (Cuerda)', 'isolation', 'Tríceps', 'cable', 'neutral'),
  ex('ex-skullcrusher', 'Press Francés (Barra Z)', 'isolation', 'Tríceps', 'barbell', 'pronated'),
  ex('ex-overhead-triceps', 'Extensión de Tríceps sobre la Cabeza (Polea)', 'isolation', 'Tríceps', 'cable', 'neutral'),
  ex('ex-close-grip-bench', 'Press Banca Agarre Cerrado', 'horizontal_push', 'Tríceps / Pectoral', 'barbell', 'pronated'),
  // Core
  ex('ex-plank', 'Plancha Abdominal (min)', 'isolation', 'Core', 'bodyweight', 'none', '02022'),
  ex('ex-cable-crunch', 'Crunch en Polea', 'isolation', 'Abdominales', 'cable', 'none', '02022'),
  ex('ex-hanging-knee-raise', 'Elevación de Rodillas Colgado', 'isolation', 'Abdominales', 'bodyweight', 'pronated', '02022'),
  ex('ex-ab-wheel', 'Rueda Abdominal', 'isolation', 'Core', 'bodyweight', 'pronated', '02022'),
  // Cardio (las "reps" se registran como minutos)
  ex('ex-treadmill-run', 'Trote en Trotadora (min)', 'cardio', 'Cardiorrespiratorio', 'cardio', 'none', '12030'),
  ex('ex-brisk-walk', 'Caminata Rápida Exterior (min)', 'cardio', 'Cardiorrespiratorio', 'cardio', 'none', '17165'),
  ex('ex-outdoor-bike', 'Bicicleta Exterior (min)', 'cardio', 'Cardiorrespiratorio', 'cardio', 'none', '01030'),
];

// ---------- Matriz de sustitución articular ampliada ----------
export const EXTRA_SUBSTITUTIONS: JointSubstitution[] = [
  { id: 'sub-bench-shoulder-4', sourceExerciseId: 'ex-bench-barbell', joint: 'shoulder', substituteExerciseId: 'ex-swiss-bar-press', priorityRank: 4, rationale: 'La barra suiza permite agarre neutro y reduce la rotación interna del hombro.' },
  { id: 'sub-ohp-shoulder-2', sourceExerciseId: 'ex-ohp-barbell', joint: 'shoulder', substituteExerciseId: 'ex-high-incline-db', priorityRank: 2, rationale: 'Banco inclinado alto con agarre neutro: trayectoria más amable para el hombro.' },
  { id: 'sub-squat-knee-0', sourceExerciseId: 'ex-back-squat', joint: 'knee', substituteExerciseId: 'ex-box-squat', priorityRank: 1, rationale: 'El cajón controla la profundidad y reduce la flexión extrema de rodilla.' },
  { id: 'sub-frontsquat-knee-1', sourceExerciseId: 'ex-front-squat', joint: 'knee', substituteExerciseId: 'ex-box-squat', priorityRank: 1, rationale: 'Controla la profundidad y la carga sobre la articulación.' },
  { id: 'sub-pullup-elbow-1', sourceExerciseId: 'ex-pullup', joint: 'elbow', substituteExerciseId: 'ex-neutral-pullup', priorityRank: 1, rationale: 'El agarre neutro reparte la carga entre braquial y bíceps, aliviando el codo.' },
  { id: 'sub-curl-elbow-1', sourceExerciseId: 'ex-barbell-curl', joint: 'elbow', substituteExerciseId: 'ex-hammer-curl', priorityRank: 1, rationale: 'Agarre neutro con menor tensión en el tendón del bíceps distal y epicóndilo.' },
  { id: 'sub-skull-elbow-1', sourceExerciseId: 'ex-skullcrusher', joint: 'elbow', substituteExerciseId: 'ex-triceps-pushdown', priorityRank: 1, rationale: 'Polea con cuerda y agarre neutro: carga constante y menos estrés en el codo.' },
  { id: 'sub-row-lumbar-1', sourceExerciseId: 'ex-barbell-row', joint: 'lumbar', substituteExerciseId: 'ex-seated-row', priorityRank: 1, rationale: 'Con el torso apoyado/estable se elimina la demanda isométrica lumbar.' },
  { id: 'sub-rdl-lumbar-1', sourceExerciseId: 'ex-romanian-deadlift', joint: 'lumbar', substituteExerciseId: 'ex-hip-thrust', priorityRank: 1, rationale: 'Trabaja la cadera sin carga axial sobre la columna.' },
  { id: 'sub-dbpress-shoulder-1', sourceExerciseId: 'ex-db-shoulder-press', joint: 'shoulder', substituteExerciseId: 'ex-landmine-press', priorityRank: 1, rationale: 'El plano diagonal del landmine con agarre neutro es más cómodo para el hombro.' },
];

// ---------- Alimentos adicionales (valores por 100 g, aproximados; verifica el rotulado de tu producto) ----------
type Seal = FoodItem['chileWarningSeals'][number];

function food(
  id: string,
  name: string,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  fiber: number,
  seals: Seal[] = []
): FoodItem {
  return {
    id,
    name,
    source: 'CURATED_LOCAL',
    kcalPer100g: kcal,
    proteinPer100g: protein,
    carbsPer100g: carbs,
    fatPer100g: fat,
    fiberPer100g: fiber,
    chileWarningSeals: seals,
    isDeleted: false,
    updatedAt: NOW,
  };
}

export const EXTRA_FOOD_ITEMS: FoodItem[] = [
  food('food-lentejas-cocidas', 'Lentejas Cocidas', 116, 9.0, 20.1, 0.4, 7.9),
  food('food-porotos-negros', 'Porotos Negros Cocidos', 132, 8.9, 23.7, 0.5, 8.7),
  food('food-fideos-cocidos', 'Fideos / Pasta Cocida', 158, 5.8, 30.9, 0.9, 1.8),
  food('food-papa-cocida', 'Papa Cocida', 87, 1.9, 20.1, 0.1, 1.8),
  food('food-camote-cocido', 'Camote Cocido', 90, 2.0, 20.7, 0.2, 3.3),
  food('food-quinoa-cocida', 'Quinoa Cocida', 120, 4.4, 21.3, 1.9, 2.8),
  food('food-avena', 'Avena en Hojuelas (seca)', 389, 16.9, 66.3, 6.9, 10.6, ['ALTO EN CALORÍAS']),
  food('food-leche-descremada', 'Leche Descremada', 34, 3.4, 5.0, 0.1, 0),
  food('food-leche-entera', 'Leche Entera', 61, 3.2, 4.8, 3.3, 0),
  food('food-yogur-natural', 'Yogur Natural sin Azúcar', 56, 5.7, 7.7, 0.2, 0),
  food('food-platano', 'Plátano', 89, 1.1, 22.8, 0.3, 2.6),
  food('food-manzana', 'Manzana', 52, 0.3, 13.8, 0.2, 2.4),
  food('food-pan-molde-integral', 'Pan de Molde Integral', 252, 12.5, 42.7, 3.5, 6.0, ['ALTO EN SODIO']),
  food('food-aceite-oliva', 'Aceite de Oliva', 884, 0, 0, 100, 0, ['ALTO EN CALORÍAS']),
  food('food-salmon-cocido', 'Salmón Cocido', 206, 22.1, 0, 12.4, 0),
  food('food-vacuno-magro', 'Carne de Vacuno Magra Cocida', 190, 28.0, 0, 8.0, 0),
  food('food-pavo-pechuga', 'Pechuga de Pavo Cocida', 135, 30.0, 0, 1.0, 0),
  food('food-almendras', 'Almendras', 579, 21.2, 21.6, 49.9, 12.5),
  food('food-nueces', 'Nueces', 654, 15.2, 13.7, 65.2, 6.7),
  food('food-tomate', 'Tomate', 18, 0.9, 3.9, 0.2, 1.2),
  food('food-zanahoria', 'Zanahoria Cruda', 41, 0.9, 9.6, 0.2, 2.8),
  food('food-brocoli-cocido', 'Brócoli Cocido', 35, 2.4, 7.2, 0.4, 3.3),
  food('food-mantequilla-mani', 'Mantequilla de Maní', 588, 25.0, 20.0, 50.0, 6.0, ['ALTO EN CALORÍAS']),
  food('food-whey', 'Proteína Whey en Polvo', 400, 80.0, 8.0, 6.0, 0),
];

function portion(
  id: string,
  foodItemId: string,
  label: string,
  grams: number,
  region: HouseholdPortion['region'] = 'GENERAL'
): HouseholdPortion {
  return { id, foodItemId, label, grams, region };
}

export const EXTRA_PORTIONS: HouseholdPortion[] = [
  portion('por-lentejas-3-4', 'food-lentejas-cocidas', '3/4 taza cocida', 150, 'CL'),
  portion('por-porotos-3-4', 'food-porotos-negros', '3/4 taza cocida', 150, 'CL'),
  portion('por-fideos-3-4', 'food-fideos-cocidos', '3/4 taza cocida', 150, 'CL'),
  portion('por-papa-mediana', 'food-papa-cocida', '1 papa mediana', 150, 'CL'),
  portion('por-camote-mediano', 'food-camote-cocido', '1 camote mediano', 130),
  portion('por-quinoa-3-4', 'food-quinoa-cocida', '3/4 taza cocida', 140),
  portion('por-avena-media-taza', 'food-avena', '1/2 taza', 40),
  portion('por-leche-vaso', 'food-leche-descremada', '1 vaso (200 ml)', 206),
  portion('por-leche-entera-vaso', 'food-leche-entera', '1 vaso (200 ml)', 206),
  portion('por-yogur-pote', 'food-yogur-natural', '1 pote', 150, 'CL'),
  portion('por-platano-unidad', 'food-platano', '1 unidad mediana', 120),
  portion('por-manzana-unidad', 'food-manzana', '1 unidad mediana', 180),
  portion('por-pan-molde-reb', 'food-pan-molde-integral', '1 rebanada', 30, 'CL'),
  portion('por-aceite-cdta', 'food-aceite-oliva', '1 cucharadita', 5),
  portion('por-aceite-cda', 'food-aceite-oliva', '1 cucharada', 14),
  portion('por-salmon-porcion', 'food-salmon-cocido', '1 porción mediana', 120),
  portion('por-vacuno-porcion', 'food-vacuno-magro', '1 porción (palma de la mano)', 100, 'CL'),
  portion('por-pavo-porcion', 'food-pavo-pechuga', '1 porción', 100),
  portion('por-almendras-punado', 'food-almendras', '1 puñado', 28),
  portion('por-nueces-punado', 'food-nueces', '1 puñado (5 nueces)', 25),
  portion('por-mani-cda', 'food-mantequilla-mani', '1 cucharada', 16),
  portion('por-whey-scoop', 'food-whey', '1 scoop', 30),
];

export const EXTRA_RECIPES: MealPlanRecipe[] = [
  {
    id: 'rec-desayuno-avena',
    title: 'Desayuno: Avena con Leche, Plátano y Nueces',
    slot: 'desayuno',
    ingredients: [
      { foodItemId: 'food-avena', gramsPerPerson: 40 },
      { foodItemId: 'food-leche-descremada', gramsPerPerson: 200 },
      { foodItemId: 'food-platano', gramsPerPerson: 120 },
      { foodItemId: 'food-nueces', gramsPerPerson: 15 },
    ],
  },
  {
    id: 'rec-cena-salmon',
    title: 'Cena: Salmón, Camote y Brócoli',
    slot: 'cena',
    ingredients: [
      { foodItemId: 'food-salmon-cocido', gramsPerPerson: 120 },
      { foodItemId: 'food-camote-cocido', gramsPerPerson: 130 },
      { foodItemId: 'food-brocoli-cocido', gramsPerPerson: 100 },
      { foodItemId: 'food-aceite-oliva', gramsPerPerson: 5 },
    ],
  },
];
