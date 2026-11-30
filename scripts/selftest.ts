// Pruebas rápidas de la lógica pura. Ejecutar con: npm test
import assert from 'node:assert/strict';
import { SEED_EXERCISES, DEFAULT_USER_PROFILE } from '../src/db/seeds';
import { buildMetabolicSummary, calculateBmr, computeEwmaSeries, estimateAdaptiveTdee } from '../src/engine/metabolic';
import { calculateEstimated1Rm, calculatePlateBreakdown } from '../src/engine/strength';
import { parseShorthandWorkout } from '../src/engine/shorthandParser';
import { calculateCaffeineCutoffs, checkFiberMedicationConflicts } from '../src/engine/recovery';
import {
  estimateOutdoor,
  geometricLoop,
  haversineKm,
  metForSpeed,
  pathDistanceKm,
  simplifyPath,
} from '../src/engine/outdoor';
import { BodyMetricLog, FoodLog, MedicationSchedule, StrengthGoal, WorkoutSession } from '../src/types/domain';
import { SEED_PROGRAMS } from '../src/db/seedPrograms';
import { SEED_SUBSTITUTIONS, SEED_TEMPLATES, SEED_RECIPES, SEED_FOOD_ITEMS } from '../src/db/seeds';
import { programToTemplates, recommendProgram } from '../src/engine/programs';
import { detectRecords, detectStagnation, exerciseHistory, goalProgress } from '../src/engine/records';
import { parseGpx, toGpx } from '../src/engine/gpx';
import { climbKcal, computeAscentDescent } from '../src/engine/elevation';
import { weeklySummary } from '../src/engine/nutritionSummary';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
};

// ---- Texto rápido ----
test('parser: "Prensa 4x10 140kg RIR2"', () => {
  const r = parseShorthandWorkout('Prensa 4x10 140kg RIR2', SEED_EXERCISES);
  assert.ok(r);
  assert.equal(r.exercise.id, 'ex-leg-press');
  assert.equal(r.sets.length, 4);
  assert.equal(r.sets[0].weightKg, 140);
  assert.equal(r.sets[0].reps, 10);
  assert.equal(r.sets[0].rir, 2);
});
test('parser: RIR antes del peso no se confunde con el peso', () => {
  const r = parseShorthandWorkout('Prensa 4x10 RIR2 140kg', SEED_EXERCISES);
  assert.ok(r);
  assert.equal(r.sets[0].weightKg, 140);
  assert.equal(r.sets[0].rir, 2);
});
test('parser: "Press banca 3x8 80kg + 1x12 60kg D"', () => {
  const r = parseShorthandWorkout('Press banca 3x8 80kg + 1x12 60kg D', SEED_EXERCISES);
  assert.ok(r);
  assert.equal(r.sets.length, 4);
  assert.equal(r.sets[3].weightKg, 60);
  assert.equal(r.sets[3].tag, 'D');
  assert.equal(r.sets[0].tag, 'N');
});
test('parser: "Lat pull down 3x12 55kg"', () => {
  const r = parseShorthandWorkout('Lat pull down 3x12 55kg', SEED_EXERCISES);
  assert.equal(r?.exercise.id, 'ex-lat-pulldown');
});
test('parser: cardio "Caminata inclinada 35min"', () => {
  const r = parseShorthandWorkout('Caminata inclinada 35min', SEED_EXERCISES);
  assert.equal(r?.exercise.id, 'ex-incline-treadmill');
  assert.equal(r?.sets[0].reps, 35);
});
test('parser: tolera tildes ("jalon al pecho")', () => {
  const r = parseShorthandWorkout('jalon al pecho 3x10 50kg', SEED_EXERCISES);
  assert.equal(r?.exercise.id, 'ex-lat-pulldown-neutral');
});
test('parser: texto sin ejercicio devuelve null', () => {
  assert.equal(parseShorthandWorkout('hola 3x10 20kg', SEED_EXERCISES), null);
});

// ---- Fuerza ----
test('e1RM Epley/Brzycki con RIR', () => {
  const r = calculateEstimated1Rm(100, 5, 2); // r_eff = 7
  assert.equal(r.epley, 123.3);
  assert.equal(r.brzycki, 120);
});
test('e1RM de 1 rep al fallo = peso', () => {
  assert.equal(calculateEstimated1Rm(150, 1, 0).average, 150);
});
test('discos: 100 kg con barra de 20 => 25+15+... por lado', () => {
  const r = calculatePlateBreakdown(100, 20, [20, 15, 10, 5, 2.5, 1.25]);
  assert.deepEqual(r.perSide, [20, 20]);
  assert.equal(r.achievableWeightKg, 100);
  assert.equal(r.remainderKg, 0);
});
test('discos: carga no exacta informa faltante', () => {
  const r = calculatePlateBreakdown(101, 20, [20, 15, 10, 5, 2.5, 1.25]);
  assert.equal(r.remainderKg, 1);
});

// ---- Metabolismo ----
test('Mifflin-St Jeor hombre 175 cm / 78.5 kg', () => {
  const profile = { ...DEFAULT_USER_PROFILE, birthDate: '1990-01-01' };
  const { bmrKcal, formulaUsed } = calculateBmr(profile, 80);
  assert.equal(formulaUsed, 'Mifflin-St Jeor');
  const age = new Date().getFullYear() - 1990 - (new Date() < new Date(new Date().getFullYear(), 0, 1) ? 1 : 0);
  assert.ok(Math.abs(bmrKcal - (10 * 80 + 6.25 * 175 - 5 * age + 5)) <= 6);
});
test('regla anti doble conteo con PAL >= 1.725', () => {
  const s = buildMetabolicSummary({ ...DEFAULT_USER_PROFILE, palFactor: 1.725 }, 78, 400, null);
  assert.equal(s.doubleCountBlocked, true);
  assert.equal(s.sessionNetMetKcal, 0);
});
test('alerta de déficit excesivo', () => {
  const s = buildMetabolicSummary({ ...DEFAULT_USER_PROFILE, weeklyPaceKg: -1.4 }, 78, 0, null);
  assert.ok(s.safetyAlert);
});
test('EWMA suaviza', () => {
  const logs = [80, 81, 80, 79.5].map(
    (w, i) => ({ id: String(i), date: `2026-01-0${i + 1}`, weightKg: w, ewmaTrendKg: w, waterMl: 0, updatedAt: '' }) as BodyMetricLog
  );
  const out = computeEwmaSeries(logs);
  assert.equal(out[0].ewmaTrendKg, 80);
  assert.ok(out[1].ewmaTrendKg < 81 && out[1].ewmaTrendKg > 80);
});
test('TDEE adaptativo ignora días incompletos (<800 kcal)', () => {
  const metrics: BodyMetricLog[] = Array.from({ length: 8 }, (_, i) => ({
    id: `m${i}`,
    date: `2026-02-0${i + 1}`,
    weightKg: 80,
    ewmaTrendKg: 80,
    waterMl: 0,
    updatedAt: '',
  }));
  const logs: FoodLog[] = metrics.slice(0, 7).map((m, i) => ({
    id: `f${i}`, date: m.date, loggedAtUtc: '', slot: 'almuerzo', foodItemId: 'x', foodNameSnapshot: 'x',
    grams: 1, kcal: i < 3 ? 200 : 2600, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, caffeineMg: 0,
    isSolubleFiberSupplement: false, isDeleted: false,
  }));
  // solo 4 días completos con 2600 kcal y peso estable => gasto ≈ 2600
  assert.equal(estimateAdaptiveTdee(metrics, logs), 2600);
});

// ---- Recuperación ----
test('corte de cafeína (sueño 23:30)', () => {
  const c = calculateCaffeineCutoffs('23:30');
  assert.equal(c.coffeeCutoffTime, '14:42');
  assert.equal(c.preWorkoutCutoffTime, '10:18');
  assert.equal(c.highDoseCutoffTime, '11:30');
});
test('fibra/medicación: cruza medianoche y solo cuenta psyllium', () => {
  const at = (h: number, m: number) => new Date(2026, 5, 1, h, m).toISOString();
  const med: MedicationSchedule = { id: 'm', name: 'Levotiroxina', interactionClass: 'levothyroxine_4h', timeLocal: '23:30', active: true };
  const base = { date: '2026-06-02', slot: 'cena', foodItemId: 'x', foodNameSnapshot: 'x', grams: 1, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, caffeineMg: 0, isDeleted: false } as const;
  const psyllium: FoodLog = { ...base, id: 'a', loggedAtUtc: at(0, 30), fiberG: 8, isSolubleFiberSupplement: true };
  const lentejas: FoodLog = { ...base, id: 'b', loggedAtUtc: at(0, 30), fiberG: 12, isSolubleFiberSupplement: false };
  assert.equal(checkFiberMedicationConflicts([psyllium], [med]).length, 1);
  assert.equal(checkFiberMedicationConflicts([lentejas], [med]).length, 0);
});

// ---- Aire libre ----
test('MET por velocidad se interpola', () => {
  assert.equal(metForSpeed('run', 8), 8.3);
  assert.ok(metForSpeed('walk', 5.2) > 3.5 && metForSpeed('walk', 5.2) < 4.3);
  assert.equal(metForSpeed('bike', 5), 4.0);
});
test('estimación: 40 min caminando a 5 km/h, 78.5 kg', () => {
  const e = estimateOutdoor({ type: 'walk', speedKmh: 5, weightKg: 78.5, ageYears: 30, durationMin: 40 });
  assert.equal(e.distanceKm, 3.33);
  assert.ok(e.netKcal > 120 && e.netKcal < 170, `kcal=${e.netKcal}`);
});
test('estimación por distancia: 5 km a 10 km/h = 30 min', () => {
  const e = estimateOutdoor({ type: 'run', speedKmh: 10, weightKg: 70, ageYears: 30, distanceKm: 5 });
  assert.equal(e.durationMin, 30);
});
test('circuito geométrico cerrado con la distancia pedida', () => {
  const origin = { lat: -33.45, lng: -70.66 };
  for (const km of [2, 5, 12]) {
    const loop = geometricLoop(origin, km, 123);
    assert.ok(Math.abs(pathDistanceKm(loop) - km) / km < 0.03, `${km} km => ${pathDistanceKm(loop)}`);
    assert.ok(haversineKm(loop[0], loop[loop.length - 1]) < 0.001);
  }
});
test('simplifyPath reduce puntos colineales', () => {
  const pts = Array.from({ length: 200 }, (_, i) => ({ lat: -33.45 + i * 0.00001, lng: -70.66 }));
  assert.ok(simplifyPath(pts).length <= 3);
});

// ---- Catálogo e integridad de datos ----
test('programas: todos los ejercicios existen en el catálogo', () => {
  const ids = new Set(SEED_EXERCISES.map((e) => e.id));
  for (const p of SEED_PROGRAMS) for (const d of p.days) for (const e of d.exercises) assert.ok(ids.has(e.exerciseId), `${p.id}: ${e.exerciseId}`);
});
test('rutinas de ejemplo y sustituciones apuntan a ejercicios válidos', () => {
  const ids = new Set(SEED_EXERCISES.map((e) => e.id));
  for (const t of SEED_TEMPLATES) for (const e of t.exercises) assert.ok(ids.has(e.exerciseId), e.exerciseId);
  for (const s of SEED_SUBSTITUTIONS) {
    assert.ok(ids.has(s.sourceExerciseId), s.sourceExerciseId);
    assert.ok(ids.has(s.substituteExerciseId), s.substituteExerciseId);
  }
});
test('recetas apuntan a alimentos válidos; no hay ids duplicados', () => {
  const foods = new Set(SEED_FOOD_ITEMS.map((f) => f.id));
  for (const r of SEED_RECIPES) for (const i of r.ingredients) assert.ok(foods.has(i.foodItemId), i.foodItemId);
  assert.equal(new Set(SEED_EXERCISES.map((e) => e.id)).size, SEED_EXERCISES.length);
  assert.equal(new Set(SEED_FOOD_ITEMS.map((f) => f.id)).size, SEED_FOOD_ITEMS.length);
});

// ---- Programas ----
test('recomendador de programa', () => {
  assert.equal(recommendProgram(3, 'gym', 'general').program.id, 'prog-fullbody-3');
  assert.equal(recommendProgram(3, 'gym', 'fuerza').program.id, 'prog-strength-3');
  assert.equal(recommendProgram(4, 'gym', 'hipertrofia').program.id, 'prog-upper-lower-4');
  assert.equal(recommendProgram(6, 'gym', 'hipertrofia').program.id, 'prog-ppl-6');
  assert.equal(recommendProgram(3, 'home', 'general').program.id, 'prog-home-3');
});
test('programToTemplates crea rutinas editables independientes', () => {
  const t = programToTemplates(SEED_PROGRAMS[0], 'g1', 5, 2);
  assert.equal(t.length, 2);
  assert.equal(t[0].sortOrder, 5);
  assert.notEqual(t[0].id, t[1].id);
  t[0].exercises[0].targetSets = 99;
  assert.notEqual(SEED_PROGRAMS[0].days[0].exercises[0].sets, 99);
});

// ---- Récords y metas ----
const mkSession = (day: number, weight: number, reps = 5): WorkoutSession => ({
  id: `s${day}`, gymProfileId: 'g', startedAt: new Date(2026, 0, day, 10).toISOString(), durationMinutes: 50, netMetKcal: 200, painFlags: [],
  isDeleted: false, updatedAt: '',
  sets: [{ id: `x${day}`, exerciseId: 'ex-bench-barbell', setOrder: 1, tag: 'N', side: 'B', weightKg: weight, reps, rir: 2, estimated1Rm: calculateEstimated1Rm(weight, reps, 2).average, completed: true }],
});
test('récords: se detecta el nuevo e1RM y el primer registro no cuenta', () => {
  const prev = [mkSession(1, 80), mkSession(8, 82.5)];
  assert.equal(detectRecords(mkSession(1, 80), []).length, 0);
  const recs = detectRecords(mkSession(15, 85), prev);
  assert.ok(recs.some((r) => r.kind === 'weight' && r.value === 85));
  assert.equal(detectRecords(mkSession(15, 70), prev).length, 0);
});
test('estancamiento: 4 sesiones sin superar la mejor marca', () => {
  const sessions = [mkSession(1, 80), mkSession(5, 85), mkSession(10, 90), mkSession(15, 85), mkSession(20, 85), mkSession(25, 87.5), mkSession(30, 85)];
  assert.equal(detectStagnation(exerciseHistory(sessions, 'ex-bench-barbell')).stalled, true);
  const growing = [1, 5, 10, 15, 20, 25, 30].map((d, i) => mkSession(d, 80 + i * 2.5));
  assert.equal(detectStagnation(exerciseHistory(growing, 'ex-bench-barbell')).stalled, false);
});
test('meta de fuerza: progreso y proyección', () => {
  const sessions = [1, 8, 15, 22].map((d, i) => mkSession(d, 80 + i * 2.5));
  const goal: StrengthGoal = { id: 'g', exerciseId: 'ex-bench-barbell', metric: 'weight', targetKg: 100, isDeleted: false, createdAt: '', updatedAt: '' };
  const gp = goalProgress(goal, exerciseHistory(sessions, 'ex-bench-barbell'));
  assert.equal(gp.current, 87.5);
  assert.ok(gp.pct > 85 && gp.pct < 90);
  assert.ok(gp.weeksLeft && gp.weeksLeft >= 3 && gp.weeksLeft <= 6, `semanas=${gp.weeksLeft}`);
  assert.equal(goalProgress({ ...goal, targetKg: 85 }, exerciseHistory(sessions, 'ex-bench-barbell')).achieved, true);
});

// ---- GPX y desnivel ----
test('GPX: ida y vuelta', () => {
  const pts = [{ lat: -33.45, lng: -70.66 }, { lat: -33.451, lng: -70.661 }, { lat: -33.452, lng: -70.662 }];
  const xml = toGpx('Ruta <prueba> & más', pts);
  assert.ok(xml.includes('&lt;prueba&gt;'));
});
test('desnivel con tolerancia al ruido', () => {
  const r = computeAscentDescent([100, 101, 100, 102, 110, 120, 118, 105]);
  assert.equal(r.ascent, 20);
  assert.ok(r.descent >= 13);
  assert.equal(climbKcal(100, 78) > 60 && climbKcal(100, 78) < 90, true);
});

// ---- Resumen semanal ----
test('resumen semanal: tono neutral y conteo de días', () => {
  const today = new Date();
  const mk = (back: number, kcal: number): FoodLog => {
    const d = new Date(today); d.setDate(d.getDate() - back);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { id: `f${back}`, date, loggedAtUtc: '', slot: 'almuerzo', foodItemId: 'x', foodNameSnapshot: 'x', grams: 1, kcal, proteinG: 100, carbsG: 0, fatG: 0, fiberG: 0, caffeineMg: 0, isSolubleFiberSupplement: false, isDeleted: false };
  };
  const w = weeklySummary([mk(0, 500), mk(1, 2000), mk(2, 2100), mk(3, 1900), mk(4, 2000)], 2000, 120, today); // hoy (500) no cuenta
  assert.equal(w.daysLogged, 4);
  assert.equal(w.avgKcal, 2000);
  assert.ok(w.message.includes('en línea'));
  assert.ok(weeklySummary([mk(1, 2000)], 2000, 120, today).message.includes('1 de 7'));
});

console.log(`\n${passed} pruebas OK`);
