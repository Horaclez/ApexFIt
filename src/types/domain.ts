export type UUID = string;
export type ISODateString = string;

export type Sex = 'male' | 'female';
export type GoalType = 'fat_loss' | 'maintenance' | 'muscle_gain' | 'recomp';
export type MovementPattern =
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'squat'
  | 'hinge'
  | 'isolation'
  | 'cardio'
  | 'hypopressive';

export type JointRegion = 'shoulder' | 'elbow' | 'knee' | 'lumbar' | 'wrist';
export type SetTag = 'W' | 'N' | 'D' | 'F' | 'P' | 'M';
export type Laterality = 'B' | 'L' | 'R';
export type MealSlot = 'desayuno' | 'almuerzo' | 'once' | 'cena' | 'snack' | 'pre_entreno';
export type MedInteractionClass = 'levothyroxine_4h' | 'digoxin_aspirin_nitro_3h' | 'general_2h';

export interface ReminderSetting {
  enabled: boolean;
  time: string; // HH:MM local
}

export interface Reminders {
  weighIn: ReminderSetting;
  hypopressive: ReminderSetting;
  medications: { enabled: boolean };
  backup: { enabled: boolean };
}

export interface UserProfile {
  id: UUID;
  name: string;
  sex: Sex;
  birthDate: string;
  heightCm: number;
  palFactor: 1.2 | 1.375 | 1.55 | 1.725 | 1.9;
  goalType: GoalType;
  weeklyPaceKg: number;
  bodyFatPct?: number;
  targetSleepTime: string;
  usdaApiKey?: string;
  /** false/undefined = aún no pasa por la pantalla de bienvenida */
  onboarded?: boolean;
  waterGoalMl?: number;
  stepsGoal?: number;
  reminders?: Reminders;
  socialEnabled: boolean;
  optionalModules: {
    caffeineCutoff: boolean;
    fiberMedicationSpacing: boolean;
    hypopressiveTimer: boolean;
  };
  updatedAt: ISODateString;
}

export interface GymProfile {
  id: UUID;
  name: string;
  environment: 'gym' | 'home' | 'travel';
  availableBarsKg: number[];
  availablePlatesKg: number[];
  minMachineIncrementKg: number;
  unit: 'kg' | 'lb';
  updatedAt: ISODateString;
}

export interface MetCategory {
  code: string;
  label: string;
  metValue: number;
  description: string;
}

export interface Exercise {
  id: UUID;
  name: string;
  pattern: MovementPattern;
  primaryMuscle: string;
  equipment: 'machine' | 'barbell' | 'dumbbell' | 'cable' | 'bodyweight' | 'cardio';
  gripType: 'neutral' | 'pronated' | 'supinated' | 'mixed' | 'none';
  defaultMetCode: string;
  isCustom: boolean;
  isDeleted: boolean;
  updatedAt: ISODateString;
}

export interface JointSubstitution {
  id: UUID;
  sourceExerciseId: UUID;
  joint: JointRegion;
  substituteExerciseId: UUID;
  priorityRank: number;
  rationale: string;
}

export interface TemplateExercise {
  exerciseId: UUID;
  targetSets: number;
  repMin: number;
  repMax: number;
  targetRir: number;
  restSeconds: number;
  templateNote: string;
}

export interface WorkoutTemplate {
  id: UUID;
  name: string;
  gymProfileId: UUID;
  exercises: TemplateExercise[];
  programId?: string;
  sortOrder: number;
  isDeleted: boolean;
  updatedAt: ISODateString;
}

export interface SetLog {
  id: UUID;
  exerciseId: UUID;
  setOrder: number;
  tag: SetTag;
  side: Laterality;
  weightKg: number;
  reps: number;
  rir: number;
  estimated1Rm: number;
  completed: boolean;
}

export interface WorkoutSession {
  id: UUID;
  templateId?: UUID;
  gymProfileId: UUID;
  startedAt: ISODateString;
  endedAt?: ISODateString;
  durationMinutes: number;
  netMetKcal: number;
  painFlags: JointRegion[];
  sets: SetLog[];
  isDeleted: boolean;
  updatedAt: ISODateString;
}

export interface BodyMetricLog {
  id: UUID;
  date: string;
  weightKg: number;
  ewmaTrendKg: number;
  bodyFatPct?: number;
  steps?: number;
  sleepHours?: number;
  waterMl: number;
  updatedAt: ISODateString;
}

export interface FoodItem {
  id: UUID;
  barcode?: string;
  name: string;
  source: 'INTA_2018' | 'USDA' | 'OFF' | 'CURATED_LOCAL' | 'USER';
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  caffeineMgPer100g?: number;
  isSolubleFiberSupplement?: boolean;
  isFavorite?: boolean;
  chileWarningSeals: ('ALTO EN CALORÍAS' | 'ALTO EN AZÚCARES' | 'ALTO EN GRASAS SATURADAS' | 'ALTO EN SODIO')[];
  isDeleted: boolean;
  updatedAt: ISODateString;
}

export interface HouseholdPortion {
  id: UUID;
  foodItemId: UUID;
  label: string;
  grams: number;
  region: 'CL' | 'LATAM' | 'GENERAL';
}

export interface FoodLog {
  id: UUID;
  date: string;
  loggedAtUtc: ISODateString;
  slot: MealSlot;
  foodItemId: UUID;
  foodNameSnapshot: string;
  portionLabel?: string;
  grams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  caffeineMg: number;
  isSolubleFiberSupplement: boolean;
  isDeleted: boolean;
}

export interface MedicationSchedule {
  id: UUID;
  name: string;
  interactionClass: MedInteractionClass;
  timeLocal: string;
  active: boolean;
}

export interface MealPlanRecipe {
  id: UUID;
  title: string;
  slot: MealSlot;
  isCustom?: boolean;
  isDeleted?: boolean;
  updatedAt?: ISODateString;
  ingredients: {
    foodItemId: UUID;
    gramsPerPerson: number;
  }[];
}

export interface FullBackupPayload {
  schemaVersion: 1;
  exportedAt: ISODateString;
  profile: UserProfile | null;
  gymProfiles: GymProfile[];
  exercises: Exercise[];
  substitutions: JointSubstitution[];
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  bodyMetrics: BodyMetricLog[];
  foodItems: FoodItem[];
  portions: HouseholdPortion[];
  foodLogs: FoodLog[];
  medications: MedicationSchedule[];
  outdoorActivities?: OutdoorActivity[];
  routes?: SavedRoute[];
  goals?: StrengthGoal[];
  measurements?: BodyMeasurement[];
  recipes?: MealPlanRecipe[];
}

// ---------- Actividad al aire libre ----------
export type OutdoorActivityType = 'walk' | 'run' | 'bike';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface SavedRoute {
  id: UUID;
  name: string;
  activityType: OutdoorActivityType;
  points: LatLng[];
  distanceKm: number;
  ascentM?: number;
  isLoop: boolean;
  isFavorite?: boolean;
  isDeleted: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface OutdoorActivity {
  id: UUID;
  activityType: OutdoorActivityType;
  startedAt: ISODateString;
  endedAt: ISODateString;
  durationMinutes: number;
  distanceKm: number;
  avgSpeedKmh: number;
  netKcal: number;
  ascentM?: number;
  route: LatLng[];
  isDeleted: boolean;
  updatedAt: ISODateString;
}

// ---------- Metas de fuerza, medidas y fotos ----------
export type GoalMetric = 'e1rm' | 'weight';

export interface StrengthGoal {
  id: UUID;
  exerciseId: UUID;
  metric: GoalMetric;
  targetKg: number;
  deadline?: string; // AAAA-MM-DD, opcional
  achievedAt?: ISODateString;
  isDeleted: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface BodyMeasurement {
  id: UUID;
  date: string;
  waistCm?: number;
  hipCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  calfCm?: number;
  neckCm?: number;
  isDeleted: boolean;
  updatedAt: ISODateString;
}

export interface ProgressPhoto {
  id: UUID;
  date: string;
  label: 'frente' | 'lado' | 'espalda';
  dataUrl: string;
  isDeleted: boolean;
  updatedAt: ISODateString;
}

// ---------- Programas de entrenamiento prearmados ----------
export interface ProgramDay {
  name: string;
  exercises: {
    exerciseId: UUID;
    sets: number;
    repMin: number;
    repMax: number;
    rir: number;
    rest: number;
    note?: string;
  }[];
}

export interface TrainingProgram {
  id: string;
  name: string;
  description: string;
  level: 'principiante' | 'intermedio' | 'avanzado';
  environment: 'gym' | 'home';
  daysPerWeek: number;
  focus: 'fuerza' | 'hipertrofia' | 'general';
  days: ProgramDay[];
}
