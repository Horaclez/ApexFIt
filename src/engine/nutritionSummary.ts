import { FoodLog, MealSlot } from '../types/domain';
import { localDateISO } from '../utils/id';

export interface MealTotals {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  count: number;
}

export const SLOT_ORDER: MealSlot[] = ['desayuno', 'pre_entreno', 'almuerzo', 'once', 'snack', 'cena'];
export const SLOT_LABEL: Record<MealSlot, string> = {
  desayuno: 'Desayuno',
  pre_entreno: 'Pre-entreno',
  almuerzo: 'Almuerzo',
  once: 'Once',
  snack: 'Snack',
  cena: 'Cena',
};

export function mealTotals(logs: FoodLog[]): Partial<Record<MealSlot, MealTotals>> {
  const out: Partial<Record<MealSlot, MealTotals>> = {};
  for (const l of logs) {
    if (l.isDeleted) continue;
    const cur = out[l.slot] ?? { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, count: 0 };
    cur.kcal += l.kcal;
    cur.proteinG += l.proteinG;
    cur.carbsG += l.carbsG;
    cur.fatG += l.fatG;
    cur.count += 1;
    out[l.slot] = cur;
  }
  return out;
}

export interface WeeklySummary {
  days: { date: string; kcal: number; proteinG: number; logged: boolean }[];
  avgKcal: number;
  avgProteinG: number;
  daysLogged: number;
  message: string;
}

/** Resumen de los últimos 7 días completos (hasta ayer) con tono neutral: informa, no juzga. */
export function weeklySummary(
  foodLogs: FoodLog[],
  targetKcal: number,
  targetProteinG: number,
  now: Date = new Date()
): WeeklySummary {
  const days: WeeklySummary['days'] = [];
  // Se excluye el día de hoy: aún está a medio registrar y bajaría el promedio sin razón
  for (let i = 7; i >= 1; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const date = localDateISO(d);
    const logs = foodLogs.filter((l) => !l.isDeleted && l.date === date);
    days.push({
      date,
      kcal: Math.round(logs.reduce((a, l) => a + l.kcal, 0)),
      proteinG: Math.round(logs.reduce((a, l) => a + l.proteinG, 0)),
      logged: logs.length > 0,
    });
  }
  const logged = days.filter((d) => d.logged);
  const avgKcal = logged.length ? Math.round(logged.reduce((a, d) => a + d.kcal, 0) / logged.length) : 0;
  const avgProteinG = logged.length ? Math.round(logged.reduce((a, d) => a + d.proteinG, 0) / logged.length) : 0;

  let message: string;
  if (logged.length < 3) {
    message = `Registraste ${logged.length} de 7 días. Con 4 o más, el promedio es mucho más fiable.`;
  } else {
    const diff = avgKcal - targetKcal;
    const pct = Math.abs(diff) / Math.max(1, targetKcal);
    if (pct <= 0.1) message = 'Tu promedio está en línea con tu meta. Buen ritmo.';
    else if (diff > 0) message = `Tu promedio quedó ${Math.round(diff)} kcal sobre la meta. Si quieres, ajústalo de a poco la próxima semana.`;
    else message = `Tu promedio quedó ${Math.round(-diff)} kcal bajo la meta. Revisa que estés comiendo lo suficiente para entrenar.`;
    if (targetProteinG > 0 && avgProteinG < targetProteinG * 0.85) {
      message += ` Proteína: ${avgProteinG} g de ${targetProteinG} g; suma una porción más por día.`;
    }
  }
  return { days, avgKcal, avgProteinG, daysLogged: logged.length, message };
}
