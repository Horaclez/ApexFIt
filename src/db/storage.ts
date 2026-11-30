import {
  BodyMetricLog,
  Exercise,
  FoodItem,
  FoodLog,
  FullBackupPayload,
  GymProfile,
  HouseholdPortion,
  JointSubstitution,
  BodyMeasurement,
  MealPlanRecipe,
  MedicationSchedule,
  OutdoorActivity,
  ProgressPhoto,
  SavedRoute,
  StrengthGoal,
  UserProfile,
  WorkoutSession,
  WorkoutTemplate,
} from '../types/domain';
import {
  DEFAULT_USER_PROFILE,
  SEED_BODY_METRICS,
  SEED_EXERCISES,
  SEED_FOOD_ITEMS,
  SEED_GYM_PROFILES,
  SEED_HOUSEHOLD_PORTIONS,
  SEED_RECIPES,
  SEED_SUBSTITUTIONS,
  SEED_TEMPLATES,
} from './seeds';

const DB_NAME = 'SuperFitnessOfflineDB';
const DB_VERSION = 3; // v2: rutas y actividades; v3: metas, medidas, fotos y recetas

export type StoreName =
  | 'profile'
  | 'gymProfiles'
  | 'exercises'
  | 'substitutions'
  | 'templates'
  | 'sessions'
  | 'bodyMetrics'
  | 'foodItems'
  | 'portions'
  | 'foodLogs'
  | 'medications'
  | 'outdoorActivities'
  | 'routes'
  | 'goals'
  | 'measurements'
  | 'photos'
  | 'recipes';

const ALL_STORES: StoreName[] = [
  'profile',
  'gymProfiles',
  'exercises',
  'substitutions',
  'templates',
  'sessions',
  'bodyMetrics',
  'foodItems',
  'portions',
  'foodLogs',
  'medications',
  'outdoorActivities',
  'routes',
  'goals',
  'measurements',
  'photos',
  'recipes',
];

type WithId = { id: string };

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

class OfflineDatabase {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB no está disponible en este entorno.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const database = request.result;
        for (const store of ALL_STORES) {
          if (!database.objectStoreNames.contains(store)) {
            database.createObjectStore(store, { keyPath: 'id' });
          }
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.dbPromise = null; // permite reintentar
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  /** Primer arranque: perfil, rutinas y gimnasios. Siempre: agrega al catálogo lo nuevo sin tocar lo del usuario. */
  async initWithSeeds(): Promise<void> {
    const profiles = await this.getAll<UserProfile>('profile');
    const firstRun = profiles.length === 0;

    if (firstRun) {
      await this.put('profile', DEFAULT_USER_PROFILE);
      await this.bulkPut('gymProfiles', SEED_GYM_PROFILES);
      await this.bulkPut('templates', SEED_TEMPLATES);
      await this.bulkPut('bodyMetrics', SEED_BODY_METRICS);
    }

    await this.insertMissing('exercises', SEED_EXERCISES);
    await this.insertMissing('substitutions', SEED_SUBSTITUTIONS);
    await this.insertMissing('foodItems', SEED_FOOD_ITEMS);
    await this.insertMissing('portions', SEED_HOUSEHOLD_PORTIONS);
    await this.insertMissing('recipes', SEED_RECIPES);
  }

  /** Inserta solo los registros cuyo id aún no existe (nunca pisa datos editados por el usuario). */
  private async insertMissing<T extends WithId>(storeName: StoreName, seeds: T[]): Promise<void> {
    const existing = await this.getAll<WithId>(storeName);
    const ids = new Set(existing.map((e) => e.id));
    const missing = seeds.filter((s) => !ids.has(s.id));
    await this.bulkPut(storeName, missing);
  }

  async getAll<T>(storeName: StoreName): Promise<T[]> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  }

  async getById<T>(storeName: StoreName, id: string): Promise<T | undefined> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  async put<T extends WithId>(storeName: StoreName, item: T): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async bulkPut<T extends WithId>(storeName: StoreName, items: T[]): Promise<void> {
    if (items.length === 0) return;
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const item of items) store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  /** Borrado físico. Para datos del usuario se prefiere el borrado lógico (isDeleted). */
  async remove(storeName: StoreName, id: string): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async clearStore(storeName: StoreName): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async exportFullJson(): Promise<string> {
    const profiles = await this.getAll<UserProfile>('profile');
    const payload: FullBackupPayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile: profiles[0] ?? null,
      gymProfiles: await this.getAll<GymProfile>('gymProfiles'),
      exercises: await this.getAll<Exercise>('exercises'),
      substitutions: await this.getAll<JointSubstitution>('substitutions'),
      templates: await this.getAll<WorkoutTemplate>('templates'),
      sessions: await this.getAll<WorkoutSession>('sessions'),
      bodyMetrics: await this.getAll<BodyMetricLog>('bodyMetrics'),
      foodItems: await this.getAll<FoodItem>('foodItems'),
      portions: await this.getAll<HouseholdPortion>('portions'),
      foodLogs: await this.getAll<FoodLog>('foodLogs'),
      medications: await this.getAll<MedicationSchedule>('medications'),
      outdoorActivities: await this.getAll<OutdoorActivity>('outdoorActivities'),
      routes: await this.getAll<SavedRoute>('routes'),
      goals: await this.getAll<StrengthGoal>('goals'),
      measurements: await this.getAll<BodyMeasurement>('measurements'),
      recipes: await this.getAll<MealPlanRecipe>('recipes'),
    };
    return JSON.stringify(payload, null, 2);
  }

  /**
   * Restaura un respaldo. mode 'merge' agrega/actualiza por id; 'replace' deja la base idéntica al respaldo.
   * Valida el contenido antes de escribir para no dejar la base a medias con un archivo dañado.
   */
  async importFullJson(rawJson: string, mode: 'merge' | 'replace' = 'merge'): Promise<void> {
    let data: FullBackupPayload;
    try {
      data = JSON.parse(rawJson) as FullBackupPayload;
    } catch {
      throw new Error('El archivo no es un JSON válido.');
    }
    if (!data || data.schemaVersion !== 1) {
      throw new Error('Versión de respaldo incompatible.');
    }

    const arr = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
    const valid = <T extends WithId>(items: T[]) =>
      items.filter((i) => i && typeof i === 'object' && typeof i.id === 'string' && i.id.length > 0);

    const plan: [StoreName, WithId[]][] = [
      ['gymProfiles', valid(arr<GymProfile>(data.gymProfiles))],
      ['exercises', valid(arr<Exercise>(data.exercises))],
      ['substitutions', valid(arr<JointSubstitution>(data.substitutions))],
      ['templates', valid(arr<WorkoutTemplate>(data.templates))],
      ['sessions', valid(arr<WorkoutSession>(data.sessions))],
      ['bodyMetrics', valid(arr<BodyMetricLog>(data.bodyMetrics))],
      ['foodItems', valid(arr<FoodItem>(data.foodItems))],
      ['portions', valid(arr<HouseholdPortion>(data.portions))],
      ['foodLogs', valid(arr<FoodLog>(data.foodLogs))],
      ['medications', valid(arr<MedicationSchedule>(data.medications))],
      ['outdoorActivities', valid(arr<OutdoorActivity>(data.outdoorActivities))],
      ['routes', valid(arr<SavedRoute>(data.routes))],
      ['goals', valid(arr<StrengthGoal>(data.goals))],
      ['measurements', valid(arr<BodyMeasurement>(data.measurements))],
      ['recipes', valid(arr<MealPlanRecipe>(data.recipes))],
    ];

    if (mode === 'replace') {
      // Las fotos de progreso no viajan en el respaldo, así que nunca se borran aquí
      for (const [store] of plan) await this.clearStore(store);
      if (data.profile) await this.clearStore('profile');
    }
    if (data.profile && typeof data.profile.id === 'string') await this.put('profile', data.profile);
    for (const [store, items] of plan) await this.bulkPut(store, items);
  }

  async exportWorkoutsCsv(): Promise<string> {
    const sessions = await this.getAll<WorkoutSession>('sessions');
    const exercises = await this.getAll<Exercise>('exercises');
    const exMap = new Map(exercises.map((e) => [e.id, e.name]));

    const rows: string[] = [
      'session_id,started_at,duration_min,net_met_kcal,exercise,set_order,tag,side,weight_kg,reps,rir,e1rm',
    ];

    for (const s of sessions) {
      if (s.isDeleted) continue;
      for (const set of s.sets) {
        rows.push(
          [
            s.id,
            s.startedAt,
            s.durationMinutes,
            Math.round(s.netMetKcal),
            exMap.get(set.exerciseId) ?? set.exerciseId,
            set.setOrder,
            set.tag,
            set.side,
            set.weightKg,
            set.reps,
            set.rir,
            set.estimated1Rm.toFixed(1),
          ]
            .map(csvCell)
            .join(',')
        );
      }
    }
    return rows.join('\n');
  }

  async exportOutdoorCsv(): Promise<string> {
    const activities = await this.getAll<OutdoorActivity>('outdoorActivities');
    const rows = ['activity_id,type,started_at,duration_min,distance_km,avg_speed_kmh,net_kcal'];
    for (const a of activities) {
      if (a.isDeleted) continue;
      rows.push(
        [a.id, a.activityType, a.startedAt, a.durationMinutes, a.distanceKm, a.avgSpeedKmh, a.netKcal]
          .map(csvCell)
          .join(',')
      );
    }
    return rows.join('\n');
  }
}

export const db = new OfflineDatabase();
